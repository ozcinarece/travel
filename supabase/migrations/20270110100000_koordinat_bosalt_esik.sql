-- #332 KK6 (#318 onay incelemesi): `places_koordinat_bosalt` gün eşiği 30–60'tan 30–32'ye daralır. Eşik yalnız sıkılaşır:
-- gece temizliği 30 (`gece_temizligi`), places-yenile kesilen turda `KESIK_TUR_GUN` = 32 ile çağırır; 32'den büyük eşik
-- DB'nin 30 gün kuralını (PRD §7) gevşetirdi, artık 22023 ile reddedilir. Gövde 20261127000000 tanımıyla aynı, tek fark
-- aralık denetimi. Veri silmez (satır, place_id ve damga kalır); imza ve yetkiler değişmez.
create or replace function public.places_koordinat_bosalt(p_place_id text default null, p_gun integer default 30)
returns table (yer integer, seyahat integer, otel integer, konaklama integer)
language plpgsql security definer set search_path = ''
as $$
declare
  v_sinir timestamptz;
begin
  if p_place_id is not null and (p_place_id = '' or char_length(p_place_id) > 300) then
    raise exception 'place_id geçersiz' using errcode = '22023';
  end if;
  if p_gun is null or p_gun < 30 or p_gun > 32 then
    raise exception 'gün eşiği 30–32 olmalı' using errcode = '22023';
  end if;
  v_sinir := case when p_place_id is null then now() - make_interval(days => p_gun) else public.places_yenileme_esigi() end;
  perform set_config('tripmate.koordinat_yenileme', 'evet', true);
  update public.places p set lat = null, lng = null
  where p.lat is not null and p.google_fetched_at < v_sinir and (p_place_id is null or p.place_id = p_place_id);
  get diagnostics yer = row_count;
  update public.trips t set lat = null, lng = null
  where t.lat is not null and t.google_fetched_at < v_sinir and (p_place_id is null or t.city_place_id = p_place_id);
  get diagnostics seyahat = row_count;
  -- Eski otel alanı: place_id'li ve damgasız otel de Google'dandır (damga yoksa süresi bilinmez → boşalt).
  update public.trips t set hotel_lat = null, hotel_lng = null
  where t.hotel_lat is not null and t.hotel_place_id is not null
    and (t.hotel_fetched_at is null or t.hotel_fetched_at < v_sinir)
    and (p_place_id is null or t.hotel_place_id = p_place_id);
  get diagnostics otel = row_count;
  update public.stays s set lat = null, lng = null
  where s.lat is not null and s.place_id is not null
    and (s.google_fetched_at is null or s.google_fetched_at < v_sinir)
    and (p_place_id is null or s.place_id = p_place_id);
  get diagnostics konaklama = row_count;
  perform set_config('tripmate.koordinat_yenileme', '', true);
  return next;
end;
$$;
revoke execute on function public.places_koordinat_bosalt(text, integer) from public, anon, authenticated;
grant execute on function public.places_koordinat_bosalt(text, integer) to service_role;
