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

/**
 * #1073 KK5: adla yol araması. Büyük-küçük ve Türkçe harf duyarsız karşılaştırma için katlama: NFC, Türkçe küçük harf,
 * noktasız ı → i (İ/i/I/ı aynı sayılır).
 */
export const adKatla = (s) => String(s ?? '').normalize('NFC').toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/i\u0307/g, 'i');

const HARF_RAKAM = /[\p{L}\p{N}]/u;
const I_HARFLERI = new Set(['i', 'I', 'İ', 'ı']);

/** KK5: `ad` girdisinin sınırı; dışındaysa `ad` geçersiz (hat tek satırlık hata verir). */
export const adGecerli = (ad) => typeof ad === 'string' && ad.trim().length <= 60 && [...ad].filter((c) => HARF_RAKAM.test(c)).length >= 2;

/**
 * KK5: `ad`'dan Overpass düzenli ifadesi. Girdi kaçırılır: harf → bütün büyük-küçük biçimlerinin alternatifi (`(d|D)`, i
 * harfleri `(i|I|İ|ı)`; köşeli ayraç yerine alternatif, çünkü çok baytlı harf POSIX köşeli ayracında bayt bayt okunur), rakam
 * olduğu gibi, geri kalan her karakter (boşluk, tırnak, ters bölü, regex işaretleri) `.`. Böylece çıktıda yalnız harf, rakam,
 * `(`, `|`, `)` ve `.` olur: sorgu dizgisinden ya da ifadeden çıkılamaz. Fazla eşleşmeyi istemci süzgeci (`adEslesir`) eler.
 */
export function adKalibi(ad) {
  if (!adGecerli(ad)) throw new RangeError('ad: 2–60 karakter, en az iki harf ya da rakam');
  return [...ad.trim().normalize('NFC')]
    .map((c) => {
      if (I_HARFLERI.has(c)) return '(i|I|İ|ı)';
      if (!HARF_RAKAM.test(c)) return '.';
      const bicim = [...new Set([c.toLowerCase(), c.toUpperCase(), c.toLocaleLowerCase('tr'), c.toLocaleUpperCase('tr'), c])].filter((x) => [...x].length === 1 && HARF_RAKAM.test(x));
      return bicim.length > 1 ? `(${bicim.join('|')})` : c;
    })
    .join('');
}

/**
 * KK5: OSM adı (`name` ya da `name:tr`) `ad`'ı içeriyor mu (katlanmış; harf ve rakam dışı karakter herhangi bir karakter).
 * #1470 KK3: iki taraf da `adKatla`'dan geçer, yani OSM adı da karşılaştırmadan önce NFC'ye çevrilir (NFD "Çarşı" eşleşir).
 */
export function adEslesir(etiketler, ad) {
  if (!adGecerli(ad)) return false;
  const kalip = [...adKatla(ad.trim())].map((c) => (HARF_RAKAM.test(c) ? c : '.')).join('');
  const re = new RegExp(kalip, 'u');
  return [etiketler?.name, etiketler?.['name:tr']].some((x) => typeof x === 'string' && re.test(adKatla(x)));
}

/**
 * KK5: `osm` özetindeki "adla bulunan yol" sayısı: adı `ad`'ı içeren her yol (yaya yolu da; o KK1 çıktısından gelir,
 * #1470 KK2'den beri o da `kategori: 'carsi'` alır).
 */
export const adlaBulunanYol = (a, ad) => typeof a?.etiketler?.highway === 'string' && adEslesir(a.etiketler, ad);

/** KK5: adla aranan yol: `highway` etiketli, çizgisiyle gelen, yaya yolu olmayan way (yaya yolu KK1'den zaten gelir). */
const adYolu = (e) => e?.type === 'way' && Array.isArray(e.geometry) && typeof e.tags?.highway === 'string' && e.tags.highway !== 'pedestrian';

export function overpassSorgusu({ lat, lng }, yaricap, { ad } = {}) {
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
out geom;${
    // #1073 KK5: `ad` verilince üçüncü çıktı: adı bu metni içeren bütün `highway` way'leri, çizgisiyle (konum orta nokta).
    ad === undefined || ad === null || ad === ''
      ? ''
      : `
way${a}["highway"]["name"~"${adKalibi(ad)}"];
out geom;`
  }`;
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
export function adaylariAyikla(veri, { ad } = {}) {
  // Aynı yol iki çıktıda da gelebilir (ör. hem `amenity=marketplace` hem yaya yolu): çizgisi olan kayıt (ikinci çıktı) kalır.
  const ogeler = veri?.elements ?? [];
  const cizgili = new Set(ogeler.filter((e) => Array.isArray(e?.geometry)).map((e) => `${e.type}/${e.id}`));
  const gorulen = new Set();
  return ogeler
    .filter((e) => Array.isArray(e?.geometry) || !cizgili.has(`${e.type}/${e.id}`))
    // #1073 KK5: yaya yolu olmayan yol yalnız `ad` verildiyse ve adı eşleşiyorsa girer (`ad` yokken sorgu onu getirmez).
    .filter((e) => !adYolu(e) || adEslesir(e.tags, ad))
    .map((e) => {
      const konum = osmOgeKonumu(e);
      // #1073 KK1/KK5: yolda (yaya yolu ya da adla bulunan yol) konum çizginin orta noktası; çizgi yoksa kutunun ortası.
      const orta = e.tags?.highway ? yolOrtaNoktasi(e.geometry) : null;
      const etiketler = Object.fromEntries(OSM_ETIKETLERI.filter((k) => e.tags?.[k] !== undefined).map((k) => [k, e.tags[k]]));
      return {
        osm: `${e.type}/${e.id}`,
        ad: e.tags?.['name:tr'] ?? e.tags?.name,
        lat: orta?.lat ?? konum?.lat,
        lng: orta?.lng ?? konum?.lng,
        ...(konum?.sinir ? { sinir: konum.sinir } : {}),
        // #1470 KK2: adı `ad` ile eşleşen yaya yolu da açıkça `carsi` (adla bulunan öteki yollar gibi).
        ...(adYolu(e) || (e.tags?.highway === 'pedestrian' && adEslesir(e.tags, ad)) ? { kategori: 'carsi' } : {}),
        etiketler,
      };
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

/** #1073 KK2/KK5: çarşı adayı (pazar, adlı yaya sokağı ya da adla bulunan yol); `osm` özetinde `carsi` sayısı. */
export const carsiAdayi = (a) => a?.etiketler?.amenity === 'marketplace' || a?.etiketler?.highway === 'pedestrian' || a?.kategori === 'carsi';

/**
 * KK1–KK3: şehrin OSM aday listesi. Düşerse (yeniden denemeler ya da bütçe bitince) tek satırlık `OsmOkumaHatasi`:
 * "OSM aday listesi okunamadı (Overpass 504, 3 deneme)". Seçenekler testte sahtedir.
 */
export async function osmAdaylariOku(merkez, yaricap, { fetchFn, bekle, simdi = Date.now, butceMs = OSM_ADAY_BUTCE_MS, ad } = {}) {
  let veri;
  try {
    veri = await overpassYeniden(overpassSorgusu(merkez, yaricap, { ad }), { fetchFn, bekle, simdi, bitis: simdi() + butceMs });
  } catch (e) {
    if (!(e instanceof OverpassHatasi) && !(e instanceof SureBittiHatasi)) throw e;
    throw new OsmOkumaHatasi(`OSM aday listesi okunamadı (${overpassHataSatiri(e)})`);
  }
  return adaylariAyikla(veri, { ad });
}
