// #921: hareket dilinin Reanimated'e bağlı olmayan çekirdeği (süreler, "Hareketi azalt"). Web davet girişi (#550 KK2, 500 KB
// bütçe) ve yalnız süre isteyen bileşenler (Foto) bunu içe aktarır; Reanimated'i pakete sokmaz. Geri kalanı `./hareket`'te.
import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Hiçbir geçiş bundan uzun sürmez (KK2). */
export const EN_UZUN_MS = 350;

/** Süreler (ms). Tablo: #921 "Yapılacak". */
export const SURE = {
  /** Ekran ileri/geri (yığın): sağdan kayma. */
  ekran: 280,
  /** Alttan açılan sayfa / modal: yayın oturma süresi. */
  sayfa: 300,
  /** Arka plan karartması (perde) solarak gelir. */
  karartma: 200,
  /** Modal / alt sayfa kapanırken solarak gider; aşağı çekilip bırakılan sayfa da bu sürede iner. */
  kapanis: 200,
  /** Sekme değişimi: anında (kayma yok). Solma seçilirse bu süre. */
  sekme: 150,
  /** Bildirim (toast) alttan girer. */
  bildirimGiris: 220,
  /** Bildirim solarak çıkar. */
  bildirimCikis: 180,
  /** Harita kamerası (#907 haritada kullanır). */
  kamera: 300,
  /** Liste öğesi eklenip çıkarken yükseklik + solma; kaydırılan satırın yerine oturması. */
  liste: 200,
  /** Dokunma geri bildirimi en geç bu sürede görünür. */
  dokunma: 100,
  /** Uzak görsel yüklenince solarak gelir (KK4). */
  gorsel: 150,
  /** "Hareketi azalt" açıkken kayma ve yayın yerine geçen kısa solma. */
  azalt: 150,
} as const;

/** Harita kamerası (`animateCamera` / `animateToRegion` süresi). Hareketi azaltta anında. */
export function kameraSuresi(azalt: boolean): number {
  return azalt ? 0 : SURE.kamera;
}

/**
 * #892 (#870) ana sayfa → Kur geçişi bu değerlere bağlı; görünüşü değişmez. Kutu ekran geçişi süresinde (280 ms), alttakiler
 * 240 ms ve 60 ms gecikmeyle (toplam 300 ms, sayfa süresi), geri dönüş karartma süresinde (200 ms) solar.
 */
export const KUR_GECISI = {
  kutu: SURE.ekran,
  alt: SURE.sayfa - 60,
  altGecikme: 60,
  geri: SURE.karartma,
} as const;

// ——— "Hareketi azalt" (#896 ile aynı kural) ———
// Reanimated'in `useReducedMotion` değeri uygulama açılırken bir kez okunur; ayar sonradan değişirse görmez. Burada ayar
// `AccessibilityInfo.isReduceMotionEnabled()` ile okunur ve `reduceMotionChanged` dinlenir; tüm ekranlar aynı değeri paylaşır.

let azaltDegeri = false;
let basladi = false;
const dinleyiciler = new Set<() => void>();

function ayarla(deger: boolean) {
  if (deger === azaltDegeri) return;
  azaltDegeri = deger;
  dinleyiciler.forEach((d) => d());
}

function basla() {
  if (basladi) return;
  basladi = true;
  try {
    void Promise.resolve(AccessibilityInfo.isReduceMotionEnabled())
      .then((v) => ayarla(!!v))
      .catch(() => undefined);
    AccessibilityInfo.addEventListener('reduceMotionChanged', (v: boolean) => ayarla(!!v));
  } catch {
    // Web ya da test ortamında erişilebilirlik API'si olmayabilir: hareket açık kalır.
  }
}

function abone(dinleyici: () => void) {
  basla();
  dinleyiciler.add(dinleyici);
  return () => {
    dinleyiciler.delete(dinleyici);
  };
}

/** Hook dışından (ör. olay işleyicisi) anlık değer. */
export function hareketiAzaltMi(): boolean {
  basla();
  return azaltDegeri;
}

/** "Hareketi azalt" ayarı, canlı. */
export function useHareketiAzalt(): boolean {
  return useSyncExternalStore(abone, () => azaltDegeri, () => azaltDegeri);
}
