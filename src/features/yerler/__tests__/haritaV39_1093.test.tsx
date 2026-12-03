// #1093 (#1057 takibi; UX önerileri kanvası `Harita_v39_Kart`): kalabalık tikli pinler halkada, seçili kutu yığın hapına binmez.
// KK1: 2–7 tikli pin aynı yere ya da 26 pt'den yakına düşerse merkez + 26 pt halka (6 konum). KK2: 8 ve üstünde 52 pt'lik 2. kat;
// tikliler hapa girmez. KK3: Ürün'ün 5 pinlik örneği ve %50 / %100 tikli rastgele dağılım. KK4: seçili kutu haplara binmez (hap
// ≤ 100 pt kayar; olmazsa en çok 4 pt). Konumlar uydurmadır; rastgele testler sabit tohumlu.
import { describe, expect, it } from '@jest/globals';

import { v37KategoriPini } from '@/components/harita/cekirdek/pinler';
import { BOLGE_KUME_YUKSEKLIK, bolgeKumeGenisligi, KATEGORI_PIN, kategoriSeciliKutusu } from '@/components/harita/geo';
import type { HaritaPini, Konum } from '@/components/harita/tipler';
import { CAKISMA_PX, HALKA_ADIM, HALKA_EN_COK_KAYMA, pinleriAyristir, SECILI_HAP_ORTUSME_EN_COK, seciliyiAyir, type Ayrisma } from '@/features/yerler/haritaV39';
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
/** Örtüşme derinliği (pt): kesişimin dar kenarı. */
const derinlik = (a: Kutu, b: Kutu) => Math.max(0, Math.min(Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1), Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1)));
function kutu(p: HaritaPini, secili = false): Kutu {
  const { x, y } = ekran(p);
  if (p.tur === 'bolge') {
    const en = bolgeKumeGenisligi(p);
    return { x1: x - en / 2, y1: y - BOLGE_KUME_YUKSEKLIK / 2, x2: x + en / 2, y2: y + BOLGE_KUME_YUKSEKLIK / 2 };
  }
  if (secili) {
    const s = kategoriSeciliKutusu(p);
    return { x1: x - s.sol, y1: y - s.yari, x2: x + s.sag, y2: y + s.yari };
  }
  const r = KATEGORI_PIN.cap / 2;
  return { x1: x - r, y1: y - r, x2: x + r, y2: y + r };
}
/** Çakışma sayısı: kategori pinleri birbirinden < 26 pt (0,5 pt pay), hap bir pine ya da başka hapa biner. */
function cakismalar(a: Ayrisma, haric: string | null = null): number {
  const yerler = a.pinler.filter((p) => p.tur === 'kategori' && p.id !== haric);
  const haplar = a.pinler.filter((p) => p.tur === 'bolge');
  let n = 0;
  for (let i = 0; i < yerler.length; i += 1) for (let j = i + 1; j < yerler.length; j += 1) if (uzaklik(yerler[i], yerler[j]) < CAKISMA_PX - 0.5) n += 1;
  for (const h of haplar) {
    for (const p of yerler) if (cakisir(kutu(h), kutu(p))) n += 1;
    for (const g of haplar) if (g !== h && cakisir(kutu(h), kutu(g))) n += 1;
  }
  return n;
}
const tohumlu = (tohum: number) => () => {
  tohum = (tohum * 16807) % 2147483647;
  return tohum / 2147483647;
};
/** Görünen tikli pinlerin, gerçek konumlarının ortasına uzaklıkları (pt). */
function ortayaUzakliklar(girdi: HaritaPini[], a: Ayrisma): number[] {
  const orta = girdi.reduce((t, p) => ({ x: t.x + ekran(p).x / girdi.length, y: t.y + ekran(p).y / girdi.length }), { x: 0, y: 0 });
  return girdi.map((g) => {
    const p = a.pinler.find((x) => x.id === g.id && x.tur === 'kategori')!;
    return Math.hypot(ekran(p).x - orta.x, ekran(p).y - orta.y);
  });
}

