// #882 KK1–KK2: kapak fotoğrafı önerileri. Rehber plan dosyasına (gezi ya da şehir için) en çok 3 öneri yazar:
//   "kapak_onerileri": [{"kaynak": "commons" | "pexels", "kaynak_url": "<dosyanın kendisi>", "sayfa_url": "<sayfası>",
//                        "lisans": "CC BY-SA 4.0", "yazar": "Ad Soyad", "atif": "Foto: Ad Soyad · CC BY-SA 4.0"}]
// Yalnız ticari kullanıma açık lisanslar: Commons'ta CC0, PD (kamu malı), CC BY, CC BY-SA; Pexels'te Pexels lisansı.
// NC, ND ve Google fotoğrafı reddedilir. İçerik hattı (`yukle`, `kapak-oneri`) üç adımda çalışır (icerik.yml): (a) secret'sız
// adımda indirir (`kapak-indir.mjs`), (b) secret'sız ve ayrı bir kullanıcıyla (nobody) sharp ile uzun kenarı ≤ 1600 px WebP
// yapar (`gorsel-isle.cjs`), (c) secret'lı adımda (hat.mjs) WebP'yi denetleyip ÖZEL `kapak-aday` kovasına koyar ve satırı yazar.
// BO'da Ece onaylayınca kapak olur. Fotoğraf dosyaları repoya girmez; planda yalnız adres ve lisans bilgisi durur.
// Loglara yalnız slug, kaynak, lisans kısa adı ve sayı yazılır (hepsi herkese açık; Google verisi değil).
import { createHash } from 'node:crypto';

import { adresOzeti, COMMONS_INDIRME_HOSTLARI, commonsAdresNormal, commonsIndirmeAdresiDuz, EN_BUYUK_KAPAK, kapakIndir } from './kapak.mjs';

export const EN_COK_ONERI = 3;
export const ONERI_ALANLARI = ['kaynak', 'kaynak_url', 'sayfa_url', 'lisans', 'yazar', 'atif'];
export const KAPAK_KENAR = 1600;
/** #916: Commons'tan istenen küçük boy standart bir basamak (1920); WebP adımı uzun kenarı `KAPAK_KENAR`'a indirir. */
export const ONERI_COMMONS_GENISLIK = 1920;
export const ADAY_KOVA = 'kapak-aday';
/** #916 KK7: teşhis iletisinde izinli Commons indirme adresleri. */
const COMMONS_KABUL = COMMONS_INDIRME_HOSTLARI.map((h) => `https://${h}`).join(' ya da ');
/** `kapak_atif.kaynak_url` (= sayfa_url) DB'de en çok 500 karakter. */
const EN_UZUN_URL = 500;

/** Lisans beyaz listesi (DB kısıtıyla aynı: 20270109100000_kapak_onerileri.sql). Kısa ad uygulamada `lisansKisaAdi` ile. */
const LISANS = {
  commons: /^(CC0|PD|CC BY(-SA)?( [1-4]\.[05])?)$/,
  pexels: /^Pexels$/,
};
const NC_ND = /\bNC\b|\bND\b|non-?commercial|no-?deriv/i;
const GOOGLE = /(^|\.)(google|googleusercontent|gstatic|ggpht|googleapis)\.[a-z.]+$/i;

const ADRES = {
  // #916: `kaynak_url` planın beyan ettiği asıl dosya adresidir (indirme adresi değil); DB kısıtı
  // (20270109100000_kapak_onerileri.sql) yalnız `upload.wikimedia.org` kabul ettiği için burada genişlemez.
  commons: { dosya: (u) => u.hostname === 'upload.wikimedia.org', sayfa: (u) => u.hostname === 'commons.wikimedia.org' && u.pathname.startsWith('/wiki/File:') },
  pexels: {
    dosya: (u) => u.hostname === 'images.pexels.com' && /^\/photos\/\d+\/[^/]+$/.test(u.pathname),
    sayfa: (u) => u.hostname === 'www.pexels.com' && /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?photo\//.test(u.pathname),
  },
};

function adresAl(metin) {
  try {
    const u = new URL(String(metin ?? ''));
    return u.protocol === 'https:' && !u.username && !u.password && !u.port ? u : null;
  } catch {
    return null;
  }
}

const cozulmus = (m) => {
  try {
    return decodeURIComponent(m).replace(/ /g, '_');
  } catch {
    return null;
  }
};

