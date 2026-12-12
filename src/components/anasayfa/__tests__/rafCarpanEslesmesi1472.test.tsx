// #1472 (kanvas `RafV9_UzunKelime`, görünen değişiklik yok): raf kartı başlığını ölçen çarpan ile başlık `Text`'inin
// `maxFontSizeMultiplier`'ı aynı olmalı. Ayrışırsa başlık bir boyutta ölçülür, başka bir boyutta çizilir ve kelime ortadan
// bölünür (#1454'ün kapattığı hata). Bu test ölçüyü değil, kartta çizileni sınar: çizilen her kelime, çizildiği gerçek
// boyutta (fontSize × min(fontScale, maxFontSizeMultiplier)) satıra sığmalı.
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { StyleSheet } from 'react-native';

import { ekstraGenislik } from '@/components/anasayfa/figtreeEkstraGenislik';
import { RAF_BASLIK_ALANI, rafBasligiDuzeni, rafBasligiYaziCarpani } from '@/components/anasayfa/rafBasligi';
import { RafV9 } from '@/components/anasayfa/RafV9';
import type { AkisGezisi } from '@/features/icerik/kesfetAkisi';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));
const mockOlcek = { deger: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockOlcek.deger }) }));

const KAPADOKYA = "Kapadokya'da bir gün";
const ODUNPAZARI = "Odunpazarı'ndan Sazova'ya üç gün";

const geziBasliklari: string[] = readdirSync(join(__dirname, '../../../../icerik/geziler'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => (JSON.parse(readFileSync(join(__dirname, '../../../../icerik/geziler', f), 'utf8')) as { gezi: { baslik: string } }).gezi.baslik);

const gezi = (baslik: string): AkisGezisi =>
  ({ id: 'g', sehir_id: 's', baslik, slug: 'g', kapak_url: null, ozet: null, yazi_md: null, yazar_ad: null, gun_sayisi: 2, mekan_sayisi: 5, sira: null, created_at: '2026-12-01', gunDuraklari: [] }) as AkisGezisi;

/** Kartta çizilen başlık; `cizilen` = ekrandaki gerçek yazı boyutu (Text büyütmesi `maxFontSizeMultiplier`'da durur). */
function kart(baslik: string, fontScale: number) {
  mockOlcek.deger = fontScale;
  try {
    const e = render(<RafV9 raf={{ id: 'r', baslik: 'Hafta sonu', tur: 'gezi', geziler: [gezi(baslik)] } as never} onKart={() => undefined} />);
    const t = e.getByTestId('raf-kart-baslik');
    const boyut = StyleSheet.flatten(t.props.style).fontSize as number;
    const carpan = t.props.maxFontSizeMultiplier as number;
    return { metin: t.props.children as string, boyut, carpan, cizilen: boyut * Math.min(fontScale, carpan) };
  } finally {
    mockOlcek.deger = 1;
  }
}

const kelimeler = (b: string) => b.trim().split(/\s+/).filter(Boolean);

describe('#1472 ölçü ile Text aynı çarpanı kullanır', () => {
  it('KK1: 1,2\'de "Kapadokya\'da bir gün" 14 pt ölçülür; kartın çarpanı ölçünün çarpanına eşit, kelime çizildiği boyutta sığar', () => {
    expect(rafBasligiDuzeni(KAPADOKYA, 1.2).boyut).toBe(14);
    const k = kart(KAPADOKYA, 1.2);
    expect(k.carpan).toBe(rafBasligiYaziCarpani(KAPADOKYA));
    expect(k.boyut).toBe(rafBasligiDuzeni(KAPADOKYA, 1.2).boyut);
    // Ölçü, kartın gerçekten kullandığı çarpanla yapılmış olmalı.
    expect(rafBasligiDuzeni(KAPADOKYA, Math.min(1.2, k.carpan))).toEqual(rafBasligiDuzeni(KAPADOKYA, 1.2));
    expect(ekstraGenislik("Kapadokya'da", k.cizilen)).toBeLessThanOrEqual(RAF_BASLIK_ALANI);
  });

  it('KK1: sınırı 1,2\'nin altındaki başlıkta ("Odunpazarı…", ≈1,13) da kartın çarpanı ölçününkine eşit ve kelime sığar', () => {
    const o = kart(ODUNPAZARI, 1.2);
    expect(rafBasligiYaziCarpani(ODUNPAZARI)).toBeLessThan(1.2);
    expect(o.carpan).toBe(rafBasligiYaziCarpani(ODUNPAZARI));
    expect(o.metin).toBe(ODUNPAZARI);
    expect(ekstraGenislik("Odunpazarı'ndan", o.cizilen)).toBeLessThanOrEqual(RAF_BASLIK_ALANI);
  });

  it('KK1: bütün gezi başlıklarında 1,0 · 1,1 · 1,2 · 1,5\'te kartta çizilen her kelime çizildiği boyutta satıra sığar', () => {
    expect(geziBasliklari.length).toBeGreaterThan(0);
    const tasan: string[] = [];
    for (const b of [KAPADOKYA, ...geziBasliklari]) {
      for (const s of [1, 1.1, 1.2, 1.5]) {
        const k = kart(b, s);
        for (const w of kelimeler(k.metin)) {
          if (ekstraGenislik(w, k.cizilen) > RAF_BASLIK_ALANI) tasan.push(`${b} @${s}: "${w}" ${k.cizilen.toFixed(2)} pt`);
        }
      }
    }
    expect(tasan).toEqual([]);
  });
});
