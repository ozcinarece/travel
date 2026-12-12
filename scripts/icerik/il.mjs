// #401 KK1: il önerileri dosyasının (icerik/iller/<il>.json) doğrulayıcısı ve yükleme verisi. Saf; testli.
// Kurallar Ece'nin 19 Kasım 15:52 güncellemesiyle: 20–50 yer, kategori zorunlu ve tek değer, bulunan her kategoride en az
// 3 yer (yemek 2, müze 1; `KATEGORI_EN_AZ_OZEL`), `sira` tekil ve 1'den ardışık, `neden` en çok 90 karakter, Google alanı yok. Hata satırlarında yalnız sıra ve alan adı
// yazılır (loglar herkese açık).
import { readFile } from 'node:fs/promises';

import { AMACLAR, amacHatasi, OSM_ID, osmUzaklik, SEHIR_SLUG } from './dogrula.mjs';

/** Veritabanındaki `public.il_kategori_listesi()` ile aynı olmalı. */
export const IL_KATEGORILERI = ['doga', 'yemek', 'tatli_kahve', 'muze', 'tarih', 'carsi', 'aktivite', 'manzara'];
export const IL_EN_AZ = 20;
export const IL_EN_COK = 50;
export const KATEGORI_EN_AZ = 3;
/**
 * #504 (Ürün kararı, #402): her il için en az 2 yöresel yemek yeri yeter (#401).
 * #1108 (#966 kuralı: kaynaklı kaç yer varsa o kadar, dolgu yok): tek müzeli illerde 1 müze yeter. Öteki kategoriler 3.
 */
export const KATEGORI_EN_AZ_OZEL = { yemek: 2, muze: 1 };
export const NEDEN_EN_COK = 90;

/** `icerik-google` place_id biçimi (Edge Function aynısını ister; biçim dışı id isteği bütünüyle düşürürdü). */
export const GOOGLE_PLACE_ID = /^[A-Za-z0-9_-]{10,255}$/;

const UST_ALANLAR = new Set(['il', 'slug', 'guncelleme', 'oneriler']);
const YER_ALANLARI = new Set(['sira', 'ad', 'kategori', 'amaclar', 'ilce', 'merkeze_km', 'neden', 'osm', 'place_id', 'gorunur']);
/** Google'dan gelebilecek alanlar: hata metni ayrıca söyler (PRD §7; konum yükleme anında OSM'den, yoksa Google'dan; dosyaya yazılmaz). */
const GOOGLE_ALANLARI = new Set(['lat', 'lng', 'konum', 'location', 'puan', 'rating', 'puan_sayisi', 'userRatingCount', 'yorum', 'yorumlar', 'reviews', 'adres', 'address', 'saatler', 'periyotlar', 'openingHours', 'foto', 'fotograf', 'photos', 'primary_type']);

function alanDenetle(nesne, izinli, yer, hatalar) {
  for (const k of Object.keys(nesne)) {
    if (izinli.has(k)) continue;
    hatalar.push(GOOGLE_ALANLARI.has(k) ? `${yer}${k}: il dosyasında Google verisi olmaz` : `${yer}${k}: bilinmeyen alan`);
  }
}

