// #1442 KK3d: yayındaki il listesinde kimlik düzeltmesi (`ilKimlikYaz.mjs`). Bağımlılıklar (DB okuma, yazan çağrı, Google,
// log) sahtedir. KK3d-3: dar yazım yalnız place_id yazar (BO alanları girdiye girmez), kuru çalıştırma yazan çağrıyı hiç
// yapmaz, fark satırı `oN · eski → yeni/null`. KK3d-1: yeniden bulma 100 m kuralı, `koru`, satır başına en çok 3 konum isteği
// (#1488 KK3: adaylar sırayla, ilk uyanda durulur). #1488 KK1: dosyada tekrarlanan OSM kimliğine dokunulmaz.
import { IlKapiHatasi } from '../il.mjs';
import {
  IL_YENIDEN_BUL_ADAY,
  IL_YENIDEN_BUL_M,
  bulIstegiHatasi,
  darYazimCagrisi,
  darYazimFarki,
  darYazimOkumaSql,
  farkSatiri,
  ilDarYazimAdimi,
  ilKimlikYenidenBul,
} from '../ilKimlikYaz.mjs';

const METRE_DERECE = (6371000 * Math.PI) / 180;
const OSM = { lat: 40.7356123, lng: 31.6061456 };
const kuzey = (p, m) => ({ lat: p.lat + m / METRE_DERECE, lng: p.lng });

const BO_ALANLARI = ['ad', 'kategori', 'amaclar', 'neden', 'gorunur', 'sira', 'ilce', 'merkeze_km', 'lat', 'lng', 'google_fetched_at'];

const veri = {
  il: 'Deneme',
  slug: 'deneme',
  oneriler: [
    { sira: 1, ad: 'Büyük Göl', kategori: 'doga', amaclar: ['doga'], neden: 'Göl kıyısı', osm: 'node/1', place_id: 'ChIJ_yeni_00001' },
    { sira: 2, ad: 'Seyir Tepesi', kategori: 'manzara', neden: 'Manzara', osm: 'node/2', place_id: null },
    { sira: 3, ad: 'Eski Türbe', kategori: 'tarih', neden: 'Türbe', osm: 'way/3', place_id: 'ChIJ_ayni_00003', gorunur: false },
    { sira: 4, ad: 'OSMsiz Çarşı', kategori: 'carsi', neden: 'Çarşı', place_id: null, gorunur: false },
  ],
};
const db = [
  { osm: 'node/1', place_id: 'ChIJ_eski_00001' },
  { osm: 'node/2', place_id: 'ChIJ_eski_00002' },
  { osm: 'way/3', place_id: 'ChIJ_ayni_00003' },
];

function sahte({ yayinda = true, satirlar = db } = {}) {
  const yazilan = [];
  const loglar = [];
  return {
    yazilan,
    loglar,
    oku: async () => ({ yayinda, satirlar }),
    yaz: async (farklar) => {
      yazilan.push(farklar);
      return { yazilan: farklar.length };
    },
    bildir: (tur, baslik, s) => loglar.push({ tur, baslik, satirlar: s }),
  };
}

