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
    const p = planKur(dort, gunler(2));
    expect(p.atanmamis).toEqual([]);
    const sayilar = p.gunler.map((g) => g.mekanlar.length).sort();
    expect(sayilar).toEqual([1, 3]);
    const tek = p.gunler.find((g) => g.mekanlar.length === 1)!.mekanlar[0].id;
    const ilk = p.gunler.find((g) => g.mekanlar.length === 3)!;
    // Taşınan, üçlünün her birinden daha uzak olandır (zincirin ucu).
    expect(['k1', 'k4']).toContain(tek);
    expect(ilk.mekanlar.map((x) => x.id)).not.toContain(tek);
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

  it('KK5: "Neden bu gün?" satırı yeni kurala göre', () => {
    const ad = (id: string) => ({ ulucami: 'Kubbealtı', muze: 'Müze', k3: null })[id];
    expect(gerekceMetni({ tur: 'kapali', gunIndex: 2, yakinlar: ['ulucami'] }, ad)).toBe('Kapalı olduğu için 2. güne, yakınındaki Kubbealtı ile');
    expect(gerekceMetni({ tur: 'kapali', gunIndex: 3, yakinlar: [] }, ad)).toBe('Kapalı olduğu için 3. güne');
    expect(gerekceMetni({ tur: 'kapali', gunIndex: 2, yakinlar: ['ulucami', 'muze'] }, ad)).toBe('Kapalı olduğu için 2. güne, yakınındaki Kubbealtı ve 1 yer ile');
    expect(gerekceMetni({ tur: 'kapali', gunIndex: 2, yakinlar: ['k3', 'muze'] }, ad)).toBe('Kapalı olduğu için 2. güne, yakınındaki 2 yerle birlikte');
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
    // Ölçüm (PR'da önce/sonra): gün içi ortalama ikili uzaklık. Bir gün en çok iki küme taşır (8 sa).
    expect(gunIciOrtalamaKm(p)).toBeLessThan(4);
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
