// #665: "Planı kur" mekanları günlere dengeli dağıtır. #1059 KK1: dengeleme yakın kümelerle — yürüme mesafesindeki (≤ 800 m
// ya da ≤ 10 dk) yerler bölünmez, aynı güne düşer (Ece: "dip dibe iki yeri neden ayrı günlere atıyorsun?"). Bu yüzden #665'in
// "merkez kümesi günlere bölünür" beklentileri #1059 ile değişti: küme 8 saate sığıyorsa tek gün.
import { describe, expect, it } from '@jest/globals';

import { bolgeler, GUN_KAPASITESI_DK, planKur, yakinKumeler, type KonumluMekan, type PlanGunu, type PlanSonucu } from '../planKur';

const m = (id: string, lat: number, lng: number, dakika = 60, ek: Partial<KonumluMekan> = {}): KonumluMekan => ({ id, lat, lng, dakika, ...ek });
const sayilar = (p: PlanSonucu) => p.gunler.map((g) => g.mekanlar.length);
const fark = (p: PlanSonucu) => Math.max(...sayilar(p)) - Math.min(...sayilar(p));
const gunler = (n: number, haftaGunleri?: number[]): PlanGunu[] =>
  Array.from({ length: n }, (_, i) => ({ id: `g${i + 1}`, index: i + 1, ...(haftaGunleri ? { haftaGunu: haftaGunleri[i] } : {}) }));

// Kütahya merkez (birbirine yürüme mesafesi, tek bölge) + ~50 km ötede Aizanoi. 7–10 Ocak: Per, Cum, Cmt, Paz (Google: 4, 5, 6, 0).
const merkez = [
  m('kale', 39.4167, 29.9811, 60),
  m('ulucami', 39.4186, 29.9838, 45),
  m('cini', 39.4183, 29.9842, 60),
  m('kossuth', 39.4171, 29.9825, 45),
  m('germiyan', 39.416, 29.98, 60),
  m('arkeoloji', 39.4189, 29.9846, 60),
];
const aizanoi = m('aizanoi', 39.2, 29.61, 90);
const PER_PAZ = [4, 5, 6, 0];

