import { describe, expect, it } from '@jest/globals';

import { ty } from '../metin';
import { ogrenmeMetni } from '../yolFiyat';

// #788 KK4: BO › Yol fiyatları — çift satırında "Kesinleşen N · ortanca gerçek · ortanca sapma %"; N < 3 ise "—".
describe('#788 KK4 yol tahmini satırı', () => {
  it('üç ve üstü kesinleşmede sayı, ortanca gerçek (tam ₺) ve ortanca sapma', () => {
    expect(ogrenmeMetni({ yol_cifti_id: 'c1', kesinlesen: 7, ortanca_gercek_kurus: 312050, ortanca_sapma_yuzde: 9 })).toBe(
      'Kesinleşen 7 · ortanca gerçek 3.121 ₺ · ortanca sapma +%9',
    );
  });

  it('hiç kesinleşme yoksa "—"', () => {
    expect(ogrenmeMetni(undefined)).toBe('Kesinleşen: —');
    expect(ogrenmeMetni(null)).toBe('Kesinleşen: —');
    expect(ty('yol.ogrenmeYok')).toBe('Kesinleşen: —');
  });
});
