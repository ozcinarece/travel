// #921: hareket dosyası — süreler ≤ 350 ms (KK2), eğri ve yay hedefi geçmez (overshoot yok), hareketi azalt dalı (KK5),
// #892 Kur geçişi değerleri değişmedi (KK6).
import { describe, expect, it, jest } from '@jest/globals';
import { AccessibilityInfo } from 'react-native';

import { KUTU_MS, ALT_MS, ALT_GECIKME_MS, GERI_MS, yiginGecisi } from '@/features/geziKur/gecis';
import { EGRI_NOKTALARI, EN_UZUN_MS, KUR_GECISI, LISTE_DEGISIMI, SURE, YAY, YAY_ALGI_KATSAYISI, kameraSuresi, yayHizla, yiginSecenekleri } from '@/ui/hareket';

/** Kübik bezier'in y(t) değeri (P0 = 0, P3 = 1). */
function bezierY(y1: number, y2: number, t: number) {
  const u = 1 - t;
  return 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t;
}

describe('#921 hareket dosyası', () => {
  it('KK2: her süre 350 ms ya da altında; yay ~300 ms\'de oturur', () => {
    for (const [ad, ms] of Object.entries(SURE)) {
      expect({ ad, ms: ms <= EN_UZUN_MS }).toEqual({ ad, ms: true });
      expect(ms).toBeGreaterThan(0);
    }
    expect(YAY.duration * YAY_ALGI_KATSAYISI).toBeLessThanOrEqual(EN_UZUN_MS);
    expect(Math.abs(YAY.duration * YAY_ALGI_KATSAYISI - SURE.sayfa)).toBeLessThanOrEqual(2);
    expect(LISTE_DEGISIMI.duration).toBeLessThanOrEqual(EN_UZUN_MS);
    expect(KUR_GECISI.altGecikme + KUR_GECISI.alt).toBeLessThanOrEqual(EN_UZUN_MS);
  });

  it('tablo değerleri: ekran 280, sayfa 300, karartma 200, toast 220/180, kamera 300, liste 200, dokunma 100', () => {
    expect(SURE).toMatchObject({ ekran: 280, sayfa: 300, karartma: 200, bildirimGiris: 220, bildirimCikis: 180, kamera: 300, liste: 200, dokunma: 100 });
    expect(SURE.sekme).toBeLessThanOrEqual(150);
  });

  it('KK2: eğriler hedefi geçmez (y kontrol noktaları [0, 1] içinde, eğri tekdüze artar)', () => {
    for (const [ad, [x1, y1, x2, y2]] of Object.entries(EGRI_NOKTALARI)) {
      for (const v of [x1, y1, x2, y2]) {
        expect({ ad, icinde: v >= 0 && v <= 1 }).toEqual({ ad, icinde: true });
      }
      let onceki = 0;
      for (let i = 1; i <= 100; i++) {
        const y = bezierY(y1, y2, i / 100);
        expect(y).toBeGreaterThanOrEqual(onceki - 1e-9);
        expect(y).toBeLessThanOrEqual(1 + 1e-9);
        onceki = y;
      }
    }
  });

  it('KK2: yay sekmez — kritik sönümlü ve hedefte kenetli; parmaktan devralınan hızla da', () => {
    expect(YAY.dampingRatio).toBeGreaterThanOrEqual(1);
    expect(YAY.overshootClamping).toBe(true);
    const hizli = yayHizla(4000);
    expect(hizli).toMatchObject({ dampingRatio: 1, overshootClamping: true, velocity: 4000, duration: YAY.duration });
  });

  it('KK1: yığın iOS ve Android\'de sağdan kayar; iOS süresi 280 ms', () => {
    expect(yiginSecenekleri(false, 'ios')).toEqual({ animation: 'simple_push', animationDuration: 280, animationMatchesGesture: true });
    expect(yiginSecenekleri(false, 'android')).toEqual({ animation: 'ios_from_right' });
  });

  it('KK5: hareketi azaltta kayma yok — yığın kısa solma, kamera anında', () => {
    for (const os of ['ios', 'android', 'web']) {
      const g = yiginSecenekleri(true, os);
      expect(g.animation).toBe('fade');
      expect(g.animationDuration).toBeLessThanOrEqual(SURE.karartma);
    }
    expect(kameraSuresi(true)).toBe(0);
    expect(kameraSuresi(false)).toBe(SURE.kamera);
  });

  it('KK6: #892 Kur geçişi aynı değerlerde (kutu 280, alt 240 + 60 gecikme, geri 200)', () => {
    expect([KUTU_MS, ALT_MS, ALT_GECIKME_MS, GERI_MS]).toEqual([280, 240, 60, 200]);
    expect(yiginGecisi('arama')).toEqual({ animation: 'fade', animationDuration: 200 });
  });
});

describe('#921 KK5: hareketi azalt canlı okunur (#896 ile aynı kural)', () => {
  it('açılıştaki değer okunur, `reduceMotionChanged` gelince değişir', async () => {
    let dinleyici: ((v: boolean) => void) | undefined;
    const oku = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const dinle = jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((olay: string, f: (v: boolean) => void) => {
      if (olay === 'reduceMotionChanged') dinleyici = f;
      return { remove: () => undefined };
    }) as unknown as typeof AccessibilityInfo.addEventListener);
    let modul!: typeof import('@/ui/hareket');
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- modül durumu (abonelik) her testte sıfırdan
      modul = require('@/ui/hareket');
    });
    expect(modul.hareketiAzaltMi()).toBe(false);
    await Promise.resolve();
    await Promise.resolve();
    expect(modul.hareketiAzaltMi()).toBe(true);
    dinleyici?.(false);
    expect(modul.hareketiAzaltMi()).toBe(false);
    dinleyici?.(true);
    expect(modul.hareketiAzaltMi()).toBe(true);
    expect(modul.rnZamanlama(SURE.liste).duration).toBe(0);
    oku.mockRestore();
    dinle.mockRestore();
  });
});
