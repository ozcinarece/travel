// #328: `osm` işleminin aday listesi (içerik hattı, docs/07). Overpass `overpassYeniden` ile (429/502/503/504 ve ağ hatasında
// bekleyip yeniden dener, `Retry-After`'a uyar) ve süre bütçesiyle sorulur. Google'a gidilmez. Loglara sorgu ya da yanıt
// yazılmaz; hata satırında yalnız durum kodu ve deneme sayısı var. `hat.mjs` üst düzey `await` kullandığı için ayrı dosya
// (`osm-esle`'nin `eslemeSorgusu` da burada, testli).
import { osmOgeKonumu } from './dogrula.mjs';
import { OsmOkumaHatasi, overpassHataSatiri } from './konum.mjs';
import { OverpassHatasi, overpassYeniden, SureBittiHatasi } from './overpass.mjs';

/** KK2: `osm` aday listesinin Overpass bütçesi (`yukle` ile aynı; iş akışı 30 dk'da kesilir). */
export const OSM_ADAY_BUTCE_MS = 15 * 60_000;

/** OSM etiketlerinden yalnız aday seçimine yarayanlar (ODbL; atıf: © OpenStreetMap katkıcıları). */
export const OSM_ETIKETLERI = ['name', 'name:tr', 'name:en', 'tourism', 'historic', 'amenity', 'leisure', 'natural', 'waterway', 'religion', 'cuisine', 'opening_hours', 'wikipedia', 'wikidata', 'website', 'heritage'];

/**
 * #424 KK1 ve 26 Kasım eki: adlı doğa nesneleri (göl, zirve, plaj, mağara, şelale, kaynak, vadi, kanyon). Aday ve eşleştirme
 * (`eslemeSorgusu`) sorguları aynı listeyi kullanır.
 */
export const OSM_DOGA = '^(water|peak|beach|cave_entrance|waterfall|spring|valley|gorge)$';

/** Overpass sorgusunun doğa satırları; `a`: alan süzgeci (`(around:…)` ya da kare). Ad zorunlu. */
export const dogaSatirlari = (a) => `  nwr${a}["natural"~"${OSM_DOGA}"]["name"];
  nwr${a}["waterway"="waterfall"]["name"];`;

export function overpassSorgusu({ lat, lng }, yaricap) {
  const a = `(around:${Math.round(yaricap)},${lat},${lng})`;
  // #424 KK-ek2: `bb` way/relation'a sınır kutusunu ekler (merkez kutunun ortası); alan eşleşmesi onu kullanır. Ek istek yok.
  return `[out:json][timeout:90];
(
  nwr${a}["tourism"~"^(museum|attraction|viewpoint|gallery|artwork|zoo|theme_park)$"]["name"];
  nwr${a}["historic"]["name"];
  nwr${a}["amenity"="place_of_worship"]["name"];
  nwr${a}["leisure"~"^(park|garden)$"]["name"];
  nwr${a}["amenity"~"^(restaurant|cafe)$"]["name"];
${dogaSatirlari(a)}
);
out tags bb;`;
}

/**
 * #205 KK3: eşleştirme için bir karedeki adlı OSM nesneleri (aday seçiminden geniş: her amenity, place). #424 KK1: adlı doğa
 * nesneleri de (aday sorgusuyla aynı liste); KK-ek2: `bb` alanın sınır kutusunu aynı istekte getirir (ek istek yok).
 * Kare: [güney, batı, kuzey, doğu] (eslemeKareleri); büyük şehir tek sorguda zaman aşımına düştüğü için parça parça sorulur.
 */
export function eslemeSorgusu([g, b, k, d]) {
  const a = `(${g},${b},${k},${d})`;
  return `[out:json][timeout:90];
(
  nwr${a}["tourism"]["name"];
  nwr${a}["historic"]["name"];
  nwr${a}["amenity"]["name"];
  nwr${a}["leisure"]["name"];
  nwr${a}["place"]["name"];
${dogaSatirlari(a)}
);
out tags bb;`;
}

/**
 * Overpass yanıtı → aday listesi (adı ve konumu olanlar). #424 KK-ek1: alan (way/relation) adayında `sinir`
 * ([güney, batı, kuzey, doğu]) da var; Google noktası alanın içinde ya da sınırına en çok 500 m ise aynı yer sayılır
 * (`dogrula.mjs` `osmUzaklik`, gezi hattıyla aynı kural).
 */
export function adaylariAyikla(veri) {
  return (veri?.elements ?? [])
    .map((e) => {
      const konum = osmOgeKonumu(e);
      const etiketler = Object.fromEntries(OSM_ETIKETLERI.filter((k) => e.tags?.[k] !== undefined).map((k) => [k, e.tags[k]]));
      return { osm: `${e.type}/${e.id}`, ad: e.tags?.['name:tr'] ?? e.tags?.name, lat: konum?.lat, lng: konum?.lng, ...(konum?.sinir ? { sinir: konum.sinir } : {}), etiketler };
    })
    .filter((a) => a.ad && typeof a.lat === 'number' && typeof a.lng === 'number');
}

/**
 * KK1–KK3: şehrin OSM aday listesi. Düşerse (yeniden denemeler ya da bütçe bitince) tek satırlık `OsmOkumaHatasi`:
 * "OSM aday listesi okunamadı (Overpass 504, 3 deneme)". Seçenekler testte sahtedir.
 */
export async function osmAdaylariOku(merkez, yaricap, { fetchFn, bekle, simdi = Date.now, butceMs = OSM_ADAY_BUTCE_MS } = {}) {
  let veri;
  try {
    veri = await overpassYeniden(overpassSorgusu(merkez, yaricap), { fetchFn, bekle, simdi, bitis: simdi() + butceMs });
  } catch (e) {
    if (!(e instanceof OverpassHatasi) && !(e instanceof SureBittiHatasi)) throw e;
    throw new OsmOkumaHatasi(`OSM aday listesi okunamadı (${overpassHataSatiri(e)})`);
  }
  return adaylariAyikla(veri);
}
