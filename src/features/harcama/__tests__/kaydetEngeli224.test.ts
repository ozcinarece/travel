// #224 KK2: Kaydet'in neden satırı (saf).
import { describe, expect, it } from '@jest/globals';

import { kaydetEngeli } from '../kaydetEngeli';

describe('#224 kaydetEngeli', () => {
  const temel = { tutar: 10000, kur: 1, mod: 'esit' as const, kalan: 0, seciliKisi: 3, payliKisi: 3 };
  it('hazırsa neden yok', () => expect(kaydetEngeli(temel)).toBeNull());
  it('önce tutar, sonra kur', () => {
    expect(kaydetEngeli({ ...temel, tutar: null, kur: null })).toEqual({ tur: 'tutar' });
    expect(kaydetEngeli({ ...temel, kur: null })).toEqual({ tur: 'kur' });
  });
  it('Tutar modunda kalan ya da fazla, bölüşümden önce', () => {
    expect(kaydetEngeli({ ...temel, mod: 'tutar', kalan: 600, payliKisi: 0 })).toEqual({ tur: 'kalan', kurus: 600 });
    // Tutar modunda kimse seçili değilse kalan değil kişi nedeni (tutar kutusu yok).
    expect(kaydetEngeli({ ...temel, mod: 'tutar', kalan: 10000, seciliKisi: 0, payliKisi: 0 })).toEqual({ tur: 'kisi' });
    expect(kaydetEngeli({ ...temel, mod: 'tutar', kalan: -250 })).toEqual({ tur: 'fazla', kurus: 250 });
  });
  it('kimse seçili değil', () => {
    expect(kaydetEngeli({ ...temel, seciliKisi: 0, payliKisi: 0 })).toEqual({ tur: 'kisi' });
    expect(kaydetEngeli({ ...temel, mod: 'pay', seciliKisi: 0, payliKisi: 0 })).toEqual({ tur: 'kisi' });
  });
  it('#771 KK1: Pay modunda kişi seçili ama bütün paylar 0 → ayrı neden', () => {
    expect(kaydetEngeli({ ...temel, mod: 'pay', payliKisi: 0 })).toEqual({ tur: 'pay' });
  });
});
