-- #1535 (#1533 incelemesi): BO'dan eklenen yer kendiliğinden Google konumu alır; tetikleyicinin yazdığı `merkeze_km` konumla
-- birlikte yaşar.
--
-- 1. İşaret DB'de (KK1). BO "+ Yer ekle" (`ilOneriEkle`) satırı yalnız `place_id` ve `primary_type` ile, konumsuz ve `osm`'siz
--    yazar; `konum_kaynagi` gönderilmez. `il_oneri_merkeze_km` tetikleyicisi INSERT'te böyle bir satıra (`osm` boş,
--    `place_id` dolu, konum boş, `konum_kaynagi` boş) `konum_kaynagi = 'google_30g'` koyar. İçerik hattının yüklemesi
--    (`icerik_il_taslak_yukle`, `gezi.il_yukleme`) ve `osm`'li satır değişmez. Konumlu eklenen satıra konmaz
--    (`il_oneriler_google_damga`: Google konumu damgasız olamaz). Konumu `places-yenile` mevcut `il_bos` grubuyla getirir
--    (#974; yalnız görünür satır ve yayındaki liste, #990; 404 alan bir daha denenmez, #329); `places_koordinat_yenile`
--    konumu yazınca `merkeze_km` dolar. `il_google_konum_isaretle` (#984) elle çalıştırmaya gerek kalmaz; değişmedi.
-- 2. Değerin kaynağı (KK2). `il_oneriler.merkeze_km_turetilmis`: `merkeze_km`'yi tetikleyici konumdan hesapladıysa true.
--    - İşaretli değer konum her yeniden yazıldığında (UPDATE OF lat, lng; `places_koordinat_yenile` 25 günlük yenileme dahil)
--      yeniden hesaplanır; il merkezi o an bilinmiyorsa boşalır.
--    - Konum boşalınca (`il_konum_bosalt`, 30. gün) işaretli değer de boşalır; konum yeniden yazılınca yeniden dolar.
--    - İşaretsiz dolu değer (hattın dosyadan getirdiği ya da admin'in elle yazdığı) bugünkü gibi değişmez. Hat INSERT'i işareti
--      hep false yazar.
--    - İşareti yalnız tetikleyici koyar: INSERT'te ve UPDATE'te istemcinin yazdığı `merkeze_km_turetilmis` yok sayılır.
--      `merkeze_km`'yi değiştiren yazım (admin) işareti kaldırır (değer artık konumdan türetilmiş değil); admin `null` yazarsa
--      ve konum doluysa değer aynı yazımda yeniden hesaplanıp işaretlenir. Admin olmayan hesap
--      il satırına hiç yazamaz (RLS `il_oneriler_admin`, değişmedi).
--    Tetikleyici artık `merkeze_km` ve `merkeze_km_turetilmis` yazımında da çalışır (işaret korunması için).
-- 3. `asin(least(1, sqrt(h)))` (KK3): kayan nokta hatasıyla h > 1 olunca `asin` hata verip `places_koordinat_yenile`
--    UPDATE'ini bütünüyle düşürmesin.
--
-- Var olan satırlara geri dönük işaret konmaz: yeni sütun varsayılanı false, `konum_kaynagi` yalnız yeni INSERT'te. #1533'ten
-- bu yana tetikleyicinin doldurduğu değerler işaretsiz kalır (dokunulmaz). Yeni Google isteği yok (yalnız yazılan konum);
-- BO yeri başına ayda ~1,2 Place Details Essentials (`location`), kullanıcı başına 0.
--
-- Veri silen ya da var olan satırı güncelleyen ifade yok: yeni sütun (varsayılanlı), kısıt, `create or replace function`,
-- `create or replace trigger`, `comment`, `revoke`.

alter table public.il_oneriler
  add column merkeze_km_turetilmis boolean not null default false,
  add constraint il_oneriler_merkeze_km_turetilmis check (not merkeze_km_turetilmis or merkeze_km is not null);
comment on column public.il_oneriler.merkeze_km_turetilmis is
  '#1535: merkeze_km tetikleyicide konumdan hesaplandı; konum yeniden yazılınca yeniden hesaplanır, konum boşalınca boşalır. Yalnız tetikleyici yazar.';

create or replace function public.il_oneri_merkeze_km() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_lat double precision;
  v_lng double precision;
  r constant double precision := 6371;
  h double precision;
begin
  if tg_op = 'INSERT' then
    new.merkeze_km_turetilmis := false;
    -- İçerik hattının yüklemesi: merkeze_km ve konum_kaynagi dosyadan; dokunulmaz.
    if current_setting('gezi.il_yukleme', true) = 'evet' then return new; end if;
    -- #1535 KK1: BO "+ Yer ekle" (OSM'siz, place_id'li, konumsuz) Google konumu alacak satırdır.
    if new.osm is null and new.place_id is not null and new.lat is null and new.konum_kaynagi is null then
      new.konum_kaynagi := 'google_30g';
    end if;
  elsif new.merkeze_km is distinct from old.merkeze_km then
    -- Değeri yazan kendisi verdi: türetilmiş değil.
    new.merkeze_km_turetilmis := false;
  else
    new.merkeze_km_turetilmis := old.merkeze_km_turetilmis;
  end if;
  if new.lat is null or new.lng is null then
    -- #1535 KK2: konum boşalınca türetilmiş değer de boşalır.
    if new.merkeze_km_turetilmis then
      new.merkeze_km := null;
      new.merkeze_km_turetilmis := false;
    end if;
    return new;
  end if;
  if new.merkeze_km is not null and not new.merkeze_km_turetilmis then return new; end if;
  select percentile_cont(0.5) within group (order by o.lat), percentile_cont(0.5) within group (order by o.lng)
    into v_lat, v_lng
    from public.il_oneriler o
   where o.il_slug = new.il_slug and o.id <> new.id and o.gorunur
     and o.lat is not null and o.lng is not null and o.merkeze_km <= 2;
  if v_lat is null then
    new.merkeze_km := null;
    new.merkeze_km_turetilmis := false;
    return new;
  end if;
  h := sin(radians(new.lat - v_lat) / 2) ^ 2 + cos(radians(v_lat)) * cos(radians(new.lat)) * sin(radians(new.lng - v_lng) / 2) ^ 2;
  new.merkeze_km := round((2 * r * asin(least(1, sqrt(h))))::numeric, 1);
  new.merkeze_km_turetilmis := true;
  return new;
end $$;
revoke execute on function public.il_oneri_merkeze_km() from public, anon, authenticated, service_role;
comment on function public.il_oneri_merkeze_km() is
  '#1526/#1535: BO eklemesine google_30g; boş ya da türetilmiş merkeze_km konum yazılınca il merkezine haversine km (0,1), konum boşalınca türetilmiş değer boşalır.';

create or replace trigger il_oneri_merkeze_km
  before insert or update of lat, lng, merkeze_km, merkeze_km_turetilmis on public.il_oneriler
  for each row execute function public.il_oneri_merkeze_km();