/** Dosya ile sayfa aynı fotoğraf mı: Pexels'te foto numarası, Commons'ta dosya adı (boşluk = alt çizgi). */
export function ayniDosya(kaynak, dosya, sayfa) {
  if (kaynak === 'pexels') {
    const a = /^\/photos\/(\d+)\//.exec(dosya.pathname)?.[1];
    const b = /(?:-|\/)(\d+)\/?$/.exec(sayfa.pathname)?.[1];
    return !!a && a === b;
  }
  const a = cozulmus(dosya.pathname.split('/').pop() ?? '');
  const b = cozulmus(sayfa.pathname.slice('/wiki/File:'.length));
  return !!a && a === b;
}

/** Tek önerinin hataları (yol: `gezi.kapak_onerileri[0]`). */
export function oneriDenetle(o, yol) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return [`${yol}: nesne olmalı`];
  const h = [];
  const fazla = Object.keys(o).filter((k) => !ONERI_ALANLARI.includes(k));
  if (fazla.length) h.push(`${yol}: bilinmeyen alan (${fazla.join(', ')}); yalnız ${ONERI_ALANLARI.join(', ')}`);
  const eksik = ONERI_ALANLARI.filter((k) => typeof o[k] !== 'string' || !o[k].trim());
  if (eksik.length) h.push(`${yol}: eksik alan (${eksik.join(', ')})`);
  const dosya = adresAl(o.kaynak_url);
  const sayfa = adresAl(o.sayfa_url);
  if ([dosya, sayfa].some((u) => u && GOOGLE.test(u.hostname))) h.push(`${yol}: Google fotoğrafı kabul edilmez (PRD §7)`);
  if (!['commons', 'pexels'].includes(o.kaynak)) {
    h.push(`${yol}.kaynak: commons ya da pexels olmalı`);
    return h;
  }
  const kural = ADRES[o.kaynak];
  if (typeof o.kaynak_url === 'string' && (!dosya || !kural.dosya(dosya) || o.kaynak_url.length > EN_UZUN_URL)) {
    h.push(`${yol}.kaynak_url: ${o.kaynak === 'commons' ? 'https://upload.wikimedia.org/…' : 'https://images.pexels.com/photos/<id>/<dosya>'} olmalı (en çok ${EN_UZUN_URL} karakter)`);
  }
  if (typeof o.sayfa_url === 'string' && (!sayfa || !kural.sayfa(sayfa) || o.sayfa_url.length > EN_UZUN_URL)) {
    h.push(`${yol}.sayfa_url: ${o.kaynak === 'commons' ? 'https://commons.wikimedia.org/wiki/File:…' : 'https://www.pexels.com/photo/…'} olmalı (en çok ${EN_UZUN_URL} karakter)`);
  }
  if (dosya && sayfa && kural.dosya(dosya) && kural.sayfa(sayfa) && !ayniDosya(o.kaynak, dosya, sayfa)) {
    h.push(`${yol}: kaynak_url ile sayfa_url aynı fotoğrafı göstermiyor (${o.kaynak === 'pexels' ? 'fotoğraf numarası' : 'dosya adı'} farklı)`);
  }
  if (typeof o.lisans === 'string' && o.lisans.trim()) {
    if (NC_ND.test(o.lisans)) h.push(`${yol}.lisans: ${o.lisans} ticari kullanıma ya da değiştirmeye kapalı (NC/ND kabul edilmez)`);
    else if (!LISANS[o.kaynak].test(o.lisans)) {
      h.push(`${yol}.lisans: ${o.kaynak === 'commons' ? 'CC0, PD, CC BY [sürüm], CC BY-SA [sürüm]' : 'Pexels'} olmalı`);
    }
  }
  if (typeof o.yazar === 'string' && [...o.yazar.trim()].length > 200) h.push(`${yol}.yazar: en çok 200 karakter`);
  if (typeof o.atif === 'string' && o.atif.trim()) {
    if ([...o.atif.trim()].length > 300) h.push(`${yol}.atif: en çok 300 karakter`);
    else if (typeof o.yazar === 'string' && o.yazar.trim() && !o.atif.includes(o.yazar.trim())) h.push(`${yol}.atif: yazarın adını içermeli`);
    else if (typeof o.lisans === 'string' && o.lisans.trim() && !o.atif.includes(o.lisans.trim())) h.push(`${yol}.atif: lisansı içermeli`);
  }
  return h;
}

