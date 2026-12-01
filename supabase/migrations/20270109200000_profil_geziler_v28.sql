-- #869 Parça 2 · KK7 (UX önerileri kanvası r39 `Profil_v28_Geziler`, not `nProf28`): Geziler zaman çizelgesinin kartı için
-- `profil_ozeti` her gezide üç alan daha döner; geri kalan her şey (yetki, gizlilik, sıra) 20261214000000 ile aynı:
-- - `duraklar`: ilk 3 durağın `place_id`'si (açıklama satırı = ilk 3 durak adı). Yalnız izleyenin üyesi olduğu gezide.
-- - `fotolar`: gezinin sohbet fotoğraflarının kovadaki yolu (en yeni 3). Yalnız izleyenin üyesi olduğu gezide.
-- - `kapak`: gezi hazır geziden kurulduysa yayınlı gezinin `kapak_url`'si (kendi içeriğimiz), yoksa null.
-- Google'dan gelen ad, fotoğraf ya da başka alan saklanmaz (PRD §7); `place_id` zaten saklı. Yalnız `create or replace`:
-- hiçbir satır silinmez ya da güncellenmez. Dönüş tipi ve yetki aynı.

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
          -- #869 KK7: ilk 3 durağın Google kimliği (gün, sonra gün içi sıra; atlanan durak yok). Ad saklanmaz: uygulama bizim
          -- içeriğimizden, oturum önbelleğinden ya da places-light'tan canlı çözer. Yalnız izleyen o gezinin üyesiyse (kendi
          -- profilinde hepsi): arkadaşın, izleyenin katılmadığı gezisinin durakları açılmaz.
          'duraklar', case when not public.is_member(t.id) then '[]'::jsonb else coalesce((
            select jsonb_agg(x.place_id order by x.gun, x.sira)
            from (
              select p.place_id, d.index as gun, s.order_key as sira
              from public.stops s
              join public.days d on d.id = s.day_id
              join public.places p on p.id = s.place_ref
              where s.trip_id = t.id and not s.skipped
              order by d.index, s.order_key
              limit 3) x), '[]'::jsonb) end,
          -- #869 KK7: gezinin sohbet fotoğrafları (kendi kovamız `sohbet`, en yeni 3; silinen mesajınki yok). Yalnız yol döner;
          -- uygulama imzalı adresi kovadan alır (kova da yalnız üyeye açık). Google fotoğrafı yok.
          'fotolar', case when not public.is_member(t.id) then '[]'::jsonb else coalesce((
            select jsonb_agg(x.foto_yolu order by x.created_at desc, x.id)
            from (
              select m2.foto_yolu, m2.created_at, m2.id
              from public.mesajlar m2
              where m2.trip_id = t.id and m2.tur = 'foto' and m2.silindi_at is null and m2.foto_yolu is not null
              order by m2.created_at desc, m2.id
              limit 3) x), '[]'::jsonb) end,
          -- #869 KK7: gezi hazır bir geziden kurulduysa o yayınlı gezinin kapağı (kendi içeriğimiz). Bağ yalnız sahibin
          -- `gezi_alindi` olayında (`meta.seyahat`); ilk alınan gezi.
          'kapak', (
            select g.kapak_url
            from public.olaylar o
            join public.geziler g on g.id = o.hedef_id
            where o.user_id = t.owner_id and o.tur = 'gezi_alindi' and o.meta ->> 'seyahat' = t.id::text
              and g.yayin and g.kapak_url is not null
            order by o.created_at, o.id
            limit 1),
          'kisiler', coalesce((
            select jsonb_agg(jsonb_build_object(
                'harf', left(btrim(o.display_name), 1),
                -- Yüz rengi kişiye bağlı ve sabit; kimlik dönmez.
                'renk', (abs(hashtext(o.user_id::text)::bigint) % 3)::integer,
                'foto', case when o.user_id = ben or public.ortak_seyahat_var(o.user_id) then (
                  select f.photo_url from public.profiles f where f.id = o.user_id) end)
              order by o.joined_at, o.user_id)
            from public.members o where o.trip_id = t.id and o.user_id <> p_kisi), '[]'::jsonb))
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

-- Profil kartındaki hazır gezi kapağı alt sorgusu analitik tabloda sahibin bütün olaylarını taramasın.
create index if not exists olaylar_gezi_alindi_seyahat_idx
  on public.olaylar (user_id, (meta->>'seyahat'))
  where tur = 'gezi_alindi';