/** KK1: { hatalar, uyarilar }. `dosyaSlug` verilirse dosya adıyla `slug` aynı olmalı. */
export function ilDenetle(veri, { dosyaSlug, kuru = false } = {}) {
  const hatalar = [];
  const uyarilar = [];
  if (!veri || typeof veri !== 'object' || Array.isArray(veri)) return { hatalar: ['dosya bir JSON nesnesi olmalı'], uyarilar };
  alanDenetle(veri, UST_ALANLAR, '', hatalar);
  if (typeof veri.il !== 'string' || !veri.il.trim() || veri.il.length > 60) hatalar.push('il: 1–60 karakter olmalı');
  if (typeof veri.slug !== 'string' || !SEHIR_SLUG.test(veri.slug)) hatalar.push('slug: küçük harf, rakam ve tire (2–60)');
  else if (dosyaSlug && dosyaSlug !== veri.slug) hatalar.push('slug: dosya adıyla aynı olmalı');
  const liste = veri.oneriler;
  if (!Array.isArray(liste)) return { hatalar: [...hatalar, 'oneriler: dizi olmalı'], uyarilar };
  if (liste.length < IL_EN_AZ || liste.length > IL_EN_COK) hatalar.push(`oneriler: ${IL_EN_AZ}–${IL_EN_COK} yer olmalı (${liste.length})`);

  const siralar = [];
  const kategoriler = new Map();
  const placeIdler = new Set();
  liste.forEach((o, i) => {
    const yer = `oneriler[${i}].`;
    if (!o || typeof o !== 'object' || Array.isArray(o)) {
      hatalar.push(`oneriler[${i}]: nesne olmalı`);
      return;
    }
    alanDenetle(o, YER_ALANLARI, yer, hatalar);
    if (!Number.isInteger(o.sira) || o.sira < 1) hatalar.push(`${yer}sira: 1 ya da büyük tam sayı`);
    else siralar.push(o.sira);
    if (typeof o.ad !== 'string' || !o.ad.trim() || o.ad.length > 120) hatalar.push(`${yer}ad: 1–120 karakter`);
    if (!IL_KATEGORILERI.includes(o.kategori)) hatalar.push(`${yer}kategori: ${IL_KATEGORILERI.join(', ')} değerlerinden biri`);
    else kategoriler.set(o.kategori, (kategoriler.get(o.kategori) ?? 0) + 1);
    const amac = amacHatasi(o.amaclar);
    if (amac) hatalar.push(`${yer}amaclar: ${amac}`);
    if (typeof o.neden !== 'string' || !o.neden.trim()) hatalar.push(`${yer}neden: zorunlu`);
    else if (o.neden.length > NEDEN_EN_COK) hatalar.push(`${yer}neden: en çok ${NEDEN_EN_COK} karakter (${o.neden.length})`);
    if (o.ilce !== undefined && o.ilce !== null && (typeof o.ilce !== 'string' || !o.ilce.trim() || o.ilce.length > 60)) hatalar.push(`${yer}ilce: 1–60 karakter`);
    if (o.merkeze_km !== undefined && o.merkeze_km !== null && (typeof o.merkeze_km !== 'number' || !(o.merkeze_km >= 0) || o.merkeze_km > 99999)) hatalar.push(`${yer}merkeze_km: 0 ya da pozitif sayı`);
    if (o.osm !== undefined && o.osm !== null && (typeof o.osm !== 'string' || !OSM_ID.test(o.osm))) hatalar.push(`${yer}osm: node/…, way/… ya da relation/…`);
    // #1442 (Ürün kararı a): konumu doğrulanamayan satır `gorunur: false` ile saklanır (liste = harita, #1056).
    if (o.gorunur !== undefined && typeof o.gorunur !== 'boolean') hatalar.push(`${yer}gorunur: true ya da false`);
    if (o.place_id !== undefined && o.place_id !== null) {
      if (typeof o.place_id !== 'string' || !o.place_id.trim() || o.place_id.length > 300) hatalar.push(`${yer}place_id: metin ya da null`);
      else if (placeIdler.has(o.place_id)) uyarilar.push(`${yer}place_id: aynı yer listede iki kez`);
      else placeIdler.add(o.place_id);
    }
  });

  const sirali = [...siralar].sort((a, b) => a - b);
  if (new Set(siralar).size !== siralar.length) hatalar.push('sira: tekil olmalı');
  else if (sirali.some((s, i) => s !== i + 1)) hatalar.push('sira: 1’den başlayıp boşluksuz ardışık olmalı');
  const osmsuz = liste.filter((o) => o && !o.osm);
  if (osmsuz.length) {
    // #974: OSM'siz ve place_id'li satırın konumu yüklemede Google'dan (Essentials, yalnız konum, 30 gün) alınır.
    const googleli = osmsuz.filter((o) => typeof o.place_id === 'string' && GOOGLE_PLACE_ID.test(o.place_id)).length;
    const bos = osmsuz.length - googleli;
    // #1460 inceleme 3: kuru çalıştırmada OSM'siz satırların konumu istenmez, hiçbir şey yazılmaz; Google'a yalnız kimlik
    // denetimi için OSM'li ve place_id'li satırlar gider.
    const denetlenecek = liste.filter(kimlikliOsmSatiri).length;
    uyarilar.push(
      kuru
        ? `${osmsuz.length} yerde OSM kimliği yok; ${denetlenecek} yerin konumu denetlenecek (kuru, yazım yok)`
        : `${osmsuz.length} yerde OSM kimliği yok; ${googleli} yerin konumu Google'dan alınır (30 gün)${bos ? `, ${bos} yer konumsuz kalır` : ''}`,
    );
  }
  for (const [k, n] of kategoriler) {
    const enAz = KATEGORI_EN_AZ_OZEL[k] ?? KATEGORI_EN_AZ;
    if (n < enAz) hatalar.push(`kategori ${k}: en az ${enAz} yer (${n})`);
  }
  return { hatalar, uyarilar };
}