/** Plan dosyasındaki `gezi.kapak_onerileri` ve `sehir.kapak_onerileri` (isteğe bağlı) — HATA listesi. */
export function kapakOnerileriDenetle(plan) {
  const hatalar = [];
  for (const hedef of ['gezi', 'sehir']) {
    const liste = plan?.[hedef]?.kapak_onerileri;
    if (liste === undefined) continue;
    const yol = `${hedef}.kapak_onerileri`;
    if (!Array.isArray(liste) || liste.length < 1 || liste.length > EN_COK_ONERI) {
      hatalar.push(`${yol}: 1–${EN_COK_ONERI} öneri listesi olmalı`);
      continue;
    }
    const gorulen = new Set();
    liste.forEach((o, i) => {
      hatalar.push(...oneriDenetle(o, `${yol}[${i}]`));
      if (typeof o?.kaynak_url === 'string') {
        if (gorulen.has(o.kaynak_url)) hatalar.push(`${yol}[${i}]: aynı dosya iki kez`);
        gorulen.add(o.kaynak_url);
      }
    });
  }
  return hatalar;
}

/** Yüklenecek öneriler: [{hedef, slug, sira, yol, ...öneri}]. Şehir slug'ı `sehir.yeni.slug` ya da `sehir.slug`. */
export function oneriIstekleri(plan) {
  const liste = [];
  const sluglar = { gezi: plan?.gezi?.slug, sehir: plan?.sehir?.yeni?.slug ?? plan?.sehir?.slug };
  for (const hedef of ['gezi', 'sehir']) {
    (plan?.[hedef]?.kapak_onerileri ?? []).forEach((o, i) => {
      const veri = Object.fromEntries(ONERI_ALANLARI.map((k) => [k, String(o[k]).trim()]));
      liste.push({ hedef, slug: sluglar[hedef], sira: i + 1, yol: adayYolu(hedef, sluglar[hedef], veri.kaynak_url), ...veri });
    });
  }
  return liste;
}

/** Kovadaki yol: `<gezi|sehir>/<slug>/<24 hex>.webp` — aynı dosya aynı hedefte hep aynı yere (yeniden yükleme kopya üretmez). */
export function adayYolu(hedef, slug, kaynakUrl) {
  return `${hedef}/${slug}/${createHash('sha256').update(kaynakUrl).digest('hex').slice(0, 24)}.webp`;
}

/** Commons sayfasından dosya başlığı (`File:Ad.jpg`); Commons API'de lisansı denetlemek için. */
export function commonsBasligi(sayfaUrl) {
  const u = adresAl(sayfaUrl);
  if (!u || !u.pathname.startsWith('/wiki/File:')) return null;
  try {
    return decodeURIComponent(u.pathname.slice('/wiki/'.length)).replace(/_/g, ' ');
  } catch {
    return null;
  }
}

