// #931 açılış logo animasyonu V1 "İki Geçiş": saf hesaplar (rota uzunluğu, maske penceresi, kesik hizası, nokta anları).
// Son karede pencere = gülücüğün tamamı ve kesikler bugünkü `Logo` ile aynı yerde.
import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { Circle, Path } from 'react-native-svg';

import { Logo } from '@/components/ui/Logo';
import { renk } from '@/theme';
import {
  ACILIS,
  ANIMASYON_SURESI,
  GIRIS_YOLU,
  GULUCUK_YOLU,
  KESIK_TURU,
  ROTA,
  ROTA_YOLU,
  ekranViewBox,
  enYakinUzunluk,
  kesikKaymasi,
  pencere,
  pencereKesikleri,
  rotayiHesapla,
  yolUzunlugu,
  yoluAyristir,
} from '@/ui/acilisRotasi';

/** Kuadratik bezier'in kapalı biçimli uzunluğu (örneklemeden bağımsız doğrulama). */
function kuadratikUzunluk(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number) {
  const ax = x0 - 2 * x1 + x2;
  const ay = y0 - 2 * y1 + y2;
  const bx = 2 * (x1 - x0);
  const by = 2 * (y1 - y0);
  const A = 4 * (ax * ax + ay * ay);
  const B = 4 * (ax * bx + ay * by);
  const C = bx * bx + by * by;
  const sabc = 2 * Math.sqrt(A + B + C);
  const a2 = Math.sqrt(A);
  const a32 = 2 * A * a2;
  const c2 = 2 * Math.sqrt(C);
  const ba = B / a2;
  return (a32 * sabc + a2 * B * (sabc - c2) + (4 * C * A - B * B) * Math.log((2 * a2 + ba + sabc) / (ba + c2))) / (4 * a32);
}

/** Dasharray'den görünen (dolu) aralıklar [başlangıç, bitiş]. */
function doluAraliklar(dizi: number[]): [number, number][] {
  const sonuc: [number, number][] = [];
  let s = 0;
  dizi.forEach((u, i) => {
    if (i % 2 === 0 && u > 0) sonuc.push([s, s + u]);
    s += u;
  });
  return sonuc;
}

/** Bir yolun baştan `7 4.5` desenli (kayma 0) dolu aralıkları, `uzunluk`a kırpılmış: bugünkü `Logo`nun gülücüğü. */
function logoKesikleri(uzunluk: number): [number, number][] {
  const sonuc: [number, number][] = [];
  for (let x = 0; x < uzunluk; x += KESIK_TURU) sonuc.push([x, Math.min(x + ACILIS.kesikDolu, uzunluk)]);
  return sonuc;
}

function bezierY(y1: number, y2: number, t: number) {
  const u = 1 - t;
  return 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t;
}

