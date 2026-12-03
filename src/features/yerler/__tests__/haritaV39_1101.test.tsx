// #1101 (#1093 takibi; kanvas `Harita_v39_Kart` aynı, yeni görsel yok): yığından çıkan seçili pin komşulardan ≥ 26 pt uzağa
// yerleşir; v32 bölge hapına ve otel pinine binmeyen aday önce gelir; kayma en çok 104 pt. Konumlar uydurmadır; rastgele test
// sabit tohumlu. Saf hesap: Google isteği yok (KK5).
import { describe, expect, it } from '@jest/globals';

import { bolgeKumePini, v24OtelPini, v37KategoriPini } from '@/components/harita/cekirdek/pinler';
import { kategoriSeciliKutusu, pinKutusu } from '@/components/harita/geo';
import type { HaritaPini, Konum } from '@/components/harita/tipler';
import { CAKISMA_PX, KAYMA_EN_COK, pinleriAyristir, SECILI_HAP_ORTUSME_EN_COK, seciliyiAyir, type Ayrisma } from '@/features/yerler/haritaV39';
import { haritaV37 } from '@/theme';

/** Ölçek: 1 boylam derecesi = 10 000 pt; enlem 0'da pt hesabı kolay. */
const OLCEK = 10_000;
const pt = (dx: number, dy = 0): Konum => ({ lat: -dy / OLCEK, lng: dx / OLCEK });
const pin = (id: string, k: Konum, ek: Partial<HaritaPini> = {}): HaritaPini => ({
  ...v37KategoriPini({ id, konum: k, ad: `Yer ${id}`, renk: haritaV37.carsi, glif: 'carsi', erisim: `Yer ${id}`, z: 990 }),
  ...ek,
});
const TIK: Partial<HaritaPini> = { hapRozet: 'tik' };
const ekran = (p: HaritaPini) => ({ x: p.konum.lng * OLCEK, y: -p.konum.lat * OLCEK });
const ayir = (pinler: HaritaPini[]) => pinleriAyristir({ pinler, olcek: OLCEK, yiginAdi: () => 'Merkez' });
const uzaklik = (a: HaritaPini, b: HaritaPini) => Math.hypot(ekran(a).x - ekran(b).x, ekran(a).y - ekran(b).y);
type Kutu = { x1: number; y1: number; x2: number; y2: number };
const cakisir = (a: Kutu, b: Kutu) => a.x1 < b.x2 - 0.5 && a.x2 > b.x1 + 0.5 && a.y1 < b.y2 - 0.5 && a.y2 > b.y1 + 0.5;
const derinlik = (a: Kutu, b: Kutu) => Math.max(0, Math.min(Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1), Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1)));
/** Pinin ekran kutusu; seçili kategori pininde 34 pt daire + ad hapı. */
function kutu(p: HaritaPini, secili = false): Kutu {
  const { x, y } = ekran(p);
  if (secili) {
    const s = kategoriSeciliKutusu(p);
    return { x1: x - s.sol, y1: y - s.yari, x2: x + s.sag, y2: y + s.yari };
  }
  return pinKutusu(p, x, y);
}
const tohumlu = (tohum: number) => () => {
  tohum = (tohum * 16807) % 2147483647;
  return tohum / 2147483647;
};
const yigindaMi = (a: Ayrisma, id: string) => [...a.uyeler.values()].some((u) => u.some((p) => p.id === id));
const seciliPin = (a: Ayrisma, id: string) => a.pinler.find((p) => p.id === id && p.tur === 'kategori')!;
const kaymasi = (a: Ayrisma, id: string) => {
  const k = a.pinler.find((p) => p.id === `k:${id}`)?.kuyruk;
  return k ? Math.hypot(k.dx, k.dy) : 0;
};

