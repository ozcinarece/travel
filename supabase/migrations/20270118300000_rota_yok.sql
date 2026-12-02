-- #926 KK1 · route-legs negatif önbelleği: Google bir bacak için yürüyüş rotası döndürmezse bacak "rota yok" olarak işaretlenir ve
-- 7 gün Google'a yeniden sorulmaz. Bayrak ayrı sütunda (`rota_yok_at`, bizim zamanımız; Google verisi değil, PRD §7): böylece
-- route-matrix'in yazdığı seconds / meters ve onların yaşı (fetched_at, 30 gün kuralı) değişmez. Veri silmez; yalnız sütun ekler.
alter table public.walk_cache add column if not exists rota_yok_at timestamptz;

-- route-legs (service_role) çağırır: p_ciftler = [{"from_key": …, "to_key": …}]. Satır yoksa yalnız anahtar + bayrak yazılır
-- (seconds / meters -1 = "süre yok"; route-matrix okumaz, polyline null); satır varsa yalnız bayrak tazelenir — seconds, meters,
-- polyline ve fetched_at korunur. Yazılan satır sayısını döner.
create or replace function public.walk_cache_rota_yok(p_trip uuid, p_ciftler jsonb)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  n integer;
begin
  insert into public.walk_cache (trip_id, from_key, to_key, seconds, meters, rota_yok_at)
  select distinct p_trip, x ->> 'from_key', x ->> 'to_key', -1, -1, now()
  from jsonb_array_elements(case when jsonb_typeof(p_ciftler) = 'array' then p_ciftler else '[]'::jsonb end) x
  where coalesce(x ->> 'from_key', '') <> '' and coalesce(x ->> 'to_key', '') <> '' and x ->> 'from_key' <> x ->> 'to_key'
  on conflict (trip_id, from_key, to_key) do update set rota_yok_at = now();
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.walk_cache_rota_yok(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.walk_cache_rota_yok(uuid, jsonb) to service_role;

-- #926 KK5 (#192 KK5'in tanımı, tek fark): "Seyahatime al" bayraklı satırın üstüne gerçek yolu yazar ve bayrağı kaldırır.
create or replace function public.gezi_rotasini_seyahate_kopyala(p_trip uuid, p_eslesme jsonb)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  n integer;
begin
  if auth.uid() is null or not public.is_member(p_trip) then
    raise exception 'seyahat bulunamadı' using errcode = '42501';
  end if;
  with e as (
    select (x ->> 'durak_id')::uuid as durak_id, x ->> 'place_id' as place_id
    from jsonb_array_elements(case when jsonb_typeof(p_eslesme) = 'array' then p_eslesme else '[]'::jsonb end) x
    where x ->> 'durak_id' ~ '^[0-9a-f-]{36}$' and x ->> 'place_id' ~ '^[A-Za-z0-9_-]{10,255}$'
      and exists (select 1 from public.places p where p.trip_id = p_trip and p.place_id = x ->> 'place_id')
  ),
  kaynak as (
    select distinct on (a.place_id, b.place_id)
      a.place_id as from_key, b.place_id as to_key, r.saniye, r.metre, r.polyline, r.mod, r.arac_saniye, r.arac_metre, r.arac_polyline, r.fetched_at
    from public.gezi_rota_onbellek r
    join e a on a.durak_id = r.kimden_durak_id
    join e b on b.durak_id = r.kime_durak_id
    join public.gezi_gunleri gg on gg.id = r.gezi_gun_id
    where r.fetched_at >= now() - interval '30 days'
      and a.place_id <> b.place_id
      and (public.gezi_yayinda(gg.gezi_id) or public.is_admin())
    order by a.place_id, b.place_id, r.fetched_at desc
  )
  insert into public.walk_cache (trip_id, from_key, to_key, seconds, meters, polyline, mode, drive_seconds, drive_meters, drive_polyline, fetched_at)
  select p_trip, from_key, to_key, saniye, metre, polyline, mod, arac_saniye, arac_metre, arac_polyline, fetched_at from kaynak
  on conflict (trip_id, from_key, to_key) do update set
    seconds = excluded.seconds, meters = excluded.meters, polyline = excluded.polyline, mode = excluded.mode,
    drive_seconds = excluded.drive_seconds, drive_meters = excluded.drive_meters, drive_polyline = excluded.drive_polyline,
    fetched_at = excluded.fetched_at, rota_yok_at = null
  where public.walk_cache.fetched_at < excluded.fetched_at or public.walk_cache.polyline is null or public.walk_cache.rota_yok_at is not null;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.gezi_rotasini_seyahate_kopyala(uuid, jsonb) from public, anon;
grant execute on function public.gezi_rotasini_seyahate_kopyala(uuid, jsonb) to authenticated;
