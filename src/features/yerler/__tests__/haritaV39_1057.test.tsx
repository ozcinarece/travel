// #1057 Harita v39 (UX önerileri kanvası r50 `Harita_v39_Kart`, not `nKur39` HARİTA; Ece canlı, 3 Aralık 11:55): saf kurallar.
// KK1: çakışan pinler yana ayrılır (gerçek konumda 6 pt nokta + ince çizgi, en çok 26 pt; üçlü ve dörtlü yelpaze; yalnız dörtten
// kalabalık bölge hapı), ölçek yalnız zoom değişince değişir (kaydırmada titreme yok). D2: yelpaze komşuya binmez (gruplar birleşir),
// hap kutusu da engel, seçili pin yığından çıkınca hapın altında kalmaz. D3: seçim yığını yeniden dağıtmaz. D1: kuyruk yalnız
// nokta + çizgi kutusu kadar, dokunuşu sahibi pine gider. KK3: kartın gezilme süresi. Yer adları ve konumlar uydurmadır.
import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { otelPini, pinTuru, v24OtelPini, v37KategoriPini } from '@/components/harita/cekirdek/pinler';
import { BOLGE_KUME_YUKSEKLIK, bolgeHesapla, bolgeKumeGenisligi, enYakinPin, gizliEtiketler, isaretciImzasi, KATEGORI_PIN, kategoriSeciliKutusu, kuyrukSahibi, kuyrukSahibiId, pinZ, v18Capasi } from '@/components/harita/geo';
import { dokunusuIletir } from '@/components/harita/isaretciler';
import { PinIcerigi } from '@/components/harita/PinIcerigi';
import type { HaritaPini, Konum } from '@/components/harita/tipler';
import { AYRISMA_KAYMA, ayrismaOlcegi, CAKISMA_PX, gezmeSuresiMetni, pinleriAyristir, seciliyiAyir, type Ayrisma } from '@/features/yerler/haritaV39';
import { t } from '@/i18n';
import { haritaV37, haritaV39 } from '@/theme';

/** Ölçek: 1 boylam derecesi = 10 000 pt (≈ zoom 15 bir telefonda). Enlem 0'da (cos = 1) pt hesabı kolay. */
const OLCEK = 10_000;
const pt = (dx: number, dy = 0): Konum => ({ lat: -dy / OLCEK, lng: dx / OLCEK });
const pin = (id: string, k: Konum, ek: Partial<HaritaPini> = {}): HaritaPini => ({
  ...v37KategoriPini({ id, konum: k, ad: `Yer ${id}`, renk: haritaV37.carsi, glif: 'carsi', erisim: `Yer ${id}`, z: 990 }),
  ...ek,
});
const ekran = (p: HaritaPini) => ({ x: p.konum.lng * OLCEK, y: -p.konum.lat * OLCEK });
const ayir = (pinler: HaritaPini[], ek: { yiginAdi?: (ids: readonly string[]) => string } = {}) => pinleriAyristir({ pinler, olcek: OLCEK, yiginAdi: ek.yiginAdi ?? (() => 'Merkez') });
const bul = (pinler: HaritaPini[], id: string) => pinler.find((p) => p.id === id)!;
const uzaklik = (a: HaritaPini, b: HaritaPini) => Math.hypot(ekran(a).x - ekran(b).x, ekran(a).y - ekran(b).y);
type Kutu = { x1: number; y1: number; x2: number; y2: number };
const cakisir = (a: Kutu, b: Kutu) => a.x1 < b.x2 - 0.5 && a.x2 > b.x1 + 0.5 && a.y1 < b.y2 - 0.5 && a.y2 > b.y1 + 0.5;
/** Haritadaki bir öğenin ekran kutusu: pin dairesi, seçili pin (daire + ad hapı) ya da yığın hapı. */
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
/**
 * Çakışma denetimi: kategori pinleri (seçili dahil) birbirinden ≥ 26 pt, hiçbir pin ya da hap başka bir hapa binmez; seçili kutu
 * hapa binmez.
 */
