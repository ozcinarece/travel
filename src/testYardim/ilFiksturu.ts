// İl listesi fikstürleri (testler için tek dosya). İçerik dosyalarında (`icerik/iller/*.json`) konum yok: konum OSM'den ya da
// Google'dan gelir, yalnız veritabanında. Testte her yere YAKLAŞIK, elle verilmiş bir nokta konur (Google verisi değil):
// - Bolu: her satıra ilçesinin bilinen yerleşimine göre elle yazılmış nokta (#1056 tablosu).
// - Öbür iller: il merkezinden `merkeze_km` × 0,85 (kuş uçuşu) uzakta, ilçesinin yaklaşık yönünde (derece, kuzeyden saat yönünde);
//   bazı yerler kendi yönünde (`ozel`).
import { ilListesiYerleri, type V24Yer } from '@/features/yerler/haritaV24';

import boluIl from '../../icerik/iller/bolu.json';
import eskisehirIl from '../../icerik/iller/eskisehir.json';
import izmirIl from '../../icerik/iller/izmir.json';
import nevsehirIl from '../../icerik/iller/nevsehir.json';
import vanIl from '../../icerik/iller/van.json';

type Konum = { lat: number; lng: number };
/** İçerik dosyasının bir satırı (testin kullandığı alanlar). */
export type IlSatiri = { sira: number; ad: string; kategori: string; ilce: string | null; merkeze_km: number | null; neden?: string | null; osm?: string | null; place_id?: string | null; gorunur?: boolean };
export type IlDosyasi = { oneriler: IlSatiri[] };

/** Bolu merkezi (seyahat merkezi). */
export const BOLU_MERKEZ: Konum = { lat: 40.735, lng: 31.607 };

/** Bolu: yaklaşık noktalar (ilçe yerleşimi; Bolu merkezi ~40.735, 31.607). Anahtar `sira`. */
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

/** Bolu il listesinin satırları (gerçek dosya). */
export const BOLU_SATIRLARI = (boluIl as IlDosyasi).oneriler;

/**
 * Düzen yerleri (`ilListesiYerleri` gibi): görünür (uygulama sorgusu `gorunur = true`) ve kimlikli satırlar, `no` kimlikliler
 * arasındaki sıra; kimlik `bolu-<sira>`. #1442: o37 `gorunur: false` (konumu doğrulanamadı), 46 → 45; o6 ve o48 kimliksiz
 * (`place_id: null`, `osm` dolu), kimliksiz satır gösterilmez (#846 KK6; Ürün kararı a3,
 * https://github.com/ozcinarece/travel/issues/1442#issuecomment-7679602014), 45 → 43.
 */
export function boluYerleri(): (V24Yer & { merkeze_km: number | null })[] {
  return BOLU_SATIRLARI.filter((y) => y.place_id && y.gorunur !== false).map((y, i) => ({ place_id: `bolu-${y.sira}`, ad: y.ad, no: i + 1, lat: BOLU_NOKTA[y.sira][0], lng: BOLU_NOKTA[y.sira][1], ilce: y.ilce, kategori: y.kategori, merkeze_km: y.merkeze_km }));
}

/** Merkezden `kmYol` × 0,85 kuş uçuşu, `aci` yönünde (derece, kuzeyden saat yönünde) nokta. */
export function nokta(m: Konum, kmYol: number, aci: number): Konum {
  const d = kmYol * 0.85;
  const r = (aci * Math.PI) / 180;
  return { lat: m.lat + (d * Math.cos(r)) / 111.2, lng: m.lng + (d * Math.sin(r)) / (111.2 * Math.cos((m.lat * Math.PI) / 180)) };
}