/**
 * KK3: `icerik_il_taslak_yukle` girdisi. Konum önce OSM'den (`osmKonumlari`: 'node/1' → {lat, lng}; `konum_kaynagi = osm`).
 * #974: OSM kimliği olmayan ve place_id'li satırın konumu Google'dan (`googleKonumlari`: place_id → {lat, lng};
 * `konum_kaynagi = google_30g`, damgayı veritabanı yazar). OSM'li satır, OSM konumu bulunamasa da Google konumu almaz.
 * `gorunur: false` satır girdiye konmaz (`sira`sı boş kalır; uygulama numarayı kimlikli satırlar arasında verir, #846 KK6).
 */
export function ilYuklemeVerisi(veri, osmKonumlari = new Map(), googleKonumlari = new Map()) {
  return {
    il: veri.il.trim(),
    slug: veri.slug,
    // #1442 (Ürün kararı a): `gorunur: false` satır yüklenmez; ne listede ne haritada olur. Konumu bulununca alan kaldırılır.
    oneriler: veri.oneriler.filter((o) => o.gorunur !== false).map((o) => {
      const osmKonum = o.osm ? osmKonumlari.get(o.osm) : undefined;
      const googleKonum = !o.osm && o.place_id ? googleKonumlari.get(o.place_id) : undefined;
      const konum = osmKonum ? { ...osmKonum, kaynak: 'osm' } : googleKonum ? { ...googleKonum, kaynak: 'google_30g' } : undefined;
      return {
        sira: o.sira,
        ad: o.ad.trim(),
        kategori: o.kategori,
        amaclar: (o.amaclar ?? []).filter((a) => AMACLAR.includes(a)),
        ilce: o.ilce ?? null,
        merkeze_km: o.merkeze_km ?? null,
        neden: o.neden.trim(),
        osm: o.osm ?? null,
        place_id: o.place_id ?? null,
        ...(konum ? { lat: konum.lat, lng: konum.lng, konum_kaynagi: konum.kaynak } : {}),
      };
    }),
  };
}

/** Listedeki OSM kimlikleri (tekrarsız). */
export const ilOsmIdleri = (veri) => [...new Set((veri.oneriler ?? []).map((o) => o.osm).filter((x) => typeof x === 'string' && OSM_ID.test(x)))];

/** #974 KK1: Google'a konumu sorulacak place_id'ler: OSM kimliği olmayan ve place_id'li satırlar (tekrarsız). */
export const ilGoogleIdleri = (veri) => [
  ...new Set((veri.oneriler ?? []).filter((o) => o && !o.osm && typeof o.place_id === 'string' && GOOGLE_PLACE_ID.test(o.place_id)).map((o) => o.place_id)),
];

/**
 * #974: `icerik-google` `konum` cevabı → { konumlar: place_id → {lat, lng}, hata: sayı }. İstenmeyen id ve bozuk koordinat
 * alınmaz; konumu gelmeyen istenen id hata sayılır. Yalnız sayı loglanır; place_id ve koordinat basılmaz.
 */
