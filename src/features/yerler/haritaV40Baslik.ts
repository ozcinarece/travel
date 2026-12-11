// #1285 KK5 · KK9 (kanvas r52 `Harita_v40_Genel` · `_Kategori` · `_Uzak`): v40 alt sayfasının başlık satırı — solda başlık
// (18/800), sağda 13 #5B6178 bilgi; "Tüm {il}"de altında açıklama satırı. Yalnız v40 üst alanı olan ekranda (gezi içindeki Yer
// ekle, Keşfet); sihirbaz ve elle gezinme ("Bu alanda") bugünkü başlıkla kalır. Google'a istek yok: sayılar eldeki listeden.
import type { IlSekmesi } from '@/features/icerik/ilOnerileri';
import type { Bolge } from '@/features/yerler/haritaV24';
import { kategoriyeGore } from '@/features/yerler/haritaV24';
import { t } from '@/i18n';
import { iyelikEkli } from '@/lib/ek';

/** Çipi olan kategoriler (`kesfet.v40.cip`); çipi olmayan kategori (Ürün kararı 3) başlıkta adlanmaz. */
const CIP_ADI: Partial<Record<string, () => string>> = {
  yemek: () => t('kesfet.v40.cip.yemek'),
  tatli_kahve: () => t('kesfet.v40.cip.tatli_kahve'),
  tarih: () => t('kesfet.v40.cip.tarih'),
  doga: () => t('kesfet.v40.cip.doga'),
  carsi: () => t('kesfet.v40.cip.carsi'),
};

/**
 * Başlık: kategori çipi seçiliyken "Yemek · 5 öneri" (`Harita_v40_Kategori`; çipin adı, bölge adı yok). "Hepsi"de bölge başlığı
 * aynen ("Merkezde 18 öneri", "Bolu'da 43 öneri"; `v37Baslik`). Sayı aynı: listedeki öneri satırları (= haritadaki öneriler).
 */
export function v40SayfaBasligi(o: { bolgeBasligi: string; kategori: IlSekmesi; sayi: number }): string {
  const ad = o.kategori ? CIP_ADI[o.kategori] : undefined;
  return ad ? t('kesfet.v40.baslik.kategori', { kategori: ad(), n: o.sayi }) : o.bolgeBasligi;
}

export type V40SayfaBilgisi = { metin: string; etiket: string } | null;

/**
 * Sağdaki bilgi — üç panonun her biri bir hal:
 * - Kategori çipi seçiliyken (`Harita_v40_Kategori`): "+ yakındaki 12 yer" (#1020 bölümü yüklendiyse sayısı; bölüm tembel olduğu
 *   için (#1020 KK7) sayı henüz yoksa bugünkü "+ yakındaki her yer"; sayı için yeni istek yapılmaz). Bölüm yoksa listende sayısı.
 * - "Hepsi" ve "Tüm {il}" (`Harita_v40_Uzak`): "6 bölge" (bölge seçicinin "Tüm {il}" satırıyla aynı sayı).
 * - "Hepsi" ve bir bölge (`Harita_v40_Genel`): bölgede listende yer varsa "2'si listende" (seçicinin bölge satırıyla aynı sayım);
 *   yoksa bölüm varken "+ yakındaki …".
 * Hiçbiri yoksa bilgi yok.
 */
export function v40SayfaBilgisi(o: {
  kategoriSecili: boolean;
  diger: 'yok' | 'bekliyor' | number;
  tumIl: boolean;
  bolgeSayisi: number;
  listedeSayisi: number;
}): V40SayfaBilgisi {
  const diger = digerBilgisi(o.diger);
  const listede = o.listedeSayisi > 0 ? t('kesfet.v40.baslik.listede', { listede: iyelikEkli(o.listedeSayisi) }) : null;
  const listedeBilgi = listede ? { metin: listede, etiket: listede } : null;
  if (o.kategoriSecili) return diger ?? listedeBilgi;
  if (o.tumIl) {
    if (o.bolgeSayisi === 0) return diger;
    const b = t('kesfet.v40.baslik.bolge', { b: o.bolgeSayisi });
    return { metin: b, etiket: b };
  }
  return listedeBilgi ?? diger;
}

function digerBilgisi(d: 'yok' | 'bekliyor' | number): V40SayfaBilgisi {
  if (typeof d === 'number') return { metin: t('kesfet.v40.baslik.yakindaki', { n: d }), etiket: t('kesfet.v40.baslik.yakindakiEtiket', { n: d }) };
  return d === 'bekliyor' ? { metin: t('kesfet.v38.yakindakiHerYer'), etiket: t('kesfet.v38.yakindakiHerYerEtiket') } : null;
}

/** "Tüm {il}"in bölge sayısı: bölge seçicideki gibi yalnız hapı olan bölgeler (`bolgeSeciciSatirlari`). */
export function v40BolgeSayisi(haplar: readonly { id: string }[], bolgeler: readonly Pick<Bolge, 'id'>[]): number {
  const idler = new Set(bolgeler.map((b) => b.id));
  return haplar.filter((h) => idler.has(h.id)).length;
}

/** Seçili bölgede (kategori seçiliyse o kategoriden) listende olan öneri sayısı — seçicinin "· 2'si listende" sayımı. */
export function v40ListedeSayisi<T extends { place_id: string; kategori: string | null }>(o: {
  yerler: readonly T[];
  bolge: Pick<Bolge, 'yerler'> | undefined;
  kategori: IlSekmesi;
  listede: (placeId: string) => boolean;
}): number {
  if (!o.bolge) return 0;
  const bolgede = new Set(o.bolge.yerler);
  return kategoriyeGore(o.yerler, o.kategori).filter((y) => bolgede.has(y.place_id) && o.listede(y.place_id)).length;
}
