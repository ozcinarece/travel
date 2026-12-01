-- #869 KK7 Profil v28 › Geziler zaman çizelgesi (UX önerileri kanvası r39 `Profil_v28_Geziler`, not `nProf28`). `profil_ozeti`
-- aynı kurallarla yeniden tanımlanır; her geziye üç alan eklenir (var olanlar değişmez):
-- - `duraklar`: ilk 3 durak (gün sırası, gün içinde sıra; atlanan durak yok): `place_id` ve `primary_type`; yalnız izleyen o
--   gezinin üyesiyse (security definer `stops`/`places` RLS'ini aşmasın; üye olmayana boş dizi). Ad saklanmaz:
--   istemci adı bizim içeriğimizden (`icerik_mekan_bilgileri`) ya da oturumdaki önbellekten okur, yoksa kategori adı yazar.
--   Google'a istek yok.
-- - `fotolar`: gezinin sohbetindeki son 3 fotoğrafın kova yolu (`sohbet` kovası, kendi depomuz); yalnız izleyen o gezinin
--   üyesiyse (kova da yalnız üyeye imzalı adres verir). İstemci imzalı adresi kovadan alır. Google fotoğrafı yok.
-- - `kapak`: gezi bir hazır geziden alındıysa (`olaylar.gezi_alindi`, meta `seyahat`; gezinin bir üyesi almış) yayındaki o hazır
--   gezinin kapağı (`geziler.kapak_url`, bizim içeriğimiz); yoksa null.
-- Veri silme yok (yalnız `create or replace function`); yetki aynı (security definer, yalnız authenticated).
create or replace function public.profil_ozeti(p_kisi uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  ben uuid := auth.uid();
  kendi boolean := p_kisi = auth.uid();
  pr public.profiles;
  acik boolean;
  r public.profil_rozetleri;
begin
  if ben is null or p_kisi is null or public.is_anonymous() then
    return null;
  end if;
  if not kendi and not public.ortak_seyahat_var(p_kisi) then
    return null;
  end if;
  select * into pr from public.profiles where id = p_kisi;
  if pr.id is null then
    return null;
  end if;
  acik := kendi or pr.map_visibility <> 'me';
  select * into r from public.profil_rozetleri where user_id = p_kisi;
  return jsonb_build_object(
    'id', pr.id,
    'ad', pr.name,
    'foto', pr.photo_url,
    'kendi', kendi,
    'gizlilik', case when kendi then pr.map_visibility end,
    'harita_acik', acik,
    'gidilen', case when acik then coalesce((
      select jsonb_agg(g.plaka order by g.plaka) from public.gidilen_iller g where g.user_id = p_kisi), '[]'::jsonb) end,
    'istek', case when not acik then '[]'::jsonb else coalesce((
      select jsonb_agg(i.plaka order by i.created_at, i.plaka) from public.istek_iller i where i.user_id = p_kisi), '[]'::jsonb) end,
    'benim_istek', case when kendi then null else coalesce((
      select jsonb_agg(i.plaka order by i.plaka) from public.istek_iller i where i.user_id = ben), '[]'::jsonb) end,
    'yol_arkadasi', case when acik then (
      select count(distinct o.user_id) from public.members m join public.members o on o.trip_id = m.trip_id and o.user_id <> m.user_id
      where m.user_id = p_kisi) end,
    'rozetler', case when not acik then '{}'::jsonb else jsonb_strip_nulls(jsonb_build_object(
      'lezzet', case when kendi or r.lezzet >= 3 then r.lezzet end,
      'doga', case when kendi or r.doga >= 3 then r.doga end,
      'kultur', case when kendi or r.kultur >= 3 then r.kultur end,
      'ekip', case when kendi or r.ekip >= 3 then r.ekip end,
      'planci', case when kendi or r.planci >= 3 then r.planci end)) end,
    'geziler', case when not acik then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', t.id,
          'sehir', t.city_label,
          'ad', t.name,
          'start_date', t.start_date,
          'end_date', t.end_date,
          'tz', t.tz,
          'gun_sayisi', (select count(*) from public.days d where d.trip_id = t.id),
          'durak_sayisi', (select count(*) from public.stops s where s.trip_id = t.id),
          'kisi_sayisi', (select count(*) from public.members o where o.trip_id = t.id),
          'bitti', public.seyahat_bitti(t.end_date, t.tz),
          'uyesiyim', public.is_member(t.id),
          'kisiler', coalesce((
            select jsonb_agg(jsonb_build_object(
                'harf', left(btrim(o.display_name), 1),
                -- Yüz rengi kişiye bağlı ve sabit; kimlik dönmez.
                'renk', (abs(hashtext(o.user_id::text)::bigint) % 3)::integer,
                'foto', case when o.user_id = ben or public.ortak_seyahat_var(o.user_id) then (
                  select f.photo_url from public.profiles f where f.id = o.user_id) end)
              order by o.joined_at, o.user_id)
            from public.members o where o.trip_id = t.id and o.user_id <> p_kisi), '[]'::jsonb),
          -- #869 KK7: ilk 3 durak, yalnız izleyen üyeyse (ad yok; istemci bizim içeriğimizden ya da kategoriden yazar).
          'duraklar', case when public.is_member(t.id) then coalesce((
            select jsonb_agg(jsonb_build_object('place_id', x.place_id, 'primary_type', x.primary_type) order by x.gun, x.order_key)
            from (
              select p.place_id, p.primary_type, d.index as gun, s.order_key
              from public.stops s
              join public.days d on d.id = s.day_id and d.trip_id = t.id
              join public.places p on p.id = s.place_ref
              where s.trip_id = t.id and not s.skipped
              order by d.index, s.order_key
              limit 3) x), '[]'::jsonb) else '[]'::jsonb end,
          -- #869 KK7: sohbetin son 3 fotoğrafı, yalnız izleyen üyeyse (silinen mesajın yolu zaten boş).
          'fotolar', case when public.is_member(t.id) then coalesce((
            select jsonb_agg(f.foto_yolu order by f.created_at desc)
            from (
              select ms.foto_yolu, ms.created_at from public.mesajlar ms
              where ms.trip_id = t.id and ms.tur = 'foto' and ms.foto_yolu is not null and ms.silindi_at is null
              order by ms.created_at desc
              limit 3) f), '[]'::jsonb) else '[]'::jsonb end,
          -- #869 KK7: gezinin bir üyesinin aldığı, yayındaki son hazır gezinin kapağı.
          'kapak', (
            select g.kapak_url
            from public.olaylar ol
            join public.geziler g on g.id = ol.hedef_id
            where ol.tur = 'gezi_alindi'
              and ol.user_id in (select o.user_id from public.members o where o.trip_id = t.id)
              and ol.meta ->> 'seyahat' = t.id::text
              and g.kapak_url is not null
              and public.gezi_yayinda(g.id)
            order by ol.created_at desc
            limit 1))
        order by public.seyahat_bitti(t.end_date, t.tz), case when public.seyahat_bitti(t.end_date, t.tz) then null else t.start_date end,
          t.end_date desc, t.id)
      from public.members m
      join public.trips t on t.id = m.trip_id
      where m.user_id = p_kisi and t.start_date is not null
        and (kendi or public.seyahat_bitti(t.end_date, t.tz))), '[]'::jsonb) end
  );
end;
$$;
revoke all on function public.profil_ozeti(uuid) from public, anon, authenticated;
grant execute on function public.profil_ozeti(uuid) to authenticated;
