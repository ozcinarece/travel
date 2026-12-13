// #1465 (kanvas `RafV9_UzunKelime`): raf kartı başlığında büyük yazı sınırı başlık başına; gerçek içerik koruması.
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { StyleSheet } from 'react-native';

import { ekstraGenislik } from '@/lib/figtreeEkstraGenislik';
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
/** #1487: "…"dan önce atılan noktalama; modülden bağımsız yazılır. */
const SON_NOKTALAMA = /[:,;—–]+$/u;
/** Kesik metin ("…" hariç) başlığın baş kelimeleri mi; son kelime yalnız sondaki noktalaması atılmış olabilir (#1487). */
function kelimeSinirinda(kesik: string, baslik: string): boolean {
  const kalan = kelimeler(kesik);
  const tam = kelimeler(baslik);
  return kalan.length > 0 && kalan.every((k, i) => k === tam[i] || (i === kalan.length - 1 && k === tam[i]?.replace(SON_NOKTALAMA, '')));
}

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
    expect(rafBasligiDuzeni(ODUNPAZARI, 1.2)).toMatchObject({ metin: ODUNPAZARI, boyut: 14, satirYuksekligi: 17 });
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
      const kesik = metin.slice(0, -1);
      return !kelimeSinirinda(kesik, b) || kelimeler(kesik).length < 2;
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

// #1473: başlık en çok 3 satır; sığmazsa önce 14 pt, yine sığmazsa 3. satır kelime sınırında "…" ile biter.
// Satırlar burada modülden bağımsız dizilir (kelime sığmazsa yeni satır), böylece modüldeki satır sınırı kalkarsa test düşer.
function satirlar(metin: string, pt: number): string[] {
  const s: string[] = [];
  for (const k of kelimeler(metin)) {
    if (s.length > 0 && ekstraGenislik(`${s[s.length - 1]} ${k}`, pt) <= RAF_BASLIK_ALANI) s[s.length - 1] += ` ${k}`;
    else s.push(k);
  }
  return s;
}
const EDIRNE = "Edirne'de ikinci gün: Kaleiçi'nden Karaağaç'a";
const KONYA = "Konya'da iki gün: Çatalhöyük'ten Sille'ye";

describe('#1473 satır sınırı', () => {
  it('KK1: Edirne ve Konya 1,0\'da 16 pt\'de 4 satıra çıkıyor; 14 pt\'ye inip tam başlıkla 3 satıra sığar', () => {
    for (const b of [EDIRNE, KONYA]) {
      expect(satirlar(b, 16).length).toBeGreaterThan(3);
      expect(rafBasligiDuzeni(b, 1)).toMatchObject({ metin: b, boyut: 14, satirYuksekligi: 17 });
      expect(satirlar(b, 14).length).toBeLessThanOrEqual(3);
    }
  });

  it('KK1: 1,2\'de 14 pt\'de de 3 satıra sığmayan Edirne başlığı 3. satırda kelime sınırında "…" ile biter', () => {
    const d = rafBasligiDuzeni(EDIRNE, 1.2);
    expect(d.boyut).toBe(14);
    expect(d.metin).toBe("Edirne'de ikinci gün: Kaleiçi'nden…");
    expect(satirlar(d.metin, 14 * Math.min(1.2, rafBasligiYaziCarpani(EDIRNE)))).toHaveLength(3);
    expect(d.satirSayisi).toBe(3);
  });

  it('KK1: kart en çok 3 satır çizer, çizdiği metin ölçününkiyle aynı', () => {
    mockOlcek.deger = 1.2;
    try {
      const e = render(<RafV9 raf={{ id: 'r', baslik: 'Hafta sonu', tur: 'gezi', geziler: [gezi('g', EDIRNE)] } as never} onKart={() => undefined} />);
      const t = e.getByTestId('raf-kart-baslik');
      expect(t.props.numberOfLines).toBe(3);
      expect(t.props.children).toBe(rafBasligiDuzeni(EDIRNE, 1.2).metin);
    } finally {
      mockOlcek.deger = 1;
    }
  });

  it.each([1, 1.2])('KK2: %s çarpanda bütün gezi başlıkları ≤ 3 satır; "…" varsa kelime sınırında', (olcek) => {
    const bozuk = geziBasliklari.flatMap((b) => {
      const d = rafBasligiDuzeni(b, olcek);
      const pt = d.boyut * Math.min(olcek, rafBasligiYaziCarpani(b));
      const dizi = satirlar(d.metin, pt);
      const n = dizi.length;
      const hatalar: string[] = [];
      if (n > 3) hatalar.push(`${b} @${olcek}: ${n} satır`);
      for (const satir of dizi) if (ekstraGenislik(satir, pt) > RAF_BASLIK_ALANI) hatalar.push(`${b} @${olcek}: "${satir}" satırdan geniş`);
      if (d.satirSayisi !== n) hatalar.push(`${b} @${olcek}: satirSayisi ${d.satirSayisi} ≠ ${n}`);
      if (d.metin.endsWith('…')) {
        if (!kelimeSinirinda(d.metin.slice(0, -1), b)) hatalar.push(`${b} @${olcek}: kelime ortasında "…"`);
        // #1487 KK2: "…"dan hemen önce noktalama (ya da boşluk) kalmaz.
        if (/[\s:,;—–]…$/u.test(d.metin)) hatalar.push(`${b} @${olcek}: "…"dan önce noktalama: ${d.metin}`);
      } else if (d.metin !== b) hatalar.push(`${b} @${olcek}: metin değişti`);
      return hatalar;
    });
    expect(bozuk).toEqual([]);
  });
});