describe('#931 açılış rotası: parametreler', () => {
  it('rota yolu issue\'daki giriş + gülücük, birebir', () => {
    expect(GIRIS_YOLU).toBe(
      'M 182 4 C 142 -6, 104 4, 56 14 C 41.6 17, 34 21, 24 14 C 4 0, -65 -2, -115 16 C -140 25, -140 44, -115 48 C -85 52.8, -62 42, -32 26 C -12 15.3, 4 15.6, 20 30',
    );
    expect(GULUCUK_YOLU).toBe(' Q 40 48, 60 30');
    expect(ROTA_YOLU).toBe(GIRIS_YOLU + GULUCUK_YOLU);
    const parcalar = yoluAyristir(ROTA_YOLU);
    expect(parcalar.map((p) => p.tip)).toEqual(['C', 'C', 'C', 'C', 'C', 'C', 'Q']);
    expect(parcalar[6].p).toEqual([
      { x: 20, y: 30 },
      { x: 40, y: 48 },
      { x: 60, y: 30 },
    ]);
  });

  it('süre 2050 ms, pencere 75, nokta 430 ms 2,6 → 1, hareketi azalt 300 ms; eğriler hedefi geçmez', () => {
    expect(ACILIS).toMatchObject({ sure: 2050, pencere: 75, kesikDolu: 7, kesikBos: 4.5, noktaSure: 430, noktaIlkOlcek: 2.6, azaltSure: 300 });
    expect(ACILIS.noktaEgri).toEqual([0.22, 1, 0.36, 1]);
    expect(ACILIS.azaltEgri).toEqual([0, 0, 0.2, 1]);
    for (const [, y1, , y2] of [ACILIS.noktaEgri, ACILIS.azaltEgri]) {
      for (let i = 0; i <= 100; i++) {
        const y = bezierY(y1, y2, i / 100);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(1 + 1e-12);
      }
    }
    // KK2: logo 128–152 pt.
    expect(ACILIS.logoGenislik).toBeGreaterThanOrEqual(128);
    expect(ACILIS.logoGenislik).toBeLessThanOrEqual(152);
  });

  it('son kare bugünkü Logo ile aynı öğelerden: noktalar (24,14) Mandalina ve (56,14) beyaz r=7, gülücük kalınlık 7 kesik 7 4.5', () => {
    const { UNSAFE_root } = render(<Logo boyut={ACILIS.logoGenislik} koyuZemin />);
    const daireler = UNSAFE_root.findAllByType(Circle).map((c) => c.props as { cx: number; cy: number; r: number; fill: string });
    expect(daireler).toEqual([
      expect.objectContaining({ cx: 24, cy: 14, r: ACILIS.noktaYaricap, fill: renk.vurgu }),
      expect.objectContaining({ cx: 56, cy: 14, r: ACILIS.noktaYaricap, fill: renk.zemin }),
    ]);
    const yol = UNSAFE_root.findByType(Path).props as { d: string; strokeWidth: number; strokeDasharray: string; stroke: string };
    expect(yol).toMatchObject({ d: 'M20 30 Q40 48 60 30', strokeWidth: ACILIS.kalinlik, strokeDasharray: `${ACILIS.kesikDolu} ${ACILIS.kesikBos}`, stroke: renk.vurgu });
    expect(ROTA.noktalar.map(({ cx, cy, renk: r }) => ({ cx, cy, r })).sort((a, b) => a.cx - b.cx)).toEqual([
      { cx: 24, cy: 14, r: 'mandalina' },
      { cx: 56, cy: 14, r: 'beyaz' },
    ]);
  });
});

