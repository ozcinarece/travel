// #53 → #758 KK1 harita stili (tüm haritalar, cihaz temasından bağımsız; UX önerileri kanvası r36 `nYer18` renkleri):
// zemin #EEF0EA, yeşil alan #D3E6C8, su #A9D2EA; anayol sarı dolgu #F7D88B + kenar #E2B65C, diğer yollar beyaz + #D2D5DB kenar;
// şehir (`administrative.locality`) ve semt adları açık. Kapalı kalan: Google işletme / POI ikonları ve etiketleri, bina blokları,
// toplu taşıma. Hem react-native-maps `customMapStyle` hem Google Maps JS `styles` aynı biçimi alır (web'de harita stili Cloud
// Console `mapId` ile — PRD; aynı renkler orada da girilmeli).
// #51: YALNIZ 6 haneli renk — Android 8 haneli hex'i #AARRGGBB okur (#ffffff80 → sarımsı). Test: haritaStili.test.ts.
export const HARITA_RENKLERI = {
  zemin: '#eef0ea',
  yesil: '#d3e6c8',
  su: '#a9d2ea',
  suAdi: '#5c8fad',
  anayol: '#f7d88b',
  anayolKenar: '#e2b65c',
  yol: '#ffffff',
  yolKenar: '#d2d5db',
  sehirAdi: '#4a5060',
  semtAdi: '#8a8f9c',
  adHale: '#ffffff',
};

const r = HARITA_RENKLERI;

export const ACIK_HARITA_STILI = [
  { elementType: 'geometry', stylers: [{ color: r.zemin }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: r.semtAdi }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: r.adHale }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ visibility: 'off' }] },
  // KK1: şehir adları açık (kanvas: "Bolu" 16/800 koyu gri).
  { featureType: 'administrative.locality', elementType: 'labels', stylers: [{ visibility: 'on' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: r.sehirAdi }] },
  { featureType: 'administrative.neighborhood', elementType: 'labels', stylers: [{ visibility: 'on' }] },
  { featureType: 'administrative.neighborhood', elementType: 'labels.text.fill', stylers: [{ color: r.semtAdi }] },
  // Yakın zoom'da bina blokları olmasın.
  { featureType: 'landscape.man_made', stylers: [{ visibility: 'off' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: r.zemin }] },
  { featureType: 'landscape.natural.landcover', elementType: 'geometry', stylers: [{ color: r.yesil }] },
  // Google işletme / POI ikonları ve etiketleri kapalı (mekanlar bizim pinlerimiz).
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  // Yeşil alan (park) geometrisi açık, etiketsiz.
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: r.yesil }] },
  { featureType: 'poi.park', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: r.yol }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ visibility: 'on' }, { color: r.yolKenar }] },
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: r.semtAdi }] },
  // KK1: anayol sarı dolgu + koyu sarı kenar.
  { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: r.anayol }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: r.anayolKenar }] },
  { featureType: 'road.local', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: r.su }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: r.suAdi }] },
];

/**
 * #310 KK5 (UX önerileri kanvası `Harita_GeziGunu`): gezi günü stili — açık stilin üstüne ara sokak adları (`road.local`)
 * açık. Semt / yerleşim adları açık stilde de açık (#758; Kapadokya'da Göreme, Ürgüp). POI'ler kapalı kalır. Etiket renkleri
 * kanvastan: sokak adı #5B6178, semt adı #4A5274. Sonraki kural öncekini ezer. Web'de stil `mapId` ile (Cloud Console); bu
 * dizi yalnız mobilde uygulanır.
 */
export const GEZI_RENKLERI = {
  sokakAdi: '#5b6178',
  semtAdi: '#4a5274',
};

export const GEZI_HARITA_STILI = [
  ...ACIK_HARITA_STILI,
  { featureType: 'administrative.neighborhood', elementType: 'labels.text.fill', stylers: [{ color: GEZI_RENKLERI.semtAdi }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: GEZI_RENKLERI.sokakAdi }] },
  { featureType: 'road.local', elementType: 'labels', stylers: [{ visibility: 'on' }] },
  { featureType: 'road.local', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
];

/**
 * #909 KK1 (UX önerileri kanvası `Harita_v32_Haritadan`, not `nHarita32`): Yer ekle ve sihirbaz haritasında Google'ın kendi yer
 * ikonları ve adları görünür, dokunulabilir. #964 KK7 (kanvas r47 `Harita_v37_Isimli`): adlar okunur gri, ikonlar renksiz gri.
 * #1020 KK1–KK2 (kanvas r48 `Harita_v38_TumYerler`, not `nHarita38`): yalnız gezilecek yer / ibadet / park değil, Google'ın BÜTÜN
 * yerleri (restoran, kafe, müze, dükkân, park, cami…) açık — `poi` katmanının etiketleri (ikon + ad) açılır; geometri (işletme
 * alanı gölgesi) kapalı kalır, park yeşili ve sokak adları açık stildeki gibi. Ad ve ikon gri `#5F6B7A` (kanvas 11/600; kalınlık
 * stille ayarlanamaz), ikon renksiz (Google ikonun biçimini değiştirtmez, yalnız rengini); bizim kategori pinlerimiz renkli ve
 * her zaman üstte (işaretçiler taban haritanın üstünde çizilir, KK3). Native'de ayrıca `showsPointsOfInterests` açık
 * (`Harita.native`). Plan günü ve Gezi günü haritaları bu stili almaz. Web'de stil `mapId` ile (#887); bu dizi yalnız mobilde.
 */
export const HARITADAN_RENKLERI = {
  yerAdi: '#5f6b7a',
};

