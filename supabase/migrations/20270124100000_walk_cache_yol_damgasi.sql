-- #1046 · walk_cache'te Google yolunun (polyline, drive_*) kendi yaşı. Satır silmez; bir sütun ekler, bir fonksiyon değişir, biri
-- eklenir ve mevcut gece işinin komutuna eklenir (fonksiyon bu dosyada çağrılmaz).
--
-- Sorun: route-matrix eksik/eski bacağı yeniden yazarken `fetched_at`'i şimdiye çeker; aynı satırdaki route-legs yolu (polyline,
-- drive_*) 30 günü geçmiş olsa da taze görünür, gece silmesi (31 gün, `fetched_at`) onu tutmaz (PRD §7).
--
-- KK1: `fetched_at` yalnız seconds / meters'ın (matris ya da route-legs yürüyüş süresi) yaşıdır. Yolun yaşı `yol_fetched_at`:
-- route-legs ve "Seyahatime al" yazar, route-matrix dokunmaz. route-legs taze/eski kararını bu damgayla verir.
-- Mevcut satırlarda damga null kalır (başlangıç değeri yazılmaz): eski `fetched_at` matris yüzünden yolun yaşını küçük gösteriyor
-- olabilir, yani güvenli taraf değildir; null = yaşı bilinmiyor = eski. Bu satırların yolu bir kez yeniden sorulur.
alter table public.walk_cache add column if not exists yol_fetched_at timestamptz;
comment on column public.walk_cache.yol_fetched_at is
  '#1046: polyline ve drive_* Google''dan ne zaman alındı (null = bilinmiyor, eski sayılır). fetched_at yalnız seconds/meters''ın yaşı.';

-- #192 KK5 / #926 KK5 tanımı (20270118300000), tek fark: kopyalanan yolun damgası da kaynak `fetched_at` olur ve "daha taze satır
-- ezilmez" karşılaştırması yolun damgasıyla yapılır (matrisin tazelediği `fetched_at` yolu taze göstermesin).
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
  insert into public.walk_cache (trip_id, from_key, to_key, seconds, meters, polyline, mode, drive_seconds, drive_meters, drive_polyline, fetched_at, yol_fetched_at)
  select p_trip, from_key, to_key, saniye, metre, polyline, mod, arac_saniye, arac_metre, arac_polyline, fetched_at, fetched_at from kaynak
  on conflict (trip_id, from_key, to_key) do update set
    seconds = excluded.seconds, meters = excluded.meters, polyline = excluded.polyline, mode = excluded.mode,
    drive_seconds = excluded.drive_seconds, drive_meters = excluded.drive_meters, drive_polyline = excluded.drive_polyline,
    fetched_at = excluded.fetched_at, yol_fetched_at = excluded.yol_fetched_at, rota_yok_at = null
  where coalesce(public.walk_cache.yol_fetched_at, '-infinity') < excluded.yol_fetched_at
    or public.walk_cache.polyline is null or public.walk_cache.rota_yok_at is not null;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.gezi_rotasini_seyahate_kopyala(uuid, jsonb) from public, anon;
grant execute on function public.gezi_rotasini_seyahate_kopyala(uuid, jsonb) to authenticated;

-- KK2: gece işi 30 günü geçen (ya da yaşı bilinmeyen) yolu satırı silmeden boşaltır; seconds / meters / fetched_at kalır (matris
-- süresi kendi 31 günlük silmesine bağlı). "Rota yok" bayraklı satırın araba yolu bayrakla yaşar (#1025: bayrak tazelenince ya da
-- `rota_yok_temizle` 7 günde boşaltır); burada yalnız bayraksız satırın drive_*'ı boşalır, iki temizlik aynı sütunu yarışmaz.
create or replace function public.rota_yolu_temizle()
returns void
language sql security definer set search_path = ''
as $$
  update public.walk_cache set polyline = null
  where polyline is not null and (yol_fetched_at is null or yol_fetched_at < now() - interval '30 days');
  update public.walk_cache set drive_seconds = null, drive_meters = null, drive_polyline = null
  where rota_yok_at is null
    and (drive_seconds is not null or drive_meters is not null or drive_polyline is not null)
    and (yol_fetched_at is null or yol_fetched_at < now() - interval '30 days');
$$;
revoke execute on function public.rota_yolu_temizle() from public, anon, authenticated;

-- Mevcut gece işi ('rota-onbellegi-temizle', 03:29) aynı adla yeniden zamanlanır: 31 günlük silme, bayrak boşaltma, yol boşaltma.
-- `rota_onbellegi_temizle()` yeniden tanımlanmaz (ertelenen 20261228220000 onu tanımlıyor; #837 testi).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('rota-onbellegi-temizle', '29 3 * * *',
      'select public.rota_onbellegi_temizle(); select public.rota_yok_temizle(); select public.rota_yolu_temizle()');
  end if;
exception when others then
  raise notice 'pg_cron zamanlanamadı: %', sqlerrm;
end;
$$;
