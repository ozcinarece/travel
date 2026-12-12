// #1442 KK5: il listesinde konumla kimlik denetimi — 150 m sınırının iki yanı, Google konumu gelmeyen satır, parça bölme,
// log süzgeci (ad ve koordinat basılmaz).
import {
  googleKonumlariAl,
  IL_KIMLIK_M,
  ilKimlikDenetle,
  ilKimlikIdleri,
  ilLogSuzgeci,
  KONUM_PARCA,
  metreYuvarla,
  parcala,
} from '../il.mjs';
import { mesafeM } from '../dogrula.mjs';

// Meridyen boyunca 1° enlem (haversine, R = 6371 km): kuzeye `m` metre kaydırılan nokta tam `m` metre uzaktadır.
const METRE_DERECE = (6371000 * Math.PI) / 180;
const OSM = { lat: 40.7356123, lng: 31.6061456 };
const kuzey = (p, m) => ({ lat: p.lat + m / METRE_DERECE, lng: p.lng });

const AD = 'Eski Çarşı Bedesteni';
function liste() {
  return {
    il: 'Deneme',
    slug: 'deneme',
    oneriler: [
      { sira: 1, ad: AD, kategori: 'carsi', osm: 'node/1', place_id: 'ChIJ_kimlik_1' },
      { sira: 2, ad: 'Göl Kıyısı', kategori: 'doga', osm: 'way/2', place_id: 'ChIJ_kimlik_2' },
      { sira: 3, ad: 'OSMsiz Lokanta', kategori: 'yemek', place_id: 'ChIJ_osmsuz_3' },
      { sira: 4, ad: 'Kimliksiz Yer', kategori: 'tarih', osm: 'node/4', place_id: null },
      { sira: 12, ad: 'Uzak Bina', kategori: 'muze', osm: 'node/12', place_id: 'ChIJ_kimlik_12' },
    ],
  };
}
// Alan: yaklaşık 1,1 km × 1,1 km sınır kutusu, merkezi OSM noktası.
const ALAN = { ...OSM, sinir: [OSM.lat - 0.005, OSM.lng - 0.0065, OSM.lat + 0.005, OSM.lng + 0.0065] };
const osmKonumlari = () =>
  new Map([
    ['node/1', OSM],
    ['way/2', ALAN],
    ['node/4', OSM],
    ['node/12', OSM],
  ]);

