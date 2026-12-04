// #1093 (#1057 takibi; UX önerileri kanvası `Harita_v39_Kart`): kalabalık tikli pinler halkada, seçili kutu yığın hapına binmez.
// KK1: 2–7 tikli pin aynı yere ya da 26 pt'den yakına düşerse merkez + 26 pt halka (6 konum). KK2: 8 ve üstünde 52 pt'lik 2. kat;
// tikliler hapa girmez. KK3: Ürün'ün 5 pinlik örneği ve %50 / %100 tikli rastgele dağılım. KK4: seçili kutu haplara binmez (hap
// ≤ 100 pt kayar; olmazsa en çok 4 pt). İnceleme (PR #1099): kuyruk her açıda pine ulaşır; kayma kodda en çok 104 pt; yığında
// olmayan seçili pin kaymaz. Konumlar uydurmadır; rastgele testler sabit tohumlu.
import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { v37KategoriPini } from '@/components/harita/cekirdek/pinler';
import { PinIcerigi } from '@/components/harita/PinIcerigi';
import { BOLGE_KUME_YUKSEKLIK, bolgeKumeGenisligi, KATEGORI_PIN, kategoriSeciliKutusu, kuyrukGeometrisi, KUYRUK_CIZGI } from '@/components/harita/geo';
import type { HaritaPini, Konum } from '@/components/harita/tipler';
import { CAKISMA_PX, HALKA_ADIM, HALKA_EN_COK_KAYMA, KAYMA_EN_COK, pinleriAyristir, SECILI_HAP_ORTUSME_EN_COK, seciliyiAyir, type Ayrisma } from '@/features/yerler/haritaV39';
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
/** Seçili pin seçimden önce bir yığında mıydı? Yığında değilse seçimde kaymaz (#1093, Ürün kararı). */
const yigindaMi = (a: Ayrisma, id: string) => [...a.uyeler.values()].some((u) => u.some((p) => p.id === id));
/** Yığında olmayan seçili pin seçimde yerinde kalır: konumu ve kuyruğu seçim öncesiyle aynı. */
function yerindeKalir(temel: Ayrisma, a: Ayrisma, id: string) {
  const once = temel.pinler.find((p) => p.id === id && p.tur === 'kategori')!;
  const sonra = a.pinler.find((p) => p.id === id && p.tur === 'kategori')!;
  expect(sonra.konum).toEqual(once.konum);
  expect(a.pinler.find((p) => p.id === `k:${id}`)?.kuyruk).toEqual(temel.pinler.find((p) => p.id === `k:${id}`)?.kuyruk);
}
/** Görünen tikli pinlerin, gerçek konumlarının ortasına uzaklıkları (pt). */
function ortayaUzakliklar(girdi: HaritaPini[], a: Ayrisma): number[] {
  const orta = girdi.reduce((t, p) => ({ x: t.x + ekran(p).x / girdi.length, y: t.y + ekran(p).y / girdi.length }), { x: 0, y: 0 });
  return girdi.map((g) => {
    const p = a.pinler.find((x) => x.id === g.id && x.tur === 'kategori')!;
    return Math.hypot(ekran(p).x - orta.x, ekran(p).y - orta.y);
  });
}

/**
 * #1101: yığından çıkan seçili pin için 52 pt içinde (yerinde; 13 / 26 / 39 / 52 pt'de 16 yön) seçimden önceki komşulardan ≥ 26 pt
 * uzak, seçili kutusu kendi yığın hapı dışındaki hiçbir hapa binmeyen bir aday var mı? (Kendi hapı seçimde kayar.)
 */