describe('#665 KK2 günlere dengeli dağıtım', () => {
  it('#1059 Kütahya: 7 durak / 4 gün — dip dibe merkez kümesi (6 yer, < 8 sa) bölünmez, Aizanoi ayrı gün', () => {
    expect(bolgeler(merkez)).toHaveLength(1);
    expect(yakinKumeler(merkez)).toHaveLength(1);
    const p = planKur([...merkez, aizanoi], gunler(4, PER_PAZ));
    expect(p.atanmamis).toEqual([]);
    expect(sayilar(p).reduce((t, n) => t + n, 0)).toBe(7);
    expect(p.gunler.filter((g) => g.mekanlar.some((x) => x.id !== 'aizanoi'))).toHaveLength(1);
    expect(p.gunler.find((g) => g.mekanlar.some((x) => x.id === 'aizanoi'))!.mekanlar.map((x) => x.id)).toEqual(['aizanoi']);
    p.gunler.forEach((g) => expect(g.ziyaretDk + g.yolDk).toBeLessThanOrEqual(GUN_KAPASITESI_DK));
  });

  it('10 durak / 3 gün — günler 4-3-3 (fark ≤ 2), boş gün yok', () => {
    const on = Array.from({ length: 10 }, (_, i) => m(`d${i}`, 39.76 + i * 0.03, 30.52, 45));
    const p = planKur(on, gunler(3));
    expect(p.atanmamis).toEqual([]);
    expect(sayilar(p)).toEqual([4, 3, 3]);
    expect(fark(p)).toBeLessThanOrEqual(2);
  });

  it('#1059: tek yakın küme 5 durak / 2 gün — 8 saate sığdığı için bölünmez (5 + 0)', () => {
    const kume = merkez.slice(0, 5);
    expect(bolgeler(kume)).toHaveLength(1);
    const p = planKur(kume, gunler(2));
    expect(p.atanmamis).toEqual([]);
    expect(sayilar(p)).toEqual([5, 0]);
  });

  it('gezme sırası korunur: Aizanoi (kendi bölgesi) merkez kümesinin gününe karışmaz', () => {
    const p = planKur([...merkez, aizanoi], gunler(4));
    const aGunu = p.gunler.findIndex((g) => g.mekanlar.some((x) => x.id === 'aizanoi'));
    expect(p.gunler[aGunu].mekanlar).toHaveLength(1);
  });

  it('kapalı gün kuralı öncelikli: Cuma kapalı mekanlar Cuma\'ya konmaz; merkez kümesi tek açık günde birlikte', () => {
    const cumaKapali = merkez.map((x) => ({ ...x, kapaliGunler: [5] }));
    const p = planKur([...cumaKapali, aizanoi], gunler(4, PER_PAZ));
    expect(p.atanmamis).toEqual([]);
    // Cuma'ya yalnız Aizanoi girebilir.
    expect(p.gunler[1].mekanlar.map((x) => x.id)).toEqual(['aizanoi']);
    expect(p.gunler.filter((g) => g.mekanlar.some((x) => x.id !== 'aizanoi'))).toHaveLength(1);
  });

  it('her mekan her gün kapalıysa o gün boş kalır (kural engeli)', () => {
    const p = planKur(merkez.slice(0, 2).map((x) => ({ ...x, kapaliGunler: [5] })), gunler(2, [4, 5]));
    expect(sayilar(p)).toEqual([2, 0]);
  });

  it('günde mevcut durak varsa dengeye sayılır (#141 Günlere dağıt): uzak yeni mekanlar boş günlere', () => {
    const mevcut = new Map([['g1', [m('x1', 39.2, 29.61), m('x2', 39.201, 29.611)]]]);
    const p = planKur([merkez[0], m('uzak', 39.6, 30.2)], gunler(3), { mevcut });
    expect(sayilar(p)).toEqual([0, 1, 1]);
  });

  it('#1059: mevcut bir durağa dip dibe yeni yer o durağın gününe girer (boş gün olsa da)', () => {
    const mevcut = new Map([['g1', [m('x1', 39.4167, 29.9811), m('x2', 39.4186, 29.9838)]]]);
    const p = planKur(merkez.slice(0, 2), gunler(3), { mevcut });
    expect(sayilar(p)).toEqual([2, 0, 0]);
  });

  it('kota yalnız girebilecek mekanları sayar: her gün kapalı mekan atanmamış; kalan 3 uzak mekan 1-1-1', () => {
    const hepKapali = { ...aizanoi, kapaliGunler: [4, 5, 6] };
    const uc = [m('u1', 39.4167, 29.9811), m('u2', 39.46, 29.98), m('u3', 39.5, 29.98)];
    const p = planKur([...uc, hepKapali], gunler(3, [4, 5, 6]));
    expect(sayilar(p)).toEqual([1, 1, 1]);
    expect(p.atanmamis.map((x) => x.id)).toEqual(['aizanoi']);
  });

  it('#1059: iki uzak yakın küme 3 + 3 / 4 gün → her küme kendi gününde, bölünmez', () => {
    const a = merkez.slice(0, 3).map((x) => ({ ...x, dakika: 90 }));
    const b = [m('b1', 39.2, 29.61), m('b2', 39.201, 29.611), m('b3', 39.202, 29.612)];
    expect(bolgeler([...a, ...b])).toHaveLength(2);
    const p = planKur([...a, ...b], gunler(4));
    const bolgesi = (id: string) => (id.startsWith('b') ? 'b' : 'a');
    expect(sayilar(p)).toEqual([3, 3, 0, 0]);
    // Hiçbir gün iki bölgeyi karıştırmaz.
    p.gunler.forEach((g) => expect(new Set(g.mekanlar.map((x) => bolgesi(x.id))).size).toBeLessThanOrEqual(1));
  });

  it('gün sınırı bölge sınırına kayar (yürüme kümesi olmayan, aynı 1,5 km bölgesindeki yerler): [a1,a2][a3][b1,b2][b3]', () => {
    // Bölge içi yerler birbirine ~1 km (yürüme mesafesinin dışında, aynı bölge).
    const a = [m('a1', 39.4, 29.98, 90), m('a2', 39.409, 29.98, 90), m('a3', 39.418, 29.98, 90)];
    const b = [m('b1', 39.2, 29.61), m('b2', 39.209, 29.61), m('b3', 39.218, 29.61)];
    expect(bolgeler([...a, ...b])).toHaveLength(2);
    expect(yakinKumeler([...a, ...b])).toHaveLength(6);
    const p = planKur([...a, ...b], gunler(4));
    const bolgesi = (id: string) => id[0];
    expect(sayilar(p)).toEqual([2, 1, 2, 1]);
    p.gunler.forEach((g) => expect(new Set(g.mekanlar.map((x) => bolgesi(x.id))).size).toBe(1));
  });

  it('kapalı gün kotayı kırınca kümeler açık günlere birlikte gider (Cumartesi hepsi kapalı)', () => {
    const cmtKapali = (x: KonumluMekan) => ({ ...x, kapaliGunler: [6] });
    const a = merkez.slice(0, 3).map(cmtKapali);
    const b = [m('b1', 39.2, 29.61), m('b2', 39.201, 29.611)].map(cmtKapali);
    const p = planKur([...a, ...b], gunler(3, [4, 5, 6]));
    expect(p.atanmamis).toEqual([]);
    expect(sayilar(p)).toEqual([3, 2, 0]);
    expect(p.gunler[1].mekanlar.map((x) => x.id).sort()).toEqual(['b1', 'b2']);
  });

  it('tek gün: kapasite yettiğince hepsi o güne (eski davranış)', () => {
    const p = planKur([...merkez], gunler(1));
    expect(sayilar(p)).toEqual([6]);
  });
});
