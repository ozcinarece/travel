// #1131 KK1 dönüş penceresi: cihaz çevrimdışı sayılırken ağdan bir başarı geldi, dönüş (2. başarı ya da 3 sn) bekleniyor. Haritada
// bu pencerede sürmekte olan sorgu gelecek gibi davranılır (yer kartı iskeleti). #1378 KK3: pencereyi yalnız dönüşü sayan
// `baglantiyiIzle` (`baglanti.ts`) açıp kapatır; burası yalnız durumu tutar, kendi dinleyicisi yok.
import { useSyncExternalStore } from 'react';

let donuyor = false;
const dinleyiciler = new Set<() => void>();

function abone(d: () => void) {
  dinleyiciler.add(d);
  return () => {
    dinleyiciler.delete(d);
  };
}

export function donusuAyarla(deger: boolean): void {
  if (donuyor === deger) return;
  donuyor = deger;
  dinleyiciler.forEach((d) => d());
}

/** Hook dışı okuma (testler için). */
export function donuyorMu(): boolean {
  return donuyor;
}

/** Dönüş penceresi açık mı (çevrimdışıyken ağdan başarı geldi, dönüş bekleniyor)? */
export function useDonuyor(): boolean {
  return useSyncExternalStore(abone, () => donuyor);
}
