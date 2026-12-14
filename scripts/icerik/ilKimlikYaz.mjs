// #1442 KK3d: yayındaki il listesinde şüpheli kimliklerin düzeltilmesi (içerik hattı `il-kimlik` işlemi, docs/07). Saf; testli.
// - Yeniden bulma (KK3d-1, `istek.bul`): verilen satırların `place_id`'si OSM konumu çevresinde 100 m ile yeniden aranır; hiçbir
//   şey yazılmaz, yalnız öneri satırları basılır.
// - Dar yazım (KK3d-3): il dosyasındaki `place_id`'ler yayındaki listeye yazılır; yalnız `place_id` sütunu, yalnız OSM'li satır
//   (OSM kimliğiyle eşlenir). `ad`, `kategori`, `amaclar`, `neden`, `gorunur`, sıra ve konuma dokunulmaz (BO'nun alanları).
// Loglarda yalnız sıra kodu (`o12`), place_id, OSM kimliği ve yuvarlanmış metre; ad ve koordinat yok (repo herkese açık).
import { dolarEtiketi, OSM_ID } from './dogrula.mjs';
import { GOOGLE_PLACE_ID, IlKapiHatasi, googleKonumlariAl, ilKimlikUzakligi, metreYuvarla, oneriKodu } from './il.mjs';

/** KK3d-1: yeni aday OSM konumuna (alanda sınır kutusuna) en çok bu kadar yakınsa kabul edilir; kimlik aramasının yarıçapı. */
export const IL_YENIDEN_BUL_M = 100;
/** Yeniden bulmada istek başına en çok satır (Edge Function `kimlik` sınırı 80; iş elle verilen kısa liste içindir). */
export const IL_YENIDEN_BUL_EN_COK = 20;
/** #1488 KK3: yeniden bulmada satır başına konumu sorulan en çok aday (Place Details Essentials, yalnız `location`). */
export const IL_YENIDEN_BUL_ADAY = 3;

const idEtiketi = (id) => id ?? 'null';

/** KK3d-3: fark satırı, `oN · eski id → yeni id/null`. Ad ve koordinat yok. */
export const farkSatiri = (f) => `${f.kod} · ${idEtiketi(f.eski)} → ${idEtiketi(f.yeni)}`;

/** `istek.bul` / `istek.koru` denetimi: hata iletisi ya da null. `koru` `bul`un alt kümesi. */
export function bulIstegiHatasi(istek) {
  const { bul, koru = [] } = istek ?? {};
  const bilinmeyen = Object.keys(istek ?? {}).filter((k) => !['bul', 'koru'].includes(k));
  if (bilinmeyen.length) return `istek: yalnız bul ve koru (${bilinmeyen.join(', ')} bilinmiyor)`;
  const siraDizisi = (x) => Array.isArray(x) && x.every((s) => Number.isInteger(s) && s >= 1 && s <= 999) && new Set(x).size === x.length;
  if (!siraDizisi(bul) || !bul.length || bul.length > IL_YENIDEN_BUL_EN_COK) return `istek.bul: 1–${IL_YENIDEN_BUL_EN_COK} tekrarsız sıra numarası`;
  if (!siraDizisi(koru) || koru.some((s) => !bul.includes(s))) return 'istek.koru: bul içindeki sıra numaraları';
  return null;
}

/**
 * KK3d-1: satırların kimliğini OSM konumu çevresinde yeniden bulur. Hiçbir şey yazmaz.
 * - Kimlik araması (`icerik-google` `kimlik`, IDs Only, ücretsiz): metin = satırın adı, merkez = OSM konumu, yarıçap 100 m.
 * - Google'ın ilk sonucu dosyadaki id ise ve satır `koru`'daysa: dokunulmaz (`ayni`).
 * - Değilse dosyadaki id'den farklı ilk `IL_YENIDEN_BUL_ADAY` (3) aday sırayla `konum` ile (Essentials, yalnız `location`;
 *   satır başına en çok 3 istek) OSM'ye ≤ 100 m mi diye denetlenir; ilk uyanda durulur (`yeni`). Hiçbiri uymazsa (ya da aday
 *   yoksa) `null`. `koru` satırında uyan aday yoksa `karar` (Ürün kararı; dosyadaki id kalır).
 *   Tur başına tek `konum` çağrısı: 1. turda her satırın 1. adayı, 2. turda uymayanların 2. adayı, …
 * - OSM konumu okunamayan, OSM'siz ya da listede olmayan satır `denetlenemedi` (Google'a sorulmaz).
 * `googleFn`: hat.mjs'teki `google`. Döner `{ sonuclar, satirlar, kimlikSorgu, konumIstek }`; satırlarda ad ve koordinat yok.
 */
