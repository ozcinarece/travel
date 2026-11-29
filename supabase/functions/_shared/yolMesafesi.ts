// #737 KK3: şehirler arası yol mesafesi (route-legs `yol` işlemi). Saf yardımcılar burada (Jest de sınar); Google çağrısı
// routes.ts'te, akış route-legs'te. Önbellek `yol_mesafeleri`: anahtar iki şehrin Google place_id'si (yönsüz, sıralı); yalnız
// metre ve saniye (PRD §7). 30 günden eski satır yeniden sorulur.

/** Önbellek ömrü (gün); walk_cache ile aynı. */
export const YOL_ONBELLEK_GUN = 30;

/** trips.city_place_id / sehirler.place_id ile aynı biçim. */
const PLACE_ID = /^[A-Za-z0-9_-]{10,255}$/;

export function placeIdGecerli(x: unknown): x is string {
  return typeof x === 'string' && PLACE_ID.test(x);
}

/** Çift yönsüz: iki place_id sıralanır. Geçersiz ya da aynı şehirse null (Google'a gidilmez). */
export function ciftAnahtari(a: unknown, b: unknown): { yer_a: string; yer_b: string } | null {
  if (!placeIdGecerli(a) || !placeIdGecerli(b) || a === b) return null;
  return a < b ? { yer_a: a, yer_b: b } : { yer_a: b, yer_b: a };
}

export type YolSatiri = { metre: number | null; saniye: number | null; fetched_at: string };

/** Satır 30 günden yeni mi (yolu çıkmamış satır da tazeyse yeniden sorulmaz). */
export function tazeMi(satir: Pick<YolSatiri, 'fetched_at'> | null | undefined, simdi: number): boolean {
  if (!satir) return false;
  const zaman = Date.parse(satir.fetched_at);
  return Number.isFinite(zaman) && simdi - zaman < YOL_ONBELLEK_GUN * 86_400_000;
}

/** İstemciye dönen biçim: yol yoksa null. */
export function yolCevabi(satir: Pick<YolSatiri, 'metre' | 'saniye'> | null): { metre: number; saniye: number } | null {
  return satir && satir.metre && satir.saniye ? { metre: satir.metre, saniye: satir.saniye } : null;
}
