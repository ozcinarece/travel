// #921 KK1 · KK2 · KK5 · KK6: hareket dosyasının değerleri ve kuralları.
// KK2 yay testi Reanimated 4.5'in `withSpring` adımını aynen izler (spring.ts / springUtils.ts: kritik sönümlü kapalı çözüm,
// ≤ 64 ms kare, enerji eşiğinde hedefe oturma); taklit Reanimated'de yay çalışmadığı için hesap burada.
import { describe, expect, it, jest } from '@jest/globals';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { AccessibilityInfo } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';

import { ALT_GECIKME_MS, ALT_KAYMA, ALT_MS, GERI_MS, KUTU_MS } from '@/features/geziKur/gecis';
import { EGRI, EN_UZUN_GECIS_MS, hareketiAzaltSifirla, KUR_GECISI, SEKME_GECISI, SURE, useHareketiAzalt, YAY, yiginSecenegi, ZAMAN } from '@/lib/hareket';

type Yay = { mass: number; stiffness: number; damping: number; overshootClamping: boolean; energyThreshold: number };

/** Reanimated `withSpring`'in kare kare benzetimi: hedefe oturma anı (ms) ve hedefi geçip geçmediği. */
function yayBenzet(y: Yay, { baslangic, hedef, hiz = 0, kare = 1000 / 60 }: { baslangic: number; hedef: number; hiz?: number; kare?: number }) {
  const omega0 = Math.sqrt(y.stiffness / y.mass);
  const zeta = y.damping / (2 * Math.sqrt(y.stiffness * y.mass));
  const enerji = (x: number, v: number) => 0.5 * y.stiffness * x ** 2 + 0.5 * y.mass * v ** 2;
  let konum = baslangic;
  let v = hiz;
  const ilkEnerji = enerji(hedef - baslangic, hiz);
  let gecti = false;
  for (let zaman = kare; zaman < 5000; zaman += kare) {
    const t = Math.min(kare, 64) / 1000;
    const x0 = konum - hedef;
    const zarf = Math.exp(-omega0 * t);
    konum = hedef + zarf * (x0 + (v + omega0 * x0) * t);
    v = zarf * -omega0 * (x0 + (v + omega0 * x0) * t) + zarf * (v + omega0 * x0);
    const sol = Math.min(baslangic, hedef);
    const sag = Math.max(baslangic, hedef);
    // `overshootClamping`: aralığın dışına çıkan kare hedefe oturur (springUtils `isAnimationTerminatingCalculation`).
    if (konum < sol - 1e-9 || konum > sag + 1e-9) {
      gecti = true;
      if (y.overshootClamping) return { ms: zaman, gecti, zeta };
    }
    if (ilkEnerji === 0 || enerji(hedef - konum, v) / ilkEnerji <= y.energyThreshold) return { ms: zaman, gecti, zeta };
  }
  return { ms: Infinity, gecti, zeta };
}

describe('#921 KK2: hiçbir geçiş 350 ms\'den uzun değil, hiçbir şey sekmiyor', () => {
  it('tablodaki başlangıç değerleri', () => {
    expect(SURE).toMatchObject({ yigin: 280, sayfa: 300, karartma: 200, sekme: 150, bildirimGiris: 220, bildirimCikis: 180, kamera: 300, liste: 200 });
    expect(SURE.dokunma).toBeLessThanOrEqual(100);
  });

  it('her süre ve süreli geçiş ≤ 350 ms', () => {
    for (const ms of Object.values(SURE)) expect(ms).toBeLessThanOrEqual(EN_UZUN_GECIS_MS);
    for (const z of Object.values(ZAMAN)) expect(z.duration).toBeLessThanOrEqual(EN_UZUN_GECIS_MS);
    expect(KUR_GECISI.altGecikme + KUR_GECISI.alt).toBeLessThanOrEqual(EN_UZUN_GECIS_MS);
    expect(KUR_GECISI.kutu).toBeLessThanOrEqual(EN_UZUN_GECIS_MS);
  });

  it('yay kritik sönümlü ve hedefi geçemez (overshootClamping)', () => {
    const y = YAY.sayfa;
    expect(y.damping / (2 * Math.sqrt(y.stiffness * y.mass))).toBe(1);
    expect(y.overshootClamping).toBe(true);
  });

  it.each([
    ['60 fps, duran sayfa açılır', { baslangic: 640, hedef: 0 }],
    ['120 fps, duran sayfa açılır', { baslangic: 640, hedef: 0, kare: 1000 / 120 }],
    ['kısa yol', { baslangic: 40, hedef: 0 }],
    ['bırakılan parmak hedefe yavaş gidiyor (hız devri)', { baslangic: 120, hedef: 0, hiz: -300 }],
    ['bırakılan parmak hedefe hızlı gidiyor', { baslangic: 120, hedef: 0, hiz: -3000 }],
  ] as [string, { baslangic: number; hedef: number; hiz?: number; kare?: number }][])('yay ~300 ms\'de oturur, 350 ms\'yi geçmez: %s', (_ad, g) => {
    const r = yayBenzet(YAY.sayfa, g);
    expect(r.ms).toBeLessThanOrEqual(EN_UZUN_GECIS_MS);
    if (!g.hiz) {
      expect(r.gecti).toBe(false);
      expect(r.ms).toBeGreaterThanOrEqual(SURE.sayfa - 20);
    }
  });

  it('eğriler 0\'dan 1\'e tekdüze gider, 1\'i geçmez (sekme yok)', () => {
    for (const f of Object.values(EGRI)) {
      expect(f(0)).toBeCloseTo(0, 10);
      expect(f(1)).toBeCloseTo(1, 10);
      let onceki = 0;
      for (let i = 1; i <= 100; i++) {
        const d = f(i / 100);
        expect(d).toBeGreaterThanOrEqual(onceki - 1e-12);
        expect(d).toBeLessThanOrEqual(1 + 1e-12);
        onceki = d;
      }
    }
    // Reanimated `Easing.out(Easing.cubic)` ile aynı.
    expect(EGRI.yavaslayan(0.5)).toBeCloseTo(0.875, 10);
  });
});

