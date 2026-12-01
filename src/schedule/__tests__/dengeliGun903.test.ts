// #903 KK2 · KK4: dengeli gün önerisi senaryoları (boş gün, dolu gün, uzak yer, yakın yer).
import { describe, expect, it } from '@jest/globals';

import { BOS_GUN_VARKEN_M, DOLU_GUN_DK, dengeliGun, gunPuani, UZAK_GUN_M, type OneriGunu } from '../tempo';

// 1 km ≈ 1/111,2 derece enlem.
const merkez = { lat: 40.73, lng: 31.6 };
const kuzeye = (km: number) => ({ lat: merkez.lat + km / 111.2, lng: merkez.lng });
const gun = (id: string, index: number, duraklar: { lat: number; lng: number }[], planliDk: number): OneriGunu => ({ id, index, duraklar, planliDk });

describe('#903 dengeliGun', () => {
  it('eşikler: ~7 saat, 15 km, 3 km', () => {
    expect(DOLU_GUN_DK).toBe(420);
    expect(UZAK_GUN_M).toBe(15000);
    expect(BOS_GUN_VARKEN_M).toBe(3000);
  });

  it('boş gün: 1. gün dolu, 2. gün boş, yer 1. güne 5 km → 2. gün (eski kural 1. günü verirdi)', () => {
    expect(dengeliGun(kuzeye(5), [gun('g1', 1, [merkez], 180), gun('g2', 2, [], 0)])).toBe('g2');
  });

  it('yakın yer: boş gün varken 3 km’den yakın dolu gün önerilir', () => {
    expect(dengeliGun(kuzeye(1), [gun('g1', 1, [merkez], 180), gun('g2', 2, [], 0)])).toBe('g1');
  });

  it('dolu gün: planlı süresi ~7 saati geçen gün en yakın olsa da önerilmez', () => {
    expect(dengeliGun(kuzeye(0.2), [gun('g1', 1, [merkez], DOLU_GUN_DK + 30), gun('g2', 2, [], 0)])).toBe('g2');
    expect(dengeliGun(kuzeye(0.2), [gun('g1', 1, [merkez], DOLU_GUN_DK + 30), gun('g2', 2, [kuzeye(6)], 120)])).toBe('g2');
    expect(dengeliGun(merkez, [gun('g1', 1, [merkez], DOLU_GUN_DK + 1)])).toBeNull();
  });

  it('uzak yer: tüm günlere 15 km’den uzaksa boş gün; boş gün yoksa puanı en iyi gün', () => {
    const uzak = kuzeye(40);
    expect(dengeliGun(uzak, [gun('g1', 1, [merkez], 60), gun('g2', 2, [kuzeye(2)], 60), gun('g3', 3, [], 0)])).toBe('g3');
    expect(dengeliGun(uzak, [gun('g1', 1, [merkez], 60), gun('g2', 2, [kuzeye(30)], 60)])).toBe('g2');
  });

  it('doluluk: boş gün yokken yakınlık ve yük birlikte tartılır', () => {
    // g1 0,5 km ama 6 saat dolu; g2 2 km, 1 saat → g2 (0,5 + 6 > 2 + 1).
    const g1 = gun('g1', 1, [kuzeye(0.5)], 360);
    const g2 = gun('g2', 2, [kuzeye(-2)], 60);
    expect(gunPuani(merkez, g1)).toBeGreaterThan(gunPuani(merkez, g2));
    expect(dengeliGun(merkez, [g1, g2])).toBe('g2');
  });

  it('durağı olmayan gezide ilk boş gün; konumsuz yerde boş gün', () => {
    expect(dengeliGun(merkez, [gun('g2', 2, [], 0), gun('g1', 1, [], 0)])).toBe('g1');
    expect(dengeliGun(null, [gun('g1', 1, [merkez], 60), gun('g2', 2, [], 0)])).toBe('g2');
  });
});
