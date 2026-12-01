// #737 KK16: BO › Yol fiyatları — saf yardımcılar (satır ↔ form). Fiyatlar veritabanında kuruş; formda ₺ (tamsayı ya da
// "1.250,50"). Bilet fiyatları kişi başı TEK YÖN, süre kapıdan kapıya dakika; köprü/otoyol otomobil tek yön.
import { sayiBicimi, tutarAyristir, yaklasikPara } from '@/features/harcama/hesap';

import { ty } from './metin';

export const YOL_TURLERI = ['tren', 'otobus', 'ucak'] as const;
export type YolTuru = (typeof YOL_TURLERI)[number];

export type YolAyarlari = { benzin_kurus: number; tuketim_l_100km: number; guncellendi: string };

export type YolCifti = {
  id: string;
  ad_a: string;
  ad_b: string;
  kopru_otoyol_kurus: number | null;
  guncellendi: string;
} & {
  [K in `${YolTuru}_min_kurus` | `${YolTuru}_max_kurus` | `${YolTuru}_dakika`]: number | null;
} & {
  [K in `${YolTuru}_alt`]: string | null;
};

export const YOL_CIFTI_ALANLARI =
  'id, ad_a, ad_b, kopru_otoyol_kurus, tren_min_kurus, tren_max_kurus, tren_dakika, tren_alt, otobus_min_kurus, otobus_max_kurus, otobus_dakika, otobus_alt, ucak_min_kurus, ucak_max_kurus, ucak_dakika, ucak_alt, guncellendi';

/** Kuruş → formdaki ₺ metni ("1.250" ya da "1.250,50"); boşsa "". */
export function tlMetni(kurus: number | null | undefined): string {
  return kurus == null ? '' : sayiBicimi(kurus);
}

/** Formdaki ₺ metni → kuruş. Boş → null; okunamazsa undefined (hatalı alan). Sıfır geçerli (ör. köprüsüz yol). */
export function kurusa(metin: string): number | null | undefined {
  const t = metin.trim();
  if (!t) return null;
  if (/^0+([.,]0+)?$/.test(t)) return 0;
  return tutarAyristir(t) ?? undefined;
}

/** Dakika metni → sayı (1–2880). Boş → null; okunamazsa undefined. */
export function dakikaya(metin: string): number | null | undefined {
  const t = metin.trim();
  if (!t) return null;
  if (!/^\d{1,4}$/.test(t)) return undefined;
  const n = Number(t);
  return n >= 1 && n <= 2880 ? n : undefined;
}

export type TurFormu = { min: string; max: string; dakika: string; alt: string };
export type CiftFormu = { kopru: string } & Record<YolTuru, TurFormu>;

export function ciftFormu(c: YolCifti): CiftFormu {
  const tur = (t: YolTuru): TurFormu => ({
    min: tlMetni(c[`${t}_min_kurus`]),
    max: tlMetni(c[`${t}_max_kurus`]),
    dakika: c[`${t}_dakika`] == null ? '' : String(c[`${t}_dakika`]),
    alt: c[`${t}_alt`] ?? '',
  });
  return { kopru: tlMetni(c.kopru_otoyol_kurus), tren: tur('tren'), otobus: tur('otobus'), ucak: tur('ucak') };
}

export type CiftAlanlari = Omit<YolCifti, 'id' | 'ad_a' | 'ad_b' | 'guncellendi'>;

/**
 * Form → yazılacak alanlar ya da hatalı alanların listesi (`kopru`, `tren.min` …). Bir türün fiyatları ve süresi birlikte
 * doludur ya da birlikte boş; en az ≤ en çok; alt satır fiyatsız olmaz (veritabanı kısıtlarıyla aynı).
 */
