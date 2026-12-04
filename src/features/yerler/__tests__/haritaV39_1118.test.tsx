// #1118 (#1115 / #1101 takibi; kanvas `Harita_v39_Kart` aynı, yeni görsel yok): yığından çıkan seçili pin önce 52 pt içinde kalır —
// temiz yer, yoksa kalan yığın hapıyla ≤ 4 pt örtüşen yer, ancak o da yoksa 65–104 pt (KK1). Uzak kaymada gerçek konum noktası
// yığın hapının üstünde (KK3), kamera gerçek konuma ortalanır (KK4). Konumlar uydurmadır; dağılımlar #1115 ölçümüyle aynı tohumlu
// üreteçten (tohum 7). Saf hesap: Google isteği yok (KK6).
import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { bolgeKumePini, KUYRUK_NOKTA_PIN_ON, KUYRUK_NOKTA_Z, KUYRUK_PIN_ON, v24OtelPini, v37KategoriPini } from '@/components/harita/cekirdek/pinler';
import { kategoriSeciliKutusu, kuyrukGeometrisi, KUYRUK_CIZGI, KUYRUK_HALE, KUYRUK_HALKA, KUYRUK_NOKTA, kuyrukNoktasiMi, kuyrukSahibi, kuyrukSahibiId, noktaninAltindakiHap, pinKutusu, pinZ, v18Capasi } from '@/components/harita/geo';
import { dokunusuIletir } from '@/components/harita/isaretciler';
import { PinIcerigi } from '@/components/harita/PinIcerigi';
import type { HaritaPini, Konum } from '@/components/harita/tipler';
import {
  CAKISMA_PX,
  HALKA_EN_COK_KAYMA,
  KAMERA_KENAR_PAYI,
  KAYMA_EN_COK,
  pinleriAyristir,
  SECILI_HAP_ORTUSME_EN_COK,
  seciliGercekNoktasi,
  seciliUzakKuyrugu,
  seciliyiAyir,
  uzakKaymaKameraFarki,
  type Ayrisma,
} from '@/features/yerler/haritaV39';
import { haritaV37 } from '@/theme';

/** Ölçek: 1 boylam derecesi = 10 000 pt; enlem 0'da pt hesabı kolay. */
const OLCEK = 10_000;
const pt = (dx: number, dy = 0): Konum => ({ lat: -dy / OLCEK, lng: dx / OLCEK });
const pin = (id: string, k: Konum, ek: Partial<HaritaPini> = {}): HaritaPini => ({
  ...v37KategoriPini({ id, konum: k, ad: `Yer ${id}`, renk: haritaV37.carsi, glif: 'carsi', erisim: `Yer ${id}`, z: 990 }),
  ...ek,
});
const TIK: Partial<HaritaPini> = { hapRozet: 'tik' };
const ekran = (p: { konum: Konum }) => ({ x: p.konum.lng * OLCEK, y: -p.konum.lat * OLCEK });
const ayir = (pinler: HaritaPini[]) => pinleriAyristir({ pinler, olcek: OLCEK, yiginAdi: () => 'Merkez' });
type Nokta = { x: number; y: number };
type Kutu = { x1: number; y1: number; x2: number; y2: number };
const cakisir = (a: Kutu, b: Kutu) => a.x1 < b.x2 - 0.5 && a.x2 > b.x1 + 0.5 && a.y1 < b.y2 - 0.5 && a.y2 > b.y1 + 0.5;
/** Payı olmayan (katı) çakışma: test "uygun yer"i koddan daha dar sayar. */
const katiCakisir = (a: Kutu, b: Kutu) => a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
const derinlik = (a: Kutu, b: Kutu) => Math.max(0, Math.min(Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1), Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1)));
const seciliKutu = (p: HaritaPini, n: Nokta = ekran(p)): Kutu => {
  const s = kategoriSeciliKutusu(p);
  return { x1: n.x - s.sol, y1: n.y - s.yari, x2: n.x + s.sag, y2: n.y + s.yari };
};
const kutu = (p: HaritaPini, n: Nokta = ekran(p)): Kutu => pinKutusu(p, n.x, n.y);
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

