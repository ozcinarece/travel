// #1025 KK3–KK4 · #1032 KK7–KK11: Plan haritası uyarı satırı — tek terim "tahmini", kesilmeyen satır,
// liste payı görünen satırların ölçülen yüksekliği.
import { describe, expect, it, jest } from '@jest/globals';
import { act, render, renderHook, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet, type LayoutChangeEvent } from 'react-native';

import { HaritaUyariSatiri } from '@/components/program/HaritaUyariSatiri';

import tr from '../../../i18n/tr.json';
import {
  HATA_SATIRI_MIN,
  IZIN_UYARISI_MIN,
  UYARI_SATIRI_MIN,
  haritaUyarisiAnahtari,
  olculenPay,
  ustUyariPayi,
  useOlculenYukseklik,
} from '../uyariSatiri';

const program = (tr as unknown as { program: Record<string, string> }).program;
const UYARI_ANAHTARLARI = ['yuruyusHata', 'yolCizgisiHata', 'yuruyusYolHata', 'yuruyusYolSinir', 'yuruyusSinir'] as const;
const yerlesim = (height: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width: 350, height } } }) as LayoutChangeEvent;

describe('#1025 KK3 / #1032 KK7–KK8: uyarı satırında tek terim ve noktalama', () => {
  it.each(UYARI_ANAHTARLARI)('%s "tahmini" der, "kestirim" demez, noktalı virgül kullanır', (k) => {
    expect(program[k]).toMatch(/tahmini/);
    expect(program[k]).not.toMatch(/kestirim/i);
    expect(program[k]).toMatch(/; /);
  });

  it('metinler KK ile birebir', () => {
    expect(program.yuruyusYolSinir).toBe('Bugünlük sınıra ulaştın; süreler ve yol tahmini, yarın yeniden dene.');
    expect(program.yuruyusHata).toBe('Yürüyüş süreleri alınamadı; tahmini gösteriliyor.');
    expect(program.yuruyusSinir).toBe('Bugünlük sınıra ulaştın; süreler tahmini, yarın yeniden dene.');
    expect(program.yolCizgisiHata).toBe('Yol çizgisi alınamadı; tahmini gösteriliyor.');
  });
});

describe('#1025: uyarı satırı anahtar seçimi', () => {
  const k = (matrisHata: boolean, matrisSiniri: boolean, yolCizgisiHata: boolean) => haritaUyarisiAnahtari({ matrisHata, matrisSiniri, yolCizgisiHata });
  it('hata yoksa satır yok', () => expect(k(false, false, false)).toBeNull());
  it('ikisi birden: tek satır; sınırda çözüm cümlesi', () => {
    expect(k(true, false, true)).toBe('program.yuruyusYolHata');
    expect(k(true, true, true)).toBe('program.yuruyusYolSinir');
  });
  it('#1032 KK7: yalnız süreler sınıra takılınca program.yuruyusSinir (yerler.gunlukSinir değil)', () => {
    expect(k(true, false, false)).toBe('program.yuruyusHata');
    expect(k(true, true, false)).toBe('program.yuruyusSinir');
    for (const a of [false, true]) for (const b of [false, true]) for (const c of [false, true]) expect(k(a, b, c) ?? '').toMatch(/^(program\.|$)/);
  });
  it('yalnız yol çizgisi', () => expect(k(false, false, true)).toBe('program.yolCizgisiHata'));
});

describe('#1025 KK4 / #1032 KK9: satır kesilmez, en az 20 pt, yüksekliğini bildirir', () => {
  it('numberOfLines yok, minHeight 20; onLayout ölçümü iletir', () => {
    const olcumler: number[] = [];
    render(<HaritaUyariSatiri metin={program.yuruyusSinir} onLayout={(e) => olcumler.push(e.nativeEvent.layout.height)} />);
    const satir = screen.getByTestId('harita-uyari-satiri');
    expect(satir.props.numberOfLines).toBeUndefined();
    expect(StyleSheet.flatten(satir.props.style).minHeight).toBe(UYARI_SATIRI_MIN);
    expect(screen.getByText(program.yuruyusSinir)).toBeTruthy();
    act(() => satir.props.onLayout(yerlesim(62)));
    expect(olcumler).toEqual([62]);
  });
});

describe('#1297 KK1: uyarı satırı metni değişince yeniden duyurulur', () => {
  it('ilk çizimde bir kez; aynı metinle yeniden çizimde duyuru yok; metin değişince yeni metin bir kez', () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    duyur.mockClear();
    try {
      const { rerender } = render(<HaritaUyariSatiri metin={program.yolCizgisiHata} />);
      expect(duyur.mock.calls).toEqual([[program.yolCizgisiHata]]);
      rerender(<HaritaUyariSatiri metin={program.yolCizgisiHata} />);
      expect(duyur).toHaveBeenCalledTimes(1);
      rerender(<HaritaUyariSatiri metin={program.yuruyusYolSinir} />);
      expect(duyur.mock.calls).toEqual([[program.yolCizgisiHata], [program.yuruyusYolSinir]]);
    } finally {
      duyur.mockRestore();
    }
  });
});

describe('#1032 KK11: üst satırların payı', () => {
  it('ölçüm yokken ya da tek satırda en küçükler', () => {
    expect(olculenPay(undefined, UYARI_SATIRI_MIN)).toBe(20);
    expect(olculenPay(19.5, UYARI_SATIRI_MIN)).toBe(20);
    expect(ustUyariPayi({ uyari: true, hata: true, izin: true })).toBe(UYARI_SATIRI_MIN + HATA_SATIRI_MIN + IZIN_UYARISI_MIN);
    expect(ustUyariPayi({ uyari: false, hata: false, izin: false, uyariH: 80, hataH: 40, izinH: 120 })).toBe(0);
  });

  it('büyük yazıda her satır ölçülen yüksekliğiyle (yukarı yuvarlanır)', () => {
    expect(olculenPay(33.4, UYARI_SATIRI_MIN)).toBe(34);
    expect(ustUyariPayi({ uyari: true, uyariH: 62, hata: true, hataH: 35.2, izin: true, izinH: 110 })).toBe(62 + 36 + 110);
    expect(ustUyariPayi({ uyari: false, uyariH: 62, hata: true, hataH: 35.2, izin: false, izinH: 110 })).toBe(36);
  });

  it('satır kaybolunca ölçüm en küçüğe döner; yeniden göründüğünde eski ölçüm kullanılmaz', () => {
    const { result, rerender } = renderHook(({ g }: { g: boolean }) => useOlculenYukseklik(g, UYARI_SATIRI_MIN), { initialProps: { g: true } });
    expect(result.current[0]).toBe(UYARI_SATIRI_MIN);
    act(() => result.current[1](yerlesim(62)));
    expect(result.current[0]).toBe(62);
    rerender({ g: false });
    expect(result.current[0]).toBe(UYARI_SATIRI_MIN);
    rerender({ g: true });
    expect(result.current[0]).toBe(UYARI_SATIRI_MIN);
  });
});
