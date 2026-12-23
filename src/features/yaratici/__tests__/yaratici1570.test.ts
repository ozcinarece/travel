// #1570 Gezi yaratıcı: kurallar küçük, elle kurulmuş bir dünyada sınanır (üs şehirde; yakın çevre, iki uzak bölge).
// Kural numaraları `tipler.ts` başındaki listeyle aynı.
import { describe, expect, it } from '@jest/globals';

import type { Konum } from '@/components/harita/tipler';
import { molaPlani, yarimGunYuku, ziyaretDk } from '@/features/yaratici/gunKur';
import { ilgiOnceligi, type IlgiEslemesi } from '@/features/yaratici/ilgi';
import {
  AKSAM_BAS_DK,
  OGLE_ERKEN_DK,
  OGLE_SON_DK,
  TEMPO_AYARI,
  type AdayYer,
  type Mola,
  type PlanDuragi,
  type PlanGunu,
  type Tempo,
  type Us,
  type YaraticiGirdisi,
  type YaraticiSonucu,
} from '@/features/yaratici/tipler';
import { geziYarat, MERKEZ_USSU } from '@/features/yaratici/yaratici';

const US: Konum = { lat: 40, lng: 30 };
/** Üsten `kuzey` km kuzeyde, `dogu` km doğuda nokta. */
const km = (kuzey: number, dogu: number): Konum => ({ lat: US.lat + kuzey / 111.2, lng: US.lng + dogu / (111.2 * Math.cos((US.lat * Math.PI) / 180)) });

let sayac = 0;
function yer(id: string, bolge: string, konum: Konum, ek: Partial<AdayYer> = {}): AdayYer {
  sayac += 1;
  return { id, konum, bolge, rol: 'gezi', dakika: 45, oncelik: 'tercihen', sira: sayac, ...ek };
}

/** Şehir: üsse yürüme mesafesinde 8 yer. */
const sehir = (n = 8, ek: Partial<AdayYer> = {}) => Array.from({ length: n }, (_, i) => yer(`s${i + 1}`, 'sehir', km(0.15 * ((i % 3) - 1), 0.15 * (Math.floor(i / 3) - 1) + 0.05), ek));
/** Vadi: 60 km doğuda, birbirine yürüme mesafesinde yerler. */
const vadi = (n = 4, ek: Partial<AdayYer> = {}) => Array.from({ length: n }, (_, i) => yer(`v${i + 1}`, 'vadi', km(0.2 * i, 60), ek));
/** Dağ: 45 km batıda. */
const dag = (n = 3, ek: Partial<AdayYer> = {}) => Array.from({ length: n }, (_, i) => yer(`d${i + 1}`, 'dag', km(0.2 * i, -45), ek));
const lokanta = (id: string, konum: Konum, ek: Partial<AdayYer> = {}) => yer(id, 'yemek', konum, { rol: 'yemek', ...ek });
const molaYeri = (id: string, konum: Konum, molaTuru: 'kahve' | 'tatli' | 'cay_bahcesi') => yer(id, 'mola', konum, { rol: 'mola', molaTuru });

