// #1454 (kanvas `RafV9_UzunKelime`): dar raf kartında kelime ortadan bölünmez; bir kez 14 pt, sonra "…".
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { ekstraGenislik } from '@/components/anasayfa/figtreeEkstraGenislik';
import { RAF_BASLIK_ALANI, rafBasligiDuzeni, rafBasligiYaziCarpani } from '@/components/anasayfa/rafBasligi';
import { RafV9 } from '@/components/anasayfa/RafV9';
import type { AkisGezisi } from '@/features/icerik/kesfetAkisi';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));
const mockOlcek = { deger: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockOlcek.deger }) }));

const gezi = (id: string, baslik: string): AkisGezisi =>
  ({ id, sehir_id: 's', baslik, slug: id, kapak_url: null, ozet: null, yazi_md: null, yazar_ad: null, gun_sayisi: 2, mekan_sayisi: 5, sira: null, created_at: '2026-12-01', gunDuraklari: [] }) as AkisGezisi;

function kartBasligi(baslik: string) {
  const e = render(<RafV9 raf={{ id: 'r', baslik: 'Hafta sonu', tur: 'gezi', geziler: [gezi('g', baslik)] } as never} onKart={() => undefined} />);
  const t = e.getByTestId('raf-kart-baslik');
  return { metin: t.props.children as string, stil: StyleSheet.flatten(t.props.style), satir: t.props.numberOfLines, etiket: e.getByTestId('raf-kart-g').props.accessibilityLabel };
}

// Gerçek içerikte (icerik/geziler/odunpazarindan-sazovaya-uc-gun.json) 16 pt'de 126 pt'yi aşan (≈126,7), 14 pt'de sığan
// (≈110,9) tek başlık.
const UZUN = "Odunpazarı'ndan";
const GERCEK = "Odunpazarı'ndan Sazova'ya üç gün";
// 14 pt'de de sığmayan kelime (≈160 pt).
const COK_UZUN = "Afyonkarahisar'ındakiler";

describe('#1454 ölçü (font tablosu)', () => {
  it('Figtree 800 genişlikleri tarayıcıda ölçülenden az değil, en çok 1 pt fazla (kerning yok)', () => {
    // Chromium'da Figtree 800 ile ölçüldü (pt): Safranbolu'nun 16 → 112,9; Konakları 16 → 70,1; Odunpazarı'ndan 16 → 126,7, 14 → 110,9.
    for (const [kelime, boyut, olculen] of [["Safranbolu'nun", 16, 112.9], ['Konakları', 16, 70.1], [UZUN, 16, 126.7], [UZUN, 14, 110.9]] as const) {
      const g = ekstraGenislik(kelime, boyut);
      expect(g).toBeGreaterThanOrEqual(olculen - 0.1);
      expect(g - olculen).toBeLessThan(1);
    }
    expect(ekstraGenislik(UZUN, 16)).toBeGreaterThan(RAF_BASLIK_ALANI);
    expect(ekstraGenislik(UZUN, 14)).toBeLessThanOrEqual(RAF_BASLIK_ALANI);
    expect(ekstraGenislik(COK_UZUN, 14)).toBeGreaterThan(RAF_BASLIK_ALANI);
  });
});

describe('#1454 KK2 · KK3 · KK4 kart başlığı', () => {
  it('KK3: sığan başlık bugünkü gibi 16 pt, satır 19, metin aynen, en çok 3 satır', () => {
    const b = kartBasligi("Safranbolu'nun Konakları");
    expect(b.metin).toBe("Safranbolu'nun Konakları");
    expect(b.stil).toMatchObject({ fontSize: 16, lineHeight: 19 });
    expect(b.satir).toBe(3);
  });

  it('KK2 · KK4: sığmayan kelimede yazı bir kez 14 pt\'ye iner, satır 17, metin kesilmez', () => {
    const b = kartBasligi(GERCEK);
    expect(b.stil.fontSize).toBe(14);
    expect(b.stil.lineHeight).toBe(17); // kanvas YAP kartı: 14/17
    expect(b.metin).toBe(GERCEK);
    expect(b.satir).toBe(3);
  });

  it('KK2: 14 pt\'de de sığmayan kelimeden önce kelime sınırında "…"; erişilebilirlik etiketi tam başlık', () => {
    const b = kartBasligi(`Ege ${COK_UZUN} Sofrası`);
    expect(b.stil.fontSize).toBe(14);
    expect(b.metin).toBe('Ege…');
    expect(b.etiket).toBe(`Ege ${COK_UZUN} Sofrası`);
  });

  it('ilk kelime hiç sığmıyorsa sığan harflerde "…", sonuç satıra sığar', () => {
    const d = rafBasligiDuzeni(COK_UZUN);
    expect(d.boyut).toBe(14);
    expect(d.metin.endsWith('…')).toBe(true);
    expect(ekstraGenislik(d.metin, 14)).toBeLessThanOrEqual(RAF_BASLIK_ALANI);
  });

  it('"…" de satıra sığmalı: son kelime "…" ile taşıyorsa bir kelime daha geri gidilir', () => {
    // Kahramanmaraş'ta 14 pt'de sığar (≈123,3) ama "Kahramanmaraş'ta…" sığmaz (≈133,9).
    const SINIRDA = "Kahramanmaraş'ta";
    expect(ekstraGenislik(SINIRDA, 14)).toBeLessThanOrEqual(RAF_BASLIK_ALANI);
    expect(ekstraGenislik(`${SINIRDA}…`, 14)).toBeGreaterThan(RAF_BASLIK_ALANI);
    expect(rafBasligiDuzeni(`Ege ${SINIRDA} ${COK_UZUN}`).metin).toBe('Ege…');
  });

  it('KK1: sistem yazı büyütmesi ölçüye girer, sınırda (≈1,13×) gerçek başlık kesilmez', () => {
    expect(rafBasligiDuzeni("Safranbolu'nun Konakları", 1).boyut).toBe(16);
    expect(rafBasligiDuzeni("Safranbolu'nun Konakları", 1.13).boyut).toBe(14);
    expect(rafBasligiDuzeni(GERCEK, rafBasligiYaziCarpani(GERCEK))).toEqual({ metin: GERCEK, boyut: 14, satirYuksekligi: 17 });
  });

  it('#1462: sınırın üstündeki büyütmede ölçü sınırda kalır; başlık Text\'i de sınırla büyür', () => {
    for (const baslik of [GERCEK, "Safranbolu'nun Konakları", `Ege ${COK_UZUN} Sofrası`]) {
      expect(rafBasligiDuzeni(baslik, 1.3)).toEqual(rafBasligiDuzeni(baslik, rafBasligiYaziCarpani(baslik)));
      expect(rafBasligiDuzeni(baslik, 2)).toEqual(rafBasligiDuzeni(baslik, rafBasligiYaziCarpani(baslik)));
    }
    mockOlcek.deger = 1.3;
    try {
      const b = kartBasligi(GERCEK);
      expect(b.metin).toBe(GERCEK);
      expect(b.stil.fontSize).toBe(14);
    } finally {
      mockOlcek.deger = 1;
    }
    const e = render(<RafV9 raf={{ id: 'r', baslik: 'Hafta sonu', tur: 'gezi', geziler: [gezi('g', GERCEK)] } as never} onKart={() => undefined} />);
    expect(e.getByTestId('raf-kart-baslik').props.maxFontSizeMultiplier).toBe(rafBasligiYaziCarpani(GERCEK));
  });
});
