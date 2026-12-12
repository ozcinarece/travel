// #1465 (kanvas `RafV9_UzunKelime`): raf kartı başlığında büyük yazı sınırı başlık başına; gerçek içerik koruması.
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { StyleSheet } from 'react-native';

import { ekstraGenislik } from '@/components/anasayfa/figtreeEkstraGenislik';
import {
  RAF_BASLIK_ALANI,
  RAF_BASLIK_EN_BUYUK_CARPAN,
  RAF_BASLIK_KUCUK,
  rafBasligiDuzeni,
  rafBasligiYaziCarpani,
} from '@/components/anasayfa/rafBasligi';
import { RafV9 } from '@/components/anasayfa/RafV9';
import type { AkisGezisi } from '@/features/icerik/kesfetAkisi';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));
const mockOlcek = { deger: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockOlcek.deger }) }));

const ODUNPAZARI = "Odunpazarı'ndan Sazova'ya üç gün";
const KISA = "Safranbolu'da bir gün";
const kelimeler = (b: string) => b.trim().split(/\s+/).filter(Boolean);

/** `icerik/geziler`deki bütün gezi başlıkları (`gezi.baslik`); gün başlıkları raf kartında görünmez. */
const geziBasliklari: string[] = readdirSync(join(__dirname, '../../../../icerik/geziler'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => (JSON.parse(readFileSync(join(__dirname, '../../../../icerik/geziler', f), 'utf8')) as { gezi: { baslik: string } }).gezi.baslik);

const gezi = (id: string, baslik: string): AkisGezisi =>
  ({ id, sehir_id: 's', baslik, slug: id, kapak_url: null, ozet: null, yazi_md: null, yazar_ad: null, gun_sayisi: 2, mekan_sayisi: 5, sira: null, created_at: '2026-12-01', gunDuraklari: [] }) as AkisGezisi;

function kart(baslik: string) {
  const e = render(<RafV9 raf={{ id: 'r', baslik: 'Hafta sonu', tur: 'gezi', geziler: [gezi('g', baslik)] } as never} onKart={() => undefined} />);
  const t = e.getByTestId('raf-kart-baslik');
  return { metin: t.props.children as string, boyut: StyleSheet.flatten(t.props.style).fontSize, carpan: t.props.maxFontSizeMultiplier as number };
}

describe('#1465 KK1 · KK4 başlık başına sınır', () => {
  it('KK1: Odunpazarı başlığı ≈1,13\'te büyümeyi durdurur; kısa başlık 1,2\'ye kadar büyür', () => {
    const o = rafBasligiYaziCarpani(ODUNPAZARI);
    expect(o).toBeGreaterThanOrEqual(1.12);
    expect(o).toBeLessThan(1.14);
    expect(rafBasligiYaziCarpani(KISA)).toBe(RAF_BASLIK_EN_BUYUK_CARPAN);
  });

  it('KK1 · KK4: sınır, en uzun kelimenin 14 pt\'de sığdığı en büyük çarpandır (0,01 üstü sığmaz); sabit 1,2 bu testi düşürür', () => {
    const o = rafBasligiYaziCarpani(ODUNPAZARI);
    expect(ekstraGenislik("Odunpazarı'ndan", RAF_BASLIK_KUCUK * o)).toBeLessThanOrEqual(RAF_BASLIK_ALANI);
    expect(ekstraGenislik("Odunpazarı'ndan", RAF_BASLIK_KUCUK * (o + 0.01))).toBeGreaterThan(RAF_BASLIK_ALANI);
    // 1,2 büyütmede ölçü başlığın sınırında kalır, başlık kesilmez.
    expect(rafBasligiDuzeni(ODUNPAZARI, 1.2)).toEqual({ metin: ODUNPAZARI, boyut: 14, satirYuksekligi: 17 });
    expect(rafBasligiDuzeni(ODUNPAZARI, 1.2)).toEqual(rafBasligiDuzeni(ODUNPAZARI, o));
    // Kısa başlık 1,2'de ölçülür (sınır başlık başına, tek sabit değil).
    expect(rafBasligiDuzeni(KISA, 1.2)).toEqual(rafBasligiDuzeni(KISA, 1.2 + 0.5));
  });

  it('KK1: kartta Text\'in büyüme sınırı da başlığa göre', () => {
    mockOlcek.deger = 1.2;
    try {
      const o = kart(ODUNPAZARI);
      expect(o.carpan).toBe(rafBasligiYaziCarpani(ODUNPAZARI));
      expect(o.metin).toBe(ODUNPAZARI);
      expect(o.boyut).toBe(14);
      expect(kart(KISA).carpan).toBe(RAF_BASLIK_EN_BUYUK_CARPAN);
    } finally {
      mockOlcek.deger = 1;
    }
  });

  it('kelime 1,0\'da bile sığmıyorsa sınır 1 (büyümez), başlık kelime sınırında "…" ile biter', () => {
    const b = "Ege Afyonkarahisar'ındakiler Sofrası";
    expect(rafBasligiYaziCarpani(b)).toBe(1);
    expect(rafBasligiDuzeni(b, 1.2).metin).toBe('Ege…');
  });
});

describe('#1465 KK2 içerik koruması (icerik/geziler)', () => {
  it('bütün gezi başlıkları okunuyor', () => {
    expect(geziBasliklari.length).toBeGreaterThanOrEqual(40);
    expect(geziBasliklari).toContain(ODUNPAZARI);
  });

  it.each([1, 1.2])('%s çarpanda hiçbir gezi başlığı kelime ortasında "…" almaz, tek kelimeye inmez', (olcek) => {
    const bozuk = geziBasliklari.filter((b) => {
      const { metin } = rafBasligiDuzeni(b, olcek);
      if (!metin.endsWith('…')) return metin !== b;
      const kalan = kelimeler(metin.slice(0, -1));
      const tam = kelimeler(b);
      const kelimeSinirinda = kalan.every((k, i) => k === tam[i]);
      return !kelimeSinirinda || kalan.length < 2;
    });
    expect(bozuk).toEqual([]);
  });

  it('her gezi başlığının en uzun kelimesi kendi sınırında 14 pt\'de satıra sığar', () => {
    const tasan = geziBasliklari.filter((b) => {
      const c = rafBasligiYaziCarpani(b);
      return kelimeler(b).some((k) => ekstraGenislik(k, RAF_BASLIK_KUCUK * c) > RAF_BASLIK_ALANI);
    });
    expect(tasan).toEqual([]);
  });
});
