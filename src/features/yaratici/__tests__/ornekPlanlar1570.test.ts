// #1570 kabul: Bolu, Bitlis ve Eskişehir için 2 ve 3 günlük örnek planlar. Yerler kendi il listelerimizden
// (`icerik/iller`), varsayımlar `testYardim/yaraticiFiksturu.ts` başında. Burada planların okunur metni değil, kuralların
// gerçek veride tuttuğu sınanır.
import { describe, expect, it } from '@jest/globals';

import { AKSAM_BAS_DK, OGLE_ERKEN_DK, OGLE_SON_DK, TEMPO_AYARI, type PlanGunu, type YaraticiGirdisi, type YaraticiSonucu } from '@/features/yaratici/tipler';
import { geziYarat, MERKEZ_USSU } from '@/features/yaratici/yaratici';
import { haftaGunu, parcala } from '@/lib/takvim';
import { googleGunu } from '@/schedule/acilis';
import { ilVerisi, ornekGirdi, ornekIlgiAlanlari, planMetni, type OrnekSecenegi, type YaraticiIli } from '@/testYardim/yaraticiFiksturu';

const ILLER: YaraticiIli[] = ['bolu', 'bitlis', 'eskisehir'];

function kur(il: YaraticiIli, gun: number, s: OrnekSecenegi = {}) {
  const veri = ilVerisi(il);
  const girdi = ornekGirdi(veri, gun, s);
  return { veri, girdi, sonuc: geziYarat(girdi) };
}

const gezilenler = (g: PlanGunu) => g.duraklar.filter((d) => d.tur === 'gezi' || d.tur === 'gece').map((d) => d.yerId!);
const plandakiler = (s: YaraticiSonucu) => s.gunler.flatMap(gezilenler);
const bolgeler = (s: YaraticiSonucu) => s.gunler.map((g) => g.bolge);
const yedekNedeni = (s: YaraticiSonucu, id: string) => s.yedekler.find((y) => y.yerId === id)?.neden;
const gunu = (s: YaraticiSonucu, id: string) => s.gunler.find((g) => gezilenler(g).includes(id));

/** Her planda tutması gereken kurallar. */
function genelKurallar(girdi: YaraticiGirdisi, sonuc: YaraticiSonucu) {
  const ayar = TEMPO_AYARI[girdi.tempo];
  const aday = new Map(girdi.adaylar.map((y) => [y.id, y]));
  expect(sonuc.gunler).toHaveLength(girdi.gunler.length);
  for (const [i, g] of sonuc.gunler.entries()) {
    // Tempo: yemek ve mola sayılmaz.
    expect(g.geziSayisi).toBe(gezilenler(g).length);
    expect(g.geziSayisi).toBeLessThanOrEqual(ayar.enCok);
    expect(g.geziSayisi).toBeGreaterThan(0);
    // Saatli iskelet: duraklar saat sırasında, gün tempo saatinde başlar.
    expect(g.baslangicDk).toBe(ayar.baslangicDk);
    let t = g.baslangicDk;
    for (const d of g.duraklar) {
      expect(d.varisDk).toBeGreaterThanOrEqual(t);
      expect(d.ayrilisDk).toBeGreaterThan(d.varisDk);
      t = d.ayrilisDk;
    }
    expect(g.bitisDk).toBeGreaterThanOrEqual(t);
    // Günde tam bir öğle, bir akşam yemeği; saatleri aralığında. Mola en çok tempodaki kadar.
    const ogle = g.duraklar.filter((d) => d.tur === 'ogle');
    const aksam = g.duraklar.filter((d) => d.tur === 'aksam');
    expect(ogle).toHaveLength(1);
    expect(aksam).toHaveLength(1);
    expect(ogle[0].varisDk).toBeGreaterThanOrEqual(OGLE_ERKEN_DK);
    expect(ogle[0].varisDk).toBeLessThanOrEqual(OGLE_SON_DK);
    expect(aksam[0].varisDk).toBeGreaterThanOrEqual(AKSAM_BAS_DK);
    expect(g.duraklar.filter((d) => d.tur === 'mola').length).toBeLessThanOrEqual(ayar.molaSayisi);
    // Akşam yemeğinden sonra yalnız gece gezilebilen yer gelir.
    expect(g.duraklar.slice(g.duraklar.indexOf(aksam[0]) + 1).every((d) => d.tur === 'gece')).toBe(true);
    for (const d of g.duraklar.filter((x) => x.tur === 'gece')) expect(aday.get(d.yerId!)?.gece).toBe(true);
    // Yemek ve mola yuvasına yalnız o işe uygun yer girer.
    for (const d of g.duraklar) {
      if (!d.yerId) continue;
      const y = aday.get(d.yerId)!;
      if (d.tur === 'gezi' || d.tur === 'gece') expect(y.rol).toBe('gezi');
      else if (d.tur === 'mola') expect([y.rol, y.molaTuru]).toEqual(['mola', d.molaTuru]);
      else expect(y.rol).toBe('yemek');
    }
    // Takvim: mevsim dışı ya da kapalı yer o güne konmaz.
    const tarih = girdi.gunler[i].tarih;
    if (tarih) {
      const { ay } = parcala(tarih);
      const gunNo = googleGunu(haftaGunu(tarih));
      for (const d of g.duraklar) {
        const y = d.yerId ? aday.get(d.yerId)! : null;
        if (y?.acikAylar) expect(y.acikAylar).toContain(ay);
        if (y?.kapaliGunler) expect(y.kapaliGunler).not.toContain(gunNo);
      }
    }
  }
  // Bir yer (gezilecek yer de, lokanta da) plana en çok bir kez girer; plan + yedekler bütün gezilecek adayları kapsar.
  const yerler = sonuc.gunler.flatMap((g) => g.duraklar.filter((d) => d.yerId).map((d) => d.yerId!));
  expect(new Set(yerler).size).toBe(yerler.length);
  const gezi = girdi.adaylar.filter((y) => y.rol === 'gezi').map((y) => y.id);
  expect([...plandakiler(sonuc), ...sonuc.yedekler.filter((y) => aday.get(y.yerId)?.rol === 'gezi').map((y) => y.yerId)].sort()).toEqual([...gezi].sort());
}

