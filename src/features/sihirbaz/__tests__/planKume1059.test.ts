// #1059: otomatik plan yerleri önce yakınlığa göre kümeler (Ece canlı, Bolu: "İki dip dibe yer varsa birini neden ikinci
// güne atıyorsun? Kapalı diyelim, ikisini de ikinci güne at o zaman."). Koordinatlar test için seçilmiş yaklaşık noktalar
// (Google verisi değil). Yol kuş uçuşu tahmini; istek yok.
import { describe, expect, it } from '@jest/globals';

import { mesafeM } from '@/components/harita/geo';
import { dengeliGun, GUN_KAPASITE_SA, kestirimYuruyusSn, type OneriGunu } from '@/schedule/tempo';

import { gerekceMetni, GUN_KAPASITESI_DK, planKur, yakinKumeler, yakinMi, type KonumluMekan, type PlanGunu, type PlanSonucu } from '../planKur';

const m = (id: string, lat: number, lng: number, dakika = 60, ek: Partial<KonumluMekan> = {}): KonumluMekan => ({ id, lat, lng, dakika, ...ek });
const gunler = (n: number, haftaGunleri?: number[]): PlanGunu[] =>
  Array.from({ length: n }, (_, i) => ({ id: `g${i + 1}`, index: i + 1, ...(haftaGunleri ? { haftaGunu: haftaGunleri[i] } : {}) }));
const gunu = (p: PlanSonucu, id: string) => p.gunler.findIndex((g) => g.mekanlar.some((x) => x.id === id));

// Bolu merkez: Ulu Camii ile müze dip dibe (~250 m); iki yer ~1 km kuzey/güneyde (aynı 1,5 km bölgesi, yürüme kümesi değil).
const ulucami = m('ulucami', 40.7355, 31.6078);
const muze = m('muze', 40.734, 31.605);
const kuzey = m('kuzey', 40.7445, 31.6078);
const guney = m('guney', 40.7265, 31.6078);

/** 3 günlük 15 yer: Bolu çevresinde 5 küme (her biri ~200 m içinde üç yer, kümeler arası 3–9 km). Girdi karışık sırada. */
const BOLU_15: KonumluMekan[] = (() => {
  const kumeler: [string, number, number][] = [
    ['a', 40.7355, 31.6078],
    ['b', 40.656, 31.628],
    ['c', 40.76, 31.59],
    ['d', 40.73, 31.68],
    ['e', 40.7, 31.55],
  ];
  const yerler: KonumluMekan[] = [];
  for (let i = 0; i < 3; i++) {
    for (const [ad, lat, lng] of kumeler) yerler.push(m(`${ad}${i + 1}`, lat + (i - 1) * 0.0012, lng + (i - 1) * 0.0015));
  }
  return yerler;
})();

/**
 * KK4 (Ürün ölçüsü): 3 günlük 15 yer, farklı büyüklükte kümeler (4 + 3 + 3 + 2 + 2 + 1; küme içi ~200 m). Her büyük küme ~1,2 km
 * ötesindeki küçük bir kümeyle eşli (a–f, b–d, c–e); eşler birbirinden 9–15 km uzakta.
 * 5 × 3 eşit kümede gün başına fark ≤ 2 matematiksel olarak kümeleri bölmeden olmaz (6-6-3); bu senaryoda olur.
 */
const BOLU_15_KARMA: KonumluMekan[] = (() => {
  const kumeler: [string, number, number, number][] = [
    ['a', 40.7355, 31.6078, 4],
    ['b', 40.656, 31.628, 3],
    ['c', 40.76, 31.5, 3],
    ['d', 40.667, 31.628, 2],
    ['e', 40.771, 31.5, 2],
    ['f', 40.7465, 31.6078, 1],
  ];
  const yerler: KonumluMekan[] = [];
  for (let i = 0; i < 4; i++) {
    for (const [ad, lat, lng, n] of kumeler) if (i < n) yerler.push(m(`${ad}${i + 1}`, lat + (i - 1) * 0.0012, lng + (i - 1) * 0.0015));
  }
  return yerler;
})();