/** Yazar karşılaştırması: Unicode NFC, baş/son boşluk ve iç boşluk dizileri tek boşluk. Büyük/küçük harf korunur. */
export function yazarNormal(ad) {
  return String(ad ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
}

/**
 * Commons önerisinin beyanı Commons'ın kendi bilgisiyle tutmalı (dosya var; lisans aynı ve kabul edilir; yazar aynı —
 * planın `yazar`ı onayda `kapak_atif`'e yazılır, yanlış ad CC BY ihlali olur). Döner hata listesi; uyan önerilere
 * indirme adresi (`indir`: Commons'ın 1920 px standart küçük boyu, `COMMONS_INDIRME_HOSTLARI`; #916) eklenir.
 * `bilgi`: `commonsBilgisi` (kapak.mjs) sonucu.
 */
export function commonsUyumu(istekler, bilgi) {
  const hatalar = [];
  for (const i of istekler) {
    if (i.kaynak !== 'commons') continue;
    const kod = `${i.hedef} ${i.slug} öneri ${i.sira}`;
    const b = bilgi.get(commonsBasligi(i.sayfa_url));
    if (!b?.var) hatalar.push(`${kod}: Commons'ta bulunamadı`);
    else if (!b.kabul) hatalar.push(`${kod}: Commons lisansı uygun değil (${b.lisans})`);
    else if (b.lisans !== i.lisans) hatalar.push(`${kod}: planda ${i.lisans}, Commons'ta ${b.lisans}; planı düzelt`);
    else if (!yazarNormal(b.yazar)) hatalar.push(`${kod}: Commons'ta yazar yok (Artist, Credit ve Attribution boş); atıfsız yüklenmez`);
    else if (yazarNormal(b.yazar) !== yazarNormal(i.yazar)) hatalar.push(`${kod}: planda yazar "${i.yazar}", Commons'ta "${yazarNormal(b.yazar)}"; planda yazar ve atıfı Commons'taki adla düzelt`);
    else if (!commonsIndirmeAdresiDuz(commonsAdresNormal(b.kucukUrl))) {
      // #916 KK5: nedeni yaz — adres yok ya da yalnız şeması/host'u ve hangi alandan geldiği (yol ve sorgu yazılmaz).
      if (b.kucukUrl) hatalar.push(`${kod}: indirme adresi izinli değil (${b.kucukKaynak ?? 'adres'}: ${adresOzeti(b.kucukUrl)}); yalnız ${COMMONS_KABUL} kabul edilir, yeniden denemek düzeltmez: başka dosya seç ya da #916'ya yaz`);
      else hatalar.push(`${kod}: indirme adresi alınamadı (adres yok${b.kucukHata ? `; Commons: ${b.kucukHata}` : ''}); başka dosya seç ya da sonra yeniden dene`);
    } else i.indir = commonsAdresNormal(b.kucukUrl);
  }
  return hatalar;
}

/** Pexels: CDN boyutlandırır (en çok 1600 px, sıkıştırılmış); WebP'ye çeviri yine runner'da. */
export function pexelsIndirmeAdresi(kaynakUrl) {
  const u = new URL(kaynakUrl);
  u.search = '';
  u.searchParams.set('auto', 'compress');
  u.searchParams.set('cs', 'tinysrgb');
  u.searchParams.set('w', String(KAPAK_KENAR));
  u.searchParams.set('h', String(KAPAK_KENAR));
  u.searchParams.set('fit', 'max');
  return u.toString();
}

/** İndirme yalnız Commons sunucularından (`COMMONS_INDIRME_HOSTLARI`, kapak.mjs) ve images.pexels.com'dan (#916 KK7). */
export const ONERI_INDIRME_HOSTLARI = Object.freeze([...COMMONS_INDIRME_HOSTLARI, 'images.pexels.com']);
export function oneriIndirmeUygun(adres) {
  const u = adresAl(adres);
  return !!u && ONERI_INDIRME_HOSTLARI.includes(u.hostname);
}

/** Tek dosya indirir: yalnız `ONERI_INDIRME_HOSTLARI`, yönlendirme izlenmez, en çok 5 MB (başlık yoksa akış 5 MB'ta kesilir; kapak.mjs). */
export function oneriIndir(adres, { fetchFn = fetch } = {}) {
  return kapakIndir(adres, { fetchFn, uygun: oneriIndirmeUygun, hata: `adres izinli değil (yalnız ${ONERI_INDIRME_HOSTLARI.join(', ')})` });
}

/** (a)–(c) adımları arasında dosya adı: yoldan türetilir (`gezi/slug/x.webp` → `gezi__slug__x`). */
export function dosyaAdi(yol) {
  return yol.replace(/\.webp$/, '').replace(/\//g, '__');
}

/** WebP mi ve en çok 5 MB mı (RIFF....WEBP). (c) adımı, (b)'nin çıktısına güvenmeden denetler. */
export function webpGecerli(govde) {
  return (
    Buffer.isBuffer(govde) &&
    govde.length > 12 &&
    govde.length <= EN_BUYUK_KAPAK &&
    govde.toString('ascii', 0, 4) === 'RIFF' &&
    govde.toString('ascii', 8, 12) === 'WEBP'
  );
}

/**
 * Önerileri hazırlar: biçim (`kapakOnerileriDenetle` çağıran yapar), Commons beyanı Commons API'den, indirme adresleri.
 * Döner {istekler, hatalar}. `commonsBilgisiFn`: kapak.mjs `commonsBilgisi`.
 */
export async function onerileriHazirla(plan, { commonsBilgisiFn }) {
  const istekler = oneriIstekleri(plan);
  const commons = istekler.filter((i) => i.kaynak === 'commons');
  const hatalar = [];
  if (commons.length) {
    let bilgi;
    try {
      bilgi = await commonsBilgisiFn(commons.map((i) => commonsBasligi(i.sayfa_url)).filter(Boolean), { genislik: ONERI_COMMONS_GENISLIK, asilDosyaYedegi: true });
    } catch (e) {
      return { istekler, hatalar: [`öneri lisansı okunamadı (${e.message})`] };
    }
    hatalar.push(...commonsUyumu(commons, bilgi));
  }
  for (const i of istekler) if (i.kaynak === 'pexels') i.indir = pexelsIndirmeAdresi(i.kaynak_url);
  return { istekler, hatalar };
}

/** Veritabanına giden veri (`icerik_kapak_onerisi_yaz`): hedef başına {hedef, slug, oneriler[]}. */
export function oneriVerisi(yuklenen) {
  const gruplar = new Map();
  for (const o of yuklenen) {
    const anahtar = `${o.hedef}:${o.slug}`;
    if (!gruplar.has(anahtar)) gruplar.set(anahtar, { hedef: o.hedef, slug: o.slug, oneriler: [] });
    const { sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif } = o;
    gruplar.get(anahtar).oneriler.push({ sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif });
  }
  return [...gruplar.values()];
}
