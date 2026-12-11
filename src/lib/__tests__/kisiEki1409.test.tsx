// #1409 (#1404 küçükleri; görsel değişiklik yok, yalnız metin):
// KK1: ek kurulamayan (rakamla biten) adda ad ile tutar arasına " · " (`kisiTutarMetni`; Harcama sekmesi harcamaEkranlari.test.tsx'te).
// KK2: ünlüsüz kısaltma ve tek harfte ek son harfin okunuşundan. KK3: listede olmayan ince "l"li adlar.
// KK4: HarcamaKapatKarti ekin yalnız son kelimeden kurulmasına karşı çizilerek sınanır (iki kelimeli ad, son kelime ünlüsüz).
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';

import { HarcamaKapatKarti } from '@/components/anasayfa/HarcamaKapatKarti';
import { HatirlatmaSatiri } from '@/components/harcama/HatirlatmaSatiri';
import type { AcikBorc } from '@/features/anasayfa/serit';
import type { HarcamaOzeti } from '@/features/harcama/hesap';
import { kisiTutarMetni, type Kisiler } from '@/features/harcama/metin';
import { kisiYonelmeEkli } from '@/lib/ek';

jest.mock('expo-router', () => ({ router: { navigate: jest.fn(), push: jest.fn() } }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const kisilerDen = (AD: Record<string, string>) =>
  ({ ad: (id: string) => AD[id] ?? 'Ayrılan üye', foto: () => null, renk: () => '#152a6b', uyeIdleri: Object.keys(AD) }) as unknown as Kisiler;

describe('#1409 KK1 · rakamla biten ad tutara yapışmaz', () => {
  it('ek kurulamayınca " · " ayıraç; kurulunca eski biçim', () => {
    expect(kisiTutarMetni('Ayşe 2', '160 ₺', true)).toBe('Ayşe 2 · 160 ₺');
    expect(kisiTutarMetni('Ayşe 2', '300', false)).toBe('Ayşe 2 · 300');
    expect(kisiTutarMetni(' Mert. ', '50', true)).toBe('Mert. · 50');
    expect(kisiTutarMetni('Ali Demirci', '160 ₺', true)).toBe("Ali Demirci'ye 160 ₺");
    expect(kisiTutarMetni('Mert', '160', false)).toBe('Mert 160');
  });

  it('hatırlatma satırı: "Borcun: Ayşe 2 · 160 ₺ · Kemal\'e 50 ₺"', () => {
    const k = kisilerDen({ ayse: 'Ayşe 2', kemal: 'Kemal' });
    const ozet = { benimNet: -21000, karsilar: [{ id: 'ayse', tutar: 16000 }, { id: 'kemal', tutar: 5000 }] } as unknown as HarcamaOzeti;
    const { getByText } = render(<HatirlatmaSatiri ozet={ozet} k={k} ibanlar={undefined} onBakiyeler={() => {}} seyahatId="t1" />);
    expect(getByText("Borcun: Ayşe 2 · 160 ₺ · Kemal'e 50 ₺")).toBeTruthy();
  });

  it('alacaklıyken de: "Sana borçlular: Ayşe 2 · 160 ₺"', () => {
    const k = kisilerDen({ ayse: 'Ayşe 2' });
    const ozet = { benimNet: 16000, karsilar: [{ id: 'ayse', tutar: 16000 }] } as unknown as HarcamaOzeti;
    const { getByText } = render(<HatirlatmaSatiri ozet={ozet} k={k} ibanlar={undefined} onBakiyeler={() => {}} seyahatId="t1" />);
    expect(getByText('Sana borçlular: Ayşe 2 · 160 ₺')).toBeTruthy();
  });
});

describe('#1409 KK2 · ünlüsüz kısaltma ve tek harf', () => {
  it.each([
    ['TK', "TK'ye"],
    ['B', "B'ye"],
    ['C', "C'ye"],
    ['D', "D'ye"],
    ['K', "K'ye"],
    ['BL', "BL'ye"],
    ['MS', "MS'ye"],
    ['Ç', "Ç'ye"],
    ['Ahmet K', "Ahmet K'ye"],
    ['Okan Ş', "Okan Ş'ye"],
  ])('%s → %s', (ad, beklenen) => {
    expect(kisiYonelmeEkli(ad)).toBe(beklenen);
  });

  it('harf kuralı yalnız büyük harfli ya da tek harfli son kelimede: "Lynn\'e", "Ayşe Wynn\'e", "TK\'ye" yan yana', () => {
    expect(kisiYonelmeEkli('Lynn')).toBe("Lynn'e");
    expect(kisiYonelmeEkli('Flynn')).toBe("Flynn'e");
    expect(kisiYonelmeEkli('Ayşe Wynn')).toBe("Ayşe Wynn'e");
    expect(kisiYonelmeEkli('TK')).toBe("TK'ye");
    expect(kisiYonelmeEkli('Okan W')).toBe("Okan W'ye");
  });

  it('ünlüsü olan ve başka alfabedeki adlar eski kuralda', () => {
    expect(kisiYonelmeEkli('Kaan')).toBe("Kaan'a");
    expect(kisiYonelmeEkli('Deniz')).toBe("Deniz'e");
    expect(kisiYonelmeEkli('Elif Su')).toBe("Elif Su'ya");
    expect(kisiYonelmeEkli('Иван')).toBe("Иван'e");
    // KK4: kalınlık son kelimeden; önceki kelimenin ünlüsü karışmaz.
    expect(kisiYonelmeEkli('Okan Иван')).toBe("Okan Иван'e");
  });
});

describe('#1409 KK3 · listede olmayan ince "l"li adlar', () => {
  it.each(['Hayal', 'İkbal', 'Resul', 'İclal', 'Celal', 'Cemal', 'Hilal', 'Kemal'])('%s → -e', (ad) => {
    expect(kisiYonelmeEkli(ad)).toBe(`${ad}'e`);
  });
});

describe('#1409 KK4 · kart, satırla aynı kişi ekini gösterir', () => {
  const kart = (ad: string) => {
    const borc = { transfer: 1, benimNet: -25000, karsilar: [{ id: 'x', tutar: -25000 }], kisiler: kisilerDen({ x: ad }) } as AcikBorc;
    return render(<HarcamaKapatKarti sehir="Roma" borc={borc} onBakiyeler={() => {}} />);
  };

  it('iki kelimeli, son kelimesi ünlüsüz ad: "Okan TK’ye 250 ₺"', () => {
    const { getByText } = kart('Okan TK');
    // Ad kalın ayrı Text içinde; satırın tamamı iç içe Text'lerden birleşir.
    expect(getByText(/Okan TK’ye 250/)).toBeTruthy();
  });

  it('son kelimesi Latin dışı iki kelimeli ad: kart da önceki kelimenin ünlüsünü almaz ("Okan Иван’e")', () => {
    const { getByText } = kart('Okan Иван');
    expect(getByText(/Okan Иван’e 250/)).toBeTruthy();
  });

  it('iki kelimeli ünlülü ad: "Ali Demirci’ye 250 ₺"', () => {
    const { getByText } = kart('Ali Demirci');
    expect(getByText(/Ali Demirci’ye 250/)).toBeTruthy();
  });
});