function cakismaYok(a: Ayrisma, secili: string | null = null) {
  const yerler = a.pinler.filter((p) => p.tur === 'kategori');
  const haplar = a.pinler.filter((p) => p.tur === 'bolge');
  for (let i = 0; i < yerler.length; i += 1) for (let j = i + 1; j < yerler.length; j += 1) expect(uzaklik(yerler[i], yerler[j])).toBeGreaterThanOrEqual(CAKISMA_PX - 0.5);
  for (const h of haplar) {
    for (const p of yerler) expect(cakisir(kutu(h), kutu(p))).toBe(false);
    for (const g of haplar) if (g !== h) expect(cakisir(kutu(h), kutu(g))).toBe(false);
    const s = secili ? a.pinler.find((p) => p.id === secili) : null;
    if (s) expect(cakisir(kutu(h), kutu(s, true))).toBe(false);
  }
}

/** Seçili pinin kuralları (komşulara ≥ 26 pt, seçili kutu hapa binmez) bozuluyor mu; komşuya 23 pt'den yakınsa test hemen düşer. */
function seciliIhlali(a: Ayrisma, secili: string): boolean {
  const s = a.pinler.find((p) => p.id === secili && p.tur === 'kategori');
  if (!s) return false;
  const komsular = a.pinler.filter((p) => p.tur === 'kategori' && p.id !== secili);
  for (const p of komsular) expect(uzaklik(s, p)).toBeGreaterThanOrEqual(23);
  const haplar = a.pinler.filter((p) => p.tur === 'bolge');
  return komsular.some((p) => uzaklik(s, p) < CAKISMA_PX - 0.5) || haplar.some((h) => cakisir(kutu(h), kutu(s)) || cakisir(kutu(h), kutu(s, true)));
}