export async function ilKimlikYenidenBul({ veri, osmKonumlari, bul, koru = [], googleFn }) {
  const sonuclar = [];
  const aranan = [];
  for (const sira of bul) {
    const o = (veri.oneriler ?? []).find((x) => x?.sira === sira);
    const kod = `o${sira}`;
    if (!o) sonuclar.push({ kod, durum: 'denetlenemedi', neden: 'listede yok' });
    else if (typeof o.osm !== 'string' || !OSM_ID.test(o.osm)) sonuclar.push({ kod, eski: o.place_id ?? null, durum: 'denetlenemedi', neden: "OSM'siz satır" });
    else if (!osmKonumlari.has(o.osm)) sonuclar.push({ kod, eski: o.place_id ?? null, durum: 'denetlenemedi', neden: 'OSM konumu okunamadı' });
    else aranan.push(o);
  }
  let kimlikSonuclari = [];
  if (aranan.length) {
    const sorgular = aranan.map((o) => {
      const k = osmKonumlari.get(o.osm);
      return { metin: o.ad.trim(), lat: k.lat, lng: k.lng, yaricap_m: IL_YENIDEN_BUL_M };
    });
    const cevap = await googleFn({ islem: 'kimlik', sorgular });
    kimlikSonuclari = Array.isArray(cevap?.sonuclar) ? cevap.sonuclar : [];
  }
  // #1488 KK3: satır başına en çok IL_YENIDEN_BUL_ADAY aday Google konumuna sırayla sorulur; ilk uyanda durulur.
  const adaylar = new Map();
  aranan.forEach((o, i) => {
    const s = kimlikSonuclari[i];
    const idler = Array.isArray(s?.idler) ? s.idler.filter((id) => typeof id === 'string' && GOOGLE_PLACE_ID.test(id)) : [];
    const eski = o.place_id ?? null;
    if (!s || s.hata) {
      sonuclar.push({ kod: oneriKodu(o), eski, durum: 'denetlenemedi', neden: 'kimlik araması hatalı' });
      return;
    }
    if (idler[0] !== undefined && idler[0] === eski && koru.includes(o.sira)) {
      sonuclar.push({ kod: oneriKodu(o), eski, durum: 'ayni' });
      return;
    }
    const satirAdaylari = [...new Set(idler.filter((id) => id !== eski))].slice(0, IL_YENIDEN_BUL_ADAY);
    if (!satirAdaylari.length) {
      sonuclar.push({ kod: oneriKodu(o), eski, durum: koru.includes(o.sira) ? 'karar' : 'null', neden: 'aday yok' });
      return;
    }
    adaylar.set(o.sira, satirAdaylari);
  });
  const satirlarim = aranan.filter((o) => adaylar.has(o.sira));
  const bulunan = new Map(); // sira → { aday, m }
  const denenen = new Map(); // sira → [{ aday, m }]: konumu sorulan her aday (log için; konumu gelmeyende m yok)
  const konumlar = new Map(); // place_id → konum (gelmeyen: null); aynı id ikinci kez sorulmaz
  let konumIstek = 0;
  for (let tur = 0; tur < IL_YENIDEN_BUL_ADAY; tur += 1) {
    const bekleyen = satirlarim.filter((o) => !bulunan.has(o.sira) && adaylar.get(o.sira)[tur] !== undefined);
    if (!bekleyen.length) break;
    const idler = [...new Set(bekleyen.map((o) => adaylar.get(o.sira)[tur]))].filter((id) => !konumlar.has(id));
    if (idler.length) {
      konumIstek += idler.length;
      const g = (await googleKonumlariAl(googleFn, idler)).konumlar;
      for (const id of idler) konumlar.set(id, g.get(id) ?? null);
    }
    for (const o of bekleyen) {
      const aday = adaylar.get(o.sira)[tur];
      const g = konumlar.get(aday);
      const m = g ? ilKimlikUzakligi(g, osmKonumlari.get(o.osm), o.osm) : undefined;
      denenen.set(o.sira, [...(denenen.get(o.sira) ?? []), m === undefined ? { aday } : { aday, m }]);
      if (m !== undefined && m <= IL_YENIDEN_BUL_M) bulunan.set(o.sira, { aday, m });
    }
  }
  for (const o of satirlarim) {
    const eski = o.place_id ?? null;
    const b = bulunan.get(o.sira);
    if (b) {
      sonuclar.push({ kod: oneriKodu(o), eski, durum: 'yeni', yeni: b.aday, m: b.m });
      continue;
    }
    const d = denenen.get(o.sira);
    const neden = d.some((x) => x.m !== undefined) ? 'aday uzak' : 'aday konumu gelmedi';
    sonuclar.push({ kod: oneriKodu(o), eski, durum: koru.includes(o.sira) ? 'karar' : 'null', neden, denenen: d });
  }
  const sira = (k) => bul.indexOf(Number(k.slice(1)));
  sonuclar.sort((a, b) => sira(a.kod) - sira(b.kod));
  return { sonuclar, satirlar: sonuclar.map(bulmaSatiri), kimlikSorgu: aranan.length, konumIstek };
}

