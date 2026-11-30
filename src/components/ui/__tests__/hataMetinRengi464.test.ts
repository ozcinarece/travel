// #464 (kanvas Temel › RENKLER "Hata metni · #B42318"): hata kutusunda yazı/zemin kontrastı ≥ 4,5:1.
import { describe, expect, it } from '@jest/globals';

import { yRenk } from '@/components/yonetim/tema';
import { renk } from '@/theme';

function goreliParlaklik(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function kontrast(a: string, b: string): number {
  const [x, y] = [goreliParlaklik(a), goreliParlaklik(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

describe('hata metni rengi (#464)', () => {
  it('KK1: uyariMetin eklendi; uyari ve uyariZemin değişmedi', () => {
    expect(renk.uyariMetin).toBe('#b42318');
    expect(renk.uyari).toBe('#d93a2b');
    expect(renk.uyariZemin).toBe('#fbe7e4');
  });

  it('KK4: uyariMetin / uyariZemin ≥ 4,5:1 (eski uyari / uyariZemin değildi)', () => {
    expect(kontrast(renk.uyariMetin, renk.uyariZemin)).toBeGreaterThanOrEqual(4.5);
    expect(kontrast(renk.uyari, renk.uyariZemin)).toBeLessThan(4.5);
  });

  it('BO: hataZemin üstündeki yazı hataMetin; beyazdaki hata uyari kalır', () => {
    expect(yRenk.hataMetin).toBe(renk.uyariMetin);
    expect(yRenk.hata).toBe(renk.uyari);
    expect(kontrast(yRenk.hataMetin, yRenk.hataZemin)).toBeGreaterThanOrEqual(4.5);
  });
});
