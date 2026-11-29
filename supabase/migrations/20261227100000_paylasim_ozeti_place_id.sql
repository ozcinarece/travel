-- #519 KK1: girişli alıcı adsız durakların adını ekranda `places-light` ile çözer (grup üyesinin yolu; ad DB'ye yazılmaz).
-- Bunun için özet, çağıran hesaplı bir kullanıcıysa (`auth.uid()` dolu, misafir değil) adı bizim içeriğimizde olmayan
-- duraklarda `place_id` de döndürür. Girişsiz (anon) ve misafir çağrıda `place_id` hiç dönmez; adı olan durakta da dönmez.
-- PRD §7: saklanan Google verisi değişmez (`place_id` zaten saklanan alan).
-- Gövde `paylasim_ozeti_govde` (20261212000000) ile birebir; yalnız durak nesnesine koşullu `place_id` eklendi. Dönen tip
-- (jsonb) ve imza aynı; `create or replace`, drop yok. Yetkiler korunur (gövde yalnız tanımlayıcı fonksiyonlardan çağrılır).
create or replace function public.paylasim_ozeti_govde(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  g public.gezi_paylasim;
  t public.trips;
  bugun date;
  girisli boolean := auth.uid() is not null and not public.is_anonymous();
begin
  select * into g from public.gezi_paylasim where id = p_id;
  select * into t from public.trips where id = g.trip_id;
  bugun := (now() at time zone coalesce(t.tz, 'Europe/Istanbul'))::date;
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
          'dakika', s.minutes,
          -- PRD §7: Google koordinatı yalnız 30 gün içinde alınmışsa döner; eskiyse null.
          'lat', case when p.google_fetched_at > now() - interval '30 days' then p.lat end,
          'lng', case when p.google_fetched_at > now() - interval '30 days' then p.lng end
        ) || case when girisli and x.ad is null and p.place_id is not null
                  then jsonb_build_object('place_id', p.place_id) else '{}'::jsonb end
        order by s.order_key)
        from public.stops s
        join public.places p on p.id = s.place_ref
        cross join lateral (select coalesce(
            (select y.ad from public.yerler y where y.place_id = p.place_id and y.yayin order by y.created_at limit 1),
            (select gd.ad from public.gezi_duraklari gd
               join public.gezi_gunleri gg on gg.id = gd.gezi_gun_id
               join public.geziler gz on gz.id = gg.gezi_id
             where gd.place_id = p.place_id and gz.yayin order by gz.created_at limit 1)) as ad) x
        where s.day_id = d.id), '[]'::jsonb)) order by d.index)
      from public.days d where d.trip_id = t.id), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.paylasim_ozeti_govde(uuid) from public, anon, authenticated;
