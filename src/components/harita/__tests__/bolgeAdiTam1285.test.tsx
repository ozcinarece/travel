// #1285 KK5a–c (Ürün, 12 Aralık; kanvas `Harita_v40_Uzak`): uzak zoomda bölge adı (BÜYÜK gri harf 13/800, harf aralığı 0,06 em)
// 360 ve 390 dp'de kesilmez, "…" çıkmaz. Çakışma kutusu ölçülen metin genişliğiyle (Figtree 800 genişlik tablosu + harf aralığı)
// hesaplanır; yazı `numberOfLines` ve sabit `width` ile kesilmez. Native (iOS ön ayarı) çizimi; web karşılığı
// `bolgeAdiTam1285.web.test.tsx`. Konumlar uydurmadır.
import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { V40, v40BolgeAdGenisligi, v40GovdeKutusu } from '@/components/harita/geo';
import { PinIcerigi } from '@/components/harita/PinIcerigi';
import type { HaritaPini, Konum } from '@/components/harita/tipler';
import { bolgeAdiPinleri, v40Yerlesim } from '@/features/yerler/haritaV40';

/**
 * Kanvastaki altı bölge adının Figtree ExtraBold (800) ilerleme genişliği toplamı, 1000 birimlik em'de. Testin bağımsız kaynağı:
 * `node_modules/@expo-google-fonts/figtree/800ExtraBold/Figtree_800ExtraBold.ttf` `hmtx` tablosundan (fontTools) okundu; kerning
 * bu adları yalnız daraltır (GÖYNÜK 4335 < 4360), toplam üst sınırdır.
 */
const FONT_BIRIMI: Record<string, number> = { MERKEZ: 4011, ABANT: 3449, 'GÖLCÜK': 4193, 'YEDİGÖLLER': 6113, MUDURNU: 5101, 'GÖYNÜK': 4360 };
/** Ekranda çizilen genişlik (pt): 13 pt'de harfler + her harfin ardından 0,78 pt aralık. */
const cizilen = (ad: string) => (FONT_BIRIMI[ad] * 13) / 1000 + Array.from(ad).length * 0.78;

const OLCEK = 10_000;
const pt = (dx: number, dy = 0): Konum => ({ lat: -dy / OLCEK, lng: dx / OLCEK });
const bolgeAdi = (ad: string, k: Konum): HaritaPini => ({ id: `ba:${ad}`, tur: 'v40', v40Bicim: 'bolgeAdi', konum: k, renk: '#5F6368', hapMetin: ad });
type Kutu = { x1: number; y1: number; x2: number; y2: number };
const cakisir = (a: Kutu, b: Kutu) => a.x1 < b.x2 - 0.01 && a.x2 > b.x1 + 0.01 && a.y1 < b.y2 - 0.01 && a.y2 > b.y1 + 0.01;
/** Adın ekranda gerçekten kapladığı kutu (ortalı, satır yüksekliği 16). */
const cizimKutusu = (ad: string, x: number, y: number): Kutu => ({ x1: x - cizilen(ad) / 2, y1: y - V40.bolgeAdiSatir / 2, x2: x + cizilen(ad) / 2, y2: y + V40.bolgeAdiSatir / 2 });

describe('#1285 KK5b: bölge adının çakışma kutusu ölçülen genişlikle', () => {
  it('kanvastaki altı adın kutusu çizilen genişliği kapsar, en çok 1 pt fazlası (harf × 8,6 tahmini yok)', () => {
    for (const ad of Object.keys(FONT_BIRIMI)) {
      const en = v40BolgeAdGenisligi(ad);
      expect(en).toBeGreaterThanOrEqual(cizilen(ad));
      expect(en - cizilen(ad)).toBeLessThan(1);
    }
    // Uzun ve kısa ad: YEDİGÖLLER 79,5 + 7,8 = 87,3 → 88; MUDURNU 66,3 + 5,5 = 71,8 → 72 (tahmin 64'tü, "MUDUR…").
    expect(v40BolgeAdGenisligi('YEDİGÖLLER')).toBe(88);
    expect(v40BolgeAdGenisligi('MUDURNU')).toBe(72);
    expect(v40BolgeAdGenisligi('')).toBe(0);
  });

  it('gövde kutusu ölçülen genişlikte, bölgenin ortasında', () => {
    const k = v40GovdeKutusu(bolgeAdi('YEDİGÖLLER', pt(0)), 100, 50);
    expect(k.x2 - k.x1).toBe(v40BolgeAdGenisligi('YEDİGÖLLER'));
    expect((k.x1 + k.x2) / 2).toBe(100);
  });

  it('gerçekte üst üste binecek iki ad aynı satırda kalmaz (tahmin bunları ayrı sanıyordu)', () => {
    // MUDURNU (71,8) ile GÖYNÜK (61,4) merkezleri 64 pt arada: yazılar 2,6 pt üst üste. Eski tahmin (64 + 56) / 2 = 60 < 64.
    const sonuc = v40Yerlesim({ pinler: [bolgeAdi('MUDURNU', pt(0)), bolgeAdi('GÖYNÜK', pt(64))], olcek: OLCEK, uzak: true });
    const [m, g] = ['ba:MUDURNU', 'ba:GÖYNÜK'].map((id) => sonuc.find((p) => p.id === id)!);
    const yer = (p: HaritaPini) => ({ x: p.konum.lng * OLCEK, y: -p.konum.lat * OLCEK });
    expect(cakisir(cizimKutusu('MUDURNU', yer(m).x, yer(m).y), cizimKutusu('GÖYNÜK', yer(g).x, yer(g).y))).toBe(false);
  });
});