const h = HARITADAN_RENKLERI;

/**
 * #1285 KK1 (UX önerileri kanvası r52 `Harita_v40_Genel`, not `nHarita40`): Google'a yakın sade zemin — açık gri kara #F1F3F4,
 * beyaz yollar (#DADCE0 kenar), yeşil park #CDE8C5, mavi su #AADAFF, anayol sarı #FDE293 (#F2C55C kenar). Yalnız Yer ekle ve
 * sihirbaz haritası (`haritadan`); Plan günü ve Gezi günü haritaları açık stilde kalır. Web'de stil `mapId`'den (aynı renkler
 * Cloud Console'da `EXPO_PUBLIC_GOOGLE_MAP_ID_YERLER` haritasına girilmeli).
 */
export const V40_ZEMIN = {
  zemin: '#f1f3f4',
  yesil: '#cde8c5',
  su: '#aadaff',
  yolKenar: '#dadce0',
  anayol: '#fde293',
  anayolKenar: '#f2c55c',
};

const z = V40_ZEMIN;

export const HARITADAN_HARITA_STILI = [
  ...ACIK_HARITA_STILI,
  { elementType: 'geometry', stylers: [{ color: z.zemin }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: z.zemin }] },
  { featureType: 'landscape.natural.landcover', elementType: 'geometry', stylers: [{ color: z.yesil }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: z.yesil }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ visibility: 'on' }, { color: z.yolKenar }] },
  { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: z.anayol }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: z.anayolKenar }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: z.su }] },
  { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'on' }] },
  { featureType: 'poi', elementType: 'labels.icon', stylers: [{ visibility: 'on' }, { saturation: -100 }] },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: h.yerAdi }] },
  { featureType: 'poi', elementType: 'labels.text.stroke', stylers: [{ color: r.adHale }] },
  // Park yeşili açık stildeki gibi (geometri); adı ve ikonu da diğer yerler gibi gri.
  { featureType: 'poi.park', elementType: 'labels', stylers: [{ visibility: 'on' }] },
  { featureType: 'poi.park', elementType: 'labels.icon', stylers: [{ visibility: 'on' }, { saturation: -100 }] },
  { featureType: 'poi.park', elementType: 'labels.text.fill', stylers: [{ color: h.yerAdi }] },
];

/**
 * #1285 KK9b (kanvas `Harita_v40_Kategori`): kategori seçiliyken Yer ekle ve sihirbaz haritası — `haritadan` zemini (renkler, park
 * yeşili) aynı, Google'ın yer etiketleri (`poi` ikon + ad, park adı dahil) kapalı. O kategorinin Google yerleri listedeki "Yakındaki
 * diğer yerler"den gri pin olarak çizilir. Native'de `showsPointsOfInterests` de kapalı (`Harita.native`).
 */
export const HARITADAN_KATEGORI_STILI = [
  ...HARITADAN_HARITA_STILI,
  { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'labels', stylers: [{ visibility: 'off' }] },
];

type Stil = 'acik' | 'gezi' | 'haritadan' | 'haritadanKategori' | undefined;

/**
 * `HaritaProps.stil` → stil dizisi: gezi günü haritası `gezi`, Yer ekle ve sihirbaz `haritadan` (kategori seçiliyken
 * `haritadanKategori`), diğer bütün haritalar açık.
 */
export function haritaStili(stil: Stil) {
  return stil === 'gezi' ? GEZI_HARITA_STILI : stil === 'haritadan' ? HARITADAN_HARITA_STILI : stil === 'haritadanKategori' ? HARITADAN_KATEGORI_STILI : ACIK_HARITA_STILI;
}

/** Google'ın yer etiketleri (`poi`) haritada açık mı: yalnız `haritadan` (native `showsPointsOfInterests`). */
export function googleYerleriAcik(stil: Stil): boolean {
  return stil === 'haritadan';
}

/**
 * #1020 KK1 (Ürün değişiklik isteği): web'de stil Cloud Console `mapId`'den gelir; bütün haritalar `GEZI_ACIK`'i kullanır. Google
 * yerleri (`poi`) yalnız Yer ekle ve sihirbaz haritasında (`haritadan`) açılsın diye o haritanın ayrı `mapId`'si var
 * (`EXPO_PUBLIC_GOOGLE_MAP_ID_YERLER`; Console'da yalnız onda `poi` açık). Tanımlı değilse `GEZI_ACIK`'e düşülür. Plan günü ve
 * Gezi günü haritaları hep `GEZI_ACIK`'te kalır.
 */
export const GEZI_ACIK = 'GEZI_ACIK';

/**
 * `HaritaProps.stil` → web `mapId`. `GEZI_YERLER` = `EXPO_PUBLIC_GOOGLE_MAP_ID_YERLER` (derlemede gömülür; boşsa yok). #1285 KK9b:
 * kategori seçiliyken (`haritadanKategori`) `poi`'nin kapalı olduğu `GEZI_ACIK` — mapId'li haritada stil JSON'u uygulanmadığı için
 * yer etiketleri yalnız mapId değişimiyle kapanır. Kütüphane o mapId'nin harita örneğine geçer (önbellekte yoksa yeni örnek kurar,
 * `Harita.web` `reuseMaps`) ve son kamera durumunu yeni örneğe taşır; eski kamera isteği yeniden uygulanmaz (`OdakGit`).
 */
export function webMapId(stil: Stil, yerlerId: string = process.env.EXPO_PUBLIC_GOOGLE_MAP_ID_YERLER ?? ''): string {
  const yerler = yerlerId.trim();
  return stil === 'haritadan' && yerler ? yerler : GEZI_ACIK;
}