describe('#921 KK1 · KK5: yığın ve sekme geçişleri', () => {
  it('iOS sağdan 280 ms, Android iOS gibi sağdan; hareketi azaltta kısa solma', () => {
    expect(yiginSecenegi(false, 'ios')).toEqual({ animation: 'simple_push', animationDuration: SURE.yigin });
    expect(yiginSecenegi(false, 'android')).toEqual({ animation: 'ios_from_right' });
    expect(yiginSecenegi(true, 'ios')).toEqual({ animation: 'fade', animationDuration: SURE.azaltilmis });
    expect(yiginSecenegi(true, 'android')).toEqual({ animation: 'fade', animationDuration: SURE.azaltilmis });
    expect(SEKME_GECISI).toEqual({ animation: 'none' });
  });
});

describe('#921 KK6: #892 Kur geçişi aynı görünüşte, değerler hareket dosyasından', () => {
  it('kutu 280, alt 240 (+60 gecikme), 40 pt, geri solma 200', () => {
    expect([KUTU_MS, ALT_MS, ALT_GECIKME_MS, ALT_KAYMA, GERI_MS]).toEqual([280, 240, 60, 40, 200]);
    expect(KUTU_MS).toBe(SURE.yigin);
  });
});

describe('#921 KK5: hareketi azalt canlı okunur', () => {
  it('ayar uygulama açıkken değişince hook yeni değeri verir', async () => {
    hareketiAzaltSifirla();
    let dinleyici: ((v: boolean) => void) | undefined;
    const ekle = jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((ad: string, f: (v: boolean) => void) => {
      if (ad === 'reduceMotionChanged') dinleyici = f;
      return { remove: () => undefined };
    }) as never);
    const sor = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const { result } = renderHook(() => useHareketiAzalt());
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current).toBe(false);
    act(() => dinleyici?.(true));
    expect(result.current).toBe(true);
    act(() => dinleyici?.(false));
    expect(result.current).toBe(false);
    ekle.mockRestore();
    sor.mockRestore();
    hareketiAzaltSifirla();
  });
});

/**
 * KK1 (grep kanıtı): ekranlarda dağınık süre / eğri / yay sayısı kalmadı. Kural dışı yalnız harita çekirdeği (#907 aynı anda
 * değişiyor; kamera süresi `SURE.kamera` olarak hazır, bağlama #907 / #920'de).
 */
const KOK = path.resolve(__dirname, '../..');
const ISTISNA = [path.join('components', 'harita') + path.sep, path.join('lib', 'hareket.ts')];
const YASAK: [RegExp, string][] = [
  [/animationType="(slide|fade)"/, 'RN Modal kendi geçişi (HareketliModal kullan)'],
  [/Animated\.(spring|timing)\(/, 'RN Animated yay/süre'],
  [/LayoutAnimation\.Presets/, 'LayoutAnimation hazır ayarı'],
  [/\btransition=\{\d+\}/, 'görsel solma sayısı (Foto varsayılanı SURE.gorsel)'],
  [/\b(duration|animationDuration):\s*[1-9]\d*/, 'sabit süre'],
  [/Easing\.(out|in|inOut|bezier)\(/, 'dağınık eğri'],
  [/\b(bounciness|tension|friction|stiffness|damping):\s*\d/, 'dağınık yay'],
];

function dosyalar(dizin: string): string[] {
  return readdirSync(dizin).flatMap((ad) => {
    const tam = path.join(dizin, ad);
    if (statSync(tam).isDirectory()) return ad === '__tests__' ? [] : dosyalar(tam);
    return /\.tsx?$/.test(ad) ? [tam] : [];
  });
}

describe('#921 KK1: kodda dağınık süre/eğri sayısı yok', () => {
  it('src altında (harita çekirdeği hariç) yasak kalıp yok', () => {
    const ihlaller: string[] = [];
    for (const f of dosyalar(KOK)) {
      const goreli = path.relative(KOK, f);
      if (ISTISNA.some((i) => goreli.startsWith(i))) continue;
      readFileSync(f, 'utf8')
        .split('\n')
        .forEach((satir, i) => {
          if (/^\s*(\/\/|\*|\/\*)/.test(satir)) return;
          for (const [d, neden] of YASAK) if (d.test(satir)) ihlaller.push(`${goreli}:${i + 1} ${neden}`);
        });
    }
    expect(ihlaller).toEqual([]);
  });
});
