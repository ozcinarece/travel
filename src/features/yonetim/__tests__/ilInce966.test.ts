import { describe, expect, it } from '@jest/globals';

import { MERKEZ_ESIGI, merkezSayisi, merkezUyarisi, type MerkezSatiri } from '@/features/yonetim/ilOneri';
import { ty } from '@/features/yonetim/metin';

// #966 KK4 (Ürün 13 Aralık 15:18): il merkezi bölgesinde < 15 öneri olan ilde BO'da "ince" uyarısı; Kırıkkale (11) ve Rize (14)
// istisna. Sayım Rehber'in #1011 sayımıyla aynı: görünür, konumlu (osm ya da place_id), merkeze ≤ 15 km.
const merkezde = (n: number, ek: Partial<MerkezSatiri> = {}): MerkezSatiri[] =>
  Array.from({ length: n }, (_, i) => ({ merkeze_km: i % 15, place_id: `p${i}`, osm: null, gorunur: true, ...ek }));

describe('#966 KK4 merkezSayisi', () => {
  it('yalnız görünür, konumlu ve merkeze ≤ 15 km satırları sayar', () => {
    expect(
      merkezSayisi([
        { merkeze_km: 15, place_id: 'a', gorunur: true },
        { merkeze_km: 0, place_id: null, osm: 'node/1', gorunur: true },
        { merkeze_km: 15.1, place_id: 'b', gorunur: true },
        { merkeze_km: null, place_id: 'c', gorunur: true },
        { merkeze_km: 2, place_id: null, osm: null, gorunur: true },
        { merkeze_km: 2, place_id: 'd', gorunur: false },
      ]),
    ).toBe(2);
  });
});

describe('#966 KK4 merkezUyarisi', () => {
  it('eşiğin altındaki ilde uyarı: Merkez 11/15', () => {
    expect(merkezUyarisi('sinop', merkezde(11))).toEqual({ n: 11, esik: MERKEZ_ESIGI });
    expect(ty('ilOneri.inceEk', { n: 11, esik: 15 })).toBe(' · ince (Merkez 11/15)');
  });

  it('eşikteki ilde (15) uyarı yok', () => {
    expect(merkezUyarisi('sinop', merkezde(15))).toBeNull();
  });

  it('eşiği yalnız ilçedeki yerlerle geçen ilde uyarı var (bölge sayılmaz, Merkez sayılır)', () => {
    expect(merkezUyarisi('sinop', [...merkezde(2), ...merkezde(40, { merkeze_km: 60 })])).toEqual({ n: 2, esik: 15 });
  });

  it('istisna illerde eşik onaylı sayı: Rize 14 ve Kırıkkale 11 uyarısız', () => {
    expect(merkezUyarisi('rize', merkezde(14))).toBeNull();
    expect(merkezUyarisi('kirikkale', merkezde(11))).toBeNull();
  });

  it('#966 A illerinde (Muğla, Aydın) eşik 8, Şırnak\'ta 2 (#1091)', () => {
    for (const il of ['mugla', 'aydin']) {
      expect(merkezUyarisi(il, merkezde(8))).toBeNull();
      expect(merkezUyarisi(il, merkezde(7))).toEqual({ n: 7, esik: 8 });
    }
    expect(merkezUyarisi('sirnak', merkezde(2))).toBeNull();
    expect(merkezUyarisi('sirnak', merkezde(1))).toEqual({ n: 1, esik: 2 });
  });

  it.each<[string, number, string]>([
    ['agri', 3, '#1082, #1091'],
    ['duzce', 6, '#1085'],
    ['bingol', 5, '#1091'],
  ])('%s eşiği %i (%s): eşikte uyarı yok, bir eksikte uyarı var', (il, esik) => {
    expect(merkezUyarisi(il, merkezde(esik))).toBeNull();
    expect(merkezUyarisi(il, merkezde(esik - 1))).toEqual({ n: esik - 1, esik });
  });

  it('istisna ilde onaylı sayının altına düşerse uyarı o ilin eşiğiyle', () => {
    expect(merkezUyarisi('rize', merkezde(13))).toEqual({ n: 13, esik: 14 });
  });
});
