-- #895 KK1 (kalan kısım): "şehrin BO kapağı — eşleşme ad, yoksa merkeze 25 km". Profil › Geziler çizelgesi ve Arkadaşlar
-- akışı (ana sayfanın arkadaş rafı da) bugüne kadar yalnız adla eşleşiyordu, çünkü bu iki RPC seyahatin konumunu dönmüyor.
-- Seyahatin koordinatı istemciye açılmaz; sunucu 25 km içindeki kapaklı şehrin yalnız kimliğini döner (`kapak_sehir`).
-- Uygulama bunu adla eşleşme bulamazsa kullanır (`kapakSehri`), sıra `sehirEslestir` ile aynı.
-- - `kapak_sehri_yakin(lat, lng)`: `sehir_kapaklari()`'nın döndürdüğü şehirlerden (kapağı, atfı ve izinli adresi olan, taslak
--   dahil; 20270112100000 tanımı) merkezi 25 km içinde olanlardan ad sırasında ilki. Sıra, istemcideki `sehirEslestir`
--   (ad sıralı listede ilk 25 km eşleşmesi) ve sunucudaki `seyahat_sehir_kapagi` ile aynı: tek kapak kuralı. Mesafe aynı
--   düz yaklaşım (1° = 111 km, boylam cos(enlem) ile). Konumu boşalmış seyahat ya da şehirde null. Yalnız bu dosyadaki security definer fonksiyonların içinden çağrılır; istemciye kapalı.
-- - `profil_ozeti`: gövde 20270109200000 ile aynı, her geziye `kapak_sehir` eklenir (dönüş tipi jsonb, aynı).
-- - `arkadas_paylasimlari`: dönüş tablosuna son kolon `kapak_sehir uuid` eklenir. Dönüş tipi değiştiği için fonksiyon düşürülüp
--   aynı gövde ve yetkilerle yeniden kurulur (20270106100000 gibi); bağlı nesne yok, `cascade` yok, tablo ya da satır değişmez.
-- Google'a istek yok; Google verisi dönmez (yalnız bizim şehir kimliğimiz). Veri silmez.

create or replace function public.kapak_sehri_yakin(p_lat double precision, p_lng double precision) returns uuid
language sql stable security definer set search_path = ''
as $$
  select s.id
  from public.sehirler s
  where p_lat is not null and p_lng is not null and s.lat is not null and s.lng is not null
    -- `sehir_kapaklari()` ile aynı küme: kapağı, atfı ve izinli adresi olan şehir (taslak dahil).
    and s.kapak_url is not null and btrim(s.kapak_url) <> '' and s.kapak_atif is not null
    and public.banner_gorsel_adresi_gecerli(s.kapak_url)
    and sqrt(power((s.lat - p_lat) * 111, 2) + power((s.lng - p_lng) * 111 * cos(radians(p_lat)), 2)) <= 25
  -- `sehir_kapaklari()` ad sırasıyla döner, istemci ilk eşleşeni alır; burada da ad sırası (en yakın değil).
  order by s.ad, s.id
  limit 1
$$;

revoke all on function public.kapak_sehri_yakin(double precision, double precision) from public, anon, authenticated;

comment on function public.kapak_sehri_yakin(double precision, double precision) is
  '#895: konuma 25 km içindeki kapaklı şehrin kimliği (yalnız profil_ozeti ve arkadas_paylasimlari içinden).';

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
          -- #895 KK1: adla eşleşme yoksa kullanılan yedek; 25 km içindeki kapaklı şehrin kimliği (koordinat dönmez).
          'kapak_sehir', public.kapak_sehri_yakin(t.lat, t.lng),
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

drop function public.arkadas_paylasimlari();

create function public.arkadas_paylasimlari() returns table (
  id uuid, paylasan uuid, paylasan_ad text, foto text, sehir text, ad text, olusturuldu timestamptz,
  gun_sayisi integer, durak_sayisi integer, kisi_sayisi integer, kisi_kip text, begendim boolean, tz text,
  kapak_sehir uuid)
language sql stable security definer set search_path = ''
as $$
  with arkadas as (
    select distinct b.user_id
    from public.members a
    join public.members b on b.trip_id = a.trip_id and b.user_id <> a.user_id
    where a.user_id = auth.uid() and not public.is_anonymous()
  )
  select g.id, g.olusturan,
    public.ilk_kelime((select m.display_name from public.members m where m.trip_id = g.trip_id and m.user_id = g.olusturan)),
    (select p.photo_url from public.profiles p where p.id = g.olusturan),
    t.city_label, t.name, g.created_at,
    (select count(*) from public.days d where d.trip_id = t.id)::integer,
    (select count(*) from public.stops s where s.trip_id = t.id)::integer,
    (select count(*) from public.members m where m.trip_id = t.id)::integer,
    -- #517 KK3 ile aynı kural (geziModu): tarihsiz ya da başlamamış "gidiyor", sürüyor "geziyor", bitti "gezdi".
    case
      when t.start_date is null or t.end_date is null
        or t.start_date > (now() at time zone coalesce(t.tz, 'Europe/Istanbul'))::date then 'gidiyor'
      when t.end_date < (now() at time zone coalesce(t.tz, 'Europe/Istanbul'))::date then 'gezdi'
      else 'geziyor' end,
    exists (select 1 from public.paylasim_begeni b where b.paylasim_id = g.id and b.user_id = auth.uid()),
    t.tz,
    -- #895 KK1: adla eşleşme yoksa kullanılan yedek kapak şehri (koordinat dönmez).
    public.kapak_sehri_yakin(t.lat, t.lng)
  from arkadas k
  join public.gezi_paylasim g on g.olusturan = k.user_id and g.acik and g.akista
  join public.trips t on t.id = g.trip_id
  where exists (select 1 from public.members m where m.trip_id = g.trip_id and m.user_id = g.olusturan)
    and not exists (select 1 from public.members m where m.trip_id = g.trip_id and m.user_id = auth.uid())
  order by g.created_at desc
  limit 50
$$;

revoke all on function public.arkadas_paylasimlari() from public, anon, authenticated;
grant execute on function public.arkadas_paylasimlari() to authenticated;