describe('#1442 KK3d-3 dar yazım: fark biçimi', () => {
  it('fark satırı `oN · eski → yeni` ve `→ null`; ad ve koordinat yok', () => {
    expect(farkSatiri({ kod: 'o1', eski: 'ChIJ_eski_00001', yeni: 'ChIJ_yeni_00001' })).toBe('o1 · ChIJ_eski_00001 → ChIJ_yeni_00001');
    expect(farkSatiri({ kod: 'o2', eski: 'ChIJ_eski_00002', yeni: null })).toBe('o2 · ChIJ_eski_00002 → null');
    expect(farkSatiri({ kod: 'o9', eski: null, yeni: 'ChIJ_yeni_00009' })).toBe('o9 · null → ChIJ_yeni_00009');
  });

  it('farklar OSM kimliğiyle eşlenir; aynı id ve OSM\'siz satır farka girmez', () => {
    const { farklar, uyarilar, osmsuz } = darYazimFarki(veri, db);
    expect(farklar).toEqual([
      { kod: 'o1', osm: 'node/1', eski: 'ChIJ_eski_00001', yeni: 'ChIJ_yeni_00001' },
      { kod: 'o2', osm: 'node/2', eski: 'ChIJ_eski_00002', yeni: null },
    ]);
    expect(uyarilar).toEqual([]);
    expect(osmsuz).toBe(1);
  });

  it('BO sırayı değiştirse de (DB sırası farklı) eşleme OSM kimliğiyle; listede olmayan ya da iki kez geçen OSM kimliğine dokunulmaz', () => {
    const { farklar, uyarilar } = darYazimFarki(veri, [db[2], { osm: 'node/2', place_id: 'a' }, { osm: 'node/2', place_id: 'b' }]);
    expect(farklar).toEqual([]);
    expect(uyarilar).toEqual(['o1: node/1 yayındaki listede yok; dokunulmadı', 'o2: node/2 yayındaki listede birden çok satırda; dokunulmadı']);
  });

  it('#1488 KK1: dosyada aynı OSM kimliği birden çok satırda: o satırlara dokunulmaz, diğerleri yazılır', () => {
    const v = {
      ...veri,
      oneriler: [
        ...veri.oneriler,
        { sira: 5, ad: 'İkinci Göl', kategori: 'doga', neden: 'Göl', osm: 'node/1', place_id: 'ChIJ_tekrar_0001' },
      ],
    };
    const { farklar, uyarilar } = darYazimFarki(v, db);
    expect(farklar).toEqual([{ kod: 'o2', osm: 'node/2', eski: 'ChIJ_eski_00002', yeni: null }]);
    expect(uyarilar).toEqual(['o1: node/1 dosyada birden çok satırda; dokunulmadı', 'o5: node/1 dosyada birden çok satırda; dokunulmadı']);
  });

  it('okuma sorgusu yalnız osm ve place_id okur; BO alanları okunmaz', () => {
    const q = darYazimOkumaSql('bolu');
    expect(q).toContain("jsonb_build_object('osm', osm, 'place_id', place_id)");
    for (const a of ['ad', 'neden', 'gorunur', 'kategori', 'amaclar', 'lat', 'lng']) expect(q).not.toMatch(new RegExp(`'${a}'|\\b${a},`));
    expect(() => darYazimOkumaSql("bolu'; drop")).toThrow();
  });
});

