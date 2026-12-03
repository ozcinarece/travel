// #1057 Harita v39 (UX önerileri kanvası r50 `Harita_v39_Kart`, not `nKur39` HARİTA; Ece canlı, 3 Aralık 11:55): saf kurallar.
// KK1: çakışan pinler yana ayrılır (gerçek konumda 6 pt nokta + ince çizgi, en çok 26 pt; üçlü ve dörtlü yelpaze; kalabalık
// bölge hapı), ölçek yalnız zoom değişince değişir (kaydırmada titreme yok). Kuyruk dokunuş hedefi, etiket engeli ve pin türü
// değil. KK3: kartın gezilme süresi. Yer adları ve konumlar uydurmadır (Google verisi değil).
import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { otelPini, pinTuru, v24OtelPini, v37KategoriPini } from '@/components/harita/cekirdek/pinler';
import { bolgeHesapla, enYakinPin, gizliEtiketler, isaretciImzasi, pinZ, v18Capasi } from '@/components/harita/geo';
import { dokunusuIletir } from '@/components/harita/isaretciler';
import { KUYRUK_YARICAP, PinIcerigi } from '@/components/harita/PinIcerigi';
import type { HaritaPini, Konum } from '@/components/harita/tipler';
import { AYRISMA_KAYMA, ayrismaOlcegi, CAKISMA_PX, gezmeSuresiMetni, pinleriAyristir } from '@/features/yerler/haritaV39';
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
const ayir = (pinler: HaritaPini[], ek: { korunan?: string | null; yiginAdi?: (ids: readonly string[]) => string } = {}) =>
  pinleriAyristir({ pinler, olcek: OLCEK, korunan: ek.korunan ?? null, yiginAdi: ek.yiginAdi ?? (() => 'Merkez') });
