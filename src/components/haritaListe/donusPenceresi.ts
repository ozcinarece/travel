// #1131 KK1: çevrimiçine dönüş penceresi — cihaz çevrimdışı sayılırken ağdan bir başarı geldi; `baglanti.ts` dönüşü (2. başarı ya
// da 3 sn) bekliyor. Bu pencerede sürmekte olan sorgu gelecek gibi davranılır (yer kartı iskeleti). Pencere yalnız haritada
// gerekiyor; `baglanti.ts` davet girişi paketinde olduğu için ayrı dosyada (#550 KK2 bütçesi).
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';

import { agHatasi, useCevrimdisi } from '@/lib/baglanti';

type Olay = { type: string; action?: { type: string; error?: unknown; manual?: boolean } };

let donuyor = false;
const dinleyiciler = new Set<() => void>();
function ayarla(deger: boolean) {
  if (donuyor === deger) return;
  donuyor = deger;
  dinleyiciler.forEach((d) => d());
}

/** Bağlantı yokken true; dönüş penceresi çevrimiçi sayılır (şerit hâlâ çevrimdışı der). */
export function useDonusteCevrimdisi(): boolean {
  const cevrimdisi = useCevrimdisi();
  const qc = useQueryClient();
  useEffect(() => {
    if (!cevrimdisi) {
      ayarla(false);
      return;
    }
    const olay = (o: Olay) => {
      const a = o.type === 'updated' ? o.action : undefined;
      if (!a) return;
      if (a.type === 'success' && !a.manual) ayarla(true);
      else if ((a.type === 'failed' || a.type === 'error') && agHatasi(a.error)) ayarla(false);
    };
    const sorgular = qc.getQueryCache().subscribe((o) => olay(o as Olay));
    const islemler = qc.getMutationCache().subscribe((o) => olay(o as Olay));
    return () => {
      sorgular();
      islemler();
    };
  }, [cevrimdisi, qc]);
  const pencere = useSyncExternalStore(
    (d) => {
      dinleyiciler.add(d);
      return () => dinleyiciler.delete(d);
    },
    () => donuyor,
  );
  return cevrimdisi && !pencere;
}

/** Testler için. */
export function donusPenceresiniSifirla(): void {
  ayarla(false);
}
