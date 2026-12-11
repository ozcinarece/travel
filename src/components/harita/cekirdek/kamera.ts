// #907 KK1: tek harita çekirdeğinin kamera kuralları — programla kamera taşıma isteği, kadraja sığdırma ve kart açılınca
// kameranın kartın üstüne kaydırılması. Ekranlar kamerayı yalnız bunlarla ister (süre ve geçiş `Harita.native`'de; #921).
import { zoomDelta } from '../geo';
import { YAN_KENAR, type HaritaOdagi, type HaritaSigdirma, type Konum } from '../tipler';

/**
 * Yeni kamera isteği: `sayac` her istekte bir artar (aynı konuma yeniden gidebilmek için). `yalnizKaydir`: zoom değişmez
 * (#758 KK10); `delta`: kaydedilmiş görünüme dönüş (#776 KK1).
 */
export function odakIstegi(onceki: HaritaOdagi | undefined, konum: Konum, zoom: number, ek: Pick<HaritaOdagi, 'yalnizKaydir' | 'delta'> = {}): HaritaOdagi {
  return { konum, zoom, sayac: (onceki?.sayac ?? 0) + 1, ...ek };
}

/**
 * Noktaları kadraja sığdırma isteği (üstte / altta kenar payı, px); nokta yoksa istek yok. #1323: `yan` verilirse sol / sağ
 * kenar payı (px; verilmeyen yan `YAN_KENAR`). #1374: `enCokZoom` verilirse sığdırma bu zoomu aşmaz.
 */
export function kadraj(noktalar: readonly Konum[], ust: number, alt: number, yan?: { sol?: number; sag?: number }, enCokZoom?: number): HaritaSigdirma | undefined {
  if (noktalar.length === 0) return undefined;
  return {
    noktalar: [...noktalar],
    ust,
    alt,
    ...(yan?.sol !== undefined ? { sol: yan.sol } : {}),
    ...(yan?.sag !== undefined ? { sag: yan.sag } : {}),
    ...(enCokZoom !== undefined ? { enCokZoom } : {}),
  };
}

/** #1255: sığdırma alanı her eksende en az bu kadar (px) kalır (paylar çok büyükse kısılır). */
export const EN_AZ_SIGDIRMA_ALANI = 80;

/**
 * #1255 · #1330 KK2: web sığdırmasının alt kenar payı (px) — kadrajın alt payı (`alt`; gün haritasında işaretçinin konum altı
 * taşması + boşluk, `GUN_SIGDIRMA_ALT` = 59) + alt sayfa (`sayfa`). Harita kısa olunca yalnız SAYFA payı kırpılır; `alt` hiç
 * kırpılmaz. Başlık payının (`ust`) altında en az `alt + EN_AZ_SIGDIRMA_ALANI` (gün haritasında 59 + 80) kalana kadar sayfa payı
 * tam verilir; böylece en alttaki nokta sayfanın `alt` kadar üstünde, işaretçisi sayfanın üstünde kalır. Yer yoksa noktalara
 * 80 px kalır, işaretçinin alt payı yine korunur. `h` ölçülmediyse (0) kırpma yok. NaN / sonsuz sayfa payı 0 sayılır.
 */
export function altSigdirmaPayi(h: number, ust: number, alt: number, sayfa: number): number {
  const sayfaPayi = Number.isFinite(sayfa) ? Math.max(0, Math.round(sayfa)) : 0;
  if (!(h > 0)) return alt + sayfaPayi;
  return alt + Math.min(sayfaPayi, Math.max(0, h - ust - (alt + EN_AZ_SIGDIRMA_ALANI)));
}

/**
 * #1323: sığdırmanın yan payları (px) — istekteki `sol` / `sag`, verilmeyen 48. Web ve native aynı kural: iki pay birlikte
 * haritanın eninden `EN_AZ_SIGDIRMA_ALANI` px'i yiyorsa her biri `(en − 80) / 2`'ye kısılır (en az 48). En bilinmiyorsa aynen.
 */
export function yanPaylari(k: Pick<HaritaSigdirma, 'sol' | 'sag'>, en: number): { sol: number; sag: number } {
  const sol = k.sol ?? YAN_KENAR;
  const sag = k.sag ?? YAN_KENAR;
  if (!(en > 0) || sol + sag <= en - EN_AZ_SIGDIRMA_ALANI) return { sol, sag };
  const sinir = Math.max(YAN_KENAR, (en - EN_AZ_SIGDIRMA_ALANI) / 2);
  return { sol: Math.min(sol, sinir), sag: Math.min(sag, sinir) };
}

/** Kadrajın içerik imzası: aynı noktalar ve paylar aynı imza (ekran yeniden çizilince harita yeniden kadrajlanmasın). */
export function kadrajImzasi(k: HaritaSigdirma | undefined): string {
  return k ? `${k.ust}:${k.alt}:${k.sol ?? ''}:${k.sag ?? ''}:${k.enCokZoom ?? ''}:${k.noktalar.map((n) => `${n.lat},${n.lng}`).join(';')}` : '';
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