export function googleKonumlariAyikla(cevap, istenen) {
  const izinli = new Set(istenen);
  const konumlar = new Map();
  for (const y of Array.isArray(cevap?.yerler) ? cevap.yerler : []) {
    const gecerli =
      y && izinli.has(y.place_id) && y.hata === undefined &&
      typeof y.lat === 'number' && typeof y.lng === 'number' && Number.isFinite(y.lat) && Number.isFinite(y.lng) &&
      Math.abs(y.lat) <= 90 && Math.abs(y.lng) <= 180;
    if (gecerli) konumlar.set(y.place_id, { lat: y.lat, lng: y.lng });
  }
  // Konumu gelmeyen her istenen id (Google 404, hata, eksik cevap) bir hata.
  return { konumlar, hata: izinli.size - konumlar.size };
}

// ---------------------------------------------------------------- #1442: konumla kimlik denetimi

/** #1442 KK1: Google konumu OSM konumundan bundan uzaksa satırın `place_id`'si "kimlik şüpheli" sayılır. */
export const IL_KIMLIK_M = 150;
/** `icerik-google` `konum` işleminin istek başına sınırı (Edge Function `EN_COK_KONUM`). */
export const KONUM_PARCA = 60;

/** Listeyi en çok `n` öğelik parçalara böler (`konum` sınırı aşılırsa birden çok istek). */
export function parcala(liste, n = KONUM_PARCA) {
  const parcalar = [];
  for (let i = 0; i < liste.length; i += n) parcalar.push(liste.slice(i, i + n));
  return parcalar;
}

/**
 * `icerik-google` `konum` ile place_id'lerin konumu, `KONUM_PARCA`'lık parçalarla (her parça tek istek, bütçe her parçada
 * Edge Function'da denetlenir). `googleFn`: hat.mjs'teki `google`. Döner `{ konumlar, hata, cagri }` (`cagri`: Edge Function çağrısı; Google isteği = id sayısı); yalnız sayı loglanır.
 */
export async function googleKonumlariAl(googleFn, idler) {
  const konumlar = new Map();
  let hata = 0;
  let cagri = 0;
  for (const parca of parcala([...new Set(idler)])) {
    const g = googleKonumlariAyikla(await googleFn({ islem: 'konum', idler: parca }), parca);
    for (const [k, v] of g.konumlar) konumlar.set(k, v);
    hata += g.hata;
    cagri += 1;
  }
  return { konumlar, hata, cagri };
}

/** Satırın loglardaki kodu: sıra numarası (`o12`). Ad yazılmaz. */
export const oneriKodu = (o) => `o${o.sira}`;

/** Loglanan metre: 1 km'ye kadar 10 m'ye, sonra 100 m'ye yukarı yuvarlanır ("~400 m"). */
export function metreYuvarla(m) {
  const adim = m < 1000 ? 10 : 100;
  return `~${Math.max(adim, Math.ceil(m / adim) * adim)} m`;
}

const kimlikliOsmSatiri = (o) =>
  !!o && typeof o.osm === 'string' && OSM_ID.test(o.osm) && typeof o.place_id === 'string' && GOOGLE_PLACE_ID.test(o.place_id);

/** #1442 KK1: kimlik denetimi için Google'a konumu sorulacak place_id'ler: OSM'li, OSM konumu okunmuş, place_id'li (tekrarsız). */
export const ilKimlikIdleri = (veri, osmKonumlari) => [
  ...new Set((veri.oneriler ?? []).filter((o) => kimlikliOsmSatiri(o) && osmKonumlari.has(o.osm)).map((o) => o.place_id)),
];

/**
 * Google noktası ile OSM konumu arasındaki uzaklık (m), `osmUzaklik` geometrisiyle: node'da (ya da sınırı okunamamış alanda)
 * noktaya; alanda (way/relation, `sinir`) sınır kutusuna, içindeyse 0 (göl, ören yeri gibi büyük alanın merkezi doğru Google
 * noktasından da uzak düşer, #424). Eşik her ikisinde `IL_KIMLIK_M`.
 */
export const ilKimlikUzakligi = (google, osm, osmId) => osmUzaklik(google, { ...osm, osm: osmId }).m;