describe('#1570 örnek planlar · her planda tutan kurallar', () => {
  const durumlar: [YaraticiIli, number, OrnekSecenegi][] = [
    ...ILLER.flatMap((il) => [2, 3].map((n): [YaraticiIli, number, OrnekSecenegi] => [il, n, {}])),
    ...ILLER.flatMap((il) => [2, 3].map((n): [YaraticiIli, number, OrnekSecenegi] => [il, n, { tarih: '2026-12-26' }])),
    ...ILLER.map((il): [YaraticiIli, number, OrnekSecenegi] => [il, 3, { tarih: '2027-07-05' }]),
    ...ILLER.map((il): [YaraticiIli, number, OrnekSecenegi] => [il, 2, { tempo: 'sakin', molalar: ['uzun_kahvalti', 'tatli'] }]),
    ...ILLER.map((il): [YaraticiIli, number, OrnekSecenegi] => [il, 2, { tempo: 'yogun', molalar: ['tatli'] }]),
    ...ILLER.map((il): [YaraticiIli, number, OrnekSecenegi] => [il, 5, { molalar: [] }]),
    ...ILLER.map((il): [YaraticiIli, number, OrnekSecenegi] => [il, 2, { ilgiler: ['doga', 'muze'] }]),
    ['bolu', 2, { ilgiler: ['doga'] }],
    ['bolu', 2, { ilgiler: ['tarih', 'muze', 'carsi'] }],
    ['bolu', 3, { ilgiler: ['doga', 'muze'], tarih: '2027-07-05' }],
  ];
  it.each(durumlar)('%s · %i gün · %j', (il, gun, secenek) => {
    const { veri, girdi, sonuc } = kur(il, gun, secenek);
    genelKurallar(girdi, sonuc);
    // Aynı girdi aynı plan; okunur metin her durakta bir ad bulur.
    expect(geziYarat(girdi)).toEqual(sonuc);
    expect(planMetni(veri, girdi, sonuc)).not.toContain('undefined');
  });
});

