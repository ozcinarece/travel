// #1431 KK1: ana sayfa "Harcamaları kapat" kartında ek kurulamayan (rakamla biten) ad tutara yapışmaz: "**Ayşe 2** · 250 ₺",
// harcama satırıyla aynı kalıp (`kisiTutarMetni`). Kalın kısım yalnız ad; ekli adda görünüm değişmez ("**Kemal**’e 250 ₺").
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';

import { HarcamaKapatKarti, kisiKuyrugu } from '@/components/anasayfa/HarcamaKapatKarti';
import type { AcikBorc } from '@/features/anasayfa/serit';
import type { Kisiler } from '@/features/harcama/metin';

jest.mock('expo-router', () => ({ router: { navigate: jest.fn(), push: jest.fn() } }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const kisilerDen = (AD: Record<string, string>) =>
  ({ ad: (id: string) => AD[id] ?? 'Ayrılan üye', foto: () => null, renk: () => '#152a6b', uyeIdleri: Object.keys(AD) }) as unknown as Kisiler;

const kart = (AD: Record<string, string>, net: number, karsilar: { id: string; tutar: number }[]) => {
  const borc = { transfer: 1, benimNet: net, karsilar, kisiler: kisilerDen(AD) } as AcikBorc;
  return render(<HarcamaKapatKarti sehir="Roma" borc={borc} onBakiyeler={() => {}} />);
};

describe('#1431 KK1 · kartta ayıraç', () => {
  it('kuyruk harcama satırının kalıbından', () => {
    expect(kisiKuyrugu('Ayşe 2', '250 ₺', true)).toBe(' · 250 ₺');
    expect(kisiKuyrugu('Ayşe 2', '250 ₺', false)).toBe(' · 250 ₺');
    expect(kisiKuyrugu('Kemal', '250 ₺', true)).toBe('’e 250 ₺');
    expect(kisiKuyrugu('Mert', '250 ₺', false)).toBe(' 250 ₺');
    // Baştaki/sondaki boşluk kuyruğa taşmaz (" Mert" → "Mertt 250" olmasın).
    expect(kisiKuyrugu(' Mert ', '250 ₺', false)).toBe(' 250 ₺');
    expect(kisiKuyrugu(' Kemal', '250 ₺', true)).toBe('’e 250 ₺');
  });

  it('borçlu, iki satır: rakamla biten ad "Ayşe 2 · 250 ₺", ekli ad "Kemal’e 50 ₺"; kalın kısım yalnız ad', () => {
    const { getByText } = kart({ a: 'Ayşe 2', k: 'Kemal' }, -30000, [
      { id: 'a', tutar: -25000 },
      { id: 'k', tutar: -5000 },
    ]);
    expect(getByText(/Ayşe 2 · 250 ₺ · Kemal’e 50 ₺/)).toBeTruthy();
    expect(getByText('Ayşe 2')).toBeTruthy();
    expect(getByText('Kemal')).toBeTruthy();
  });

  it('alacaklı: "Ayşe 2 · 250 ₺", ekli adda eski biçim "Mert 50 ₺"', () => {
    const { getByText } = kart({ a: 'Ayşe 2', m: ' Mert' }, 30000, [
      { id: 'a', tutar: 25000 },
      { id: 'm', tutar: 5000 },
    ]);
    expect(getByText(/Ayşe 2 · 250 ₺ · Mert 50 ₺/)).toBeTruthy();
    expect(getByText('Ayşe 2')).toBeTruthy();
    expect(getByText('Mert')).toBeTruthy();
  });
});
