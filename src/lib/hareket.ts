// #921 (Ece isteği, 1 Aralık): uygulamanın hareket dili tek dosyada. Süreler, eğriler ve yaylar burada; ekranlar sabit sayı
// yazmaz. Her geçiş yumuşak ama beklettirmez: hiçbiri 350 ms'yi aşmaz, hiçbir öğe sekmez (yaylar kritik sönümlü ve
// `overshootClamping`). Hareketi azalt açıksa kayma ve yay yerine kısa solma ya da anında (#896 ile aynı kural:
// `AccessibilityInfo` canlı okunur). Testler: `src/lib/__tests__/hareket921.test.ts`.
// Bu dosya Reanimated'i içe aktarmaz: `Foto` gibi web davet paketine giren bileşenler de süreleri buradan okur, paket büyümez.
// Eğriler worklet işlevi; Reanimated `withTiming` / düzen animasyonları UI iş parçacığında çalıştırır.
import { useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/** KK2: hiçbir geçiş bundan uzun sürmez. */
export const EN_UZUN_GECIS_MS = 350;

/** Süreler (ms). Tablo: #921 "Yapılacak". */
export const SURE = {
  /** Ekran ileri/geri (yığın): sağdan kayma, yavaşlayarak biter. */
  yigin: 280,
  /** Alttan açılan sayfa / modal yayının oturma süresi (yay `YAY.sayfa` bu sürede oturur). */
  sayfa: 300,
  /** Alt sayfa / modal kapanırken aşağı iniş. */
  sayfaCikis: 200,
  /** Modal arka plan karartması (açılış ve kapanış). */
  karartma: 200,
  /** Sekme değişimi solması (bugün sekmeler anında: `SEKME_GECISI`). */
  sekme: 150,
  /** Bildirim / toast: alttan giriş ve solarak çıkış. */
  bildirimGiris: 220,
  bildirimCikis: 180,
  /** Harita kamerası. */
  kamera: 300,
  /** Liste öğesi eklenip çıkarken yükseklik + solma. */
  liste: 200,
  /** Dokunma geri bildirimi. */
  dokunma: 100,
  /** Görseller yüklenince solarak gelir (KK4). */
  gorsel: 150,
  /** Hareketi azalt açıkken kayma / yay yerine kısa solma. */
  azaltilmis: 150,
} as const;

/** Bildirim alttan bu kadar aşağıdan girer (pt). */
export const BILDIRIM_KAYMA = 16;
/** Dokunma geri bildirimi: hafif solma ya da %97 küçülme. */
export const DOKUNMA = { saydamlik: 0.8, olcek: 0.97 } as const;

/**
 * Eğriler (0–1 → 0–1, worklet). Reanimated `Easing.out(Easing.cubic)`, `Easing.in(Easing.cubic)` ve
 * `Easing.inOut(Easing.quad)` ile aynı formüller.
 */
export const EGRI = {
  /** Girişler: hızlı başlar, yavaşlayarak biter. */
  yavaslayan: (t: number) => {
    'worklet';
    return 1 - (1 - t) ** 3;
  },
  /** Çıkışlar: yavaş başlar, hızlanarak gider. */
  hizlanan: (t: number) => {
    'worklet';
    return t ** 3;
  },
  /** Yerinde değişen öğe (liste, solma). */
  yumusak: (t: number) => {
    'worklet';
    return t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2;
  },
} as const;

/**
 * Yay: kritik sönümlü (sönüm oranı tam 1: `damping = 2·√(stiffness·mass)`), `overshootClamping` ile hedefi asla geçmez.
 * ω = 24 rad/s: yolun %99'u ~280 ms'de alınır; enerji eşiği yayı ~320 ms'de hedefe oturtur (Reanimated'in varsayılan eşiği
 * 6e-9 kuyruğu ~540 ms'ye uzatırdı). Bırakılan parmağın hızı `velocity` ile devralınır (v33 alt sayfa, #920).
 */
const OMEGA = 24;
export const YAY = {
  sayfa: { mass: 1, stiffness: OMEGA * OMEGA, damping: 2 * OMEGA, overshootClamping: true, energyThreshold: 6e-5 },
} as const;

/** Süreli geçiş ayarı (`withTiming`). */
export const ZAMAN = {
  sayfaCikis: { duration: SURE.sayfaCikis, easing: EGRI.hizlanan },
  karartmaGiris: { duration: SURE.karartma, easing: EGRI.yavaslayan },
  karartmaCikis: { duration: SURE.karartma, easing: EGRI.hizlanan },
  bildirimGiris: { duration: SURE.bildirimGiris, easing: EGRI.yavaslayan },
  bildirimCikis: { duration: SURE.bildirimCikis, easing: EGRI.hizlanan },
  azaltilmis: { duration: SURE.azaltilmis, easing: EGRI.yumusak },
  liste: { duration: SURE.liste, easing: EGRI.yumusak },
} as const;

/** #870 · #892: ana sayfa → Kur özel geçişi. Görünüşü değişmez; değerleri buradan okur (#921 KK6). */
export const KUR_GECISI = {
  /** Kutu ana sayfadaki yerinden kendi yerine (yığınla aynı süre ve eğri). */
  kutu: SURE.yigin,
  /** Başlık ve altındakiler: 40 pt aşağıdan, 60 ms gecikmeyle, 240 ms. */
  alt: 240,
  altGecikme: 60,
  altKayma: 40,
  /** Yığının kısa solması (iOS; geri dönüş de aynı). */
  geri: SURE.karartma,
  egri: EGRI.yavaslayan,
} as const;

export type YiginSecenegi = { animation: 'simple_push' | 'ios_from_right' | 'fade'; animationDuration?: number };

/**
 * Yığın geçişi (react-native-screens 4.26). iOS `simple_push`: sağdan kayma, `animationDuration` ile 280 ms, sekmeyen eğri
 * (`default` süre almaz). Android `ios_from_right`: iOS'taki gibi sağdan iter; süre sistemin kısa süresi (200 ms, hızlanıp
 * yavaşlayan) ve JS'ten değişmez. Hareketi azalt: kısa solma (iOS 150 ms; Android `fade` 150 ms).
 */
export function yiginSecenegi(azalt: boolean, platform: string): YiginSecenegi {
  if (azalt) return { animation: 'fade', animationDuration: SURE.azaltilmis };
  if (platform === 'android') return { animation: 'ios_from_right' };
  return { animation: 'simple_push', animationDuration: SURE.yigin };
}

/** Sekme değişimi: anında (kayma yok). Haritalı seyahat sekmeleri pasifken çizilmez (#79); solma onları etkilemesin diye. */
export const SEKME_GECISI = { animation: 'none' } as const;

// "Hareketi azalt" uygulama boyunca tek yerden: açılışta bir kez sorulur, `reduceMotionChanged` ile canlı güncellenir.
let azaltildi = false;
const dinleyiciler = new Set<() => void>();
let baslatildi = false;

function azaltDinle() {
  if (baslatildi) return;
  baslatildi = true;
  const yay = (v: boolean) => {
    azaltildi = v;
    dinleyiciler.forEach((d) => d());
  };
  Promise.resolve()
    .then(() => AccessibilityInfo.isReduceMotionEnabled())
    .then(
      (v) => {
        if (typeof v === 'boolean') yay(v);
      },
      () => undefined,
    );
  AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v: boolean) => yay(!!v));
}