describe('#1570 örnek planlar · Bolu', () => {
  it('2 gün: şehir günü (Gölcük üs çevresinden) + Abant ve Mudurnu; Yedigöller’e gün kalmaz, öneri gün eklemek', () => {
    const { sonuc } = kur('bolu', 2);
    expect(bolgeler(sonuc)).toEqual(['merkez', 'abant-mudurnu']);
    const [sehir, abant] = sonuc.gunler;
    expect(sehir.geziSayisi).toBe(6);
    expect(sehir.duraklar.find((d) => d.yerId === 'bolu-3')?.neden).toBe('us_cevresi');
    // Şehir içi yerler bölünmez: Gölcük günün son gezilecek yeridir.
    expect(gezilenler(sehir).indexOf('bolu-3')).toBe(5);
    expect(gezilenler(abant)).toEqual(expect.arrayContaining(['bolu-1', 'bolu-4']));
    expect(gezilenler(abant)[0]).toBe('bolu-1');
    expect(abant.duraklar.find((d) => d.tur === 'ogle')?.yerId).toBe('bolu-24');
    expect([abant.baslangicUs, abant.bitisUs]).toEqual([MERKEZ_USSU, MERKEZ_USSU]);
    expect(yedekNedeni(sonuc, 'bolu-2')).toBe('bolge');
    expect(yedekNedeni(sonuc, 'bolu-5')).toBe('bolge');
    expect(sonuc.oneri).toBe('gun_ekle');
  });

  it('3 gün: üçüncü gün Yedigöller ve Mengen; tarihsiz gezide Yedigöller için mevsim uyarısı', () => {
    const { sonuc } = kur('bolu', 3);
    expect(bolgeler(sonuc)).toEqual(['merkez', 'abant-mudurnu', 'yedigoller-mengen']);
    expect(gunu(sonuc, 'bolu-2')?.bolge).toBe('yedigoller-mengen');
    expect(sonuc.mevsimUyarilari).toEqual(['bolu-2']);
  });

  it('3 gün, Aralık: Yedigöller mevsimi değil diye yedekte; günü Kartalkaya alır', () => {
    const { sonuc } = kur('bolu', 3, { tarih: '2026-12-26' });
    expect(yedekNedeni(sonuc, 'bolu-2')).toBe('mevsim');
    expect([...bolgeler(sonuc)].sort()).toEqual(['abant-mudurnu', 'kartalkaya', 'merkez']);
    expect(bolgeler(sonuc)[0]).toBe('merkez');
    expect(sonuc.mevsimUyarilari).toEqual([]);
  });

  it('3 gün, Temmuz: Yedigöller planda, uyarı yok', () => {
    const { sonuc } = kur('bolu', 3, { tarih: '2027-07-05' });
    expect(plandakiler(sonuc)).toContain('bolu-2');
    expect(sonuc.mevsimUyarilari).toEqual([]);
  });
});