/** KK4: gün içi ortalama ikili uzaklık (km), günlerin ortalaması (en az iki yerli günler). */
function gunIciOrtalamaKm(p: PlanSonucu): number {
  const ortalamalar = p.gunler
    .map((g) => g.mekanlar.filter((x): x is KonumluMekan => x.lat != null && x.lng != null))
    .filter((l) => l.length >= 2)
    .map((l) => {
      let toplam = 0;
      let n = 0;
      for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
        toplam += mesafeM(l[i], l[j]);
        n += 1;
      }
      return toplam / n / 1000;
    });
  return ortalamalar.reduce((t, x) => t + x, 0) / ortalamalar.length;
}

describe('#1059 KK1 yakın küme', () => {
  it('eşik: ≤ 800 m kuş uçuşu ya da ≤ 10 dk yürüyüş tahmini', () => {
    expect(yakinMi(ulucami, muze)).toBe(true);
    expect(mesafeM(ulucami, kuzey)).toBeGreaterThan(800);
    expect(kestirimYuruyusSn(ulucami, kuzey)).toBeGreaterThan(10 * 60);
    expect(yakinMi(ulucami, kuzey)).toBe(false);
    expect(yakinKumeler([ulucami, kuzey, muze, guney]).map((k) => k.map((x) => x.id))).toEqual([['ulucami', 'muze'], ['kuzey'], ['guney']]);
  });

  it('KK4: Bolu’da dip dibe iki yer farklı günlere düşmez (2 gün, 4 yer)', () => {
    // Batı → müze → Ulu Camii → doğu zinciri (aynı 1,5 km bölgesi). Eski kural (#665 kota 2-2) gezme sırasını ortadan bölüp
    // müzeyi 1., Ulu Camii'yi 2. güne koyuyordu (Ece'nin gördüğü).
    const bati = m('bati', 40.7345, 31.593);
    const dogu = m('dogu', 40.7355, 31.6195);
    const zincir = planKur([dogu, ulucami, bati, muze], gunler(2));
    expect(zincir.atanmamis).toEqual([]);
    expect(gunu(zincir, 'ulucami')).toBe(gunu(zincir, 'muze'));
    const p = planKur([kuzey, ulucami, guney, muze], gunler(2));
    expect(p.atanmamis).toEqual([]);
    expect(gunu(p, 'ulucami')).toBe(gunu(p, 'muze'));
    // Her girdi sırasında aynı.
    const ters = planKur([muze, guney, ulucami, kuzey], gunler(2));
    expect(gunu(ters, 'ulucami')).toBe(gunu(ters, 'muze'));
  });

  it('küme bölünmez; kapasite yetmezse en uzak yer taşınır', () => {
    // Dip dibe dört yer, her biri 150 dk: bir güne en çok üçü sığar (8 sa). İlk yerleşenden en uzak olan ertesi güne.
    const dort = [m('k1', 40.7355, 31.6078, 150), m('k2', 40.7362, 31.6085, 150), m('k3', 40.7369, 31.6092, 150), m('k4', 40.7376, 31.6099, 150)];
    expect(yakinKumeler(dort)).toHaveLength(1);
    const p = planKur(dort, gunler(1));
    expect(p.gunler[0].mekanlar).toHaveLength(3);
    // Dışarıda kalan, ilk yerleşenden en uzak olan (zincirin ucu).
    expect(p.atanmamis.map((x) => x.id)).toEqual(['k4']);
  });

  it('dengeli gün önerisi: dip dibe durağı olan gün, daha az dolu uzak günün önüne geçer', () => {
    const gun = (id: string, index: number, duraklar: { lat: number; lng: number }[], planliDk: number): OneriGunu => ({ id, index, duraklar, durakSayisi: duraklar.length, planliDk });
    // g1'de müze (250 m) var ve 5 sa dolu; g2 2 km ötede ve 1 sa → yine g1 (eski puan g2'yi seçerdi).
    expect(dengeliGun(ulucami, [gun('g1', 1, [muze], 300), gun('g2', 2, [{ lat: 40.7535, lng: 31.6078 }], 60)])).toBe('g1');
    // ~7 saati geçen gün dip dibe olsa da önerilmez (kapasite).
    expect(dengeliGun(ulucami, [gun('g1', 1, [muze], 430), gun('g2', 2, [], 0)])).toBe('g2');
  });
});