function yakindaUygunYerVar(temel: Ayrisma, a: Ayrisma, secili: string): boolean {
  const kendiHapi = [...temel.uyeler.entries()].find(([, u]) => u.some((p) => p.id === secili))![0];
  const s = a.pinler.find((p) => p.id === secili && p.tur === 'kategori')!;
  const g = ekran(a.pinler.find((p) => p.id === `k:${secili}`)!);
  const komsular = temel.pinler.filter((p) => p.tur === 'kategori' && p.id !== secili).map(ekran);
  const haplar = temel.pinler.filter((p) => p.tur === 'bolge' && p.id !== kendiHapi).map((p) => kutu(p));
  const sk = kategoriSeciliKutusu(s);
  const yonler = [180, 0, 270, 90, 225, 315, 135, 45, 202.5, 337.5, 157.5, 22.5, 247.5, 292.5, 112.5, 67.5];
  const adaylar = [{ x: 0, y: 0 }, ...[13, 26, 39, 52].flatMap((r) => yonler.map((aci) => ({ x: r * Math.cos((aci * Math.PI) / 180), y: r * Math.sin((aci * Math.PI) / 180) })))];
  return adaylar.some((o) => {
    const n = { x: g.x + o.x, y: g.y + o.y };
    const sKutu = { x1: n.x - sk.sol, y1: n.y - sk.yari, x2: n.x + sk.sag, y2: n.y + sk.yari };
    return komsular.every((m) => Math.hypot(m.x - n.x, m.y - n.y) >= CAKISMA_PX + 0.5) && !haplar.some((h) => cakisir(h, sKutu));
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
  it('rastgele 1000 dağılım (30 pin, 200 pt kutu, %10 tikli, bir pin seçili): öbürleri tam ayrık; yığından çıkan seçili kutu–hap örtüşmesi ≤ 4 pt; yığında olmayan seçili pin kaymaz (binmesi ayrı sayılır); hap ≤ 100 pt kayar', () => {
    const rastgele = tohumlu(1093);
    let enDerin = 0;
    let binen = 0;
    let yerindeBinen = 0;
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
      const yigindan = yigindaMi(temel, secili);
      if (!yigindan) yerindeKalir(temel, a, secili);
      for (const p of a.pinler) if (p.tur === 'kategori' && p.id !== secili) expect(uzaklik(s, p)).toBeGreaterThanOrEqual(CAKISMA_PX - 0.5);
      for (const h of a.pinler.filter((p) => p.tur === 'bolge')) {
        const d = derinlik(kutu(h), kutu(s, true));
        if (yigindan) enDerin = Math.max(enDerin, d);
        else if (d > SECILI_HAP_ORTUSME_EN_COK) yerindeBinen += 1;
        if (d > 0.5) binen += 1;
        const once = temel.pinler.find((p) => p.id === h.id);
        if (once) expect(uzaklik(h, once)).toBeLessThanOrEqual(100 + 1e-6);
      }
    }
    expect(enDerin).toBeLessThanOrEqual(SECILI_HAP_ORTUSME_EN_COK);
    // Ölçüm: bu tohumda seçili kutu hiçbir hapa binmiyor (sınır 4 pt yalnız yer hiç yoksa); yerinde kalan seçili pinde de 0.
    expect(binen).toBe(0);
    expect(yerindeBinen).toBe(0);
  });

  it('yoğun ve çok tikli dağılım (inceleme: 5–44 pin, 20–220 pt kutu, %40 tikli; 1000 dağılım, bir pin seçili): çakışma 0, yığından çıkan seçili kutu–hap ≤ 4 pt, yığında olmayan seçili pin kaymaz (binmesi ayrı sayılır), hap ≤ 100 pt; kayma ≤ 52 pt (52 pt içine sığmayan kalabalıkta en çok 104 pt)', () => {
    const rastgele = tohumlu(7);
    let enDerin = 0;
    let yerindeBinen = 0;
    let uzunKayma = 0;
    let seciliUzun = 0;
    let gerekcesizUzun = 0;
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
      const yigindanCikti = yigindaMi(temel, secili);
      let uzun = false;
      for (const p of [...temel.pinler, ...a.pinler]) {
        if (!p.kuyruk) continue;
        const u = Math.hypot(p.kuyruk.dx, p.kuyruk.dy);
        enUzun = Math.max(enUzun, u);
        // #1101: yığından çıkan seçili pinin kayması aşağıda ayrıca denetlenir.
        if (yigindanCikti && p.id === `k:${secili}`) continue;
        if (u > HALKA_EN_COK_KAYMA + 0.05) uzun = true;
      }
      if (uzun) uzunKayma += 1;
      const seciliKuyruk = a.pinler.find((p) => p.id === `k:${secili}`)?.kuyruk;
      if (yigindanCikti && seciliKuyruk && Math.hypot(seciliKuyruk.dx, seciliKuyruk.dy) > HALKA_EN_COK_KAYMA + 0.05) {
        seciliUzun += 1;
        if (yakindaUygunYerVar(temel, a, secili)) gerekcesizUzun += 1;
      }
      const s = a.pinler.find((p) => p.id === secili && p.tur === 'kategori');
      if (!s) continue;
      const yigindan = yigindaMi(temel, secili);
      if (!yigindan) yerindeKalir(temel, a, secili);
      if (a.pinler.some((p) => p.tur === 'kategori' && p.id !== secili && uzaklik(s, p) < CAKISMA_PX - 0.5)) seciliYakin += 1;
      for (const h of a.pinler.filter((p) => p.tur === 'bolge')) {
        const d = derinlik(kutu(h), kutu(s, true));
        if (yigindan) enDerin = Math.max(enDerin, d);
        else if (d > SECILI_HAP_ORTUSME_EN_COK) yerindeBinen += 1;
        const once = temel.pinler.find((p) => p.id === h.id);
        if (once) expect(uzaklik(h, once)).toBeLessThanOrEqual(100 + 1e-6);
      }
    }
    expect(enDerin).toBeLessThanOrEqual(SECILI_HAP_ORTUSME_EN_COK);
    // Ölçüm (bu tohum): 52 pt içinde boş yer hiç olmayan kalabalıkta (ör. 20 pt kutuda 17 tikli + hap) pinler üst üste binmesin diye
    // ızgara büyür; kayma kodda en çok 104 pt (`KAYMA_EN_COK`).
    expect(uzunKayma).toBeLessThanOrEqual(30);
    expect(enUzun).toBeLessThanOrEqual(KAYMA_EN_COK + 0.05);
    // #1101 KK2: yığından çıkan seçili pin komşusuna 26 pt'den yakın kalmaz (eskiden 26 / 1000; şimdi 0). KK1 · KK4: 52 pt'den uzağa
    // (en çok 104 pt) yalnız 52 pt içinde komşulardan ≥ 26 pt uzak, seçili kutusu öbür haplara binmeyen yer yoksa gider.
    expect(seciliYakin).toBeLessThanOrEqual(5);
    expect(seciliUzun).toBeGreaterThan(0);
    expect(gerekcesizUzun).toBe(0);
    expect(yerindeBinen).toBe(0);
  });
});