/**
 * #1115 ölçümünün dağılımları (tohum 7): 1000 dağılım, 5–44 pin, 20–220 pt kutu, %40 tikli. `ekli`: aynı kutuya bir otel ve bir
 * "Kuzey" bölge hapı (yerleri ayrı tohumdan, 1118; pin dağılımları değişmez).
 */
function* dagilimlar(ekli: boolean) {
  const rastgele = tohumlu(7);
  const ekRastgele = tohumlu(1118);
  for (let d = 0; d < 1000; d += 1) {
    const n = 5 + Math.floor(rastgele() * 40);
    const k = 20 + rastgele() * 200;
    const girdi = Array.from({ length: n }, (_, i) => pin(`o:${d}-${i}`, pt(rastgele() * k, rastgele() * k), rastgele() < 0.4 ? TIK : {}));
    const ek = ekli
      ? [v24OtelPini('otel', pt(ekRastgele() * k, ekRastgele() * k), 'daire'), bolgeKumePini({ bolgeId: 'b', konum: pt(ekRastgele() * k, ekRastgele() * k), ad: 'Kuzey', sayi: 3, erisim: 'Kuzey' })]
      : [];
    yield { d, girdi, ek, temel: ayir([...ek, ...girdi]) };
  }
}
function dagilim(ekli: boolean, no: number) {
  for (const x of dagilimlar(ekli)) if (x.d === no) return x;
  throw new Error('dağılım yok');
}

/**
 * KK1'e göre 52 pt içinde uygun yer var mı (koddan dar: payların hepsi katı)? Aday: gerçek konum, 13 / 26 / 39 / 52 pt'de 16 yön.
 * Uygun: komşulardan ≥ 26,5 pt; seçili kutu otele, bölge hapına ve öbür yığın haplarına binmez; kalan yığın hapı ilk yerinden ≤ 100
 * pt (10 pt ızgara) pinlere, öbür haplara ve otele binmeyen, seçili kutuya ≤ 3,5 pt binen bir yer bulur.
 */
function kk1YeriVar(temel: Ayrisma, a: Ayrisma, secili: string): boolean {
  const kendiHapi = temel.pinler.find((p) => p.id === [...temel.uyeler.entries()].find(([, u]) => u.some((p) => p.id === secili))![0])!;
  const s = seciliPin(a, secili);
  const g = ekran(a.pinler.find((p) => p.id === `k:${secili}`)!);
  const komsular = temel.pinler.filter((p) => p.tur === 'kategori');
  // Otel: `v24OtelPini` daire ya da hap biçiminde (ev rozetli); #1101 KK1 ile aynı kural.
  const engeller = temel.pinler.filter((p) => p.tur === 'otel' || p.hapRozet === 'ev' || (p.tur === 'bolge' && p.id !== kendiHapi.id)).map((p) => kutu(p));
  const hapEngelleri = [...komsular.map((p) => kutu(p)), ...engeller];
  const h0 = ekran(kendiHapi);
  const hapYerleri: Kutu[] = [];
  for (let x = -100; x <= 100; x += 10)
    for (let y = -100; y <= 100; y += 10) {
      if (Math.hypot(x, y) > 100) continue;
      const hk = kutu(kendiHapi, { x: h0.x + x, y: h0.y + y });
      if (!hapEngelleri.some((e) => katiCakisir(e, hk))) hapYerleri.push(hk);
    }
  const yonler = [180, 0, 270, 90, 225, 315, 135, 45, 202.5, 337.5, 157.5, 22.5, 247.5, 292.5, 112.5, 67.5];
  const adaylar = [{ x: 0, y: 0 }, ...[13, 26, 39, 52].flatMap((r) => yonler.map((aci) => ({ x: r * Math.cos((aci * Math.PI) / 180), y: r * Math.sin((aci * Math.PI) / 180) })))];
  return adaylar.some((o) => {
    const n = { x: g.x + o.x, y: g.y + o.y };
    const sk = seciliKutu(s, n);
    if (!komsular.every((m) => Math.hypot(ekran(m).x - n.x, ekran(m).y - n.y) >= CAKISMA_PX + 0.5)) return false;
    if (engeller.some((e) => katiCakisir(e, sk))) return false;
    return hapYerleri.some((hk) => derinlik(hk, sk) <= SECILI_HAP_ORTUSME_EN_COK - 0.5);
  });
}

