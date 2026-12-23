// #921 (Ece isteği, 1 Aralık): uygulamanın hareket dili tek yerde. Ekranlar süre, eğri ya da yay sayısı yazmaz; buradan alır.
// Kural: yumuşak ama beklettirmeyen. Hiçbir geçiş 350 ms'yi aşmaz, hiçbir öğe hedefini geçip geri sekmez (overshoot yok).
// Hareketler UI iş parçacığında çalışır (Reanimated; yığın geçişleri yerel). "Hareketi azalt" açıkken kayma ve yay yerine kısa
// solma ya da anında geçiş (#896 ile aynı kural: ayar `AccessibilityInfo` ile canlı okunur, uygulama açıkken değişirse de geçer).
import { useMemo } from 'react';
import { Easing as RNEasing, LayoutAnimation, Platform, type LayoutAnimationConfig } from 'react-native';
import { Easing, FadeIn, FadeInDown, FadeOut, ReduceMotion, withRepeat, withSequence, withTiming, type WithSpringConfig, type WithTimingConfig } from 'react-native-reanimated';

import { ISKELET, SURE, hareketiAzaltMi, useHareketiAzalt } from './hareketTemel';

export * from './hareketTemel';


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

/** Reanimated'in yay oturma eşiği (enerji oranı; `springConfigs` varsayılanı). */
const YAY_ENERJI_ESIGI = 6e-9;

/**
 * `YAY`'ın RN `Animated` karşılığı: hâlâ RN `Animated` kullanan alt sayfa (`AltSayfa`, #920 yeniden yazana kadar) aynı yayla
 * oturur. Kütle 1, sönüm oranı `YAY.dampingRatio` (1: kritik sönümlü, sekmez), `overshootClamping`. Sertlik sabit girilmez:
 * Reanimated'in `duration` → sertlik çözümüyle (`calculateNewStiffnessToMatchDuration`, başlangıç hızı 0) aynı ölçütle `YAY`'tan
 * türetilir — enerji `YAY.duration × 1,5` ms'de (= `SURE.sayfa`) eşiğe iner.
 */
export function rnYayDegerleri(): { stiffness: number; damping: number; mass: number; overshootClamping: true } {
  const zeta = YAY.dampingRatio;
  const t = (YAY.duration * YAY_ALGI_KATSAYISI) / 1000;
  // Kritik sönümde (başlangıç hızı 0): x(t) = (1 + ωt)·e^(−ωt), v(t) = −ω²t·e^(−ωt); kalan enerji oranı ω büyüdükçe azalır.
  const enerjiOrani = (k: number) => {
    const w = Math.sqrt(k) * zeta;
    const e = Math.exp(-w * t);
    const x = (1 + w * t) * e;
    const v = -w * w * t * e;
    return (k * x * x + v * v) / k;
  };
  let alt = Number.EPSILON;
  let ust = 8e3;
  for (let i = 0; i < 60; i++) {
    const orta = (alt + ust) / 2;
    if (enerjiOrani(orta) > YAY_ENERJI_ESIGI) alt = orta;
    else ust = orta;
  }
  const stiffness = Math.ceil(ust);
  return { stiffness, damping: 2 * zeta * Math.sqrt(stiffness), mass: 1, overshootClamping: true };
}

/** RN `Animated.spring` ayarı (yerel sürücü): `YAY`'ın karşılığı. */
export const RN_YAY = { ...rnYayDegerleri(), useNativeDriver: true } as const;

/** Dokunma geri bildirimi: 100 ms içinde hafif solma ya da %97 küçülme. */
export const DOKUNMA = { sure: SURE.dokunma, olcek: 0.97 } as const;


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


/** Bildirim (toast) girişi: alttan 220 ms, yavaşlayarak; hareketi azaltta yalnız kısa solma. */
export function bildirimGirisi(azalt: boolean, gecikme = 0) {
  // #939 KK3: `gecikme` → önceki bildirimin çıkışı bitince girer (ikisi üst üste görünmez).
  const giris = (azalt ? FadeIn.duration(SURE.azalt) : FadeInDown.duration(SURE.bildirimGiris).easing(EGRI.yavaslayan)).reduceMotion(ReduceMotion.Never);
  return gecikme > 0 ? giris.delay(gecikme) : giris;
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


/**
 * #1000 KK5: iskelet nabzı — opaklık 1 → 0,55 → 1, bir tur 1200 ms (yarısı iniş, yarısı çıkış, solma eğrisi), sonsuz.
 * Yalnız opaklık: kayan parıltı yok. Hareketi azaltta çağrılmaz (bloklar sabit); karar `IskeletKapsayici`'da.
 */
export function nabizAnimasyonu() {
  const yari = ISKELET.nabiz / 2;
  return withRepeat(withSequence(withTiming(ISKELET.nabizEnAz, zamanlama(yari, 'solma')), withTiming(1, zamanlama(yari, 'solma'))), -1, false);
}

/** #1000 KK5: veri gelince içerik iskeletin yerinde 200 ms'de solarak gelir (kayma yok; hareketi azaltta da yalnız solma). */
export function iskeletIcerikGirisi() {
  return FadeIn.duration(ISKELET.solma).easing(EGRI.solma).reduceMotion(ReduceMotion.Never);
}