describe('#931 açılış rotası: sabit yazılan değerler (KK3)', () => {
  it('ROTA sabitleri yoldan hesaplananla aynı', () => {
    const h = rotayiHesapla();
    expect(ROTA.girisUzunlugu).toBeCloseTo(h.girisUzunlugu, 9);
    expect(ROTA.toplamUzunluk).toBeCloseTo(h.toplamUzunluk, 9);
    expect(ROTA.kesikKaymasi).toBeCloseTo(h.kesikKaymasi, 9);
    expect(ROTA.noktalar).toHaveLength(h.noktalar.length);
    ROTA.noktalar.forEach((n, i) => {
      expect({ cx: n.cx, cy: n.cy, renk: n.renk }).toEqual({ cx: h.noktalar[i].cx, cy: h.noktalar[i].cy, renk: h.noktalar[i].renk });
      expect(n.uzunluk).toBeCloseTo(h.noktalar[i].uzunluk, 9);
      expect(n.an).toBeCloseTo(h.noktalar[i].an, 9);
    });
  });

  it('yol uzunlukları: gülücük kapalı biçimli uzunlukla aynı; toplam = giriş + gülücük', () => {
    const gulucuk = kuadratikUzunluk(20, 30, 40, 48, 60, 30);
    expect(yolUzunlugu('M 20 30' + GULUCUK_YOLU)).toBeCloseTo(gulucuk, 4);
    expect(ROTA.toplamUzunluk - ROTA.girisUzunlugu).toBeCloseTo(gulucuk, 4);
    expect(ROTA.girisUzunlugu).toBeCloseTo(yolUzunlugu(GIRIS_YOLU), 9);
    // Giriş yolu ~500 birim (ekranın iki kenarına taşar).
    expect(ROTA.girisUzunlugu).toBeGreaterThan(450);
    expect(ROTA.girisUzunlugu).toBeLessThan(550);
  });

  it('kesik hizası: dashoffset = (11,5 − (L_giriş mod 11,5)) mod 11,5; gülücüğün başı desenin başına denk gelir', () => {
    const k = ROTA.kesikKaymasi;
    expect(k).toBeCloseTo((11.5 - (ROTA.girisUzunlugu % 11.5)) % 11.5, 12);
    expect(k).toBeGreaterThanOrEqual(0);
    expect(k).toBeLessThan(KESIK_TURU);
    const faz = (ROTA.girisUzunlugu + k) % KESIK_TURU;
    expect(Math.min(faz, KESIK_TURU - faz)).toBeLessThan(1e-9);
    // Kenar durumları: tam katta kayma 0.
    expect(kesikKaymasi(23)).toBe(0);
    expect(kesikKaymasi(24)).toBeCloseTo(10.5, 12);
  });

  it('noktalar: yol iki noktanın merkezinden geçer; önce beyaz, sonra Mandalina; an = (uzunluk / toplam) × 2050', () => {
    expect(ROTA.noktalar.map((n) => n.renk)).toEqual(['beyaz', 'mandalina']);
    for (const n of ROTA.noktalar) {
      expect(n.uzunluk).toBeCloseTo(enYakinUzunluk(ROTA_YOLU, { x: n.cx, y: n.cy }), 9);
      expect(n.an).toBeCloseTo((n.uzunluk / ROTA.toplamUzunluk) * 2050, 9);
      expect(n.an).toBeGreaterThan(0);
    }
    // (56,14) ve (24,14) giriş yolunun 1. ve 2. parçalarının uçları: en yakın geçiş o uçlar.
    const ilk = yolUzunlugu('M 182 4 C 142 -6, 104 4, 56 14');
    const ikinci = yolUzunlugu('M 182 4 C 142 -6, 104 4, 56 14 C 41.6 17, 34 21, 24 14');
    expect(ROTA.noktalar[0].uzunluk).toBeCloseTo(ilk, 6);
    expect(ROTA.noktalar[1].uzunluk).toBeCloseTo(ikinci, 6);
    // Son noktanın 430 ms'lik girişi çizim bitmeden biter: animasyonun sonu = 2050 ms.
    expect(Math.max(...ROTA.noktalar.map((n) => n.an + ACILIS.noktaSure))).toBeLessThan(ACILIS.sure);
    expect(ANIMASYON_SURESI).toBe(2050);
  });
});

