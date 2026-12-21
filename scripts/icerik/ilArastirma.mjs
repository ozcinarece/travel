// #1574 B3b (#1592 kararı A): BO araştırma kuyruğunu saatlik editör oturumu işler. `icerik.yml` › `il-arastirma`
// işleminin saf parçaları: istek ayrıştırma, araştırma dosyasının (icerik/arastirma/<il>.json) doğrulayıcısı ve yazım verisi.
// Yönerge: docs/07-icerik-hatti.md › "BO araştırma kuyruğu". Hata satırlarında yalnız sıra ve alan adı (loglar herkese açık).
import { amacHatasi, OSM_ID, SEHIR_SLUG } from './dogrula.mjs';
import { GOOGLE_PLACE_ID, IL_KATEGORILERI, NEDEN_EN_COK } from './il.mjs';

export const ARASTIRMA_ISLERI = ['al', 'adim', 'bitir', 'yaz'];
export const ARASTIRMA_HATALARI = ['yarida', 'kaynak', 'konum', 'yukleme', 'bilinmiyor'];
/** Veritabanı `icerik_il_arastirma_yaz` sınırlarıyla aynı. */
export const YER_EN_COK = 80;
export const ILGI_EN_COK = 12;
export const ILGI_YER_EN_COK = 40;
export const ONCELIKLER = ['mutlaka', 'tercihen', 'yer_kalirsa'];
/** `il_tanitim_alanlari()` eksi `one_cikan` (öne çıkanı Ece seçer). */
export const TANITIM_ALANLARI = ['tema', 'ideal_sure', 'bolge', 'havalimani', 'iyi_aylar', 'mevsim_notu'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const KAYNAK = /^https:\/\/\S+$/;

const UST_ALANLAR = new Set(['il_slug', 'yerler', 'tanitim', 'ilgi_alanlari']);
const YER_ALANLARI = new Set(['ad', 'kategori', 'amaclar', 'ilce', 'neden', 'osm', 'place_id']);
const GOOGLE_ALANLARI = new Set(['lat', 'lng', 'konum', 'location', 'puan', 'rating', 'puan_sayisi', 'userRatingCount', 'yorum', 'yorumlar', 'reviews', 'adres', 'address', 'saatler', 'openingHours', 'foto', 'fotograf', 'photos', 'primary_type']);

const tamSayi = (v, en = 0, ust = 32767) => Number.isInteger(v) && v >= en && v <= ust;

/** `istek` girdisini ayrıştırır: { is, … } ya da hata metni fırlatır (Error). */
export function arastirmaIstegi(istek) {
  if (!istek || typeof istek !== 'object' || !ARASTIRMA_ISLERI.includes(istek.is)) {
    throw new Error(`istek.is: ${ARASTIRMA_ISLERI.join(' | ')}`);
  }
  if (istek.is === 'al') return { is: 'al' };
  if (typeof istek.istek_id !== 'string' || !UUID.test(istek.istek_id)) throw new Error('istek.istek_id gerekli (uuid)');
  if (istek.is === 'adim') {
    if (!tamSayi(istek.adim, 2, 6)) throw new Error('istek.adim: 2–6');
    for (const k of ['sayac', 'toplam', 'aday']) {
      if (istek[k] != null && !tamSayi(istek[k], 0, k === 'aday' ? 500 : 32767)) throw new Error(`istek.${k}: 0 ya da büyük tam sayı`);
    }
    if (istek.sayac != null && istek.toplam != null && istek.sayac > istek.toplam) throw new Error('istek.sayac toplamı geçemez');
    return { is: 'adim', istek_id: istek.istek_id, adim: istek.adim, sayac: istek.sayac ?? null, toplam: istek.toplam ?? null, aday: istek.aday ?? null };
  }
  if (istek.is === 'bitir') {
    if (!['bitti', 'hata'].includes(istek.durum)) throw new Error('istek.durum: bitti | hata');
    if (istek.hata != null && !ARASTIRMA_HATALARI.includes(istek.hata)) throw new Error(`istek.hata: ${ARASTIRMA_HATALARI.join(' | ')}`);
    return { is: 'bitir', istek_id: istek.istek_id, durum: istek.durum, hata: istek.durum === 'hata' ? (istek.hata ?? 'bilinmiyor') : null };
  }
  return { is: 'yaz', istek_id: istek.istek_id };
}

/** SQL çağrısı (değerler doğrulanmış: uuid, tam sayı, sabit liste). */
export function arastirmaCagrisi(i) {
  const n = (v) => (v == null ? 'null' : `${v}::smallint`);
  if (i.is === 'al') return 'public.icerik_il_arastirma_al()';
  if (i.is === 'adim') return `public.icerik_il_arastirma_ilerleme('${i.istek_id}'::uuid, ${n(i.adim)}, ${n(i.sayac)}, ${n(i.toplam)}, ${n(i.aday)})`;
  if (i.is === 'bitir') return `public.icerik_il_arastirma_bitir('${i.istek_id}'::uuid, '${i.durum}', ${i.hata ? `'${i.hata}'` : 'null'})`;
  throw new Error('yaz çağrısı arastirmaYazimCagrisi ile');
}

function alanDenetle(nesne, izinli, yer, hatalar) {
  for (const k of Object.keys(nesne)) {
    if (izinli.has(k)) continue;
    hatalar.push(GOOGLE_ALANLARI.has(k) ? `${yer}${k}: araştırma dosyasında Google verisi olmaz` : `${yer}${k}: bilinmeyen alan`);
  }
}

const metin = (v, en, ust) => typeof v === 'string' && v.trim().length >= en && v.trim().length <= ust;

function tanitimDegeriHatasi(alan, d) {
  switch (alan) {
    case 'tema':
      return Array.isArray(d) && d.length >= 1 && d.length <= 6 && d.every((e) => metin(e, 1, 40)) ? null : '1–6 etiket (≤ 40)';
    case 'ideal_sure':
      return d && typeof d === 'object' && !Array.isArray(d) && tamSayi(d.gun, 1, 14) && Object.keys(d).every((k) => k === 'gun' || k === 'not')
        && (d.not == null || (typeof d.not === 'string' && d.not.length <= 120)) ? null : '{gun: 1–14, not?: ≤ 120}';
    case 'bolge':
      return metin(d, 1, 120) ? null : '1–120 karakter';
    case 'havalimani':
      return metin(d, 1, 160) ? null : '1–160 karakter';
    case 'mevsim_notu':
      return metin(d, 1, 200) ? null : '1–200 karakter';
    case 'iyi_aylar':
      return Array.isArray(d) && d.length === 12 && d.every((e) => ['kis', 'ilkbahar', 'sonbahar', 'yok'].includes(e)) ? null : '12 ay: kis | ilkbahar | sonbahar | yok';
    default:
      return 'bilinmeyen alan';
  }
}

const yerAnahtari = (y) => (typeof y.osm === 'string' ? `osm:${y.osm}` : `pid:${y.place_id}`);

/** Araştırma dosyası: { hatalar }. `dosyaSlug`: dosya adı; alınan isteğin iliyle aynı olmalı (çağıran denetler). */
export function arastirmaDosyasiDenetle(veri, { dosyaSlug } = {}) {
  const hatalar = [];
  if (!veri || typeof veri !== 'object' || Array.isArray(veri)) return { hatalar: ['dosya bir JSON nesnesi olmalı'] };
  alanDenetle(veri, UST_ALANLAR, '', hatalar);
  if (typeof veri.il_slug !== 'string' || !SEHIR_SLUG.test(veri.il_slug)) hatalar.push('il_slug: küçük harf, rakam ve tire (2–60)');
  else if (dosyaSlug && dosyaSlug !== veri.il_slug) hatalar.push('il_slug: dosya adıyla aynı olmalı');

  const yerler = veri.yerler ?? [];
  const anahtarlar = new Set();
  if (!Array.isArray(yerler)) hatalar.push('yerler: dizi olmalı');
  else {
    if (yerler.length > YER_EN_COK) hatalar.push(`yerler: en çok ${YER_EN_COK} (${yerler.length})`);
    yerler.forEach((y, i) => {
      const yer = `yerler[${i}].`;
      if (!y || typeof y !== 'object' || Array.isArray(y)) return hatalar.push(`yerler[${i}]: nesne olmalı`);
      alanDenetle(y, YER_ALANLARI, yer, hatalar);
      if (!metin(y.ad, 1, 120)) hatalar.push(`${yer}ad: 1–120 karakter`);
      if (!IL_KATEGORILERI.includes(y.kategori)) hatalar.push(`${yer}kategori: ${IL_KATEGORILERI.join(', ')}`);
      const amac = amacHatasi(y.amaclar);
      if (amac) hatalar.push(`${yer}amaclar: ${amac}`);
      if (y.ilce != null && !metin(y.ilce, 1, 60)) hatalar.push(`${yer}ilce: 1–60 karakter`);
      if (y.neden != null && (typeof y.neden !== 'string' || y.neden.length > NEDEN_EN_COK)) hatalar.push(`${yer}neden: en çok ${NEDEN_EN_COK} karakter`);
      if (y.osm != null && (typeof y.osm !== 'string' || !OSM_ID.test(y.osm))) hatalar.push(`${yer}osm: node|way|relation/<sayı>`);
      if (y.place_id != null && (typeof y.place_id !== 'string' || !GOOGLE_PLACE_ID.test(y.place_id))) hatalar.push(`${yer}place_id: biçim`);
      if (y.osm == null && y.place_id == null) hatalar.push(`${yer}: osm ya da place_id gerekli`);
      const a = yerAnahtari(y);
      if (anahtarlar.has(a)) hatalar.push(`${yer}: aynı yer iki kez`);
      anahtarlar.add(a);
    });
  }

  const tanitim = veri.tanitim ?? {};
  if (!tanitim || typeof tanitim !== 'object' || Array.isArray(tanitim)) hatalar.push('tanitim: nesne olmalı');
  else {
    for (const [alan, v] of Object.entries(tanitim)) {
      const yer = `tanitim.${alan}`;
      if (!TANITIM_ALANLARI.includes(alan)) {
        hatalar.push(alan === 'one_cikan' ? `${yer}: öne çıkanları Ece seçer, araştırmadan gelmez` : `${yer}: bilinmeyen alan`);
        continue;
      }
      if (!v || typeof v !== 'object' || Array.isArray(v) || !('deger' in v) || Object.keys(v).some((k) => k !== 'deger' && k !== 'kaynaklar')) {
        hatalar.push(`${yer}: {deger, kaynaklar}`);
        continue;
      }
      const h = tanitimDegeriHatasi(alan, v.deger);
      if (h) hatalar.push(`${yer}.deger: ${h}`);
      const k = v.kaynaklar ?? [];
      if (!Array.isArray(k) || k.length > 10 || !k.every((u) => typeof u === 'string' && u.length <= 500 && KAYNAK.test(u))) {
        hatalar.push(`${yer}.kaynaklar: en çok 10 https bağlantısı (metin kopyalanmaz)`);
      }
    }
  }

  const ilgi = veri.ilgi_alanlari ?? [];
  if (!Array.isArray(ilgi)) hatalar.push('ilgi_alanlari: dizi olmalı');
  else {
    if (ilgi.length > ILGI_EN_COK) hatalar.push(`ilgi_alanlari: en çok ${ILGI_EN_COK}`);
    const adlar = new Set();
    ilgi.forEach((a, i) => {
      const yer = `ilgi_alanlari[${i}].`;
      if (!a || typeof a !== 'object' || Array.isArray(a)) return hatalar.push(`ilgi_alanlari[${i}]: nesne olmalı`);
      alanDenetle(a, new Set(['ad', 'aciklama', 'yerler']), yer, hatalar);
      if (!metin(a.ad, 1, 40)) hatalar.push(`${yer}ad: 1–40 karakter`);
      else if (adlar.has(a.ad.trim().toLocaleLowerCase('tr-TR'))) hatalar.push(`${yer}ad: aynı ad iki kez`);
      else adlar.add(a.ad.trim().toLocaleLowerCase('tr-TR'));
      if (a.aciklama != null && !metin(a.aciklama, 1, 80)) hatalar.push(`${yer}aciklama: 1–80 karakter`);
      const y = a.yerler ?? [];
      if (!Array.isArray(y) || y.length > ILGI_YER_EN_COK) return hatalar.push(`${yer}yerler: en çok ${ILGI_YER_EN_COK}`);
      y.forEach((e, j) => {
        const yy = `${yer}yerler[${j}].`;
        if (!e || typeof e !== 'object' || Array.isArray(e)) return hatalar.push(`${yy}: nesne olmalı`);
        alanDenetle(e, new Set(['osm', 'place_id', 'oncelik']), yy, hatalar);
        if (!ONCELIKLER.includes(e.oncelik)) hatalar.push(`${yy}oncelik: ${ONCELIKLER.join(' | ')}`);
        if (e.osm == null && e.place_id == null) hatalar.push(`${yy}: osm ya da place_id gerekli`);
        if (e.osm != null && (typeof e.osm !== 'string' || !OSM_ID.test(e.osm))) hatalar.push(`${yy}osm: node|way|relation/<sayı>`);
        if (e.place_id != null && (typeof e.place_id !== 'string' || !GOOGLE_PLACE_ID.test(e.place_id))) hatalar.push(`${yy}place_id: biçim`);
      });
    });
  }
  return { hatalar };
}

/** Okunacak OSM kimlikleri (konum yalnız OSM'den; Google'a gidilmez). */
export const arastirmaOsmIdleri = (veri) => [...new Set((veri.yerler ?? []).map((y) => y.osm).filter((x) => typeof x === 'string'))];

/** Veritabanına giden veri: OSM'si okunan yerin konumu (merkez) eklenir; okunamayan yer konumsuz gider (BO'da işaretli). */
export function arastirmaYazimVerisi(veri, osmKonumlari = new Map()) {
  const yerler = (veri.yerler ?? []).map((y) => {
    const k = typeof y.osm === 'string' ? osmKonumlari.get(y.osm) : undefined;
    return k ? { ...y, lat: k.lat, lng: k.lng } : { ...y };
  });
  const cikti = {};
  if (yerler.length) cikti.yerler = yerler;
  if (veri.tanitim && Object.keys(veri.tanitim).length) cikti.tanitim = veri.tanitim;
  if (veri.ilgi_alanlari?.length) cikti.ilgi_alanlari = veri.ilgi_alanlari;
  return cikti;
}

/** Yazım sonucunun duyuru satırı (yalnız sayı). */
export function arastirmaYazimSatiri(r, { kuru }) {
  return [
    `${kuru ? 'KURU: denetimler geçti, hiçbir şey yazılmadı' : 'YAZILDI (taslak)'} · il ${r.il_slug}`,
    `yer: ${r.yer_yeni} yeni (Yeni durumunda) · ${r.yer_korunan} zaten listede, dokunulmadı · ${r.yer_konumsuz} konumsuz`,
    `tanıtım: ${r.tanitim} alan taslak · ilgi alanı: ${r.ilgi_yeni} yeni (bekliyor) · ${r.ilgi_korunan} zaten var · ${r.ilgi_yer} yer eşlendi · ${r.ilgi_eslesmeyen} eşlenemedi`,
  ];
}
