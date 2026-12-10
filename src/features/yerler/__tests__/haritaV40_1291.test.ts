// #1291 (#1289 küçükleri): KK4 nokta en çok 20 pt kayar, yer yoksa yerinde kalır ve altta çizilir; KK2 yol tarifi modu Plan /
// Gezi'nin bacak kuralıyla (yürüme 40 dk'yı aşarsa araba). #1326: zorunlu öğenin (seçili, otel, listende) adı / gövdesi altındaki
// nokta 32 pt'ye kadar kayar, yoksa kutunun kenarına iğnelenir. Yer adları ve konumlar uydurmadır.
import { describe, expect, it } from '@jest/globals';

import { mesafeM, pinZ, v40AdKutusu, v40GovdeKutusu } from '@/components/harita/geo';
import type { HaritaPini, Konum } from '@/components/harita/tipler';
import type { V24Yer } from '@/features/yerler/haritaV24';
import { NOKTA_KAYMA_SINIRI, NOKTA_KAYMALARI, v40OneriPini, v40Yerlesim, yolTarifiModu, ZORUNLU_NOKTA_KAYMA_SINIRI } from '@/features/yerler/haritaV40';

/** Ölçek: 1 boylam derecesi = 10 000 pt. Enlem 0'da (cos = 1) pt hesabı kolay. */
const OLCEK = 10_000;
const pt = (dx: number, dy = 0): Konum => ({ lat: -dy / OLCEK, lng: dx / OLCEK });
const yer = (id: string, k: Konum, ek: Partial<Omit<V24Yer, 'lat' | 'lng'>> = {}): V24Yer & Konum => ({ place_id: id, ad: `Yer ${id}`, no: Number(id.replace(/\D/g, '')) || 1, ilce: null, kategori: 'yemek', primary_type: null, ...ek, ...k });
const oneri = (y: V24Yer & Konum, listende = false) => v40OneriPini(y, { enSevilen: false, listende, z: 1000 - y.no });

/** Deterministik sözde rastgele (LCG). */
function rastgele(tohum: number) {
  let s = tohum;
  return () => {
    s = (s * 1664525 + 1013904223) % 2 ** 32;
    return s / 2 ** 32;
  };
}

type Kutu = { x1: number; y1: number; x2: number; y2: number };
const cakisir = (a: Kutu, b: Kutu) => a.x1 < b.x2 - 0.01 && a.x2 > b.x1 + 0.01 && a.y1 < b.y2 - 0.01 && a.y2 > b.y1 + 0.01;
/** Enlem 0 çevresinde (cos ≈ 1) ekran noktası (pt; y aşağı). */
const ekran = (k: Konum, olcek: number) => ({ x: k.lng * olcek, y: -k.lat * olcek });
/** Sonuçtaki listende yerlerin gövde ve ad kutuları. */
function listendeKutulari(sonuc: readonly HaritaPini[], olcek: number): Kutu[] {
  return sonuc
    .filter((p) => p.v40Bicim === 'listende')
    .flatMap((p) => {
      const { x, y } = ekran(p.konum, olcek);
      return [v40GovdeKutusu(p, x, y), v40AdKutusu(p, x, y, !!p.adSolda)];
    });
}

/** Noktanın girdideki konumundan kayması (pt) ve gerçek konumunda zorunlu (listende) bir kutunun altında olup olmadığı. */
function kaymalar(girdi: readonly HaritaPini[], sonuc: readonly HaritaPini[], olcek: number) {
  const ilk = new Map(girdi.map((p) => [p.id, p.konum] as const));
  const zorunlu = listendeKutulari(sonuc, olcek);
  return sonuc
    .filter((p) => p.v40Bicim === 'nokta' && ilk.has(p.id))
    .map((p) => {
      const k = ilk.get(p.id)!;
      const g = ekran(k, olcek);
      return { d: Math.hypot((p.konum.lng - k.lng) * olcek, (p.konum.lat - k.lat) * olcek), altinda: zorunlu.some((z) => cakisir(v40GovdeKutusu(p, g.x, g.y), z)) };
    });
}