describe('#1442 KK3d-3 dar yazım: BO alanlarına dokunmaz', () => {
  it('yazan çağrının girdisinde yalnız osm, eski, yeni var (dosyada ad, neden, gorunur farklı olsa da)', async () => {
    const d = sahte();
    await ilDarYazimAdimi({ veri, kuru: false, oku: d.oku, yaz: d.yaz, bildir: d.bildir });
    expect(d.yazilan).toHaveLength(1);
    for (const f of d.yazilan[0]) for (const a of BO_ALANLARI) expect(f).not.toHaveProperty(a);
    const cagri = darYazimCagrisi('deneme', d.yazilan[0]);
    const girdi = JSON.parse(/(\[.*\])/.exec(cagri)[1]);
    expect(girdi).toEqual([
      { osm: 'node/1', eski: 'ChIJ_eski_00001', yeni: 'ChIJ_yeni_00001' },
      { osm: 'node/2', eski: 'ChIJ_eski_00002', yeni: null },
    ]);
    for (const a of BO_ALANLARI) expect(cagri).not.toContain(`"${a}"`);
    expect(cagri).toMatch(/^public\.icerik_il_place_id_yaz\('deneme', \$i[a-z0-9]+\$\[/);
  });

  it('gerçek yazım farkları yazar, satırlarda fark listesi', async () => {
    const d = sahte();
    const r = await ilDarYazimAdimi({ veri, kuru: false, oku: d.oku, yaz: d.yaz, bildir: d.bildir });
    expect(r.yazildi).toBe(true);
    expect(r.satir).toEqual(expect.arrayContaining(['o1 · ChIJ_eski_00001 → ChIJ_yeni_00001', 'o2 · ChIJ_eski_00002 → null']));
  });
});

describe('#1442 KK3d-3 dar yazım: kuru çalıştırma yazmaz', () => {
  it('kuru=true: yazan çağrı HİÇ yapılmaz; fark listesi basılır', async () => {
    const d = sahte();
    const r = await ilDarYazimAdimi({ veri, kuru: true, oku: d.oku, yaz: d.yaz, bildir: d.bildir });
    expect(d.yazilan).toHaveLength(0);
    expect(r.yazildi).toBe(false);
    const notice = d.loglar.find((l) => l.tur === 'notice');
    expect(notice.satirlar[0]).toBe('KURU: il deneme · hiçbir şey yazılmadı');
    expect(notice.satirlar.slice(2)).toEqual(['o1 · ChIJ_eski_00001 → ChIJ_yeni_00001', 'o2 · ChIJ_eski_00002 → null']);
    // Log herkese açık: ad yok.
    for (const s of d.loglar.flatMap((l) => l.satirlar)) for (const o of veri.oneriler) expect(s).not.toContain(o.ad);
  });

  it('fark yoksa gerçek çalıştırmada da yazılmaz (KK3d-5: yazımdan sonra kuru → 0 fark)', async () => {
    const d = sahte({ satirlar: [{ osm: 'node/1', place_id: 'ChIJ_yeni_00001' }, { osm: 'node/2', place_id: null }, db[2]] });
    const r = await ilDarYazimAdimi({ veri, kuru: false, oku: d.oku, yaz: d.yaz, bildir: d.bildir });
    expect(d.yazilan).toHaveLength(0);
    expect(r.farklar).toEqual([]);
  });

  it('liste yayında değilse ya da yoksa durur, yazmaz', async () => {
    for (const yayinda of [false, null]) {
      const d = sahte({ yayinda });
      await expect(ilDarYazimAdimi({ veri, kuru: false, oku: d.oku, yaz: d.yaz, bildir: d.bildir })).rejects.toBeInstanceOf(IlKapiHatasi);
      expect(d.yazilan).toHaveLength(0);
    }
  });

  it('yazan çağrı eksik satır yazarsa hata', async () => {
    const d = sahte();
    await expect(ilDarYazimAdimi({ veri, kuru: false, oku: d.oku, yaz: async () => ({ yazilan: 1 }), bildir: d.bildir })).rejects.toThrow('beklenmedik');
  });
});

describe('#1442 KK3d-1 yeniden bulma', () => {
  const bulVeri = {
    il: 'Deneme',
    slug: 'deneme',
    oneriler: [
      { sira: 1, ad: 'Büyük Göl', osm: 'node/1', place_id: 'ChIJ_eski_00001' },
      { sira: 2, ad: 'Seyir Tepesi', osm: 'node/2', place_id: 'ChIJ_eski_00002' },
      { sira: 3, ad: 'Eski Türbe', osm: 'node/3', place_id: 'ChIJ_eski_00003' },
      { sira: 4, ad: 'Lokanta', osm: 'node/4', place_id: 'ChIJ_eski_00004' },
      { sira: 5, ad: 'Silinmiş', osm: 'node/5', place_id: 'ChIJ_eski_00005' },
      { sira: 6, ad: 'Park', osm: 'node/6', place_id: 'ChIJ_eski_00006' },
    ],
  };
  const osmKonumlari = new Map([1, 2, 3, 4, 6].map((n) => [`node/${n}`, OSM]));
  const kimlik = {
    'Büyük Göl': ['ChIJ_yeni_00001', 'ChIJ_baska_0001'],
    'Seyir Tepesi': ['ChIJ_eski_00002', 'ChIJ_uzak_00002'],
    'Eski Türbe': ['ChIJ_eski_00003'],
    Lokanta: [],
    Park: ['ChIJ_eski_00006', 'ChIJ_uzak_00006'],
  };
  const konum = {
    ChIJ_yeni_00001: kuzey(OSM, IL_YENIDEN_BUL_M - 1),
    ChIJ_uzak_00002: kuzey(OSM, IL_YENIDEN_BUL_M + 1),
    ChIJ_uzak_00006: kuzey(OSM, 400),
  };
  function google() {
    const cagrilar = [];
    return {
      cagrilar,
      fn: async (g) => {
        cagrilar.push(g);
        if (g.islem === 'kimlik') return { sonuclar: g.sorgular.map((s) => ({ sorgu: s.metin, idler: kimlik[s.metin] ?? [] })) };
        return { yerler: g.idler.filter((id) => konum[id]).map((id) => ({ place_id: id, ...konum[id] })) };
      },
    };
  }

  it('100 m sınırının iki yanı, koru, aday yok, OSM konumu okunamayan satır; ad ve koordinat basılmaz', async () => {
    const g = google();
    const r = await ilKimlikYenidenBul({ veri: bulVeri, osmKonumlari, bul: [1, 2, 3, 4, 5, 6], koru: [3, 6], googleFn: g.fn });
    expect(r.sonuclar.map((s) => [s.kod, s.durum, s.yeni ?? null])).toEqual([
      ['o1', 'yeni', 'ChIJ_yeni_00001'],
      ['o2', 'null', null],
      ['o3', 'ayni', null],
      ['o4', 'null', null],
      ['o5', 'denetlenemedi', null],
      ['o6', 'ayni', null],
    ]);
    expect(r.satirlar[0]).toBe('o1 · ChIJ_eski_00001 → ChIJ_yeni_00001 (~100 m)');
    expect(r.satirlar[1]).toBe('o2 · ChIJ_eski_00002 → null (100 m içinde aday yok; denenen: ChIJ_uzak_00002 ~110 m)');
    expect(r.satirlar[2]).toBe('o3 · ChIJ_eski_00003 · aynı id döndü, dokunulmaz');
    expect(r.satirlar[4]).toBe("o5 · OSM konumu okunamadı; aranmadı");
    for (const s of r.satirlar) {
      for (const o of bulVeri.oneriler) expect(s).not.toContain(o.ad);
      expect(s).not.toMatch(/\d{1,3}\.\d{3,}/);
    }
    // Kimlik: OSM konumu merkezli, 100 m; okunamayan satır sorulmaz.
    const k = g.cagrilar.find((c) => c.islem === 'kimlik');
    expect(k.sorgular).toHaveLength(5);
    expect(k.sorgular.every((s) => s.yaricap_m === IL_YENIDEN_BUL_M && s.lat === OSM.lat && s.lng === OSM.lng)).toBe(true);
    // Konum: o1 ilk adayda uydu, o2'nin tek yeni adayı var; koru satırında aynı id dönünce sorulmaz.
    expect(g.cagrilar.filter((c) => c.islem === 'konum').flatMap((c) => c.idler)).toEqual(['ChIJ_yeni_00001', 'ChIJ_uzak_00002']);
    expect(r.konumIstek).toBe(2);
  });

  it('koru satırında aynı id dönmez ve uyan aday yoksa karar (dosyadaki id kalır)', async () => {
    const g = google();
    const r = await ilKimlikYenidenBul({ veri: bulVeri, osmKonumlari, bul: [2], koru: [2], googleFn: g.fn });
    expect(r.sonuclar[0].durum).toBe('ayni');
    const v = { ...bulVeri, oneriler: [{ sira: 2, ad: 'Lokanta', osm: 'node/2', place_id: 'ChIJ_eski_00002' }] };
    const r2 = await ilKimlikYenidenBul({ veri: v, osmKonumlari, bul: [2], koru: [2], googleFn: g.fn });
    expect(r2.sonuclar[0].durum).toBe('karar');
  });

  it('#1488 KK3: en çok 3 aday sırayla sorulur, ilk ≤ 100 m olanda durulur; hiçbiri uymazsa null', async () => {
    const v = {
      ...bulVeri,
      oneriler: [
        { sira: 7, ad: 'Kale', osm: 'node/7', place_id: 'ChIJ_eski_00007' },
        { sira: 8, ad: 'Hamam', osm: 'node/8', place_id: 'ChIJ_eski_00008' },
        { sira: 9, ad: 'Köprü', osm: 'node/9', place_id: 'ChIJ_eski_00009' },
      ],
    };
    const ko = new Map([7, 8, 9].map((n) => [`node/${n}`, OSM]));
    const idler = {
      // o7: ilk aday uzak, ikincisi 100 m içinde → ikinci önerilir, üçüncü sorulmaz.
      Kale: ['ChIJ_eski_00007', 'ChIJ_uzak_00007', 'ChIJ_yakin_0007', 'ChIJ_ucnc_00007'],
      // o8: dört aday da uzak → null; dördüncü sorulmaz.
      Hamam: ['ChIJ_uzak_0008a', 'ChIJ_uzak_0008b', 'ChIJ_uzak_0008c', 'ChIJ_uzak_0008d'],
      // o9: ilk aday uyar → ikinci sorulmaz.
      Köprü: ['ChIJ_yakin_0009', 'ChIJ_yakn2_0009'],
    };
    const yer = {
      ChIJ_uzak_00007: kuzey(OSM, 400),
      ChIJ_yakin_0007: kuzey(OSM, 30),
      ChIJ_ucnc_00007: kuzey(OSM, 10),
      ChIJ_uzak_0008a: kuzey(OSM, 300),
      ChIJ_uzak_0008b: kuzey(OSM, IL_YENIDEN_BUL_M + 1),
      ChIJ_uzak_0008c: kuzey(OSM, 500),
      ChIJ_uzak_0008d: kuzey(OSM, 5),
      ChIJ_yakin_0009: kuzey(OSM, 20),
      ChIJ_yakn2_0009: kuzey(OSM, 5),
    };
    const konumCagrilari = [];
    const fn = async (g) => {
      if (g.islem === 'kimlik') return { sonuclar: g.sorgular.map((s) => ({ sorgu: s.metin, idler: idler[s.metin] ?? [] })) };
      konumCagrilari.push(g.idler);
      return { yerler: g.idler.map((id) => ({ place_id: id, ...yer[id] })) };
    };
    const r = await ilKimlikYenidenBul({ veri: v, osmKonumlari: ko, bul: [7, 8, 9], googleFn: fn });
    expect(r.sonuclar.map((s) => [s.kod, s.durum, s.yeni ?? null])).toEqual([
      ['o7', 'yeni', 'ChIJ_yakin_0007'],
      ['o8', 'null', null],
      ['o9', 'yeni', 'ChIJ_yakin_0009'],
    ]);
    // Tur başına bir çağrı: 1. turda her satırın ilk adayı, sonra yalnız uymayanların sıradaki adayı.
    expect(konumCagrilari).toEqual([
      ['ChIJ_uzak_00007', 'ChIJ_uzak_0008a', 'ChIJ_yakin_0009'],
      ['ChIJ_yakin_0007', 'ChIJ_uzak_0008b'],
      ['ChIJ_uzak_0008c'],
    ]);
    // Maliyet: satır başına en çok 3 Essentials (o8: 3, o7: 2, o9: 1).
    expect(IL_YENIDEN_BUL_ADAY).toBe(3);
    expect(r.konumIstek).toBe(6);
    expect(r.satirlar[1]).toBe('o8 · ChIJ_eski_00008 → null (100 m içinde aday yok; denenen: ChIJ_uzak_0008a ~300 m, ChIJ_uzak_0008b ~110 m, ChIJ_uzak_0008c ~500 m)');
    for (const s of r.satirlar) {
      for (const o of v.oneriler) expect(s).not.toContain(o.ad);
      expect(s).not.toMatch(/\d{1,3}\.\d{3,}/);
    }
  });

  it('#1488 KK3: bir kez konumu sorulan aday sonraki turda yeniden sorulmaz', async () => {
    const v = {
      ...bulVeri,
      oneriler: [
        { sira: 7, ad: 'Kale', osm: 'node/7', place_id: 'ChIJ_eski_00007' },
        { sira: 8, ad: 'Hamam', osm: 'node/8', place_id: 'ChIJ_eski_00008' },
      ],
    };
    const ko = new Map([7, 8].map((n) => [`node/${n}`, OSM]));
    // o7'nin 1. adayı o8'in 2. adayı: 1. turda sorulur, 2. turda önbellekten okunur.
    const idler = {
      Kale: ['ChIJ_ortak_0078', 'ChIJ_yakin_0007'],
      Hamam: ['ChIJ_uzak_0008a', 'ChIJ_ortak_0078', 'ChIJ_yakin_0008'],
    };
    const yer = {
      ChIJ_ortak_0078: kuzey(OSM, 400),
      ChIJ_yakin_0007: kuzey(OSM, 20),
      ChIJ_uzak_0008a: kuzey(OSM, 300),
      ChIJ_yakin_0008: kuzey(OSM, 30),
    };
    const konumCagrilari = [];
    const fn = async (g) => {
      if (g.islem === 'kimlik') return { sonuclar: g.sorgular.map((s) => ({ sorgu: s.metin, idler: idler[s.metin] ?? [] })) };
      konumCagrilari.push(g.idler);
      return { yerler: g.idler.map((id) => ({ place_id: id, ...yer[id] })) };
    };
    const r = await ilKimlikYenidenBul({ veri: v, osmKonumlari: ko, bul: [7, 8], googleFn: fn });
    expect(r.sonuclar.map((s) => [s.kod, s.durum, s.yeni ?? null])).toEqual([
      ['o7', 'yeni', 'ChIJ_yakin_0007'],
      ['o8', 'yeni', 'ChIJ_yakin_0008'],
    ]);
    const hepsi = konumCagrilari.flat();
    expect(hepsi.filter((id) => id === 'ChIJ_ortak_0078')).toHaveLength(1);
    expect(konumCagrilari).toEqual([
      ['ChIJ_ortak_0078', 'ChIJ_uzak_0008a'],
      ['ChIJ_yakin_0007'],
      ['ChIJ_yakin_0008'],
    ]);
    expect(r.konumIstek).toBe(hepsi.length);
  });

  it('#1527 KK1: Google aynı adayı bir satırda iki kez döndürse de 3 aday hakkı farklı adaylara gider', async () => {
    const v = { ...bulVeri, oneriler: [{ sira: 7, ad: 'Kale', osm: 'node/7', place_id: 'ChIJ_eski_00007' }] };
    const ko = new Map([['node/7', OSM]]);
    // Uzak aday iki kez geliyor; üçüncü farklı aday 100 m içinde. Ayıklama olmasa hak [uzak, uzak, uzak2]'ye gider ve null çıkar.
    const idler = { Kale: ['ChIJ_uzak_00007', 'ChIJ_uzak_00007', 'ChIJ_uzk2_00007', 'ChIJ_yakin_0007'] };
    const yer = { ChIJ_uzak_00007: kuzey(OSM, 400), ChIJ_uzk2_00007: kuzey(OSM, 250), ChIJ_yakin_0007: kuzey(OSM, 20) };
    const konumCagrilari = [];
    const fn = async (g) => {
      if (g.islem === 'kimlik') return { sonuclar: g.sorgular.map((s) => ({ sorgu: s.metin, idler: idler[s.metin] ?? [] })) };
      konumCagrilari.push(g.idler);
      return { yerler: g.idler.map((id) => ({ place_id: id, ...yer[id] })) };
    };
    const r = await ilKimlikYenidenBul({ veri: v, osmKonumlari: ko, bul: [7], googleFn: fn });
    expect(r.sonuclar.map((s) => [s.kod, s.durum, s.yeni ?? null])).toEqual([['o7', 'yeni', 'ChIJ_yakin_0007']]);
    // #1527 KK3: satır başına en çok 3 konum isteği; her id bir kez.
    expect(konumCagrilari).toEqual([['ChIJ_uzak_00007'], ['ChIJ_uzk2_00007'], ['ChIJ_yakin_0007']]);
    expect(r.konumIstek).toBe(IL_YENIDEN_BUL_ADAY);
  });

  it('#1527 KK2: null satırında denenen her adayın mesafesi ya da "konum yok"; ad ve koordinat yok', async () => {
    const v = {
      ...bulVeri,
      oneriler: [
        { sira: 8, ad: 'Hamam', osm: 'node/8', place_id: 'ChIJ_eski_00008' },
        { sira: 9, ad: 'Köprü', osm: 'node/9', place_id: 'ChIJ_eski_00009' },
      ],
    };
    const ko = new Map([8, 9].map((n) => [`node/${n}`, OSM]));
    const idler = {
      Hamam: ['ChIJ_uzak_0008a', 'ChIJ_yok_00008b', 'ChIJ_uzak_0008c'],
      Köprü: ['ChIJ_yok_00009a', 'ChIJ_yok_00009b'],
    };
    const yer = { ChIJ_uzak_0008a: kuzey(OSM, 300), ChIJ_uzak_0008c: kuzey(OSM, 1250) };
    const fn = async (g) => {
      if (g.islem === 'kimlik') return { sonuclar: g.sorgular.map((s) => ({ sorgu: s.metin, idler: idler[s.metin] ?? [] })) };
      return { yerler: g.idler.filter((id) => yer[id]).map((id) => ({ place_id: id, ...yer[id] })) };
    };
    const r = await ilKimlikYenidenBul({ veri: v, osmKonumlari: ko, bul: [8, 9], koru: [9], googleFn: fn });
    expect(r.sonuclar.map((s) => [s.kod, s.durum, s.neden])).toEqual([
      ['o8', 'null', 'aday uzak'],
      ['o9', 'karar', 'aday konumu gelmedi'],
    ]);
    expect(r.satirlar).toEqual([
      'o8 · ChIJ_eski_00008 → null (100 m içinde aday yok; denenen: ChIJ_uzak_0008a ~300 m, ChIJ_yok_00008b konum yok, ChIJ_uzak_0008c ~1300 m)',
      'o9 · ChIJ_eski_00009 · aynı id dönmedi, 100 m içinde aday yok; denenen: ChIJ_yok_00009a konum yok, ChIJ_yok_00009b konum yok; Ürün kararı, dosyadaki id kalır',
    ]);
    for (const s of r.satirlar) {
      for (const o of v.oneriler) expect(s).not.toContain(o.ad);
      expect(s).not.toMatch(/\d{1,3}\.\d{3,}/);
    }
  });

  it('istek denetimi', () => {
    expect(bulIstegiHatasi({ bul: [1, 2], koru: [2] })).toBeNull();
    expect(bulIstegiHatasi({ bul: [] })).toMatch('istek.bul');
    expect(bulIstegiHatasi({ bul: [1, 1] })).toMatch('istek.bul');
    expect(bulIstegiHatasi({ bul: [1], koru: [2] })).toMatch('istek.koru');
    expect(bulIstegiHatasi({ bul: [1], yaz: true })).toMatch('bilinmiyor');
  });
});