const gunler = (n: number, ilkTarih: string | null = null) =>
  Array.from({ length: n }, (_, i) => ({ id: `g${i + 1}`, index: i, tarih: ilkTarih ? new Date(Date.parse(`${ilkTarih}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10) : null }));

type Secenek = { gun?: number; tarih?: string | null; tempo?: Tempo; molalar?: Mola[]; usler?: Us[] };
const girdi = (adaylar: AdayYer[], s: Secenek = {}): YaraticiGirdisi => ({ adaylar, gunler: gunler(s.gun ?? 1, s.tarih ?? null), tempo: s.tempo ?? 'dengeli', molalar: s.molalar ?? [], usler: s.usler ?? [], merkez: US });
const kur = (adaylar: AdayYer[], s: Secenek = {}) => geziYarat(girdi(adaylar, s));

const geziDuraklari = (g: PlanGunu) => g.duraklar.filter((d) => d.tur === 'gezi' || d.tur === 'gece');
const yerIdleri = (g: PlanGunu) => geziDuraklari(g).map((d) => d.yerId!);
const plandakiler = (s: YaraticiSonucu) => s.gunler.flatMap(yerIdleri);
const tur = (g: PlanGunu, t: PlanDuragi['tur']) => g.duraklar.filter((d) => d.tur === t);
const yedekNedeni = (s: YaraticiSonucu, id: string) => s.yedekler.find((y) => y.yerId === id)?.neden;

describe('#1570 kural 1 · önce coğrafya, sonra önem', () => {
  it('bir gün bir ana bölgedir: uzak bölgelerin yerleri aynı güne karışmaz, şehir içi yer uzak güne girmez', () => {
    const adaylar = [...sehir(6), ...vadi(), ...dag()];
    const s = kur(adaylar, { gun: 3 });
    const bolgesi = new Map(adaylar.map((y) => [y.id, y.bolge]));
    expect(s.gunler.map((g) => g.bolge).sort()).toEqual(['dag', 'sehir', 'vadi']);
    for (const g of s.gunler) expect(new Set(yerIdleri(g).map((id) => bolgesi.get(id)))).toEqual(new Set([g.bolge]));
  });

  it('önemli tek yer, coğrafyayı bozmaz: uzak bölgenin "Mutlaka"sı şehir gününe taşınmaz, bölgesi gün alır', () => {
    const adaylar = [...sehir(8), ...vadi(1, { oncelik: 'mutlaka' }), ...dag(3)];
    const s = kur(adaylar, { gun: 2 });
    const vadiGunu = s.gunler.find((g) => yerIdleri(g).includes('v1'))!;
    expect(vadiGunu.bolge).toBe('vadi');
    expect(yerIdleri(vadiGunu)).toEqual(['v1']);
  });

  it('üs çevresindeki yer şehir gününe girer; şehrin kendi yeri aynı önemdeki çevre yerinden önce gelir', () => {
    const cevre = yer('c1', 'cevre', km(8, 0), { oncelik: 'tercihen' });
    const s = kur([...sehir(8), cevre], { gun: 1 });
    // 6 yer: şehrin 6 "Tercihen"i; çevredeki "Tercihen" bir basamak geride, yer kalmadı.
    expect(yerIdleri(s.gunler[0]).every((id) => id.startsWith('s'))).toBe(true);
    const s2 = kur([...sehir(4), cevre], { gun: 1 });
    expect(yerIdleri(s2.gunler[0])).toContain('c1');
    expect(s2.gunler[0].duraklar.find((d) => d.yerId === 'c1')?.neden).toBe('us_cevresi');
  });

  it('yol üstündeki yer, kendi bölgesi gün almadıysa uzak güne eklenir; bölgesi gün aldıysa taşınmaz', () => {
    const yolUstu = yer('y1', 'ara', km(0, 30), { oncelik: 'tercihen' });
    const bir = kur([...vadi(4, { oncelik: 'mutlaka' }), yolUstu], { gun: 1 });
    expect(bir.gunler[0].bolge).toBe('vadi');
    expect(bir.gunler[0].duraklar.find((d) => d.yerId === 'y1')?.neden).toBe('yol_ustu');
    const iki = kur([...vadi(4, { oncelik: 'mutlaka' }), yolUstu], { gun: 2 });
    expect(iki.gunler.find((g) => yerIdleri(g).includes('y1'))?.bolge).toBe('ara');
  });

  it('eşit değerde yakın bölge kazanır: yol yükü günün değerinden düşer', () => {
    const yakin = [yer('a1', 'yakin', km(0, 20)), yer('a2', 'yakin', km(0.2, 20))];
    const uzak = [yer('b1', 'uzak', km(0, -90)), yer('b2', 'uzak', km(0.2, -90))];
    const s = kur([...uzak, ...yakin], { gun: 1 });
    expect(s.gunler[0].bolge).toBe('yakin');
    expect(yedekNedeni(s, 'b1')).toBe('bolge');
  });
});

describe('#1570 kural 2 · otel üs, birden çok üs', () => {
  it('gün üsten başlar, üsse döner: ilk durağın yolu üsten, günün bitişi dönüş yoluyla', () => {
    const s = kur(vadi(), { gun: 1 });
    const g = s.gunler[0];
    expect(g.baslangicUs).toBe(MERKEZ_USSU);
    expect(g.bitisUs).toBe(MERKEZ_USSU);
    expect(g.duraklar[0].varisDk).toBe(g.baslangicDk + g.duraklar[0].yolDk);
    expect(g.duraklar[0].arac).toBe(true);
    expect(g.duraklar[0].yolDk).toBeGreaterThan(60);
    const son = g.duraklar[g.duraklar.length - 1];
    expect(g.bitisDk).toBe(son.ayrilisDk + g.donusYolDk);
  });

  it('iki üs: her üs gün alır, üsler kalış sırasıyla; taşınma günü ilk üsten çıkar, ikincide biter', () => {
    const usler: Us[] = [
      { id: 'A', konum: US },
      { id: 'B', konum: km(0.5, 60) },
    ];
    const s = kur([...sehir(), ...vadi(), ...dag()], { gun: 3, usler });
    expect(s.gunler.map((g) => g.bitisUs)).toEqual(['A', 'A', 'B']);
    expect(s.gunler[2].baslangicUs).toBe('A');
    expect(s.gunler[2].bolge).toBe('vadi');
    expect(new Set(s.gunler.slice(0, 2).map((g) => g.bolge))).toEqual(new Set(['sehir', 'dag']));
    // Taşınma gününün akşam yemeği yeni üste: son durak üsse yakın biter.
    expect(s.gunler[2].donusYolDk).toBeLessThanOrEqual(15);
  });

  it('gün sayısı üs sayısına indiğinde de her üs bir gün alır', () => {
    const usler: Us[] = [
      { id: 'A', konum: US },
      { id: 'B', konum: km(0.5, 60) },
    ];
    // Şehir çok daha değerli olsa da ikinci gün B'ye taşınılır ve B'nin bölgesindeki yer gezilir; şehirde kalan yerler
    // taşınma gününün sabahında, yola çıkmadan gezilir.
    const s = kur([...sehir(8, { oncelik: 'mutlaka' }), ...vadi(1, { oncelik: 'kalirsa' })], { gun: 2, usler });
    expect(s.gunler.map((g) => [g.baslangicUs, g.bitisUs])).toEqual([
      ['A', 'A'],
      ['A', 'B'],
    ]);
    const ikinci = yerIdleri(s.gunler[1]);
    expect(ikinci[ikinci.length - 1]).toBe('v1');
    expect(plandakiler(s)).toHaveLength(9);
  });
});

describe('#1570 kural 3 · tempo günü belirler', () => {
  it.each<[Tempo, number]>([
    ['sakin', 4],
    ['dengeli', 6],
    ['yogun', 9],
  ])('%s: günde en çok %i gezilecek yer; yemek ve mola sayılmaz', (tempo, enCok) => {
    const adaylar = [...sehir(12, { dakika: 20 }), lokanta('r1', km(0.1, 0.1)), lokanta('r2', km(-0.1, 0.1)), molaYeri('m1', km(0.1, -0.1), 'kahve'), molaYeri('m2', km(0, 0.2), 'cay_bahcesi')];
    const g = kur(adaylar, { tempo, molalar: ['kahve', 'cay_bahcesi'] }).gunler[0];
    expect(g.geziSayisi).toBe(enCok);
    expect(geziDuraklari(g)).toHaveLength(enCok);
    expect(g.duraklar.length).toBeGreaterThan(enCok);
    expect(g.baslangicDk).toBe(TEMPO_AYARI[tempo].baslangicDk);
  });

  it('fazla seçimde tempo kazanır: kalan seçili yerler yedeğe gider, öneri tempoyu yükseltmektir', () => {
    const s = kur(sehir(9, { oncelik: 'secili', dakika: 20 }), { tempo: 'dengeli' });
    expect(s.gunler[0].geziSayisi).toBe(6);
    expect(s.yedekler).toHaveLength(3);
    expect(s.yedekler.every((y) => y.neden === 'tempo')).toBe(true);
    expect(s.oneri).toBe('tempo_yukselt');
    // Yoğun tempoda hepsi girer; yoğunda da sığmayan olursa öneri gün eklemektir.
    expect(kur(sehir(9, { oncelik: 'secili', dakika: 20 }), { tempo: 'yogun' }).yedekler).toHaveLength(0);
    expect(kur(sehir(11, { oncelik: 'secili', dakika: 20 }), { tempo: 'yogun' }).oneri).toBe('gun_ekle');
  });

  it('süreye sığmayan yer "süre" nedeniyle yedekte; ziyaret süresi tempoyla ölçeklenir', () => {
    const s = kur(vadi(4, { dakika: 140, oncelik: 'mutlaka' }), { tempo: 'dengeli' });
    expect(s.gunler[0].geziSayisi).toBeLessThan(4);
    expect(s.yedekler.every((y) => y.neden === 'sure')).toBe(true);
    expect(s.oneri).toBe('tempo_yukselt');
    expect(ziyaretDk({ dakika: 60 }, TEMPO_AYARI.sakin)).toBe(70);
    expect(ziyaretDk({ dakika: 60 }, TEMPO_AYARI.dengeli)).toBe(60);
    expect(ziyaretDk({ dakika: 60 }, TEMPO_AYARI.yogun)).toBe(50);
  });

  it('seçili ya da "Mutlaka" yer bölgesi gün almadığı için dışarıda kaldıysa öneri gün eklemektir', () => {
    const s = kur([...sehir(6, { oncelik: 'mutlaka' }), ...vadi(1, { oncelik: 'mutlaka' })], { gun: 1 });
    expect(yedekNedeni(s, 'v1')).toBe('bolge');
    expect(s.oneri).toBe('gun_ekle');
    // Dışarıda kalan önemsizse öneri yok.
    expect(kur([...sehir(6, { oncelik: 'mutlaka' }), ...vadi(1, { oncelik: 'kalirsa' })], { gun: 1 }).oneri).toBeNull();
  });
});

describe('#1570 kural 4 ve 5 · saatli iskelet, yemek ve molalar', () => {
  const dunya = () => [...sehir(8, { dakika: 40 }), lokanta('r1', km(0.1, 0.1)), lokanta('r2', km(-0.1, 0.1)), molaYeri('kahveci', km(0.1, -0.1), 'kahve'), molaYeri('cayci', km(0, 0.2), 'cay_bahcesi')];

  it('duraklar saat sırasındadır; öğle yemeği 11:45–14:00 arasında başlar, akşam yemeği 19:00’dan önce başlamaz', () => {
    for (const tempo of ['sakin', 'dengeli', 'yogun'] as const) {
      const g = kur(dunya(), { tempo, molalar: ['kahve', 'cay_bahcesi'] }).gunler[0];
      for (let i = 1; i < g.duraklar.length; i++) expect(g.duraklar[i].varisDk).toBeGreaterThanOrEqual(g.duraklar[i - 1].ayrilisDk);
      const [ogle] = tur(g, 'ogle');
      const [aksam] = tur(g, 'aksam');
      expect(tur(g, 'ogle')).toHaveLength(1);
      expect(tur(g, 'aksam')).toHaveLength(1);
      expect(ogle.varisDk).toBeGreaterThanOrEqual(OGLE_ERKEN_DK);
      expect(ogle.varisDk).toBeLessThanOrEqual(OGLE_SON_DK);
      expect(aksam.varisDk).toBeGreaterThanOrEqual(AKSAM_BAS_DK);
      expect(ogle.ayrilisDk - ogle.varisDk).toBe(TEMPO_AYARI[tempo].ogleDk);
      // Öğle ve akşam ayrı yerlerde; iki yemek art arda gelmez.
      expect(ogle.yerId).not.toBe(aksam.yerId);
      expect(g.duraklar.indexOf(aksam) - g.duraklar.indexOf(ogle)).toBeGreaterThan(1);
    }
  });

  it('güzergâhta önerimiz yoksa öğün yuvası boş kalır, yer uydurulmaz; uzak günde akşam yemeği üsse yakın yerdedir', () => {
    const g = kur([...vadi(), lokanta('r1', km(0.1, 0.1))], { gun: 1 }).gunler[0];
    expect(tur(g, 'ogle')[0].yerId).toBeNull();
    expect(tur(g, 'aksam')[0].yerId).toBe('r1');
    // Bölgede lokanta varsa öğle orada.
    const g2 = kur([...vadi(), lokanta('r1', km(0.1, 0.1)), lokanta('rv', km(0.3, 60.2))], { gun: 1 }).gunler[0];
    expect(tur(g2, 'ogle')[0].yerId).toBe('rv');
    expect(tur(g2, 'aksam')[0].yerId).toBe('r1');
  });

  it('uzun yolda öğle yemeği varınca yenir (yola çıkarken erken, vardıktan sonra geç olmasın)', () => {
    // 09:30 çıkış, ~3 sa yol: varış 12:15'ten sonra. Yemek ilk yerden önce, bölgede.
    const uzak = Array.from({ length: 2 }, (_, i) => yer(`u${i + 1}`, 'uzak', km(0.2 * i, 120), { dakika: 60 }));
    const g = kur([...uzak, lokanta('ru', km(0.1, 120.1))], { gun: 1 }).gunler[0];
    expect(g.duraklar[0].tur).toBe('ogle');
    expect(g.duraklar[0].yerId).toBe('ru');
    expect(g.duraklar[0].varisDk).toBeGreaterThanOrEqual(OGLE_ERKEN_DK);
    expect(g.duraklar[0].varisDk).toBeLessThanOrEqual(OGLE_SON_DK);
  });

  it('öğle yemeğinin yeri saat aralığında varılanlardan seçilir: dönüş yolundaki uzak lokanta öğleyi ikindiye taşımaz', () => {
    // Vadideki tek yer 13:00 sularında biter; tek lokanta şehirde, bir buçuk saat ötede. Öğle yuvası boş kalır, lokanta akşama.
    const g = kur([yer('v1', 'vadi', km(0, 60), { dakika: 120 }), lokanta('r1', km(0.1, 0.1))]).gunler[0];
    const ogle = tur(g, 'ogle')[0];
    expect(ogle.yerId).toBeNull();
    expect(ogle.varisDk).toBeLessThanOrEqual(OGLE_SON_DK);
    expect(tur(g, 'aksam')[0].yerId).toBe('r1');
  });

  it('saat kuralının koyduğu noktada lokanta yoksa öğle yemeği, saat aralığında kalan başka bir sıraya kayar', () => {
    // Tek yol üzerinde bir vadi (yol süresi = boylam farkı): v1 ile v2 dip dibe, v3 yarım saat ötede, lokanta v3'ün yanında.
    // Saat kuralı yemeği 12:15'te, yakınında lokanta olmayan v1–v2 arasına koyar; yemek v3'ün yanına kayar.
    const nokta = (dk: number): Konum => ({ lat: US.lat, lng: US.lng + dk / 1000 });
    const adaylar = [yer('v1', 'vadi', nokta(90), { dakika: 75 }), yer('v2', 'vadi', nokta(92)), yer('v3', 'vadi', nokta(120), { dakika: 15 }), lokanta('rk', nokta(121))];
    const yol = (a: Konum, b: Konum) => {
      const dk = Math.abs(a.lng - b.lng) * 1000;
      return { dk, arac: dk > 10 };
    };
    const g = geziYarat({ ...girdi(adaylar), yol }).gunler[0];
    expect(yerIdleri(g)).toHaveLength(3);
    const ogle = tur(g, 'ogle')[0];
    expect(ogle.yerId).toBe('rk');
    expect(ogle.varisDk).toBeGreaterThanOrEqual(OGLE_ERKEN_DK);
    expect(ogle.varisDk).toBeLessThanOrEqual(OGLE_SON_DK);
  });

  it('mola seçilmediyse mola yok; kahve öğle yemeğinin ardından, çay bahçesi ikindide; mola yeri türüne göre', () => {
    expect(tur(kur(dunya(), { molalar: [] }).gunler[0], 'mola')).toHaveLength(0);
    const g = kur(dunya(), { molalar: ['kahve', 'cay_bahcesi'] }).gunler[0];
    const molalar = tur(g, 'mola');
    expect(molalar.map((m) => [m.molaTuru, m.yerId])).toEqual([
      ['kahve', 'kahveci'],
      ['cay_bahcesi', 'cayci'],
    ]);
    const ogle = tur(g, 'ogle')[0];
    expect(g.duraklar[g.duraklar.indexOf(ogle) + 1]).toBe(molalar[0]);
    expect(molalar[1].varisDk - ogle.ayrilisDk).toBeGreaterThanOrEqual(90);
    // Türünde yer yoksa mola yuvası boş kalır.
    const tatli = tur(kur(dunya(), { molalar: ['tatli'] }).gunler[0], 'mola');
    expect(tatli).toHaveLength(1);
    expect(tatli[0].yerId).toBeNull();
  });

  it('mola planı: yoğunda tek mola; çay bahçesi, tatlı ve kahve ikindide günden güne döner', () => {
    expect(molaPlani(['kahve', 'cay_bahcesi'], TEMPO_AYARI.dengeli, 0)).toEqual({ ogleSonrasi: 'kahve', ikindi: 'cay_bahcesi' });
    expect(molaPlani(['kahve', 'cay_bahcesi'], TEMPO_AYARI.yogun, 0)).toEqual({ ogleSonrasi: null, ikindi: 'cay_bahcesi' });
    expect(molaPlani(['kahve'], TEMPO_AYARI.dengeli, 0)).toEqual({ ogleSonrasi: null, ikindi: 'kahve' });
    expect(molaPlani(['kahve', 'tatli', 'cay_bahcesi'], TEMPO_AYARI.dengeli, 0).ikindi).toBe('cay_bahcesi');
    expect(molaPlani(['kahve', 'tatli', 'cay_bahcesi'], TEMPO_AYARI.dengeli, 1).ikindi).toBe('tatli');
    expect(molaPlani(['uzun_kahvalti'], TEMPO_AYARI.dengeli, 0)).toEqual({ ogleSonrasi: null, ikindi: null });
  });

  it('uzun kahvaltı günün ilk durağıdır; kahvaltı yeri yalnız kahvaltıya uygun yerlerden', () => {
    const kahvalti = lokanta('kahvaltici', km(0.1, 0), { ogunler: ['kahvalti'] });
    const g = kur([...dunya(), kahvalti], { molalar: ['uzun_kahvalti'] }).gunler[0];
    expect(g.duraklar[0]).toMatchObject({ tur: 'kahvalti', yerId: 'kahvaltici', molaTuru: 'uzun_kahvalti' });
    expect(tur(g, 'ogle')[0].yerId).not.toBe('kahvaltici');
    expect(tur(g, 'aksam')[0].yerId).not.toBe('kahvaltici');
    expect(kur(dunya(), { molalar: ['uzun_kahvalti'] }).gunler[0].duraklar[0]).toMatchObject({ tur: 'kahvalti', yerId: null });
  });

  it('gece gezilebilen, üsse yürüme mesafesindeki yer akşam yemeğinden sonra son duraktır', () => {
    const gece = yer('kordon', 'sehir', km(0.3, 0), { gece: true, oncelik: 'mutlaka' });
    const g = kur([...dunya(), gece]).gunler[0];
    const son = g.duraklar[g.duraklar.length - 1];
    expect(son).toMatchObject({ tur: 'gece', yerId: 'kordon' });
    expect(g.duraklar[g.duraklar.length - 2].tur).toBe('aksam');
    expect(g.geziSayisi).toBe(6);
    // Uzak bölge gününde de: şehir içindeki gece yeri yalnız akşam yemeğinin ardına girer.
    const uzakGun = kur([...vadi(), gece, lokanta('r1', km(0.1, 0.1))]).gunler[0];
    expect(uzakGun.bolge).toBe('vadi');
    expect(uzakGun.duraklar[uzakGun.duraklar.length - 1]).toMatchObject({ tur: 'gece', yerId: 'kordon' });
  });

  it('kullanıcının seçtiği lokanta öncelikle kullanılır; güzergâha oturmayan seçili lokanta yedekte "öğün" nedeniyle', () => {
    const adaylar = [...sehir(6), lokanta('r1', km(0.1, 0.1)), lokanta('secilen', km(-0.2, 0.1), { oncelik: 'secili' }), lokanta('uzakta', km(0, 80), { oncelik: 'secili' })];
    const s = kur(adaylar);
    expect(tur(s.gunler[0], 'ogle')[0].yerId).toBe('secilen');
    expect(yedekNedeni(s, 'uzakta')).toBe('ogun');
  });
});

describe('#1570 kural 6 · yer süresi ve yarım gün', () => {
  it('yarım günlük yerden günde en çok iki; tam günlük yer iki yarım gün sayılır', () => {
    expect(yarimGunYuku([{ dakika: 149 }, { dakika: 150 }, { dakika: 299 }, { dakika: 300 }])).toBe(4);
    const s = kur(sehir(3, { dakika: 160, oncelik: 'mutlaka' }), { gun: 2, tempo: 'yogun' });
    expect(s.gunler.map((g) => g.geziSayisi)).toEqual([2, 1]);
    const tam = kur([yer('zirve', 'sehir', km(0.2, 0), { dakika: 320, oncelik: 'mutlaka' }), ...sehir(2, { dakika: 160 })], { gun: 1, tempo: 'yogun' });
    expect(yerIdleri(tam.gunler[0])).toEqual(['zirve']);
  });
});

describe('#1570 kural 7 · mevsim ve kapalı gün', () => {
  const kislik = () => yer('kayak', 'sehir', km(0.2, 0.2), { acikAylar: [12, 1, 2, 3], oncelik: 'mutlaka' });

  it('tarihli gezide mevsim dışı yer plana girmez, yedekte nedeniyle durur; mevsimindeyse girer', () => {
    const yaz = kur([...sehir(3), kislik()], { tarih: '2027-07-10' });
    expect(plandakiler(yaz)).not.toContain('kayak');
    expect(yedekNedeni(yaz, 'kayak')).toBe('mevsim');
    expect(yaz.mevsimUyarilari).toEqual([]);
    const kis = kur([...sehir(3), kislik()], { tarih: '2027-01-09' });
    expect(plandakiler(kis)).toContain('kayak');
    expect(kis.mevsimUyarilari).toEqual([]);
  });

  it('tarihsiz gezide mevsimlik yer plana girer ve uyarı döner', () => {
    const s = kur([...sehir(3), kislik()]);
    expect(plandakiler(s)).toContain('kayak');
    expect(s.mevsimUyarilari).toEqual(['kayak']);
  });

  it('kapalı günde bölge günleri yer değiştirir: müzeler açık oldukları güne denk gelir', () => {
    // Şehirdeki yerler pazartesi kapalı (Google günü 1); vadi her gün açık.
    const adaylar = () => [...sehir(5, { kapaliGunler: [1], oncelik: 'mutlaka' }), ...vadi(4)];
    const pazarPazartesi = kur(adaylar(), { gun: 2, tarih: '2026-12-27' });
    expect(pazarPazartesi.gunler.map((g) => g.bolge)).toEqual(['sehir', 'vadi']);
    const pazartesiSali = kur(adaylar(), { gun: 2, tarih: '2026-12-28' });
    expect(pazartesiSali.gunler.map((g) => g.bolge)).toEqual(['vadi', 'sehir']);
    expect(pazartesiSali.yedekler).toHaveLength(0);
  });

  it('gezinin bütün günlerinde kapalı yer yedekte "kapalı" nedeniyle; kapalı lokanta öğüne konmaz', () => {
    const s = kur([...sehir(3), yer('muze', 'sehir', km(0.2, 0.2), { kapaliGunler: [1] }), lokanta('r1', km(0.1, 0.1), { kapaliGunler: [1] })], { tarih: '2026-12-28' });
    expect(yedekNedeni(s, 'muze')).toBe('kapali');
    expect(tur(s.gunler[0], 'ogle')[0].yerId).toBeNull();
  });
});

describe('#1570 kural 8 · gün içi sıra', () => {
  it('yürüme mesafesindeki yerler art arda gezilir; şehir içi yerler bölünmez', () => {
    const cevre = [yer('c1', 'cevre', km(9, 0), { oncelik: 'mutlaka' }), yer('c2', 'cevre', km(0, -9), { oncelik: 'mutlaka' })];
    const g = kur([...sehir(4), ...cevre]).gunler[0];
    const sirasi = yerIdleri(g).map((id) => (id.startsWith('s') ? 's' : 'c')).join('');
    expect(['sssscc', 'ccssss']).toContain(sirasi);
  });

  it('aynı önemde, güne girmiş yere yürüme mesafesindeki yer önce denenir (#1059)', () => {
    // Vadide iki küme: v1'in dibindeki "komsu" il sırasında geride olsa da, 2 km ötedeki "oteki"den önce girer.
    const adaylar = [yer('v1', 'vadi', km(0, 60), { oncelik: 'mutlaka', dakika: 150 }), yer('oteki', 'vadi', km(12, 60), { dakika: 150 }), yer('komsu', 'vadi', km(0.2, 60), { dakika: 150 })];
    const s = kur(adaylar);
    expect(yerIdleri(s.gunler[0]).sort()).toEqual(['komsu', 'v1']);
    expect(yedekNedeni(s, 'oteki')).toBe('sure');
  });
});

describe('#1570 kural 9 · günlerin sırası', () => {
  it('ilk gün üsse yakın bölge, en uzak bölge ortada', () => {
    const orta = Array.from({ length: 3 }, (_, i) => yer(`o${i + 1}`, 'orta', km(0.2 * i, -25)));
    const s = kur([...vadi(4, { oncelik: 'mutlaka' }), ...sehir(6), ...orta], { gun: 3 });
    expect(s.gunler.map((g) => g.bolge)).toEqual(['sehir', 'vadi', 'orta']);
  });
});

describe('#1570 ilgi alanı seçimi (#1573 Soru 1, #1574 eşleme)', () => {
  const alanlar: IlgiEslemesi[] = [
    {
      id: 'doga',
      yerler: [
        { oneri_id: 'gol', oncelik: 'mutlaka' },
        { oneri_id: 'park', oncelik: 'yer_kalirsa' },
        { oneri_id: 'tabiat-muzesi', oncelik: 'tercihen' },
      ],
    },
    {
      id: 'muze',
      yerler: [
        { oneri_id: 'tabiat-muzesi', oncelik: 'mutlaka' },
        { oneri_id: 'kent-muzesi', oncelik: 'tercihen' },
      ],
    },
    { id: 'cami', yerler: [{ oneri_id: 'ulu-cami', oncelik: 'mutlaka' }] },
  ];

  it('yalnız seçilen alanların yerleri adaydır; birden çok alanda geçen yer en yüksek önemini alır', () => {
    expect([...ilgiOnceligi(alanlar, ['doga', 'muze'])]).toEqual([
      ['gol', 'mutlaka'],
      ['park', 'kalirsa'],
      ['tabiat-muzesi', 'mutlaka'],
      ['kent-muzesi', 'tercihen'],
    ]);
    expect(ilgiOnceligi(alanlar, ['muze', 'doga']).get('tabiat-muzesi')).toBe('mutlaka');
    expect(ilgiOnceligi(alanlar, ['doga']).get('tabiat-muzesi')).toBe('tercihen');
    expect(ilgiOnceligi(alanlar, ['doga']).has('ulu-cami')).toBe(false);
  });

  it('seçim yoksa bütün alanlar seçili sayılır; bilinmeyen alan yok sayılır', () => {
    expect([...ilgiOnceligi(alanlar, []).keys()].sort()).toEqual(['gol', 'kent-muzesi', 'park', 'tabiat-muzesi', 'ulu-cami']);
    expect(ilgiOnceligi(alanlar, ['yok']).size).toBe(0);
  });
});

describe('#1570 genel', () => {
  const dunya = () => [...sehir(6), ...vadi(4), ...dag(3), lokanta('r1', km(0.1, 0.1)), lokanta('r2', km(-0.1, 0.1)), lokanta('rv', km(0.3, 60.2)), molaYeri('kahveci', km(0.1, -0.1), 'kahve')];

  it('aynı girdi aynı planı verir; adayların sırası sonucu değiştirmez', () => {
    const adaylar = dunya();
    const secenek: Secenek = { gun: 3, molalar: ['kahve'] };
    const a = kur(adaylar, secenek);
    expect(kur(adaylar, secenek)).toEqual(a);
    expect(kur([...adaylar].reverse(), secenek)).toEqual(a);
    expect(a.gunler.map((g) => g.bolge)).toEqual(['sehir', 'vadi', 'dag']);
  });

  it('bir yer plana en çok bir kez girer; plan ve yedekler bütün gezilecek adayları kapsar', () => {
    const adaylar = dunya();
    const s = kur(adaylar, { gun: 2 });
    const plan = plandakiler(s);
    expect(new Set(plan).size).toBe(plan.length);
    const mekanlar = s.gunler.flatMap((g) => g.duraklar.filter((d) => d.tur !== 'gezi' && d.tur !== 'gece' && d.yerId).map((d) => d.yerId));
    expect(new Set(mekanlar).size).toBe(mekanlar.length);
    expect([...plan, ...s.yedekler.map((y) => y.yerId)].sort()).toEqual(adaylar.filter((y) => y.rol === 'gezi').map((y) => y.id).sort());
  });

  it('yedekler önem sırasıyla: seçili, Mutlaka, Tercihen, Yer kalırsa', () => {
    const adaylar = [...sehir(6, { oncelik: 'secili', dakika: 20 }), yer('k', 'sehir', km(0.3, 0.3), { oncelik: 'kalirsa' }), yer('t', 'sehir', km(0.3, 0.2), { oncelik: 'tercihen' }), yer('m', 'sehir', km(0.3, 0.1), { oncelik: 'mutlaka' })];
    expect(kur(adaylar).yedekler.map((y) => y.yerId)).toEqual(['m', 't', 'k']);
  });

  it('yer girmeyen gün boş kalır; gün yoksa plan boştur', () => {
    const s = kur(sehir(3), { gun: 2 });
    expect(s.gunler[1]).toMatchObject({ bolge: null, geziSayisi: 0, duraklar: [] });
    expect(geziYarat({ ...girdi(sehir(3)), gunler: [] })).toEqual({ gunler: [], yedekler: expect.any(Array), mevsimUyarilari: [], oneri: null });
  });

  it('yol kaynağı dışarıdan verilebilir (il süre tablosu); verilmezse Plan’ın tahmini kullanılır', () => {
    const hizli = kur(vadi(), { gun: 1 });
    const yavas = geziYarat({ ...girdi(vadi(), { gun: 1 }), yol: () => ({ dk: 120, arac: true }) });
    expect(yavas.gunler[0].duraklar[0].yolDk).toBe(120);
    expect(yavas.gunler[0].geziSayisi).toBeLessThan(hizli.gunler[0].geziSayisi);
  });

  it('oy, aynı önemdeki yerler arasında öne geçirir', () => {
    const adaylar = sehir(8, { dakika: 20 });
    adaylar[7].oy = 3;
    expect(yerIdleri(kur(adaylar, { tempo: 'sakin' }).gunler[0])).toContain('s8');
  });
});