describe('#1059 KK2 kapalı yer yakınlarıyla taşınır', () => {
  // 1. gün Pazartesi (Google 1), 2. gün Salı (2).
  const PZT = 1;
  it('KK4: Pazartesi kapalı müze Salı’ya giderken dip dibe Ulu Camii de onunla gider', () => {
    const kapali = { ...muze, kapaliGunler: [PZT] };
    for (const girdi of [
      [ulucami, kapali, kuzey],
      [kapali, ulucami, kuzey],
    ]) {
      const p = planKur(girdi, gunler(2, [PZT, 2]));
      expect(p.atanmamis).toEqual([]);
      expect(gunu(p, 'muze')).toBe(1);
      expect(gunu(p, 'ulucami')).toBe(1);
      expect(gunu(p, 'kuzey')).toBe(0);
      expect(p.gerekceler.get('muze')).toEqual({ tur: 'kapali', gunIndex: 2, yakinlar: ['ulucami'] });
    }
  });

  it('komşu taşınılan gün kendisi kapalıysa yerinde kalır', () => {
    const p = planKur([{ ...muze, kapaliGunler: [PZT] }, { ...ulucami, kapaliGunler: [2] }], gunler(2, [PZT, 2]));
    expect(gunu(p, 'muze')).toBe(1);
    expect(gunu(p, 'ulucami')).toBe(0);
    expect(p.gerekceler.get('muze')?.yakinlar).toEqual([]);
  });

  it('KK5 / #1071 KK6: "neden bu gün" satırı yeni kurala göre (gün numarası yok)', () => {
    const ad = (id: string) => ({ ulucami: 'Kubbealtı', muze: 'Müze', k3: null })[id];
    expect(gerekceMetni({ tur: 'kapali', gunIndex: 2, yakinlar: ['ulucami'] }, ad)).toBe('Kapalı olduğu için bu güne alındı, yakınındaki Kubbealtı ile');
    expect(gerekceMetni({ tur: 'kapali', gunIndex: 3, yakinlar: [] }, ad)).toBe('Kapalı olduğu için bu güne alındı');
    expect(gerekceMetni({ tur: 'kapali', gunIndex: 2, yakinlar: ['ulucami', 'muze'] }, ad)).toBe('Kapalı olduğu için bu güne alındı, yakınındaki Kubbealtı ve 1 yer ile');
    expect(gerekceMetni({ tur: 'kapali', gunIndex: 2, yakinlar: ['k3', 'muze'] }, ad)).toBe('Kapalı olduğu için bu güne alındı, yakınındaki Müze ve 1 yer ile'); // #1184 KK2: adı bilinen ilk komşu
  });
});

