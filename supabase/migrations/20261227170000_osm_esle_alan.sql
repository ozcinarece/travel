-- #733: icerik_konum_osm_esle alan kuralı (#424 KK-ek1 ile aynı). Hat (`ISLEM=osm-esle`) way/relation eşleşmelerinde OSM
-- nesnesinin sınır kutusunu da gönderir: `sinir: {minlat, minlon, maxlat, maxlon}` (Overpass `out bb`). Kural:
-- - node: OSM konumu satırın bugünkü konumuna en çok 150 m (değişmedi).
-- - way/relation: satırın bugünkü konumu kutunun içindeyse 0 m, değilse kutunun en yakın noktasına uzaklık; en çok 500 m.
--   Kutu yoksa, bozuksa, köşegeni 5 km'den büyükse ya da OSM konumu (kutunun ortası) kutunun dışındaysa istek reddedilir
--   (22023): böylece yazılan konum satırın eski konumundan en çok kutu köşegeni + 500 m uzağa düşebilir.
-- Kutu saklanmaz; yazılan yalnız lat/lng, osm_id ve konum_kaynagi = 'osm' (ilk tanımdaki gibi). İmza aynı (jsonb), ad aynı:
-- `create or replace`, veri silmez. Yetki aynı: yalnız postgres rolü (hat); anon, authenticated, service_role'e kapalı.

create or replace function public.icerik_konum_osm_esle(p_eslesmeler jsonb) returns jsonb
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  e record;
  v_tablo text;
  v_id uuid;
  v_osm text;
  v_lat double precision;
  v_lng double precision;
  v_alan boolean;
  v_g double precision;
  v_b double precision;
  v_k double precision;
  v_d double precision;
  v_yak_lat double precision;
  v_yak_lng double precision;
  v_kosegen double precision;
  v_eski record;
  v_m double precision;
  v_en_cok double precision;
  v_yazilan jsonb := '{"sehirler": 0, "yerler": 0, "gezi_duraklari": 0}'::jsonb;
  v_atlanan jsonb := '{"sehirler": 0, "yerler": 0, "gezi_duraklari": 0}'::jsonb;