/**
 * #1442 KK1–KK2: OSM'li ve place_id'li satırların kimlik denetimi. `googleKonumlari`: place_id → {lat, lng} (`googleKonumlariAyikla`).
 * Döner `{ supheli, uyarilar, denetlenen }`; satırlarda yalnız sıra kodu, place_id ve yuvarlanmış metre var (ad, koordinat,
 * Google verisi yok). Google konumu gelmeyen ya da OSM konumu okunamamış satır uyarıdır (denetlenmedi, yükleme durmaz).
 */
export function ilKimlikDenetle(veri, osmKonumlari, googleKonumlari) {
  const supheli = [];
  const uyarilar = [];
  let denetlenen = 0;
  for (const o of veri.oneriler ?? []) {
    if (!kimlikliOsmSatiri(o)) continue;
    const osm = osmKonumlari.get(o.osm);
    if (!osm) {
      uyarilar.push(`${oneriKodu(o)}: OSM konumu okunamadı; kimlik denetlenmedi`);
      continue;
    }
    const g = googleKonumlari.get(o.place_id);
    if (!g) {
      uyarilar.push(`${oneriKodu(o)}: Google konumu gelmedi; kimlik denetlenmedi (${o.place_id})`);
      continue;
    }
    denetlenen += 1;
    const m = ilKimlikUzakligi(g, osm, o.osm);
    if (!(m <= IL_KIMLIK_M)) supheli.push(`${oneriKodu(o)}: kimlik şüpheli, Google konumu OSM'den ${metreYuvarla(m)} uzak (en çok ${IL_KIMLIK_M} m; ${o.place_id})`);
  }
  return { supheli, uyarilar, denetlenen };
}

/**
 * #1442 KK-ek1 · kapı 1 (kuru dahil denetim): `il` adımında konumu Google'a sorulacak place_id'ler (tekrarsız). Kimlik denetimi
 * için OSM'li satırların id'leri (`ilKimlikIdleri`) kuru çalıştırmada da istenir; OSM'siz satırların konumu (`ilGoogleIdleri`,
 * #974) yalnız gerçek yüklemede (`kuru=false`).
 */
export const ilKonumIdleri = ({ kimlikIdler, googleIdler, kuru }) => [...new Set([...kimlikIdler, ...(kuru ? [] : googleIdler)])];

/**
 * #1442 KK-ek1 · kapı 2 (şüpheli satır varsa yüklenmez): `ilKimlikDenetle` sonucu → durma iletisi ya da null. Kuru ve gerçek
 * yüklemede aynı: tek bir şüpheli satır bütün listeyi durdurur. İletide yalnız sayı ve eşik var (kuru: "Kuru denetim: N şüpheli
 * satır, yazım yok").
 */
export function ilKimlikKapisi(kimlik, { kuru = false } = {}) {
  const n = kimlik?.supheli?.length ?? 0;
  if (n === 0) return null;
  // #1460 inceleme 3: kuru çalıştırma (yayındaki liste dahil) zaten yazmaz; ileti olanı söyler.
  if (kuru) return `Kuru denetim: ${n} şüpheli satır, yazım yok`;
  return `${n} satırda kimlik şüpheli (Google konumu OSM'den ${IL_KIMLIK_M} m'den uzak); yüklenmedi. Bu satırların place_id'si yeniden bulunmalı ya da null yapılmalı`;
}

/** Koordinata benzeyen ondalık sayı (en az 3 ondalık basamak); loglanan metre ve sayılar ondalıksızdır. */
const KOORDINAT = /-?\d{1,3}[.,]\d{3,}/g;

/**
 * #1442 KK2: log süzgeci. Loga gidecek satırlarda listedeki bir yerin adı ya da koordinata benzeyen sayı varsa o kısım
 * `[süzüldü]` olur (Actions çıktısı herkese açık). Denetim satırları zaten yalnız kod, place_id ve metre taşır; bu son güvence.
 */
export function ilLogSuzgeci(satirlar, veri) {
  const adlar = [...new Set((veri?.oneriler ?? []).map((o) => (typeof o?.ad === 'string' ? o.ad.trim() : '')).filter((a) => a.length >= 3))].sort(
    (a, b) => b.length - a.length,
  );
  return satirlar.map((s) => {
    let t = String(s).replace(KOORDINAT, '[süzüldü]');
    for (const a of adlar) t = t.split(a).join('[süzüldü]');
    return t;
  });
}