describe('#1101 KK3: seçili pin bölge hapına ve otel pinine binmez', () => {
  it('sabit örnek: 5 pinlik yığın, 28 pt üstünde otel (eskiden seçili pin 26 pt yukarı, otelin üstüne çıkıyordu), 40 pt altında "Kuzey" bölge hapı', () => {
    const yigin = Array.from({ length: 5 }, (_, i) => pin(`o:y${i}`, pt(100 + (i % 3), 100 + (i % 2))));
    const otel = v24OtelPini('otel', pt(100, 72), 'daire');
    const bolge = bolgeKumePini({ bolgeId: 'kuzey', konum: pt(100, 140), ad: 'Kuzey', sayi: 4, erisim: 'Kuzey' });
    const temel = ayir([otel, bolge, ...yigin]);
    expect(yigindaMi(temel, 'o:y0')).toBe(true);
    const a = seciliyiAyir(temel, 'o:y0');
    const s = seciliPin(a, 'o:y0');
    // Seçili görünüm (daire + ad hapı) ne otele ne bölge hapına biner; ikisi de seçimde yerinde.
    expect(cakisir(kutu(s, true), kutu(otel))).toBe(false);
    expect(cakisir(kutu(s, true), kutu(bolge))).toBe(false);
    expect(ekran(a.pinler.find((p) => p.id === 'otel')!)).toEqual(ekran(otel));
    expect(ekran(a.pinler.find((p) => p.id === bolge.id)!)).toEqual(ekran(bolge));
    // Yığın hapı seçili kutuya binmez; seçili pin yığından kuyrukla çıktı, kayma ≤ 104 pt.
    const hap = a.pinler.find((p) => p.id.startsWith('y:'))!;
    expect(derinlik(kutu(hap), kutu(s, true))).toBe(0);
    expect(a.pinler.some((p) => p.id === 'k:o:y0')).toBe(true);
    expect(kaymasi(a, 'o:y0')).toBeGreaterThan(0);
    expect(kaymasi(a, 'o:y0')).toBeLessThanOrEqual(KAYMA_EN_COK + 0.05);
  });

  it('otel hap biçiminde (yakın seviye, ev rozetli "Otel" hapı) de engel', () => {
    const yigin = Array.from({ length: 5 }, (_, i) => pin(`o:y${i}`, pt(100 + (i % 3), 100 + (i % 2))));
    const otel = v24OtelPini('otel', pt(100, 84), 'hap');
    const a = seciliyiAyir(ayir([otel, ...yigin]), 'o:y0');
    expect(cakisir(kutu(seciliPin(a, 'o:y0'), true), kutu(otel))).toBe(false);
  });
});

describe('#1101 KK1 · KK4: rastgele yoğun dağılımda bölge hapı ve otelle', () => {
  it('1000 dağılım (5–44 pin, 20–220 pt kutu, %40 tikli; kutuda bir otel ve bir bölge hapı; yığından bir pin seçili): seçili pin komşulardan ≥ 26 pt (≤ 5 / 1000 istisna), kayma ≤ 104 pt, seçili kutu–yığın hapı ≤ 4 pt; seçili kutu bölge hapına / otele binmez', () => {
    const rastgele = tohumlu(1101);
    let toplam = 0;
    let yakin = 0;
    let sabitBinen = 0;
    for (let deneme = 0; deneme < 1000; deneme += 1) {
      const n = 5 + Math.floor(rastgele() * 40);
      const k = 20 + rastgele() * 200;
      const girdi = Array.from({ length: n }, (_, i) => pin(`o:${deneme}-${i}`, pt(rastgele() * k, rastgele() * k), rastgele() < 0.4 ? TIK : {}));
      const otel = v24OtelPini('otel', pt(rastgele() * k, rastgele() * k), 'daire');
      const bolge = bolgeKumePini({ bolgeId: 'b', konum: pt(rastgele() * k, rastgele() * k), ad: 'Kuzey', sayi: 3, erisim: 'Kuzey' });
      const temel = ayir([otel, bolge, ...girdi]);
      const yigindakiler = girdi.filter((p) => yigindaMi(temel, p.id));
      if (!yigindakiler.length) continue;
      const secili = yigindakiler[Math.floor(rastgele() * yigindakiler.length)].id;
      toplam += 1;
      const a = seciliyiAyir(temel, secili);
      const s = seciliPin(a, secili);
      for (const p of a.pinler) if (p.kuyruk) expect(Math.hypot(p.kuyruk.dx, p.kuyruk.dy)).toBeLessThanOrEqual(KAYMA_EN_COK + 0.05);
      if (a.pinler.some((p) => p.tur === 'kategori' && p.id !== secili && uzaklik(s, p) < CAKISMA_PX - 0.5)) yakin += 1;
      for (const h of a.pinler.filter((p) => p.id.startsWith('y:'))) expect(derinlik(kutu(h), kutu(s, true))).toBeLessThanOrEqual(SECILI_HAP_ORTUSME_EN_COK);
      if (cakisir(kutu(s, true), kutu(otel)) || cakisir(kutu(s, true), kutu(bolge))) sabitBinen += 1;
    }
    // Ölçüm (bu tohum, 912 seçim): eski kodda 61 seçili pin komşusuna 26 pt'den yakın, 226'sı otele / bölge hapına biniyordu
    // (otel hiç engel sayılmıyordu); şimdi ikisi de 0.
    expect(toplam).toBeGreaterThan(900);
    expect(yakin).toBeLessThanOrEqual(5);
    expect(sabitBinen).toBe(0);
  });
});
