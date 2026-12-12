// #1480 KK2: program (`prog`) henüz yokken gün başlığının alt satırı "Henüz durak yok" yazmaz; "Hesaplanıyor…" gösterilir.
import { describe, expect, it } from '@jest/globals';

import { gunOzetAdaylari } from '@/components/program/GunBasligi';
import { t } from '@/i18n';

const degerler = { bas: '09:30', bit: '13:28', n: 2, yol: 25 };

describe('#1480 KK2 · gün başlığı alt satır adayları', () => {
  it('prog yokken boş gün metni yok, kısa hesaplanıyor metni var', () => {
    const adaylar = gunOzetAdaylari(null, false);
    expect(adaylar).toEqual([t('program.liste.ozetHesaplaniyorKisa')]);
    expect(adaylar).not.toContain(t('program.liste.ozetBos'));
    expect(adaylar).not.toContain(t('program.liste.ozetBosKisa'));
    // Bitiş beklense de beklenmese de aynı: saat yokken uzun hesaplanıyor metni kurulamaz.
    expect(gunOzetAdaylari(null, true)).toEqual(adaylar);
  });

  it('duraksız gün: boş gün metni, uzundan kısaya', () => {
    expect(gunOzetAdaylari({ ...degerler, n: 0 }, false)).toEqual([t('program.liste.ozetBos'), t('program.liste.ozetBosKisa')]);
    expect(gunOzetAdaylari({ ...degerler, n: 0 }, true)).toEqual(['Bu güne henüz durak eklenmedi', 'Henüz durak yok']);
  });

  it('bitiş hesaplanırken: uzun ve kısa hesaplanıyor metni', () => {
    expect(gunOzetAdaylari(degerler, true)).toEqual(['09:30 – hesaplanıyor… · 2 durak', 'Hesaplanıyor…']);
  });

  it('duraklı gün: saatli üç aday, saat aralığı en sonda', () => {
    expect(gunOzetAdaylari(degerler, false)).toEqual(['09:30 – 13:28 · 2 durak · 25 dk yol', '09:30 – 13:28 · 2 durak', '09:30 – 13:28']);
  });
});