describe('#1059 KK3 · KK4 · KK6 günler', () => {
  it('KK4: 3 gün 15 yer — her gün coğrafi olarak toplu; hiçbir küme bölünmez', () => {
    const p = planKur(BOLU_15, gunler(3));
    expect(p.atanmamis).toEqual([]);
    const kume = (id: string) => id[0];
    for (const k of ['a', 'b', 'c', 'd', 'e']) {
      expect(new Set(p.gunler.filter((g) => g.mekanlar.some((x) => kume(x.id) === k)).map((g) => g.gunId)).size).toBe(1);
    }
    // Eşit 5 × 3 kümede kümeler bölünmeden günler 6-6-3 olur (fark 3; KK1a ikilileri ayırmaz).
    expect(gunIciOrtalamaKm(p)).toBeLessThan(2.6);
  });

  it('KK4 (Ürün ölçüsü): 3 gün 15 karma yer — gün içi ort. ikili uzaklık < 2,6 km, gün başına yer farkı ≤ 2, küme bölünmez', () => {
    const p = planKur(BOLU_15_KARMA, gunler(3));
    expect(p.atanmamis).toEqual([]);
    const sayilar = p.gunler.map((g) => g.mekanlar.length);
    expect(Math.max(...sayilar) - Math.min(...sayilar)).toBeLessThanOrEqual(2);
    for (const k of ['a', 'b', 'c', 'd', 'e', 'f']) {
      expect(new Set(p.gunler.filter((g) => g.mekanlar.some((x) => x.id[0] === k)).map((g) => g.gunId)).size).toBe(1);
    }
    expect(gunIciOrtalamaKm(p)).toBeLessThan(2.6);
  });

  it('KK3: gün içi sıra en kısa yol — kümenin yerleri ardışık, küme arasında tek geçiş', () => {
    const p = planKur(BOLU_15, gunler(3));
    p.gunler.forEach((g) => {
      const sira = g.mekanlar.map((x) => x.id[0]);
      const gecis = sira.filter((k, i) => i > 0 && k !== sira[i - 1]).length;
      expect(gecis).toBe(new Set(sira).size - 1);
    });
  });

  it('KK6: Planı kur’dan çıkan hiçbir gün 8 saati aşmaz; sığmayanlar atanmamış ("K yer sığmıyor")', () => {
    expect(GUN_KAPASITESI_DK).toBe(GUN_KAPASITE_SA * 60);
    expect(GUN_KAPASITE_SA).toBe(8);
    // 30 yer × 75 dk: 3 güne sığmaz.
    const cok = Array.from({ length: 30 }, (_, i) => m(`y${i}`, 40.70 + (i % 6) * 0.01, 31.55 + Math.floor(i / 6) * 0.02, 75));
    const otel = { lat: 40.73, lng: 31.6 };
    for (const baslangic of [null, otel]) {
      const p = planKur(cok, gunler(3), { baslangic });
      expect(p.atanmamis.length).toBeGreaterThan(0);
      expect(p.gunler.reduce((t, g) => t + g.mekanlar.length, 0) + p.atanmamis.length).toBe(30);
      p.gunler.forEach((g) => expect(g.ziyaretDk + g.yolDk).toBeLessThanOrEqual(8 * 60));
    }
    // 9 saatlik eski kapasiteyle sığan 7 × 70 dk dip dibe yer artık tek güne sığmaz.
    const yedi = Array.from({ length: 7 }, (_, i) => m(`z${i}`, 40.7355 + i * 0.0005, 31.6078, 70));
    const p = planKur(yedi, gunler(1));
    expect(p.gunler[0].ziyaretDk + p.gunler[0].yolDk).toBeLessThanOrEqual(480);
    expect(p.atanmamis).toHaveLength(1);
  });
});

// İnceleme senaryoları (PR #1067): zincirleme küme, kümeler arası denge (#665), gerekçe ve komşu kapalılığı.
const ADIM = 600 / 111_200;
/** Kuzeye doğru 600 m arayla `n` yer (uçtan uca zincir; her ardışık ikili dip dibe). */
const zincir = (n: number, on = 'z', dakika = 60): KonumluMekan[] => Array.from({ length: n }, (_, i) => m(`${on}${i}`, 40.7 + i * ADIM, 31.6, dakika));
const sayilar = (p: PlanSonucu) => p.gunler.map((g) => g.mekanlar.length);

