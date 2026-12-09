import { describe, expect, it } from '@jest/globals';

import { GUN_KAPASITE_SA } from '@/features/plan/genelBakis';
import { bacakDk, bolgeler, durakDakikasi, enYakinKomsu, GUN_KAPASITESI_DK, gunDolulugu, planKur, secimOzeti, type KonumluMekan } from '../planKur';

// Eskişehir: Odunpazarı kümesi (birbirine ~300–600 m) ve Sazova kümesi (~5 km batıda).
const m = (id: string, lat: number, lng: number, dakika = 60): KonumluMekan => ({ id, lat, lng, dakika });
const odunpazari = [m('o1', 39.7637, 30.5243), m('o2', 39.7660, 30.5260), m('o3', 39.7620, 30.5280)];
const sazova = [m('s1', 39.7700, 30.4600, 120), m('s2', 39.7715, 30.4630, 90)];
const gunler = [
  { id: 'g1', index: 1 },
  { id: 'g2', index: 2 },
  { id: 'g3', index: 3 },
];

describe('planKur (#139 KK5)', () => {
  it('yakın mekanlar aynı bölgede; 5 km ötesi ayrı bölge', () => {
    const b = bolgeler([...odunpazari, ...sazova]);
    expect(b).toHaveLength(2);
    expect(b.map((g) => g.map((x) => x.id).sort())).toEqual([['o1', 'o2', 'o3'], ['s1', 's2']]);
  });

  it('bacak: kısa yürüme kesirli dakika (yuvarlama yok); 40 dk üstü araç tahmini', () => {
    const kisa = bacakDk(odunpazari[0], odunpazari[1]);
    expect(kisa.araba).toBe(false);
    expect(kisa.dk).toBeGreaterThan(0);
    expect(Number.isInteger(kisa.dk)).toBe(false);
    expect(bacakDk(odunpazari[0], { lat: 39.9, lng: 30.6 }).araba).toBe(true);
  });

  it('#665: gezme sırası günlere ardışık ve dengeli bölünür (5 mekan / 3 gün → 2-2-1); en kalabalık bölge önce', () => {
    // Kapasite 200 dk: Odunpazarı önce (en kalabalık bölge), kotası dolan gün atlanır. Sazova 90 + 120 tek güne sığmadığı
    // için gün sınırı bölge sınırına kaydırılmaz (kaydırılsa bir Sazova yeri atanmamış kalırdı); o3 ile s1 aynı gün.
    // #1267 KK1: araç bacağı Plan'ın tahminiyle (o3 → s1 kuş uçuşu ~5,9 km, yol ×1,4 ≈ 15 dk; eski taksi tahmini ~2 katıydı ve 60 + bacak + 120
    // 200'ü aşıyordu, o yüzden eskiden s2 seçilirdi).
    const p = planKur([...sazova, ...odunpazari], gunler, { kapasiteDk: 200 });
    expect(p.bolgeSayisi).toBe(2);
    expect(p.gunler.map((g) => g.mekanlar.length)).toEqual([2, 2, 1]);
    expect(p.gunler[0].mekanlar.map((x) => x.id).sort()).toEqual(['o1', 'o2']);
    // #1059 KK3: gün içi sıra en kısa yol (sıra kesin değil, içerik aynı).
    expect(p.gunler[1].mekanlar.map((x) => x.id).sort()).toEqual(['o3', 's1']);
    expect(p.gunler[2].mekanlar.map((x) => x.id)).toEqual(['s2']);
    expect(p.atanmamis).toEqual([]);
  });

  it('#665: tam günde (9 sa) bile tek güne yığılmaz; gün sınırı bölge sınırına kayar (araç bacağı yok)', () => {
    const p = planKur([...odunpazari, ...sazova], gunler);
    expect(p.gunler.map((g) => g.mekanlar.length)).toEqual([2, 1, 2]);
    expect(p.gunler[2].mekanlar.map((x) => x.id).sort()).toEqual(['s1', 's2']);
    expect(p.gunler.reduce((t, g) => t + g.ziyaretDk, 0)).toBe(390);
    p.gunler.forEach((g) => expect(g.ziyaretDk + g.yolDk).toBeLessThanOrEqual(GUN_KAPASITESI_DK));
    expect(p.gunler.every((g) => g.arabaBacagi === 0)).toBe(true);
  });

  it('günler biterse kalanlar atanmamış; tek başına güne sığmayan mekan atanmamış', () => {
    const p = planKur([...odunpazari, ...sazova], [{ id: 'g1', index: 1 }], { kapasiteDk: 200 });
    expect(p.gunler[0].mekanlar).toHaveLength(3);
    expect(p.atanmamis.map((x) => x.id).sort()).toEqual(['s1', 's2']);
    const dev = planKur([m('uzun', 39.76, 30.52, 600), ...odunpazari], [{ id: 'g1', index: 1 }]);
    expect(dev.atanmamis.map((x) => x.id)).toEqual(['uzun']);
    expect(dev.gunler[0].mekanlar).toHaveLength(3);
  });

  it('mevcut duraklar kapasiteyi doldurur; yeni mekanlar arkalarına eklenir (#141 Günlere dağıt)', () => {
    // 1. gün 500 dk dolu: yeni mekan sığmaz; #665 kota 1. günü sayar, kalan 3 mekan 2. ve 3. güne bölünür (kota aşımı en az duraklıya).
    const mevcut = new Map([['g1', [m('x', 39.7637, 30.5243, 500)]]]);
    const p = planKur(odunpazari, gunler, { mevcut });
    expect(p.gunler[0].mekanlar).toHaveLength(0);
    expect(p.gunler[1].mekanlar.length + p.gunler[2].mekanlar.length).toBe(3);
    expect(p.gunler[2].mekanlar.length).toBeGreaterThanOrEqual(1);
    expect(p.atanmamis).toEqual([]);
  });

  it('hiçbir güne sığmayan mekan önceki günün kalan kapasitesini boşa harcatmaz', () => {
    // Her gün 7 saat dolu (mevcut); 10 saatlik mekan hiçbir güne sığmaz ve kota kapmaz; 30 dk'lık mekan 1. günün kalanına girer.
    // (#1059 KK6: gün 8 sa; eski 8 saatlik mevcut gün artık 30 dk'yı alamaz, 7 saate indirildi.)
    const mevcut = new Map(gunler.map((g) => [g.id, [m(`dolu-${g.id}`, 39.7637, 30.5243, 420)]]));
    const p = planKur([m('dev', 39.7637, 30.5243, 600), m('kucuk', 39.7638, 30.5244, 30)], gunler, { mevcut });
    expect(p.atanmamis.map((x) => x.id)).toEqual(['dev']);
    expect(p.gunler[0].mekanlar.map((x) => x.id)).toEqual(['kucuk']);
  });

  it('en yakın komşu: başlangıçtan en yakına; başlangıç yoksa en batıdan', () => {
    expect(enYakinKomsu(odunpazari, { lat: 39.7621, lng: 30.5281 })[0].id).toBe('o3');
    expect(enYakinKomsu([...odunpazari, ...sazova], null)[0].id).toBe('s1');
  });

  it('seçim özeti: N mekan · K bölge · ~S saat (en az 1)', () => {
    expect(secimOzeti([])).toEqual({ mekan: 0, bolge: 0, saat: 0 });
    const o = secimOzeti([...odunpazari, ...sazova]);
    expect(o.mekan).toBe(5);
    expect(o.bolge).toBe(2);
    expect(o.saat).toBeGreaterThanOrEqual(7);
    expect(secimOzeti([m('k', 39.7, 30.5, 15)]).saat).toBe(1);
  });

  it('durak dakikası tam dakika (yuvarlama yok), 15–480', () => {
    expect(durakDakikasi(50)).toBe(50);
    expect(durakDakikasi(5)).toBe(15);
    expect(durakDakikasi(700)).toBe(480);
  });
});

