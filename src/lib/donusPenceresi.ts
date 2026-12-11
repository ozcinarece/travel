// #1131 KK1 · #1378 KK3: çevrimiçine dönüş penceresinin durumu. Çevrimdışıyken ağdan bir başarı geldi, dönüş (2. başarı ya da
// 3 sn) bekleniyor. Pencereyi açıp kapatan tek yer `baglanti.ts` (`baglantiyiIzle`); harita (`haritaListe/donusPenceresi.ts`)
// yalnız okur. Durum ayrı dosyada, çünkü testler `baglanti.ts`'i taklit ediyor.
let donusta = false;
const dinleyiciler = new Set<() => void>();

export function donustaAyarla(deger: boolean): void {
  if (donusta === deger) return;
  donusta = deger;
  dinleyiciler.forEach((d) => d());
}

export function donustaMi(): boolean {
  return donusta;
}

export function donusaAbone(d: () => void): () => void {
  dinleyiciler.add(d);
  return () => {
    dinleyiciler.delete(d);
  };
}
