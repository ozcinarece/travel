// #714 KK4–KK6: hesap silme notu, üyelik satırında "Bir üye", ayrılan ekleyenin adı.
import { describe, expect, it, jest } from '@jest/globals';

import { degisiklikKimi } from '@/features/program/degisiklikMetni';
import { t } from '@/i18n';

import { ekleyenAdi } from '../ekleyenAdi';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const uyeler = [
  { user_id: 'ben', display_name: 'Ece' },
  { user_id: 'ayse', display_name: 'Ayşe' },
];

describe('#714 KK4 · hesap silme notu', () => {
  it('davet linki açık kaldığı için "Paylaştığın gezi linkleri kapanır."', () => {
    expect(t('hesapSil.uyeNot').endsWith('Paylaştığın gezi linkleri kapanır.')).toBe(true);
  });
});

describe('#714 KK5 · değişikliği yapanın adı', () => {
  it('bulunan ad olduğu gibi', () => {
    expect(degisiklikKimi('members', 'Ayşe')).toBe('Ayşe');
    expect(degisiklikKimi('places', 'Ayşe')).toBe('Ayşe');
  });
  it('üyelik satırında ad yoksa "Bir üye"; öteki varlıklarda "Ayrılan üye"', () => {
    expect(degisiklikKimi('members', null)).toBe('Bir üye');
    expect(degisiklikKimi('members', undefined)).toBe('Bir üye');
    expect(`${degisiklikKimi('members', null)} ${t('degisiklik.uyeAyrildi')}`).toBe('Bir üye ayrıldı');
    expect(`${degisiklikKimi('members', null)} ${t('degisiklik.uyeKatildi')}`).toBe('Bir üye katıldı');
    expect(degisiklikKimi('stops', null)).toBe('Ayrılan üye');
  });
});

describe('#714 KK6 · mekanı ekleyenin adı', () => {
  it('üye adı; ayrılan ya da silinen hesap "Ayrılan üye"', () => {
    expect(ekleyenAdi('ayse', uyeler)).toBe('Ayşe');
    expect(ekleyenAdi('mert', uyeler)).toBe('Ayrılan üye');
    expect(ekleyenAdi(null, uyeler)).toBe('Ayrılan üye');
  });
  it('üyeler yüklenirken boş (satır gizli kalır)', () => {
    expect(ekleyenAdi('ayse', undefined)).toBe('');
    expect(ekleyenAdi(null, undefined)).toBe('');
  });
  it('Program: kendi eklediğin "Sen", üyeler yüklenmeden de', () => {
    const sen = { benId: 'ben', metin: t('seyahatler.sen') };
    expect(ekleyenAdi('ben', uyeler, sen)).toBe(t('seyahatler.sen'));
    expect(ekleyenAdi('ben', undefined, sen)).toBe(t('seyahatler.sen'));
    expect(ekleyenAdi(null, uyeler, sen)).toBe('Ayrılan üye');
  });
});