export function ciftAlanlari(f: CiftFormu): { alanlar: CiftAlanlari } | { hatalar: string[] } {
  const hatalar: string[] = [];
  const kopru = kurusa(f.kopru);
  if (kopru === undefined) hatalar.push('kopru');
  const alanlar = { kopru_otoyol_kurus: kopru ?? null } as CiftAlanlari;
  for (const t of YOL_TURLERI) {
    const g = f[t];
    const min = kurusa(g.min);
    const max = kurusa(g.max);
    const dk = dakikaya(g.dakika);
    const alt = g.alt.trim().slice(0, 80) || null;
    if (min === undefined) hatalar.push(`${t}.min`);
    if (max === undefined) hatalar.push(`${t}.max`);
    if (dk === undefined) hatalar.push(`${t}.dakika`);
    const dolu = [min, max, dk].filter((x) => x != null).length;
    if (dolu > 0 && dolu < 3) {
      if (min == null) hatalar.push(`${t}.min`);
      if (max == null) hatalar.push(`${t}.max`);
      if (dk == null) hatalar.push(`${t}.dakika`);
    }
    if (min != null && max != null && min > max) hatalar.push(`${t}.max`);
    if (alt && dolu === 0) hatalar.push(`${t}.alt`);
    alanlar[`${t}_min_kurus`] = min ?? null;
    alanlar[`${t}_max_kurus`] = max ?? null;
    alanlar[`${t}_dakika`] = dk ?? null;
    alanlar[`${t}_alt`] = alt;
  }
  return hatalar.length ? { hatalar: [...new Set(hatalar)] } : { alanlar };
}

/** Benzin ₺/L metni → kuruş (> 0); tüketim L/100 km metni → 1–30 arası, bir ondalık. Okunamazsa undefined. */
export function benzinKurusu(metin: string): number | undefined {
  const k = kurusa(metin);
  return k != null && k >= 100 && k <= 100000 ? k : undefined;
}

export function tuketime(metin: string): number | undefined {
  const n = Number(metin.trim().replace(',', '.'));
  return metin.trim() && Number.isFinite(n) && n >= 1 && n <= 30 ? Math.round(n * 10) / 10 : undefined;
}

/** Tüketim gösterimi: 7 → "7", 6.5 → "6,5". */
export function tuketimMetni(n: number): string {
  return String(n).replace('.', ',');
}

/** "2026-11-29" → "29 Kasım 2026" (BO güncelleme tarihi). */
export function tarihMetni(gun: string): string {
  const [y, a, g] = gun.split('-').map(Number);
  if (!y || !a || !g) return gun;
  return new Date(Date.UTC(y, a - 1, g)).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** Liste sırası: ilk şehre, sonra ikinciye göre (Türkçe). */
export function ciftSirasi(a: Pick<YolCifti, 'ad_a' | 'ad_b'>, b: Pick<YolCifti, 'ad_a' | 'ad_b'>): number {
  return a.ad_a.localeCompare(b.ad_a, 'tr') || a.ad_b.localeCompare(b.ad_b, 'tr');
}

// ---------------------------------------------------------------- #788 KK4: gerçek tutarla öğrenme (yalnız toplam)

/**
 * `yol_cifti_istatistikleri()` satırı: çift başına kesinleşen yol harcaması; N < 3 ise ortancalar boş gelir. #811 KK1: sapma
 * işaretli, (gerçek − tahmin) / gerçek, %: artı → tahmin düşük kaldı, eksi → tahmin yüksek kaldı.
 */
export type YolCiftIstatistigi = {
  yol_cifti_id: string;
  kesinlesen: number;
  ortanca_gercek_kurus: number | null;
  ortanca_sapma_yuzde: number | null;
};

/** En az bu kadar kesinleşme yoksa ortanca gösterilmez ("—"). */
export const ISTATISTIK_ESIGI = 3;

/**
 * Çift kartındaki tek satır. Hiç kesinleşme yok → "Kesinleşen: —"; 1–2 → "Kesinleşen 2 · —" (#801 KK2, N görünür); 3 ve üstü →
 * "Kesinleşen 7 · ortanca gerçek 3.121 ₺ · ortanca sapma +%9" (#801 KK3, tam lira; #811 KK1 işaretli, 0'da "%0").
 */
export function ogrenmeMetni(i: YolCiftIstatistigi | null | undefined): string {
  if (!i || i.kesinlesen <= 0) return ty('yol.ogrenmeYok');
  if (i.kesinlesen < ISTATISTIK_ESIGI || i.ortanca_gercek_kurus == null || i.ortanca_sapma_yuzde == null) {
    return ty('yol.ogrenmeAz', { n: i.kesinlesen });
  }
  return ty('yol.ogrenme', { n: i.kesinlesen, gercek: yaklasikPara(i.ortanca_gercek_kurus), sapma: sapmaMetni(i.ortanca_sapma_yuzde) });
}

/** #811 KK1: "+%9" (tahmin düşük kaldı), "−%4" (tahmin yüksek kaldı), "%0" (Genel bakış `degisimMetni` yazımı). */
export function sapmaMetni(yuzde: number): string {
  return yuzde > 0 ? `+%${yuzde}` : yuzde < 0 ? `−%${-yuzde}` : '%0';
}
