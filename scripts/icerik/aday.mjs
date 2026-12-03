// #328: `osm` işleminin aday listesi (içerik hattı, docs/07). Overpass `overpassYeniden` ile (429/502/503/504 ve ağ hatasında
// bekleyip yeniden dener, `Retry-After`'a uyar) ve süre bütçesiyle sorulur. Google'a gidilmez. Loglara sorgu ya da yanıt
// yazılmaz; hata satırında yalnız durum kodu ve deneme sayısı var. `hat.mjs` üst düzey `await` kullandığı için ayrı dosya
// (`osm-esle`'nin `eslemeSorgusu` da burada, testli).
import { mesafeM, osmOgeKonumu } from './dogrula.mjs';
import { OsmOkumaHatasi, overpassHataSatiri } from './konum.mjs';
import { OverpassHatasi, overpassYeniden, SureBittiHatasi } from './overpass.mjs';

/** KK2: `osm` aday listesinin Overpass bütçesi (`yukle` ile aynı; iş akışı 30 dk'da kesilir). */
export const OSM_ADAY_BUTCE_MS = 15 * 60_000;

/** OSM etiketlerinden yalnız aday seçimine yarayanlar (ODbL; atıf: © OpenStreetMap katkıcıları). */
export const OSM_ETIKETLERI = ['name', 'name:tr', 'name:en', 'tourism', 'historic', 'amenity', 'leisure', 'natural', 'waterway', 'religion', 'cuisine', 'opening_hours', 'wikipedia', 'wikidata', 'website', 'heritage', 'highway'];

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
  // #1073 KK1: pazarlar (`amenity=marketplace`, node ve way) ve adlı yaya yolları (`highway=pedestrian`). Yaya yolu aynı
  // istekte ikinci çıktıyla, çizgisiyle (`out geom`) gelir: konum yolun orta noktasıdır (`yolOrtaNoktasi`), kutunun ortası
  // değil (kıvrılan sokakta kutu ortası sokağın dışına düşebilir).
  return `[out:json][timeout:90];
(
  nwr${a}["tourism"~"^(museum|attraction|viewpoint|gallery|artwork|zoo|theme_park)$"]["name"];
  nwr${a}["historic"]["name"];
  nwr${a}["amenity"="place_of_worship"]["name"];
  nwr${a}["leisure"~"^(park|garden)$"]["name"];
  nwr${a}["amenity"~"^(restaurant|cafe)$"]["name"];
  nw${a}["amenity"="marketplace"]["name"];
${dogaSatirlari(a)}
);
out tags bb;
way${a}["highway"="pedestrian"]["name"];
out geom;`;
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
  // Aynı yol iki çıktıda da gelebilir (ör. hem `amenity=marketplace` hem yaya yolu): çizgisi olan kayıt (ikinci çıktı) kalır.
  const ogeler = veri?.elements ?? [];
  const cizgili = new Set(ogeler.filter((e) => Array.isArray(e?.geometry)).map((e) => `${e.type}/${e.id}`));
  const gorulen = new Set();
  return ogeler
    .filter((e) => Array.isArray(e?.geometry) || !cizgili.has(`${e.type}/${e.id}`))
    .map((e) => {
      const konum = osmOgeKonumu(e);
      // #1073 KK1: yaya yolunda konum çizginin orta noktası; çizgi yoksa kutunun ortası.
      const orta = e.tags?.highway === 'pedestrian' ? yolOrtaNoktasi(e.geometry) : null;
      const etiketler = Object.fromEntries(OSM_ETIKETLERI.filter((k) => e.tags?.[k] !== undefined).map((k) => [k, e.tags[k]]));
      return { osm: `${e.type}/${e.id}`, ad: e.tags?.['name:tr'] ?? e.tags?.name, lat: orta?.lat ?? konum?.lat, lng: orta?.lng ?? konum?.lng, ...(konum?.sinir ? { sinir: konum.sinir } : {}), etiketler };
    })
    .filter((a) => a.ad && typeof a.lat === 'number' && typeof a.lng === 'number')
    .filter((a) => (gorulen.has(a.osm) ? false : (gorulen.add(a.osm), true)));
}

/**
 * #1073 KK1: Overpass `geometry` dizisinin ([{ lat, lon }]) uzunluk boyunca orta noktası. Geçersiz, boş ya da kapalı halkaysa
 * null.
 */
export function yolOrtaNoktasi(geometri) {
  const n = (geometri ?? []).filter((p) => typeof p?.lat === 'number' && typeof p?.lon === 'number').map((p) => ({ lat: p.lat, lng: p.lon }));
  if (n.length === 0) return null;
  if (n.length === 1) return n[0];
  // Kapalı halka (meydan, `area=yes`): çevrenin yarısı karşı kenara düşer; konum kutunun ortası (çağıran yedeği) olur.
  if (n.length > 2 && n[0].lat === n[n.length - 1].lat && n[0].lng === n[n.length - 1].lng) return null;
  const parcalar = n.slice(1).map((p, i) => mesafeM(n[i], p));
  const toplam = parcalar.reduce((a, b) => a + b, 0);
  if (toplam === 0) return n[0];
  let kalan = toplam / 2;
  for (let i = 0; i < parcalar.length; i++) {
    if (kalan <= parcalar[i]) {
      const k = parcalar[i] === 0 ? 0 : kalan / parcalar[i];
      return { lat: n[i].lat + (n[i + 1].lat - n[i].lat) * k, lng: n[i].lng + (n[i + 1].lng - n[i].lng) * k };
    }
    kalan -= parcalar[i];
  }
  return n[n.length - 1];
}

/** #1073 KK2: çarşı adayı (pazar ya da adlı yaya sokağı); `osm` özetinde `carsi` sayısı. */
export const carsiAdayi = (a) => a?.etiketler?.amenity === 'marketplace' || a?.etiketler?.highway === 'pedestrian';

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
