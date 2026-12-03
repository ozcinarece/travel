// #1025 KK3–KK4: Plan haritası uyarı satırı — tek terim "tahmini", büyük yazıda iki satır, liste payı ölçülen yükseklik.
import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'fs';
import { join } from 'path';

import tr from '../../../i18n/tr.json';
import { UYARI_SATIRI_EN_COK_SATIR, UYARI_SATIRI_MIN, uyariSatiriPayi } from '../uyariSatiri';

const program = (tr as unknown as { program: Record<string, string> }).program;
const UYARI_ANAHTARLARI = ['yuruyusHata', 'yolCizgisiHata', 'yuruyusYolHata', 'yuruyusYolSinir'] as const;

describe('#1025 KK3: uyarı satırında tek terim', () => {
  it.each(UYARI_ANAHTARLARI)('%s "tahmini" der, "kestirim" demez', (k) => {
    expect(program[k]).toMatch(/tahmini/);
    expect(program[k]).not.toMatch(/kestirim/i);
  });

  it('sınır metni çözüm cümlesini taşır', () => {
    expect(program.yuruyusYolSinir).toBe('Bugünlük sınıra ulaştın; süreler ve yol tahmini, yarın yeniden dene.');
    expect(program.yuruyusHata).toBe('Yürüyüş süreleri alınamadı; tahmini gösteriliyor.');
  });
});

describe('#1025 KK4: iki satıra inebilir, pay en az 20 pt', () => {
  it('ölçüm yokken ya da tek satırda 20 pt', () => {
    expect(UYARI_SATIRI_MIN).toBe(20);
    expect(uyariSatiriPayi(undefined)).toBe(20);
    expect(uyariSatiriPayi(null)).toBe(20);
    expect(uyariSatiriPayi(0)).toBe(20);
    expect(uyariSatiriPayi(19.5)).toBe(20);
  });

  it('iki satırda ölçülen yükseklik (yukarı yuvarlanır)', () => {
    expect(uyariSatiriPayi(33.4)).toBe(34);
    expect(uyariSatiriPayi(48)).toBe(48);
  });

  it('ekran satırı numberOfLines={2}, minHeight 20 ve ölçülen payı kullanır', () => {
    const kaynak = readFileSync(join(__dirname, '../../../app/seyahat/[id]/(sekmeler)/program.tsx'), 'utf8');
    expect(UYARI_SATIRI_EN_COK_SATIR).toBe(2);
    expect(kaynak).toMatch(/numberOfLines=\{UYARI_SATIRI_EN_COK_SATIR\}/);
    expect(kaynak).toMatch(/minHeight: UYARI_SATIRI_MIN/);
    expect(kaynak).toMatch(/haritaUyarisi \? uyariSatiriPayi\(uyariSatiriH\) : 0/);
    expect(kaynak).not.toMatch(/haritaUyarisi \? 20 : 0/);
  });
});