describe('#1059 inceleme: zincir ve denge', () => {
  it('E1: 600 m arayla 10 yer tek zincir, yalnız z9 Pazartesi kapalı → Pazartesi boş kalmaz', () => {
    const z = zincir(10);
    z[9] = { ...z[9], kapaliGunler: [1] };
    const p = planKur(z, gunler(3, [1, 2, 3]));
    expect(p.atanmamis).toEqual([]);
    expect(sayilar(p).every((n) => n >= 3)).toBe(true);
    expect(gunu(p, 'z9')).not.toBe(0);
    // z9'un doğrudan yakını z8 onunla aynı günde.
    expect(gunu(p, 'z8')).toBe(gunu(p, 'z9'));
  });

  it('E2: Bolu merkezi 7 dip dibe yer / 4 gün → tek güne yığılmaz (#665), boş gün yok', () => {
    const yedi = Array.from({ length: 7 }, (_, i) => m(`b${i}`, 40.7355 + (i % 3) * 0.0015, 31.6078 + Math.floor(i / 3) * 0.002));
    expect(yakinKumeler(yedi)).toHaveLength(1);
    const p = planKur(yedi, gunler(4));
    expect(p.atanmamis).toEqual([]);
    expect(Math.max(...sayilar(p))).toBeLessThanOrEqual(3);
    expect(sayilar(p).every((n) => n >= 1)).toBe(true);
  });

  it('E2: 600 m arayla 12 yer / 4 gün → 3-3-3-3, her gün zincirin ardışık parçası', () => {
    const p = planKur(zincir(12), gunler(4));
    expect(sayilar(p)).toEqual([3, 3, 3, 3]);
    p.gunler.forEach((g) => {
      const no = g.mekanlar.map((x) => Number(x.id.slice(1))).sort((a, b) => a - b);
      expect(no[no.length - 1] - no[0]).toBe(2);
    });
  });

  it('E2: mevcut duraklı gün + 6 dip dibe yeni yer / 3 gün → mevcut gün kotasını aşmaz', () => {
    const mevcut = new Map([['g1', [m('x', 40.7, 31.6)]]]);
    const p = planKur(zincir(6), gunler(3), { mevcut });
    expect(p.atanmamis).toEqual([]);
    const toplam = sayilar(p).map((n, i) => n + (i === 0 ? 1 : 0));
    expect(Math.max(...toplam) - Math.min(...toplam)).toBeLessThanOrEqual(2);
    expect(toplam[0]).toBeLessThanOrEqual(3);
  });

  it('E2: iki uzak küme 3 + 3 / 4 gün → boş gün yok, hiçbir gün iki kümeyi karıştırmaz', () => {
    const a = zincir(3, 'a');
    const b = zincir(3, 'b').map((x) => ({ ...x, lng: x.lng + 0.1 }));
    const p = planKur([...a, ...b], gunler(4));
    expect(sayilar(p).every((n) => n >= 1)).toBe(true);
    p.gunler.forEach((g) => expect(new Set(g.mekanlar.map((x) => x.id[0])).size).toBe(1));
  });

  it('O2: gerekçe yalnız atlanma nedeni kendi kapalılığıysa (z0 Pzt, z9 Sal kapalı)', () => {
    const z = zincir(10);
    z[0] = { ...z[0], kapaliGunler: [1] };
    z[9] = { ...z[9], kapaliGunler: [2] };
    const p = planKur(z, gunler(3, [1, 2, 3]));
    const g0 = p.gerekceler.get('z0');
    const z0Gunu = p.gunler[gunu(p, 'z0')].index;
    expect(z0Gunu).not.toBe(1);
    expect(gunu(p, 'z9')).not.toBe(1);
    // Gerekçe varsa z0'un gerçekten kondu günü söyler ve yalnız kendi kapalı günü (Pazartesi) atlandıysa yazılır: "2. güne".
    if (g0) expect(g0.gunIndex).toBe(2);
    if (z0Gunu === 3) expect(g0).toBeUndefined();
  });

  it('O3: komşunun kapalı olduğu gün, diğer gün kota/kapasite yüzünden uygun değilse atlanmaz', () => {
    // 2. gün mevcut durakla ~7,5 sa dolu (yeni yer almaz). Müze Pazartesi kapalı; Ulu Camii Pazartesi'den kaçmamalı.
    const mevcut = new Map([['g2', [m('dolu', 40.9, 31.9, 450)]]]);
    const p = planKur([ulucami, { ...muze, kapaliGunler: [1] }], gunler(2, [1, 2]), { mevcut });
    expect(gunu(p, 'ulucami')).toBe(0);
  });

  it('K2: sığmayan komşu atlanır, sonraki küçük komşu yine bloğa girer', () => {
    const bas = m('bas', 40.7355, 31.6078, 60);
    const buyuk = m('buyuk', 40.7358, 31.6078, 430);
    const kucuk = m('kucuk', 40.7375, 31.6078, 30);
    const p = planKur([bas, buyuk, kucuk], gunler(1));
    expect(p.gunler[0].mekanlar.map((x) => x.id).sort()).toEqual(['bas', 'kucuk']);
    expect(p.atanmamis.map((x) => x.id)).toEqual(['buyuk']);
  });
});