/** Son bilinen "Hareketi azalt" değeri (hook dışında: ör. navigasyon parametresi kararı). */
export function hareketiAzaltAcik(): boolean {
  azaltDinle();
  return azaltildi;
}

/** Testler için: önbelleği sıfırlar. */
export function hareketiAzaltSifirla() {
  azaltildi = false;
  baslatildi = false;
  dinleyiciler.clear();
}

/**
 * KK5: "Hareketi azalt" canlı okunur (#896 KK1'deki kural: ayar uygulama açıkken değişirse de uyulur). Uygulama açıldıktan
 * sonra ilk karede de doğru değer (modül önbelleği); değişince yeniden çizer.
 */
export function useHareketiAzalt(): boolean {
  return useSyncExternalStore(abone, hareketiAzaltAcik, hareketiAzaltAcik);
}

function abone(d: () => void) {
  dinleyiciler.add(d);
  return () => {
    dinleyiciler.delete(d);
  };
}

/** Yığınların ortak ekran ayarı: başlık yok + bu platformun yığın geçişi (hareketi azalt canlı). */
export function useYiginAyari() {
  const azalt = useHareketiAzalt();
  const [ayarlar] = useState(() => ({
    acik: { headerShown: false, ...yiginSecenegi(true, Platform.OS) },
    kapali: { headerShown: false, ...yiginSecenegi(false, Platform.OS) },
  }));
  return azalt ? ayarlar.acik : ayarlar.kapali;
}
