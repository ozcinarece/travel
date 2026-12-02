// #928 KK5: şehir eşleştirmesi tek yerde. `sorgular.ts` (ağır sorgu modülü) buradan yeniden dışa aktarır; şehir kapağı
// (`sehirKapaklari.ts`) da bunu kullanır, kopyası yok.
import { konumVar } from '@/lib/konum';

type EslesenSehir = { ad: string; lat: number | null; lng: number | null };

/** Seçili Google şehrini bir şehirle eşleştir: ad eşitliği ya da merkeze 25 km. */
export function sehirEslestir<T extends EslesenSehir>(
  sehirler: readonly T[] | undefined,
  secim: { ad: string; lat: number | null; lng: number | null } | null,
): T | undefined {
  if (!sehirler || !secim) return undefined;
  const ad = secim.ad.trim().toLocaleLowerCase('tr');
  const adla = sehirler.find((s) => s.ad.toLocaleLowerCase('tr') === ad);
  if (adla) return adla;
  // #318: seyahat koordinatı boşaldıysa yalnız adla eşleşir.
  const { lat, lng } = secim;
  if (lat === null || lng === null) return undefined;
  // #205 Parça 1: şehrin konumu boşaldıysa (gece temizliği) yalnız adla eşleşir.
  return sehirler.find((s) => konumVar(s) && Math.hypot((s.lat - lat) * 111, (s.lng - lng) * 111 * Math.cos((lat * Math.PI) / 180)) <= 25);
}
