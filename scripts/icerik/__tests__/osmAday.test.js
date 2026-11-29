// #328 KK1–KK4: `osm` aday listesi Overpass'ı yeniden denemeyle ve süre bütçesiyle sorar; düşerse tek satırlık hata.
import { adaylariAyikla, eslemeSorgusu, OSM_ADAY_BUTCE_MS, osmAdaylariOku, overpassSorgusu } from '../aday.mjs';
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
    expect(q.trim().endsWith('out tags bb;')).toBe(true);
    for (const satir of q.split('\n').filter((x) => x.startsWith('  nwr'))) expect(satir).toContain('["name"]');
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