describe('#1093 inceleme 1: kuyruk her açıda noktadan pin merkezine tek düz çizgi', () => {
  /** Çizginin iki ucu (döndürülmüş, görünümün içinde pt): ortası kutunun ortası, yönü `aci`. */
  function uclar(k: { dx: number; dy: number }) {
    const g = kuyrukGeometrisi(k);
    const o = { x: g.cizgi.x + g.cizgi.en / 2, y: g.cizgi.y + g.cizgi.boy / 2 };
    const v = { x: Math.cos((g.cizgi.aci * Math.PI) / 180), y: Math.sin((g.cizgi.aci * Math.PI) / 180) };
    return { g, a: { x: o.x - (v.x * g.cizgi.en) / 2, y: o.y - (v.y * g.cizgi.en) / 2 }, b: { x: o.x + (v.x * g.cizgi.en) / 2, y: o.y + (v.y * g.cizgi.en) / 2 } };
  }
  /** Çizginin bir ucu noktanın merkezinde, öbürü pin dairesinin içinde (pin merkezinde); iki uç da görünümün içinde. */
  function pineUlasir(k: { dx: number; dy: number }) {
    const { g, a, b } = uclar(k);
    const pinMerkezi = { x: g.nokta.x + k.dx, y: g.nokta.y + k.dy };
    const d = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);
    const [noktada, pinde] = d(a, g.nokta) < d(b, g.nokta) ? [a, b] : [b, a];
    expect(d(noktada, g.nokta)).toBeLessThan(0.05);
    expect(d(pinde, pinMerkezi)).toBeLessThan(0.05);
    expect(d(pinde, pinMerkezi)).toBeLessThan(KATEGORI_PIN.cap / 2);
    for (const u of [a, b]) {
      expect(u.x).toBeGreaterThanOrEqual(-0.05);
      expect(u.x).toBeLessThanOrEqual(g.en + 0.05);
      expect(u.y).toBeGreaterThanOrEqual(-0.05);
      expect(u.y).toBeLessThanOrEqual(g.boy + 0.05);
    }
    expect(g.cizgi.boy).toBe(KUYRUK_CIZGI);
    expect(g.cizgi.en).toBeCloseTo(Math.hypot(k.dx, k.dy), 5);
  }

  it('Ürün ölçümü dx=45, dy=26: çizgi pin merkezine ulaşır (eskiden pinin kenarından ~13 pt önce bitiyordu)', () => {
    pineUlasir({ dx: 45, dy: 26 });
    expect(kuyrukGeometrisi({ dx: 45, dy: 26 }).cizgi.aci).toBeCloseTo(30.02, 1);
  });

  it('halka (1. kat 60°, 2. kat 30° / 60°) ve geniş kaymalar (13–104 pt; 15° ve 22,5° adımla): her açıda pine ulaşır', () => {
    for (const r of [13, 26, 39, 52, 78, 104]) for (let i = 0; i < 24; i += 1) pineUlasir({ dx: r * Math.cos((i * 15 * Math.PI) / 180), dy: r * Math.sin((i * 15 * Math.PI) / 180) });
    for (let i = 0; i < 16; i += 1) pineUlasir({ dx: 39 * Math.cos((i * 22.5 * Math.PI) / 180), dy: 39 * Math.sin((i * 22.5 * Math.PI) / 180) });
    // Gerçek yerleşim: aynı noktadaki 19 tikli pin (merkez + 26 pt'de 6 + 52 pt'de 12): her kuyruk pine ulaşır.
    const a = ayir(Array.from({ length: 19 }, (_, i) => pin(`t${i}`, pt(100, 100), TIK)));
    const kuyruklar = a.pinler.filter((p) => p.tur === 'kuyruk');
    expect(kuyruklar).toHaveLength(18);
    expect(kuyruklar.filter((p) => p.kuyruk!.dx !== 0 && p.kuyruk!.dy !== 0).length).toBe(12);
    for (const p of kuyruklar) pineUlasir(p.kuyruk!);
  });

  it('yatay kuyruk eskisiyle aynı (kanvas `Harita_v39_Kart`, döndürme yok); çaprazda aynı 1,5 pt çizgi açıyla döner', () => {
    expect(kuyrukGeometrisi({ dx: 26, dy: 0 }).cizgi).toEqual({ x: 5, y: 4.25, en: 26, boy: 1.5, aci: 0 });
    expect(kuyrukGeometrisi({ dx: -26, dy: 0 }).cizgi).toEqual({ x: 5, y: 4.25, en: 26, boy: 1.5, aci: 0 });
    expect(kuyrukGeometrisi({ dx: 0, dy: -26 }).cizgi.aci).toBe(90);
    const yatay = render(<PinIcerigi pin={{ id: 'k:o:a', tur: 'kuyruk', konum: pt(0), renk: '#2B3245', kuyruk: { dx: 26, dy: 0 } }} />);
    expect(StyleSheet.flatten(yatay.getByTestId('pin-kuyruk-cizgi').props.style).transform).toBeUndefined();
    const capraz = render(<PinIcerigi pin={{ id: 'k:o:a', tur: 'kuyruk', konum: pt(0), renk: '#2B3245', kuyruk: { dx: -13, dy: 22.52 } }} />);
    const stil = StyleSheet.flatten(capraz.getByTestId('pin-kuyruk-cizgi').props.style);
    expect(stil).toEqual(expect.objectContaining({ height: 1.5, backgroundColor: '#2B3245', opacity: 0.6 }));
    expect(stil.width).toBeCloseTo(26, 1);
    expect(stil.transform).toEqual([{ rotate: `${kuyrukGeometrisi({ dx: -13, dy: 22.52 }).cizgi.aci}deg` }]);
    // #1118 KK3: kutu her yanda halka kadar (5 pt) pay bırakır.
    const kutu = StyleSheet.flatten(capraz.getByTestId('pin-kuyruk').props.style) as { width: number; height: number };
    expect(kutu.width).toBeCloseTo(23, 5);
    expect(kutu.height).toBeCloseTo(32.52, 5);
  });
});