describe('#931 maske penceresi', () => {
  it('ilk karede boş (KK4: boş zeminden başlar), son karede gülücüğün tamamı', () => {
    expect(pencere(0)).toEqual({ kuyruk: 0, bas: 0 });
    expect(doluAraliklar(pencereKesikleri(0))).toEqual([]);
    const son = pencere(1);
    expect(son.kuyruk).toBeCloseTo(ROTA.girisUzunlugu, 12);
    expect(son.bas).toBeCloseTo(ROTA.toplamUzunluk, 12);
  });

  it('sabit hız: cursor = ilerleme × (L_giriş + 75); pencere 75 birim, kuyruk L_girişte durur', () => {
    const L = ROTA.girisUzunlugu + ACILIS.pencere;
    for (const p of [0.2, 0.4, 0.6, 0.8]) {
      const { kuyruk, bas } = pencere(p);
      expect(bas).toBeCloseTo(p * L, 9);
      expect(bas - kuyruk).toBeCloseTo(75, 9);
    }
    expect(pencere(0.05)).toEqual({ kuyruk: 0, bas: 0.05 * L });
    // Baş gülücüğün sonunda durur, kuyruk gülücüğün başına kadar ilerler.
    const sonaYakin = pencere(0.99);
    expect(sonaYakin.bas).toBeCloseTo(ROTA.toplamUzunluk, 12);
    expect(sonaYakin.kuyruk).toBeLessThan(ROTA.girisUzunlugu);
  });

  it('son karenin kesikleri bugünkü Logo\'nunkiyle aynı: gülücüğün başından 7 / 4,5', () => {
    const dizi = pencereKesikleri(1);
    expect(dizi[0]).toBe(0);
    expect(dizi[1]).toBeCloseTo(ROTA.girisUzunlugu, 9);
    const gulucuk = ROTA.toplamUzunluk - ROTA.girisUzunlugu;
    const bizim = doluAraliklar(dizi).map(([a, b]) => [a - ROTA.girisUzunlugu, b - ROTA.girisUzunlugu]);
    const logo = logoKesikleri(gulucuk);
    expect(bizim).toHaveLength(logo.length);
    bizim.forEach(([a, b], i) => {
      expect(a).toBeCloseTo(logo[i][0], 9);
      expect(b).toBeCloseTo(logo[i][1], 9);
    });
  });

  it('her karede: dizi çift uzunlukta, negatif yok; dolu kısımlar pencere içinde ve desene hizalı (yol yerinde sabit)', () => {
    for (let i = 0; i <= 400; i++) {
      const p = i / 400;
      const dizi = pencereKesikleri(p);
      expect(dizi.length % 2).toBe(0);
      expect(dizi.every((u) => u >= 0)).toBe(true);
      expect(dizi.reduce((a, b) => a + b, 0)).toBeGreaterThan(ROTA.toplamUzunluk);
      const { kuyruk, bas } = pencere(p);
      let doluToplam = 0;
      for (const [a, b] of doluAraliklar(dizi)) {
        expect(a).toBeGreaterThanOrEqual(kuyruk - 1e-9);
        expect(b).toBeLessThanOrEqual(bas + 1e-9);
        // Dolu aralığın her noktası desenin dolu kısmında: faz ∈ [0, 7].
        const faz = (((a + ROTA.kesikKaymasi) % KESIK_TURU) + KESIK_TURU) % KESIK_TURU;
        const fazDuzeltilmis = faz > KESIK_TURU - 1e-6 ? 0 : faz;
        expect(fazDuzeltilmis + (b - a)).toBeLessThanOrEqual(ACILIS.kesikDolu + 1e-6);
        doluToplam += b - a;
      }
      // Penceredeki dolu oran ~ 7 / 11,5 (pencere boşsa 0).
      if (bas - kuyruk > 40) expect(doluToplam / (bas - kuyruk)).toBeGreaterThan(0.45);
    }
  });
});

describe('#931 KK2: ekrana yerleşim', () => {
  it('logo kutusu ekranın ortasında, 140 pt genişlikte; rota kenarlardan taşar', () => {
    const [x, y, vw, vh] = ekranViewBox(390, 844).split(' ').map(Number);
    const olcek = 390 / vw;
    expect(844 / vh).toBeCloseTo(olcek, 12);
    expect(80 * olcek).toBeCloseTo(ACILIS.logoGenislik, 9);
    // Logo kutusunun merkezi (40, 24) ekranın merkezinde.
    expect((40 - x) * olcek).toBeCloseTo(195, 9);
    expect((24 - y) * olcek).toBeCloseTo(422, 9);
    // Giriş yolu x = 182'den başlar (sağ kenarın dışında), x = −140'a kadar gider (sol kenarın dışında).
    expect(182).toBeGreaterThan(x + vw);
    expect(-140).toBeLessThan(x);
  });
});
