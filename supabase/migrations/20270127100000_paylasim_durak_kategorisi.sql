-- #1256: alıcı ekranında (/r/g/{token}) durak satırı "Durak 3 · Mekan" yazıyordu. İl listesinden (#401) eklenen yerin
-- `places.primary_type`'ı boştur (il listesi Google tipi taşımaz; kategori Rehber'in ya da Ece'nin seçimi) ve tür etiketi
-- boş tipte "Mekan"a düşer. Özet artık durağın il listesi kategorisini (`il_oneriler.kategori`, ör. 'doga') `kategori`
-- anahtarıyla döndürür; istemci önce onu gösterir ("Doğa"), yoksa birincil tipin etiketini.
-- Yalnız yayındaki listenin görünür satırı okunur (anon'a zaten açık olan satırlar, `il_oneriler_oku`). Kategori bizim
-- verimizdir; Google verisi eklenmez (PRD §7). Gövde 20261227100000 ile birebir; yalnız durak nesnesine `kategori` eklendi.
-- Dönen tip (jsonb) ve imza aynı; `create or replace`, drop yok, veri silinmez, yeni tablo ya da politika yok.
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
          -- #1256: il listesindeki kategori (yayındaki listenin görünür satırı); listede değilse null.
          'kategori', (select o.kategori from public.il_oneriler o
                         join public.il_listeleri l on l.il_slug = o.il_slug
                        where o.place_id = p.place_id and o.gorunur and l.yayinda
                        order by o.il_slug, o.sira limit 1),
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