describe('#1442 KK1: 150 m sınırı', () => {
  it('sınır 150 m; kurulum noktaları gerçekten 149 / 151 m uzakta', () => {
    expect(IL_KIMLIK_M).toBe(150);
    expect(mesafeM(OSM, kuzey(OSM, 149))).toBeCloseTo(149, 3);
    expect(mesafeM(OSM, kuzey(OSM, 151))).toBeCloseTo(151, 3);
  });

  it('149 m geçer (şüpheli değil, denetlendi)', () => {
    const g = new Map([['ChIJ_kimlik_1', kuzey(OSM, 149)]]);
    const veri = { ...liste(), oneriler: [liste().oneriler[0]] };
    const r = ilKimlikDenetle(veri, osmKonumlari(), g);
    expect(r.supheli).toEqual([]);
    expect(r.uyarilar).toEqual([]);
    expect(r.denetlenen).toBe(1);
  });

  it('151 m düşer: "kimlik şüpheli", yalnız sıra kodu, place_id ve yuvarlanmış metre', () => {
    const g = new Map([['ChIJ_kimlik_1', kuzey(OSM, 151)]]);
    const veri = { ...liste(), oneriler: [liste().oneriler[0]] };
    const r = ilKimlikDenetle(veri, osmKonumlari(), g);
    expect(r.supheli).toEqual(["o1: kimlik şüpheli, Google konumu OSM'den ~160 m uzak (en çok 150 m; ChIJ_kimlik_1)"]);
  });

  it('#1437 örneği: ~400 m uzaktaki başka işletme o12 olarak düşer', () => {
    const g = new Map([['ChIJ_kimlik_12', kuzey(OSM, 396)]]);
    const veri = { ...liste(), oneriler: [liste().oneriler[4]] };
    expect(ilKimlikDenetle(veri, osmKonumlari(), g).supheli).toEqual([
      "o12: kimlik şüpheli, Google konumu OSM'den ~400 m uzak (en çok 150 m; ChIJ_kimlik_12)",
    ]);
  });

  it('alan (way): Google noktası sınır kutusunun içindeyse merkezden uzak olsa da geçer; kutudan 151 m dışarıda düşer', () => {
    const veri = { ...liste(), oneriler: [liste().oneriler[1]] };
    const icinde = new Map([['ChIJ_kimlik_2', kuzey(OSM, 500)]]);
    expect(ilKimlikDenetle(veri, osmKonumlari(), icinde).supheli).toEqual([]);
    const kutuKenari = { lat: ALAN.sinir[2], lng: OSM.lng };
    expect(ilKimlikDenetle(veri, osmKonumlari(), new Map([['ChIJ_kimlik_2', kuzey(kutuKenari, 149)]])).supheli).toEqual([]);
    expect(ilKimlikDenetle(veri, osmKonumlari(), new Map([['ChIJ_kimlik_2', kuzey(kutuKenari, 151)]])).supheli).toHaveLength(1);
  });

  it('yalnız OSM\'li, OSM konumu okunmuş ve place_id\'li satırlar sorulur (tekrarsız)', () => {
    const veri = liste();
    veri.oneriler.push({ sira: 13, ad: 'Aynı Yer', kategori: 'muze', osm: 'node/1', place_id: 'ChIJ_kimlik_1' });
    veri.oneriler.push({ sira: 14, ad: 'Okunmamış', kategori: 'muze', osm: 'node/99', place_id: 'ChIJ_kimlik_99' });
    expect(ilKimlikIdleri(veri, osmKonumlari())).toEqual(['ChIJ_kimlik_1', 'ChIJ_kimlik_2', 'ChIJ_kimlik_12']);
  });
});

describe('#1442 KK5: Google konumu gelmeyen satır', () => {
  it('uyarı verir, şüpheli sayılmaz (yükleme durmaz); diğer satırlar yine denetlenir', () => {
    const g = new Map([
      ['ChIJ_kimlik_1', kuzey(OSM, 10)],
      ['ChIJ_kimlik_12', kuzey(OSM, 20)],
    ]);
    const r = ilKimlikDenetle(liste(), osmKonumlari(), g);
    expect(r.supheli).toEqual([]);
    expect(r.uyarilar).toEqual(['o2: Google konumu gelmedi; kimlik denetlenmedi (ChIJ_kimlik_2)']);
    expect(r.denetlenen).toBe(2);
  });

  it('Edge Function cevabında hata (404/502) olan id konumsuz kalır, sayılır ve satır uyarıya düşer', async () => {
    const googleFn = jest.fn(async ({ idler }) => ({
      islem: 'konum',
      yerler: idler.map((id) => (id === 'ChIJ_kimlik_2' ? { place_id: id, hata: 404 } : { place_id: id, ...kuzey(OSM, 5) })),
    }));
    const al = await googleKonumlariAl(googleFn, ['ChIJ_kimlik_1', 'ChIJ_kimlik_2', 'ChIJ_kimlik_12']);
    expect(al.hata).toBe(1);
    const r = ilKimlikDenetle(liste(), osmKonumlari(), al.konumlar);
    expect(r.supheli).toEqual([]);
    expect(r.uyarilar).toEqual(['o2: Google konumu gelmedi; kimlik denetlenmedi (ChIJ_kimlik_2)']);
  });

  it('OSM konumu okunamamış satır da uyarıdır (Google\'a sorulmaz)', () => {
    const o = osmKonumlari();
    o.delete('node/12');
    const r = ilKimlikDenetle(liste(), o, new Map());
    expect(r.uyarilar).toContain('o12: OSM konumu okunamadı; kimlik denetlenmedi');
    expect(ilKimlikIdleri(liste(), o)).not.toContain('ChIJ_kimlik_12');
  });
});

