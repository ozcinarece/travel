// İçerik hattı (docs/07): plan dosyası doğrulayıcısı — saf işlevler (jest: scripts/icerik/__tests__).
// HATA yüklemeyi durdurur, UYARI rapora girer. İletiler herkese açık loga düşer: durak adı, koordinat, saat gibi Google
// verisi YAZILMAZ; duraklar "g2.d3" (2. gün 3. durak) ve place_id ile anılır.
import { kapakDenetle } from './kapak.mjs';
import { kapakOnerileriDenetle } from './kapakOneri.mjs';

export const SINIR = {
  baslik: 50,
  ozet: 70,
  gunBaslik: 30,
  durakAd: 120,
  yazarAd: 80,
  sureEnAz: 15,
  sureEnCok: 480,
  gunEnAz: 1,
  gunEnCok: 30,
  durakAz: 4,
  durakCok: 7,
  gunDk: 480,
  gecisDk: 25,
  // Gezi yazısında durak başına 1–3 cümle; ayrıntı mekan rehberinde (docs/07).
  kelimeAz: 350,
  kelimeCok: 900,
  rehberAz: 150,
  rehberCok: 300,
  rehberKarakter: 8000,
};

export const SLUG = /^[a-z0-9-]{2,80}$/;
export const SEHIR_SLUG = /^[a-z0-9-]{2,60}$/;
export const PLACE_ID = /^[A-Za-z0-9_-]{10,255}$/;
/**
 * #300 amaç etiketleri (ilk sürüm, sözlük #201 docs/09 §4.12). Veritabanındaki `public.amac_listesi()` ile aynı olmalı;
 * listeyi değiştirmek yeni migration ister.
 */
export const AMACLAR = ['kultur_tarih', 'lezzet', 'doga', 'yavas', 'gece', 'cocuklu'];

/** `amaclar` alanı: yoksa ya da null ise sorun yok; varsa listeden, tekrarsız bir dizi olmalı. HATA metni ya da null. */
export function amacHatasi(amaclar) {
  if (amaclar === undefined || amaclar === null) return null;
  if (!Array.isArray(amaclar)) return `amaclar bir dizi olmalı (${AMACLAR.join(', ')})`;
  const yabanci = amaclar.filter((a) => typeof a !== 'string' || !AMACLAR.includes(a));
  if (yabanci.length) return `amaclar listede olmayan değer içeriyor; geçerli: ${AMACLAR.join(', ')}`;
  if (new Set(amaclar).size !== amaclar.length) return 'amaclar aynı değeri iki kez içeriyor';
  return null;
}

/** #311 KK1: durağın `gelis` alanı — önceki duraktan bu durağa yürüyerek mi, araçla mı. */
export const GELISLER = ['yuru', 'arac'];

/** OSM nesne kimliği (#205 KK2): `osm` işleminin aday listesindeki `osm` alanı. */
export const OSM_ID = /^(node|way|relation)\/[0-9]{1,19}$/;
/** #205: OSM adayı ile Google yeri aynı mekan sayılırken konumlar arası en çok mesafe (KK3 eşleşme kuralı ile aynı). Nokta (`node`) nesnelerinde. */
export const OSM_ESLESME_M = 150;
/**
 * #424 KK-ek1: alan (`way` / `relation`) nesnelerinde Google noktası alanın içindeyse ya da sınırına en çok bu kadar yakınsa
 * eşleşir (merkeze göre değil; göl, vadi, ören yeri gibi büyük alanların merkezi Google noktasından doğal olarak uzak düşer).
 * Alan, Overpass'ın aynı sorguda verdiği sınır kutusudur (`out … bb`, KK-ek2). Ad yine uymalı.
 */
export const OSM_ALAN_ESLESME_M = 500;
/**
 * #733: veritabanı (`icerik_konum_osm_esle`) alan eşleşmesinde sınır kutusunun köşegenini en çok bu kadar kabul eder; daha
 * büyük kutuyla (ya da kutusuz) gelen way/relation isteği reddedilir. Hat böyle eşleşmeleri göndermez, elle listesine koyar.
 */
export const OSM_ALAN_KUTU_EN_COK_M = 5000;

/** Overpass öğesinin sınır kutusu `[güney, batı, kuzey, doğu]` (`bounds`, `out bb`); yoksa ya da bozuksa null. */
export function osmSinir(e) {
  const b = e?.bounds;
  const s = b ? [b.minlat, b.minlon, b.maxlat, b.maxlon] : null;
  return s && s.every((x) => typeof x === 'number' && Number.isFinite(x)) && s[0] <= s[2] && s[1] <= s[3] ? s : null;
}

/**
 * Overpass öğesinin konumu: node'da kendisi; way/relation'da `center` ya da sınır kutusunun ortası (Overpass'ın `center`'ı da
 * sınır kutusunun ortasıdır). Alanda `sinir` da döner. Konum yoksa null.
 */
export function osmOgeKonumu(e) {
  const sinir = e?.type === 'node' ? null : osmSinir(e);
  const lat = e?.lat ?? e?.center?.lat ?? (sinir ? (sinir[0] + sinir[2]) / 2 : undefined);
  const lng = e?.lon ?? e?.center?.lon ?? (sinir ? (sinir[1] + sinir[3]) / 2 : undefined);
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  return sinir ? { lat, lng, sinir } : { lat, lng };
}

/**
 * #424 KK-ek1: Google noktası ile OSM nesnesi arasındaki eşleşme mesafesi ve sınırı. Alanda (`way`/`relation` ve `sinir`
 * varsa) nokta kutunun içindeyse 0, dışındaysa kutunun en yakın kenarına uzaklık; sınır `OSM_ALAN_ESLESME_M`. Node'da ya da
 * sınırı okunamamış alanda merkeze uzaklık; sınır `OSM_ESLESME_M`. `{ m, enCok, alan, uyar }`.
 */
export function osmUzaklik(nokta, osm) {
  const alan = typeof osm?.osm === 'string' && !osm.osm.startsWith('node/') && Array.isArray(osm.sinir);
  if (!alan) {
    const m = mesafeM(nokta, osm);
    return { m, enCok: OSM_ESLESME_M, alan: false, uyar: m <= OSM_ESLESME_M };
  }
  const [g, b, k, d] = osm.sinir;
  const en = { lat: Math.min(Math.max(nokta.lat, g), k), lng: Math.min(Math.max(nokta.lng, b), d) };
  const m = en.lat === nokta.lat && en.lng === nokta.lng ? 0 : mesafeM(nokta, en);
  return { m, enCok: OSM_ALAN_ESLESME_M, alan: true, uyar: m <= OSM_ALAN_ESLESME_M };
}

/** Plan dosyasına girmemesi gereken Google alanları (PRD §7: koordinat, puan, adres, saat, yorum). */
const YASAK_ALANLAR = new Set(['lat', 'lng', 'konum', 'location', 'puan', 'rating', 'puan_sayisi', 'userRatingCount', 'yorum', 'yorumlar', 'reviews', 'adres', 'address', 'saatler', 'periyotlar', 'openingHours']);