describe('#1118 KK1 · KK5: 52 pt içinde kalan yığın hapıyla ≤ 4 pt örtüşen yer, uzak halkadan önce gelir', () => {
  // Eski sırada (#1115) bu seçimlerde seçili pin 65 pt'ye gidiyordu: 52 pt içinde temiz yer yok, ama yığın hapının seçili kutuya
  // ≤ 4 pt bindiği yer var.
  it.each<[boolean, number, string]>([
    [false, 650, 'o:650-2'],
    [false, 293, 'o:293-24'],
    [true, 463, 'o:463-9'],
  ])('tohum 7 (otel ve bölge hapı: %s), dağılım %i, %s seçili: kayma ≤ 52 pt, yığın hapı seçili kutuya ≤ 4 pt, komşulardan ≥ 26 pt', (ekli, no, id) => {
    const { temel, ek } = dagilim(ekli, no);
    expect(yigindaMi(temel, id)).toBe(true);
    const a = seciliyiAyir(temel, id);
    const s = seciliPin(a, id);
    expect(kaymasi(a, id)).toBeGreaterThan(0);
    expect(kaymasi(a, id)).toBeLessThanOrEqual(HALKA_EN_COK_KAYMA + 0.05);
    expect(seciliUzakKuyrugu(a, id)).toBeNull();
    for (const h of a.pinler.filter((p) => p.id.startsWith('y:'))) expect(derinlik(kutu(h), seciliKutu(s))).toBeLessThanOrEqual(SECILI_HAP_ORTUSME_EN_COK);
    for (const p of a.pinler) if (p.tur === 'kategori' && p.id !== id) expect(Math.hypot(ekran(p).x - ekran(s).x, ekran(p).y - ekran(s).y)).toBeGreaterThanOrEqual(CAKISMA_PX - 0.5);
    // #1101 KK1: otel ve bölge hapı her adımda engel.
    for (const e of ek) expect(cakisir(seciliKutu(s), kutu(a.pinler.find((p) => p.id === e.id)!))).toBe(false);
  });
});