describe('#1057 KK1: çakışan iki pin yana ayrılır (kanvas: Mengen Aşçısı · Kökez Çarşısı)', () => {
  it('daireleri çakışan iki pin: soldaki 26 pt sola, sağdaki 26 pt sağa; gerçek konumda kuyruk (nokta + çizgi)', () => {
    // Kanvas: Kökez (244, 378) ve Mengen (250, 372) — 8,5 pt.
    const { pinler } = ayir([pin('o:kokez', pt(244, 378)), pin('o:mengen', pt(250, 372)), pin('o:uzak', pt(400, 100))]);
    const kokez = bul(pinler, 'o:kokez');
    const mengen = bul(pinler, 'o:mengen');
    expect(ekran(kokez).x).toBeCloseTo(244 - AYRISMA_KAYMA, 6);
    expect(ekran(kokez).y).toBeCloseTo(378, 6);
    expect(ekran(mengen).x).toBeCloseTo(250 + AYRISMA_KAYMA, 6);
    expect(ekran(mengen).y).toBeCloseTo(372, 6);
    expect(bul(pinler, 'k:o:kokez')).toEqual(expect.objectContaining({ tur: 'kuyruk', konum: pt(244, 378), kuyruk: { dx: -26, dy: 0 }, renk: haritaV39.kuyruk }));
    expect(bul(pinler, 'k:o:mengen')).toEqual(expect.objectContaining({ tur: 'kuyruk', konum: pt(250, 372), kuyruk: { dx: 26, dy: 0 } }));
    expect(bul(pinler, 'o:uzak').konum).toEqual(pt(400, 100));
    expect(pinler.some((p) => p.id === 'k:o:uzak')).toBe(false);
  });

  it('çakışmayan pinler (26 pt ve uzak) yerinde kalır; sonuç aynı sırada ve kuyruksuz', () => {
    const girdi = [pin('o:a', pt(0)), pin('o:b', pt(26)), pin('o:c', pt(80))];
    expect(ayir(girdi).pinler).toEqual(girdi);
  });

  it('üçlü ve dörtlü grup yelpaze gibi açılır (sol · üst · [alt] · sağ); hiçbir çift üst üste binmez; kayma 26 pt', () => {
    for (const n of [3, 4]) {
      const girdi = Array.from({ length: n }, (_, i) => pin(`o:p${i}`, pt(100 + i * 3, 100 + (i % 2) * 2)));
      const a = ayir(girdi);
      expect(a.yiginlar.size).toBe(0);
      cakismaYok(a);
      const kaymalar = girdi.map((p) => bul(a.pinler, `k:${p.id}`).kuyruk!);
      for (const k of kaymalar) expect(Math.hypot(k.dx, k.dy)).toBeCloseTo(AYRISMA_KAYMA, 6);
      expect(kaymalar[0]).toEqual({ dx: -26, dy: 0 });
      expect(kaymalar[n - 1]).toEqual({ dx: 26, dy: 0 });
      expect(kaymalar.some((k) => k.dy === -26)).toBe(true);
      if (n === 4) expect(kaymalar.some((k) => k.dy === 26)).toBe(true);
    }
  });

  it('çok kalabalık (dörtten fazla) grup v32 bölge hapına döner ("Merkez · 6"); hap yakınlaşılacak konumları taşır', () => {
    const girdi = Array.from({ length: 6 }, (_, i) => pin(`o:p${i}`, pt(200 + i * 2, 200)));
    const { pinler, yiginlar } = ayir(girdi, { yiginAdi: (ids) => (ids.length === 6 ? 'Merkez' : '?') });
    expect(pinler.filter((p) => p.tur === 'kategori')).toHaveLength(0);
    const hap = pinler.find((p) => p.id.startsWith('y:'))!;
    expect(hap).toEqual(expect.objectContaining({ tur: 'bolge', etiket: '6', hapMetin: 'Merkez', erisim: t('kesfet.v32.kumeEtiket', { ad: 'Merkez', n: 6 }) }));
    expect(yiginlar.get(hap.id)).toHaveLength(6);
    const adsiz = ayir(girdi, { yiginAdi: () => '' }).pinler.find((p) => p.id.startsWith('y:'))!;
    expect(adsiz.erisim).toBe(t('kesfet.v18.kumeEtiket', { n: 6 }));
  });

  it('bu ekranda eklenen (tikli) pin yığına girmez; kendi yerinde (ya da kuyruklu) görünür, hap ona binmez', () => {
    const girdi = Array.from({ length: 7 }, (_, i) => pin(`o:p${i}`, pt(200 + i * 2, 200), i === 6 ? { hapRozet: 'tik' } : {}));
    const a = ayir(girdi);
    expect(a.pinler.filter((p) => p.tur === 'kategori').map((p) => p.id)).toEqual(['o:p6']);
    expect(a.pinler.find((p) => p.id.startsWith('y:'))!.etiket).toBe('6');
    cakismaYok(a);
  });

  it('yalnız kategori pinleri ayrışır: otel, Google yeri ve bölge kümesi aynı konumda olsa da yerinde', () => {
    const otel = v24OtelPini('otel', pt(100), 'hap');
    const ev = otelPini('ev', pt(101));
    const { pinler } = ayir([otel, ev, pin('o:a', pt(102))]);
    expect(bul(pinler, 'otel')).toBe(otel);
    expect(bul(pinler, 'ev')).toBe(ev);
    expect(bul(pinler, 'o:a').konum).toEqual(pt(102));
  });

  it('ölçek yoksa (bölge gelmedi) ayrışma yok', () => {
    const girdi = [pin('o:a', pt(0)), pin('o:b', pt(1))];
    expect(pinleriAyristir({ pinler: girdi, olcek: null, yiginAdi: () => '' }).pinler).toEqual(girdi);
  });
});