/** #1527 KK2: denenen her aday, `id ~N m` ya da `id konum yok`. */
const denenenMetni = (d) => d.map((x) => `${x.aday} ${x.m === undefined ? 'konum yok' : metreYuvarla(x.m)}`).join(', ');

/** KK3d-1 sonuç satırı: yalnız sıra kodu, place_id ve yuvarlanmış metre. */
export function bulmaSatiri(s) {
  const uzak = s.denenen?.length ? `; denenen: ${denenenMetni(s.denenen)}` : '';
  switch (s.durum) {
    case 'yeni':
      return `${s.kod} · ${idEtiketi(s.eski)} → ${s.yeni} (${metreYuvarla(s.m)})`;
    case 'null':
      return `${s.kod} · ${idEtiketi(s.eski)} → null (${IL_YENIDEN_BUL_M} m içinde aday yok${uzak})`;
    case 'ayni':
      return `${s.kod} · ${idEtiketi(s.eski)} · aynı id döndü, dokunulmaz`;
    case 'karar':
      return `${s.kod} · ${idEtiketi(s.eski)} · aynı id dönmedi, ${IL_YENIDEN_BUL_M} m içinde aday yok${uzak}; Ürün kararı, dosyadaki id kalır`;
    default:
      return `${s.kod} · ${s.neden}; aranmadı`;
  }
}

// ---------------------------------------------------------------- KK3d-3: dar yazım

/** Yayındaki listenin durumu ve OSM'li satırlarının (osm, place_id) çiftleri. Tek SELECT; ad, konum ve BO alanları okunmaz. */
export function darYazimOkumaSql(slug) {
  if (!/^[a-z0-9-]{2,60}$/.test(slug ?? '')) throw new Error('slug geçersiz');
  return (
    `select (select yayinda from public.il_listeleri where il_slug = '${slug}') as yayinda, ` +
    `coalesce((select jsonb_agg(jsonb_build_object('osm', osm, 'place_id', place_id)) from public.il_oneriler ` +
    `where il_slug = '${slug}' and osm is not null), '[]'::jsonb) as satirlar`
  );
}

/**
 * Dosya ile yayındaki liste arasındaki `place_id` farkı. Eşleme OSM kimliğiyle (BO sırayı değiştirebilir, satır ekleyebilir):
 * dosyada ve listede tek satıra uyan OSM kimliği. OSM'siz satır eşlenmez (sayısı döner). Döner `{ farklar, uyarilar, osmsuz }`;
 * fark `{ kod, osm, eski, yeni }`.
 */
