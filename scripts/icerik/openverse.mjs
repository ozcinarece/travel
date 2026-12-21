// #1574 B2c: yer fotoğrafı adaylarının ikinci kaynağı Openverse (https://api.openverse.org/v1/, anahtarsız). Commons
// hattının (#1318, yerFoto.mjs) yanında çalışır; aynı lisans beyaz listesi (CC0, PD, CC BY, CC BY-SA; NC/ND ret), atıf
// otomatik ("Foto: <yazar> · <lisans>"). Saf kurallar burada, testli.
// - Arama yalnız metinle (`<ad> <il>`): Openverse'e konum gönderilmez (konum yalnız OSM'den ve yalnız Commons'a gider).
// - İlk sürümde yalnız Flickr sağlayıcısı: dosya Flickr'ın açık sunucusundan (`live|farmN.staticflickr.com`), kaynak sayfası
//   flickr.com'daki fotoğraf sayfası; ikisi aynı fotoğraf numarasını taşımalı. Commons zaten ayrı arandığı için Openverse'ün
//   Commons sonuçları alınmaz. Başka sağlayıcı (müze arşivleri vb.) eklemek adres kuralı ve DB kısıtı ister.
// - Hız: anahtarsız istemci; istekler sıralı ve ≥ 1,1 sn aralıklı, 429'da bir kez bekleyip yeniden dener. Ücretsiz.
// - Adım (c) bilgiyi Openverse'ten kimlikle YENİDEN alır; adım (a)'nın listesinden yalnız kimlikler kullanılır.
import { KULLANICI_AJANI } from './kapak.mjs';

export const OPENVERSE_API = 'https://api.openverse.org/v1/images/';
/** Openverse'ten yer başına havuza giren en çok aday (Commons'la birleşmeden önce). */
export const OPENVERSE_HAVUZ = 4;
/** Anahtarsız istemcinin sayfa sınırı 20'dir; daha büyüğü 401 döner. */
export const OPENVERSE_SAYFA = 20;
export const OPENVERSE_ARASI_MS = 1100;
/** Flickr'ın açık adresi çoğunlukla uzun kenar 1024 px verir; kısa kenar alt sınırı bu yüzden Commons'tan (800) düşük. */
export const OPENVERSE_KISA_KENAR_EN_AZ = 600;
export const OPENVERSE_KIMLIK = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const EN_UZUN_URL = 500;
const LISANSLAR = { cc0: 'CC0', pdm: 'PD', by: 'CC BY', 'by-sa': 'CC BY-SA' };
const SURUM = /^[1-4]\.[05]$/;

const FLICKR_DOSYA = /^\/[0-9]+\/([0-9]+)_[0-9a-f]+(?:_[a-z0-9])?\.(?:jpe?g|png)$/;
const FLICKR_SAYFA = /^\/photos\/[A-Za-z0-9@_-]{1,80}\/([0-9]+)\/?$/;

const adresAl = (u) => {
  try {
    return new URL(u);
  } catch {
    return null;
  }
};

/** Flickr dosya adresi: https, açık sunucu, `/<sunucu>/<numara>_<gizli>[_<boy>].jpg`. Fotoğraf numarasını döner. */
export function flickrDosyaNo(adres) {
  const u = adresAl(adres);
  if (!u || u.protocol !== 'https:' || u.search || u.hash || !/^(?:live|farm[0-9]{1,2})\.staticflickr\.com$/.test(u.hostname)) return null;
  return FLICKR_DOSYA.exec(u.pathname)?.[1] ?? null;
}

/** Flickr fotoğraf sayfası: https://www.flickr.com/photos/<kişi>/<numara>/. Fotoğraf numarasını döner. */
export function flickrSayfaNo(adres) {
  const u = adresAl(adres);
  if (!u || u.protocol !== 'https:' || u.search || u.hash || u.hostname !== 'www.flickr.com') return null;
  return FLICKR_SAYFA.exec(u.pathname)?.[1] ?? null;
}

/** İndirme adresi kuralı (`kapakIndir`'in `uygun`u): yalnız Flickr'ın açık sunucusu. */
export const openverseIndirmeUygun = (adres) => flickrDosyaNo(adres) !== null;

/** Openverse lisans kodu + sürümü → kısa ad ya da null (beyaz liste dışı). */
export function openverseLisans(kod, surum) {
  const ad = LISANSLAR[String(kod ?? '').trim().toLowerCase()];
  if (!ad) return null;
  if (ad === 'CC0' || ad === 'PD') return ad;
  const s = String(surum ?? '').trim();
  return SURUM.test(s) ? `${ad} ${s}` : ad;
}