describe('#1057 D2: hiçbir zoomda iki pin üst üste binmez (hap ve seçili kutu dahil)', () => {
  it('(b) yelpaze komşuya biniyorsa grup o komşuyla birleşip yeniden açılır (A–B 10 pt, C B\'den 40 pt sağda)', () => {
    const a = ayir([pin('o:a', pt(100)), pin('o:b', pt(110)), pin('o:c', pt(150))]);
    expect(a.yiginlar.size).toBe(0);
    expect(a.pinler.filter((p) => p.tur === 'kategori')).toHaveLength(3);
    cakismaYok(a);
  });

  it('(d) 2\'li grup komşuya değince hapa dönmez (yalnız dörtten kalabalık hap olur)', () => {
    const a = ayir([pin('o:a', pt(100)), pin('o:b', pt(105)), pin('o:c', pt(140))]);
    expect(a.pinler.some((p) => p.tur === 'bolge')).toBe(false);
    cakismaYok(a);
  });

  it('(c) hap kutusu (~70 pt) da engel: hapın kenarına düşen tek pin hapa katılır ya da hap ondan kaçar', () => {
    const kalabalik = Array.from({ length: 5 }, (_, i) => pin(`o:k${i}`, pt(200 + i * 2, 200)));
    const a = ayir([...kalabalik, pin('o:kenar', pt(240, 200))]);
    cakismaYok(a);
  });

  it('(a) seçili pin yığından çıkınca hapın altında kalmaz (5 pin 4 pt aralıklı, ortadaki seçili): 26 pt kuyrukla çıkar', () => {
    const girdi = Array.from({ length: 5 }, (_, i) => pin(`o:p${i}`, pt(200 + i * 4, 200)));
    const temel = ayir(girdi);
    expect(temel.pinler.filter((p) => p.tur === 'kategori')).toHaveLength(0);
    const a = seciliyiAyir(temel, 'o:p2');
    const secili = bul(a.pinler, 'o:p2');
    expect(bul(a.pinler, 'k:o:p2').kuyruk).toEqual({ dx: 0, dy: -26 });
    expect(a.pinler.find((p) => p.tur === 'bolge')!.etiket).toBe('4');
    cakismaYok(a, secili.id);
  });

  it('D3: seçim yığını yeniden dağıtmaz — seçilen pin yığında değilse aynı sonuç; yığındaysa yalnız o çıkar, gerisi ve hap kimliği aynı', () => {
    const girdi = [...Array.from({ length: 6 }, (_, i) => pin(`o:p${i}`, pt(200 + i * 2, 200))), pin('o:a', pt(0)), pin('o:b', pt(8))];
    const temel = ayir(girdi);
    expect(seciliyiAyir(temel, 'o:a')).toBe(temel);
    expect(seciliyiAyir(temel, null)).toBe(temel);
    const a = seciliyiAyir(temel, 'o:p3');
    const hapId = temel.pinler.find((p) => p.tur === 'bolge')!.id;
    expect(a.pinler.find((p) => p.tur === 'bolge')!.id).toBe(hapId);
    for (const id of ['o:a', 'o:b', 'k:o:a', 'k:o:b']) expect(bul(a.pinler, id)).toBe(bul(temel.pinler, id));
    expect(a.yiginlar.get(hapId)).toHaveLength(5);
  });

  it('tikli pin olan kalabalıkta çökmez (yelpaze tikli pine çarpınca grup adı birleşim-bul kökü): hepsi ayrık, tikliler hapa girmez', () => {
    // Ürün (PR #1074): `abcca5c3`'te `localeCompare` undefined ile çöküyordu.
    const girdi = [
      pin('o:0', pt(54, 50)),
      pin('o:2', pt(69, 89)),
      pin('o:3', pt(64, 52), { hapRozet: 'tik' }),
      pin('o:4', pt(85, 112), { hapRozet: 'tik' }),
      pin('o:5', pt(118, 22)),
      pin('o:8', pt(18, 59)),
      pin('o:10', pt(79, 102)),
    ];
    const a = ayir(girdi);
    cakismaYok(a);
    for (const id of ['o:3', 'o:4']) expect(a.pinler.some((p) => p.id === id && p.tur === 'kategori')).toBe(true);
    for (const p of girdi) cakismaYok(seciliyiAyir(a, p.id), p.id);
  });

  it('seçili pin yığından çıkınca komşuya binmez (yukarısı dolu: o:9 26 pt yukarı-solda; eskiden 16,6 pt)', () => {
    // Ürün (PR #1074): seçili o:10 yukarı çıkıp (77, 40)'a düşüyor, komşu o:9 (70, 25).
    const yigin = [71, 74, 80, 83].map((x, i) => pin(`o:p${i}`, pt(x, 66)));
    const temel = ayir([...yigin, pin('o:10', pt(77, 66)), pin('o:9', pt(70, 25))]);
    expect(temel.pinler.find((p) => p.tur === 'bolge')!.etiket).toBe('5');
    const a = seciliyiAyir(temel, 'o:10');
    expect(uzaklik(bul(a.pinler, 'o:10'), bul(a.pinler, 'o:9'))).toBeGreaterThanOrEqual(CAKISMA_PX);
    expect(Math.hypot(bul(a.pinler, 'k:o:10').kuyruk!.dx, bul(a.pinler, 'k:o:10').kuyruk!.dy)).toBeLessThanOrEqual(AYRISMA_KAYMA + 1e-6);
    cakismaYok(a, 'o:10');
  });

  it('çok sık dağılım (26 pt içinde hiç boş yer yok; D3: komşular kaymaz): seçili pin yığından çıkınca komşularına ≥ 24 pt, öbür kurallar tam', () => {
    // İnceleme örneği (k60, seçili o:1218-9); ✓ tikli.
    const veri: [number, number, boolean][] = [
      [15.7, 12, true],
      [24.2, 1.8, true],
      [51.2, 54.5, true],
      [41.2, 27.8, true],
      [16, 22.8, false],
      [7.6, 17.5, false],
      [2.9, 11.2, true],
      [39.2, 43.8, true],
      [5.9, 38.3, false],
      [18.5, 30.2, false],
    ];
    const girdi = veri.map(([x, y, tik], i) => pin(`o:${i}`, pt(x, y), tik ? { hapRozet: 'tik' } : {}));
    const temel = ayir(girdi);
    cakismaYok(temel);
    const a = seciliyiAyir(temel, 'o:9');
    const secili = bul(a.pinler, 'o:9');
    const komsular = a.pinler.filter((p) => p.tur === 'kategori' && p.id !== 'o:9');
    // Beklenti: 26 pt'lik kural burada sağlanamıyor (yer yok); seçili pin en az binen yere gider — her komşuya ≥ 24 pt.
    for (const p of komsular) expect(uzaklik(secili, p)).toBeGreaterThanOrEqual(24);
    // Seçili olmayan pinler arası, haplar ve seçili kutu–hap kuralları tam.
    for (let i = 0; i < komsular.length; i += 1) for (let j = i + 1; j < komsular.length; j += 1) expect(uzaklik(komsular[i], komsular[j])).toBeGreaterThanOrEqual(CAKISMA_PX - 0.5);
    for (const h of a.pinler.filter((p) => p.tur === 'bolge')) {
      for (const p of a.pinler.filter((x) => x.tur === 'kategori')) expect(cakisir(kutu(h), kutu(p))).toBe(false);
      expect(cakisir(kutu(h), kutu(secili, true))).toBe(false);
    }
  });

  it('seçimde hap en çok 100 pt kayar (D3: hap yeniden dağıtılmaz)', () => {
    let tohum = 60;
    const rastgele = () => {
      tohum = (tohum * 16807) % 2147483647;
      return tohum / 2147483647;
    };
    for (let deneme = 0; deneme < 300; deneme += 1) {
      const n = 5 + Math.floor(rastgele() * 10);
      const girdi = Array.from({ length: n }, (_, i) => pin(`o:${deneme}-${i}`, pt(rastgele() * 80, rastgele() * 80), rastgele() < 0.2 ? { hapRozet: 'tik' } : {}));
      const temel = ayir(girdi);
      const secili = girdi[Math.floor(rastgele() * n)].id;
      const a = seciliyiAyir(temel, secili);
      for (const h of a.pinler.filter((p) => p.tur === 'bolge')) {
        const once = temel.pinler.find((p) => p.id === h.id);
        if (once) expect(uzaklik(h, once)).toBeLessThanOrEqual(Math.hypot(100, 0) + 1e-6);
      }
    }
  });

  it('rastgele 1000 dağılım (2–14 pin, 120 pt kutu, %20 tikli, her birinde bir pin seçili): çökmez; seçili olmayanlar ≥ 26 pt, hap hiçbir şeye binmez; seçili pin komşuya ≥ 23 pt, kuralı en çok 2 / 1000 dağılımda esner', () => {
    let tohum = 1057;
    const rastgele = () => {
      tohum = (tohum * 16807) % 2147483647;
      return tohum / 2147483647;
    };
    let seciliIhlalleri = 0;
    for (let deneme = 0; deneme < 1000; deneme += 1) {
      const n = 2 + Math.floor(rastgele() * 13);
      const girdi = Array.from({ length: n }, (_, i) => pin(`o:${deneme}-${i}`, pt(rastgele() * 120, rastgele() * 120), rastgele() < 0.2 ? { hapRozet: 'tik' } : {}));
      const temel = ayir(girdi);
      cakismaYok(temel);
      for (const p of temel.pinler) if (p.kuyruk) expect(Math.hypot(p.kuyruk.dx, p.kuyruk.dy)).toBeLessThanOrEqual(AYRISMA_KAYMA + 1e-6);
      const secili = girdi[Math.floor(rastgele() * n)].id;
      const a = seciliyiAyir(temel, secili);
      // Seçili olmayan pinler ve haplar arasında kurallar tam.
      cakismaYok({ ...a, pinler: a.pinler.filter((p) => p.id !== secili) });
      if (seciliIhlali(a, secili)) seciliIhlalleri += 1;
    }
    // Seçili pin: 26 pt içinde hiç boş yer yoksa (D3: komşular kaymaz, hap en çok 100 pt kayar) en az binen yere gider; bu
    // tohumda 1000 dağılımda 1 kez (seçili kutu hapa 1 pt'den az değiyor). Sınır: en çok 2 / 1000, komşuya hiçbir zaman < 23 pt.
    expect(seciliIhlalleri).toBeLessThanOrEqual(2);
  });
});

