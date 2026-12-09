-- #1273 (#1270 takibi): paylaşım özetinde durak adı ve türü il listesinden de, Plan ile aynı il seçimiyle.
--
-- KK1 · Ad: girişsiz alıcı il listesinden (#401) eklenen durakta "Durak 2 · Doğa" görüyordu; ad `coalesce`'ine il listesindeki
--   ad üçüncü kaynak olarak girer (yayındaki rehber yeri → yayındaki gezi durağı → il listesi). Yalnız yayındaki listenin görünür
--   satırı okunur (`il_oneriler_oku` politikasıyla aynı koşul); taslak listeden ve gizli satırdan ad dönmez. Ad Rehber'in ya da
--   Ece'nin metnidir, Google verisi değil (PRD §7).
-- KK3 · İl seçimi: aynı `place_id` birden çok ilin listesindeyse önce seyahatin ilinin satırı, yoksa il anahtarına göre
--   alfabetik ilk (`il_slug`, sonra `sira`). Seyahatin ili koordinattan (`il_bul`), koordinat yoksa şehir etiketinden
--   (`il_etiketten`; uygulamadaki `ilEslesmesi` ile aynı tablo). İstemci de aynı sırayla seçer (`ilYeriHaritasi`). Ad ve
--   kategori aynı satırdan gelir.
-- Gövde 20270128100000 ile aynı; yalnız il satırı seçimi ve adın üçüncü kaynağı eklendi. Dönen tip (jsonb) ve imza aynı;
-- `create or replace`, drop yok, veri silinmez, yeni tablo ya da politika yok. Google'a istek yok.
create or replace function public.paylasim_ozeti_govde(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  g public.gezi_paylasim;
  t public.trips;
  bugun date;
  girisli boolean := auth.uid() is not null and not public.is_anonymous();
  seyahat_ili text;
begin
  select * into g from public.gezi_paylasim where id = p_id;
  select * into t from public.trips where id = g.trip_id;
  bugun := (now() at time zone coalesce(t.tz, 'Europe/Istanbul'))::date;
  -- #1273 KK3: seyahatin ili (il listesi anahtarı); Türkiye dışında ya da bulunamazsa null (alfabetik ilk satır).
  select i.slug into seyahat_ili from public.iller i
   where i.plaka = coalesce(public.il_bul(t.lat, t.lng), public.il_etiketten(t.city_label));
  return jsonb_build_object(
    'kapali', false,
    'id', g.id,
    'paylasan', public.ilk_kelime((select m.display_name from public.members m where m.trip_id = t.id and m.user_id = g.olusturan)),
    'ad', t.name,
    'sehir', t.city_label,
    'gun_sayisi', (select count(*) from public.days d where d.trip_id = t.id),
    'durak_sayisi', (select count(*) from public.stops s where s.trip_id = t.id),
    'kisi_sayisi', (select count(*) from public.members m where m.trip_id = t.id),
    'kisi_kip', case
      when t.start_date is null or t.end_date is null or t.start_date > bugun then 'gidiyor'
      when t.end_date < bugun then 'gezdi'
      else 'geziyor' end,
    'gunler', coalesce((
      select jsonb_agg(jsonb_build_object('gun', d.index, 'duraklar', coalesce((
        select jsonb_agg(jsonb_build_object(
          'ad', x.ad,
          'tur', p.primary_type,
          -- #1256: il listesindeki kategori (yayındaki listenin görünür satırı); listede değilse null.
          'kategori', il.kategori,
          'dakika', s.minutes,
          -- PRD §7: Google koordinatı yalnız 30 gün içinde alınmışsa döner; eskiyse null.
          'lat', case when p.google_fetched_at > now() - interval '30 days' then p.lat end,
          'lng', case when p.google_fetched_at > now() - interval '30 days' then p.lng end
        ) || case when girisli and x.ad is null and p.place_id is not null
                  then jsonb_build_object('place_id', p.place_id) else '{}'::jsonb end
        order by s.order_key)
        from public.stops s
        join public.places p on p.id = s.place_ref
        -- #1273 KK3: durağın il listesi satırı — önce seyahatin ili, sonra alfabetik; yalnız yayındaki listenin görünür satırı.
        left join lateral (
          select o.ad, o.kategori from public.il_oneriler o
            join public.il_listeleri l on l.il_slug = o.il_slug
           where o.place_id = p.place_id and o.gorunur and l.yayinda
           order by o.il_slug is distinct from seyahat_ili, o.il_slug, o.sira
           limit 1) il on true
        cross join lateral (select coalesce(
            (select y.ad from public.yerler y where y.place_id = p.place_id and y.yayin order by y.created_at limit 1),
            (select gd.ad from public.gezi_duraklari gd
               join public.gezi_gunleri gg on gg.id = gd.gezi_gun_id
               join public.geziler gz on gz.id = gg.gezi_id
             where gd.place_id = p.place_id and gz.yayin order by gz.created_at limit 1),
            -- #1273 KK1: il listesindeki ad üçüncü kaynak.
            il.ad) as ad) x
        where s.day_id = d.id), '[]'::jsonb)) order by d.index)
      from public.days d where d.trip_id = t.id), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.paylasim_ozeti_govde(uuid) from public, anon, authenticated;