describe('#1118 KK2 · KK5: #1115 ölçümü (tohum 7, her yığın pini tek tek seçili, 13.446 seçim)', () => {
  it.each<[boolean, number]>([
    // Eski sıra (#1115): 671 / 13.446 (%4,99) ve otel + bölge hapıyla 1696 / 13.446 (%12,61).
    [false, 667],
    [true, 1689],
  ])(
    'otel ve bölge hapı: %s — 52 pt\'yi aşan seçim ≤ %i; aşanların hiçbirinde 52 pt içinde KK1\'e uygun yer yok; komşuya < 26 pt 0, otel / bölge hapı çarpışması 0, kayma ≤ 104 pt, yığın hapı ≤ 4 pt',
    (ekli, enCokUzak) => {
      let toplam = 0;
      let uzak = 0;
      let gerekcesiz = 0;
      let yakin = 0;
      let sabitBinen = 0;
      for (const { girdi, ek, temel } of dagilimlar(ekli)) {
        for (const g of girdi) {
          if (!yigindaMi(temel, g.id)) continue;
          toplam += 1;
          const a = seciliyiAyir(temel, g.id);
          const s = seciliPin(a, g.id);
          for (const p of a.pinler) if (p.kuyruk) expect(Math.hypot(p.kuyruk.dx, p.kuyruk.dy)).toBeLessThanOrEqual(KAYMA_EN_COK + 0.05);
          if (seciliUzakKuyrugu(a, g.id)) {
            uzak += 1;
            if (kk1YeriVar(temel, a, g.id)) gerekcesiz += 1;
          }
          if (a.pinler.some((p) => p.tur === 'kategori' && p.id !== g.id && Math.hypot(ekran(p).x - ekran(s).x, ekran(p).y - ekran(s).y) < CAKISMA_PX - 0.5)) yakin += 1;
          if (ek.some((e) => cakisir(seciliKutu(s), kutu(a.pinler.find((p) => p.id === e.id)!)))) sabitBinen += 1;
          for (const h of a.pinler.filter((p) => p.id.startsWith('y:'))) expect(derinlik(kutu(h), seciliKutu(s))).toBeLessThanOrEqual(SECILI_HAP_ORTUSME_EN_COK);
        }
      }
      expect(toplam).toBe(13_446);
      expect(uzak).toBeLessThanOrEqual(enCokUzak);
      expect(gerekcesiz).toBe(0);
      expect(yakin).toBe(0);
      expect(sabitBinen).toBe(0);
    },
    120_000,
  );
});

describe('#1118 KK3: uzak kaymada gerçek konum noktası yığın hapının üstünde', () => {
  // Tohum 7, dağılım 20: 52 pt içinde komşulardan ≥ 26 pt uzak yer yok; seçili pin uzak halkaya gider.
  const { temel } = dagilim(false, 20);
  const id = 'o:20-6';
  const a = seciliyiAyir(temel, id);

  it('uzak kayma: nokta pini gerçek konumda, çizgisiz (yalnız 6 pt nokta), yığın hapının ve kategori pinlerinin üstünde, seçili pinin altında', () => {
    const kuyruk = seciliUzakKuyrugu(a, id)!;
    expect(kuyruk).not.toBeNull();
    expect(kaymasi(a, id)).toBeGreaterThan(HALKA_EN_COK_KAYMA);
    const nokta = seciliGercekNoktasi(a, id)!;
    expect(nokta).toEqual(expect.objectContaining({ id: `kn:${id}`, tur: 'kuyruk', konum: kuyruk.konum, kuyruk: { dx: 0, dy: 0 } }));
    // Çizgisiz: yalnız nokta, çapa noktanın merkezi.
    expect(kuyrukGeometrisi(nokta.kuyruk).cizgi.en).toBe(0);
    expect(v18Capasi(nokta)).toEqual({ x: 0.5, y: 0.5 });
    const hap = a.pinler.find((p) => p.id.startsWith('y:'))!;
    expect(pinZ(nokta)).toBe(KUYRUK_NOKTA_Z);
    expect(pinZ(nokta)).toBeGreaterThan(pinZ(hap));
    expect(pinZ(nokta)).toBeGreaterThan(pinZ(seciliPin(a, id)));
    expect(pinZ(nokta)).toBeLessThan(pinZ({ ...seciliPin(a, id), secili: true }));
    // Kuyruğun kendisi (çizgi) en altta kalır.
    expect(pinZ(kuyruk)).toBe(0);
    // Nokta dokunulmaz (hapın üstünde, hapa dokunuşu yutmaz); kuyruğun kendisi eskisi gibi sahibine.
    expect(dokunusuIletir(nokta)).toBe(false);
    expect(dokunusuIletir(kuyruk)).toBe(true);
    expect(kuyrukSahibiId(kuyruk.id)).toBe(id);
  });

  it('Android: noktaya dokunuş (koordinat = nokta) seçili pini yeniden seçmez, altındaki yığın hapına gider', () => {
    const nokta = seciliGercekNoktasi(a, id)!;
    const pinler = [...a.pinler, nokta];
    expect(kuyrukNoktasiMi(pinler, nokta.konum)).toBe(true);
    expect(kuyrukNoktasiMi(a.pinler, nokta.konum)).toBe(false);
    // Ekran ölçeği testinkiyle aynı (1 derece = 10 000 pt).
    const bolge = { merkez: nokta.konum, yaricapM: 300, latDelta: 0.04, lngDelta: 0.04, zoom: 16 };
    const ekranOlcu = { genislik: 400, yukseklik: 400 };
    // Yığın hapı ("Merkez · 5") noktanın 10 pt sağında: nokta hapın üstünde; dokunuş hapa (yığına yakınlaşma), seçili pine değil.
    const hap = { ...a.pinler.find((p) => p.id.startsWith('y:'))!, konum: { lat: nokta.konum.lat, lng: nokta.konum.lng + 10 / OLCEK } };
    const ustte = [...a.pinler.filter((p) => !p.id.startsWith('y:')), hap, nokta];
    expect(noktaninAltindakiHap(ustte, bolge, ekranOlcu, nokta.konum)).toBe(hap.id);
    // Hap 200 pt uzaktaysa altında hap yok: dokunuş yok sayılır.
    const uzakta = { ...hap, konum: { lat: nokta.konum.lat, lng: nokta.konum.lng + 200 / OLCEK } };
    expect(noktaninAltindakiHap([...a.pinler.filter((p) => !p.id.startsWith('y:')), uzakta, nokta], bolge, ekranOlcu, nokta.konum)).toBeNull();
  });

  it('kayma ≤ 52 pt ise nokta pini yok (kuyruk olduğu gibi); seçim yoksa yok', () => {
    const { temel: t2 } = dagilim(false, 650);
    expect(seciliGercekNoktasi(seciliyiAyir(t2, 'o:650-2'), 'o:650-2')).toBeNull();
    expect(seciliGercekNoktasi(a, null)).toBeNull();
  });
});