describe('#1093 KK1–KK2: kalabalık tikli pinler halkaya yerleşir', () => {
  it('KK3 sabit örnek (Ürün): 5 tikli pin t0(9,3) t1(1,4) t2(4,7) t3(2,1) t4(6,7) — eskiden 2,5 pt; şimdi merkez + 26 pt halkada, hepsi ≥ 26 pt', () => {
    const girdi = [pt(9, 3), pt(1, 4), pt(4, 7), pt(2, 1), pt(6, 7)].map((k, i) => pin(`t${i}`, k, TIK));
    const a = ayir(girdi);
    expect(cakismalar(a)).toBe(0);
    expect(a.pinler.some((p) => p.tur === 'bolge')).toBe(false);
    for (const d of ortayaUzakliklar(girdi, a)) expect([0, HALKA_ADIM].some((r) => Math.abs(d - r) < 0.5)).toBe(true);
  });

  it('KK1: 2–7 tikli pin aynı noktada: merkez + 26 pt halka (en çok 6 konum), hiçbir iki pin 26 pt\'den yakın değil, hap yok', () => {
    for (let n = 2; n <= 7; n += 1) {
      const girdi = Array.from({ length: n }, (_, i) => pin(`t${i}`, pt(100, 100), TIK));
      const a = ayir(girdi);
      expect(cakismalar(a)).toBe(0);
      expect(a.pinler.filter((p) => p.tur === 'kategori')).toHaveLength(n);
      expect(a.pinler.some((p) => p.tur === 'bolge')).toBe(false);
      const d = ortayaUzakliklar(girdi, a);
      for (const x of d) expect([0, HALKA_ADIM].some((r) => Math.abs(x - r) < 0.5)).toBe(true);
      expect(d.filter((x) => x > 0.5).length).toBeLessThanOrEqual(6);
    }
  });

  it('KK1: 26 pt\'den yakın dağılmış 6–7 tikli pin de halkada (her pin en yakın boş konuma)', () => {
    const girdi = [pt(0, 0), pt(8, 2), pt(3, 9), pt(12, 12), pt(-4, 6), pt(5, -5), pt(10, 4)].map((k, i) => pin(`t${i}`, k, TIK));
    for (const n of [6, 7]) {
      const a = ayir(girdi.slice(0, n));
      expect(cakismalar(a)).toBe(0);
      for (const x of ortayaUzakliklar(girdi.slice(0, n), a)) expect([0, HALKA_ADIM].some((r) => Math.abs(x - r) < 0.5)).toBe(true);
    }
  });

  it('KK2: 8 ve üstü tikli pin 52 pt\'lik 2. kata taşar; hiçbiri hapa girmez, gizlenmez; hiçbir iki pin 26 pt\'den yakın değil', () => {
    for (const [n, yayilma] of [
      [8, 1],
      [12, 1],
      [19, 0],
    ] as const) {
      const girdi = Array.from({ length: n }, (_, i) => pin(`t${i}`, pt(100 + (i % 3) * yayilma, 100 + (i % 2) * yayilma), TIK));
      const a = ayir(girdi);
      expect(cakismalar(a)).toBe(0);
      expect(a.pinler.filter((p) => p.tur === 'kategori')).toHaveLength(n);
      expect(a.pinler.some((p) => p.tur === 'bolge')).toBe(false);
      for (const p of a.pinler) if (p.kuyruk) expect(Math.hypot(p.kuyruk.dx, p.kuyruk.dy)).toBeLessThanOrEqual(HALKA_EN_COK_KAYMA + 0.05);
      const d = ortayaUzakliklar(girdi, a);
      expect(Math.max(...d)).toBeGreaterThan(HALKA_ADIM + 1);
      expect(Math.max(...d)).toBeLessThanOrEqual(2 * HALKA_ADIM + 1);
      // Aynı noktadaki 19 pin tam halkada (merkez, 26 pt'de 6, 52 pt'de 12); yayılmış olanlar 52 pt'yi aşmamak için 2. katta
      // altıgen ızgaranın 45 pt'lik noktalarını da kullanabilir.
      const katlar = yayilma === 0 ? [0, HALKA_ADIM, 2 * HALKA_ADIM] : [0, HALKA_ADIM, HALKA_ADIM * Math.sqrt(3), 2 * HALKA_ADIM];
      for (const x of d) expect(katlar.some((r) => Math.abs(x - r) < 1.5)).toBe(true);
    }
  });

  it('KK2: tikli olmayanlar hapa, 8 tikli halkada; hap tiklilere binmez', () => {
    const girdi = Array.from({ length: 14 }, (_, i) => pin(`p${i}`, pt(100 + (i % 4) * 2, 100 + (i % 3) * 2), i < 8 ? TIK : {}));
    const a = ayir(girdi);
    expect(cakismalar(a)).toBe(0);
    expect(a.pinler.filter((p) => p.tur === 'kategori').map((p) => p.id).sort()).toEqual(girdi.slice(0, 8).map((p) => p.id).sort());
    expect(a.pinler.find((p) => p.tur === 'bolge')!.etiket).toBe('6');
  });
});

