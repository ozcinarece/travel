import { KUR_GECISI } from '@/ui/hareketTemel';

// #870 (Ece isteği, 1 Aralık): ana sayfadaki "Nereye gitmek istersin?" kutusu → Kur v11 geçişi. Kutu ana sayfadaki yerinden
// Kur'daki "Hangi şehir?" kutusunun yerine kayar, başlık ve altındakiler alttan gelir. Kur ekranının kendisi değişmez.
// Bu dosyada yalnız saf kısım var (parametre çözümü, ölçü farkı, süreler); hareket `GeziKurEkrani`nde Reanimated ile.

/** Kur'a giden parametre: `arama` = ana sayfa kutusundan, hareketli; `dogrudan` = hareketi azalt açık, geçişsiz (KK5). */
export type GecisTuru = 'arama' | 'dogrudan';

/**
 * KK2: kutu ~280 ms. KK3: alttakiler ~240 ms, 60 ms gecikmeyle, 40 pt aşağıdan. KK4: geri solma ≤ 200 ms. #921 KK6: süreler
 * ortak hareket dosyasından (`src/ui/hareket.ts`); değerler ve görünüş aynı.
 */
export const KUTU_MS = KUR_GECISI.kutu;
export const ALT_MS = KUR_GECISI.alt;
export const ALT_GECIKME_MS = KUR_GECISI.altGecikme;
export const ALT_KAYMA = 40;
export const GERI_MS = KUR_GECISI.geri;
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
  /** #901 KK3: ana sayfa kutusunun soldan yeri ve genişliği (alanın içinde, Kur kutusundan dar); ölçülemediyse yok. */
  kutuX?: number;
  kutuG?: number;
};

/** KK1 · KK6: Kur parametrelerinden geçişi çözer. `gecis=arama` değilse geçiş yok (diğer girişler eski davranışında). */
export function aramaGecisi(gecis: string | undefined, y: string | undefined, x?: string, g?: string): AramaGecisi | null {
  if (gecis !== 'arama') return null;
  const sayi = (d: string | undefined) => (d == null || d === '' ? NaN : Number(d));
  const kutuY = sayi(y);
  const kutuX = sayi(x);
  const kutuG = sayi(g);
  return { kutuY: Number.isFinite(kutuY) ? kutuY : null, ...(Number.isFinite(kutuX) && kutuG > 0 ? { kutuX, kutuG } : {}) };
}

/**
 * #896 KK3: geçiş her ana sayfa dokunuşunda bir kez oynar. Kur aynı girişle (aynı `n`) yeniden kurulursa (ör. gezi detayından
 * `router.navigate('/(tabs)/yeni')` ile dönüş, parametreler eski kalır) kutu yeniden kaymaz: karar "doğrudan" (`null`).
 */
const oynayanGirisler = new Set<string>();

export function girisGecisi(n: string | undefined, gecis: string | undefined, y: string | undefined, x?: string, g?: string): AramaGecisi | null {
  if (n != null && n !== '' && oynayanGirisler.has(n)) return null;
  return aramaGecisi(gecis, y, x, g);
}

/** #896 KK3: Kur bu girişle açıldı; aynı `n` ile yeniden kurulunca geçiş oynamaz. */
export function gecisOynadi(n: string | undefined): void {
  if (n != null && n !== '') oynayanGirisler.add(n);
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

/**
 * #901 KK3: ana sayfa kutusu artık alanın içinde (Kur kutusundan dar ve içeride). Kur kutusu ana sayfadakinin sol ve sağ
 * kenarından başlar, kendi kenarlarına açılır: başlangıçta soldan ve sağdan ne kadar içeride olduğu (pozitif = içeride).
 */
export function yatayBaslangicFarki(anaX: number, anaG: number, kurX: number, kurG: number): { sol: number; sag: number } {
  return { sol: Math.round(anaX - kurX), sag: Math.round(kurX + kurG - (anaX + anaG)) };
}