export function darYazimFarki(veri, dbSatirlari) {
  const farklar = [];
  const uyarilar = [];
  const liste = (veri.oneriler ?? []).filter((o) => o && typeof o === 'object');
  const db = Array.isArray(dbSatirlari) ? dbSatirlari : [];
  const dosyaSay = new Map();
  for (const o of liste) if (typeof o.osm === 'string') dosyaSay.set(o.osm, (dosyaSay.get(o.osm) ?? 0) + 1);
  let osmsuz = 0;
  for (const o of liste) {
    if (typeof o.osm !== 'string' || !OSM_ID.test(o.osm)) {
      osmsuz += 1;
      continue;
    }
    const kod = oneriKodu(o);
    if (dosyaSay.get(o.osm) > 1) {
      uyarilar.push(`${kod}: ${o.osm} dosyada birden çok satırda; dokunulmadı`);
      continue;
    }
    const uyan = db.filter((s) => s?.osm === o.osm);
    if (uyan.length !== 1) {
      uyarilar.push(`${kod}: ${o.osm} yayındaki listede ${uyan.length ? 'birden çok satırda' : 'yok'}; dokunulmadı`);
      continue;
    }
    const yeni = o.place_id ?? null;
    if (yeni !== null && (typeof yeni !== 'string' || !GOOGLE_PLACE_ID.test(yeni))) {
      uyarilar.push(`${kod}: place_id biçimi geçersiz; dokunulmadı`);
      continue;
    }
    const eski = uyan[0].place_id ?? null;
    if (eski !== yeni) farklar.push({ kod, osm: o.osm, eski, yeni });
  }
  return { farklar, uyarilar, osmsuz };
}

/** Yazan çağrı (`icerik_il_place_id_yaz`); girdide yalnız `osm`, `eski`, `yeni`. */
export function darYazimCagrisi(slug, farklar) {
  if (!/^[a-z0-9-]{2,60}$/.test(slug ?? '')) throw new Error('slug geçersiz');
  const metin = JSON.stringify(farklar.map((f) => ({ osm: f.osm, eski: f.eski, yeni: f.yeni })));
  const e = dolarEtiketi(metin);
  return `public.icerik_il_place_id_yaz('${slug}', ${e}${metin}${e}::jsonb)`;
}

/**
 * KK3d-3: dar yazım adımı; bağımlılıklar dışarıdan verilir (testte sahte, hat'ta gerçek):
 * - `oku(slug)`: `darYazimOkumaSql` satırı (`yayinda`, `satirlar`);
 * - `yaz(farklar)`: `icerik_il_place_id_yaz` çağrısı (yalnız `kuru=false`); dönüş `{ yazilan }`;
 * - `bildir(tur, baslik, satirlar)`: log.
 * Liste yayında değilse durur (taslak liste `il` ile yeniden yüklenir). Kuru çalıştırmada `yaz` HİÇ çağrılmaz; fark listesi
 * basılır. Döner `{ yazildi, farklar, satir }`.
 */
export async function ilDarYazimAdimi({ veri, kuru, oku, yaz, bildir = () => {} }) {
  const durum = await oku(veri.slug);
  if (durum?.yayinda !== true) {
    throw new IlKapiHatasi(`il listesi ${durum?.yayinda === false ? 'yayında değil' : 'yok'} (${veri.slug}); dar yazım yalnız yayındaki listeye, taslak liste il ile yeniden yüklenir`);
  }
  const satirlar = typeof durum.satirlar === 'string' ? JSON.parse(durum.satirlar) : durum.satirlar;
  const { farklar, uyarilar, osmsuz } = darYazimFarki(veri, satirlar);
  bildir('warning', `UYARI (${uyarilar.length}) · il ${veri.slug} · dar yazım`, uyarilar);
  const farkSatirlari = farklar.map(farkSatiri);
  const ozet = `${farklar.length} satırda place_id farkı · ${osmsuz} OSM'siz satır eşlenmez · yalnız place_id (ad, kategori, amaçlar, neden, görünür, sıra, konum değişmez)`;
  if (kuru || !farklar.length) {
    const satir = [`${kuru ? 'KURU' : 'FARK YOK'}: il ${veri.slug} · hiçbir şey yazılmadı`, ozet, ...farkSatirlari];
    bildir('notice', `${kuru ? 'Kuru dar yazım' : 'Dar yazım'} · ${veri.slug}`, satir);
    return { yazildi: false, farklar, satir };
  }
  const r = await yaz(farklar);
  if (r?.yazilan !== farklar.length) throw new IlKapiHatasi(`dar yazım beklenmedik sonuç (${r?.yazilan ?? '?'} / ${farklar.length})`);
  const satir = [`YAZILDI: il ${veri.slug} · ${r.yazilan} satırın place_id'si`, ozet, ...farkSatirlari];
  bildir('notice', `Dar yazım · ${veri.slug}`, satir);
  return { yazildi: true, farklar, satir };
}