begin
  if jsonb_typeof(p_eslesmeler) is distinct from 'array' then
    raise exception 'eşleşmeler bir dizi olmalı' using errcode = '22023';
  end if;
  if jsonb_array_length(p_eslesmeler) > 5000 then
    raise exception 'tek çağrıda en çok 5000 eşleşme' using errcode = '22023';
  end if;

  for e in select x.value as v, x.ordinality as i from jsonb_array_elements(p_eslesmeler) with ordinality x loop
    v_tablo := e.v ->> 'tablo';
    if v_tablo is null or v_tablo not in ('sehirler', 'yerler', 'gezi_duraklari') then
      raise exception '%. eşleşme: tablo sehirler, yerler ya da gezi_duraklari olmalı', e.i using errcode = '22023';
    end if;
    begin
      v_id := (e.v ->> 'id')::uuid;
      v_lat := (e.v ->> 'lat')::double precision;
      v_lng := (e.v ->> 'lng')::double precision;
    exception when others then
      raise exception '%. eşleşme: id, lat ve lng geçerli olmalı', e.i using errcode = '22023';
    end;
    v_osm := e.v ->> 'osm_id';
    if v_id is null or v_osm is null or v_osm !~ '^(node|way|relation)/[0-9]{1,19}$'
       or v_lat is null or v_lng is null or v_lat not between -90 and 90 or v_lng not between -180 and 180 then
      raise exception '%. eşleşme: id, osm_id ("node/123") ve konum geçerli olmalı', e.i using errcode = '22023';
    end if;

    -- #733: way/relation sınır kutusu ister (köşegen ≤ 5 km, OSM konumu kutunun içinde); node'da kutu kullanılmaz.
    v_alan := v_osm !~ '^node/';
    if v_alan then
      if jsonb_typeof(e.v -> 'sinir') is distinct from 'object' then
        raise exception '%. eşleşme: way/relation için sınır kutusu (sinir) gerekli', e.i using errcode = '22023';
      end if;
      begin
        v_g := (e.v -> 'sinir' ->> 'minlat')::double precision;
        v_b := (e.v -> 'sinir' ->> 'minlon')::double precision;
        v_k := (e.v -> 'sinir' ->> 'maxlat')::double precision;
        v_d := (e.v -> 'sinir' ->> 'maxlon')::double precision;
      exception when others then
        raise exception '%. eşleşme: sınır kutusu sayı olmalı', e.i using errcode = '22023';
      end;
      if v_g is null or v_b is null or v_k is null or v_d is null
         or v_g not between -90 and 90 or v_k not between -90 and 90 or v_b not between -180 and 180 or v_d not between -180 and 180
         or v_g > v_k or v_b > v_d
         or v_lat not between v_g and v_k or v_lng not between v_b and v_d then
        raise exception '%. eşleşme: sınır kutusu geçersiz (minlat ≤ maxlat, minlon ≤ maxlon, OSM konumu kutunun içinde)', e.i
          using errcode = '22023';
      end if;
      v_kosegen := 2 * 6371000 * asin(sqrt(
        power(sin(radians(v_k - v_g) / 2), 2)
        + cos(radians(v_g)) * cos(radians(v_k)) * power(sin(radians(v_d - v_b) / 2), 2)));
      if v_kosegen > 5000 then
        raise exception '%. eşleşme: sınır kutusunun köşegeni en çok 5 km', e.i using errcode = '22023';
      end if;
    end if;

    -- Satırın bugünkü hali (kilitli): yalnız google_30g satır taşınır.
    if v_tablo = 'sehirler' then
      select lat, lng, konum_kaynagi into v_eski from public.sehirler where id = v_id for update;
    elsif v_tablo = 'yerler' then
      select lat, lng, konum_kaynagi into v_eski from public.yerler where id = v_id for update;
    else
      select lat, lng, konum_kaynagi into v_eski from public.gezi_duraklari where id = v_id for update;
    end if;
    if not found or v_eski.konum_kaynagi <> 'google_30g' then
      v_atlanan := jsonb_set(v_atlanan, array[v_tablo], to_jsonb((v_atlanan ->> v_tablo)::int + 1));
      continue;
    end if;

    -- Eşleşme kuralı: node'da OSM konumuna en çok 150 m; alanda kutunun satıra en yakın noktasına en çok 500 m
    -- (satır kutudaysa yakın nokta kendisi, 0 m). Kuş uçuşu, haversine.
    if v_alan then
      v_yak_lat := least(greatest(v_eski.lat, v_g), v_k);
      v_yak_lng := least(greatest(v_eski.lng, v_b), v_d);
      v_en_cok := 500;
    else
      v_yak_lat := v_lat;
      v_yak_lng := v_lng;
      v_en_cok := 150;
    end if;
    v_m := 2 * 6371000 * asin(sqrt(
      power(sin(radians(v_yak_lat - v_eski.lat) / 2), 2)
      + cos(radians(v_eski.lat)) * cos(radians(v_yak_lat)) * power(sin(radians(v_yak_lng - v_eski.lng) / 2), 2)));
    if v_m > v_en_cok then
      v_atlanan := jsonb_set(v_atlanan, array[v_tablo], to_jsonb((v_atlanan ->> v_tablo)::int + 1));
      continue;
    end if;

    if v_tablo = 'sehirler' then
      update public.sehirler set lat = v_lat, lng = v_lng, osm_id = v_osm, konum_kaynagi = 'osm' where id = v_id;
    elsif v_tablo = 'yerler' then
      update public.yerler set lat = v_lat, lng = v_lng, osm_id = v_osm, konum_kaynagi = 'osm' where id = v_id;
    else
      update public.gezi_duraklari set lat = v_lat, lng = v_lng, osm_id = v_osm, konum_kaynagi = 'osm' where id = v_id;
    end if;
    v_yazilan := jsonb_set(v_yazilan, array[v_tablo], to_jsonb((v_yazilan ->> v_tablo)::int + 1));
  end loop;

  return jsonb_build_object('yazilan', v_yazilan, 'atlanan', v_atlanan);
end $$;

revoke execute on function public.icerik_konum_osm_esle(jsonb) from public, anon, authenticated, service_role;
