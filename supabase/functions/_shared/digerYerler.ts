// #1020 Harita v38 (UX önerileri kanvası r48 `Harita_v38_Liste`, not `nHarita38`): Yer ekle ve sihirbaz listesinde önerilerimizin
// altındaki "Yakındaki diğer yerler" bölümünün kategori eşlemesi — KK6: TEK YER. Uygulamanın kategori sekmesi (il kategorisi;
// `null` = Hepsi) → Nearby Search (New) isteğinin tipleri (`includedTypes`, Table A; en çok 50) ve cevabın birincil tip süzgeci
// (Google `types` listesine kendine yanlış tip ekleyen işletme başka sekmeye düşmesin). Saf modül: import yok, Deno'da ve
// jest'te aynı dosya (testi `src/features/yerler/__tests__/haritaV38_1020.test.ts`).
//
// Kanvas eşlemesi (KK6): Yemek → restoran, kafe dışı yemek yerleri · Tatlı ve kahve → kafe, pastane · Tarih → müze, cami,
// tarihi yer · Doğa → park · Çarşı → AVM, pazar, mağaza (dokuz tip; Ürün, soru 8). Müze sekmesi Tarih'in müze kısmı. Manzara
// ve Aktivite sekmelerinin KK6'da karşılığı yok: o sekmelerde bölüm yok (null). Her sekme kendi `istek` tipleriyle ayrı çağrı
// yapar (Ürün değişiklik isteği 2: tek `hepsi` havuzu 20 popüler sonuçta Tarih / Doğa'yı boşaltıyordu); Hepsi birleşik çağrı.

/** Sekme → eşleme. İstek tipleri canlıda kullanılan ya da Ürün'ün belirlediği Table A tipleri. */
type Esleme = { istek: readonly string[]; birincil: (tip: string) => boolean };

const YEMEK = new Set([
  'restaurant',
  'kebab_shop',
  'steak_house',
  'diner',
  'food_court',
  'meal_takeaway',
  'deli',
  'sandwich_shop',
  'cafeteria',
]);
const TATLI_KAHVE = new Set(['cafe', 'coffee_shop', 'bakery', 'tea_house', 'dessert_shop', 'confectionery', 'ice_cream_shop', 'coffee_roastery', 'coffee_stand', 'cat_cafe', 'dog_cafe']);
const MUZE = new Set(['museum', 'art_museum', 'history_museum', 'art_gallery']);
const TARIHI = new Set(['tourist_attraction', 'historical_landmark', 'historical_place', 'cultural_landmark', 'monument', 'sculpture', 'castle']);
const IBADET = new Set(['mosque', 'church', 'synagogue', 'hindu_temple', 'place_of_worship']);
const DOGA = new Set(['park', 'city_park', 'state_park', 'national_park', 'dog_park', 'garden', 'botanical_garden', 'zoo', 'hiking_area', 'wildlife_park', 'beach']);
// Soru 8 (Ürün kararı): Çarşı yalnız bu dokuz tip — `store` ve bütün `*_store` (market zinciri, kırtasiye…) fazla geniş.
const CARSI_TIPLERI = ['shopping_mall', 'market', 'farmers_market', 'flea_market', 'department_store', 'gift_shop', 'book_store', 'clothing_store', 'jewelry_store'] as const;
const CARSI = new Set<string>(CARSI_TIPLERI);

const yemekMi = (p: string) => YEMEK.has(p) || p.endsWith('_restaurant');
const tatliKahveMi = (p: string) => TATLI_KAHVE.has(p);
const muzeMi = (p: string) => MUZE.has(p);
const tarihMi = (p: string) => MUZE.has(p) || TARIHI.has(p) || IBADET.has(p);
const dogaMi = (p: string) => DOGA.has(p);
const carsiMi = (p: string) => CARSI.has(p);

const ESLEME: Record<string, Esleme | null> = {
  yemek: { istek: ['restaurant'], birincil: yemekMi },
  tatli_kahve: { istek: ['cafe', 'coffee_shop', 'bakery', 'tea_house', 'dessert_shop'], birincil: tatliKahveMi },
  tarih: { istek: ['museum', 'tourist_attraction', 'historical_landmark', 'cultural_landmark', 'monument', 'mosque', 'church', 'synagogue'], birincil: tarihMi },
  muze: { istek: ['museum', 'art_gallery'], birincil: muzeMi },
  doga: { istek: ['park', 'garden', 'botanical_garden', 'zoo', 'national_park'], birincil: dogaMi },
  carsi: { istek: CARSI_TIPLERI, birincil: carsiMi },
  manzara: null,
  aktivite: null,
};

const SEKMELER = ['yemek', 'tatli_kahve', 'tarih', 'doga', 'carsi'] as const;

/** Hepsi: beş sekmenin birleşimi (Müze Tarih'in içinde). */
const HEPSI: Esleme = {
  istek: [...new Set(SEKMELER.flatMap((k) => ESLEME[k]!.istek))],
  birincil: (p) => SEKMELER.some((k) => ESLEME[k]!.birincil(p)),
};

/** İstemcinin gönderdiği sekme: `hepsi` ya da il kategorisi. */
export const DIGER_SEKMELERI = ['hepsi', ...Object.keys(ESLEME)] as const;

/** Sekmenin eşlemesi; bölümü olmayan (Manzara, Aktivite) ya da tanınmayan sekmede null. */
export function digerEslemesi(sekme: string): Esleme | null {
  if (sekme === 'hepsi') return HEPSI;
  return Object.hasOwn(ESLEME, sekme) ? ESLEME[sekme] : null;
}

/** Yerin birincil tipi bu sekmeye giriyor mu (boş tip girmez). */
export function digerSekmesindeMi(sekme: string, primaryType: string | null | undefined): boolean {
  const e = digerEslemesi(sekme);
  return !!e && !!primaryType && e.birincil(primaryType);
}

/**
 * KK9: istemciye giden en dar biçim — Google'ın adı yalnız ekranda (PRD §7). #1029 KK4: tip yalnız burada tanımlı; uygulama
 * (`src/features/yerler/api.ts`) buradan yeniden dışa verir.
 */
export type DigerYer = { place_id: string; ad: string; lat: number; lng: number; primary_type: string | null };

/** KK6: Nearby cevabından sekmeye girmeyen birincil tipler düşer; sıra (popülerlik) korunur, en çok 20. */
export function digerSuz(sekme: string, yerler: readonly DigerYer[]): DigerYer[] {
  return yerler.filter((y) => digerSekmesindeMi(sekme, y.primary_type)).slice(0, 20);
}

/**
 * #1029 KK3: Google'ın kesin (4xx) hatası istemciye 422 olarak döner; istemci 4xx'i yeniden denemez (aynı istek aynı hatayı alır,
 * günlük `nearby` sınırından boşuna ikinci hak düşerdi). Google 429 (kota) ve 5xx geçicidir: 502, istemci bir kez yeniden dener.
 * Bizim günlük sınırımız (429) bu yolda değil, `sinirKontrol`'de.
 */
export const DIGER_KESIN_HATA = 422;
export function digerGoogleHataDurumu(googleDurumu: number): number {
  return googleDurumu >= 400 && googleDurumu < 500 && googleDurumu !== 429 ? DIGER_KESIN_HATA : 502;
}