/** Nokta kutusu, gerçek konumunda altında kaldığı zorunlu kutulardan birinin dışında ve kenarına yapışık mı (kenardan ≤ 2 pt). */
function kenaraYapisik(n: HaritaPini, gercek: Konum, zorunlu: readonly Kutu[], olcek: number): boolean {
  const g = ekran(gercek, olcek);
  const s = ekran(n.konum, olcek);
  const ilk = v40GovdeKutusu(n, g.x, g.y);
  const k = v40GovdeKutusu(n, s.x, s.y);
  return zorunlu
    .filter((z) => cakisir(ilk, z))
    .some((z) => !cakisir(k, z) && Math.min(Math.abs(k.y2 - z.y1), Math.abs(k.y1 - z.y2), Math.abs(k.x2 - z.x1), Math.abs(k.x1 - z.x2)) <= 2 + 1e-6);
}

describe('#1291 KK4: nokta kayması en çok 20 pt (#1326: zorunlu adın altındaki nokta hariç)', () => {
  it("denenen her kayma 20 pt'yi geçmez; ilk aday yerinde", () => {
    expect(NOKTA_KAYMA_SINIRI).toBe(20);
    expect(ZORUNLU_NOKTA_KAYMA_SINIRI).toBe(32);
    expect(NOKTA_KAYMALARI[0]).toEqual([0, 0]);
    for (const [dx, dy] of NOKTA_KAYMALARI) expect(Math.hypot(dx, dy)).toBeLessThanOrEqual(20);
    // 20 pt'ye kadar: 20 pt dikey / yatay ve 14 pt çapraz denenir.
    expect(NOKTA_KAYMALARI).toEqual(expect.arrayContaining([[0, 20], [0, -20], [20, 0], [-20, 0], [14, 14]]));
  });

  it("kalabalık haritada (çeşitli zoom) zorunlu kutunun altında olmayan hiçbir nokta 20 pt'den fazla kaymaz", () => {
    const r = rastgele(1291);
    const yerler = Array.from({ length: 160 }, (_, i) => yer(`p${i + 1}`, { lat: (r() - 0.5) * 0.02, lng: (r() - 0.5) * 0.02 }));
    // Arada listende (her zoomda adlı) yerler: noktalar onların adlarından da kaçar.
    const pinler = yerler.map((y, i) => oneri(y, i % 9 === 0));
    let enCok = 0;
    let kayan = 0;
    let genis = 0;
    for (const olcek of [2_000, 5_000, 10_000, 20_000, 40_000]) {
      for (const { d, altinda } of kaymalar(pinler, v40Yerlesim({ pinler, olcek, uzak: false }), olcek)) {
        if (d > 0) kayan += 1;
        if (!altinda) enCok = Math.max(enCok, d);
        else if (d > NOKTA_KAYMA_SINIRI + 1e-6) genis += 1;
      }
    }
    expect(kayan).toBeGreaterThan(0);
    expect(enCok).toBeLessThanOrEqual(NOKTA_KAYMA_SINIRI + 1e-6);
    // Bu kalabalıkta zorunlu adın altındaki bazı noktalar 20 pt'nin ötesine çıkar (#1326 KK1 · KK2).
    expect(genis).toBeGreaterThan(0);
  });

  it('20 pt içinde boş yer yoksa zorunlu kutunun altında olmayan nokta yerinde kalır; hiçbiri gizlenmez', () => {
    // Aynı konumda 30 nokta: her aday kaymada bir nokta var (3 pt kuralı); kalanlar yerinde kalır.
    const yigin = Array.from({ length: 30 }, (_, i) => oneri(yer(`p${i + 1}`, pt(0, 0), { ad: '' })));
    const sonuc = v40Yerlesim({ pinler: yigin, olcek: OLCEK, uzak: false });
    expect(sonuc.filter((p) => p.v40Bicim === 'nokta')).toHaveLength(30);
    const k = kaymalar(yigin, sonuc, OLCEK);
    expect(Math.max(...k.map((x) => x.d))).toBeLessThanOrEqual(NOKTA_KAYMA_SINIRI + 1e-6);
    expect(k.filter((x) => x.d === 0).length).toBeGreaterThan(1);
  });
});