describe('#1093 KK3: rastgele dağılımlarda çakışma 0', () => {
  it.each([
    ['%50', 0.5, 51],
    ['%100', 1, 52],
  ])('%s tikli, 10–40 pt kutu, 2–8 pin (1000 dağılım, her birinde bir pin seçili): seçimsiz ve seçimle çakışma 0; tikliler hep görünür', (_ad, oran, tohum) => {
    const rastgele = tohumlu(tohum);
    let temelCakisma = 0;
    let secimCakisma = 0;
    for (let deneme = 0; deneme < 1000; deneme += 1) {
      const n = 2 + Math.floor(rastgele() * 7);
      const k = 10 + rastgele() * 30;
      const girdi = Array.from({ length: n }, (_, i) => pin(`o:${deneme}-${i}`, pt(rastgele() * k, rastgele() * k), rastgele() < oran ? TIK : {}));
      const temel = ayir(girdi);
      temelCakisma += cakismalar(temel);
      for (const p of temel.pinler) if (p.kuyruk) expect(Math.hypot(p.kuyruk.dx, p.kuyruk.dy)).toBeLessThanOrEqual(HALKA_EN_COK_KAYMA + 0.05);
      for (const p of girdi) if (p.hapRozet === 'tik') expect(temel.pinler.some((x) => x.id === p.id && x.tur === 'kategori')).toBe(true);
      const secili = girdi[Math.floor(rastgele() * n)].id;
      const a = seciliyiAyir(temel, secili);
      secimCakisma += cakismalar(a);
      const s = a.pinler.find((p) => p.id === secili && p.tur === 'kategori');
      if (s) for (const h of a.pinler.filter((p) => p.tur === 'bolge')) secimCakisma += cakisir(kutu(h), kutu(s, true)) ? 1 : 0;
    }
    expect(temelCakisma).toBe(0);
    expect(secimCakisma).toBe(0);
  });
});