// #1487: "…"dan önce kesilen son kelimenin sonundaki `: , ; — –` atılır; ölçü atılmış hâliyle yapılır.
describe('#1487 "…"dan önce noktalama', () => {
  it('KK1 · KK2: 1,2\'de Konya "gün:…" değil "gün…" ile biter; Edirne değişmez', () => {
    expect(rafBasligiDuzeni(KONYA, 1.2)).toMatchObject({ metin: "Konya'da iki gün…", boyut: 14 });
    expect(rafBasligiDuzeni(EDIRNE, 1.2).metin).toBe("Edirne'de ikinci gün: Kaleiçi'nden…");
  });

  it('KK1: kart da atılmış metni çizer', () => {
    mockOlcek.deger = 1.2;
    try {
      expect(kart(KONYA).metin).toBe("Konya'da iki gün…");
    } finally {
      mockOlcek.deger = 1;
    }
  });

  it.each([':', ',', ';', ' —', ' –'])('KK1: kesilen son kelimeden sonra "%s" "…"dan önce atılır', (isaret) => {
    // Son kelime 14 pt'de tek başına satırdan geniş (sınır 1), başlık ondan önce kesilir.
    const b = `Bir iki üç dört beş altı yedi sekiz${isaret} Afyonkarahisar'ındakiler`;
    const d = rafBasligiDuzeni(b, 1);
    expect(d.metin).toBe('Bir iki üç dört beş altı yedi sekiz…');
    expect(d.metin).not.toMatch(/[\s:,;—–]…$/u);
    expect(kelimeSinirinda(d.metin.slice(0, -1), b)).toBe(true);
  });

  it('KK3: ilk kelime tek başına sığıp "…" ile sığmıyorsa harf yedeğine düşülür (gerçek veride yok)', () => {
    const ilk = "Kapadokya'dakiler";
    const b = `${ilk} Afyonkarahisar'ındakiler`;
    expect(rafBasligiYaziCarpani(b)).toBe(1);
    expect(ekstraGenislik(ilk, RAF_BASLIK_KUCUK)).toBeLessThanOrEqual(RAF_BASLIK_ALANI);
    expect(ekstraGenislik(`${ilk}…`, RAF_BASLIK_KUCUK)).toBeGreaterThan(RAF_BASLIK_ALANI);
    const d = rafBasligiDuzeni(b, 1);
    expect(d.metin).toBe("Kapadokya'dakil…");
    expect(ekstraGenislik(d.metin, RAF_BASLIK_KUCUK)).toBeLessThanOrEqual(RAF_BASLIK_ALANI);
  });
});
