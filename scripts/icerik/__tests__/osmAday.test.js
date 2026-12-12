// #328 KK1–KK4: `osm` aday listesi Overpass'ı yeniden denemeyle ve süre bütçesiyle sorar; düşerse tek satırlık hata.
import { adEslesir, adKalibi, adaylariAyikla, adlaBulunanYol, carsiAdayi, eslemeSorgusu, OSM_ADAY_BUTCE_MS, osmAdaylariOku, overpassSorgusu, yolOrtaNoktasi } from '../aday.mjs';
import { osmEslestir } from '../dogrula.mjs';
import { OsmOkumaHatasi } from '../konum.mjs';

const yanit = (status, govde = { elements: [] }) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: () => null },
  json: async () => govde,
});
const sahteFetch = (...sira) => jest.fn(async () => sira.shift() ?? yanit(504));
const bekle = jest.fn(async () => undefined);

const merkez = { lat: 38.42, lng: 27.14 };
const osmCevabi = {
  elements: [
    { type: 'node', id: 1, lat: 38.41, lon: 27.13, tags: { name: 'Müze', tourism: 'museum', wikidata: 'Q1' } },
    { type: 'way', id: 2, center: { lat: 38.43, lon: 27.15 }, tags: { name: 'Park', 'name:tr': 'Park TR', leisure: 'park' } },
    { type: 'node', id: 3, lat: 38.4, lon: 27.1, tags: { amenity: 'cafe' } },
  ],
};

beforeEach(() => bekle.mockClear());