// Ürün "değişiklik iste" (PR #1067): KK1a–KK1c, aynı yer hem planda hem "sığmıyor"da, gerekçe yalnız gerçek kapalılıkta.
describe('#1059 Ürün incelemesi', () => {
  it('KK1b: 600 m arayla 10 yer / 4 gün → 3-3-2-2, her gün zincirin ardışık parçası', () => {
    const p = planKur(zincir(10), gunler(4));
    expect(sayilar(p)).toEqual([3, 3, 2, 2]);
    p.gunler.forEach((g) => {
      const no = g.mekanlar.map((x) => Number(x.id.slice(1))).sort((a, b) => a - b);
      expect(no[no.length - 1] - no[0]).toBe(no.length - 1);
    });
  });

  it('KK1b: zincir en uzun bağından bölünür (4. ile 5. arası 750 m, diğerleri 300 m; 8 yer / 2 gün)', () => {
    const yerler = [0, 300, 600, 900, 1650, 1950, 2250, 2550].map((d, i) => m(`z${i}`, 40.7 + d / 111_200, 31.6));
    const p = planKur(yerler, gunler(2));
    expect(p.gunler.map((g) => g.mekanlar.map((x) => x.id).sort())).toEqual([
      ['z0', 'z1', 'z2', 'z3'],
      ['z4', 'z5', 'z6', 'z7'],
    ]);
  });

  it('KK1b: en uzun bağ günün payından bir eksikteyse sınır oraya kayar (z2–z3 arası 750 m, 7 yer / 2 gün)', () => {
    const yerler = [0, 300, 600, 1350, 1650, 1950, 2250].map((d, i) => m(`z${i}`, 40.7 + d / 111_200, 31.6));
    const p = planKur(yerler, gunler(2));
    expect(p.gunler[0].mekanlar.map((x) => x.id).sort()).toEqual(['z0', 'z1', 'z2']);
  });

  it('KK1a: kesim yerinde dip dibe olmayan boşluk varsa dip dibe ikili ayrılmaz', () => {
    // Her ikili kendi içinde 200 m, ikililer arası 1 km; 3 ikili / 2 gün → hiçbir ikili bölünmez.
    const yerler = [0, 200, 1200, 1400, 2400, 2600].map((d, i) => m(`p${Math.floor(i / 2)}${i % 2}`, 40.7 + d / 111_200, 31.6));
    const p = planKur(yerler, gunler(2));
    for (const ikili of ['p0', 'p1', 'p2']) expect(gunu(p, `${ikili}0`)).toBe(gunu(p, `${ikili}1`));
  });

  it('KK1c: boş gün varken hiçbir güne ceil(yer / gün) + 1’den fazla yer konmaz (rastgele 200 senaryo)', () => {
    let tohum = 1059;
    const rastgele = () => (tohum = (tohum * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    for (let s = 0; s < 200; s++) {
      const gun = 2 + Math.floor(rastgele() * 4);
      const n = 2 + Math.floor(rastgele() * 14);
      const merkezler = Array.from({ length: 1 + Math.floor(rastgele() * 4) }, () => [40.7 + rastgele() * 0.1, 31.5 + rastgele() * 0.1]);
      const yerler = Array.from({ length: n }, (_, i) => {
        const [la, ln] = merkezler[i % merkezler.length];
        return m(`r${i}`, la + (rastgele() - 0.5) * 0.012, ln + (rastgele() - 0.5) * 0.012, 30 + Math.floor(rastgele() * 4) * 15);
      });
      const p = planKur(yerler, gunler(gun));
      const sayi = sayilar(p);
      if (sayi.some((x) => x === 0)) expect(Math.max(...sayi)).toBeLessThanOrEqual(Math.ceil((n - p.atanmamis.length) / gun) + 1);
      // Hiçbir yer hem günde hem "sığmıyor"da değil.
      const gunde = new Set(p.gunler.flatMap((g) => g.mekanlar.map((x) => x.id)));
      p.atanmamis.forEach((x) => expect(gunde.has(x.id)).toBe(false));
      expect(gunde.size + p.atanmamis.length).toBe(n);
    }
  });

  it('Madde 2: sırası gelip sığmayan yer, sonradan komşusunun bloğuyla güne girmez (hem planda hem "sığmıyor"da olmaz)', () => {
    // 1. gün mevcut durak 385 dk. x 2,25 km'de (yürüyüş ~39 dk → sığmaz), m 2,6 km'de (araç ~12 dk → sığar), x–m 350 m.
    const mevcut = new Map([['g1', [m('dolu', 40.0, 32.0, 385)]]]);
    const x = m('x', 40.0 + 2250 / 111_200, 32.0, 60);
    const mm = m('m', 40.0 + 2600 / 111_200, 32.0, 15);
    const p = planKur([x, mm], gunler(1), { mevcut });
    expect(p.gunler[0].mekanlar.map((y) => y.id)).toEqual(['m']);
    expect(p.atanmamis.map((y) => y.id)).toEqual(['x']);
  });

  it('Madde 4: "Kapalı olduğu için" yalnız gerçek kapalılık atlamasında; kota ya da uzaklık yüzünden taşınana yazılmaz', () => {
    // Kota: 4 uzak yer / 2 gün (hepsi yalnız Çarşamba kapalı, gezide Çarşamba yok); 2. güne kota yüzünden gidenlere gerekçe yok.
    const uzak = [0, 2, 4, 6].map((km, i) => m(`u${i}`, 40.7 + km / 111.2, 31.6, 60, { kapaliGunler: [3] }));
    expect(planKur(uzak, gunler(2, [1, 2])).gerekceler.size).toBe(0);
    // Uzaklık (#903): 1. günde uzak bir durak var, 2. gün boş; yer 2. güne gider ama 1. gün kapalı değil → gerekçe yok.
    const mevcut = new Map([['g1', [m('v', 40.7, 31.6)]]]);
    const uzaklik = planKur([m('w', 40.75, 31.6, 60, { kapaliGunler: [3] })], gunler(2, [1, 2]), { mevcut });
    expect(gunu(uzaklik, 'w')).toBe(1);
    expect(uzaklik.gerekceler.size).toBe(0);
    // Gerçek kapalılık: 1. gün kapalı → 2. güne, gerekçe "2. güne".
    const kapali = planKur([m('k', 40.7, 31.6, 60, { kapaliGunler: [1] }), m('l', 40.75, 31.6)], gunler(2, [1, 2]));
    expect(kapali.gerekceler.get('k')).toEqual({ tur: 'kapali', gunIndex: 2, yakinlar: [] });
    expect(kapali.gerekceler.has('l')).toBe(false);
  });
});

// #1084 (PR #1067 takibi): 400 dk örneği, ters sıra ve sabit tohumlu özellik testi.
describe('#1084 sığmayan yer ve özellik testi', () => {
  // 1. gün mevcut durak 400 dk (8 saate 80 dk kaldı). x 2,25 km'de (yürüyüş ~39 dk + 45 dk → 484 dk, sığmaz); m 2,6 km'de
  // (araç ~12 dk + 15 dk → 427 dk, sığar); x–m 350 m (yürüyüş ~6 dk → m'den sonra x: 478 dk, sığar).
  const mevcut400 = () => new Map([['g1', [m('dolu', 40.0, 32.0, 400)]]]);
  const x = m('x', 40.0 + 2250 / 111_200, 32.0, 45);
  const mm = m('m', 40.0 + 2600 / 111_200, 32.0, 15);

  it('KK1: 400 dk dolu gün, sıra [x, m] → gün [m], sığmayan [x]; aynı yer iki yerde değil', () => {
    const p = planKur([x, mm], gunler(1), { mevcut: mevcut400() });
    expect(p.gunler[0].mekanlar.map((y) => y.id)).toEqual(['m']);
    expect(p.atanmamis.map((y) => y.id)).toEqual(['x']);
    const gunde = new Set(p.gunler.flatMap((g) => g.mekanlar.map((y) => y.id)));
    p.atanmamis.forEach((y) => expect(gunde.has(y.id)).toBe(false));
  });

  it('KK2: sıra [m, x] → toplam 8 saatin içinde, ikisi de güne girer; sığmayan boş', () => {
    const p = planKur([mm, x], gunler(1), { mevcut: mevcut400() });
    expect(p.gunler[0].mekanlar.map((y) => y.id)).toEqual(['m', 'x']);
    expect(400 + p.gunler[0].ziyaretDk + p.gunler[0].yolDk).toBeLessThanOrEqual(GUN_KAPASITESI_DK);
    expect(p.atanmamis).toEqual([]);
  });

  /** KK3 üreteci: sabit tohumlu 500 senaryo (1–5 gün, 1–18 yer; her yer %20 olasılıkla gezinin bir gününde kapalı). */
  const kk3Senaryolari = () => {
    // mulberry32 (sabit tohum): 500 senaryonun hepsi birbirinden farklı (31 bitlik LCG'nin düşük bitleri kısa döngülü).
    let tohum = 1084;
    const rastgele = () => {
      tohum = (tohum + 0x6d2b79f5) | 0;
      let t = Math.imul(tohum ^ (tohum >>> 15), 1 | tohum);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return Array.from({ length: 500 }, () => {
      const gun = 1 + Math.floor(rastgele() * 5);
      const n = 1 + Math.floor(rastgele() * 18);
      // Gezi günleri ardışık hafta günleri (Google 0 = Pazar … 6 = Cumartesi).
      const ilk = Math.floor(rastgele() * 7);
      const haftaGunleri = Array.from({ length: gun }, (_, i) => (ilk + i) % 7);
      const merkezler = Array.from({ length: 1 + Math.floor(rastgele() * 4) }, () => [40.7 + rastgele() * 0.1, 31.5 + rastgele() * 0.1]);
      const yerler = Array.from({ length: n }, (_, i) => {
        const [la, ln] = merkezler[i % merkezler.length];
        const ek = rastgele() < 0.2 ? { kapaliGunler: [haftaGunleri[Math.floor(rastgele() * gun)]] } : {};
        return m(`r${i}`, la + (rastgele() - 0.5) * 0.012, ln + (rastgele() - 0.5) * 0.012, 30 + Math.floor(rastgele() * 4) * 15, ek);
      });
      return { gun, yerler, haftaGunleri, p: planKur(yerler, gunler(gun, haftaGunleri)) };
    });
  };

  it('KK3: 500 rastgele senaryo (%20 kapalı gün) → her yer tam bir kez (günde ya da "sığmıyor"da)', () => {
    for (const { yerler, p } of kk3Senaryolari()) {
      const kimlikler = [...p.gunler.flatMap((g) => g.mekanlar.map((y) => y.id)), ...p.atanmamis.map((y) => y.id)];
      expect(kimlikler.sort()).toEqual(yerler.map((y) => y.id).sort());
    }
  });

  it('KK3 tavan (#1087 KK2): hiçbir senaryoda boş gün varken ceil(yer / gün) + 1 aşılmaz', () => {
    const tavanIhlali: number[] = [];
    kk3Senaryolari().forEach(({ gun, yerler, p }, s) => {
      const sayi = sayilar(p);
      if (sayi.some((v) => v === 0) && Math.max(...sayi) > Math.ceil((yerler.length - p.atanmamis.length) / gun) + 1) tavanIhlali.push(s);
    });
    // #1087 öncesi s125 (5 gün, 17 yer) 7|0|0|4|6, s180 (4 gün, 16 yer) 5|5|6|0 idi: yoğun kümede komşusu kapalı gün atlanıyordu.
    expect(tavanIhlali).toEqual([]);
  });

  it('#1087 KK3: s125 ve s180 (yoğun küme, kapalı günler) → hiçbir gün boş değil, hiçbir yer kapalı olduğu güne düşmüyor', () => {
    const senaryolar = kk3Senaryolari();
    for (const s of [125, 180]) {
      const { gun, yerler, haftaGunleri, p } = senaryolar[s];
      const sayi = sayilar(p);
      expect(sayi).toHaveLength(gun);
      expect(sayi.every((v) => v > 0)).toBe(true);
      expect(p.atanmamis).toEqual([]);
      // Düzeltmeyle s125 → 3|4|5|2|3, s180 → 3|5|4|4.
      expect(sayi.reduce((a, b) => a + b, 0)).toBe(yerler.length);
      expect(Math.max(...sayi) - Math.min(...sayi)).toBeLessThanOrEqual(3);
      p.gunler.forEach((g) => g.mekanlar.forEach((y) => expect(y.kapaliGunler ?? []).not.toContain(haftaGunleri[g.index - 1])));
    }
  });
});