describe('#1093 KK4: seçili pinin kutusu (daire + ad hapı) yığın haplarına binmez', () => {
  it('rastgele 1000 dağılım (30 pin, 200 pt kutu, %10 tikli, bir pin seçili): öbürleri tam ayrık; seçili kutu–hap örtüşmesi ≤ 4 pt; hap ≤ 100 pt kayar', () => {
    const rastgele = tohumlu(1093);
    let enDerin = 0;
    let binen = 0;
    for (let deneme = 0; deneme < 1000; deneme += 1) {
      const girdi = Array.from({ length: 30 }, (_, i) => pin(`o:${deneme}-${i}`, pt(rastgele() * 200, rastgele() * 200), rastgele() < 0.1 ? TIK : {}));
      const temel = ayir(girdi);
      expect(cakismalar(temel)).toBe(0);
      const secili = girdi[Math.floor(rastgele() * 30)].id;
      const a = seciliyiAyir(temel, secili);
      expect(cakismalar(a, secili)).toBe(0);
      for (const p of a.pinler) if (p.kuyruk) expect(Math.hypot(p.kuyruk.dx, p.kuyruk.dy)).toBeLessThanOrEqual(HALKA_EN_COK_KAYMA + 0.05);
      const s = a.pinler.find((p) => p.id === secili && p.tur === 'kategori');
      if (!s) continue;
      for (const p of a.pinler) if (p.tur === 'kategori' && p.id !== secili) expect(uzaklik(s, p)).toBeGreaterThanOrEqual(CAKISMA_PX - 0.5);
      for (const h of a.pinler.filter((p) => p.tur === 'bolge')) {
        const d = derinlik(kutu(h), kutu(s, true));
        enDerin = Math.max(enDerin, d);
        if (d > 0.5) binen += 1;
        const once = temel.pinler.find((p) => p.id === h.id);
        if (once) expect(uzaklik(h, once)).toBeLessThanOrEqual(100 + 1e-6);
      }
    }
    expect(enDerin).toBeLessThanOrEqual(SECILI_HAP_ORTUSME_EN_COK);
    // Ölçüm: bu tohumda seçili kutu hiçbir hapa binmiyor (sınır 4 pt yalnız yer hiç yoksa).
    expect(binen).toBe(0);
  });

  it('yoğun ve çok tikli dağılım (inceleme: 5–44 pin, 20–220 pt kutu, %40 tikli; 1000 dağılım, bir pin seçili): çakışma 0, seçili kutu–hap ≤ 4 pt, hap ≤ 100 pt; kayma ≤ 52 pt (52 pt içine sığmayan kalabalıkta en çok 104 pt, ölçülür)', () => {
    const rastgele = tohumlu(7);
    let enDerin = 0;
    let uzunKayma = 0;
    let enUzun = 0;
    let seciliYakin = 0;
    for (let deneme = 0; deneme < 1000; deneme += 1) {
      const n = 5 + Math.floor(rastgele() * 40);
      const k = 20 + rastgele() * 200;
      const girdi = Array.from({ length: n }, (_, i) => pin(`o:${deneme}-${i}`, pt(rastgele() * k, rastgele() * k), rastgele() < 0.4 ? TIK : {}));
      const temel = ayir(girdi);
      expect(cakismalar(temel)).toBe(0);
      const secili = girdi[Math.floor(rastgele() * n)].id;
      const a = seciliyiAyir(temel, secili);
      expect(cakismalar(a, secili)).toBe(0);
      let uzun = false;
      for (const p of [...temel.pinler, ...a.pinler]) {
        if (!p.kuyruk) continue;
        const u = Math.hypot(p.kuyruk.dx, p.kuyruk.dy);
        enUzun = Math.max(enUzun, u);
        if (u > HALKA_EN_COK_KAYMA + 0.05) uzun = true;
      }
      if (uzun) uzunKayma += 1;
      const s = a.pinler.find((p) => p.id === secili && p.tur === 'kategori');
      if (!s) continue;
      if (a.pinler.some((p) => p.tur === 'kategori' && p.id !== secili && uzaklik(s, p) < CAKISMA_PX - 0.5)) seciliYakin += 1;
      for (const h of a.pinler.filter((p) => p.tur === 'bolge')) {
        enDerin = Math.max(enDerin, derinlik(kutu(h), kutu(s, true)));
        const once = temel.pinler.find((p) => p.id === h.id);
        if (once) expect(uzaklik(h, once)).toBeLessThanOrEqual(100 + 1e-6);
      }
    }
    expect(enDerin).toBeLessThanOrEqual(SECILI_HAP_ORTUSME_EN_COK);
    // Ölçüm (bu tohum): 52 pt içinde boş yer hiç olmayan kalabalıkta (ör. 20 pt kutuda 17 tikli + hap) pinler üst üste binmesin diye
    // ızgara büyür; 1000 dağılımda 19, en çok 79 pt. Yığından çıkan seçili pin yer yoksa komşusuna 26 pt'den yakın kalabilir (26 / 1000).
    expect(uzunKayma).toBeLessThanOrEqual(30);
    expect(enUzun).toBeLessThanOrEqual(4 * HALKA_ADIM);
    expect(seciliYakin).toBeLessThanOrEqual(40);
  });
});
