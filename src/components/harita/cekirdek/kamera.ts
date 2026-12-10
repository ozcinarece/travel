// #907 KK1: tek harita çekirdeğinin kamera kuralları — programla kamera taşıma isteği, kadraja sığdırma ve kart açılınca
// kameranın kartın üstüne kaydırılması. Ekranlar kamerayı yalnız bunlarla ister (süre ve geçiş `Harita.native`'de; #921).
import { zoomDelta } from '../geo';
import type { HaritaOdagi, HaritaSigdirma, Konum } from '../tipler';

/**
 * Yeni kamera isteği: `sayac` her istekte bir artar (aynı konuma yeniden gidebilmek için). `yalnizKaydir`: zoom değişmez
 * (#758 KK10); `delta`: kaydedilmiş görünüme dönüş (#776 KK1).
 */
export function odakIstegi(onceki: HaritaOdagi | undefined, konum: Konum, zoom: number, ek: Pick<HaritaOdagi, 'yalnizKaydir' | 'delta'> = {}): HaritaOdagi {
  return { konum, zoom, sayac: (onceki?.sayac ?? 0) + 1, ...ek };
}

/**
 * Noktaları kadraja sığdırma isteği (üstte / altta kenar payı, px); nokta yoksa istek yok. #1323: `yan` verilirse sol / sağ
 * kenar payı (px; verilmeyen yan `YAN_KENAR`).
 */
export function kadraj(noktalar: readonly Konum[], ust: number, alt: number, yan?: { sol?: number; sag?: number }): HaritaSigdirma | undefined {
  if (noktalar.length === 0) return undefined;
  return { noktalar: [...noktalar], ust, alt, ...(yan?.sol !== undefined ? { sol: yan.sol } : {}), ...(yan?.sag !== undefined ? { sag: yan.sag } : {}) };
}

/** Kadrajın içerik imzası: aynı noktalar ve paylar aynı imza (ekran yeniden çizilince harita yeniden kadrajlanmasın). */
export function kadrajImzasi(k: HaritaSigdirma | undefined): string {
  return k ? `${k.ust}:${k.alt}:${k.sol ?? ''}:${k.sag ?? ''}:${k.noktalar.map((n) => `${n.lat},${n.lng}`).join(';')}` : '';
}

/** #168: kartın yaklaşık yüksekliği — kart açılınca kamera kaydırma payı (ölçü gelmeden). */
export const KART_YUKSEKLIK = 220;

/**
 * KK2 (#99 / #140 / #168): kart açılınca kamera pine kayar; pin kartın üstünde kalsın diye merkez kartın yarısı kadar güneye
 * alınır. Zoom 14–17 aralığında tutulur. v33 alt sayfası (#920) da kart yüksekliği yerine sayfanın yüksekliğini verir.
 */
export function kartKamerasi(secenek: { konum: Konum; zoom: number; ekranYukseklik: number; kartYukseklik?: number; altPay?: number }): { konum: Konum; zoom: number } {
  const { konum, zoom, ekranYukseklik, kartYukseklik = KART_YUKSEKLIK, altPay = 14 } = secenek;
  const z = Math.min(17, Math.max(14, zoom));
  const derecePx = zoomDelta(z) / Math.max(1, ekranYukseklik);
  const kaymaPx = (kartYukseklik + altPay) / 2;
  return { konum: { lat: konum.lat - kaymaPx * derecePx, lng: konum.lng }, zoom: z };
}
