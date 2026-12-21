// Google birincil tip → kategori etiketi ve varsayılan kalınacak süre (PRD §6).
// #1452 KK2: kategori adları tablo olarak gerektiği için t() yerine tr.json doğrudan okunur.
import tr from '@/i18n/tr.json';

import { eslesenKategori, konaklamaMi, type PinKategorisi } from './pinIkonu';

const MEKAN = tr.kategoriAdi.mekan;

/** PRD §6: dakika. Listede olmayan tip 45. İçerik hattı (`scripts/icerik/dogrula.mjs`) aynı tabloyu kullanır; test eşitliği denetler. */
export const VARSAYILAN_DAKIKA: Record<string, number> = {
  museum: 90,
  art_gallery: 60,
  tourist_attraction: 60,
  historical_landmark: 45,
  church: 30,
  place_of_worship: 30,
  park: 45,
  viewpoint: 20,
  scenic_point: 20,
  restaurant: 75,
  // #440: lokanta (self servis) restoran kadar.
  cafeteria: 75,
  // #83: kafe / kahveci 30 dk (45 uzun geliyordu).
  cafe: 30,
  coffee_shop: 30,
  bar: 90,
  bakery: 20,
  shopping_mall: 90,
  market: 45,
  zoo: 120,
  aquarium: 120,
  amusement_park: 240,
};

export function varsayilanDakika(primaryType: string | null | undefined): number {
  return (primaryType && VARSAYILAN_DAKIKA[primaryType]) || 45;
}

/**
 * Ekran etiketi. v1 Türkçe. #189 KK4: Nearby'nin Turistik'te döndürebileceği bütün tipler burada; etiketi olmayan tipte ham
 * İngilizce ad değil, kategorinin genel adı gösterilir (kategoriEtiketi).
 */
// #1452 KK2: metinler tr.json'da (`kategoriAdi.tip`).
const ETIKET: Record<string, string> = tr.kategoriAdi.tip;

/** #189 KK4: etiketsiz tipte kategorinin genel adı (Keşfet çipinin adı gibi). #1452 KK2: metinler tr.json'da (`kategoriAdi.genel`). */
const GENEL_AD: Record<PinKategorisi, string> = tr.kategoriAdi.genel;
/** Eşleme tablosunda olmayan ama gezilecek yer olduğu belli tipler (ör. ileride eklenecek tarihî tipler). */
const GEZILECEK_DESENI = /attraction|landmark|historic|monument|heritage|ruins|archaeolog|castle|palace|fortress|memorial|sculpture|cultural/;

export function kategoriEtiketi(primaryType: string | null | undefined): string {
  if (!primaryType) return MEKAN;
  const etiket = ETIKET[primaryType];
  if (etiket) return etiket;
  if (konaklamaMi(primaryType)) return tr.kategoriAdi.konaklama;
  const k = eslesenKategori(primaryType);
  if (k) return GENEL_AD[k];
  return GEZILECEK_DESENI.test(primaryType) ? GENEL_AD.gezilecek : MEKAN;
}

/** Türkçe etiketi olan tipte etiket, yoksa null (ham İngilizce gösterilmesin diye; #156 rehber kartı). */
export function bilinenKategori(primaryType: string | null | undefined): string | null {
  return (primaryType && ETIKET[primaryType]) || null;
}

/** "1,25 sa" / "45 dk" (kanvas biçimi). */
export function sureMetni(dakika: number): string {
  // #51: ondalık saat yok — "X sa Y dk" / "X sa" / "Y dk".
  const d = Math.max(0, Math.round(dakika));
  if (d < 60) return `${d} dk`;
  const sa = Math.floor(d / 60);
  const kalan = d % 60;
  return kalan ? `${sa} sa ${kalan} dk` : `${sa} sa`;
}
