// #1131 KK1: çevrimiçine dönüş penceresi. Bu pencerede sürmekte olan sorgu gelecek gibi davranılır (yer kartı iskeleti).
// #1378 KK3: pencereyi açıp kapatan mantık `baglanti.ts`'te, dönüşü izleyen tek yerde; burada yalnız okunur.
import { useSyncExternalStore } from 'react';

import { useCevrimdisi } from '@/lib/baglanti';
import { donusaAbone, donustaAyarla, donustaMi } from '@/lib/donusPenceresi';

/** Bağlantı yokken true; dönüş penceresi çevrimiçi sayılır (şerit hâlâ çevrimdışı der). */
export function useDonusteCevrimdisi(): boolean {
  const cevrimdisi = useCevrimdisi();
  const pencere = useSyncExternalStore(donusaAbone, donustaMi);
  return cevrimdisi && !pencere;
}

/** Testler için. */
export function donusPenceresiniSifirla(): void {
  donustaAyarla(false);
}
