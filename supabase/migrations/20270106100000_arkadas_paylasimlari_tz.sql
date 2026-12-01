-- #710 KK1: arkadaş rotası çekmecesi "bugün"ü kaynak seyahatin saat diliminde hesaplasın (CLAUDE.md: seyahat zamanı `trips.tz`).
-- `arkadas_paylasimlari` her satır için kaynak seyahatin `tz`'sini de döndürür (son kolon). Dönüş tipi değiştiği için fonksiyon
-- düşürülüp aynı gövde ve aynı yetkilerle (security definer, search_path = '', yalnız authenticated) yeniden kurulur. Fonksiyona
-- bağlı nesne yok (`cascade` yok); tablo ya da satır değişmez. Görünürlük kuralı (where/join) 20261215100000'deki ile aynı.
-- Google'a etki yok.

drop function public.arkadas_paylasimlari();

create function public.arkadas_paylasimlari() returns table (
  id uuid, paylasan uuid, paylasan_ad text, foto text, sehir text, ad text, olusturuldu timestamptz,
  gun_sayisi integer, durak_sayisi integer, kisi_sayisi integer, kisi_kip text, begendim boolean, tz text)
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
    t.tz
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
