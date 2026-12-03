// Gerçek Bolu il listesi (`icerik/iller/bolu.json`) + her satıra ilçesinin bilinen yerleşimine göre YAKLAŞIK, elle yazılmış nokta
// (#1056 testindeki tablo; Google verisi değil). Dosyada konum yok: konum OSM'den ya da Google'dan, yalnız veritabanında.
import type { V24Yer } from '@/features/yerler/haritaV24';

import boluIl from '../../icerik/iller/bolu.json';

/** Bolu merkezi (seyahat merkezi). */
export const BOLU_MERKEZ = { lat: 40.735, lng: 31.607 };

/** Anahtar `sira`. */
export const BOLU_NOKTA: Readonly<Record<number, readonly [number, number]>> = {
  1: [40.606, 31.278], 2: [40.942, 31.748], 3: [40.656, 31.628], 4: [40.464, 31.207], 5: [40.611, 31.748], 6: [40.938, 32.076],
  7: [40.399, 30.783], 8: [40.736, 31.608], 9: [40.735, 31.607], 10: [40.443, 30.86], 11: [40.779, 31.518], 12: [40.733, 31.605],
  13: [40.442, 31.023], 14: [40.737, 31.61], 15: [40.463, 31.208], 16: [40.88, 31.71], 17: [40.7355, 31.6075], 18: [40.3995, 30.784],
  19: [40.3985, 30.782], 20: [40.4, 30.781], 21: [40.41, 31.57], 22: [40.78, 32.02], 23: [40.7365, 31.6065], 24: [40.605, 31.28],
  25: [40.4645, 31.2065], 26: [40.734, 31.606], 27: [40.607, 31.276], 28: [40.615, 31.68], 29: [40.75, 32.2], 30: [40.485, 31.24],
  31: [40.74, 31.6], 32: [40.7345, 31.6085], 33: [40.734, 31.604], 34: [40.42, 31.84], 35: [40.455, 30.735], 36: [40.8, 32.19],
  37: [40.4635, 31.2075], 38: [40.4628, 31.209], 39: [40.61, 31.53], 40: [40.738, 31.602], 41: [40.4632, 31.206], 42: [40.3992, 30.7835],
  43: [40.4638, 31.2072], 44: [40.3998, 30.7812], 45: [40.77, 32.03], 46: [40.745, 31.62], 47: [40.95, 31.85], 48: [40.785, 32.03],
};

type BoluSatiri = { sira: number; ad: string; kategori: string; ilce: string; merkeze_km: number | null; place_id?: string | null };

/** Düzen yerleri (`ilListesiYerleri` gibi): kimlikli satırlar, `no` kimlikliler arasındaki sıra; kimlik `bolu-<sira>`. */
export function boluYerleri(): (V24Yer & { merkeze_km: number | null })[] {
  return (boluIl as { oneriler: BoluSatiri[] }).oneriler
    .filter((y) => y.place_id)
    .map((y, i) => ({ place_id: `bolu-${y.sira}`, ad: y.ad, no: i + 1, lat: BOLU_NOKTA[y.sira][0], lng: BOLU_NOKTA[y.sira][1], ilce: y.ilce, kategori: y.kategori, merkeze_km: y.merkeze_km }));
}
