// #870 (Ece isteği, 1 Aralık): ana sayfadaki "Nereye gitmek istersin?" kutusu → Kur v11 geçişi. Kutu ana sayfadaki yerinden
// Kur'daki "Hangi şehir?" kutusunun yerine kayar, başlık ve altındakiler alttan gelir. Kur ekranının kendisi değişmez.
// Bu dosyada yalnız saf kısım var (parametre çözümü, ölçü farkı, süreler); hareket `GeziKurEkrani`nde Reanimated ile.

/** Kur'a giden parametre: `arama` = ana sayfa kutusundan, hareketli; `dogrudan` = hareketi azalt açık, geçişsiz (KK5). */
export type GecisTuru = 'arama' | 'dogrudan';

/** KK2: kutu ~280 ms. KK3: alttakiler ~240 ms, 60 ms gecikmeyle, 40 pt aşağıdan. KK4: geri solma ≤ 200 ms. */
export const KUTU_MS = 280;
export const ALT_MS = 240;
export const ALT_GECIKME_MS = 60;
export const ALT_KAYMA = 40;
export const GERI_MS = 200;
/** Ana sayfa kutusunun ölçüsü bu kadar sürede gelmezse Kur ölçüsüz açılır (KK6). */
export const OLCU_BEKLEME_MS = 120;
/** Ana sayfa kutusuna art arda dokunuşta tek Kur açılır; kilit bu süre sonra açılır. */
export const KUR_KILIT_MS = 600;

/** Ana sayfa kutusu (`anasayfa` `s.arama`) 54 pt (#901), Kur kutusu (`GeziKurEkrani` `s.kutu`) 56 pt. */
export const ANA_KUTU_YUKSEKLIK = 54;
export const KUR_KUTU_YUKSEKLIK = 56;

export type AramaGecisi = {
  /** Ana sayfa kutusunun pencere içindeki üst kenarı; ölçülemediyse `null` (KK6: yalnız alttan gelen kısım). */
  kutuY: number | null;
};

/** KK1 · KK6: Kur parametrelerinden geçişi çözer. `gecis=arama` değilse geçiş yok (diğer girişler eski davranışında). */
export function aramaGecisi(gecis: string | undefined, y: string | undefined): AramaGecisi | null {
  if (gecis !== 'arama') return null;
  const sayi = y == null || y === '' ? NaN : Number(y);
  return { kutuY: Number.isFinite(sayi) ? sayi : null };
}

/** Yığın geçişi (KK1 · KK4 · KK5): kutudan hareketliyse kısa solma (geri de aynı solmayla döner), hareketi azaltta yok. */
export function yiginGecisi(gecis: unknown): { animation: 'fade'; animationDuration: number } | { animation: 'none' } | null {
  if (gecis === 'arama') return { animation: 'fade', animationDuration: GERI_MS };
  if (gecis === 'dogrudan') return { animation: 'none' };
  return null;
}

/** KK2: Kur kutusunun başlangıç kayması; iki kutunun dikey ortaları üst üste gelir. */
export function kutuBaslangicFarki(anaY: number, kurY: number): number {
  return Math.round(anaY + ANA_KUTU_YUKSEKLIK / 2 - (kurY + KUR_KUTU_YUKSEKLIK / 2));
}
