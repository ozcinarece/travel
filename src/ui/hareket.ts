// #921 (Ece isteği, 1 Aralık): uygulamanın hareket dili tek yerde. Ekranlar süre, eğri ya da yay sayısı yazmaz; buradan alır.
// Kural: yumuşak ama beklettirmeyen. Hiçbir geçiş 350 ms'yi aşmaz, hiçbir öğe hedefini geçip geri sekmez (overshoot yok).
// Hareketler UI iş parçacığında çalışır (Reanimated; yığın geçişleri yerel). "Hareketi azalt" açıkken kayma ve yay yerine kısa
// solma ya da anında geçiş (#896 ile aynı kural: ayar `AccessibilityInfo` ile canlı okunur, uygulama açıkken değişirse de geçer).
import { useMemo, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Easing as RNEasing, LayoutAnimation, Platform, type LayoutAnimationConfig } from 'react-native';
import { Easing, FadeIn, FadeInDown, FadeOut, ReduceMotion, type WithSpringConfig, type WithTimingConfig } from 'react-native-reanimated';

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

/**
 * Kübik bezier kontrol noktaları [x1, y1, x2, y2]. y1 ve y2 [0, 1] içinde olduğu sürece eğri hedefi geçmez (overshoot yok);
 * test bunu denetler.
 */
export const EGRI_NOKTALARI = {
  /** Yavaşlayarak biten eğri (ease-out cubic): yığın, giriş, kayma. #892 Kur geçişinin eğrisi de bu. */
  yavaslayan: [0.215, 0.61, 0.355, 1],
  /** Solma: yumuşak başlar, yumuşak biter. */
  solma: [0.45, 0, 0.55, 1],
  /** Çıkış: yavaş başlar, hızlanarak gider (kapanış). */
  cikis: [0.55, 0.055, 0.675, 0.19],
} as const satisfies Record<string, readonly [number, number, number, number]>;

type Egri = keyof typeof EGRI_NOKTALARI;

function egri(ad: Egri) {
  const [x1, y1, x2, y2] = EGRI_NOKTALARI[ad];
  return Easing.bezier(x1, y1, x2, y2);
}

export const EGRI = {
  yavaslayan: egri('yavaslayan'),
  solma: egri('solma'),
  cikis: egri('cikis'),
};

/** Reanimated `withTiming` ayarı: süre + eğri. */
export function zamanlama(sure: number, ad: Egri = 'yavaslayan'): WithTimingConfig {
  // Reanimated'in kendi "hareketi azalt" atlaması kapalı: karar bu dosyada (`useHareketiAzalt`), tek kural.
  return { duration: sure, easing: EGRI[ad], reduceMotion: ReduceMotion.Never };
}

/**
 * RN `Animated` (yerel sürücü, UI iş parçacığında) kullanan eski yerler için aynı süre + eğri: kaydırılan satırın yerine oturması.
 * Hareketi azaltta anında.
 */
export function rnZamanlama(sure: number, ad: Egri = 'yavaslayan') {
  const [x1, y1, x2, y2] = EGRI_NOKTALARI[ad];
  return { duration: hareketiAzaltMi() ? 0 : sure, easing: RNEasing.bezier(x1, y1, x2, y2), useNativeDriver: true } as const;
}

/**
 * Reanimated yayının "algılanan" süresi: gerçek oturma süresi bunun 1,5 katıdır (Reanimated 4 `springConfigs`: "Actual duration
 * is 1.5 times the value of perceptual duration"). 200 → ~300 ms'de oturur.
 */
export const YAY_ALGI_KATSAYISI = 1.5;

/**
 * Sekmeyen yay (KK2): alttan sayfa, modal, alt sayfa yükseklik değişimi. Sönüm oranı 1 (kritik sönümlü: salınım yok) ve
 * `overshootClamping` (parmaktan devralınan hız ne olursa olsun hedefi geçmez). Parmağı bırakınca hızı devralmak için:
 * `withSpring(hedef, { ...YAY, velocity })`.
 */
export const YAY = {
  duration: Math.round(SURE.sayfa / YAY_ALGI_KATSAYISI),
  dampingRatio: 1,
  overshootClamping: true,
  reduceMotion: ReduceMotion.Never,
} as const satisfies WithSpringConfig;