describe('#1093 inceleme 2: kayma kodda en çok 104 pt (4 × 26)', () => {
  it('aynı noktada 80 tikli pin (104 pt içine sığmaz, birleşecek grup yok): hiçbir kayma 104 pt\'yi aşmaz; kalanlar gerçek konumda üst üste, hiçbiri gizlenmez', () => {
    expect(KAYMA_EN_COK).toBe(104);
    const girdi = Array.from({ length: 80 }, (_, i) => pin(`t${String(i).padStart(2, '0')}`, pt(100, 100), TIK));
    const a = ayir(girdi);
    expect(a.pinler.filter((p) => p.tur === 'kategori')).toHaveLength(80);
    expect(a.pinler.some((p) => p.tur === 'bolge')).toBe(false);
    const kaymalar = a.pinler.filter((p) => p.kuyruk).map((p) => Math.hypot(p.kuyruk!.dx, p.kuyruk!.dy));
    expect(Math.max(...kaymalar)).toBeGreaterThan(HALKA_EN_COK_KAYMA + 1);
    expect(Math.max(...kaymalar)).toBeLessThanOrEqual(KAYMA_EN_COK + 0.05);
    // Kayanlar birbirinden ≥ 26 pt; yer bulamayanlar gerçek konumda (kuyruksuz) kalır.
    const kayan = a.pinler.filter((p) => p.tur === 'kategori' && a.pinler.some((k) => k.id === `k:${p.id}`));
    for (let i = 0; i < kayan.length; i += 1) for (let j = i + 1; j < kayan.length; j += 1) expect(uzaklik(kayan[i], kayan[j])).toBeGreaterThanOrEqual(CAKISMA_PX - 0.5);
    const yerinde = a.pinler.filter((p) => p.tur === 'kategori' && !kayan.includes(p));
    expect(yerinde.length).toBeGreaterThan(1);
    for (const p of yerinde) expect(ekran(p)).toEqual({ x: 100, y: 100 });
  });
});