describe('#1057 KK1: kayma hesabı kaydırma bitince; kaydırmada pin titremez', () => {
  it('ölçek yalnız zoom değişince değişir: aynı zoomda farklı merkez ve küçük ölçüm oynaması aynı ölçek', () => {
    const a = bolgeHesapla({ lat: 40.73, lng: 31.6 }, 0.02, 0.03);
    const b = bolgeHesapla({ lat: 40.75, lng: 31.66 }, 0.0201, 0.03 + 1e-7);
    expect(ayrismaOlcegi(a, 390)).toBe(ayrismaOlcegi(b, 390));
    const yakin = bolgeHesapla({ lat: 40.73, lng: 31.6 }, 0.01, 0.015);
    expect(ayrismaOlcegi(yakin, 390)! / ayrismaOlcegi(a, 390)!).toBeCloseTo(2, 1);
    expect(ayrismaOlcegi(null, 390)).toBeNull();
  });

  it('aynı ölçekte aynı girdi aynı konumlar (kaydırmada yeniden kurulan pin nesnesi değer olarak aynı)', () => {
    const girdi = [pin('o:a', pt(0)), pin('o:b', pt(5))];
    expect(ayir(girdi).pinler).toEqual(ayir(girdi).pinler);
  });
});

describe('#1057 KK1 · D1: kuyruk — görünüm, dokunuş, çakışma, tür', () => {
  const kuyruk: HaritaPini = { id: 'k:o:a', tur: 'kuyruk', konum: pt(0), renk: haritaV39.kuyruk, kuyruk: { dx: 26, dy: 0 } };

  it('görünüm yalnız nokta + çizgi kutusu (32 × 6 pt; çevrede dokunuş yutmaz): 6 pt nokta çapada, pine uzanan 1,5 pt çizgi %60', () => {
    const r = render(<PinIcerigi pin={kuyruk} />);
    expect(StyleSheet.flatten(r.getByTestId('pin-kuyruk').props.style)).toEqual(expect.objectContaining({ width: 32, height: 6 }));
    expect(StyleSheet.flatten(r.getByTestId('pin-kuyruk-nokta').props.style)).toEqual(expect.objectContaining({ width: 6, height: 6, borderRadius: 3, backgroundColor: '#2B3245', left: 0, top: 0 }));
    expect(StyleSheet.flatten(r.getByTestId('pin-kuyruk-cizgi').props.style)).toEqual(expect.objectContaining({ width: 26, height: 1.5, backgroundColor: '#2B3245', opacity: 0.6, left: 3, top: 2.25 }));
    // Çapa noktanın merkezi: sağa giden kuyrukta solda; sola ve yukarı giden kuyrukta öbür uçta.
    expect(v18Capasi(kuyruk)).toEqual({ x: 3 / 32, y: 0.5 });
    expect(v18Capasi({ ...kuyruk, kuyruk: { dx: -26, dy: 0 } })).toEqual({ x: 29 / 32, y: 0.5 });
    const yukari = render(<PinIcerigi pin={{ ...kuyruk, kuyruk: { dx: 0, dy: -26 } }} />);
    expect(StyleSheet.flatten(yukari.getByTestId('pin-kuyruk').props.style)).toEqual(expect.objectContaining({ width: 6, height: 32 }));
    expect(v18Capasi({ ...kuyruk, kuyruk: { dx: 0, dy: -26 } })).toEqual({ x: 0.5, y: 29 / 32 });
  });

  it('dokunuş: kuyruk işaretçisine basış (koordinat = noktası) sahibi pine gider; harita dokunuşunda en yakın pin hedefi değil', () => {
    const bolge = bolgeHesapla({ lat: 0, lng: 0 }, 390 / OLCEK, 390 / OLCEK);
    const ayrilan = pin('o:a', pt(26));
    const olcu = { genislik: 390, yukseklik: 390 };
    expect(kuyrukSahibi([kuyruk, ayrilan], pt(0))).toBe('o:a');
    expect(kuyrukSahibi([kuyruk, ayrilan], pt(1))).toBeNull();
    expect(kuyrukSahibiId('k:o:a')).toBe('o:a');
    expect(kuyrukSahibiId('o:a')).toBe('o:a');
    expect(enYakinPin([kuyruk, ayrilan], bolge, olcu, pt(10))).toBe('o:a');
    expect(dokunusuIletir(kuyruk)).toBe(true);
  });

  it('etiket engeli değil (komşunun adı noktanın üstüne yazılabilir); pin türü sayılmaz; en altta çizilir; imza kaymayı taşır', () => {
    const bolge = bolgeHesapla({ lat: 0, lng: 0 }, 390 / OLCEK, 390 / OLCEK);
    const komsu = pin('o:b', pt(-60));
    const g = gizliEtiketler([komsu, kuyruk], bolge, { genislik: 390, yukseklik: 390 });
    expect(g.etiket.has('o:b')).toBe(false);
    expect(g.sol?.has('o:b')).toBe(false);
    expect(pinTuru(kuyruk)).toBeNull();
    expect(pinZ(kuyruk)).toBe(0);
    expect(isaretciImzasi(kuyruk, false, false)).not.toBe(isaretciImzasi({ ...kuyruk, kuyruk: { dx: -26, dy: 0 } }, false, false));
  });
});

describe('#1057 KK3: kartın gezilme süresi ("~1 sa gezilir")', () => {
  it('listeye eklenince yazılan süreyle aynı tahmin: tipten; bilinmiyorsa 45 dk', () => {
    expect(gezmeSuresiMetni('tourist_attraction')).toBe('~1 sa gezilir');
    expect(gezmeSuresiMetni('museum')).toBe('~1 sa 30 dk gezilir');
    expect(gezmeSuresiMetni(null)).toBe('~45 dk gezilir');
  });
});
