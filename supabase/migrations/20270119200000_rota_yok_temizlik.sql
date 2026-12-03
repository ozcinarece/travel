-- #1025 KK5 · KK6: "rota yok" bayrağının ömrü ve araba yolu. Satır silmez, sütun eklemez; bir fonksiyon değişir, biri eklenir.
--
-- KK5: bayrak yalnız yürüyüşü kapatır; araba seçili bayraklı bacağın araba yolu route-legs'te ayrıca alınır ve bayraklı satırın
-- drive_* sütunlarına yazılır. Bu araba yolu bayrakla yaşar: bayrak tazelenince (`walk_cache_rota_yok`) ya da gece temizliğinde
-- 7 günü geçince drive_* boşalır; böylece Google'dan gelen araba yolu 30 günden uzun tutulmaz (PRD §7).
--
-- KK6: mevcut gece temizlik işi (cron 'rota-onbellegi-temizle') 7 günü geçmiş `rota_yok_at`'i null yapar (`rota_yok_temizle`).
-- Yalnız update; satır silinmez (31 günlük silme aynen). Fonksiyon bu dosyada çağrılmaz; yalnız cron komutuna eklenir.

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
  on conflict (trip_id, from_key, to_key) do update set
    rota_yok_at = now(), drive_seconds = null, drive_meters = null, drive_polyline = null;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.walk_cache_rota_yok(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.walk_cache_rota_yok(uuid, jsonb) to service_role;

create or replace function public.rota_yok_temizle()
returns void
language sql security definer set search_path = ''
as $$
  update public.walk_cache set rota_yok_at = null, drive_seconds = null, drive_meters = null, drive_polyline = null
  where rota_yok_at < now() - interval '7 days';
$$;
revoke execute on function public.rota_yok_temizle() from public, anon, authenticated;

-- Mevcut gece işi ('rota-onbellegi-temizle', 03:29) aynı adla yeniden zamanlanır: önce 31 günlük silme, ardından bayrak boşaltma.
-- `rota_onbellegi_temizle()` yeniden tanımlanmaz (ertelenen 20261228220000 onu tanımlıyor; #837 testi).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('rota-onbellegi-temizle', '29 3 * * *', 'select public.rota_onbellegi_temizle(); select public.rota_yok_temizle()');
  end if;
exception when others then
  raise notice 'pg_cron zamanlanamadı: %', sqlerrm;
end;
$$;