describe('#1093 inceleme 3: yığında olmayan seçili pin kaymaz (parmağın altında kalır)', () => {
  it('seçili kutunun ad hapı yığın hapına biniyor: seçili pin yerinde, kuyruk yok; yalnız hap ≤ 100 pt kayar', () => {
    const yigin = Array.from({ length: 5 }, (_, i) => pin(`o:y${i}`, pt(100 + (i % 3), 100 + (i % 2))));
    const tek = pin('o:s', pt(100 - 70, 100));
    const temel = ayir([...yigin, tek]);
    const hap = temel.pinler.find((p) => p.tur === 'bolge')!;
    const s = temel.pinler.find((p) => p.id === 'o:s')!;
    expect(yigindaMi(temel, 'o:s')).toBe(false);
    expect(cakisir(kutu(hap), kutu(s))).toBe(false);
    expect(cakisir(kutu(hap), kutu(s, true))).toBe(true);
    const a = seciliyiAyir(temel, 'o:s');
    yerindeKalir(temel, a, 'o:s');
    expect(a.pinler.some((p) => p.id === 'k:o:s')).toBe(false);
    const yeniHap = a.pinler.find((p) => p.id === hap.id)!;
    expect(uzaklik(yeniHap, hap)).toBeGreaterThan(0);
    expect(uzaklik(yeniHap, hap)).toBeLessThanOrEqual(100 + 1e-6);
    expect(derinlik(kutu(yeniHap), kutu(a.pinler.find((p) => p.id === 'o:s' && p.tur === 'kategori')!, true))).toBe(0);
  });

  it('rastgele 1000 dağılım (40–80 pin, 150–250 pt kutu, %10 tikli; seçili hep yığın dışından): seçili pin hiç kaymaz; hap ≤ 100 pt; seçili kutu–hap > 4 pt örtüşme ayrı sayılır', () => {
    // Bu tohumda eski kod (hap yer bulamayınca seçili pin kuyrukla kayıyordu) 3 dağılımda seçili pini parmağın altından çekiyordu.
    const rastgele = tohumlu(11);
    let toplam = 0;
    let yerindeBinen = 0;
    for (let deneme = 0; deneme < 1000; deneme += 1) {
      const n = 40 + Math.floor(rastgele() * 40);
      const k = 150 + rastgele() * 100;
      const girdi = Array.from({ length: n }, (_, i) => pin(`o:${deneme}-${i}`, pt(rastgele() * k, rastgele() * k), rastgele() < 0.1 ? TIK : {}));
      const temel = ayir(girdi);
      const disarida = girdi.filter((p) => !yigindaMi(temel, p.id));
      if (!disarida.length || !temel.uyeler.size) continue;
      const secili = disarida[Math.floor(rastgele() * disarida.length)].id;
      toplam += 1;
      const a = seciliyiAyir(temel, secili);
      yerindeKalir(temel, a, secili);
      expect(cakismalar(a, secili)).toBe(0);
      const s = a.pinler.find((p) => p.id === secili && p.tur === 'kategori')!;
      for (const h of a.pinler.filter((p) => p.tur === 'bolge')) {
        if (derinlik(kutu(h), kutu(s, true)) > SECILI_HAP_ORTUSME_EN_COK) yerindeBinen += 1;
        const once = temel.pinler.find((p) => p.id === h.id);
        if (once) expect(uzaklik(h, once)).toBeLessThanOrEqual(100 + 1e-6);
      }
    }
    expect(toplam).toBeGreaterThan(990);
    // Ölçüm (bu tohum): 1000 dağılımın 3'ünde hap 100 pt içinde yer bulamıyor ve seçili kutunun altında kalıyor (seçili pin en üstte;
    // Ürün kararı: KK4'ün 4 pt sınırı yalnız bu durumda gevşer). Eski kodda bu 3 dağılımda seçili pin kuyrukla kayıyordu.
    expect(yerindeBinen).toBe(3);
  });

  it('yığından çıkan seçili pinin 26 pt kuyruklu çıkışı kalır', () => {
    const yigin = Array.from({ length: 5 }, (_, i) => pin(`o:y${i}`, pt(100 + (i % 3), 100 + (i % 2))));
    const temel = ayir(yigin);
    expect(yigindaMi(temel, 'o:y0')).toBe(true);
    const a = seciliyiAyir(temel, 'o:y0');
    const k = a.pinler.find((p) => p.id === 'k:o:y0')!.kuyruk!;
    expect(Math.hypot(k.dx, k.dy)).toBeCloseTo(HALKA_ADIM, 1);
  });
});
