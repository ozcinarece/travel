// #1479 (#1476 küçükleri; kanvas `Harita_v40_Uzak`): haritadaki bölge adının sistem yazı büyütmesi (`fontScale`).
// - KK3: `pinKutusu` bölge adının kutusunu `fontScale` ile alır (etiket engeli `gizliEtiketler`'de de).
// - KK4: bölge adı raf başlığındaki kuralla sınırlı: `Text` `maxFontSizeMultiplier={1.3}`, çakışma kutusu da 1,3'te durur;
//   `fontScale` 2'de kutu 1,3'tekiyle aynı. Normal yazıda (≤ 1,3) değişiklik yok. Konumlar uydurmadır.
import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';

import { gizliEtiketler, HAP_GLIF_MERKEZ_PX, pinKutusu, V40, V40_BOLGE_ADI_YAZI_CARPANI, v40BolgeAdGenisligi, v40GovdeKutusu } from '@/components/harita/geo';
import { PinIcerigi } from '@/components/harita/PinIcerigi';
import type { HaritaBolgesi, HaritaPini, Konum } from '@/components/harita/tipler';
import { v40Yerlesim } from '@/features/yerler/haritaV40';

const OLCEK = 10_000;
const pt = (dx: number, dy = 0): Konum => ({ lat: -dy / OLCEK, lng: dx / OLCEK });
const bolgeAdi = (ad: string, k: Konum = pt(0)): HaritaPini => ({ id: `ba:${ad}`, tur: 'v40', v40Bicim: 'bolgeAdi', konum: k, renk: '#5F6368', hapMetin: ad });
const ADLAR = ['MERKEZ', 'ABANT', 'GÖLCÜK', 'YEDİGÖLLER', 'MUDURNU', 'GÖYNÜK'];

describe('#1479 KK3: pinKutusu bölge adının kutusunu fontScale ile alır', () => {
  it('1,3\'te pinKutusu = v40GovdeKutusu(1,3): ölçülen genişlik ve satır yüksekliği 1,3 katı, ortası aynı; varsayılan 1', () => {
    for (const ad of ADLAR) {
      const p = bolgeAdi(ad);
      const k = pinKutusu(p, 100, 50, 1.3);
      expect(k).toEqual(v40GovdeKutusu(p, 100, 50, 1.3));
      expect(k.x2 - k.x1).toBe(v40BolgeAdGenisligi(ad, 1.3));
      expect(k.x2 - k.x1).toBeGreaterThan(v40BolgeAdGenisligi(ad, 1));
      expect(k.y2 - k.y1).toBeCloseTo(V40.bolgeAdiSatir * 1.3);
      expect([(k.x1 + k.x2) / 2, (k.y1 + k.y2) / 2]).toEqual([100, 50]);
      expect(pinKutusu(p, 100, 50)).toEqual(v40GovdeKutusu(p, 100, 50, 1));
    }
  });

  it('yazı olmayan gövde (v40 noktası, kategori dairesi) 1,3\'te büyümez', () => {
    const nokta: HaritaPini = { id: 'n', tur: 'v40', v40Bicim: 'nokta', konum: pt(0), renk: '#2E7D32' };
    const daire: HaritaPini = { id: 'k', tur: 'kategori', konum: pt(0), renk: '#2E7D32' };
    expect(pinKutusu(nokta, 100, 50, 1.3)).toEqual(pinKutusu(nokta, 100, 50));
    expect(pinKutusu(daire, 100, 50, 1.3)).toEqual(pinKutusu(daire, 100, 50));
  });

  it('gizliEtiketler engel kutusunu fontScale ile kurar: 1,0\'da sığan rota hapı 1,3\'te bölge adına biner, gizlenir', () => {
    // 390 × 844 ekran, 1 derece = 10 000 px. YEDİGÖLLER ortada; hap (adla aynı yükseklikte ortalı, glif ortasından sağa uzanır)
    // adın 1,0 kutusunun sağ kenarından 2 px sonra başlar, 1,3 kutusunun içinde kalır.
    const ekran = { genislik: 390, yukseklik: 844 };
    const bolge: HaritaBolgesi = { merkez: { lat: 0, lng: 0 }, yaricapM: 0, latDelta: ekran.yukseklik / OLCEK, lngDelta: ekran.genislik / OLCEK, zoom: 9 };
    const ad = bolgeAdi('YEDİGÖLLER');
    const hapX1 = v40BolgeAdGenisligi('YEDİGÖLLER', 1) / 2 + 2;
    expect(hapX1).toBeLessThan(v40BolgeAdGenisligi('YEDİGÖLLER', 1.3) / 2);
    const hap: HaritaPini = { id: 'rota', tur: 'etiket', etiket: '12 dk', konum: pt(hapX1 + HAP_GLIF_MERKEZ_PX), renk: '#191F2E' };
    expect(gizliEtiketler([ad, hap], bolge, ekran).etiket.has('rota')).toBe(false);
    expect(gizliEtiketler([ad, hap], bolge, ekran, 0, 1.3).etiket.has('rota')).toBe(true);
  });
});