describe('#1570 örnek planlar · Bolu, ilgi alanı seçimi', () => {
  const alanlar = ornekIlgiAlanlari('bolu');
  const alanYerleri = (...idler: string[]) => new Set(alanlar.filter((a) => idler.includes(a.id)).flatMap((a) => a.yerler.map((y) => y.oneri_id)));

  it('örnek ilgi alanları il listesinin kategorilerinden; her alanda en az 2 yer, ilk 3 yer Mutlaka', () => {
    expect(alanlar.map((a) => a.id)).toEqual(['doga', 'tarih', 'muze', 'carsi', 'aktivite']);
    for (const a of alanlar) {
      expect(a.yerler.length).toBeGreaterThanOrEqual(2);
      expect(a.yerler.slice(0, 3).every((y) => y.oncelik === 'mutlaka')).toBe(true);
    }
    expect(alanlar[0].yerler.slice(0, 3).map((y) => y.oneri_id)).toEqual(['bolu-1', 'bolu-2', 'bolu-3']);
  });

  it('Müzeler + Doğa: plana yalnız müze ve doğa yerleri girer; müzeler bölgelerinin gününe dağılır', () => {
    const { sonuc } = kur('bolu', 2, { ilgiler: ['muze', 'doga'] });
    const secilen = alanYerleri('muze', 'doga');
    expect(plandakiler(sonuc).every((id) => secilen.has(id))).toBe(true);
    // Cami ve çarşı seçilmedi: Yıldırım Bayezid Camii ve Taşhan ne planda ne yedekte.
    for (const id of ['bolu-9', 'bolu-8']) {
      expect(plandakiler(sonuc)).not.toContain(id);
      expect(yedekNedeni(sonuc, id)).toBeUndefined();
    }
    expect(gunu(sonuc, 'bolu-12')?.index).toBe(0);
    const abant = gunu(sonuc, 'bolu-1')!;
    expect(abant.bolge).toBe('abant-mudurnu');
    expect(gezilenler(abant)).toEqual(expect.arrayContaining(['bolu-1', 'bolu-25', 'bolu-27']));
    expect(plandakiler(sonuc)).toContain('bolu-3');
  });

  it('Müzeler + Doğa, 3 gün: üçüncü gün Yedigöller', () => {
    const { sonuc } = kur('bolu', 3, { ilgiler: ['muze', 'doga'] });
    expect(gunu(sonuc, 'bolu-2')?.bolge).toBe('yedigoller-mengen');
    for (const id of ['bolu-1', 'bolu-2', 'bolu-3', 'bolu-12', 'bolu-25', 'bolu-27']) expect(plandakiler(sonuc)).toContain(id);
  });

  it('Doğa: plana yalnız doğa yerleri girer', () => {
    const { sonuc } = kur('bolu', 2, { ilgiler: ['doga'] });
    const secilen = alanYerleri('doga');
    expect(plandakiler(sonuc).every((id) => secilen.has(id))).toBe(true);
    expect(sonuc.yedekler.every((y) => secilen.has(y.yerId))).toBe(true);
  });

  it('Tarihi yapılar + Müzeler + Çarşılar: göller planda yok; şehir günü ve Mudurnu günü', () => {
    const { sonuc } = kur('bolu', 2, { ilgiler: ['tarih', 'muze', 'carsi'] });
    expect(bolgeler(sonuc)).toEqual(['merkez', 'abant-mudurnu']);
    for (const id of ['bolu-1', 'bolu-2', 'bolu-3']) expect(plandakiler(sonuc)).not.toContain(id);
    expect(gezilenler(sonuc.gunler[0])).toEqual(expect.arrayContaining(['bolu-9', 'bolu-12', 'bolu-8']));
    expect(gezilenler(sonuc.gunler[1])).toEqual(expect.arrayContaining(['bolu-4', 'bolu-15', 'bolu-25']));
  });

  it('yalnız Müzeler: aday yalnız üç müze; hepsi planda, yedek yok', () => {
    const { sonuc } = kur('bolu', 2, { ilgiler: ['muze'] });
    expect([...plandakiler(sonuc)].sort()).toEqual(['bolu-12', 'bolu-25', 'bolu-27']);
    expect(sonuc.yedekler).toEqual([]);
  });
});

