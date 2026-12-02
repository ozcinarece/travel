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
 * ikonları ve adları görünür, dokunulabilir; açık stilin üstüne yalnız gezilecek yer (`poi.attraction`: müze, anıt, kule),
 * ibadet yeri ve park katmanı açılır — işletmeler, okul, hastane, resmi kurum kapalı kalır.
 * #964 KK7 (kanvas r47 `Harita_v37_Isimli`): adlar okunur gri (#7C8494, beyaz hale), ikonlar renksiz gri (soluk değil) — ekran
 * "az yer var" gibi görünmesin; bizim kategori pinlerimiz renkli kalır. Google ikonun biçimini değiştirtmez, yalnız rengini.
 * Web'de stil `mapId` ile (#887); bu dizi yalnız mobilde uygulanır.
 */
export const HARITADAN_RENKLERI = {
  yerAdi: '#7c8494',
  parkAdi: '#7c8494',
};

const h = HARITADAN_RENKLERI;

export const HARITADAN_HARITA_STILI = [
  ...ACIK_HARITA_STILI,
  { featureType: 'poi.attraction', elementType: 'labels', stylers: [{ visibility: 'on' }] },
  { featureType: 'poi.attraction', elementType: 'labels.icon', stylers: [{ visibility: 'on' }, { saturation: -100 }] },
  { featureType: 'poi.attraction', elementType: 'labels.text.fill', stylers: [{ color: h.yerAdi }] },
  { featureType: 'poi.place_of_worship', elementType: 'labels', stylers: [{ visibility: 'on' }] },
  { featureType: 'poi.place_of_worship', elementType: 'labels.icon', stylers: [{ visibility: 'on' }, { saturation: -100 }] },
  { featureType: 'poi.place_of_worship', elementType: 'labels.text.fill', stylers: [{ color: h.yerAdi }] },
  { featureType: 'poi.park', elementType: 'labels', stylers: [{ visibility: 'on' }] },
  { featureType: 'poi.park', elementType: 'labels.icon', stylers: [{ visibility: 'on' }, { saturation: -100 }] },
  { featureType: 'poi.park', elementType: 'labels.text.fill', stylers: [{ color: h.parkAdi }] },
];

/** `HaritaProps.stil` → stil dizisi: gezi günü haritası `gezi`, Yer ekle ve sihirbaz `haritadan`, diğer bütün haritalar açık. */
export function haritaStili(stil: 'acik' | 'gezi' | 'haritadan' | undefined) {
  return stil === 'gezi' ? GEZI_HARITA_STILI : stil === 'haritadan' ? HARITADAN_HARITA_STILI : ACIK_HARITA_STILI;
}