/** Bütün satırlar (kimliksiz de) düzen yeri olarak: `no` = `sira`, kimlik `d<sira>` (#1011 testlerindeki biçim). */
export function dosyaYerleri(dosya: IlDosyasi, m: Konum, yon: Readonly<Record<string, number>>, ozel: Readonly<Record<number, number>> = {}): V24Yer[] {
  return dosya.oneriler.map((o) => ({ place_id: `d${o.sira}`, ad: o.ad, no: o.sira, ...nokta(m, o.merkeze_km ?? 0, ozel[o.sira] ?? yon[o.ilce ?? ''] ?? 0), ilce: o.ilce, kategori: o.kategori }));
}

/** Uygulamadaki yol: `ilListesiYerleri` (yalnız kimlikli satırlar, `no` kimlikliler arasındaki sıra); kimlik `<slug>-<sira>`. */
export function uygulamaYerleri(slug: string, dosya: IlDosyasi, m: Konum, yon: Readonly<Record<string, number>>, ozel: Readonly<Record<number, number>> = {}) {
  const satirlar = dosya.oneriler.filter((o) => o.gorunur !== false).map((o) => ({
    ...o,
    ilce: o.ilce ?? null,
    neden: o.neden ?? null,
    place_id: o.place_id ? `${slug}-${o.sira}` : null,
    primary_type: null,
    ...nokta(m, o.merkeze_km ?? 0, ozel[o.sira] ?? yon[o.ilce ?? ''] ?? 0),
  }));
  return ilListesiYerleri(satirlar, (k) => k);
}

/** Dört il: merkez, ilçe yönleri ve kendi yönündeki yerler (bilinen coğrafyaya göre yaklaşık). */
export const ILLER = {
  nevsehir: {
    dosya: nevsehirIl as IlDosyasi,
    merkez: { lat: 38.625, lng: 34.714 },
    yon: { Merkez: 95, Avanos: 55, Ürgüp: 110, Derinkuyu: 185, Gülşehir: 320, Hacıbektaş: 345, Kozaklı: 350 },
    ozel: { 8: 185 }, // Kaymaklı güneyde
  },
  van: {
    dosya: vanIl as IlDosyasi,
    merkez: { lat: 38.494, lng: 43.38 },
    yon: { Tuşba: 330, İpekyolu: 90, Edremit: 220, Gevaş: 210, Gürpınar: 150, Muradiye: 30, Erciş: 340, Çatak: 200, Çaldıran: 20, Bahçesaray: 220, Başkale: 140, '': 120 },
    ozel: { 2: 285, 7: 80, 15: 0, 23: 110, 28: 0 }, // Van Kalesi batıda, Erçek doğuda, Ayanis kuzeyde, Erek Dağı doğuda, Amik kuzeyde
  },
  izmir: {
    dosya: izmirIl as IlDosyasi,
    merkez: { lat: 38.419, lng: 27.129 },
    yon: { Konak: 0, Selçuk: 160, Bergama: 0, Çeşme: 265, Ödemiş: 110, Seferihisar: 225, Urla: 250, Tire: 130, Foça: 320, Çiğli: 350, Karaburun: 290 },
    ozel: { 16: 160, 41: 30 }, // Kadifekale güneyde, Kültürpark kuzeydoğuda
  },
  eskisehir: {
    dosya: eskisehirIl as IlDosyasi,
    merkez: { lat: 39.776, lng: 30.52 },
    yon: { Odunpazarı: 180, Tepebaşı: 330, Han: 190, Sivrihisar: 100, Seyitgazi: 200, Mihalıççık: 70, Çifteler: 120, İnönü: 270 },
    ozel: { 34: 150 }, // Karacahisar güneydoğuda
  },
} as const;
export type IlAnahtari = keyof typeof ILLER;

/** İlin uygulamadaki düzen yerleri (kimlikli satırlar) ve merkezi. */
export function ilYerleri(il: IlAnahtari) {
  const { dosya, merkez, yon, ozel } = ILLER[il];
  return { yerler: uygulamaYerleri(il, dosya, merkez, yon, ozel), merkez };
}