describe('#1479 KK4: bölge adı 1,3\'ten fazla büyümez (raf başlığındaki kural)', () => {
  it('sınır 1,3; Text ve hale kopyası maxFontSizeMultiplier 1,3; seçili damlanın adında sınır yok (değişmedi)', () => {
    expect(V40_BOLGE_ADI_YAZI_CARPANI).toBe(1.3);
    const e = render(<PinIcerigi pin={bolgeAdi('YEDİGÖLLER')} />);
    const metinler = [e.getByTestId('v40-bolge-adi'), ...e.getAllByTestId('v40-bolge-adi-hale', { includeHiddenElements: true })];
    expect(metinler).toHaveLength(2);
    for (const m of metinler) expect(m.props.maxFontSizeMultiplier).toBe(1.3);
    const damla = render(<PinIcerigi pin={{ id: 'p', tur: 'v40', v40Bicim: 'pin', secili: true, konum: pt(0), renk: '#E5483B', hapMetin: 'Abant Gölü' }} />);
    expect(damla.getByTestId('v40-damla-ad').props.maxFontSizeMultiplier).toBeUndefined();
  });

  it('fontScale 2\'de kutu 1,3\'teki kutuyla aynı (genişlik, gövde kutusu, pinKutusu); 1,3 ve altında büyüme aynen', () => {
    for (const ad of ADLAR) {
      const p = bolgeAdi(ad);
      expect(v40BolgeAdGenisligi(ad, 2)).toBe(v40BolgeAdGenisligi(ad, 1.3));
      expect(v40GovdeKutusu(p, 100, 50, 2)).toEqual(v40GovdeKutusu(p, 100, 50, 1.3));
      expect(pinKutusu(p, 100, 50, 2)).toEqual(pinKutusu(p, 100, 50, 1.3));
      // 1,3'ün altında sınır yok: 1,15'te kutu 1,0 ile 1,3 arasında.
      expect(v40BolgeAdGenisligi(ad, 1.15)).toBeGreaterThan(v40BolgeAdGenisligi(ad, 1));
      expect(v40BolgeAdGenisligi(ad, 1.15)).toBeLessThan(v40BolgeAdGenisligi(ad, 1.3));
    }
  });

  it('yerleşim fontScale 2\'de 1,3\'tekiyle aynı (büyük yazı adları gereksiz kaydırmaz)', () => {
    // MUDURNU ile GÖYNÜK merkezleri 90 pt arada: 1,3'te (94 + 80) / 2 = 87 sığar; sınırsız 2'de (144 + 123) / 2 = 134 binerdi.
    const pinler = [bolgeAdi('MUDURNU', pt(0)), bolgeAdi('GÖYNÜK', pt(90))];
    const konumlar = (f: number) => v40Yerlesim({ pinler, olcek: OLCEK, uzak: true, fontScale: f }).map((p) => [p.id, p.konum]);
    expect(konumlar(2)).toEqual(konumlar(1.3));
    expect(konumlar(1.3)).toEqual(pinler.map((p) => [p.id, p.konum]));
  });
});
