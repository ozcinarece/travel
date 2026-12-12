// #1421 (#1419 küçükleri): bölge seçici satırının ekran okuyucu etiketi görünen alt satırdan bölünerek değil, kendi `tr.json`
// anahtarından ve sayılardan kurulur. Görünen metin aynı kalır (kanvas `Harita_v40_BolgeSecici`). Google'a istek yok.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';

import { BolgeSeciciSayfa } from '@/components/haritaListe/BolgeSecici';
import { bolgeSeciciSatirlari } from '@/features/yerler/haritaV40';
import tr from '@/i18n/tr.json';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const HAPLAR = [
  { id: 'tum', sayi: 11, noktalar: [] },
  { id: 'm', sayi: 5, noktalar: [] },
  { id: 'u', sayi: 6, noktalar: [] },
];
const BOLGELER = [
  { id: 'm', ad: 'Merkez', yerler: ['p1', 'p2'] },
  { id: 'u', ad: 'Mudurnu', yerler: ['p7'] },
];
const satirlar = () => bolgeSeciciSatirlari({ haplar: HAPLAR, bolgeler: BOLGELER, ilAdi: 'Bolu', listede: (id) => id === 'p1' });

const secici = tr.kesfet.v40.secici as Record<string, string>;
const ilk = { ...secici };
afterEach(() => {
  Object.assign(secici, ilk);
});

describe('#1421 bölge seçici etiketi', () => {
  it('KK1: etiket kendi anahtarından, bugünkü gibi virgüllü okunur; KK2: görünen metin aynı', () => {
    const r = satirlar();
    expect(r.tum).toMatchObject({ ad: 'Tüm Bolu', alt: '11 öneri · 2 bölge', etiket: 'Tüm Bolu, 11 öneri, 2 bölge' });
    expect(r.bolgeler.map((b) => [b.alt, b.etiket])).toEqual([
      ['6 öneri', 'Mudurnu, 6 öneri'],
      ['5 öneri · 1 yer listende', 'Bolu Merkez, 5 öneri, 1 yer listende'],
    ]);
  });

  it('KK3: görünen ayırıcı değişince (mutasyon) etiket yine virgüllü; satır etiketi `etiket`ten', () => {
    secici.tumAlt = '{n} öneri  •  {b} bölge';
    secici.bolgeAltListede = '{oneri}—{n} yer listende';
    const r = satirlar();
    expect(r.tum?.alt).toBe('11 öneri  •  2 bölge');
    render(<BolgeSeciciSayfa acik tum={r.tum} bolgeler={r.bolgeler} secili="tum" onSec={() => undefined} onKapat={() => undefined} />);
    const etiketler = screen
      .getAllByTestId(/^v40-secici-(?!kapat|perde|tik)/)
      .filter((n) => n.props.accessibilityRole === 'button')
      .map((n) => n.props.accessibilityLabel);
    expect(etiketler).toEqual(['Tüm Bolu, 11 öneri, 2 bölge', 'Mudurnu, 6 öneri', 'Bolu Merkez, 5 öneri, 1 yer listende']);
    // Görünen metin yeni ayırıcıyla; etiket ondan türemiyor.
    expect(screen.getByText('5 öneri—1 yer listende')).toBeTruthy();
  });
});
