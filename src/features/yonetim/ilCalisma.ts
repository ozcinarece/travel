// #1574 B2a (kanvas UX önerileri r57 `BO_v54_Yerler`, not `nBO54`): BO › İl çalışma alanı › Yerler — saf kurallar
// (durum ve fotoğraf süzgeçleri, sayımlar, arama). Sorgular `ilCalismaSorgulari`, görünüm `components/yonetim/il/IlYer*`.
// Yer durumu B1'den (#1578): `il_oneriler.durum` okunur, `yer_durumu` yazılır; `gorunur` veritabanında durumdan türer.
import type { IlOneri } from './ilOneri';

/** `il_oneriler.durum` değerleri, kanvastaki süzgeç sırasıyla: Öneri · Aday · Yeni · Elendi. */
export const YER_DURUMLARI = ['oneri', 'aday', 'yeni', 'elendi'] as const;
export type YerDurumu = (typeof YER_DURUMLARI)[number];

/** Fotoğraf sütunu: Onaylı (yerde fotoğraf var) · N aday (bekleyen aday) · Yok. */
export const FOTO_DURUMLARI = ['onayli', 'aday', 'yok'] as const;
export type FotoDurumu = (typeof FOTO_DURUMLARI)[number];

export type IlYeri = IlOneri & {
  durum: YerDurumu;
  foto_url: string | null;
  foto_atif: unknown;
  konum_dogrulanamadi: boolean;
};

/** Onaylı fotoğraf adaydan önce gelir (yer fotoğraflıyken hat yeni aday yazmaz, #1318). */
export function fotoDurumu(yer: Pick<IlYeri, 'foto_url'>, adaySayisi: number): FotoDurumu {
  if (yer.foto_url) return 'onayli';
  return adaySayisi > 0 ? 'aday' : 'yok';
}

export type YerSuzgeci = { durum: YerDurumu | null; foto: FotoDurumu | null; metin: string };

/** Aramada büyük/küçük harf ve Türkçe şapka/nokta farkı yok sayılır ("ahlat" → "Ahlat", "gol" → "Göl"). */
export function aramaMetni(s: string): string {
  return s
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
    .trim();
}

/** Ad ya da ilçe aramayla eşleşir mi. */
function eslesir(yer: Pick<IlYeri, 'ad' | 'ilce'>, metin: string): boolean {
  const m = aramaMetni(metin);
  if (!m) return true;
  return aramaMetni(yer.ad).includes(m) || (!!yer.ilce && aramaMetni(yer.ilce).includes(m));
}

/** Süzgeçlerin hepsi birlikte uygulanır; liste sırası korunur. `adaylar`: yer id → bekleyen aday sayısı. */
export function yerleriSuz(yerler: readonly IlYeri[], s: YerSuzgeci, adaylar: ReadonlyMap<string, number>): IlYeri[] {
  return yerler.filter(
    (y) => (!s.durum || y.durum === s.durum) && (!s.foto || fotoDurumu(y, adaylar.get(y.id) ?? 0) === s.foto) && eslesir(y, s.metin),
  );
}

/**
 * Süzgeç çiplerinin sayıları. Durum sayıları fotoğraf süzgecine ve aramaya, fotoğraf sayıları durum süzgecine ve aramaya
 * göre: çipteki sayı, ona basınca görünecek satır sayısıdır. Sıfır olan çip de görünür (kanvas dört durumu hep gösterir).
 */
export function suzgecSayilari(
  yerler: readonly IlYeri[],
  s: YerSuzgeci,
  adaylar: ReadonlyMap<string, number>,
): { hepsi: number; durum: Record<YerDurumu, number>; foto: Record<FotoDurumu, number> } {
  const durum = { oneri: 0, aday: 0, yeni: 0, elendi: 0 };
  const foto = { onayli: 0, aday: 0, yok: 0 };
  const fotoSuzulu = yerleriSuz(yerler, { ...s, durum: null }, adaylar);
  for (const y of fotoSuzulu) durum[y.durum] += 1;
  for (const y of yerleriSuz(yerler, { ...s, foto: null }, adaylar)) foto[fotoDurumu(y, adaylar.get(y.id) ?? 0)] += 1;
  return { hepsi: fotoSuzulu.length, durum, foto };
}

/** Panelin altındaki durum düğmeleri: kanvas "Öneri · Aday bırak · Ele". Bulunulan durumun düğmesi seçili görünür. */
export const PANEL_DURUMLARI: readonly Exclude<YerDurumu, 'yeni'>[] = ['oneri', 'aday', 'elendi'];

/** İl listesi satırı (`BO_v53_IlListesi`): öneri sayısı ve "+ n aday". Yeni ve elenen bu sütunda sayılmaz. */
export type IlCalismaSatiri = { il_slug: string; il: string; yayinda: boolean; oneri: number; aday: number };

export function ilSatiri(il: { il_slug: string; il: string; yayinda: boolean; il_oneriler: { durum: YerDurumu }[] | null }): IlCalismaSatiri {
  const yerler = il.il_oneriler ?? [];
  return {
    il_slug: il.il_slug,
    il: il.il,
    yayinda: il.yayinda,
    oneri: yerler.filter((y) => y.durum === 'oneri').length,
    aday: yerler.filter((y) => y.durum === 'aday').length,
  };
}
