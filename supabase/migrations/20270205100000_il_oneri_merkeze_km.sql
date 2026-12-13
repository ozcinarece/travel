-- #1526 (#1524 incelemesi): BO "+ Yer ekle" ile eklenen il önerisinin `merkeze_km`'si konumu yazıldığı anda doldurulur.
--
-- BO "+ Yer ekle" satırı yalnız `place_id` ve `primary_type` ile yazar (Autocomplete; konum yok, Google isteği yok). Konum
-- sonradan veritabanında yazılır: `il_google_konum_isaretle` (#984) satırı `google_30g` işaretler, `places-yenile`
-- `places_koordinat_yenile` (#974) ile konumu yazar. `merkeze_km` boş kaldığı için BO'daki "Merkez n/15" sayımı (#966 KK4,
-- `merkezSayisi`: görünür, konumlu, `merkeze_km` ≤ 15) bu satırı hiç saymıyordu. Konum istemciye hiç gelmediği için hesap
-- istemcide yapılamaz; konumu yazan her yolda çalışsın diye tetikleyicidedir.
--
-- `il_oneri_merkeze_km` (BEFORE INSERT OR UPDATE OF lat, lng): `merkeze_km` boş ve konum doluysa, satırın il merkezine kuş
-- uçuşu uzaklığı (km, 0,1'e yuvarlı) yazılır. Yöntem ve il merkezi kaynağı Rehber'in #1011 sayımıyla aynı
-- (`src/features/yerler/acilisKadraji.ts` `ilMerkezi`, `src/components/harita/geo.ts` `mesafeM`):
-- - İl merkezi: aynı ilin `merkeze_km`'si ≤ 2 (`IL_MERKEZI_KM`) olan görünür ve konumlu satırlarının enlem ve boylam ortancası
--   (çift sayıda ortadaki ikisinin ortalaması = `percentile_cont(0.5)`). Satırın kendisi girmez. Böyle satır yoksa (merkez
--   bilinmiyor) `merkeze_km` boş kalır.
-- - Uzaklık: haversine, R = 6371 km.
-- Dolu `merkeze_km`'ye dokunulmaz (Rehber'in dosyadaki değeri; aylık yenileme ve 30. günde boşalıp yeniden dolan konum aynı
-- değeri yeniden hesaplamaz). İçerik hattının yüklemesindeki (`icerik_il_taslak_yukle`, `gezi.il_yukleme`) INSERT'e
-- dokunulmaz: hat `merkeze_km`'yi dosyadan yazar (`scripts/icerik/il.mjs`), dosyada boşsa yüklemede boş kalır. Böyle bir
-- satırın konumu sonradan yeniden yazılırsa (UPDATE: `places_koordinat_yenile` ile google_30g yenilemesi) değer aynı kuralla
-- dolar; UPDATE yolu `gezi.il_yukleme` ile korunmaz (değer zararsız, kural aynı).
--
-- Yeni Google isteği yok: yalnız zaten yazılan konum kullanılır. Yetki değişmez: il satırına yalnız admin (RLS
-- `il_oneriler_admin`) ve sistem işleri (security definer) yazar; tetikleyici fonksiyonu kimse doğrudan çağıramaz.
--
-- Veri silen ya da var olan satırı güncelleyen ifade yok: yalnız `create function`, `revoke`, `create trigger`, `comment`.

create function public.il_oneri_merkeze_km() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_lat double precision;
  v_lng double precision;
  r constant double precision := 6371;
  h double precision;
begin
  if new.merkeze_km is not null or new.lat is null or new.lng is null then return new; end if;
  if tg_op = 'INSERT' and current_setting('gezi.il_yukleme', true) = 'evet' then return new; end if;
  select percentile_cont(0.5) within group (order by o.lat), percentile_cont(0.5) within group (order by o.lng)
    into v_lat, v_lng
    from public.il_oneriler o
   where o.il_slug = new.il_slug and o.id <> new.id and o.gorunur
     and o.lat is not null and o.lng is not null and o.merkeze_km <= 2;
  if v_lat is null then return new; end if;
  h := sin(radians(new.lat - v_lat) / 2) ^ 2 + cos(radians(v_lat)) * cos(radians(new.lat)) * sin(radians(new.lng - v_lng) / 2) ^ 2;
  new.merkeze_km := round((2 * r * asin(sqrt(h)))::numeric, 1);
  return new;
end $$;
revoke execute on function public.il_oneri_merkeze_km() from public, anon, authenticated, service_role;
comment on function public.il_oneri_merkeze_km() is
  '#1526: boş merkeze_km, konum yazılınca il merkezine (merkeze_km ≤ 2 görünür konumlu satırların ortancası) haversine km, 0,1.';

create trigger il_oneri_merkeze_km before insert or update of lat, lng on public.il_oneriler
  for each row execute function public.il_oneri_merkeze_km();
