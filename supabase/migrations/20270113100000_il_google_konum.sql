-- #974 (#966 Rehber sorusu 1, Ürün kararı): OSM'de bulunamayan il önerisi satırının konumu Google'dan alınır. #262'de Ece'nin
-- onayladığı yolla aynı: Place Details Essentials, yalnız `location`; `google_fetched_at` ile tutulur, 25 günü geçince
-- `places-yenile` yeniler, 30 günü geçince gece temizliği boşaltır (PRD §7). Yeni SKU yok; aylık 8.000 tavanı ortak.
--
-- 1. `il_oneriler.konum_kaynagi`: 'osm' (OSM konumu, süresiz) ya da 'google_30g' (Google konumu, damgalı). Boş: konum yok ya
--    da #974'ten önce yüklenmiş satır (o satırların konumu yalnız OSM'den gelmişti). Google konumu damgasız olamaz; Google
--    satırında `osm` olamaz (OSM'li satır Google'a gitmez), `place_id` olmalı.
-- 2. `icerik_il_taslak_yukle` (20261205000000 sürümü + kaynak): satırın `konum_kaynagi` 'google_30g' ise konum Google'dandır
--    ve damga yükleme anı (`now()`) olur: hat konumu yüklemeden hemen önce, önbelleksiz `icerik-google` `konum` çağrısıyla alır.
--    Başka her konum OSM sayılır ve `osm` ister. Dönüşte `konum` (bütün konumlu) yanında `osm_konum`, `google_konum`.
-- 3. `places_yenilenecekler` (20270107100000 sürümü + il): il satırları kullanıcı tablolarından SONRA gelir. Sıra: kullanıcı
--    satırı dolu (yenileme yaşında) → kullanıcı satırı boş → il satırı dolu (25 günü geçen google_30g) → il satırı boş
--    (Google konumu 30. günde boşalmış google_30g; 404 alan bir daha denenmez, #329 kuralı). Aynı place_id kullanıcı
--    tablosundaysa il grubunda yinelenmez: o yenileme il satırına da yazar. Dolu il satırında da 404 kuralı geçerli: place_id
--    damgadan sonra "bulunamadı" işaretlendiyse 25–30. gün arası her gün yeniden istenmez.
--    Dönüşe `il` sütunu eklenir (dönüş tipi değiştiği için fonksiyon düşürülüp yeniden kurulur; tablo verisine dokunulmaz):
--    places-yenile aylık sayaç tüm listeye yetmezse yalnız kullanıcı satırlarıyla yeniden dener (kullanıcılar önce, #974 KK2).
-- 4. `places_koordinat_yenile` (20270107100000 sürümü + il): koordinat o place_id'nin yenileme yaşındaki ya da boşalmış
--    google_30g il satırlarına da yazılır (damga now()). OSM satırına ve konumsuz (kaynaksız) satıra dokunulmaz.
-- 5. Gece temizliği: `il_konum_bosalt(p_gun)` 30 günü geçen google_30g il satırının lat/lng'sini boşaltır (satır, place_id,
--    metin, damga kalır). Gece işine bir BEFORE INSERT tetikleyicisiyle (`gece_temizligi_il`) bağlanır; `gece_temizligi()`
--    yeniden tanımlanmaz (ertelenen sürümüyle de çalışır). Gece kaydına `il_oneri` sayısı (yalnız sayı). Kapı
--    (`PLACES_YENILE_ACIK`) kapalıyken de çalışır: gece cron'u Google'a gitmez.
-- İl satırına yazan sistem işleri BO'nun "son değişiklik" satırını değiştirmez (`gezi.il_yukleme` işareti).
--
-- Veri silen ifade yok: yeni sütun, kısıt, dizin, tetikleyici, `create or replace` fonksiyon ve bir fonksiyonun
-- (`places_yenilenecekler`, yalnız tanım) düşürülüp yeniden kurulması. Var olan satır güncellenmez
-- (bugün google_30g il satırı yok; ilk gece temizliği boşaltacak bir şey bulmaz). Bu dosya hiçbir fonksiyonu çağırmaz.

-- ---------------------------------------------------------------- 1
alter table public.il_oneriler
  add column konum_kaynagi text check (konum_kaynagi in ('osm', 'google_30g')),
  add constraint il_oneriler_google_damga check (konum_kaynagi is distinct from 'google_30g' or lat is null or google_fetched_at is not null),
  add constraint il_oneriler_google_kimlik check (konum_kaynagi is distinct from 'google_30g' or (place_id is not null and osm is null));
comment on column public.il_oneriler.konum_kaynagi is
  '#974: osm (süresiz) ya da google_30g (Essentials location, google_fetched_at ile; 25 günde places-yenile yeniler, 30 günde gece temizliği boşaltır). Boş: konum yok ya da #974 öncesi OSM.';

create index il_oneriler_google_konum on public.il_oneriler (place_id) where konum_kaynagi = 'google_30g';

-- ---------------------------------------------------------------- 2
create or replace function public.icerik_il_taslak_yukle(p_veri jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_slug text := p_veri ->> 'slug';
  v_il text := p_veri ->> 'il';
  v_liste public.il_listeleri;
  v_yeni boolean := false;
  v_n integer;
  v_konum integer;
  v_osm integer;
  v_google integer;
begin
  if v_slug is null or v_il is null or jsonb_typeof(p_veri -> 'oneriler') <> 'array' then
    raise exception 'il, slug ve oneriler gerekli' using errcode = '22023';
  end if;
  -- #974: Google konumu yalnız OSM'siz ve place_id'li satırda; OSM konumu yalnız OSM kimlikli satırda.
  if exists (
    select 1 from jsonb_array_elements(p_veri -> 'oneriler') o
     where o ->> 'lat' is not null
       and case when o ->> 'konum_kaynagi' = 'google_30g' then o ->> 'osm' is not null or o ->> 'place_id' is null
                else o ->> 'osm' is null end
  ) then
    raise exception 'konum kaynağı uymuyor: Google konumu OSM''siz ve place_id''li satırda, OSM konumu OSM kimlikli satırda' using errcode = '22023';
  end if;
  select * into v_liste from public.il_listeleri where il_slug = v_slug for update;
  if found and v_liste.yayinda then
    raise exception 'il listesi yayında (%); BO''dan düzenle ya da önce yayından kaldır', v_slug using errcode = '55000';
  end if;
  v_yeni := not found;
  perform set_config('gezi.il_yukleme', 'evet', true);
  insert into public.il_listeleri (il_slug, il, degistiren, degisti_at) values (v_slug, v_il, 'rehber', now())
    on conflict (il_slug) do update set il = excluded.il, degistiren = 'rehber', degisti_at = now();
  delete from public.il_oneriler where il_slug = v_slug;
  insert into public.il_oneriler (il_slug, sira, ad, kategori, amaclar, ilce, merkeze_km, neden, osm, place_id, lat, lng,
                                  konum_kaynagi, google_fetched_at)
  select v_slug, (o ->> 'sira')::integer, btrim(o ->> 'ad'), o ->> 'kategori', public.amac_dizisi(o -> 'amaclar'),
         nullif(btrim(o ->> 'ilce'), ''), (o ->> 'merkeze_km')::numeric, nullif(btrim(o ->> 'neden'), ''),
         o ->> 'osm', o ->> 'place_id', (o ->> 'lat')::double precision, (o ->> 'lng')::double precision,
         case when o ->> 'lat' is null then null when o ->> 'konum_kaynagi' = 'google_30g' then 'google_30g' else 'osm' end,
         case when o ->> 'lat' is not null and o ->> 'konum_kaynagi' = 'google_30g' then now() end
    from jsonb_array_elements(p_veri -> 'oneriler') o;
  get diagnostics v_n = row_count;
  select count(*) filter (where lat is not null),
         count(*) filter (where lat is not null and konum_kaynagi = 'osm'),
         count(*) filter (where lat is not null and konum_kaynagi = 'google_30g')
    into v_konum, v_osm, v_google
    from public.il_oneriler where il_slug = v_slug;
  perform set_config('gezi.il_yukleme', '', true);
  return jsonb_build_object('slug', v_slug, 'yer', v_n, 'konum', v_konum, 'osm_konum', v_osm, 'google_konum', v_google, 'yeni', v_yeni);
end $$;
revoke execute on function public.icerik_il_taslak_yukle(jsonb) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- 3
drop function public.places_yenilenecekler(integer);
create function public.places_yenilenecekler(p_adet integer)
returns table (place_id text, il boolean)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_adet is null or p_adet not between 0 and 500 then
    raise exception 'p_adet 0–500' using errcode = '22023';
  end if;
  return query
    with dolu as (
      select k.place_id as pid, min(k.damga) as damga
      from public.google_koordinatlari k
      where k.damga is null or k.damga < public.places_yenileme_esigi()
      group by k.place_id
    ), bos as (
      select b.place_id as pid, min(b.damga) as damga
      from public.google_bos_koordinatlari b
      left join public.places_yenileme_deneme d on d.place_id = b.place_id
      where d.bulunamadi is null or (b.damga is not null and b.damga > d.bulunamadi)
      group by b.place_id
    ), il_dolu as (
      select o.place_id as pid, min(o.google_fetched_at) as damga
      from public.il_oneriler o
      left join public.places_yenileme_deneme d on d.place_id = o.place_id
      where o.konum_kaynagi = 'google_30g' and o.place_id is not null and o.lat is not null
        and o.google_fetched_at < public.places_yenileme_esigi()
        and (d.bulunamadi is null or o.google_fetched_at > d.bulunamadi)
      group by o.place_id
    ), il_bos as (
      select o.place_id as pid, min(o.google_fetched_at) as damga
      from public.il_oneriler o
      left join public.places_yenileme_deneme d on d.place_id = o.place_id
      where o.konum_kaynagi = 'google_30g' and o.place_id is not null and o.lat is null
        and (d.bulunamadi is null or (o.google_fetched_at is not null and o.google_fetched_at > d.bulunamadi))
      group by o.place_id
    ), kullanici as (
      select x.pid, x.damga, 0 as grup from dolu x
      union all
      select y.pid, y.damga, 1 from bos y where not exists (select 1 from dolu z where z.pid = y.pid)
    ), aday as (
      select k.pid, k.damga, k.grup from kullanici k
      union all
      select i.pid, i.damga, 2 from il_dolu i where not exists (select 1 from kullanici k where k.pid = i.pid)
      union all
      select j.pid, j.damga, 3 from il_bos j
       where not exists (select 1 from kullanici k where k.pid = j.pid)
         and not exists (select 1 from il_dolu i where i.pid = j.pid)
    ), secilen as (
      select a.pid, a.grup >= 2 as il,
             row_number() over (order by a.grup, (d.son_deneme is not null), a.damga nulls first, a.pid) as sira
      from aday a
      left join public.places_yenileme_deneme d on d.place_id = a.pid
      where d.son_deneme is null or d.son_deneme < now() - interval '20 hours'
      order by sira
      limit p_adet
    ), isaret as (
      insert into public.places_yenileme_deneme as d (place_id, son_deneme)
      select s.pid, now() from secilen s
      on conflict (place_id) do update set son_deneme = excluded.son_deneme
    )
    select s.pid, s.il from secilen s order by s.sira;
end;
$$;
revoke execute on function public.places_yenilenecekler(integer) from public, anon, authenticated;
grant execute on function public.places_yenilenecekler(integer) to service_role;

-- ---------------------------------------------------------------- 4
create or replace function public.places_koordinat_yenile(p_place_id text, p_lat double precision, p_lng double precision)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_adet integer;
  v_toplam integer := 0;
begin
  if p_place_id is null or p_place_id = '' or char_length(p_place_id) > 300 then
    raise exception 'place_id geçersiz' using errcode = '22023';
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'koordinat geçersiz' using errcode = '22023';
  end if;
  perform set_config('tripmate.koordinat_yenileme', 'evet', true);
  update public.places set lat = p_lat, lng = p_lng, google_fetched_at = now(), konum_bulunamadi = null
  where place_id = p_place_id and (lat is null or google_fetched_at < public.places_yenileme_esigi());
  get diagnostics v_adet = row_count;
  v_toplam := v_toplam + v_adet;
  update public.trips set lat = p_lat, lng = p_lng, google_fetched_at = now()
  where city_place_id = p_place_id and (lat is null or google_fetched_at < public.places_yenileme_esigi());
  get diagnostics v_adet = row_count;
  v_toplam := v_toplam + v_adet;
  update public.trips set hotel_lat = p_lat, hotel_lng = p_lng, hotel_fetched_at = now()
  where hotel_place_id = p_place_id
    and (hotel_lat is null or hotel_fetched_at is null or hotel_fetched_at < public.places_yenileme_esigi());
  get diagnostics v_adet = row_count;
  v_toplam := v_toplam + v_adet;
  update public.stays set lat = p_lat, lng = p_lng, google_fetched_at = now()
  where place_id = p_place_id
    and (lat is null or google_fetched_at is null or google_fetched_at < public.places_yenileme_esigi());
  get diagnostics v_adet = row_count;
  v_toplam := v_toplam + v_adet;
  -- #974: il önerisinin Google konumu (yalnız google_30g; OSM ve konumsuz satıra dokunulmaz). BO "son değişiklik" değişmez.
  perform set_config('gezi.il_yukleme', 'evet', true);
  update public.il_oneriler set lat = p_lat, lng = p_lng, google_fetched_at = now()
  where place_id = p_place_id and konum_kaynagi = 'google_30g'
    and (lat is null or google_fetched_at is null or google_fetched_at < public.places_yenileme_esigi());
  get diagnostics v_adet = row_count;
  v_toplam := v_toplam + v_adet;
  perform set_config('gezi.il_yukleme', '', true);
  update public.places_yenileme_deneme set bulunamadi = null where place_id = p_place_id and bulunamadi is not null;
  perform set_config('tripmate.koordinat_yenileme', '', true);
  return v_toplam;
end;
$$;
revoke execute on function public.places_koordinat_yenile(text, double precision, double precision) from public, anon, authenticated;
grant execute on function public.places_koordinat_yenile(text, double precision, double precision) to service_role;

-- ---------------------------------------------------------------- 5
-- 30 günü (p_gun, 30–32) geçen google_30g il satırının konumu boşalır; satır kalır. Döner: boşaltılan satır sayısı.
create function public.il_konum_bosalt(p_gun integer default 30)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_adet integer;
begin
  if p_gun is null or p_gun < 30 or p_gun > 32 then
    raise exception 'gün eşiği 30–32 olmalı' using errcode = '22023';
  end if;
  perform set_config('gezi.il_yukleme', 'evet', true);
  update public.il_oneriler o set lat = null, lng = null
  where o.konum_kaynagi = 'google_30g' and o.lat is not null
    and (o.google_fetched_at is null or o.google_fetched_at < now() - make_interval(days => p_gun));
  get diagnostics v_adet = row_count;
  perform set_config('gezi.il_yukleme', '', true);
  return v_adet;
end;
$$;
revoke execute on function public.il_konum_bosalt(integer) from public, anon, authenticated, service_role;

-- Gece kaydına `il_oneri` sayısı. Boş: o gece il adımı çalışmadı ya da düştü (öbür adımlar yine kalır).
alter table public.gece_temizligi_kayit add column il_oneri integer check (il_oneri >= 0);

create function public.gece_temizligi_il() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Adım hata verirse yalnız kendi yazdıkları geri alınır (alt işlem); gece işinin öbür adımları kalır. Loga yalnız hata kodu.
  begin
    new.il_oneri := public.il_konum_bosalt(30);
  exception when others then
    raise warning 'gece_temizligi_il başarısız: %', sqlstate;
    new.il_oneri := null;
  end;
  return new;
end;
$$;
revoke execute on function public.gece_temizligi_il() from public, anon, authenticated, service_role;

create trigger gece_temizligi_il before insert on public.gece_temizligi_kayit
  for each row execute function public.gece_temizligi_il();