describe('#1118 KK3 (kanvas r50 `Harita_v39_KuyrukNoktasi`): nokta 2 pt beyaz halkalı, çizgi 3,5 pt beyaz haleli', () => {
  const beyaz = '#ffffff';
  const renkKucuk = (st: Record<string, unknown>) => String(st.backgroundColor).toLowerCase();

  it('sabitler: nokta 6 pt aynı, halka 2 pt (toplam 10 pt), çizgi 1,5 pt aynı, hale 3,5 pt', () => {
    expect(KUYRUK_NOKTA).toBe(6);
    expect(KUYRUK_HALKA).toBe(2);
    expect(KUYRUK_CIZGI).toBe(1.5);
    expect(KUYRUK_HALE).toBe(3.5);
    expect(KUYRUK_PIN_ON).toBe('k:');
    expect(KUYRUK_NOKTA_PIN_ON).toBe('kn:');
  });

  it('kutu halka kadar büyür: her yanda 5 pt pay (eskiden 3); hale çizgiyle aynı ortada, aynı açıda, uçları kutunun içinde', () => {
    // Çizgisiz nokta (kn:): 10 × 10, merkez ortada.
    const yalniz = kuyrukGeometrisi({ dx: 0, dy: 0 });
    expect(yalniz).toEqual(expect.objectContaining({ en: 10, boy: 10, nokta: { x: 5, y: 5 } }));
    expect(yalniz.hale.en).toBe(0);
    for (const k of [{ dx: 26, dy: 0 }, { dx: -45, dy: 26 }, { dx: 0, dy: -104 }, { dx: 73.5, dy: -73.5 }]) {
      const g = kuyrukGeometrisi(k);
      expect(g.en).toBeCloseTo(Math.abs(k.dx) + KUYRUK_NOKTA + 2 * KUYRUK_HALKA, 5);
      expect(g.boy).toBeCloseTo(Math.abs(k.dy) + KUYRUK_NOKTA + 2 * KUYRUK_HALKA, 5);
      expect(g.hale.boy).toBe(KUYRUK_HALE);
      expect(g.hale.en).toBeCloseTo(g.cizgi.en + KUYRUK_HALE, 5);
      expect(g.hale.aci).toBe(g.cizgi.aci);
      expect(g.hale.x + g.hale.en / 2).toBeCloseTo(g.cizgi.x + g.cizgi.en / 2, 5);
      expect(g.hale.y + g.hale.boy / 2).toBeCloseTo(g.cizgi.y + g.cizgi.boy / 2, 5);
      // Halenin döndürülmüş dış uçları (yuvarlak uç dahil) kutunun içinde.
      const v = { x: Math.cos((g.hale.aci * Math.PI) / 180), y: Math.sin((g.hale.aci * Math.PI) / 180) };
      const o = { x: g.hale.x + g.hale.en / 2, y: g.hale.y + g.hale.boy / 2 };
      for (const isaret of [-1, 1]) {
        const u = { x: o.x + (isaret * v.x * g.hale.en) / 2, y: o.y + (isaret * v.y * g.hale.en) / 2 };
        expect(u.x).toBeGreaterThanOrEqual(-0.05);
        expect(u.x).toBeLessThanOrEqual(g.en + 0.05);
        expect(u.y).toBeGreaterThanOrEqual(-0.05);
        expect(u.y).toBeLessThanOrEqual(g.boy + 0.05);
      }
    }
  });

  it('görünüm: alttan üste hale, çizgi, halka, nokta; halka 10 pt beyaz daire noktayla eş merkezli; hale 3,5 pt beyaz, yuvarlak uçlu', () => {
    const r = render(<PinIcerigi pin={{ id: 'k:o:a', tur: 'kuyruk', konum: pt(0), renk: '#2B3245', kuyruk: { dx: -13, dy: 22.52 } }} />);
    const sira = r.getByTestId('pin-kuyruk').props.children.filter(Boolean).map((c: { props: { testID: string } }) => c.props.testID);
    expect(sira).toEqual(['pin-kuyruk-hale', 'pin-kuyruk-cizgi', 'pin-kuyruk-halka', 'pin-kuyruk-nokta']);
    const g = kuyrukGeometrisi({ dx: -13, dy: 22.52 });
    const halka = StyleSheet.flatten(r.getByTestId('pin-kuyruk-halka').props.style) as Record<string, number>;
    expect(halka).toEqual(expect.objectContaining({ width: 10, height: 10, borderRadius: 5, left: g.nokta.x - 5, top: g.nokta.y - 5 }));
    expect(renkKucuk(halka)).toBe(beyaz);
    const nokta = StyleSheet.flatten(r.getByTestId('pin-kuyruk-nokta').props.style) as Record<string, number>;
    expect(nokta).toEqual(expect.objectContaining({ width: 6, height: 6, borderRadius: 3, backgroundColor: '#2B3245', left: g.nokta.x - 3, top: g.nokta.y - 3 }));
    const hale = StyleSheet.flatten(r.getByTestId('pin-kuyruk-hale').props.style) as Record<string, unknown>;
    expect(hale).toEqual(expect.objectContaining({ height: 3.5, borderRadius: 1.75, left: g.hale.x, top: g.hale.y, transform: [{ rotate: `${g.cizgi.aci}deg` }] }));
    expect(hale.width).toBeCloseTo(Math.hypot(13, 22.52) + 3.5, 5);
    expect(hale.opacity).toBeUndefined();
    // #1133 KK7: halenin beyazı da harita sabitinden (`haritaV39.kuyrukHalka`); görünüm aynı.
    expect(renkKucuk(hale)).toBe(beyaz);
    expect(renkKucuk(hale)).toBe(beyaz);
    // Çizgi değişmedi: 1,5 pt #2B3245 %60.
    expect(StyleSheet.flatten(r.getByTestId('pin-kuyruk-cizgi').props.style)).toEqual(expect.objectContaining({ height: 1.5, backgroundColor: '#2B3245', opacity: 0.6 }));
  });

  it('hap üstündeki gerçek konum noktası (kn:, çizgisiz) da halkalı: 10 × 10 görünüm, hale ve çizgi yok, z ve dokunuş aynı', () => {
    const nokta: HaritaPini = { id: `${KUYRUK_NOKTA_PIN_ON}o:a`, tur: 'kuyruk', konum: pt(0), renk: '#2B3245', kuyruk: { dx: 0, dy: 0 }, z: KUYRUK_NOKTA_Z };
    const r = render(<PinIcerigi pin={nokta} />);
    expect(StyleSheet.flatten(r.getByTestId('pin-kuyruk').props.style)).toEqual(expect.objectContaining({ width: 10, height: 10 }));
    expect(StyleSheet.flatten(r.getByTestId('pin-kuyruk-halka').props.style)).toEqual(expect.objectContaining({ left: 0, top: 0, width: 10, height: 10 }));
    expect(StyleSheet.flatten(r.getByTestId('pin-kuyruk-nokta').props.style)).toEqual(expect.objectContaining({ left: 2, top: 2, width: 6 }));
    expect(r.queryByTestId('pin-kuyruk-hale')).toBeNull();
    expect(r.queryByTestId('pin-kuyruk-cizgi')).toBeNull();
    expect(v18Capasi(nokta)).toEqual({ x: 0.5, y: 0.5 });
    expect(pinZ(nokta)).toBe(1600);
    expect(dokunusuIletir(nokta)).toBe(false);
    // `kuyrukSahibi` yalnız `k:` kuyruğuna bakar (öneki sabitten): nokta pininin koordinatı sahibe çevrilmez.
    expect(kuyrukSahibi([nokta], pt(0))).toBeNull();
    expect(kuyrukSahibi([{ ...nokta, id: `${KUYRUK_PIN_ON}o:a`, z: undefined }], pt(0))).toBe('o:a');
  });
});