/**
 * #974 (inceleme 2, 4): Google'a gitmeden önce veritabanı denetimi. Liste yayındaysa yükleme fonksiyonu reddeder (55000);
 * #974 migration'ı (`il_oneriler.konum_kaynagi`) uygulanmamışsa eski fonksiyon Google konumunu damgasız yazardı. Tek SELECT;
 * slug doğrulayıcıdan geçmiştir (`SEHIR_SLUG`).
 */
export function ilOnDenetimSql(slug) {
  if (!SEHIR_SLUG.test(slug ?? '')) throw new Error('slug geçersiz');
  return (
    `select (select yayinda from public.il_listeleri where il_slug = '${slug}') as yayinda, ` +
    `exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'il_oneriler' ` +
    `and column_name = 'konum_kaynagi') as kaynak`
  );
}

/**
 * Ön denetim satırı → durma iletisi (yalnız slug ve sayı) ya da null. `n`: Google'a gidecek istek sayısı.
 * #1442 KK3a: yayındaki liste yalnız gerçek yüklemede (`kuru=false`) durdurulur; kuru çalıştırmada yalnız kimlik denetimi
 * yapılır (`ilKimlikAdimi`, hiçbir şey yazılmaz).
 */
export function ilOnDenetimHatasi(satir, slug, n, { kuru = false } = {}) {
  if (satir?.yayinda === true && !kuru) return `il listesi yayında (${slug}); yüklenmez, Google'a gidilmedi (${n} istek atılmadı)`;
  if (satir?.kaynak !== true) return `veritabanında #974 migration'ı yok (il_oneriler.konum_kaynagi); Google'a gidilmedi (${n} istek atılmadı)`;
  return null;
}

/** `ilKimlikAdimi` durma hatası: iletide yalnız slug, sayı ve eşik var (hat bunu `HatHatasi` olarak yazar). */
export class IlKapiHatasi extends Error {}

/**
 * #1442 KK-ek1 · KK3a: `il` adımının kapı bölümü; bağımlılıklar dışarıdan verilir (testte sahte, hat'ta gerçek):
 * - `onDenetimOku(slug)`: `ilOnDenetimSql` satırı (yayında mı, #974 migration'ı var mı);
 * - `googleFn(govde)`: `icerik-google` çağrısı (`googleKonumlariAl` ile ≤ 60'lık parçalar);
 * - `bildir(tur, baslik, satirlar)`: log (yalnız `ilLogSuzgeci`'nden geçmiş satırlar gelir).
 * Sıra: ön denetim → Google (kuru dahil kimlik id'leri, OSM'siz satırlarınki yalnız kuru=false) → kimlik denetimi → kapı.
 * Yayındaki liste: kuru=false Google'dan önce durur; kuru=true yalnız kimlik denetimi (`yalnizKimlik`, çağıran hiçbir şey
 * yazmaz). Şüpheli satır varsa (kuru ve gerçekte aynı) `IlKapiHatasi` atılır.
 * Döner `{ yalnizKimlik, istenen, googleIdler, googleKonumlari, googleHata, kimlik, kimlikUyarilari }`.
 */
