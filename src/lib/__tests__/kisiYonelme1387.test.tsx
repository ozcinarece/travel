// #1387 (#1386 takibi; görsel değişiklik yok, yalnız metin ekleri):
// KK1: çanta "verildi" bandı kişi kuralıyla (cantaAkisi.test.tsx). KK2: kişi adına yönelme eki tek işlevden (`kisiYonelmeEkli`);
// yer ve gezi adlarının kuralı değişmez. KK3: ince "l"li kişi adları ("Kemal'e"). KK4: harfle bitmeyen adda ek kurulmaz.
// KK5: Harcama sekmesi durum satırı (harcamaEkranlari.test.tsx) ve HatirlatmaSatiri kişi kuralıyla sınanır.
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';

import { kisiKuyrugu } from '@/components/anasayfa/HarcamaKapatKarti';
import { HatirlatmaSatiri } from '@/components/harcama/HatirlatmaSatiri';
import { kisiYonelmeEki, yonelmeEki } from '@/features/davet/katilim';
import { gittiMetni } from '@/features/davet/uygulamaIci';
import type { HarcamaOzeti } from '@/features/harcama/hesap';
import type { Kisiler } from '@/features/harcama/metin';
import { kisiYonelmeEkli, yonelmeEkli } from '@/lib/ek';

jest.mock('expo-router', () => ({ router: { navigate: jest.fn(), push: jest.fn() } }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

describe('#1387 KK2 · kişi adına tek işlev', () => {
  it('kişi adı iyelik ve tamlama kuralına girmez', () => {
    expect(kisiYonelmeEkli('Ali Demirci')).toBe("Ali Demirci'ye");
    expect(kisiYonelmeEkli('Ömür Gülü')).toBe("Ömür Gülü'ye");
    expect(kisiYonelmeEkli('Elif Su')).toBe("Elif Su'ya");
    expect(kisiYonelmeEkli('Ayşe')).toBe("Ayşe'ye");
    expect(kisiYonelmeEkli('Mert')).toBe("Mert'e");
  });

  it('davet, harcama ve ana sayfa kartı aynı işlevden okur', () => {
    for (const ad of ['Ali Demirci', 'Ömür Gülü', 'Kemal', 'Kaan', 'Deniz']) {
      const ekli = kisiYonelmeEkli(ad)!;
      expect(kisiYonelmeEki(ad)).toBe(ekli);
      // #1438 KK1: kart, borçlu satırında kuyruğu `kisiKuyrugu`'ndan alır; ek aynı işlevden gelir.
      expect(`${ad}${kisiKuyrugu(ad, '50 ₺', true)}`).toBe(`${ekli.replace("'", '’')} 50 ₺`);
    }
    expect(`Kemal${kisiKuyrugu('Kemal', '50 ₺', true)}`).toBe('Kemal’e 50 ₺');
    expect(`Ali Demirci${kisiKuyrugu('Ali Demirci', '50 ₺', true)}`).toBe('Ali Demirci’ye 50 ₺');
    expect(gittiMetni(['Mert', 'Kemal'])).toBe("Mert ve Kemal'e davet gitti.");
  });

  it('yer ve gezi adlarının kuralı değişmez', () => {
    expect(yonelmeEki('Roma Turu')).toBe("Roma Turu'na");
    expect(yonelmeEki('Salda Gölü')).toBe("Salda Gölü'ne");
    expect(yonelmeEki('Kapadokya Gezisi')).toBe("Kapadokya Gezisi'ne");
    expect(yonelmeEki('Denizli')).toBe("Denizli'ye");
    expect(yonelmeEkli('Salda Gölü')).toBe("Salda Gölü'ne");
    expect(yonelmeEkli('Nepal')).toBe("Nepal'e");
  });
});

describe('#1387 KK3 · ince "l"li kişi adları', () => {
  it.each(['Kemal', 'Cemal', 'Celal', 'Bilal', 'Hilal', 'Nihal', 'Meral', 'Ali Kemal'])('%s → -e', (ad) => {
    expect(kisiYonelmeEkli(ad)).toBe(`${ad}'e`);
  });
  it('istisna listesi dışındakiler değişmez', () => {
    expect(kisiYonelmeEkli('Kaan')).toBe("Kaan'a");
    expect(kisiYonelmeEkli('Işık')).toBe("Işık'a");
    expect(kisiYonelmeEkli('Deniz')).toBe("Deniz'e");
    expect(kisiYonelmeEkli('Kemal Kaan')).toBe("Kemal Kaan'a");
  });
});

describe('#1387 KK4 · harfle bitmeyen ad', () => {
  it('ek kurulmaz: işlev null, cümleler eksiz yedeğe düşer', () => {
    expect(kisiYonelmeEkli('Ayşe 2')).toBeNull();
    expect(kisiYonelmeEkli('Mert.')).toBeNull();
    expect(kisiYonelmeEki('Ayşe 2')).toBe('Ayşe 2');
    expect(kisiKuyrugu('Mert.', '50 ₺', true)).toBe(' · 50 ₺');
    expect(gittiMetni(['Ayşe 2'])).toBe('Ayşe 2 davet gitti.');
  });
});

describe('#1387 KK5 · HatirlatmaSatiri kişi kuralıyla', () => {
  const AD: Record<string, string> = { ali: 'Ali Demirci', kemal: 'Kemal' };
  const k = { ad: (id: string) => AD[id] ?? 'Ayrılan üye', foto: () => null, renk: () => '#152a6b', uyeIdleri: Object.keys(AD) } as unknown as Kisiler;
  const ozet = (karsilar: { id: string; tutar: number }[]) => ({ benimNet: -karsilar.reduce((a, x) => a + x.tutar, 0), karsilar }) as unknown as HarcamaOzeti;

  it('borçluyken "Ali Demirci\'ye", "Kemal\'e"', () => {
    const { getByText } = render(
      <HatirlatmaSatiri ozet={ozet([{ id: 'ali', tutar: 16000 }, { id: 'kemal', tutar: 5000 }])} k={k} ibanlar={undefined} onBakiyeler={() => {}} seyahatId="t1" />,
    );
    expect(getByText("Borcun: Ali Demirci'ye 160 ₺ · Kemal'e 50 ₺")).toBeTruthy();
  });

  it('#1409 KK1: ek kurulamayan ad tutara yapışmaz: "Borcun: Ayşe 2 · 160 ₺"', () => {
    const k2 = { ...k, ad: (id: string) => (id === 'ayse' ? 'Ayşe 2' : k.ad(id)) } as Kisiler;
    const { getByText } = render(<HatirlatmaSatiri ozet={ozet([{ id: 'ayse', tutar: 16000 }])} k={k2} ibanlar={undefined} onBakiyeler={() => {}} seyahatId="t1" />);
    expect(getByText('Borcun: Ayşe 2 · 160 ₺')).toBeTruthy();
  });
});