describe('#1118 KK4: uzak kaymada kamera gerçek konuma ortalanır, seçili görünüm ekranda kalır', () => {
  const kisa = kategoriSeciliKutusu({ hapMetin: 'Kale' });
  const uzun = kategoriSeciliKutusu({ hapMetin: 'Gölcük Tabiat Parkı Seyir Tepesi' });
  /** Merkez gerçek konumdan `fark` pt doğudayken seçili görünümün ekrandaki kenarları. */
  const kenarlar = (dx: number, k: { sol: number; sag: number }, fark: number, en: number) => ({ sol: en / 2 + dx - fark - k.sol, sag: en / 2 + dx - fark + k.sag });

  it.each([360, 390])('%i pt: sığıyorsa merkez tam gerçek konum (fark 0)', (en) => {
    for (const dx of [-104, -65, 0, 65]) {
      expect(uzakKaymaKameraFarki({ dx, dy: 0 }, kisa, { genislik: en })).toEqual({ dx: 0, dy: 0 });
      const k = kenarlar(dx, kisa, 0, en);
      expect(k.sol).toBeGreaterThanOrEqual(KAMERA_KENAR_PAYI);
      expect(k.sag).toBeLessThanOrEqual(en - KAMERA_KENAR_PAYI);
    }
  });

  it.each([360, 390])('%i pt: uzun adlı hap doğuya kaymışsa merkez en az kadar kayar; gerçek konum ve pinin dairesi her durumda ekranda', (en) => {
    const yari = en / 2 - KAMERA_KENAR_PAYI;
    for (const dx of [104, 91, 65, -65, -104]) {
      const fark = uzakKaymaKameraFarki({ dx, dy: 0 }, uzun, { genislik: en }).dx;
      const k = kenarlar(dx, uzun, fark, en);
      // Gerçek konum (ekranın ortasından `fark` pt batıda) ve pinin dairesi görünür alanda.
      expect(Math.abs(fark)).toBeLessThanOrEqual(yari + 1e-9);
      expect(en / 2 + dx - fark - uzun.sol).toBeGreaterThanOrEqual(KAMERA_KENAR_PAYI - 1e-9);
      expect(en / 2 + dx - fark + uzun.sol).toBeLessThanOrEqual(en - KAMERA_KENAR_PAYI + 1e-9);
      // Hap sığıyorsa bütünüyle ekranda; sığmıyorsa merkez gerçek konumu kenarda tutacak kadar kayar (en çok).
      if (dx + uzun.sag <= 2 * yari) {
        expect(k.sag).toBeLessThanOrEqual(en - KAMERA_KENAR_PAYI + 1e-9);
        expect(k.sol).toBeGreaterThanOrEqual(KAMERA_KENAR_PAYI - 1e-9);
        expect(fark === 0 || Math.abs(k.sag - (en - KAMERA_KENAR_PAYI)) < 1e-9).toBe(true);
      } else expect(fark).toBeCloseTo(yari, 9);
    }
  });

  it('kutu ekrandan genişse bile gerçek konum kenarda (16 pt) kalır', () => {
    const genis = { sol: 17, sag: 400, yari: 17 };
    expect(uzakKaymaKameraFarki({ dx: 70, dy: 0 }, genis, { genislik: 360 }).dx).toBeCloseTo(360 / 2 - KAMERA_KENAR_PAYI, 9);
  });

  it('dikey kayma yatay merkezi değiştirmez; yükseklik verilmezse dikey fark 0', () => {
    expect(uzakKaymaKameraFarki({ dx: 0, dy: -104 }, kisa, { genislik: 360 })).toEqual({ dx: 0, dy: 0 });
  });

  // iPhone SE (667 pt): kart açıkken harita alanı ~417 pt, üstünde arama + çipler ~142 pt.
  const SE = { genislik: 375, yukseklik: 417, ust: 142 };
  /** Merkez gerçek konumdan `fy` pt güneydeyken bir noktanın (gerçek konuma göre `y`) harita alanında üstten konumu. */
  const ustten = (y: number, fy: number) => SE.yukseklik / 2 + y - fy;

  it.each([-104, -91, -65])('kısa ekran, pin %i pt yukarı kaymış: merkez en az kadar kuzeye kayar; pin üst katmanın altında kalmaz, gerçek konum ekranda', (dy) => {
    const f = uzakKaymaKameraFarki({ dx: 0, dy }, kisa, SE);
    // Eski (yalnız yatay) hesapta pinin üstü örtülürdü.
    if (dy === -104) expect(ustten(dy - kisa.yari, 0)).toBeLessThan(SE.ust + KAMERA_KENAR_PAYI);
    expect(ustten(dy - kisa.yari, f.dy)).toBeGreaterThanOrEqual(SE.ust + KAMERA_KENAR_PAYI - 1e-9);
    expect(ustten(0, f.dy)).toBeLessThanOrEqual(SE.yukseklik - KAMERA_KENAR_PAYI + 1e-9);
    expect(ustten(0, f.dy)).toBeGreaterThanOrEqual(SE.ust + KAMERA_KENAR_PAYI - 1e-9);
    // En az kayma: pinin üstü kenar payına dayalı ya da fark 0.
    expect(f.dy === 0 || Math.abs(ustten(dy - kisa.yari, f.dy) - (SE.ust + KAMERA_KENAR_PAYI)) < 1e-9).toBe(true);
  });

  it('kısa ekran, pin 104 pt aşağı kaymış: sığıyorsa merkez tam gerçek konum', () => {
    const f = uzakKaymaKameraFarki({ dx: 0, dy: 104 }, kisa, SE);
    expect(ustten(104 + kisa.yari, f.dy)).toBeLessThanOrEqual(SE.yukseklik - KAMERA_KENAR_PAYI + 1e-9);
    expect(ustten(0, f.dy)).toBeGreaterThanOrEqual(SE.ust + KAMERA_KENAR_PAYI - 1e-9);
  });
});