const http2https = (u) => (typeof u === 'string' ? u.trim().replace(/^http:\/\//, 'https://') : u);

/** Openverse arama adresi: metin, lisans ve sağlayıcı süzgeci (yerelde ayrıca süzülür), müstehcen içerik kapalı. */
export const openverseAramaAdresi = (ad, il) => {
  const u = new URL(OPENVERSE_API);
  for (const [k, v] of Object.entries({
    q: `${ad} ${il}`.trim(),
    license: 'cc0,pdm,by,by-sa',
    source: 'flickr',
    mature: 'false',
    page_size: OPENVERSE_SAYFA,
  }))
    u.searchParams.set(k, String(v));
  return u.toString();
};

export const openverseAyrintiAdresi = (kimlik) => {
  if (!OPENVERSE_KIMLIK.test(kimlik ?? '')) throw new Error('Openverse kimliği geçersiz');
  return `${OPENVERSE_API}${kimlik}/`;
};

/**
 * Openverse görsel kaydı → aday ya da null. Aday biçimi Commons adayıyla aynı (kaynak, kaynak_url, sayfa_url, lisans,
 * yazar, atif); ek alanlar: ov (kimlik), indir. Bozuk kayıt yalnız kendini atlatır.
 */
export function openverseDegerlendir(k) {
  try {
    if (!k || typeof k !== 'object' || !OPENVERSE_KIMLIK.test(k.id ?? '')) return null;
    if (k.mature === true) return null;
    if (String(k.source ?? '').toLowerCase() !== 'flickr' && String(k.provider ?? '').toLowerCase() !== 'flickr') return null;
    const lisans = openverseLisans(k.license, k.license_version);
    if (!lisans) return null;
    const kisa = Math.min(Number(k.width) || 0, Number(k.height) || 0);
    if (kisa < OPENVERSE_KISA_KENAR_EN_AZ) return null;
    if (k.filetype && !['jpg', 'jpeg', 'png'].includes(String(k.filetype).toLowerCase())) return null;
    const kaynakUrl = http2https(k.url);
    const sayfaUrl = http2https(k.foreign_landing_url);
    if (typeof kaynakUrl !== 'string' || typeof sayfaUrl !== 'string' || kaynakUrl.length > EN_UZUN_URL || sayfaUrl.length > EN_UZUN_URL) return null;
    const no = flickrDosyaNo(kaynakUrl);
    if (!no || flickrSayfaNo(sayfaUrl) !== no) return null;
    const ham = String(k.creator ?? '').replace(/\s+/g, ' ').trim();
    // Kanvas BO_v54_Yerler "Foto: anonim": yazarsız fotoğraf yalnız CC0 / PD'de kabul (CC BY atıf ister).
    const yazar = [...(ham || (lisans === 'CC0' || lisans === 'PD' ? 'anonim' : ''))].slice(0, 200).join('');
    if (!yazar) return null;
    return {
      kaynak: 'openverse',
      kaynak_url: kaynakUrl,
      sayfa_url: sayfaUrl,
      lisans,
      yazar,
      atif: [...`Foto: ${yazar} · ${lisans}`].slice(0, 300).join(''),
      ov: k.id,
      indir: kaynakUrl,
    };
  } catch {
    return null;
  }
}

const bekleVarsayilan = (ms) => new Promise((r) => setTimeout(r, ms));

/** Openverse çağrısı: User-Agent'lı, sıralı, aralıklı; 429/503'te bir kez bekleyip yeniden dener. */
export async function openverseJson(url, { fetchFn = fetch, bekle = bekleVarsayilan } = {}) {
  for (let deneme = 1; ; deneme++) {
    await bekle(OPENVERSE_ARASI_MS);
    const cevap = await fetchFn(url, { headers: { 'user-agent': KULLANICI_AJANI, accept: 'application/json' }, redirect: 'error' });
    if (cevap.ok) return cevap.json();
    if (deneme >= 2 || ![429, 503].includes(cevap.status)) throw new Error(`Openverse API ${cevap.status}`);
    await bekle(10000);
  }
}

/** Yer başına Openverse adayları (aramadaki sırayla, en çok OPENVERSE_HAVUZ). Döner Map<sira, aday[]>. */
export async function openverseAdaylariBul(yerler, { il, ...secenek }) {
  const sonuc = new Map();
  for (const yer of yerler) {
    const j = await openverseJson(openverseAramaAdresi(yer.ad, il), secenek);
    const gorulen = new Set();
    const adaylar = [];
    for (const k of Array.isArray(j?.results) ? j.results : []) {
      const a = openverseDegerlendir(k);
      if (!a || gorulen.has(a.kaynak_url)) continue;
      gorulen.add(a.kaynak_url);
      adaylar.push(a);
      if (adaylar.length >= OPENVERSE_HAVUZ) break;
    }
    sonuc.set(yer.sira, adaylar);
  }
  return sonuc;
}

/** Adım (c): kimliklerle yeniden bilgi. Bulunamayan ya da artık süzgeçten geçmeyen kayıt düşer. Map<kimlik, aday>. */
export async function openverseAyrinti(kimlikler, secenek = {}) {
  const sonuc = new Map();
  for (const id of [...new Set(kimlikler)]) {
    let j;
    try {
      j = await openverseJson(openverseAyrintiAdresi(id), secenek);
    } catch (e) {
      if (/Openverse API 404/.test(e.message)) continue;
      throw e;
    }
    const a = openverseDegerlendir(j);
    if (a && a.ov === id) sonuc.set(id, a);
  }
  return sonuc;
}

/**
 * Commons ve Openverse havuzlarını birleştirir: önce Commons'ın kalite etiketlileri, sonra iki kaynak sırayla dönüşümlü
 * (Commons, Openverse, Commons, …); aynı dosya bir kez; en çok `enCok`. Saf; testli.
 */
export function havuzBirlestir(commons, openverse, enCok) {
  const kalite = commons.filter((a) => a.kalite);
  const kalan = commons.filter((a) => !a.kalite);
  const sonuc = [...kalite];
  for (let i = 0; i < Math.max(kalan.length, openverse.length); i++) {
    if (kalan[i]) sonuc.push(kalan[i]);
    if (openverse[i]) sonuc.push(openverse[i]);
  }
  const gorulen = new Set();
  return sonuc.filter((a) => !gorulen.has(a.kaynak_url) && gorulen.add(a.kaynak_url)).slice(0, enCok);
}