/** src/lib/kategori.ts VARSAYILAN_DAKIKA ile aynı (listede olmayan tip 45). */
export const VARSAYILAN_DAKIKA = {
  museum: 90,
  art_gallery: 60,
  tourist_attraction: 60,
  historical_landmark: 45,
  church: 30,
  place_of_worship: 30,
  park: 45,
  viewpoint: 20,
  scenic_point: 20,
  restaurant: 75,
  // #440: lokanta (self servis) restoran kadar.
  cafeteria: 75,
  cafe: 30,
  coffee_shop: 30,
  bar: 90,
  bakery: 20,
  shopping_mall: 90,
  market: 45,
  zoo: 120,
  aquarium: 120,
  amusement_park: 240,
};
export const varsayilanDakika = (tip) => (tip && VARSAYILAN_DAKIKA[tip]) || 45;

const KLISELER = ['muhteşem', 'büyüleyici', 'eşsiz', 'mutlaka görülmeli', 'saklı cennet', 'masalsı', 'nefes kesen'];

const HARF = { ş: 's', ı: 'i', ğ: 'g', ü: 'u', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u' };

/** Başlıktan slug: küçük harf, Türkçe harfler sade, yalnız harf/rakam/tire, en çok 80. */
export function slugUret(metin) {
  return (metin ?? '')
    .toLocaleLowerCase('tr')
    .replace(/['’]/g, '')
    .replace(/[şığüöçâîû]/g, (h) => HARF[h])
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');
}

const MEKAN_IZI = /\[([^\]\n]+)\]\(mekan:([A-Za-z0-9_-]{10,255})\)|^::mekan\[([A-Za-z0-9_-]{10,255})\][ \t]*$/gm;

/** Yazıdaki mekanlar, yazı sırasıyla (BO'nun mekanBaglari kuralı): satır içi = satir, `::mekan[id]` = kart. */
export function mekanIzleri(md) {
  return [...(md ?? '').matchAll(MEKAN_IZI)].map((m) => (m[3] ? { place_id: m[3], bicim: 'kart' } : { place_id: m[2], bicim: 'satir', ad: m[1].trim() }));
}

export function kelimeSayisi(md) {
  const sade = (md ?? '')
    .replace(/^::mekan\[[^\]]*\]\s*$/gm, '')
    .replace(/\]\(mekan:[^)]*\)/g, ']')
    .replace(/[#>*[\]_-]/g, ' ');
  return sade.split(/\s+/).filter((k) => /[\p{L}\p{N}]/u.test(k)).length;
}

/**
 * src/lib/markdown.ts'in çizmediği ya da bu hatta yasak sözdizimi (HATA). Satır numarası 1'den başlar; metin alıntılanmaz.
 */
export function markdownHatalari(md) {
  const hatalar = [];
  const satirlar = (md ?? '').replace(/\r\n?/g, '\n').split('\n');
  satirlar.forEach((ham, i) => {
    const n = i + 1;
    const satir = ham.trimEnd();
    if (!satir.trim()) return;
    const yer = `yazi_md ${n}. satır`;
    if (/^#\s/.test(satir) || /^#$/.test(satir)) hatalar.push(`${yer}: tek diyezli başlık; ara başlık için "## " kullan`);
    else if (/^#{3,}/.test(satir)) hatalar.push(`${yer}: "###" ve daha küçük başlık yok; yalnız "## "`);
    else if (/^#[^#\s]/.test(satir)) hatalar.push(`${yer}: başlık işaretinden sonra boşluk yok`);
    if (/^\s*\|.*\|\s*$/.test(satir) || /^\s*\|?\s*:?-{3,}:?\s*\|/.test(satir)) hatalar.push(`${yer}: tablo desteklenmiyor`);
    if (/^\s*\d+[.)]\s/.test(satir)) hatalar.push(`${yer}: numaralı liste desteklenmiyor; "- " kullan`);
    if (/^\s+[-*+]\s/.test(ham)) hatalar.push(`${yer}: iç içe liste desteklenmiyor`);
    else if (/^[*+]\s/.test(satir)) hatalar.push(`${yer}: madde için "- " kullan`);
    if (/https?:\/\/|www\./i.test(satir)) hatalar.push(`${yer}: dış bağlantı (http/https) kullanılmaz`);
    if (/!\[/.test(satir) || /foto:/i.test(satir)) hatalar.push(`${yer}: görsel / foto: sözdizimi kullanılmaz; fotoğrafları Ece BO'dan ekler`);
    if (/^::/.test(satir.trim()) && !/^::mekan\[[A-Za-z0-9_-]{10,255}\]$/.test(satir.trim())) hatalar.push(`${yer}: geçersiz kart satırı; biçim "::mekan[<place_id>]"`);
    // Mekan bağlantısı ve kartı dışındaki köşeli parantez: unutulmuş not, "[doğrula]", kaynak notu, başka bağlantı.
    const parantezsiz = satir.replace(/\[[^\]\n]+\]\(mekan:[A-Za-z0-9_-]{10,255}\)/g, '').replace(/^::mekan\[[A-Za-z0-9_-]{10,255}\]$/, '');
    if (/\]\(/.test(parantezsiz)) hatalar.push(`${yer}: yalnız mekan bağlantısı kullanılır: [ad](mekan:<place_id>)`);
    else if (/[[\]]/.test(parantezsiz)) hatalar.push(`${yer}: köşeli parantezli not kalmış (ör. [doğrula], kaynak notu)`);
    if (/\b(TODO|TBD|XXX)\b|kaynak:/i.test(satir)) hatalar.push(`${yer}: not ya da kaynak işareti kalmış`);
    // Kalın/italik: geçerli tek katmanlı aralıklar çıkarılınca yıldız kalmamalı (iç içe ya da kapanmamış biçim).
    const govde = satir.replace(/^[-*+]\s/, '');
    const bicimsiz = govde.replace(/\*\*[^*\n]+\*\*/g, '').replace(/\*[^*\s][^*\n]*\*/g, '');
    if (/\*\*\*/.test(govde) || /\*/.test(bicimsiz)) hatalar.push(`${yer}: iç içe ya da kapanmamış kalın/italik`);
  });
  return hatalar;
}

const durakKodu = (g, d) => `g${g + 1}.d${d + 1}`;

function yasakAlanlar(nesne, yol, hatalar) {
  if (!nesne || typeof nesne !== 'object') return;
  for (const [k, v] of Object.entries(nesne)) {
    const alt = Array.isArray(nesne) ? `${yol}[${k}]` : yol ? `${yol}.${k}` : k;
    if (!Array.isArray(nesne) && YASAK_ALANLAR.has(k)) {
      hatalar.push(`${alt}: plan dosyasında Google verisi (koordinat, puan, adres, saat, yorum) olmaz; yükleme anında alınır`);
    }
    if (v && typeof v === 'object') yasakAlanlar(v, alt, hatalar);
  }
}

function yayinVar(nesne) {
  if (!nesne || typeof nesne !== 'object') return false;
  return Object.entries(nesne).some(([k, v]) => ((k === 'yayin' || k === 'yayin_at') && v !== false && v !== null) || (v && typeof v === 'object' && yayinVar(v)));
}

const uzunluk = (s) => [...(s ?? '')].length;

export const REHBER_DOSYA = /^[a-z0-9-]{2,80}$/;
const FIYAT_SAAT = /\d\s?(TL|₺)|₺\s?\d|\b([01]?\d|2[0-3])[:.][0-5]\d\b/;

/**
 * Mekan rehberi (yerler.rehber_md): 150–300 kelime; tek bir ">" İPUCU (100 m yaklaşınca bildirimde gösterilir); fiyat ve
 * açılış saati yok. Sözdizimi gezi yazısıyla aynı kurallarla denetlenir.
 */
export function rehberDenetle(md) {
  const hatalar = [];
  const uyarilar = [];
  const metin = (md ?? '').replace(/\r\n?/g, '\n').trim();
  if (!metin) return { hatalar: ['boş'], uyarilar };
  if (uzunluk(metin) > SINIR.rehberKarakter) hatalar.push(`${uzunluk(metin)} karakter (en çok ${SINIR.rehberKarakter})`);
  hatalar.push(...markdownHatalari(metin).map((h) => h.replace(/^yazi_md /, '')));
  // Ardışık ">" satırları tek ipucudur.
  const ipucu = metin.split(/\n\s*\n/).filter((p) => p.split('\n').some((l) => /^>/.test(l))).length;
  if (ipucu !== 1) hatalar.push(`tek bir ">" İPUCU olmalı (gelen ${ipucu})`);
  if (/^::mekan\[/m.test(metin)) hatalar.push('mekan kartı (::mekan) rehberde kullanılmaz');
  const kelime = kelimeSayisi(metin);
  if (kelime < SINIR.rehberAz || kelime > SINIR.rehberCok) uyarilar.push(`${kelime} kelime (önerilen ${SINIR.rehberAz}–${SINIR.rehberCok})`);
  if (FIYAT_SAAT.test(metin)) uyarilar.push('fiyat ya da saat geçiyor; yazma (kapalı gün yazılabilir)');
  const kucuk = metin.toLocaleLowerCase('tr');
  for (const k of KLISELER) if (kucuk.includes(k)) uyarilar.push(`klişe "${k}"`);
  return { hatalar, uyarilar };
}

/** #401 KK7: gezinin il listesinin kaç ilk yerine bakılır. */
export const IL_ILK = 5;

/**
 * #401 KK7: bir gezinin durakları il listesinin (`icerik/iller/<il>.json`) ilk 5'inden (`sira` 1–5) hiçbirini içermiyorsa
 * UYARI; gerekçe `notlar.il_ilk5`'te istenir (doluysa uyarı yok). Eşleşme `place_id` ya da `osm` ile. `slug` verilip il dosyası
 * bulunamadıysa (ilçe slug'lı gezi: safranbolu, sapanca …) bu da UYARI — denetim sessizce atlanmaz. İletide yer adı yazılmaz
 * (loglar herkese açık).
 */
export function ilIlk5Denetle(plan, il, slug = null) {
  if (!il) return slug ? [`il listesi bulunamadı (${slug}); ilk ${IL_ILK} denetimi yapılmadı`] : [];
  const liste = Array.isArray(il?.oneriler) ? il.oneriler : [];
  const ilk = liste
    .filter((o) => o && Number.isInteger(o.sira))
    .sort((a, b) => a.sira - b.sira)
    .slice(0, IL_ILK);
  if (ilk.length === 0) return [];
  const gerekce = plan?.notlar?.il_ilk5;
  if (typeof gerekce === 'string' && gerekce.trim()) return [];
  const idler = new Set();
  const osmler = new Set();
  for (const gun of Array.isArray(plan?.gunler) ? plan.gunler : []) {
    for (const d of Array.isArray(gun?.duraklar) ? gun.duraklar : []) {
      if (d?.place_id) idler.add(d.place_id);
      if (d?.osm) osmler.add(d.osm);
    }
  }
  const varMi = ilk.some((o) => (o.place_id && idler.has(o.place_id)) || (o.osm && osmler.has(o.osm)));
  if (varMi) return [];
  return [`il listesi (${il.slug ?? '?'}): duraklar ilk ${IL_ILK} yerden hiçbirini içermiyor; gerekçeyi notlar.il_ilk5'e yaz`];
}

/**
 * Plan dosyasının durağan denetimi (Google verisi gerekmeden).
 * `bilinenIdler`: araştırmada bulunan place_id'ler (yazıda durak dışı mekan anılırsa); `plan.ek_mekanlar` da sayılır.
 * `rehberler`: durak.rehber → mekan rehberi metni (icerik/yerler/<şehir>/<rehber>.md; hat okur).
 * `il`: şehrin il önerileri dosyası (icerik/iller/<şehir slug>.json; hat okur, yoksa null) — #401 KK7 ilk 5 uyarısı.
 * `ilSlug`: hattın aradığı il dosyasının slug'ı; verilip `il` yoksa "il listesi bulunamadı" UYARISI.
 */
export function planDenetle(plan, { bilinenIdler = [], rehberler = new Map(), il = null, ilSlug = null } = {}) {
  const hatalar = [];
  const uyarilar = [];
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) return { hatalar: ['plan bir JSON nesnesi olmalı'], uyarilar };
  if (plan.surum !== 1) hatalar.push('surum: 1 olmalı');
  if (yayinVar(plan)) hatalar.push('yayin / yayin_at: plan dosyasında olmaz; yayını Ece BO\'dan yapar');
  yasakAlanlar(plan, '', hatalar);

  // Şehir
  const sehir = plan.sehir;
  if (!sehir || typeof sehir !== 'object') hatalar.push('sehir: {slug} ya da {yeni: {ad, slug, place_id}} gerekli');
  else if (sehir.yeni) {
    if (!SEHIR_SLUG.test(sehir.yeni.slug ?? '')) hatalar.push('sehir.yeni.slug: ^[a-z0-9-]{2,60}$');
    if (!(uzunluk(sehir.yeni.ad?.trim()) >= 1 && uzunluk(sehir.yeni.ad) <= 80)) hatalar.push('sehir.yeni.ad: 1–80 karakter');
    if (!PLACE_ID.test(sehir.yeni.place_id ?? '')) hatalar.push('sehir.yeni.place_id: şehrin koordinatı yüklemede bundan alınır');
  } else if (!SEHIR_SLUG.test(sehir.slug ?? '')) hatalar.push('sehir.slug: ^[a-z0-9-]{2,60}$');

  // #345 KK2: isteğe bağlı Commons kapakları (gezi, şehir, durak); lisans yüklemede Commons'tan okunur.
  hatalar.push(...kapakDenetle(plan));
  // #882 KK1: isteğe bağlı kapak önerileri (gezi ve şehir, en çok 3); lisans beyaz listesi, Google fotoğrafı yok.
  hatalar.push(...kapakOnerileriDenetle(plan));

  // Gezi
  const gezi = plan.gezi ?? {};
  if (!SLUG.test(gezi.slug ?? '')) hatalar.push('gezi.slug: yalnız küçük harf, rakam ve tire; 2–80 karakter');
  if (!gezi.baslik?.trim()) hatalar.push('gezi.baslik: boş');
  else if (uzunluk(gezi.baslik) > SINIR.baslik) hatalar.push(`gezi.baslik: ${uzunluk(gezi.baslik)} karakter (en çok ${SINIR.baslik})`);
  if (!gezi.ozet?.trim()) hatalar.push('gezi.ozet: boş');
  else if (uzunluk(gezi.ozet) > SINIR.ozet) hatalar.push(`gezi.ozet: ${uzunluk(gezi.ozet)} karakter (en çok ${SINIR.ozet})`);
  if (!gezi.yazar_ad?.trim() || uzunluk(gezi.yazar_ad) > SINIR.yazarAd) hatalar.push(`gezi.yazar_ad: 1–${SINIR.yazarAd} karakter`);
  if (!gezi.yazi_md?.trim()) hatalar.push('gezi.yazi_md: boş');
  const geziAmac = amacHatasi(gezi.amaclar);
  if (geziAmac) hatalar.push(`gezi.${geziAmac}`);

  // Günler ve duraklar
  const gunler = Array.isArray(plan.gunler) ? plan.gunler : [];
  if (gunler.length < SINIR.gunEnAz || gunler.length > SINIR.gunEnCok) hatalar.push(`gunler: ${SINIR.gunEnAz}–${SINIR.gunEnCok} gün olmalı (gelen ${gunler.length})`);
  const durakIdleri = new Set();
  const gorulen = new Map();
  gunler.forEach((gun, gi) => {
    const kod = `${gi + 1}. gün`;
    if (!gun?.baslik?.trim()) hatalar.push(`${kod}: başlık boş`);
    else if (uzunluk(gun.baslik) > SINIR.gunBaslik) hatalar.push(`${kod}: başlık ${uzunluk(gun.baslik)} karakter (en çok ${SINIR.gunBaslik})`);
    const duraklar = Array.isArray(gun?.duraklar) ? gun.duraklar : [];
    if (duraklar.length === 0) hatalar.push(`${kod}: en az 1 durak olmalı`);
    else if (duraklar.length < SINIR.durakAz || duraklar.length > SINIR.durakCok) uyarilar.push(`${kod}: ${duraklar.length} durak (önerilen ${SINIR.durakAz}–${SINIR.durakCok})`);
    duraklar.forEach((d, di) => {
      const dk = durakKodu(gi, di);
      // #1536 KK0: OSM kimliği geçerli durakta `place_id: null` olabilir (Google'da doğru yer yok, konum OSM'den). OSM'siz
      // kimliksiz durak hata.
      const kimliksizOsmlu = d?.place_id === null && typeof d?.osm === 'string' && OSM_ID.test(d.osm);
      if (kimliksizOsmlu) {
        uyarilar.push(`${dk}: place_id yok; konum OSM'den (${d.osm})`);
        // #1552 KK2: kimliksiz durak `osm` değeriyle aynı mekan denetimine girer (OSM ve Google kimlik biçimleri çakışmaz).
        if (gorulen.has(d.osm)) uyarilar.push(`${dk}: aynı mekan ${gorulen.get(d.osm)} durağında da var`);
        else gorulen.set(d.osm, dk);
      } else if (!PLACE_ID.test(d?.place_id ?? '')) hatalar.push(`${dk}: place_id geçersiz`);
      else {
        if (gorulen.has(d.place_id)) uyarilar.push(`${dk}: aynı mekan ${gorulen.get(d.place_id)} durağında da var`);
        else gorulen.set(d.place_id, dk);
        durakIdleri.add(d.place_id);
      }
      if (!d?.ad?.trim()) hatalar.push(`${dk}: ad boş`);
      else if (uzunluk(d.ad) > SINIR.durakAd) hatalar.push(`${dk}: ad ${uzunluk(d.ad)} karakter (en çok ${SINIR.durakAd})`);
      if (!Number.isInteger(d?.sure_dk) || d.sure_dk < SINIR.sureEnAz || d.sure_dk > SINIR.sureEnCok) hatalar.push(`${dk}: sure_dk ${SINIR.sureEnAz}–${SINIR.sureEnCok} arası tam sayı olmalı`);
      if (!Array.isArray(d?.kapali_gunler)) hatalar.push(`${dk}: kapali_gunler gerekli (her gün açıksa [])`);
      else if (d.kapali_gunler.some((g) => kapaliGunNo(g) === null)) hatalar.push(`${dk}: kapali_gunler yalnız gün adı (ör. "pazartesi")`);
      // #205 KK2: OSM adayı verilirse konum OSM'den yazılır (süresiz, atıfla); verilmezse Google konumu 30 gün tutulur.
      if (d?.osm === undefined) uyarilar.push(`${dk}: OSM adayı yok (osm); konum Google'dan, 30 günde yenilenmeli`);
      else if (typeof d.osm !== 'string' || !OSM_ID.test(d.osm)) hatalar.push(`${dk}: osm "node/123", "way/45" ya da "relation/6" olmalı`);
      const durakAmac = amacHatasi(d?.amaclar);
      if (durakAmac) hatalar.push(`${dk}: ${durakAmac}`);
      // #311 KK1: önceki duraktan bu durağa gidiş şekli (isteğe bağlı); boşsa uygulama 40 dk eşiğiyle seçer.
      if (d?.gelis !== undefined && d.gelis !== null) {
        if (!GELISLER.includes(d.gelis)) hatalar.push(`${dk}: gelis "yuru" ya da "arac" olmalı`);
        else if (di === 0) uyarilar.push(`${dk}: günün ilk durağında gelis yok sayılır (önceki durak yok)`);
      }
      if (d?.rehber === undefined) uyarilar.push(`${dk}: mekan rehberi yok (rehber)`);
      else if (typeof d.rehber !== 'string' || !REHBER_DOSYA.test(d.rehber)) hatalar.push(`${dk}: rehber dosya adı ^[a-z0-9-]{2,80}$ olmalı`);
      else if (!rehberler.has(d.rehber)) hatalar.push(`${dk}: rehber dosyası bulunamadı (${d.rehber}.md)`);
      else {
        const r = rehberDenetle(rehberler.get(d.rehber));
        hatalar.push(...r.hatalar.map((h) => `${dk} rehber: ${h}`));
        uyarilar.push(...r.uyarilar.map((u) => `${dk} rehber: ${u}`));
      }
    });
  });

  // Yazı
  const md = gezi.yazi_md ?? '';
  hatalar.push(...markdownHatalari(md));
  const ekIdler = new Set((Array.isArray(plan.ek_mekanlar) ? plan.ek_mekanlar : []).map((m) => m?.place_id));
  for (const id of ekIdler) if (!PLACE_ID.test(id ?? '')) hatalar.push('ek_mekanlar: place_id geçersiz');
  const bilinen = new Set([...durakIdleri, ...ekIdler, ...bilinenIdler]);
  const izler = mekanIzleri(md);
  for (const iz of izler) {
    if (!bilinen.has(iz.place_id)) hatalar.push(`yazi_md: ${iz.bicim === 'kart' ? '::mekan' : 'mekan:'} ${iz.place_id} ne durakta ne araştırmada (ek_mekanlar)`);
  }
  const yazidakiler = new Set(izler.filter((i) => i.bicim === 'satir').map((i) => i.place_id));
  gunler.forEach((gun, gi) =>
    (gun?.duraklar ?? []).forEach((d, di) => {
      if (d?.place_id && !yazidakiler.has(d.place_id)) uyarilar.push(`${durakKodu(gi, di)}: yazıda bağlantılı geçmiyor ([ad](mekan:${d.place_id}))`);
    }),
  );
  const kelime = kelimeSayisi(md);
  if (md && (kelime < SINIR.kelimeAz || kelime > SINIR.kelimeCok)) uyarilar.push(`yazi_md: ${kelime} kelime (önerilen ${SINIR.kelimeAz}–${SINIR.kelimeCok})`);
  const gunBasliklari = md.split('\n').filter((s) => /^## \d+\. gün · /.test(s)).length;
  if (gunler.length && gunBasliklari !== gunler.length) uyarilar.push(`yazi_md: ${gunBasliklari} gün başlığı var, plan ${gunler.length} gün ("## N. gün · <başlık>")`);
  if (!/^>/m.test(md)) uyarilar.push('yazi_md: ">" ipucu paragrafı yok');
  // Gün başına 1–2 kart: "## N. gün" bölümlerine göre.
  const bolumler = md.split(/^## /m).slice(1);
  bolumler.forEach((b, i) => {
    const kart = (b.match(/^::mekan\[/gm) ?? []).length;
    if (/^\d+\. gün/.test(b) && (kart < 1 || kart > 2)) uyarilar.push(`yazi_md: ${i + 1}. bölümde ${kart} mekan kartı (gün başına 1–2)`);
  });
  const kucuk = md.toLocaleLowerCase('tr');
  for (const k of KLISELER) if (kucuk.includes(k)) uyarilar.push(`yazi_md: klişe "${k}"`);
  if (/\d\.\d+\s?(sa|km)\b/.test(md)) uyarilar.push('yazi_md: ondalıkta virgül kullan (1,5 sa)');
  uyarilar.push(...ilIlk5Denetle(plan, il, ilSlug));

  return { hatalar, uyarilar };
}

// ---------------------------------------------------------------- yükleme anı denetimleri (Google detayıyla)

const R = 6371000;
const rad = (x) => (x * Math.PI) / 180;

/** Kuş uçuşu metre. */
export function mesafeM(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Yürüme tahmini (dk): kuş uçuşu × 1,3 ÷ 75 m/dk, yukarı yuvarlanır. */
export const yurumeDk = (a, b) => Math.ceil((mesafeM(a, b) * 1.3) / 75);

/** #311: araç tahmini (dk) — uygulamanın kestirimiyle aynı (src/schedule/tempo.ts kestirimTaksiSn): kuş uçuşu × 1,4 ÷ 25 km/sa + 3 dk. */
export const aracDk = (a, b) => Math.ceil((mesafeM(a, b) * 1.4) / (25_000 / 60) + 3);

const GUNLER = { pazar: 0, pazartesi: 1, sali: 2, salı: 2, carsamba: 3, çarşamba: 3, persembe: 4, perşembe: 4, cuma: 5, cumartesi: 6 };
export const GUN_ADI = ['pazar', 'pazartesi', 'salı', 'çarşamba', 'perşembe', 'cuma', 'cumartesi'];

/** Planın 1. gününün haftanın günü (0 = Pazar); `takvim.ilk_gun` yoksa cumartesi (hafta sonu varsayımı). */
export function ilkGun(plan) {
  const ad = plan?.takvim?.ilk_gun;
  return typeof ad === 'string' && ad.toLocaleLowerCase('tr') in GUNLER ? GUNLER[ad.toLocaleLowerCase('tr')] : 6;
}

const dakika = (hhmm) => {
  const [s, d] = hhmm.split(':').map(Number);
  return s * 60 + d;
};

/** "pazartesi", "Salı", "sali" → 1, 2; tanınmazsa null. */
export function kapaliGunNo(ad) {
  if (typeof ad !== 'string') return null;
  const k = ad.trim().toLocaleLowerCase('tr');
  return k in GUNLER ? GUNLER[k] : null;
}

// #440: `cafeteria` (lokanta, self servis) yemek; `cafe` ve `coffee_shop` bilerek dışarıda.
const YEMEK = /(^|_)(restaurant|food_court|meal_takeaway|diner|steak_house|brunch_restaurant|kebab_shop|cafeteria)$|^restaurant$/;
export const yemekMi = (tip) => !!tip && YEMEK.test(tip);

/**
 * Detaylarla gün denetimi (UYARI). `detaylar`: place_id → {lat, lng, primary_type}; kapalı gün plandaki `kapali_gunler`'den
 * (resmî site ya da OSM opening_hours; Google saatleri istenmez). Gün 09:30'da başlar;
 * saatler kestirimdir (uygulama kendi hesaplar). #311: `gelis: "arac"` bacağı yürümeye sayılmaz, araç tahminiyle `arac`'a girer.
 * Döner: { uyarilar, gunler: [{durak, sure, yurume, arac, bitis}] } (yalnız sayı).
 */
export function gunleriDenetle(plan, detaylar, { baslangic = '09:30', osmKonumlari = new Map() } = {}) {
  const uyarilar = [];
  const ozet = [];
  const ilk = ilkGun(plan);
  (plan.gunler ?? []).forEach((gun, gi) => {
    const haftaGunu = (ilk + gi) % 7;
    let t = dakika(baslangic);
    let sure = 0;
    let yurume = 0;
    let arac = 0;
    let ogle = false;
    let onceki = null;
    (gun.duraklar ?? []).forEach((d, di) => {
      const kod = durakKodu(gi, di);
      // #1552 KK1: kimliksiz (OSM'li) durağın süresi güne girer; konum `osmKonumlari`'ndan. Konum yoksa bacak hesaplanmaz
      // (uyarı), sonraki bacak da bu duraktan kopar. Türü bilinmediği için yemek ve varsayılan süre denetimi yok.
      if (d.place_id === null && typeof d.osm === 'string' && OSM_ID.test(d.osm)) {
        const o = osmKonumlari.get(d.osm);
        const konum = o && Number.isFinite(o.lat) && Number.isFinite(o.lng) ? { lat: o.lat, lng: o.lng } : null;
        if (!konum) uyarilar.push(`${kod}: kimliksiz durağın OSM konumu okunamadı (${d.osm}); bu durağa gelen ve sonraki bacak hesaplanmadı`);
        else if (onceki && d.gelis === 'arac') {
          const a = aracDk(onceki, konum);
          arac += a;
          t += a;
        } else if (onceki) {
          const y = yurumeDk(onceki, konum);
          if (y > SINIR.gecisDk) uyarilar.push(`${kod}: önceki duraktan tahmini yürüme ${y} dk (> ${SINIR.gecisDk}); yazıda tramvay ya da taksi öner ya da gelis: "arac" yaz`);
          yurume += y;
          t += y;
        }
        if ((d.kapali_gunler ?? []).some((g) => kapaliGunNo(g) === haftaGunu)) uyarilar.push(`${kod}: ${GUN_ADI[haftaGunu]} günü kapalı`);
        sure += d.sure_dk;
        t += d.sure_dk;
        onceki = konum;
        return;
      }
      const det = detaylar.get(d.place_id);
      if (!det) return;
      if (onceki && d.gelis === 'arac') {
        // #311 KK4: araç bacağında uzun yürüme uyarısı yok; süre araç tahminiyle.
        const a = aracDk(onceki, det);
        arac += a;
        t += a;
      } else if (onceki) {
        const y = yurumeDk(onceki, det);
        if (y > SINIR.gecisDk) uyarilar.push(`${kod}: önceki duraktan tahmini yürüme ${y} dk (> ${SINIR.gecisDk}); yazıda tramvay ya da taksi öner ya da gelis: "arac" yaz`);
        yurume += y;
        t += y;
      }
      if ((d.kapali_gunler ?? []).some((g) => kapaliGunNo(g) === haftaGunu)) uyarilar.push(`${kod}: ${GUN_ADI[haftaGunu]} günü kapalı`);
      if (yemekMi(det.primary_type) && t < 14 * 60 && t + d.sure_dk > 12 * 60) ogle = true;
      if (d.sure_dk !== varsayilanDakika(det.primary_type) && !d.sure_gerekcesi?.trim()) {
        uyarilar.push(`${kod}: süre ${d.sure_dk} dk, varsayılan ${varsayilanDakika(det.primary_type)}; sure_gerekcesi yaz`);
      }
      sure += d.sure_dk;
      t += d.sure_dk;
      onceki = det;
    });
    if (sure + yurume + arac > SINIR.gunDk) uyarilar.push(`${gi + 1}. gün: ${sure + yurume + arac} dk (> ${SINIR.gunDk}; durak ${sure} + yürüme ${yurume}${arac ? ` + araç ${arac}` : ''})`);
    if ((gun.duraklar ?? []).length && !ogle) uyarilar.push(`${gi + 1}. gün: 12:00–14:00 arasına yemek durağı düşmüyor`);
    ozet.push({ durak: (gun.duraklar ?? []).length, sure, yurume, arac, bitis: saat(t) });
  });
  return { uyarilar, gunler: ozet };
}

function saat(dk) {
  const d = Math.round(dk);
  return `${String(Math.floor(d / 60) % 24).padStart(2, '0')}:${String(d % 60).padStart(2, '0')}`;
}

/** Plandaki durakların OSM kimlikleri (tekrarsız; biçimi geçersiz olanlar planDenetle'de hata). */
export function osmIdleri(plan) {
  const idler = new Set();
  for (const g of plan.gunler ?? []) for (const d of g.duraklar ?? []) if (typeof d?.osm === 'string' && OSM_ID.test(d.osm)) idler.add(d.osm);
  return [...idler];
}

/** #205 KK2: OSM kimliklerinden konum sorgusu (way/relation için merkez). Yalnız biçimi doğrulanmış kimlikler girer. */
export function osmKimlikSorgusu(idler) {
  const tur = { node: [], way: [], relation: [] };
  for (const id of idler) {
    if (!OSM_ID.test(id)) throw new Error('osm kimliği biçimi geçersiz');
    const [t, n] = id.split('/');
    tur[t].push(n);
  }
  const parca = Object.entries(tur)
    .filter(([, n]) => n.length)
    .map(([t, n]) => `  ${t}(id:${n.join(',')});`);
  // #424 KK-ek2: `out bb` way/relation'a sınır kutusunu ekler (merkez kutunun ortası); node'lar konumuyla gelir. Ek istek yok.
  return `[out:json][timeout:60];\n(\n${parca.join('\n')}\n);\nout bb;`;
}

/**
 * #205 KK2: OSM adayı Google'daki yerle aynı mekan mı? OSM nesnesi bulunmalı; node'un konumu Google konumuna en çok 150 m
 * uzak olmalı, alan nesnesinde (#424 KK-ek1) Google konumu alanın içinde ya da sınırına en çok 500 m olmalı (`osmUzaklik`).
 * Hata satırlarında koordinat yok; yalnız durak kodu, OSM kimliği ve metre (log herkese açık).
 */
export function osmKonumDenetle(plan, detaylar, osmKonumlari) {
  const hatalar = [];
  (plan.gunler ?? []).forEach((g, gi) =>
    (g.duraklar ?? []).forEach((d, di) => {
      if (typeof d?.osm !== 'string' || !OSM_ID.test(d.osm)) return;
      const o = osmKonumlari.get(d.osm);
      const det = detaylar.get(d.place_id);
      if (!o) {
        hatalar.push(`${durakKodu(gi, di)}: OSM nesnesi bulunamadı (${d.osm})`);
        return;
      }
      const u = det ? osmUzaklik(det, { ...o, osm: d.osm }) : null;
      if (u && !u.uyar) {
        hatalar.push(
          u.alan
            ? `${durakKodu(gi, di)}: Google konumu OSM alanının sınır kutusundan ${Math.round(u.m)} m uzakta (en çok ${u.enCok}; ${d.osm})`
            : `${durakKodu(gi, di)}: OSM konumu Google konumundan ${Math.round(u.m)} m uzakta (en çok ${u.enCok}; ${d.osm})`,
        );
      }
    }),
  );
  return hatalar;
}

/**
 * Yükleme verisi (icerik_gezi_taslak_yukle p_veri): kategori ve konum detaydan; ad, süre ve mekan rehberi plandan. #205 KK2:
 * durağın OSM adayı varsa (ve `osmKonumlari`'nda okunduysa) konum OSM'den, `osm_id` ile.
 */
export function yuklemeVerisi(plan, detaylar, rehberler = new Map(), osmKonumlari = new Map()) {
  const sehir = plan.sehir.yeni
    ? (() => {
        const s = detaylar.get(plan.sehir.yeni.place_id);
        return { yeni: { ad: plan.sehir.yeni.ad.trim(), slug: plan.sehir.yeni.slug, lat: s.lat, lng: s.lng } };
      })()
    : { slug: plan.sehir.slug };
  return {
    sehir,
    gezi: {
      slug: plan.gezi.slug,
      baslik: plan.gezi.baslik.trim(),
      ozet: plan.gezi.ozet.trim(),
      yazar_ad: plan.gezi.yazar_ad.trim(),
      yazi_md: plan.gezi.yazi_md.replace(/\r\n?/g, '\n').trim(),
      ...(Array.isArray(plan.gezi.amaclar) ? { amaclar: plan.gezi.amaclar } : {}),
    },
    gunler: plan.gunler.map((g) => ({
      baslik: g.baslik.trim(),
      duraklar: g.duraklar.map((d) => {
        const det = d.place_id ? detaylar.get(d.place_id) : undefined;
        const rehber = d.rehber ? rehberler.get(d.rehber)?.replace(/\r\n?/g, '\n').trim() : undefined;
        const osm = typeof d.osm === 'string' ? osmKonumlari.get(d.osm) : undefined;
        // #1536 KK5: kimliksiz durağın konumu yalnız OSM'den; okunamadıysa açık hatayla dur.
        if (!d.place_id && !osm) throw new Error(`kimliksiz durak "${d.ad.trim()}": OSM konumu okunamadı (${d.osm ?? 'osm yok'})`);
        const konum = osm ? { lat: osm.lat, lng: osm.lng, osm_id: d.osm } : { lat: det.lat, lng: det.lng };
        return { place_id: d.place_id ?? null, ad: d.ad.trim(), kategori: det?.primary_type ?? null, sure_dk: d.sure_dk, ...konum, ...(rehber ? { rehber_md: rehber } : {}), ...(Array.isArray(d.amaclar) && d.amaclar.length ? { amaclar: d.amaclar } : {}), ...(GELISLER.includes(d.gelis) ? { gelis: d.gelis } : {}) };
      }),
    })),
  };
}

/**
 * #311 (A2): yükleme RPC'si plandaki `gelis`'leri yazdı mı. Eski RPC (migration 20261224100000 uygulanmamış) alanı sessizce
 * yutar ve `gelis_yazilan` döndürmez. Sorun varsa HATA metni, yoksa null.
 */
export function gelisYazimHatasi(yukleme, sonuc) {
  const beklenen = (yukleme?.gunler ?? []).reduce((n, g) => n + (g.duraklar ?? []).filter((d) => GELISLER.includes(d.gelis)).length, 0);
  if (beklenen === 0) return null;
  const yazilan = sonuc?.gelis_yazilan;
  if (typeof yazilan !== 'number') return `gelis yazılmadı: plan ${beklenen} durakta gelis içeriyor ama yükleme fonksiyonu bu alanı tanımıyor (migration 20261224100000_gezi_durak_gelis uygulanmamış)`;
  if (yazilan !== beklenen) return `gelis eksik yazıldı: plan ${beklenen}, yazılan ${yazilan}`;
  return null;
}

/**
 * #335: yüklemede her place_id'nin Google detayını denetler. HATA yüklemeyi durdurur, UYARI rapora girer.
 * - detay ya da konum yoksa HATA;
 * - işletme durumu boşsa (`null` ya da yok) UYARI (tarihî yerlerde Google çoğu zaman boş döndürür, KK1);
 * - `CLOSED_*` ve bilinmeyen her değer HATA (KK2, KK3);
 * - şehrin kendi place_id'si durum denetiminden muaf (KK4).
 */
export function mekanDurumuDenetle(idler, yerler, sehirId = null) {
  const hatalar = [];
  const uyarilar = [];
  for (const id of idler) {
    const y = yerler.find((x) => x.place_id === id);
    if (!y || y.hata) hatalar.push(`${id}: detay alınamadı (${y?.hata ?? 'yok'})`);
    else if (!y.lat || !y.lng) hatalar.push(`${id}: konum yok`);
    else if (id === sehirId || y.durum === 'OPERATIONAL') continue;
    else if (y.durum == null || y.durum === '') uyarilar.push(`${id}: işletme durumu Google'da boş; kapalı günleri elle doğrula`);
    else hatalar.push(`${id}: işletme durumu OPERATIONAL değil (${y.durum})`);
  }
  return { hatalar, uyarilar };
}

/** Yüklemede detayı alınacak place_id'ler: duraklar + yeni şehir (ek mekanların durumu araştırmadaki kısa listeden). */
export function detayIdleri(plan) {
  const idler = new Set();
  for (const g of plan.gunler ?? []) for (const d of g.duraklar ?? []) if (d?.place_id) idler.add(d.place_id);
  if (plan.sehir?.yeni?.place_id) idler.add(plan.sehir.yeni.place_id);
  return [...idler];
}

/** SQL'e gömülecek metin için dolar tırnağı etiketi: metinde geçmeyen rastgele bir etiket. */
export function dolarEtiketi(metin, rastgele = () => Math.random().toString(36).slice(2, 10)) {
  for (;;) {
    const etiket = `$i${rastgele().replace(/[^a-z0-9]/g, '')}$`;
    if (!metin.includes(etiket)) return etiket;
  }
}

// ---------------------------------------------------------------- #197 şehir kimliği

/** IANA saat dilimi adı (Europe/Istanbul, America/Argentina/Buenos_Aires, UTC). */
export const TZ_ADI = /^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+){0,2}$/;
export const ULKE_KODU = /^[A-Z]{2}$/;
/** Google'ın şehri bizim şehrimizin konumundan en çok bu kadar uzakta olabilir (yanlış eşleşmeyi yazmamak için). */
export const SEHIR_KIMLIK_YARICAP_M = 50_000;

/**
 * Hafif yer (şehir modu: kimlik, konum, saat dilimi, ülke kodu) → yazılacak kimlik. Biçim bozuksa ya da Google'ın şehri bizim
 * şehrimizden 50 km'den uzaksa null (yazılmaz).
 */
export function sehirKimligi(sehir, yer) {
  if (!yer || !PLACE_ID.test(yer.place_id ?? '') || !TZ_ADI.test(yer.tz ?? '')) return null;
  // #205 Parça 1: şehrimizin konumu boşaldıysa (gece temizliği) mesafe NaN olur ve denetim atlanırdı; yazılmaz.
  if (typeof sehir?.lat !== 'number' || typeof sehir?.lng !== 'number' || !Number.isFinite(sehir.lat) || !Number.isFinite(sehir.lng)) return null;
  if (!Number.isFinite(yer.lat) || !Number.isFinite(yer.lng) || mesafeM(sehir, yer) > SEHIR_KIMLIK_YARICAP_M) return null;
  return { place_id: yer.place_id, tz: yer.tz, ulke_kodu: ULKE_KODU.test(yer.ulke_kodu ?? '') ? yer.ulke_kodu : null };
}

/** `icerik_sehir_kimligi_yaz` çağrısı; değerler önce biçimle doğrulanır (SQL'e yalnız doğrulanmış metin girer). */
export function sehirKimligiSql(slug, k) {
  if (!SEHIR_SLUG.test(slug ?? '') || !PLACE_ID.test(k?.place_id ?? '') || !TZ_ADI.test(k?.tz ?? '') || (k.ulke_kodu != null && !ULKE_KODU.test(k.ulke_kodu))) {
    throw new Error('şehir kimliği biçimi geçersiz');
  }
  return `select public.icerik_sehir_kimligi_yaz('${slug}', '${k.place_id}', '${k.tz}', ${k.ulke_kodu ? `'${k.ulke_kodu}'` : 'null'}) as y`;
}

// ---------------------------------------------------------------- #205 KK3: mevcut satırların OSM eşleştirmesi

/** Ad karşılaştırması için sade biçim: Türkçe küçük harf, aksansız, yalnız harf/rakam ve tek boşluk. */
export function adSade(ad) {
  return String(ad ?? '')
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * İki ad aynı mekanı mı anlatıyor? Sade biçimleri aynıysa ya da kısa olan (en az 5 harf) uzun olanın içinde tam sözcük
 * dizisi olarak geçiyorsa ("Odunpazarı Modern Müze" ~ "OMM Odunpazarı Modern Müze").
 */
export function adUyar(a, b) {
  const x = adSade(a);
  const y = adSade(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [kisa, uzun] = x.length <= y.length ? [x, y] : [y, x];
  return kisa.length >= 5 && ` ${uzun} `.includes(` ${kisa} `);
}

/**
 * KK3 eşleşme kuralı: adı uyan ve `osmUzaklik` kuralına uyan OSM adaylarından en yakını; yoksa null. Node'da en çok 150 m;
 * alanda (#424 KK-ek1) satır alanın sınır kutusunun içinde ya da kutuya en çok 500 m. Merkez kuralıyla uyan (node ya da
 * sınırı okunamamış alan) önce gelir; sonra sınıra yakın olan, eşitlikte merkezi yakın olan.
 * aday: { osm: 'node/1', adlar: [name, name:tr, …], lat, lng, sinir?: [güney, batı, kuzey, doğu] }.
 */
export function osmEslestir(satir, adaylar) {
  const a = osmEnIyiAday(satir, adaylar);
  return a ? { osm_id: a.osm, lat: a.lat, lng: a.lng } : null;
}

/** `osmEslestir`'in seçtiği aday nesnesi (sınır kutusu dahil); yoksa null. */
function osmEnIyiAday(satir, adaylar) {
  let enIyi = null;
  let enIyiM = Infinity;
  let enIyiMerkez = Infinity;
  let enIyiSira = Infinity;
  for (const a of adaylar) {
    if (typeof a?.osm !== 'string' || !OSM_ID.test(a.osm)) continue;
    if (!(a.adlar ?? []).some((ad) => adUyar(satir.ad, ad))) continue;
    const u = osmUzaklik(satir, a);
    if (!u.uyar) continue;
    const merkez = mesafeM(satir, a);
    // Merkez kuralıyla (150 m) uyan nesne, alan kuralıyla uyan nesneden önce gelir (aynı adlı bina noktası > çevreleyen alan).
    const sira = u.alan ? 1 : 0;
    if (sira < enIyiSira || (sira === enIyiSira && (u.m < enIyiM || (u.m === enIyiM && merkez < enIyiMerkez)))) {
      enIyi = a;
      enIyiSira = sira;
      enIyiM = u.m;
      enIyiMerkez = merkez;
    }
  }
  return enIyi;
}

/**
 * #733: bir eşleşmenin veritabanı kuralını (`icerik_konum_osm_esle`) geçip geçmediği; geçerse gönderilecek kayıt, geçmezse null.
 * Node: OSM konumu satıra en çok 150 m. Way/relation: sınır kutusu olmalı, köşegeni en çok 5 km, OSM konumu kutunun içinde ve
 * satır kutunun içinde ya da kutuya en çok 500 m. Kutu `{minlat, minlon, maxlat, maxlon}` olarak gider (saklanmaz).
 */
export function osmDbKaydi(satir, aday) {
  const temel = { tablo: satir.tablo, id: satir.id, osm_id: aday.osm, lat: aday.lat, lng: aday.lng };
  if (aday.osm.startsWith('node/')) return mesafeM(satir, aday) <= OSM_ESLESME_M ? temel : null;
  if (!Array.isArray(aday.sinir)) return null;
  const [g, b, k, d] = aday.sinir;
  if (!(g <= k && b <= d && aday.lat >= g && aday.lat <= k && aday.lng >= b && aday.lng <= d)) return null;
  if (mesafeM({ lat: g, lng: b }, { lat: k, lng: d }) > OSM_ALAN_KUTU_EN_COK_M) return null;
  if (!osmUzaklik(satir, aday).uyar) return null;
  return { ...temel, sinir: { minlat: g, minlon: b, maxlat: k, maxlon: d } };
}

/**
 * `osm-esle` (#205 KK3, #424, #733): bir şehrin satırlarını eşleştirir ve ayırır. Veritabanı (`icerik_konum_osm_esle`) node'da
 * merkeze 150 m, way/relation'da gönderilen sınır kutusuna 500 m kuralını yeniden denetler; alan eşleşmeleri kutuyla gönderilir.
 * Yalnız veritabanı kuralını geçmeyen eşleşme (kutusu yok ya da köşegeni 5 km'den büyük alan) `elle`'ye girer: BO'da elle
 * işaretlenir. Dönüş: `{ eslesmeler: [{tablo, id, osm_id, lat, lng, sinir?}], elle: [{tablo, id, osm_id}], eslesmeyen: [{tablo, id}] }`
 * (koordinat ve kutu yalnız `eslesmeler`'de, veritabanına gider; rapora yazılmaz).
 */
export function osmEsleAyir(satirlar, adaylar) {
  const sonuc = { eslesmeler: [], elle: [], eslesmeyen: [] };
  for (const s of satirlar) {
    const a = adaylar.length ? osmEnIyiAday(s, adaylar) : null;
    if (!a) {
      sonuc.eslesmeyen.push({ tablo: s.tablo, id: s.id });
      continue;
    }
    const kayit = osmDbKaydi(s, a);
    if (kayit) sonuc.eslesmeler.push(kayit);
    else sonuc.elle.push({ tablo: s.tablo, id: s.id, osm_id: a.osm });
  }
  return sonuc;
}

/**
 * #205 KK3 takip: büyük şehirde tek Overpass sorgusu zaman aşımına düşüyor (bursa, roma). Şehir merkezi ve yarıçaptan kurulan
 * daireyi en çok `kenarM` kenarlı karelere böler; daireye değmeyen kareler atlanır. Kareler yalnız merkez ve yarıçaptan
 * türetilir (satır koordinatı dışarı gitmez); köşeler 4 ondalığa (~11 m) yuvarlanır. Kare: [güney, batı, kuzey, doğu].
 */
export function eslemeKareleri({ lat, lng }, yaricap, kenarM = 6000) {
  const r = Math.max(Number(yaricap) || 0, 1);
  const n = Math.max(1, Math.ceil((2 * r) / kenarM));
  const mLat = 111320;
  const mLng = 111320 * Math.cos(rad(lat));
  const adim = (2 * r) / n;
  const yuvarla = (x) => Math.round(x * 1e4) / 1e4;
  const kareler = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      // Karenin merkeze göre metre cinsinden kenarları; dairenin karede en yakın noktası r içinde mi?
      const y0 = -r + i * adim;
      const x0 = -r + j * adim;
      const ey = Math.min(Math.max(0, y0), y0 + adim);
      const ex = Math.min(Math.max(0, x0), x0 + adim);
      if (Math.hypot(ex, ey) > r) continue;
      kareler.push([
        yuvarla(lat + y0 / mLat),
        yuvarla(lng + x0 / mLng),
        yuvarla(lat + (y0 + adim) / mLat),
        yuvarla(lng + (x0 + adim) / mLng),
      ]);
    }
  }
  return kareler;
}

/** Bir şehrin satırlarını kapsayan Overpass yarıçapı (m): en uzak satır + 500 m; 1–30 km. #205 Parça 1: konumu boşalmış satır sayılmaz. */
export function eslemeYaricapi(merkez, satirlar) {
  const konumlu = satirlar.filter((s) => typeof s?.lat === 'number' && typeof s?.lng === 'number' && Number.isFinite(s.lat) && Number.isFinite(s.lng));
  const uzak = konumlu.reduce((m, s) => Math.max(m, mesafeM(merkez, s)), 0);
  return Math.min(Math.max(Math.ceil(uzak + 500), 1000), 30000);
}
