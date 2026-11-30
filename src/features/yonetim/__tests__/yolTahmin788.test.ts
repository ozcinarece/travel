import { describe, expect, it } from '@jest/globals';

import { ty } from '../metin';
import { istatistikDegerleri } from '../yolFiyat';

// #788 KK4: BO › Yol fiyatları — çift satırında "Kesinleşen N · ortanca gerçek · ortanca sapma %"; N < 3 ise "—".
describe('#788 KK4 yol tahmini satırı', () => {
  it('üç ve üstü kesinleşmede sayı, ortanca gerçek (₺) ve ortanca sapma', () => {
    const d = istatistikDegerleri({ yol_cifti_id: 'c1', kesinlesen: 7, ortanca_gercek_kurus: 312050, ortanca_sapma_yuzde: 9 });
    expect(d).toEqual({ n: 7, gercek: '3.120,50 ₺', sapma: 9 });
    expect(ty('yol.ogrenme', d!)).toBe('Kesinleşen 7 · ortanca gerçek 3.120,50 ₺ · ortanca sapma %9');
  });

  it('üçten az, hiç kesinleşme yok ya da ortanca boş gelirse "—"', () => {
    expect(istatistikDegerleri({ yol_cifti_id: 'c1', kesinlesen: 2, ortanca_gercek_kurus: 300000, ortanca_sapma_yuzde: 5 })).toBeNull();
    expect(istatistikDegerleri({ yol_cifti_id: 'c1', kesinlesen: 3, ortanca_gercek_kurus: null, ortanca_sapma_yuzde: null })).toBeNull();
    expect(istatistikDegerleri(undefined)).toBeNull();
    expect(ty('yol.ogrenmeYok')).toBe('Kesinleşen: —');
  });
});
