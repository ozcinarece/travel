// #1291 (#1289 küçükleri): KK4 nokta en çok 20 pt kayar, yer yoksa yerinde kalır ve altta çizilir; KK2 yol tarifi modu Plan /
// Gezi'nin bacak kuralıyla (yürüme 40 dk'yı aşarsa araba). Yer adları ve konumlar uydurmadır.
import { describe, expect, it } from '@jest/globals';

import { mesafeM, pinZ } from '@/components/harita/geo';
import type { HaritaPini, Konum } from '@/components/harita/tipler';
import type { V24Yer } from '@/features/yerler/haritaV24';
import { NOKTA_KAYMA_SINIRI, NOKTA_KAYMALARI, v40OneriPini, v40Yerlesim, yolTarifiModu } from '@/features/yerler/haritaV40';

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

/** Noktanın girdideki konumundan kayması (pt; enlem 0 çevresinde, cos ≈ 1). */
function kaymalar(girdi: readonly HaritaPini[], sonuc: readonly HaritaPini[], olcek: number) {
  const ilk = new Map(girdi.map((p) => [p.id, p.konum] as const));
  return sonuc
    .filter((p) => p.v40Bicim === 'nokta')
    .map((p) => {
      const k = ilk.get(p.id)!;
      return Math.hypot((p.konum.lng - k.lng) * olcek, (p.konum.lat - k.lat) * olcek);
    });
}

describe('#1291 KK4: nokta kayması en çok 20 pt', () => {
  it("denenen her kayma 20 pt'yi geçmez; ilk aday yerinde", () => {
    expect(NOKTA_KAYMA_SINIRI).toBe(20);
    expect(NOKTA_KAYMALARI[0]).toEqual([0, 0]);
    for (const [dx, dy] of NOKTA_KAYMALARI) expect(Math.hypot(dx, dy)).toBeLessThanOrEqual(20);
    // 20 pt'ye kadar: 20 pt dikey / yatay ve 14 pt çapraz denenir.
    expect(NOKTA_KAYMALARI).toEqual(expect.arrayContaining([[0, 20], [0, -20], [20, 0], [-20, 0], [14, 14]]));
  });

  it("kalabalık haritada (çeşitli zoom) hiçbir nokta 20 pt'den fazla kaymaz", () => {
    const r = rastgele(1291);
    const yerler = Array.from({ length: 160 }, (_, i) => yer(`p${i + 1}`, { lat: (r() - 0.5) * 0.02, lng: (r() - 0.5) * 0.02 }));
    // Arada listende (her zoomda adlı) yerler: noktalar onların adlarından da kaçar.
    const pinler = yerler.map((y, i) => oneri(y, i % 9 === 0));
    let enCok = 0;
    let kayan = 0;
    for (const olcek of [2_000, 5_000, 10_000, 20_000, 40_000]) {
      const k = kaymalar(pinler, v40Yerlesim({ pinler, olcek, uzak: false }), olcek);
      kayan += k.filter((d) => d > 0).length;
      enCok = Math.max(enCok, ...k);
    }
    expect(kayan).toBeGreaterThan(0);
    expect(enCok).toBeLessThanOrEqual(NOKTA_KAYMA_SINIRI + 1e-6);
  });

  it('20 pt içinde boş yer yoksa nokta yerinde kalır ve ad / pinlerin altında çizilir', () => {
    // Noktanın çevresi (±40 pt) her zoomda adlı listende yerlerle dolu.
    const cevre: HaritaPini[] = [];
    let no = 2;
    for (let x = -40; x <= 40; x += 8) for (let y = -40; y <= 40; y += 8) if (x || y) cevre.push(oneri(yer(`p${no++}`, pt(x, y), { ad: 'Uzun Bir Listende Yer Adı' }), true));
    const nokta = oneri(yer('p1', pt(0, 0), { no: 999 }));
    const sonuc = v40Yerlesim({ pinler: [nokta, ...cevre], olcek: OLCEK, uzak: false });
    const n = sonuc.find((p) => p.id === nokta.id)!;
    expect(n.v40Bicim).toBe('nokta');
    expect(n.konum).toEqual(nokta.konum);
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
