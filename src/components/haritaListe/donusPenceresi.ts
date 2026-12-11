// #1131 KK1: çevrimiçine dönüş penceresi — cihaz çevrimdışı sayılırken ağdan bir başarı geldi; `baglanti.ts` dönüşü (2. başarı ya
// da 3 sn) bekliyor. Bu pencerede sürmekte olan sorgu gelecek gibi davranılır (yer kartı iskeleti). #1378 KK3: pencereyi dönüşü
// sayan `baglantiyiIzle` açıp kapatır (`lib/donusDurumu.ts`); burada ayrı bir önbellek dinleyicisi yok.
import { useCevrimdisi } from '@/lib/baglanti';
import { donusuAyarla, useDonuyor } from '@/lib/donusDurumu';

/** Bağlantı yokken true; dönüş penceresi çevrimiçi sayılır (şerit hâlâ çevrimdışı der). */
export function useDonusteCevrimdisi(): boolean {
  const cevrimdisi = useCevrimdisi();
  const donuyor = useDonuyor();
  return cevrimdisi && !donuyor;
}

/** Testler için. */
export function donusPenceresiniSifirla(): void {
  donusuAyarla(false);
}
