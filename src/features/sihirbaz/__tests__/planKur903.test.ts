// #903 KK3: "Planı kur" ve listeden çoklu yerleştirme (Günlere dağıt) aynı dengeli kuralı kullanır — ~7 saati geçen gün
// yeni yer almaz; boş gün varken yeni yerler oraya gider.
import { describe, expect, it } from '@jest/globals';

import { DOLU_GUN_DK } from '@/schedule/tempo';

import { planKur, type PlanMekani } from '../planKur';

const m = (id: string, lat: number, dakika = 60): PlanMekani => ({ id, lat, lng: 31.6, dakika });

describe('#903 KK3 planKur dengeli kural', () => {
  // 1. gün: 7 durak × 60 dk (+ yol) > 7 saat; 2. gün boş.
  const mevcut = new Map([['g1', Array.from({ length: 7 }, (_, i) => m(`v${i}`, 40.73 + i * 0.001))]]);
  const gunler = [
    { id: 'g1', index: 1, kapasiteDk: 12 * 60 },
    { id: 'g2', index: 2, kapasiteDk: 12 * 60 },
  ];
  it('2 günlük gezi, 1. gün dolu, 2. gün boş → yeni yerler 2. güne', () => {
    const yeni = [m('a', 40.731), m('b', 40.732), m('c', 40.74)];
    const p = planKur(yeni, gunler, { mevcut });
    expect(p.gunler.find((g) => g.gunId === 'g1')!.mekanlar).toEqual([]);
    expect(p.gunler.find((g) => g.gunId === 'g2')!.mekanlar.map((x) => x.id).sort()).toEqual(['a', 'b', 'c']);
    expect(p.atanmamis).toEqual([]);
    expect(7 * 60).toBeGreaterThanOrEqual(DOLU_GUN_DK);
  });
  it('1. gün ~7 saatin ALTINDA dolu (3 durak, ~3 sa), 2. gün boş → uzak (≥3 km) yeni yerler 2. güne', () => {
    const uc = new Map([['g1', [m('v0', 40.73), m('v1', 40.731), m('v2', 40.732)]]]);
    // ~5 km kuzeyde dört yer: eski kota [4, 3] birini 1. güne koyardı.
    const yeni = [m('a', 40.775), m('b', 40.776), m('c', 40.777), m('d', 40.778)];
    const p = planKur(yeni, gunler, { mevcut: uc });
    expect(p.gunler.find((g) => g.gunId === 'g1')!.mekanlar).toEqual([]);
    expect(p.gunler.find((g) => g.gunId === 'g2')!.mekanlar.map((x) => x.id).sort()).toEqual(['a', 'b', 'c', 'd']);
  });
  it('boş gün varken 3 km’den yakın yer durağı olan güne girebilir; konumsuz yer boş güne', () => {
    const uc = new Map([['g1', [m('v0', 40.73), m('v1', 40.731), m('v2', 40.732)]]]);
    const yeni = [m('yakin', 40.7305), m('u1', 40.775), m('u2', 40.776), m('u3', 40.777), { id: 'konumsuz', lat: null, lng: null, dakika: 60 }];
    const p = planKur(yeni, gunler, { mevcut: uc });
    const g1 = p.gunler.find((g) => g.gunId === 'g1')!.mekanlar.map((x) => x.id);
    expect(g1.every((id) => id === 'yakin')).toBe(true);
    expect(p.gunler.find((g) => g.gunId === 'g2')!.mekanlar.map((x) => x.id)).toEqual(expect.arrayContaining(['u1', 'u2', 'u3', 'konumsuz']));
  });
  it('#1059: 1. gün ~7 saatin altındaysa ve yerler mevcut durağa dip dibeyse (≤ 800 m) hepsi o güne; bölünmez', () => {
    const az = new Map([['g1', [m('v0', 40.73)]]]);
    const p = planKur([m('a', 40.731), m('b', 40.732), m('c', 40.733)], gunler, { mevcut: az });
    const sayi = p.gunler.map((g) => g.mekanlar.length + (g.gunId === 'g1' ? 1 : 0));
    expect(sayi).toEqual([4, 0]);
  });

  it('1. gün ~7 saatin altındaysa ve yerler yakın ama yürüme mesafesinde değilse (1–3 km) kota eskisi gibi bölünür', () => {
    const az = new Map([['g1', [m('v0', 40.73)]]]);
    const p = planKur([m('a', 40.74), m('b', 40.75), m('c', 40.76)], gunler, { mevcut: az });
    const sayi = p.gunler.map((g) => g.mekanlar.length + (g.gunId === 'g1' ? 1 : 0));
    expect(sayi).toEqual([2, 2]);
  });
});
