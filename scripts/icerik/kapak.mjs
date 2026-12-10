// #345 KK2: kapak fotoğrafı Wikimedia Commons'tan, lisansı ve atfıyla. Plan dosyasında gezi, şehir ve durak için isteğe bağlı
// `kapak: {commons: "File:…"}`. Lisans Commons API'den okunur; yalnız CC0, kamu malı (PD), CC BY ve CC BY-SA kabul edilir.
// Fotoğraf Commons'ın kendi küçük boyuyla (standart basamak, #916) indirilir, `icerik` kovasına konur. Google fotoğrafı hiç kullanılmaz.
// Loglara yalnız dosya adı, lisans kısa adı, sayı, Commons'ın `thumberror` metni ve indirme adresinin şeması/host'u (#916 KK5)
// yazılır (hepsi Commons'ta herkese açık; Google verisi değil).
import { createHash } from 'node:crypto';

export const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
// #916: Commons küçük boyları yalnız sabit basamaklarda üretiyor (https://www.mediawiki.org/wiki/Common_thumbnail_sizes);
// standart dışı genişlik (eski 1600) `thumburl` boş dönebiliyor. Kapak yüklemesinde WebP adımı yok, bu yüzden 1600'ün
// altındaki basamak; kapak önerilerinde (`kapakOneri.mjs`) 1920 istenir, `gorsel-isle.cjs` uzun kenarı ≤ 1600'e indirir.
// Liste o sayfadaki basamakların kapak için kullanılan kısmıdır (küçükleri 20–60 px de standart, burada gerekmez).
export const COMMONS_BASAMAKLARI = Object.freeze([120, 250, 330, 500, 960, 1280, 1920, 3840]);
export const KAPAK_GENISLIK = 1280;
export const COMMONS_DOSYA = /^File:[^\n#<>[\]|{}]{1,240}\.(jpe?g|png|webp)$/i;
const TUR_UZANTI = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
// Commons, kimliği belli bir User-Agent ister (https://meta.wikimedia.org/wiki/User-Agent_policy).
export const KULLANICI_AJANI = 'TripmateIcerikHatti/1.0 (https://github.com/ozcinarece/travel)';

/** Plan dosyasındaki `kapak` alanlarının biçimi. Alan yoksa sorun yok (kapak isteğe bağlı). */
export function kapakDenetle(plan) {
  const hatalar = [];
  const bak = (kapak, yol) => {
    if (kapak === undefined) return;
    if (!kapak || typeof kapak !== 'object' || Array.isArray(kapak) || Object.keys(kapak).some((k) => k !== 'commons')) {
      hatalar.push(`${yol}: {commons: "File:…"} olmalı`);
    } else if (typeof kapak.commons !== 'string' || !COMMONS_DOSYA.test(kapak.commons)) {
      hatalar.push(`${yol}.commons: "File:Ad.jpg" biçiminde bir Commons dosyası olmalı (jpg, png, webp)`);
    }
  };
  bak(plan?.gezi?.kapak, 'gezi.kapak');
  bak(plan?.sehir?.kapak, 'sehir.kapak');
  (plan?.gunler ?? []).forEach((g, gi) => (g?.duraklar ?? []).forEach((d, di) => bak(d?.kapak, `g${gi + 1}.d${di + 1}.kapak`)));
  return hatalar;
}

/** Yüklenecek kapaklar: {hedef: 'gezi'|'sehir'|'yer', anahtar (slug ya da place_id), dosya}. Aynı yer iki durakta olsa da bir kez. */
export function kapakIstekleri(plan) {
  const liste = [];
  if (plan?.gezi?.kapak?.commons) liste.push({ hedef: 'gezi', anahtar: plan.gezi.slug, dosya: plan.gezi.kapak.commons });
  const sehirSlug = plan?.sehir?.yeni?.slug ?? plan?.sehir?.slug;
  if (plan?.sehir?.kapak?.commons) liste.push({ hedef: 'sehir', anahtar: sehirSlug, dosya: plan.sehir.kapak.commons });
  const gorulen = new Set();
  for (const g of plan?.gunler ?? []) {
    for (const d of g?.duraklar ?? []) {
      if (!d?.kapak?.commons || gorulen.has(d.place_id)) continue;
      gorulen.add(d.place_id);
      liste.push({ hedef: 'yer', anahtar: d.place_id, dosya: d.kapak.commons });
    }
  }
  return liste;
}

const varliklar = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

/** Geçersiz varlığın hatası (#1331 KK5): yazar alanı okunamaz; çağıran o adayı atlar. */
export class GecersizVarlik extends Error {}

/** `&#…;` → karakter. Unicode dışı, vekil (U+D800–DFFF) ya da NUL kod noktası `GecersizVarlik` atar (Postgres jsonb de reddeder). */
function kodNoktasi(n) {
  if (!Number.isInteger(n) || n <= 0 || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) throw new GecersizVarlik('geçersiz HTML varlığı');
  return String.fromCodePoint(n);
}

/** Commons `Artist` alanı HTML'dir: etiketler ve varlıklar temizlenir, boşluklar sadeleşir, en çok 200 karakter. */
export function yazarTemizle(html) {
  const duz = String(html ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+|#39);/gi, (m, v) => {
      if (varliklar[v.toLowerCase()] !== undefined) return varliklar[v.toLowerCase()];
      if (/^#x/i.test(v)) return kodNoktasi(parseInt(v.slice(2), 16));
      if (/^#\d+$/.test(v)) return kodNoktasi(Number(v.slice(1)));
      return m;
    })
    // Yön ve sıfır genişlikli görünmez karakterler (Commons adlarında sık: U+200E vb.) atıfta yer almaz.
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    // Etiketler boşlukla değiştirildiği için noktalamadan önce ve açılış parantezinden sonra kalan boşluk silinir
    // (`<a>Ayşe</a>, <a>Y.</a>` → "Ayşe, Y."; `<a>User</a> (<a>talk</a>)` → "User (talk)").
    .replace(/\s+([,.;:!?)\]])/g, '$1')
    .replace(/([([])\s+/g, '$1')
    .trim();
  return [...duz].slice(0, 200).join('');
}

/**
 * #348 inceleme 5: yazar önce `Artist`, boşsa `Credit`, o da boşsa `Attribution` alanından. Üçü de boşsa boş metin döner;
 * `kapakDenetimi` bunu HATA sayar (atıfsız yükleme yok; "Bilinmeyen yazar" gibi bir yedek yazılmaz).
 */
export function yazarBul(meta) {
  for (const alan of ['Artist', 'Credit', 'Attribution']) {
    let y;
    try {
      y = yazarTemizle(meta?.[alan]?.value);
    } catch (e) {
      // #1331 KK5: bozuk alan atıfsız sayılır (aday atlanır); yedek alana geçilmez, yanlış kişiye atıf olmasın.
      if (e instanceof GecersizVarlik) return '';
      throw e;
    }
    if (y) return y;
  }
  return '';
}

/**
 * Lisans: Commons `LicenseShortName` ve `License` alanlarından. Kabul: CC0, kamu malı, CC BY, CC BY-SA (sürümüyle).
 * Ret: NC, ND, GFDL-yalnız, adil kullanım ve tanınmayan her şey. Dönüş {kabul, lisans (≤ 60, uygulamada görünen ad)}.
 */
export function lisansCoz(meta) {
  const kisa = String(meta?.LicenseShortName?.value ?? '').trim();
  const kod = String(meta?.License?.value ?? '').trim().toLowerCase();
  const birlesik = `${kisa} ${kod}`.toLowerCase();
  if (/\bnc\b|non-?commercial|\bnd\b|no-?deriv|fair use|non-free/.test(birlesik)) return { kabul: false, lisans: kisa || kod };
  if (/^cc0\b|^cc-zero$|^cc0-1\.0$/.test(kod) || /^cc0\b/i.test(kisa)) return { kabul: true, lisans: 'CC0' };
  if (/^pd\b|^pd-|public domain/.test(kod) || /^public domain\b|^pd\b/i.test(kisa)) return { kabul: true, lisans: 'PD' };
  const cc = /^cc[- ]by(-sa)?(?:[- ](\d\.\d))?\b/.exec(kod) ?? /^cc by(-sa)?(?: (\d\.\d))?\b/i.exec(kisa);
  if (cc) {
    const ad = `CC BY${cc[1] ? '-SA' : ''}${cc[2] ? ` ${cc[2]}` : ''}`;
    return { kabul: true, lisans: ad };
  }
  return { kabul: false, lisans: kisa || kod || 'bilinmiyor' };
}

/** Kovadaki yol dosya adından türetilir: aynı Commons dosyası her yüklemede aynı yere yazılır (tekrar yükleme kopya üretmez). */
export function kapakYolu(dosya, mime) {
  const ozet = createHash('sha256').update(dosya).digest('hex').slice(0, 24);
  return `kapak/commons/${ozet}.${TUR_UZANTI[mime] ?? 'jpg'}`;
}

/**
 * Commons'tan dosya bilgisi (en çok 50 dosya tek istekte): lisans, yazar, kaynak sayfası, standart basamakta küçük boy adresi.
 * #916 KK2: `thumburl` boşsa asıl dosya (`url`; 5 MB sınırı `kapakIndir`'de). Kapak yüklemesinde WebP adımı olmadığı için asıl
 * dosya yalnız genişliği istenen basamağı geçmiyorsa alınır; öneriler (`asilDosyaYedegi: true`) her boyda alır, WebP adımı küçültür.
 * Adres yoksa `kucukHata` = Commons `thumberror`.
 * Dönüş Map<dosya, {var, mime, kucukUrl, kucukKaynak ('thumburl' | 'url' | null), kucukHata, kaynakUrl, yazar, kabul, lisans}>.
 */
export async function commonsBilgisi(dosyalar, { fetchFn = fetch, genislik = KAPAK_GENISLIK, asilDosyaYedegi = false } = {}) {
  if (!COMMONS_BASAMAKLARI.includes(genislik)) throw new Error(`Commons küçük boyu standart değil (${genislik})`);
  const sonuc = new Map();
  const tekil = [...new Set(dosyalar)];
  for (let i = 0; i < tekil.length; i += 50) {
    const parca = tekil.slice(i, i + 50);
    const adres = new URL(COMMONS_API);
    for (const [k, v] of Object.entries({
      action: 'query',
      format: 'json',
      formatversion: '2',
      prop: 'imageinfo',
      iiprop: 'url|size|mime|extmetadata',
      iiextmetadatafilter: 'LicenseShortName|License|Artist|Credit|Attribution',
      iiurlwidth: String(genislik),
      titles: parca.join('|'),
    })) adres.searchParams.set(k, v);
    const cevap = await fetchFn(adres.toString(), { headers: { 'user-agent': KULLANICI_AJANI } });
    if (!cevap.ok) throw new Error(`Commons API ${cevap.status}`);
    const j = await cevap.json();
    // Commons başlığı normalleştirir (alt çizgi → boşluk); istenen adla eşlemek için.
    const normal = new Map((j?.query?.normalized ?? []).map((n) => [n.to, n.from]));
    for (const sayfa of j?.query?.pages ?? []) {
      const istenen = normal.get(sayfa.title) ?? sayfa.title;
      const bilgi = sayfa.imageinfo?.[0];
      if (sayfa.missing || !bilgi) {
        sonuc.set(istenen, { var: false });
        continue;
      }
      const { kabul, lisans } = lisansCoz(bilgi.extmetadata);
      const kucuk = commonsAdresNormal(bilgi.thumburl);
      const asil = commonsAdresNormal(bilgi.url);
      const asilAlinir = !!asil && (asilDosyaYedegi || (bilgi.width > 0 && bilgi.width <= genislik));
      sonuc.set(istenen, {
        var: true,
        mime: bilgi.mime,
        kucukUrl: kucuk || (asilAlinir ? asil : null),
        // #916 KK5: adres hangi alandan geldi (teşhis iletisi için).
        kucukKaynak: kucuk ? 'thumburl' : asilAlinir ? 'url' : null,
        kucukHata: bilgi.thumberror ? String(bilgi.thumberror).slice(0, 200) : !kucuk && asil ? `küçük boy yok, asıl dosya ${bilgi.width ?? '?'} px` : null,
        kaynakUrl: bilgi.descriptionurl,
        yazar: yazarBul(bilgi.extmetadata),
        kabul,
        lisans,
      });
    }
  }
  return sonuc;
}

/**
 * #916 KK7: Commons dosyasının indirilebileceği host'ların tek listesi (Wikimedia'nın kendi sunucuları). Commons küçük
 * boyu (`thumburl`) artık `thumb.wikimedia.org`'dan da gelir. Yalnız tam eşleşme: alt alan ya da ek alan adı reddedilir.
 * `kapakIndir` (kapak.mjs) ve `oneriIndirmeUygun` (kapakOneri.mjs) bu listeyi kullanır.
 */
export const COMMONS_INDIRME_HOSTLARI = Object.freeze(['upload.wikimedia.org', 'thumb.wikimedia.org']);
const COMMONS_HOST_DESENI = COMMONS_INDIRME_HOSTLARI.map((h) => h.replace(/\./g, '\\.')).join('|');

/**
 * #916 KK6–KK7: Commons indirme host'larından birinin adresi protokolsüz (`//upload…`, `//thumb…`) ya da `http://`
 * gelirse `https://`'e çevrilir. Yalnız bu host'lar; başka host ya da biçim olduğu gibi kalır (denetim reddeder,
 * iletide `adresOzeti` görünür).
 */
export function commonsAdresNormal(adres) {
  if (typeof adres !== 'string' || !adres) return adres || null;
  const m = new RegExp(`^(?:https?:)?//(${COMMONS_HOST_DESENI})/`, 'i').exec(adres);
  return m ? `https://${m[1].toLowerCase()}/${adres.slice(m[0].length)}` : adres;
}

/** #916 KK7: normalleştirilmiş adres düz biçimde (`https://<izinli host>/…`, ters bölü, boşluk, %-host yok) ve izinli mi. */
export function commonsIndirmeAdresiDuz(adres) {
  return typeof adres === 'string' && new RegExp(`^https://(${COMMONS_HOST_DESENI})/[^\\s\\\\]*$`).test(adres) && indirmeAdresiUygun(adres);
}

/**
 * #916 KK5: hata iletisi için adresin yalnız şeması ve host'u (`http://upload.wikimedia.org`, `//upload.wikimedia.org`).
 * Yol, sorgu ve kullanıcı bilgisi yazılmaz.
 */
export function adresOzeti(adres) {
  if (adres === undefined || adres === null || adres === '') return 'adres yok';
  // Ters bölü de yol ayırıcı sayılır (WHATWG); baştaki boşluk kırpılmaz ki normalleştirmeyle aynı kural geçerli olsun.
  const m = /^([a-z][a-z0-9+.-]*:)?[/\\]{2}([^/\\?#\s]*)/i.exec(String(adres));
  if (!m) return 'şema ve host yok (göreli ya da biçimsiz adres)';
  const host = m[2].replace(/^.*@/, '').toLowerCase().slice(0, 100);
  return `${m[1] ? m[1].toLowerCase() : ''}//${host || '(host yok)'}`;
}

/** #351 KK3: `kapak_atif.kaynak_url` DB'de en çok 500 karakter (20261130000000_kapak_atfi.sql); uzun adres yüklemeden önce HATA. */
export const EN_UZUN_KAYNAK_URL = 500;

/** İstekleri Commons bilgisiyle eşler; lisansı uygun olmayan, bulunamayan ya da türü desteklenmeyen dosya HATA. */
export function kapakDenetimi(istekler, bilgi) {
  const hatalar = [];
  const hazir = [];
  for (const i of istekler) {
    const b = bilgi.get(i.dosya);
    const kod = `${i.hedef} ${i.anahtar}: ${i.dosya}`;
    if (!b?.var) hatalar.push(`${kod} Commons'ta bulunamadı`);
    else if (!b.kabul) hatalar.push(`${kod} lisansı uygun değil (${b.lisans}); yalnız CC0, PD, CC BY, CC BY-SA`);
    else if (!TUR_UZANTI[b.mime]) hatalar.push(`${kod} türü desteklenmiyor (${b.mime})`);
    else if (!b.yazar) hatalar.push(`${kod} yazarı yok (Artist, Credit ve Attribution boş); atıfsız yüklenmez`);
    else if (!/^https:\/\//.test(b.kaynakUrl ?? '') || !indirmeAdresiUygun(b.kucukUrl)) hatalar.push(`${kod} adresi alınamadı ya da Commons indirme sunucusu değil${b.kucukHata ? ` (Commons: ${b.kucukHata})` : ''}; başka dosya seç ya da sonra yeniden dene`);
    else if (b.kaynakUrl.length > EN_UZUN_KAYNAK_URL) hatalar.push(`${kod} kaynak adresi ${b.kaynakUrl.length} karakter (en çok ${EN_UZUN_KAYNAK_URL}); daha kısa adlı bir dosya seç`);
    else hazir.push({ ...i, ...b, yol: kapakYolu(i.dosya, b.mime) });
  }
  return { hatalar, hazir };
}

/** Veritabanına giden kapak verisi: {gezi?, sehir?, yerler[]}; atıf KK1 biçiminde {yazar, lisans, kaynak_url}. */
export function kapakVerisi(plan, hazir, kokUrl) {
  const satir = (h) => ({
    kapak_url: `${kokUrl.replace(/\/+$/, '')}/storage/v1/object/public/icerik/${h.yol}`,
    kapak_atif: { yazar: h.yazar, lisans: h.lisans, kaynak_url: h.kaynakUrl },
  });
  const veri = { sehir_slug: plan?.sehir?.yeni?.slug ?? plan?.sehir?.slug, gezi_slug: plan?.gezi?.slug, yerler: [] };
  for (const h of hazir) {
    if (h.hedef === 'gezi') veri.gezi = satir(h);
    else if (h.hedef === 'sehir') veri.sehir = satir(h);
    else veri.yerler.push({ place_id: h.anahtar, ...satir(h) });
  }
  return veri;
}

export const EN_BUYUK_KAPAK = 5 * 1024 * 1024;

/** #348 inceleme 6, #916 KK7: indirme yalnız `https://` ve `COMMONS_INDIRME_HOSTLARI`'ndan biri (tam eşleşme). */
export function indirmeAdresiUygun(adres) {
  try {
    const u = new URL(String(adres ?? ''));
    return u.protocol === 'https:' && COMMONS_INDIRME_HOSTLARI.includes(u.hostname) && !u.username && !u.password && !u.port;
  } catch {
    return false;
  }
}

/**
 * Kapağı indirir: adres Commons indirme sunucusu değilse ya da `content-length` 5 MB'ı geçiyorsa gövde hiç okunmaz.
 * Başlık yoksa ya da yanlışsa okunan gövde de 5 MB'ta kesilir. Yönlendirme izlenmez (başka sunucuya gidemez).
 */
export async function kapakIndir(adres, { fetchFn = fetch, uygun = indirmeAdresiUygun, hata = `adres izinli değil (yalnız ${COMMONS_INDIRME_HOSTLARI.join(', ')})` } = {}) {
  // #882: kapak önerileri aynı indiriciyi kendi izinli adres kuralıyla kullanır (`uygun`, `hata`).
  if (!uygun(adres)) throw new Error(hata);
  const cevap = await fetchFn(adres, { headers: { 'user-agent': KULLANICI_AJANI }, redirect: 'error' });
  if (!cevap.ok) throw new Error(`indirme ${cevap.status}`);
  const uzunluk = Number(cevap.headers?.get?.('content-length'));
  if (Number.isFinite(uzunluk) && uzunluk > EN_BUYUK_KAPAK) {
    await cevap.body?.cancel?.();
    throw new Error(`dosya 5 MB'tan büyük (${Math.ceil(uzunluk / 1024 / 1024)} MB)`);
  }
  if (!cevap.body?.getReader) {
    const govde = Buffer.from(await cevap.arrayBuffer());
    if (govde.length > EN_BUYUK_KAPAK) throw new Error("dosya 5 MB'tan büyük");
    return govde;
  }
  const okuyucu = cevap.body.getReader();
  const parcalar = [];
  let toplam = 0;
  for (;;) {
    const { done, value } = await okuyucu.read();
    if (done) break;
    toplam += value.byteLength;
    if (toplam > EN_BUYUK_KAPAK) {
      await okuyucu.cancel();
      throw new Error("dosya 5 MB'tan büyük");
    }
    parcalar.push(Buffer.from(value));
  }
  return Buffer.concat(parcalar);
}