// #1469 KK2: bölge adının `Text`'i sistem yazı büyütmesiyle (`fontScale`) büyür; kutu da büyür. #1479 KK4: 1,3'te durur
// (`bolgeAdiFontScale1479.test.tsx`); buradaki ölçüler 1,3'te.
describe('#1469 KK2: büyük yazıda bölge adının çakışma kutusu çizimle aynı', () => {
  /** `fontScale`'de çizilen kutu: punto, harf aralığı ve satır yüksekliği aynı çarpanla büyür. */
  const buyukCizim = (ad: string, x: number, y: number, f: number): Kutu => ({ x1: x - (cizilen(ad) * f) / 2, y1: y - (V40.bolgeAdiSatir * f) / 2, x2: x + (cizilen(ad) * f) / 2, y2: y + (V40.bolgeAdiSatir * f) / 2 });

  it('fontScale 1,3\'te genişlik 1,0\'dakinin 1,3 katı (±1 pt) ve çizilen genişliği kapsar; varsayılan 1', () => {
    for (const ad of Object.keys(FONT_BIRIMI)) {
      const bir = v40BolgeAdGenisligi(ad, 1);
      const buyuk = v40BolgeAdGenisligi(ad, 1.3);
      expect(Math.abs(buyuk - bir * 1.3)).toBeLessThanOrEqual(1);
      expect(buyuk).toBeGreaterThanOrEqual(cizilen(ad) * 1.3);
      expect(buyuk - cizilen(ad) * 1.3).toBeLessThan(1);
      expect(v40BolgeAdGenisligi(ad)).toBe(bir);
    }
    expect(v40BolgeAdGenisligi('', 1.3)).toBe(0);
  });

  it('gövde kutusu fontScale ile büyür, ortası aynı; bölge adı olmayan gövde büyümez', () => {
    const k = v40GovdeKutusu(bolgeAdi('YEDİGÖLLER', pt(0)), 100, 50, 1.3);
    expect(k.x2 - k.x1).toBe(v40BolgeAdGenisligi('YEDİGÖLLER', 1.3));
    expect(k.y2 - k.y1).toBeCloseTo(V40.bolgeAdiSatir * 1.3);
    expect([(k.x1 + k.x2) / 2, (k.y1 + k.y2) / 2]).toEqual([100, 50]);
    expect(v40GovdeKutusu({ v40Bicim: 'nokta' }, 100, 50, 1.3)).toEqual(v40GovdeKutusu({ v40Bicim: 'nokta' }, 100, 50));
  });

  it('1,0\'da yan yana sığan iki ad 1,3\'te üst üste binmez (yerleşim fontScale\'i kullanır)', () => {
    // MUDURNU ile GÖYNÜK merkezleri 70 pt arada: 1,0'da (72 + 62) / 2 = 67 sığar; 1,3'te (94 + 80) / 2 = 87 binerdi.
    const pinler = [bolgeAdi('MUDURNU', pt(0)), bolgeAdi('GÖYNÜK', pt(70))];
    const yer = (p: HaritaPini) => ({ x: p.konum.lng * OLCEK, y: -p.konum.lat * OLCEK });
    const cizimler = (f: number) =>
      v40Yerlesim({ pinler, olcek: OLCEK, uzak: true, fontScale: f }).map((p) => buyukCizim(p.hapMetin!, yer(p).x, yer(p).y, f));
    const bir = cizimler(1);
    expect(bir).toHaveLength(2);
    expect(cakisir(bir[0], bir[1])).toBe(false);
    const buyuk = cizimler(1.3);
    buyuk.forEach((a, i) => buyuk.slice(i + 1).forEach((b) => expect(cakisir(a, b)).toBe(false)));
    // Aynı yerleşim 1,0'ın kutusuyla yapılsaydı büyük yazılar binerdi (test gerçekten büyümeyi sınıyor).
    expect(cakisir(buyukCizim('MUDURNU', 0, 0, 1.3), buyukCizim('GÖYNÜK', 70, 0, 1.3))).toBe(true);
  });
});

