// #1480: gün başlığının alt satır adayları (program.tsx'teki satır içi ifadeden taşındı; davranış aynı).
import { describe, expect, it } from '@jest/globals';

import { gunOzetAdaylari } from '@/components/program/GunBasligi';

const degerler = { bas: '09:30', bit: '13:28', n: 2, yol: 25 };

describe('#1480 · gün başlığı alt satır adayları', () => {
  it('duraksız gün: boş gün metni, uzundan kısaya', () => {
    expect(gunOzetAdaylari({ ...degerler, n: 0 }, false)).toEqual(['Bu güne henüz durak eklenmedi', 'Henüz durak yok']);
    expect(gunOzetAdaylari({ ...degerler, n: 0 }, true)).toEqual(['Bu güne henüz durak eklenmedi', 'Henüz durak yok']);
  });

  it('bitiş hesaplanırken: uzun ve kısa hesaplanıyor metni', () => {
    expect(gunOzetAdaylari(degerler, true)).toEqual(['09:30 – hesaplanıyor… · 2 durak', 'Hesaplanıyor…']);
  });

  it('duraklı gün: saatli üç aday, saat aralığı en sonda', () => {
    expect(gunOzetAdaylari(degerler, false)).toEqual(['09:30 – 13:28 · 2 durak · 25 dk yol', '09:30 – 13:28 · 2 durak', '09:30 – 13:28']);
  });

  it('program yokken (seyahatin hiç günü yok) boş gün metni; yüklenme anı bu ekranda yok — #1480 KK2 Ürün kararı (a)', () => {
    expect(gunOzetAdaylari(null, false)).toEqual(['Bu güne henüz durak eklenmedi', 'Henüz durak yok']);
  });
});