export async function ilKimlikAdimi({ veri, osmKonumlari, kuru, onDenetimOku, googleFn, bildir = () => {} }) {
  const googleIdler = ilGoogleIdleri(veri);
  const kimlikIdler = ilKimlikIdleri(veri, osmKonumlari);
  const istenen = ilKonumIdleri({ kimlikIdler, googleIdler, kuru });
  // İnceleme 2, 4: yayındaki liste (gerçek yüklemede) ve eski şema Google'dan ÖNCE durdurulur (istek harcanmaz).
  const satir = await onDenetimOku(veri.slug);
  const durma = ilOnDenetimHatasi(satir, veri.slug, istenen.length, { kuru });
  if (durma) throw new IlKapiHatasi(durma);
  const yalnizKimlik = kuru && satir?.yayinda === true;
  let tumKonumlar = new Map();
  if (istenen.length) tumKonumlar = (await googleKonumlariAl(googleFn, istenen)).konumlar;
  // Yalnız OSM'siz satırların konumu yazılır (OSM'li satır konumunu OSM'den alır; `ilYuklemeVerisi` de öyle).
  const googleKonumlari = kuru ? new Map() : new Map(googleIdler.filter((id) => tumKonumlar.has(id)).map((id) => [id, tumKonumlar.get(id)]));
  const googleHata = kuru ? 0 : googleIdler.length - googleKonumlari.size;
  // #1442 KK2: kimliği şüpheli satır olan liste yüklenmez (kuru=false'ta da); logda yalnız sıra kodu, place_id ve ~metre.
  const kimlik = ilKimlikDenetle(veri, osmKonumlari, tumKonumlar);
  const kimlikUyarilari = ilLogSuzgeci(kimlik.uyarilar, veri);
  bildir('warning', `UYARI (${kimlik.uyarilar.length}) · il ${veri.slug} · kimlik`, kimlikUyarilari);
  const kimlikDurma = ilKimlikKapisi(kimlik, { kuru });
  if (kimlikDurma) {
    bildir('error', `HATA (${kimlik.supheli.length}) · il ${veri.slug} · kimlik şüpheli`, ilLogSuzgeci(kimlik.supheli, veri));
    throw new IlKapiHatasi(kimlikDurma);
  }
  return { yalnizKimlik, istenen, googleIdler, googleKonumlari, googleHata, kimlik, kimlikUyarilari };
}

/**
 * #1460 inceleme 2: `il` adımının yazım kapısı. `ilKimlikAdimi` sonucu `yalnizKimlik` ise (yayındaki liste, kuru) yazan çağrı
 * (`yukle`: yetim okuma + `icerik_il_taslak_yukle`) HİÇ yapılmaz; kuru kimlik denetiminin satırları bildirilir. Değilse `yukle`
 * bir kez çağrılır. Bağımlılıklar dışarıdan verilir (testte sahte, hat'ta gerçek).
 * Döner `{ yazildi: false, satir }` ya da `{ yazildi: true, sonuc }`.
 */
export async function ilYazimAdimi({ adim, slug, kimlikSatiri, yukle, bildir = () => {} }) {
  if (adim.yalnizKimlik) {
    const satir = [
      `KURU (yalnız kimlik): il listesi yayında · il ${slug} · hiçbir şey yazılmadı`,
      kimlikSatiri,
      `Google: ${adim.istenen.length} istek (Essentials, yalnız konum; kimlik denetimi)`,
    ];
    bildir('notice', `Kuru kimlik denetimi · ${slug}`, satir);
    return { yazildi: false, satir };
  }
  return { yazildi: true, sonuc: await yukle() };
}

/** Özet satırı için kategori dağılımı ("doga 11 · yemek 8 …"), kategori listesi sırasıyla. */
export function kategoriDagilimi(veri) {
  const say = new Map();
  for (const o of veri.oneriler ?? []) say.set(o.kategori, (say.get(o.kategori) ?? 0) + 1);
  return IL_KATEGORILERI.filter((k) => say.has(k)).map((k) => `${k} ${say.get(k)}`).join(' · ');
}

/**
 * #401 KK7: şehrin il önerileri dosyası (icerik/iller/<şehir slug>.json). Döner `{ slug, il }`; dosya yoksa ya da okunamıyorsa
 * `il: null` (doğrulayıcı "il listesi bulunamadı" UYARISI verir). Slug geçersizse `{ slug: null, il: null }`.
 */
export async function ilListesiOku(plan, oku = (yol) => readFile(yol, 'utf8')) {
  const slug = plan?.sehir?.slug ?? plan?.sehir?.yeni?.slug;
  if (typeof slug !== 'string' || !/^[a-z0-9-]{2,60}$/.test(slug)) return { slug: null, il: null };
  try {
    return { slug, il: JSON.parse(await oku(`icerik/iller/${slug}.json`)) };
  } catch {
    return { slug, il: null };
  }
}