describe('osmAdaylariOku (#328)', () => {
  it('KK1/KK4: Overpass 504, 504, başarı → aday listesi oluşur', async () => {
    const fetchFn = sahteFetch(yanit(504), yanit(504), yanit(200, osmCevabi));
    const adaylar = await osmAdaylariOku(merkez, 8000, { fetchFn, bekle });
    expect(fetchFn).toHaveBeenCalledTimes(3);
    expect(bekle).toHaveBeenCalledTimes(1);
    expect(adaylar).toEqual([
      { osm: 'node/1', ad: 'Müze', lat: 38.41, lng: 27.13, etiketler: { name: 'Müze', tourism: 'museum', wikidata: 'Q1' } },
      { osm: 'way/2', ad: 'Park TR', lat: 38.43, lng: 27.15, etiketler: { name: 'Park', 'name:tr': 'Park TR', leisure: 'park' } },
    ]);
  });

  it('KK1/KK3/KK4: Overpass hep 504 → tek satırlık hata (Overpass 504, 3 deneme)', async () => {
    const fetchFn = sahteFetch();
    const hata = await osmAdaylariOku(merkez, 8000, { fetchFn, bekle }).catch((e) => e);
    expect(hata).toBeInstanceOf(OsmOkumaHatasi);
    expect(hata.message).toBe('OSM aday listesi okunamadı (Overpass 504, 3 deneme)');
    expect(hata.message).not.toContain('\n');
    expect(bekle).toHaveBeenCalledTimes(2);
  });

  it('KK1: Retry-After başlığına uyar', async () => {
    const r429 = { ...yanit(429), headers: { get: (k) => (k === 'retry-after' ? '7' : null) } };
    const fetchFn = sahteFetch(r429, r429, yanit(200, osmCevabi));
    await osmAdaylariOku(merkez, 8000, { fetchFn, bekle });
    expect(bekle).toHaveBeenCalledWith(7000);
  });

  it('KK2/KK3: bütçe dolunca durur → "Overpass süre bütçesi doldu, N deneme"', async () => {
    let t = 0;
    const simdi = () => t;
    const fetchFn = sahteFetch();
    const hata = await osmAdaylariOku(merkez, 8000, { fetchFn, bekle, simdi, butceMs: 4_000 }).catch((e) => e);
    expect(hata).toBeInstanceOf(OsmOkumaHatasi);
    expect(hata.message).toBe('OSM aday listesi okunamadı (Overpass süre bütçesi doldu, 1 deneme)');
    expect(bekle).not.toHaveBeenCalled();
  });

  it('KK2: bütçe sabiti 15 dk', () => {
    expect(OSM_ADAY_BUTCE_MS).toBe(15 * 60_000);
  });

  it('geçici olmayan 400 hemen durur', async () => {
    const fetchFn = sahteFetch(yanit(400));
    const hata = await osmAdaylariOku(merkez, 8000, { fetchFn, bekle }).catch((e) => e);
    expect(hata.message).toBe('OSM aday listesi okunamadı (Overpass 400, 1 deneme)');
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});

// #424 KK1 (26 Kasım eki): aday sorgusu adlı doğa nesnelerini de getirir; alan adayında sınır kutusu (`out bb`, KK-ek2).
// Örnekler SENTETİK (Erzincan/Gümüşhane benzeri; kimlik ve koordinat yaklaşık); Google verisi değil.
describe('osm aday listesi: doğa nesneleri (#424)', () => {
  it('KK1: sorgu natural (cave_entrance|waterfall|water|spring|peak|valley|gorge|beach) ve waterway=waterfall sorar; ad zorunlu; tek sorgu, `out tags bb`', () => {
    const q = overpassSorgusu(merkez, 8000);
    expect(q).toContain('nwr(around:8000,38.42,27.14)["natural"~"^(water|peak|beach|cave_entrance|waterfall|spring|valley|gorge)$"]["name"];');
    expect(q).toContain('nwr(around:8000,38.42,27.14)["waterway"="waterfall"]["name"];');
    expect(q.match(/\[out:json\]/g)).toHaveLength(1);
    // #1073: ilk çıktı `out tags bb`; yaya yolları aynı istekte ikinci çıktıda (`out geom`).
    expect(q).toContain(');\nout tags bb;\n');
    for (const satir of q.split('\n').filter((x) => /^ {2}nwr?\(|^way\(/.test(x))) expect(satir).toContain('["name"]');
  });

  it('KK1/KK-ek2: osm-esle kare sorgusu da doğa satırlarını sorar, `out tags bb` ile biter; tek sorgu', () => {
    expect(eslemeSorgusu([40.1, 31.2, 40.2, 31.3])).toBe(`[out:json][timeout:90];
(
  nwr(40.1,31.2,40.2,31.3)["tourism"]["name"];
  nwr(40.1,31.2,40.2,31.3)["historic"]["name"];
  nwr(40.1,31.2,40.2,31.3)["amenity"]["name"];
  nwr(40.1,31.2,40.2,31.3)["leisure"]["name"];
  nwr(40.1,31.2,40.2,31.3)["place"]["name"];
  nwr(40.1,31.2,40.2,31.3)["natural"~"^(water|peak|beach|cave_entrance|waterfall|spring|valley|gorge)$"]["name"];
  nwr(40.1,31.2,40.2,31.3)["waterway"="waterfall"]["name"];
);
out tags bb;`);
  });

  const doga = {
    elements: [
      // Mağara girişi (node).
      { type: 'node', id: 4241, lat: 39.62, lon: 39.05, tags: { name: 'Karaca Mağarası', natural: 'cave_entrance' } },
      // Şelale (node, waterway=waterfall).
      { type: 'node', id: 4242, lat: 39.7, lon: 39.6, tags: { name: 'Girlevik Şelalesi', waterway: 'waterfall' } },
      // Göl (way, sınır kutusuyla).
      { type: 'way', id: 4243, bounds: { minlat: 40.3, minlon: 39.4, maxlat: 40.31, maxlon: 39.42 }, tags: { name: 'Limni Gölü', natural: 'water' } },
      // Adsız göl alınmaz.
      { type: 'way', id: 4244, bounds: { minlat: 40.3, minlon: 39.4, maxlat: 40.31, maxlon: 39.42 }, tags: { natural: 'water' } },
    ],
  };

  it('KK-ek: mağara, şelale ve göl adayı çıkar; gölde sınır kutusu ve merkez var', async () => {
    const fetchFn = sahteFetch(yanit(200, doga));
    const adaylar = await osmAdaylariOku(merkez, 8000, { fetchFn, bekle });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(adaylar).toEqual([
      { osm: 'node/4241', ad: 'Karaca Mağarası', lat: 39.62, lng: 39.05, etiketler: { name: 'Karaca Mağarası', natural: 'cave_entrance' } },
      { osm: 'node/4242', ad: 'Girlevik Şelalesi', lat: 39.7, lng: 39.6, etiketler: { name: 'Girlevik Şelalesi', waterway: 'waterfall' } },
      { osm: 'way/4243', ad: 'Limni Gölü', lat: 40.305, lng: 39.41, sinir: [40.3, 39.4, 40.31, 39.42], etiketler: { name: 'Limni Gölü', natural: 'water' } },
    ]);
  });

  it('KK2/KK-ek1: il listesi adayında da gezi hattının kuralı: göl kıyısındaki nokta eşleşir, aynı uzaklıktaki mağara (node) eşleşmez', () => {
    const [magara, , gol] = adaylariAyikla(doga).map((a) => ({ ...a, adlar: [a.ad] }));
    // Gölün kuzey kıyısının ~110 m dışında, merkezine ~660 m.
    expect(osmEslestir({ ad: 'Limni Gölü', lat: 40.311, lng: 39.41 }, [gol])?.osm_id).toBe('way/4243');
    expect(osmEslestir({ ad: 'Karaca Mağarası', lat: 39.626, lng: 39.05 }, [magara])).toBeNull();
  });
});

// #1073: pazarlar ve adlı yaya sokakları. Örnekler SENTETİK (Fethiye/Bodrum benzeri; kimlik ve koordinat uydurma); Google
// verisi değil.
describe('osm aday listesi: pazar ve yaya sokağı (#1073)', () => {
  it('KK1: sorgu pazarı (node, way) ve adlı yaya yolunu sorar; yaya yolu çizgisiyle (`out geom`); tek istek', () => {
    const q = overpassSorgusu(merkez, 8000);
    expect(q).toContain('nw(around:8000,38.42,27.14)["amenity"="marketplace"]["name"];');
    expect(q).toContain('way(around:8000,38.42,27.14)["highway"="pedestrian"]["name"];\nout geom;');
    expect(q.match(/\[out:json\]/g)).toHaveLength(1);
    expect(q.trim().endsWith('out geom;')).toBe(true);
  });

  const cevap = {
    elements: [
      // Pazar (node).
      { type: 'node', id: 10731, lat: 36.62, lon: 29.11, tags: { name: 'Salı Pazarı', amenity: 'marketplace' } },
      // Pazar (way, sınır kutusuyla).
      { type: 'way', id: 10732, bounds: { minlat: 36.62, minlon: 29.1, maxlat: 36.622, maxlon: 29.104 }, tags: { name: 'Balık Pazarı', amenity: 'marketplace' } },
      // Adlı yaya sokağı: L biçimli (kuzeye ~111 m, doğuya ~267 m); kutunun ortası (37.0305, 27.4315) sokağın dışında kalır.
      {
        type: 'way',
        id: 10733,
        bounds: { minlat: 37.03, minlon: 27.43, maxlat: 37.031, maxlon: 27.433 },
        geometry: [
          { lat: 37.03, lon: 27.43 },
          { lat: 37.031, lon: 27.43 },
          { lat: 37.031, lon: 27.433 },
        ],
        tags: { name: 'Barlar Sokağı', highway: 'pedestrian' },
      },
      // Adsız yaya yolu alınmaz.
      { type: 'way', id: 10734, bounds: { minlat: 37.0, minlon: 27.4, maxlat: 37.001, maxlon: 27.401 }, geometry: [{ lat: 37.0, lon: 27.4 }, { lat: 37.001, lon: 27.401 }], tags: { highway: 'pedestrian' } },
    ],
  };

  it('KK3: pazar ve yaya sokağı adaylara girer, adsız yaya yolu girmez; yolun konumu çizginin orta noktası', async () => {
    const fetchFn = sahteFetch(yanit(200, cevap));
    const adaylar = await osmAdaylariOku(merkez, 8000, { fetchFn, bekle });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(adaylar.map((a) => a.osm)).toEqual(['node/10731', 'way/10732', 'way/10733']);
    const yol = adaylar[2];
    expect(yol.ad).toBe('Barlar Sokağı');
    expect(yol.etiketler).toEqual({ name: 'Barlar Sokağı', highway: 'pedestrian' });
    // Yarı uzunluk (~189 m) doğu kolunda, köşeden ~78 m sonra: sokağın üstünde, kutunun ortasında değil.
    expect(yol.lat).toBeCloseTo(37.031, 6);
    expect(yol.lng).toBeGreaterThan(27.4305);
    expect(yol.lng).toBeLessThan(27.431);
    expect(yol.sinir).toEqual([37.03, 27.43, 37.031, 27.433]);
  });

  it('KK4: adaya yalnız OSM kimliği, ad, konum ve seçilen OSM etiketleri girer', () => {
    const [pazar] = adaylariAyikla({ elements: [{ type: 'node', id: 1, lat: 36.6, lon: 29.1, tags: { name: 'Pazar', amenity: 'marketplace', phone: '+90', 'addr:street': 'X' } }] });
    expect(Object.keys(pazar).sort()).toEqual(['ad', 'etiketler', 'lat', 'lng', 'osm']);
    expect(pazar.etiketler).toEqual({ name: 'Pazar', amenity: 'marketplace' });
  });

  it('aynı yol iki çıktıda gelirse tek aday; çizgili kayıt kalır (konum orta nokta)', () => {
    const e = { type: 'way', id: 5, bounds: { minlat: 1, minlon: 1, maxlat: 1.001, maxlon: 1.003 }, tags: { name: 'Çarşı Sokağı', highway: 'pedestrian', amenity: 'marketplace' } };
    const geometry = [{ lat: 1, lon: 1 }, { lat: 1.001, lon: 1 }, { lat: 1.001, lon: 1.003 }];
    const adaylar = adaylariAyikla({ elements: [e, { ...e, geometry }] });
    expect(adaylar).toHaveLength(1);
    expect(adaylar[0].lat).toBeCloseTo(1.001, 6);
    expect(adaylar[0].lng).toBeGreaterThan(1.0005);
  });

  it('kapalı yaya alanı (meydan): konum kutunun ortası', () => {
    const halka = [{ lat: 1, lon: 1 }, { lat: 1.002, lon: 1 }, { lat: 1.002, lon: 1.002 }, { lat: 1, lon: 1.002 }, { lat: 1, lon: 1 }];
    expect(yolOrtaNoktasi(halka)).toBeNull();
    const [m] = adaylariAyikla({ elements: [{ type: 'way', id: 6, bounds: { minlat: 1, minlon: 1, maxlat: 1.002, maxlon: 1.002 }, geometry: halka, tags: { name: 'Meydan', highway: 'pedestrian', area: 'yes' } }] });
    expect(m.lat).toBeCloseTo(1.001, 6);
    expect(m.lng).toBeCloseTo(1.001, 6);
  });

  it('KK2: pazar ve yaya sokağı çarşı sayılır; restoran sayılmaz', () => {
    expect(carsiAdayi({ etiketler: { amenity: 'marketplace' } })).toBe(true);
    expect(carsiAdayi({ etiketler: { highway: 'pedestrian' } })).toBe(true);
    expect(carsiAdayi({ etiketler: { amenity: 'restaurant' } })).toBe(false);
  });

  it('yolOrtaNoktasi: düz yolda ortası; boş ya da geçersiz çizgide null', () => {
    const o = yolOrtaNoktasi([{ lat: 0, lon: 0 }, { lat: 0, lon: 0.002 }]);
    expect(o?.lat).toBe(0);
    expect(o?.lng).toBeCloseTo(0.001, 6);
    expect(yolOrtaNoktasi([])).toBeNull();
    expect(yolOrtaNoktasi(undefined)).toBeNull();
    expect(yolOrtaNoktasi([{ lat: 1, lon: 2 }])).toEqual({ lat: 1, lng: 2 });
  });
});

// #1073 KK5: `ad` verilince adı bu metni içeren bütün `highway` way'leri aday olur. Örnekler SENTETİK (kimlik ve koordinat
// uydurma); Google verisi değil.
describe('osm aday listesi: adla yol araması (#1073 KK5)', () => {
  const yol = (id, name, highway = 'tertiary') => ({
    type: 'way',
    id,
    bounds: { minlat: 40.46, minlon: 31.2, maxlat: 40.461, maxlon: 31.202 },
    geometry: [{ lat: 40.46, lon: 31.2 }, { lat: 40.46, lon: 31.202 }],
    tags: { name, highway },
  });
  const cevap = {
    elements: [
      { type: 'node', id: 1, lat: 40.46, lon: 31.21, tags: { name: 'Müze', tourism: 'museum' } },
      yol(37, 'Demirciler Caddesi'),
      yol(38, 'Bakırcılar Sokağı', 'residential'),
      yol(39, 'DEMİRCİLER ÇIKMAZI', 'service'),
      yol(40, 'demırcıler yolu', 'unclassified'),
    ],
  };

  it('KK5: ad: "Demirciler" → tertiary "Demirciler Caddesi" girer (orta nokta, kategori carsi), adı eşleşmeyen yol girmez', async () => {
    const fetchFn = sahteFetch(yanit(200, cevap));
    const adaylar = await osmAdaylariOku(merkez, 3000, { fetchFn, bekle, ad: 'Demirciler' });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(adaylar.map((a) => a.osm)).toEqual(['node/1', 'way/37', 'way/39', 'way/40']);
    const d = adaylar[1];
    expect(d).toMatchObject({ ad: 'Demirciler Caddesi', kategori: 'carsi', etiketler: { name: 'Demirciler Caddesi', highway: 'tertiary' } });
    expect(d.lat).toBeCloseTo(40.46, 6);
    expect(d.lng).toBeCloseTo(31.201, 6);
    expect(carsiAdayi(d)).toBe(true);
    expect(adaylar.find((a) => a.osm === 'way/38')).toBeUndefined();
    // Müze `kategori` almaz, çarşı sayılmaz.
    expect(adaylar[0].kategori).toBeUndefined();
    expect(carsiAdayi(adaylar[0])).toBe(false);
  });

  it('KK5: ad yokken aynı yol girmez; sorgu bugünkü gibi', async () => {
    const fetchFn = sahteFetch(yanit(200, cevap));
    const adaylar = await osmAdaylariOku(merkez, 3000, { fetchFn, bekle });
    expect(adaylar.map((a) => a.osm)).toEqual(['node/1']);
    expect(overpassSorgusu(merkez, 3000, {})).toBe(overpassSorgusu(merkez, 3000));
    expect(overpassSorgusu(merkez, 3000, { ad: '' })).toBe(overpassSorgusu(merkez, 3000));
    expect(overpassSorgusu(merkez, 3000)).not.toContain('"name"~');
  });

  it('KK5: ad verilince sorgu üçüncü çıktıda adı içeren bütün highway way\'lerini çizgisiyle sorar; tek istek', () => {
    const q = overpassSorgusu(merkez, 3000, { ad: 'Arasta' });
    expect(q.startsWith(overpassSorgusu(merkez, 3000))).toBe(true);
    expect(q).toContain('way(around:3000,38.42,27.14)["highway"]["name"~"(a|A)(r|R)(a|A)(s|S)(t|T)(a|A)"];\nout geom;');
    expect(q.match(/\[out:json\]/g)).toHaveLength(1);
  });

  it('KK5: Türkçe harf duyarsız: İ/i/I/ı aynı; büyük-küçük farkı yok', () => {
    expect(adKalibi('Demirciler')).toBe('(d|D)(e|E)(m|M)(i|I|İ|ı)(r|R)(c|C)(i|I|İ|ı)(l|L)(e|E)(r|R)');
    expect(adKalibi('çİ')).toBe('(ç|Ç)(i|I|İ|ı)');
    for (const name of ['Demirciler Caddesi', 'DEMİRCİLER', 'DEMIRCILER', 'demırcıler', 'Eski Demirciler Sk.']) {
      expect(adEslesir({ name }, 'demİrcİler')).toBe(true);
    }
    expect(adEslesir({ name: 'Arasta Sokağı' }, 'ARASTA')).toBe(true);
    expect(adEslesir({ name: 'Bakırcılar Sokağı' }, 'Demirciler')).toBe(false);
    expect(adEslesir({ name: 'Demirci Sokağı' }, 'Demirciler')).toBe(false);
    expect(adEslesir({ name: 'Demirciler' }, undefined)).toBe(false);
  });

  it('KK5: girdi kaçırılır: tırnak, ters bölü ve regex işaretleri sorgudan ya da ifadeden çıkamaz', () => {
    const kotu = 'a"];out;way["x\\.*(|)[]{}+?^$b';
    const k = adKalibi(kotu);
    expect(k).toMatch(/^[\p{L}\p{N}().|]+$/u);
    expect(k).not.toMatch(/["\\[\]{}*+?^$;]/);
    const q = overpassSorgusu(merkez, 3000, { ad: kotu });
    // Üçüncü çıktının ad satırında tek tırnak çifti var: girdi dizgiyi kapatamaz.
    const satir = q.split('\n').find((x) => x.includes('"name"~'));
    expect(satir.match(/"/g)).toHaveLength(6);
    // Harf ve rakam dışı karakter istemcide de tek karakter sayılır; düzenli ifade olarak yorumlanmaz.
    expect(adEslesir({ name: 'Demirciler.Caddesi' }, 'Demirciler Caddesi')).toBe(true);
    expect(adEslesir({ name: 'Herhangi' }, '.*')).toBe(false);
  });

  it('KK5: özetteki "adla bulunan yol" sayısı adı eşleşen yaya yolunu da sayar; yol olmayanı ve adı eşleşmeyeni saymaz', () => {
    const adaylar = adaylariAyikla(
      {
        elements: [
          { ...yol(41, 'Arasta', 'pedestrian') },
          yol(42, 'Arasta Sokağı', 'residential'),
          yol(43, 'Çarşı Sokağı', 'residential'),
          { type: 'node', id: 44, lat: 40.46, lon: 31.2, tags: { name: 'Arasta Kafe', amenity: 'cafe' } },
        ],
      },
      { ad: 'arasta' },
    );
    expect(adaylar.map((a) => a.osm)).toEqual(['way/41', 'way/42', 'node/44']);
    expect(adaylar.filter((a) => adlaBulunanYol(a, 'arasta')).map((a) => a.osm)).toEqual(['way/41', 'way/42']);
  });

  it('KK5: geçersiz ad (tek harf, yalnız işaret, 60 karakterden uzun, metin değil) reddedilir', () => {
    for (const ad of ['a', '.*', ' ', 'x'.repeat(61), 42, {}]) expect(() => overpassSorgusu(merkez, 3000, { ad })).toThrow(RangeError);
  });
});

describe('osm aday listesi: adla bulunan yaya yolu ve NFD ad (#1470)', () => {
  const yaya = (id, name) => ({
    type: 'way',
    id,
    bounds: { minlat: 40.46, minlon: 31.2, maxlat: 40.461, maxlon: 31.202 },
    geometry: [{ lat: 40.46, lon: 31.2 }, { lat: 40.46, lon: 31.202 }],
    tags: { name, highway: 'pedestrian' },
  });

  it('KK2: ad: "Arasta" → yaya yolu "Arasta" açıkça kategori carsi alır; adı eşleşmeyen yaya yolu almaz', () => {
    const veri = { elements: [yaya(41, 'Arasta'), yaya(45, 'Bedesten Önü')] };
    const adaylar = adaylariAyikla(veri, { ad: 'Arasta' });
    expect(adaylar.map((a) => [a.osm, a.kategori])).toEqual([
      ['way/41', 'carsi'],
      ['way/45', undefined],
    ]);
  });

  it('KK2: ad yokken yaya yolu kategori almaz (çarşı sayısı yine dolaylı)', () => {
    const [a] = adaylariAyikla({ elements: [yaya(41, 'Arasta')] });
    expect(a.kategori).toBeUndefined();
    expect(carsiAdayi(a)).toBe(true);
  });

  it('KK3: NFD yazılmış "Çarşı" (C + U+0327) NFC ad ile eşleşir; tersi de', () => {
    const nfd = 'Çarşı';
    expect(nfd).not.toBe('Çarşı');
    expect(nfd.normalize('NFC')).toBe('Çarşı');
    expect(adEslesir({ name: `${nfd} Sokağı` }, 'Çarşı')).toBe(true);
    expect(adEslesir({ 'name:tr': nfd }, 'çarşı')).toBe(true);
    expect(adEslesir({ name: 'Çarşı' }, nfd)).toBe(true);
    expect(adEslesir({ name: 'Carsi' }, 'Çarşı')).toBe(false);
    const [a] = adaylariAyikla({ elements: [yaya(46, nfd)] }, { ad: 'Çarşı' });
    expect(a).toMatchObject({ osm: 'way/46', kategori: 'carsi' });
  });
});