describe('#1326 KK1 · KK2: zorunlu adın altındaki nokta', () => {
  it("20 pt'de yer yoksa 32 pt içinde adın / gövdenin dışına (+2 pt) kayar", () => {
    // Listendenin uzun adı (sağda; solunda da bir yer var) noktanın üstünden geçer; adın 20 pt yukarısı ve aşağısı başka
    // listendelerin adıyla dolu.
    const AD = 'Uzun Bir Listende Yer Adı';
    const solda = oneri(yer('p5', pt(-80, 0), { no: 998 }));
    const l = oneri(yer('p2', pt(-20, 0), { ad: AD }), true);
    const ust = oneri(yer('p3', pt(-20, -18), { ad: AD }), true);
    const alt = oneri(yer('p4', pt(-20, 18), { ad: AD }), true);
    const nokta = oneri(yer('p1', pt(40, 0), { no: 999 }));
    const sonuc = v40Yerlesim({ pinler: [nokta, solda, l, ust, alt], olcek: OLCEK, uzak: false });
    const n = sonuc.find((p) => p.id === nokta.id)!;
    expect(n.v40Bicim).toBe('nokta');
    const [{ d, altinda }] = kaymalar([nokta], sonuc, OLCEK);
    expect(altinda).toBe(true);
    expect(d).toBeGreaterThan(NOKTA_KAYMA_SINIRI);
    expect(d).toBeLessThanOrEqual(ZORUNLU_NOKTA_KAYMA_SINIRI + 1e-6);
    const { x, y } = ekran(n.konum, OLCEK);
    for (const z of listendeKutulari(sonuc, OLCEK)) expect(cakisir(v40GovdeKutusu(n, x, y), z)).toBe(false);
  });

  it('32 pt içinde de yer yoksa kutunun kenarına yapışık (dışında) çizilir; gizlenmez, ad ve pinlerin altında', () => {
    // Noktanın çevresi (±40 pt) her zoomda adlı listende yerlerle dolu.
    const cevre: HaritaPini[] = [];
    let no = 2;
    for (let x = -40; x <= 40; x += 8) for (let y = -40; y <= 40; y += 8) if (x || y) cevre.push(oneri(yer(`p${no++}`, pt(x, y), { ad: 'Uzun Bir Listende Yer Adı' }), true));
    const nokta = oneri(yer('p1', pt(0, 0), { no: 999 }));
    const sonuc = v40Yerlesim({ pinler: [nokta, ...cevre], olcek: OLCEK, uzak: false });
    const n = sonuc.find((p) => p.id === nokta.id)!;
    expect(n.v40Bicim).toBe('nokta');
    const [{ d, altinda }] = kaymalar([nokta], sonuc, OLCEK);
    expect(altinda).toBe(true);
    expect(d).toBeGreaterThan(ZORUNLU_NOKTA_KAYMA_SINIRI);
    expect(kenaraYapisik(n, nokta.konum, listendeKutulari(sonuc, OLCEK), OLCEK)).toBe(true);
    const listende = sonuc.find((p) => p.v40Bicim === 'listende')!;
    expect(pinZ(n)).toBeLessThan(pinZ(listende));
  });
});

describe('#1291 KK2: yol tarifi modu', () => {
  const OTEL = { lat: 40.735, lng: 31.607 };
  const kuzey = (km: number) => ({ lat: OTEL.lat + km / 111.2, lng: OTEL.lng });

  it("11 km'lik yerde driving", () => {
    const y = kuzey(11);
    expect(Math.round(mesafeM(OTEL, y) / 1000)).toBe(11);
    expect(yolTarifiModu(OTEL, y)).toBe('driving');
  });

  it('yürüme eşiğinin (40 dk) altında walking, üstünde driving; referans yoksa walking', () => {
    expect(yolTarifiModu(OTEL, kuzey(0.5))).toBe('walking');
    // 40 dk yürüme ≈ 3 km yol ≈ 2,3 km kuş uçuşu (× 1,3 dolambaç).
    expect(yolTarifiModu(OTEL, kuzey(2.2))).toBe('walking');
    expect(yolTarifiModu(OTEL, kuzey(2.4))).toBe('driving');
    expect(yolTarifiModu(null, kuzey(11))).toBe('walking');
  });
});