/** Yay, parmağın bıraktığı hızla (px/sn) — alt sayfa yükseklik değişimi (#920, v33) ve çekilen sayfanın geri oturması. */
export function yayHizla(hiz: number): WithSpringConfig {
  return { ...YAY, velocity: hiz };
}

/** Dokunma geri bildirimi: 100 ms içinde hafif solma ya da %97 küçülme. */
export const DOKUNMA = { sure: SURE.dokunma, olcek: 0.97 } as const;

/** Harita kamerası (`animateCamera` / `animateToRegion` süresi). Hareketi azaltta anında. */
export function kameraSuresi(azalt: boolean): number {
  return azalt ? 0 : SURE.kamera;
}

/** Sekme değişimi: anında, kayma yok. */
export const SEKME_GECISI = { animation: 'none' } as const;

export type YiginSecenekleri = { animation: 'simple_push' | 'ios_from_right' | 'fade' | 'default'; animationDuration?: number; animationMatchesGesture?: boolean };

/**
 * KK1 · KK2 · KK5: yığın (stack) ileri/geri. iOS: `simple_push` sağdan kayar, süresi bizden (280 ms), eğrisi
 * react-native-screens'in aşırı sönümlü yayı (sekmez, yavaşlayarak biter). `simple_push` özel animatördür: kenardan geri
 * kaydırmanın parmağı izlemesi için `animationMatchesGesture` açık (react-native-screens 4.26 `RNSScreenStack.mm`: özel
 * animasyonda yerel kenar jesti etkileşimsiz oynar; `customAnimationOnSwipe` ile RNS kenar jesti yüzdeyle sürer).
 * Android: `ios_from_right` sağdan kayma, 200 ms (`config_shortAnimTime`), `accelerate_decelerate` eğrisi (yavaş başlar,
 * hızlanır, yavaşlayarak biter); süre ve eğri yerel kaynakta sabit, JS'ten değişmez. Hareketi azaltta kısa solma (iOS 150 ms;
 * Android yerel solma 150 ms). Web'de yığın geçişi yok.
 */
export function yiginSecenekleri(azalt: boolean, os: string = Platform.OS): YiginSecenekleri {
  if (azalt) return { animation: 'fade', animationDuration: SURE.azalt };
  if (os === 'ios') return { animation: 'simple_push', animationDuration: SURE.ekran, animationMatchesGesture: true };
  if (os === 'android') return { animation: 'ios_from_right' };
  return { animation: 'default' };
}

/** Kök ve iç yığınların ortak ekran seçenekleri (başlık yok + yığın geçişi). */
export function useYiginSecenekleri() {
  const azalt = useHareketiAzalt();
  return useMemo(() => ({ headerShown: false, ...yiginSecenekleri(azalt) }) as const, [azalt]);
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

/** Bildirim (toast) girişi: alttan 220 ms, yavaşlayarak; hareketi azaltta yalnız kısa solma. */
export function bildirimGirisi(azalt: boolean) {
  return (azalt ? FadeIn.duration(SURE.azalt) : FadeInDown.duration(SURE.bildirimGiris).easing(EGRI.yavaslayan)).reduceMotion(ReduceMotion.Never);
}

/** Bildirim çıkışı: 180 ms solma (hareketi azaltta da solma; kayma yok). */
export function bildirimCikisi() {
  return FadeOut.duration(SURE.bildirimCikis).easing(EGRI.solma).reduceMotion(ReduceMotion.Never);
}

/**
 * Liste öğesi eklenip çıkarken (KK1): 200 ms yükseklik + solma, zıplama yok (yerel LayoutAnimation, UI iş parçacığında).
 * Hareketi azaltta animasyon kurulmaz (anında).
 */
export const LISTE_DEGISIMI: LayoutAnimationConfig = {
  duration: SURE.liste,
  create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
  update: { type: LayoutAnimation.Types.easeInEaseOut },
  delete: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
};

export function listeDegisimiHazirla(): void {
  if (hareketiAzaltMi()) return;
  LayoutAnimation.configureNext(LISTE_DEGISIMI);
}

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