describe('#1570 örnek planlar · Bitlis', () => {
  it('2 gün: şehir + Ahlat; Nemrut bölgesi gün almadığı için Ahlat gününe yol üstünden girer', () => {
    const { sonuc } = kur('bitlis', 2);
    expect(bolgeler(sonuc)).toEqual(['merkez', 'ahlat']);
    expect(sonuc.gunler[1].duraklar.find((d) => d.yerId === 'bitlis-1')?.neden).toBe('yol_ustu');
    expect(gezilenler(sonuc.gunler[1])).toEqual(expect.arrayContaining(['bitlis-2', 'bitlis-3']));
    expect(sonuc.mevsimUyarilari).toEqual(['bitlis-1']);
  });

  it('3 gün: şehir, Ahlat, Tatvan ve Nemrut; Nemrut kendi gününde, en uzak bölge ortada', () => {
    const { sonuc } = kur('bitlis', 3);
    expect(bolgeler(sonuc)).toEqual(['merkez', 'ahlat', 'tatvan-nemrut']);
    expect(gunu(sonuc, 'bitlis-1')?.bolge).toBe('tatvan-nemrut');
    expect(gezilenler(sonuc.gunler[1]).every((id) => id !== 'bitlis-1')).toBe(true);
  });

  it('2 gün, Aralık: Nemrut, Süphan ve plaj mevsimi değil diye yedekte', () => {
    const { sonuc } = kur('bitlis', 2, { tarih: '2026-12-26' });
    for (const id of ['bitlis-1', 'bitlis-5', 'bitlis-8']) expect(yedekNedeni(sonuc, id)).toBe('mevsim');
    expect(bolgeler(sonuc)).toEqual(['merkez', 'ahlat']);
  });

  it('iki üs (Bitlis, Ahlat): ikinci gün taşınma günüdür, üçüncü gün Ahlat’tan başlar', () => {
    const veri = ilVerisi('bitlis');
    const ahlat = veri.adaylar.find((y) => y.id === 'bitlis-2')!.konum;
    const { sonuc, girdi } = kur('bitlis', 3, {
      usler: [
        { id: 'bitlis', konum: veri.merkez },
        { id: 'ahlat', konum: ahlat },
      ],
    });
    genelKurallar(girdi, sonuc);
    expect(sonuc.gunler.map((g) => [g.baslangicUs, g.bitisUs])).toEqual([
      ['bitlis', 'bitlis'],
      ['bitlis', 'ahlat'],
      ['ahlat', 'ahlat'],
    ]);
    expect(bolgeler(sonuc)).toEqual(['merkez', 'tatvan-nemrut', 'ahlat']);
    // Ahlat'ta kalınan gün yerler yürüyerek gezilir: ilk durak üssün dibinde.
    expect(sonuc.gunler[2].duraklar[0].yolDk).toBeLessThanOrEqual(15);
  });
});

describe('#1570 örnek planlar · Eskişehir', () => {
  it('2 gün: şehir + Frig Vadisi; Porsuk akşam yemeğinden sonra son durak', () => {
    const { sonuc } = kur('eskisehir', 2);
    expect(bolgeler(sonuc)).toEqual(['merkez', 'frig-vadisi']);
    const sehir = sonuc.gunler[0];
    expect(sehir.duraklar[sehir.duraklar.length - 1]).toMatchObject({ tur: 'gece', yerId: 'eskisehir-5' });
    expect(sehir.duraklar[sehir.duraklar.length - 2].tur).toBe('aksam');
    expect(gezilenler(sonuc.gunler[1])).toContain('eskisehir-3');
  });

  it('3 gün: iki şehir günü, uzak bölge (Frig Vadisi) ortada', () => {
    const { sonuc } = kur('eskisehir', 3);
    expect(bolgeler(sonuc)).toEqual(['merkez', 'frig-vadisi', 'merkez']);
  });

  it('Pazartesi başlayan 3 gün: Pazartesi kapalı müzeler başka güne, OMM planda', () => {
    // 2026-12-28 Pazartesi. OMM ve müzelerin çoğu Pazartesi kapalı.
    const { girdi, sonuc } = kur('eskisehir', 3, { tarih: '2026-12-28' });
    genelKurallar(girdi, sonuc);
    expect(plandakiler(sonuc)).toContain('eskisehir-2');
    expect(gezilenler(sonuc.gunler[0])).not.toContain('eskisehir-2');
    expect(yedekNedeni(sonuc, 'eskisehir-2')).toBeUndefined();
  });

  it('yoğun tempo, tatlı molası: günde 9 yere kadar, mola tatlıcıda', () => {
    const { sonuc } = kur('eskisehir', 2, { tempo: 'yogun', molalar: ['tatli'] });
    expect(sonuc.gunler[0].geziSayisi).toBe(9);
    const mola = sonuc.gunler[0].duraklar.filter((d) => d.tur === 'mola');
    expect(mola).toHaveLength(1);
    expect(mola[0]).toMatchObject({ molaTuru: 'tatli', yerId: 'eskisehir-11' });
  });

  it('sakin tempo, uzun kahvaltı: gün kahvaltıyla başlar, en çok 4 yer', () => {
    const { sonuc } = kur('eskisehir', 2, { tempo: 'sakin', molalar: ['uzun_kahvalti', 'tatli'] });
    for (const g of sonuc.gunler) {
      expect(g.duraklar[0].tur).toBe('kahvalti');
      expect(g.geziSayisi).toBeLessThanOrEqual(4);
    }
  });
});