const bul = (pinler: HaritaPini[], id: string) => pinler.find((p) => p.id === id)!;
const uzaklik = (a: HaritaPini, b: HaritaPini) => Math.hypot(ekran(a).x - ekran(b).x, ekran(a).y - ekran(b).y);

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
    expect(uzaklik(kokez, mengen)).toBeGreaterThanOrEqual(CAKISMA_PX);
    // Kuyruk: gerçek konumda, pinin merkezine doğru kayma; tür `kuyruk`, kimlik `k:`.
    expect(bul(pinler, 'k:o:kokez')).toEqual(expect.objectContaining({ tur: 'kuyruk', konum: pt(244, 378), kuyruk: { dx: -26, dy: 0 }, renk: haritaV39.kuyruk }));
    expect(bul(pinler, 'k:o:mengen')).toEqual(expect.objectContaining({ tur: 'kuyruk', konum: pt(250, 372), kuyruk: { dx: 26, dy: 0 } }));
    // Çakışmayan pin olduğu gibi (aynı nesne), kuyruğu yok.
    expect(bul(pinler, 'o:uzak').konum).toEqual(pt(400, 100));
    expect(pinler.some((p) => p.id === 'k:o:uzak')).toBe(false);
  });

  it('çakışmayan pinler (26 pt ve uzak) yerinde kalır; sonuç aynı sırada ve kuyruksuz', () => {
    const girdi = [pin('o:a', pt(0)), pin('o:b', pt(26)), pin('o:c', pt(80))];
    const { pinler } = ayir(girdi);
    expect(pinler).toEqual(girdi);
  });

  it('üçlü ve dörtlü grup yelpaze gibi açılır (sol · üst · [alt] · sağ); hiçbir çift üst üste binmez; kayma en çok 26 pt', () => {
    for (const n of [3, 4]) {
      const girdi = Array.from({ length: n }, (_, i) => pin(`o:p${i}`, pt(100 + i * 3, 100 + (i % 2) * 2)));
      const { pinler, yiginlar } = ayir(girdi);
      expect(yiginlar.size).toBe(0);
      const yerler = pinler.filter((p) => p.tur === 'kategori');
      expect(yerler).toHaveLength(n);
      for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) expect(uzaklik(yerler[i], yerler[j])).toBeGreaterThanOrEqual(CAKISMA_PX);
      for (const p of yerler) {
        const k = bul(pinler, `k:${p.id}`).kuyruk!;
        expect(Math.hypot(k.dx, k.dy)).toBeCloseTo(AYRISMA_KAYMA, 6);
      }
      // Soldaki sola, sağdaki sağa, biri yukarı.
      const kaymalar = yerler.map((p) => bul(pinler, `k:${p.id}`).kuyruk!);
      expect(kaymalar[0]).toEqual({ dx: -26, dy: 0 });
      expect(kaymalar[n - 1]).toEqual({ dx: 26, dy: 0 });
      expect(kaymalar.some((k) => k.dy === -26)).toBe(true);
      if (n === 4) expect(kaymalar.some((k) => k.dy === 26)).toBe(true);
    }
  });

  it('çok kalabalık (dörtten fazla) grup v32 bölge hapına döner ("Merkez · 6"); hap dokununca yakınlaşılacak konumları taşır', () => {
    const girdi = Array.from({ length: 6 }, (_, i) => pin(`o:p${i}`, pt(200 + i * 2, 200)));
    const { pinler, yiginlar } = ayir(girdi, { yiginAdi: (ids) => (ids.length === 6 ? 'Merkez' : '?') });
    expect(pinler.filter((p) => p.tur === 'kategori')).toHaveLength(0);
    const hap = pinler.find((p) => p.id.startsWith('y:'))!;
    expect(hap).toEqual(expect.objectContaining({ tur: 'bolge', etiket: '6', hapMetin: 'Merkez', erisim: t('kesfet.v32.kumeEtiket', { ad: 'Merkez', n: 6 }) }));
    expect(yiginlar.get(hap.id)).toHaveLength(6);
    // Adı yoksa yalnız sayı ("6 yer, yakınlaştırmak için dokun").
    const adsiz = ayir(girdi, { yiginAdi: () => '' }).pinler.find((p) => p.id.startsWith('y:'))!;
    expect(adsiz.erisim).toBe(t('kesfet.v18.kumeEtiket', { n: 6 }));
  });

  it('seçili ve bu ekranda eklenen (tikli) pin yığına girmez, kendi yerinde görünür kalır', () => {
    const girdi = Array.from({ length: 7 }, (_, i) => pin(`o:p${i}`, pt(200 + i * 2, 200), i === 6 ? { hapRozet: 'tik' } : {}));
    const { pinler } = ayir(girdi, { korunan: 'o:p0' });
    const yerler = pinler.filter((p) => p.tur === 'kategori').map((p) => p.id).sort();
    expect(yerler).toEqual(['o:p0', 'o:p6']);
    // İki korunan pin de kendi aralarında ayrılır.
    expect(uzaklik(bul(pinler, 'o:p0'), bul(pinler, 'o:p6'))).toBeGreaterThanOrEqual(CAKISMA_PX);
    expect(pinler.find((p) => p.id.startsWith('y:'))!.etiket).toBe('5');
  });

  it('yalnız kategori pinleri ayrışır: otel, Google yeri ve bölge kümesi aynı konumda olsa da yerinde', () => {
    const otel = v24OtelPini('otel', pt(100), 'hap');
    const ev = otelPini('ev', pt(101));
    const { pinler } = ayir([otel, ev, pin('o:a', pt(102))]);
    expect(bul(pinler, 'otel')).toBe(otel);
    expect(bul(pinler, 'ev')).toBe(ev);
    expect(bul(pinler, 'o:a').konum).toEqual(pt(102));
  });

  it('"Hiçbir zoomda iki pin üst üste binmez": rastgele 300 dağılımda (2–14 pin, 120 pt kutu) ayrılan pinler arasında çakışma yok', () => {
    let tohum = 1057;
    const rastgele = () => {
      tohum = (tohum * 16807) % 2147483647;
      return tohum / 2147483647;
    };
    for (let deneme = 0; deneme < 300; deneme += 1) {
      const n = 2 + Math.floor(rastgele() * 13);
      const girdi = Array.from({ length: n }, (_, i) => pin(`o:${deneme}-${i}`, pt(rastgele() * 120, rastgele() * 120)));
      const yerler = ayir(girdi).pinler.filter((p) => p.tur === 'kategori');
      for (let i = 0; i < yerler.length; i += 1) for (let j = i + 1; j < yerler.length; j += 1) expect(uzaklik(yerler[i], yerler[j])).toBeGreaterThanOrEqual(CAKISMA_PX - 0.5);
      // Her pin ya yerinde ya en çok 26 pt kaymış.
      for (const p of yerler) {
        const k = ayir(girdi).pinler.find((x) => x.id === `k:${p.id}`)?.kuyruk;
        if (k) expect(Math.hypot(k.dx, k.dy)).toBeLessThanOrEqual(AYRISMA_KAYMA + 1e-6);
      }
    }
  });

  it('ölçek yoksa (bölge gelmedi) ayrışma yok', () => {
    const girdi = [pin('o:a', pt(0)), pin('o:b', pt(1))];
    expect(pinleriAyristir({ pinler: girdi, olcek: null, yiginAdi: () => '' }).pinler).toEqual(girdi);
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

describe('#1057 KK1: kuyruk — görünüm, dokunuş, çakışma, tür', () => {
  const kuyruk: HaritaPini = { id: 'k:o:a', tur: 'kuyruk', konum: pt(0), renk: haritaV39.kuyruk, kuyruk: { dx: 26, dy: 0 } };

  it('görünüm: 6 pt koyu nokta görünümün ortasında (çapa), pine uzanan 1,5 pt çizgi %60; çapa merkez', () => {
    const r = render(<PinIcerigi pin={kuyruk} />);
    const kap = StyleSheet.flatten(r.getByTestId('pin-kuyruk').props.style);
    expect(kap).toEqual(expect.objectContaining({ width: 2 * KUYRUK_YARICAP, height: 2 * KUYRUK_YARICAP }));
    const nokta = StyleSheet.flatten(r.getByTestId('pin-kuyruk-nokta').props.style);
    expect(nokta).toEqual(expect.objectContaining({ width: 6, height: 6, borderRadius: 3, backgroundColor: '#2B3245', left: KUYRUK_YARICAP - 3, top: KUYRUK_YARICAP - 3 }));
    const cizgi = StyleSheet.flatten(r.getByTestId('pin-kuyruk-cizgi').props.style);
    expect(cizgi).toEqual(expect.objectContaining({ width: 26, height: 1.5, backgroundColor: '#2B3245', opacity: 0.6, left: KUYRUK_YARICAP, top: KUYRUK_YARICAP - 0.75 }));
    expect(cizgi.transform).toEqual([{ rotate: '0deg' }]);
    expect(v18Capasi(kuyruk)).toEqual({ x: 0.5, y: 0.5 });
  });

  it('dokunuş hedefi değil: kuyruğun noktasına dokunuş ona değil, ayrılmış pine (≤ 22 pt) düşer; uzaksa hiçbirine', () => {
    const bolge = bolgeHesapla({ lat: 0, lng: 0 }, 390 / OLCEK, 390 / OLCEK);
    const ayrilan = pin('o:a', pt(26));
    const olcu = { genislik: 390, yukseklik: 390 };
    expect(enYakinPin([kuyruk, ayrilan], bolge, olcu, pt(0))).toBeNull();
    expect(enYakinPin([kuyruk, ayrilan], bolge, olcu, pt(10))).toBe('o:a');
    expect(dokunusuIletir(kuyruk)).toBe(false);
  });

  it('etiket engeli değil (komşunun adı noktanın üstüne yazılabilir); pin türü sayılmaz; en altta çizilir; imza kaymayı taşır', () => {
    const bolge = bolgeHesapla({ lat: 0, lng: 0 }, 390 / OLCEK, 390 / OLCEK);
    const komsu = pin('o:b', pt(-60));
    // Komşunun adı sağa uzanır ve kuyruğun noktasının üstünden geçer: gizlenmez, sola da geçmez.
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