describe('#1442: konum sınırı (60) aşılınca parçalara bölünür', () => {
  it('61 id → 60 + 1, iki çağrı; yalnız `konum` işlemi ve id listesi gider', async () => {
    const idler = Array.from({ length: 61 }, (_, i) => `ChIJ_parca_${String(i).padStart(3, '0')}`);
    const googleFn = jest.fn(async ({ idler: p }) => ({ islem: 'konum', yerler: p.map((id) => ({ place_id: id, lat: 40, lng: 31 })) }));
    const al = await googleKonumlariAl(googleFn, [...idler, idler[0]]);
    expect(KONUM_PARCA).toBe(60);
    expect(googleFn).toHaveBeenCalledTimes(2);
    expect(googleFn.mock.calls.map(([g]) => Object.keys(g).sort())).toEqual([['idler', 'islem'], ['idler', 'islem']]);
    expect(googleFn.mock.calls.map(([g]) => [g.islem, g.idler.length])).toEqual([['konum', 60], ['konum', 1]]);
    expect(al).toMatchObject({ hata: 0, cagri: 2 });
    expect(al.konumlar.size).toBe(61);
  });

  it('50 id tek çağrı; boş liste hiç çağrı yapmaz', async () => {
    expect(parcala(Array.from({ length: 50 }, (_, i) => i))).toHaveLength(1);
    const googleFn = jest.fn();
    expect(await googleKonumlariAl(googleFn, [])).toMatchObject({ cagri: 0, hata: 0 });
    expect(googleFn).not.toHaveBeenCalled();
  });
});

describe('#1442 KK2: log süzgeci (ad ve koordinat basılmaz)', () => {
  const koordinatVar = (s) => /\d{1,3}[.,]\d{3,}/.test(s);

  it('denetim satırlarında ad ve koordinat yok; süzgeçten değişmeden geçer', () => {
    const veri = liste();
    const g = new Map([
      ['ChIJ_kimlik_1', kuzey(OSM, 151)],
      ['ChIJ_kimlik_12', kuzey(OSM, 1234)],
    ]);
    const { supheli, uyarilar } = ilKimlikDenetle(veri, osmKonumlari(), g);
    const satirlar = [...supheli, ...uyarilar];
    expect(satirlar).toHaveLength(3);
    for (const s of satirlar) {
      for (const o of veri.oneriler) expect(s).not.toContain(o.ad);
      expect(koordinatVar(s)).toBe(false);
    }
    expect(supheli[1]).toContain('~1300 m');
    expect(ilLogSuzgeci(satirlar, veri)).toEqual(satirlar);
  });

  it('sızan ad ve koordinat süzülür; sıra kodu, place_id ve metre kalır', () => {
    const veri = liste();
    const sizan = [
      `o1: ${AD} kimlik şüpheli (${OSM.lat}, ${OSM.lng}) ~160 m; ChIJ_kimlik_1`,
      'o2: Göl Kıyısı 40,7356123 31,6061456',
      'o12: konum -33.8675219',
    ];
    const suzulmus = ilLogSuzgeci(sizan, veri);
    for (const s of suzulmus) {
      for (const o of veri.oneriler) expect(s).not.toContain(o.ad);
      expect(koordinatVar(s)).toBe(false);
    }
    expect(suzulmus[0]).toMatch(/^o1: \[süzüldü\] kimlik şüpheli .* ~160 m; ChIJ_kimlik_1$/);
    expect(suzulmus[2]).toBe('o12: konum [süzüldü]');
  });

  it('metre yuvarlaması', () => {
    expect(metreYuvarla(396)).toBe('~400 m');
    expect(metreYuvarla(151)).toBe('~160 m');
    expect(metreYuvarla(1234)).toBe('~1300 m');
    expect(metreYuvarla(0.4)).toBe('~10 m');
  });
});
