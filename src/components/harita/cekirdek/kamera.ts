// #907 KK1: kamera kurallarının TEK kaynağı — kadraj (noktaları sığdırma) ve kart açılınca kameranın pini kartın üstünde
// tutması. #908 (seçili durum, ~300 ms geçiş, "Hareketi azalt") bu dosyaya eklenecek; ekranlar kamera hesabı yazmaz.
import { zoomDelta } from '@/components/harita/geo';
import type { HaritaSigdirma, Konum } from '@/components/harita/tipler';

/** Önizleme haritalarında (Plan, Gezi sayfası, hazır gezi, paylaşım) kenar payı (px). */
export const KADRAJ_PAYI = 24;

/** Noktaları sığdıran kadraj; nokta yoksa yok (harita `merkez` / `zoom`'dan açılır). */
export function kadraj(noktalar: Konum[], pay: { ust?: number; alt?: number } = {}): HaritaSigdirma | undefined {
  return noktalar.length > 0 ? { noktalar, ust: pay.ust ?? KADRAJ_PAYI, alt: pay.alt ?? KADRAJ_PAYI } : undefined;
}

/**
 * Kadrajın içerik imzası: noktalar ve paylar aynı kaldıkça aynı metin. Önizleme haritası yalnız imza değişince yeniden
 * sığdırılır (her çizimde yeni nesne yeniden kadraj demektir, #55 §A5).
 */
export function kadrajImzasi(k: HaritaSigdirma | undefined): string {
  if (!k) return '';
  return `${k.ust}|${k.alt}|${k.noktalar.map((n) => `${n.lat.toFixed(6)},${n.lng.toFixed(6)}`).join(';')}`;
}

/** Kart açılınca kameranın altta bıraktığı pay (px, kartın altıyla ekran kenarı arası). */
export const KART_ALT_PAYI = 14;

/**
 * #99 KK2 / #310: kart yerleşince harita pine kayar; pin kartın ÜSTÜNDE kalsın diye kamera merkezi pinin güneyine alınır
 * (kart yüksekliğinin yarısı + alt pay kadar). Ölçek: görünür enlem aralığı = zoomDelta(zoom) ekran yüksekliğine yayılır.
 * Zoom 14–17 arasına sıkıştırılır.
 */
export function kartKamerasi(secenek: { konum: Konum; zoom: number; ekranYukseklik: number; kartYukseklik: number; altPay?: number }): { konum: Konum; zoom: number } {
  const { konum, zoom, ekranYukseklik, kartYukseklik, altPay = KART_ALT_PAYI } = secenek;
  const z = Math.min(17, Math.max(14, zoom));
  const derecePx = zoomDelta(z) / Math.max(1, ekranYukseklik);
  const kaymaPx = (kartYukseklik + altPay) / 2;
  return { konum: { lat: konum.lat - kaymaPx * derecePx, lng: konum.lng }, zoom: z };
}