describe.each([360, 390])('#1285 KK5a: %i dp, uzak zoom (Bolu)', (en) => {
  // Kanvas `Harita_v40_Uzak` dizilişi: altı bölge ekrana yayılmış, kenarlardan 16 pt içeride.
  const bolgeler = [
    { id: 'merkez', ad: 'Merkez', x: en * 0.5, y: 300 },
    { id: 'abant', ad: 'Abant', x: en * 0.25, y: 380 },
    { id: 'golcuk', ad: 'Gölcük', x: en * 0.62, y: 200 },
    { id: 'yedigoller', ad: 'Yedigöller', x: 16 + 45, y: 120 },
    { id: 'mudurnu', ad: 'Mudurnu', x: en - 16 - 37, y: 430 },
    { id: 'goynuk', ad: 'Göynük', x: en * 0.3, y: 470 },
  ];
  const yerler = bolgeler.flatMap((b) => [-6, 6].map((d, i) => ({ place_id: `${b.id}${i}`, ad: 'Yer', no: 1, ilce: null, kategori: 'doga', primary_type: null, ...pt(b.x + d, b.y) })));
  const adlar = bolgeAdiPinleri(
    bolgeler.map((b) => ({ id: b.id, ad: b.ad, yerler: [`${b.id}0`, `${b.id}1`] })),
    yerler,
  );

  it('altı ad da tam: kutu çizimi kapsar, ekrandan taşmaz, adlar birbirine binmez', () => {
    expect(adlar.map((p) => p.hapMetin)).toEqual(['MERKEZ', 'ABANT', 'GÖLCÜK', 'YEDİGÖLLER', 'MUDURNU', 'GÖYNÜK']);
    const sonuc = v40Yerlesim({ pinler: adlar, olcek: OLCEK, uzak: true });
    expect(sonuc).toHaveLength(6);
    const kutular = sonuc.map((p) => {
      const x = p.konum.lng * OLCEK;
      const y = -p.konum.lat * OLCEK;
      const kutu = v40GovdeKutusu(p, x, y);
      const cizim = cizimKutusu(p.hapMetin!, x, y);
      expect(kutu.x1).toBeLessThanOrEqual(cizim.x1);
      expect(kutu.x2).toBeGreaterThanOrEqual(cizim.x2);
      expect(cizim.x1).toBeGreaterThanOrEqual(0);
      expect(cizim.x2).toBeLessThanOrEqual(en);
      return cizim;
    });
    kutular.forEach((a, i) => kutular.slice(i + 1).forEach((b) => expect(cakisir(a, b)).toBe(false)));
  });

  it.each(['YEDİGÖLLER', 'MUDURNU'])('%s tam çizilir: numberOfLines yok, sabit genişlik yok, en az ölçülen genişlik', (ad) => {
    const pin = adlar.find((p) => p.hapMetin === ad)!;
    const ekran = render(<PinIcerigi pin={pin} />);
    const metinler = [ekran.getByTestId('v40-bolge-adi'), ...ekran.getAllByTestId('v40-bolge-adi-hale', { includeHiddenElements: true })];
    for (const m of metinler) {
      expect(m.props.children).toBe(ad);
      expect(m.props.numberOfLines).toBeUndefined();
      expect(m.props.ellipsizeMode).toBeUndefined();
      const stil = StyleSheet.flatten(m.props.style);
      expect(stil.width).toBeUndefined();
      expect(stil.maxWidth).toBeUndefined();
      expect(stil.minWidth).toBe(v40BolgeAdGenisligi(ad));
      // #1469 KK1: web'e özgü tek satır stili native'de yok.
      expect(stil).not.toHaveProperty('whiteSpace');
      expect(stil.minWidth as number).toBeGreaterThanOrEqual(cizilen(ad));
      expect(stil.minWidth as number).toBeLessThanOrEqual(en - 32);
      // Görünen stil değişmedi: 13/800, aralık 0,78, ortalı.
      expect(stil).toMatchObject({ fontFamily: 'Figtree_800ExtraBold', fontSize: 13, letterSpacing: 0.78, textAlign: 'center' });
    }
    expect(ekran.queryByText(/…/)).toBeNull();
  });
});