// #401 (`Ekran07cIlOnerileri` A–B alt çubuğu): gün doluluğu ve gün çubukları; #1038 KK1: dolu saat.
describe('#401 gün doluluğu', () => {
  it('günler sırayla dolar; gösterim kapasitesi GUN_KAPASITE_SA (8 sa, #1049)', () => {
    const tek = [{ id: 'a', lat: 39.76, lng: 30.52, dakika: GUN_KAPASITE_SA * 60 * 1.2 }];
    expect(gunDolulugu(tek, 2)).toEqual({ dolu: 1.2, saat: Math.round((GUN_KAPASITE_SA * 1.2 * 60) / 60), cubuklar: [1, expect.closeTo(0.2, 5)] });
    expect(gunDolulugu([], 2)).toEqual({ dolu: 0, saat: 0, cubuklar: [0, 0] });
    expect(gunDolulugu(tek, 0).cubuklar).toEqual([]);
  });

  it('#1038 KK1: dolu saat seçimin süresi saate yuvarlı, en az 1', () => {
    const yer = (dakika: number) => [{ id: 'a', lat: 39.76, lng: 30.52, dakika }];
    expect(gunDolulugu(yer(20), 2).saat).toBe(1);
    expect(gunDolulugu(yer(89), 2).saat).toBe(1);
    expect(gunDolulugu(yer(90), 2).saat).toBe(2);
    expect(gunDolulugu(yer(8 * 60 + 10), 2).saat).toBe(8);
  });

  it('#1049: metin toplamına ulaşınca tam dolu, çubuklar %100; #1059 KK6: Plan kur dağıtımı da 8 sa', () => {
    const yer = (dakika: number) => [{ id: 'a', lat: 39.76, lng: 30.52, dakika }];
    // 15,6 sa: "16 / 16 sa" değil, tam dolu.
    expect(gunDolulugu(yer(936), 2)).toEqual({ dolu: 2, saat: 16, cubuklar: [1, 1] });
    // 15,5 sa saate yuvarlanınca 16: yine tam dolu (ondalık 1,9 olsa da).
    expect(gunDolulugu(yer(930), 2)).toEqual({ dolu: 2, saat: 16, cubuklar: [1, 1] });
    // 15,4 sa: kısmi, "15 / 16 sa".
    const kismi = gunDolulugu(yer(924), 2);
    expect(kismi.saat).toBe(15);
    expect(kismi.dolu).toBeLessThan(2);
    expect(kismi.cubuklar[1]).toBeLessThan(1);
    // 17 sa: tam dolu, çubuklar %100.
    expect(gunDolulugu(yer(17 * 60), 2)).toEqual({ dolu: 2.1, saat: 17, cubuklar: [1, 1] });
    expect(GUN_KAPASITESI_DK).toBe(GUN_KAPASITE_SA * 60);
  });
});
