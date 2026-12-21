// İçerik hattı (docs/07): .github/workflows/icerik.yml'in çalıştırdığı işlemler — sehirler, il (#401 il önerileri), osm, osm-esle (#205 KK3), arastir,
// yukle, kontrol, sil, kesfet-olc (#190: Keşfet · Turistik isteğinin ölçümü, yalnız sayı), yer-foto-oneri (#1318: il önerilerine Commons fotoğraf adayı; #1574 B2c: ikinci kaynak Openverse). #197: `sehirler` kimliği (Google kimliği, saat dilimi,
// ülke kodu) eksik şehirleri bir kez doldurur (KURU=false); yeni şehirli yükleme kendi şehrini doldurur.
// #1574 B3b: il-arastirma (BO araştırma kuyruğu: al, adım, bitir, taslak yazım icerik_il_arastirma_yaz).
// Ortam: ISLEM, DOSYA, ISTEK, KURU, SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_REF, YONETIM_URL, CIKTI (osm, arastir, il-arastirma al), GITHUB_RUN_ID;
// yerel deneme için SUPABASE_API_URL ve SUPABASE_URL.
// Loglar ve duyurular HERKESE AÇIK: yalnız sayı, slug, id ve sonuç yazılır. Google verisi (ad, puan, adres, saat, koordinat)
// ve kullanıcı verisi yazılmaz. service_role anahtarı çalışma anında Yönetim API'sinden alınır, maskelenir, hiçbir yere
// yazılmaz. Yazma yalnız icerik_gezi_taslak_yukle / icerik_gezi_taslak_sil / icerik_il_taslak_yukle (ve #197 icerik_sehir_kimligi_yaz, #1442 icerik_il_place_id_yaz) ile; KURU=true iken
// işlem hatayla geri alınır, `sehirler` Google'a gitmez.
import { appendFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import {
  detayIdleri,
  dolarEtiketi,
  eslemeKareleri,
  eslemeYaricapi,
  gunleriDenetle,
  gelisYazimHatasi,
  osmEsleAyir,
  osmKonumDenetle,
  osmOgeKonumu,
  planDenetle,
  REHBER_DOSYA,
  SEHIR_SLUG,
  sehirKimligiSql,
  SLUG,
  yuklemeVerisi,
  mekanDurumuDenetle,
} from './dogrula.mjs';
import { adGecerli, adlaBulunanYol, carsiAdayi, eslemeSorgusu, osmAdaylariOku } from './aday.mjs';
import { commonsBilgisi, kapakDenetimi, kapakIndir, kapakIstekleri, kapakVerisi } from './kapak.mjs';
import { ADAY_KOVA, dosyaAdi, kapakOnerileriDenetle, onerileriHazirla, oneriVerisi, webpGecerli } from './kapakOneri.mjs';
import {
  IL_KIMLIK_M,
  IlKapiHatasi,
  ilDenetle,
  ilKimlikAdimi,
  ilYazimAdimi,
  ilListesiOku,
  ilLogSuzgeci,
  ilOnDenetimSql,
  ilOsmIdleri,
  ilYuklemeVerisi,
  kategoriDagilimi,
} from './il.mjs';
import { bulIstegiHatasi, darYazimCagrisi, darYazimOkumaSql, ilDarYazimAdimi, ilKimlikYenidenBul, IL_YENIDEN_BUL_M } from './ilKimlikYaz.mjs';
import { OsmOkumaHatasi, osmKonumlariOku, yuklemeKonumlari } from './konum.mjs';
import { OverpassHatasi, overpassYeniden, SureBittiHatasi } from './overpass.mjs';
import { sehirKimligiCoz as sehirKimligiCozGoogle } from './sehir.mjs';
import { derAl, sifrele } from './sifre.mjs';
import {
  adayBilgisi,
  adaylariBul,
  adaySirala,
  HAVUZ,
  hedefYerler,
  ilKovaDosyalariSql,
  istekSonuclari,
  kategorileriAl,
  KUYRUK_EN_COK,
  kuyrukDurumu,
  kuyrukIlleri,
  manifestDenetle,
  secim,
  yazimVerisi,
  yerFotoYolu,
  yetimYollari,
} from './yerFoto.mjs';
import { havuzBirlestir, openverseAdaylariBul, openverseAyrinti } from './openverse.mjs';
import { arastirmaCagrisi, arastirmaDosyasiDenetle, arastirmaIstegi, arastirmaOsmIdleri, arastirmaYazimSatiri, arastirmaYazimVerisi } from './ilArastirma.mjs';

const ortam = process.env;
const REF = ortam.SUPABASE_PROJECT_REF ?? '';
const TOKEN = ortam.SUPABASE_ACCESS_TOKEN ?? '';
const YONETIM_URL = (ortam.YONETIM_URL || 'https://gezi-yonetim.pages.dev').replace(/\/+$/, '');
const KURU = ortam.KURU !== 'false';
// Yerel deneme için değiştirilebilir; iş akışında varsayılanlar kullanılır.
const API_KOK = ortam.SUPABASE_API_URL || 'https://api.supabase.com';
const PROJE_URL = ortam.SUPABASE_URL || `https://${REF}.supabase.co`;
const EN_COK_KIMLIK = 80;
const EN_COK_PUAN = 30;
const EN_COK_DETAY = 60;

class HatHatasi extends Error {}

// ---------------------------------------------------------------- duyurular (GitHub iş akışı komutları)

const kacis = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');

/** Bir adımda tür başına en çok 10 duyuru gösterilir: satırlar tek duyuruda birleşir. */
function duyuru(tur, baslik, satirlar) {
  const liste = (Array.isArray(satirlar) ? satirlar : [satirlar]).filter(Boolean);
  if (!liste.length) return;
  console.log(`::${tur} title=${kacis(baslik).replace(/[,:]/g, ' ')}::${kacis(liste.join('\n'))}`);
}

async function ozet(satirlar) {
  if (!ortam.GITHUB_STEP_SUMMARY) return;
  await appendFile(ortam.GITHUB_STEP_SUMMARY, `${satirlar.join('\n')}\n`);
}

// ---------------------------------------------------------------- Supabase

async function yonetim(yol, secenek = {}) {
  if (!TOKEN || !REF) throw new HatHatasi('SUPABASE_ACCESS_TOKEN ve SUPABASE_PROJECT_REF gerekli');
  return fetch(`${API_KOK}/v1/projects/${REF}${yol}`, {
    ...secenek,
    headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json', ...(secenek.headers ?? {}) },
  });
}

/** Postgres hata iletisinin ilk satırı (CONTEXT/QUERY satırları sorgu metnini, yani veriyi taşıyabilir: atılır). */
export function guvenliHata(govde) {
  let ileti = '';
  try {
    ileti = JSON.parse(govde).message ?? '';
  } catch {
    ileti = govde ?? '';
  }
  return String(ileti)
    .split('\n')[0]
    .replace(/^Failed to run sql query:\s*/i, '')
    .replace(/\s+(QUERY|CONTEXT|LINE \d+):.*$/, '')
    .slice(0, 300);
}

/** Yönetim API'siyle SQL (postgres rolü). Hata: güvenli ilk satır + ham gövde (yalnız ayrıştırma için, yazdırılmaz). */
async function sql(sorgu) {
  const cevap = await yonetim('/database/query', { method: 'POST', body: JSON.stringify({ query: sorgu }) });
  const metin = await cevap.text();
  if (!cevap.ok) {
    const h = new HatHatasi(`veritabanı ${cevap.status}: ${guvenliHata(metin)}`);
    h.ham = metin;
    throw h;
  }
  return JSON.parse(metin);
}

const jsonAl = (v) => (typeof v === 'string' ? JSON.parse(v) : v);

let servis = null;

/** service_role anahtarı: Yönetim API'sinden, çalışma anında; JWT'nin rolü ve projesi doğrulanır, hemen maskelenir. */
async function servisAnahtari() {
  if (servis) return servis;
  const cevap = await yonetim('/api-keys?reveal=true');
  if (!cevap.ok) throw new HatHatasi(`api anahtarları alınamadı (${cevap.status})`);
  const anahtarlar = await cevap.json();
  const aday = (Array.isArray(anahtarlar) ? anahtarlar : []).find((k) => k?.name === 'service_role' && typeof k.api_key === 'string')?.api_key;
  if (!aday) throw new HatHatasi('service_role anahtarı bulunamadı');
  console.log(`::add-mask::${aday}`);
  let yuk = {};
  try {
    yuk = JSON.parse(Buffer.from(aday.split('.')[1] ?? '', 'base64url').toString('utf8'));
  } catch {
    // aşağıda reddedilir
  }
  if (yuk.role !== 'service_role' || yuk.ref !== REF) throw new HatHatasi('service_role anahtarı doğrulanamadı (rol ya da proje farklı)');
  servis = aday;
  return servis;
}

/** icerik-google Edge Function. Hata iletisi fonksiyonun kendi metnidir (Google verisi taşımaz). */
async function google(govde) {
  const anahtar = await servisAnahtari();
  const cevap = await fetch(`${PROJE_URL}/functions/v1/icerik-google`, {
    method: 'POST',
    headers: { authorization: `Bearer ${anahtar}`, apikey: anahtar, 'content-type': 'application/json' },
    body: JSON.stringify(govde),
  });
  const j = await cevap.json().catch(() => ({}));
  if (cevap.status === 429) throw new HatHatasi(`Google bütçesi dolu: bugün tahmini $${j.harcanan ?? '?'} / günlük $${j.butce ?? '?'}; Google'a gidilmedi`);
  if (!cevap.ok) throw new HatHatasi(`icerik-google ${cevap.status}: ${typeof j.hata === 'string' ? j.hata.slice(0, 200) : 'hata'}`);
  return j;
}

/** #197 / #368: şehrin kimliği — `icerik-google` (service_role) üzerinden; bkz. `sehir.mjs`. */
const sehirKimligiCoz = (sehir, placeId) => sehirKimligiCozGoogle(google, sehir, placeId);

/** Kimliği bir kez yazar (dolu alan ezilmez). Döner: yazıldı mı. */
async function sehirKimligiYaz(slug, k) {
  return (await sql(sehirKimligiSql(slug, k)))[0]?.y === true;
}

// ---------------------------------------------------------------- yardımcılar

function istekAl() {
  const ham = (ortam.ISTEK ?? '').trim();
  if (!ham) return {};
  if (!ham.startsWith('{')) return { slug: ham };
  try {
    return JSON.parse(ham);
  } catch {
    throw new HatHatasi('istek geçerli bir JSON değil');
  }
}

async function planOku() {
  const dosya = (ortam.DOSYA ?? '').trim();
  if (!/^icerik\/geziler\/[a-z0-9-]{2,80}\.json$/.test(dosya)) throw new HatHatasi('dosya: icerik/geziler/<slug>.json olmalı');
  const plan = JSON.parse(await readFile(dosya, 'utf8'));
  if (path.basename(dosya, '.json') !== plan?.gezi?.slug) throw new HatHatasi('dosya adı gezi.slug ile aynı olmalı');
  return plan;
}

function slugAl() {
  const istek = istekAl();
  const slug = istek.slug ?? (ortam.DOSYA ? path.basename(ortam.DOSYA, '.json') : '');
  if (!SLUG.test(slug ?? '')) throw new HatHatasi('slug gerekli (istek: slug ya da {"slug": …}; ya da dosya)');
  return slug;
}

const editorLinki = (id) => `${YONETIM_URL}/yonetim/geziler?id=${id}`;

/**
 * Yazan çağrı: KURU iken DO bloğunda çalışır ve sonucu bir hatayla taşıyarak biter — işlem her durumda geri alınır,
 * yazma kalıcı olamaz. Gerçek yazmada tek SELECT (tek işlem).
 */
async function yazanCagri(cagri, metin) {
  if (!KURU) return jsonAl((await sql(`select ${cagri} as r`))[0].r);
  const etiket = dolarEtiketi(metin + cagri);
  try {
    await sql(`do ${etiket} declare r jsonb; begin r := ${cagri}; raise exception 'KURU_TAMAM %', r::text using errcode = 'P0001'; end ${etiket};`);
  } catch (e) {
    let ileti = e.ham ?? '';
    try {
      ileti = JSON.parse(ileti).message ?? '';
    } catch {
      // düz metin gövde
    }
    const m = /KURU_TAMAM (\{[^\n]*\})/.exec(String(ileti));
    if (m) return JSON.parse(m[1]);
    throw e;
  }
  throw new HatHatasi('kuru çalıştırma beklenmedik biçimde bitti');
}

// ---------------------------------------------------------------- işlemler

async function sehirler() {
  const liste = jsonAl((await sql('select public.icerik_sehirler() as s'))[0].s) ?? [];
  const satirlar = liste.map((s) => {
    const g = s.geziler ?? [];
    const geziler = g.map((z) => `${z.slug} (${z.durum}, ${z.gun} gün, ${z.durak} durak)`).join('; ');
    return `${s.slug} · ${s.ad} · ${s.yayin ? 'yayında' : 'taslak'} · ${g.length} gezi${g.length ? `: ${geziler}` : ''}`;
  });
  duyuru('notice', `Şehirler (${liste.length})`, satirlar.length ? satirlar : ['şehir yok']);
  await ozet(['### Şehirler', ...satirlar.map((s) => `- ${s}`)]);

  // #197: kimliği (Google kimliği + saat dilimi) eksik şehirler bir kez doldurulur — mevcut şehirlerin tek seferlik doldurması da bu.
  // Loga yalnız slug ve sayı.
  const eksik = liste.filter((s) => !s.kimlik);
  if (!eksik.length) {
    duyuru('notice', 'Şehir kimliği', ['hepsi dolu']);
    return;
  }
  if (KURU) {
    const satir = [`${eksik.length} şehirde eksik (KURU: Google'a gidilmedi, yazılmadı): ${eksik.map((s) => s.slug).join(', ')}`];
    duyuru('notice', 'Şehir kimliği', satir);
    await ozet(['### Şehir kimliği', ...satir.map((s) => `- ${s}`)]);
    return;
  }
  const dolan = [];
  const olmayan = [];
  for (const s of eksik) {
    try {
      const k = await sehirKimligiCoz(s);
      if (!k) olmayan.push(`${s.slug} (eşleşmedi)`);
      else if (await sehirKimligiYaz(s.slug, k)) dolan.push(s.slug);
      else olmayan.push(`${s.slug} (yazılmadı)`);
    } catch (e) {
      olmayan.push(`${s.slug} (${e instanceof HatHatasi ? e.message : 'hata'})`);
    }
  }
  const satir = [`dolduruldu ${dolan.length}${dolan.length ? `: ${dolan.join(', ')}` : ''}`, ...(olmayan.length ? [`doldurulamadı ${olmayan.length}: ${olmayan.join(', ')}`] : [])];
  // #368 KK4: doldurulamayan şehir HATA'dır (uyarı değil); iş akışı da başarısız biter.
  duyuru(olmayan.length ? 'error' : 'notice', 'Şehir kimliği', satir);
  await ozet(['### Şehir kimliği', ...satir.map((s) => `- ${olmayan.length && s.startsWith('doldurulamadı') ? 'HATA: ' : ''}${s}`)]);
  if (olmayan.length) process.exitCode = 1;
}

function acikAnahtarAl(istek) {
  try {
    derAl(istek.acik_anahtar);
  } catch {
    throw new HatHatasi('istek.acik_anahtar gerekli (scripts/icerik/anahtar.mjs)');
  }
  return istek.acik_anahtar;
}

async function sehirMerkezi(istek) {
  if (istek.merkez) return istek.merkez;
  if (!SEHIR_SLUG.test(istek.sehir ?? '')) throw new HatHatasi('istek.sehir (slug) ya da istek.merkez gerekli');
  const satir = (await sql(`select lat, lng from public.sehirler where slug = '${istek.sehir}'`))[0];
  if (!satir) throw new HatHatasi(`şehir bulunamadı: ${istek.sehir}; istek.merkez ver`);
  // #205: konumu boşalmış şehirde merkez (0,0) olmasın; kimlik sorguları yanlış bölgeye yönelirdi.
  if (satir.lat == null || satir.lng == null) throw new HatHatasi(`şehrin konumu boş: ${istek.sehir}; istek.merkez ver`);
  return { lat: Number(satir.lat), lng: Number(satir.lng) };
}

/** Sonuç oturumun açık anahtarıyla şifrelenir; iş akışı onu geçici dala (icerik-sonuc/<run_id>) koyar. */
async function sifreliYaz(sonuc, acik) {
  await writeFile(ortam.CIKTI, JSON.stringify(await sifrele(JSON.stringify(sonuc), acik)));
}

/**
 * Araştırma (Google): `kimlik` — OSM adaylarının place_id'si (IDs Only, ücretsiz; ≤ 80 sorgu, sorgu başına OSM konumu);
 * `puan` — kısa liste (≤ 30) için ad, tip, işletme durumu, puan, yorum sayısı. Geniş aramada puan istenmez.
 */
async function arastir() {
  const istek = istekAl();
  const acik = acikAnahtarAl(istek);
  const kimlik = Array.isArray(istek.kimlik) ? istek.kimlik : [];
  const puan = Array.isArray(istek.puan) ? [...new Set(istek.puan)] : [];
  if (!kimlik.length && !puan.length) throw new HatHatasi('istek.kimlik ya da istek.puan gerekli');
  if (kimlik.length > EN_COK_KIMLIK) throw new HatHatasi(`en çok ${EN_COK_KIMLIK} kimlik sorgusu`);
  if (puan.length > EN_COK_PUAN) throw new HatHatasi(`kısa liste en çok ${EN_COK_PUAN} mekan`);

  const merkez = kimlik.some((k) => k?.lat === undefined) ? await sehirMerkezi(istek) : undefined;
  const sonuc = { zaman: new Date().toISOString(), istek: { sehir: istek.sehir ?? null, kimlik, puan } };
  if (kimlik.length) sonuc.kimlik = await google({ islem: 'kimlik', sorgular: kimlik, ...(merkez ? { merkez } : {}) });
  if (puan.length) sonuc.puan = await google({ islem: 'puan', idler: puan });
  await sifreliYaz(sonuc, acik);

  const k = sonuc.kimlik?.sonuclar ?? [];
  const p = sonuc.puan?.yerler ?? [];
  const satir = [
    `kimlik: ${k.length} sorgu · ${k.filter((x) => x.idler?.length).length} eşleşti · ${k.filter((x) => x.hata).length} hatalı (ücretsiz)`,
    `puan: ${p.length} mekan · ${p.filter((y) => y.hata).length} hatalı`,
    `şifreli sonuç: icerik-sonuc/${ortam.GITHUB_RUN_ID}`,
  ];
  duyuru('notice', 'Araştırma', satir);
  await ozet(['### Araştırma', ...satir.map((x) => `- ${x}`)]);
}

const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

/** OSM aday listesi (Overpass, `aday.mjs`): ad, konum, tür, opening_hours, wikipedia/wikidata. Google'a gidilmez. */
async function osm() {
  const istek = istekAl();
  const acik = acikAnahtarAl(istek);
  const merkez = await sehirMerkezi(istek);
  const yaricap = Math.min(Math.max(Number(istek.yaricap_m) || 8000, 500), 30000);
  // #1073 KK5: `ad` verilince adı bu metni içeren bütün yollar da aday olur (kategori `carsi`); yoksa sorgu aynı.
  const ad = istek.ad ?? undefined;
  if (ad !== undefined && !adGecerli(ad)) throw new HatHatasi('istek.ad: 2–60 karakterlik metin, en az iki harf ya da rakam');
  // #328 KK1–KK3: yeniden denemeyle ve süre bütçesiyle; düşerse tek satır ("Overpass 504, 3 deneme").
  let adaylar;
  try {
    adaylar = await osmAdaylariOku(merkez, yaricap, { ad });
  } catch (e) {
    if (e instanceof OsmOkumaHatasi) throw new HatHatasi(e.message);
    throw e;
  }
  await sifreliYaz({ zaman: new Date().toISOString(), kaynak: '© OpenStreetMap katkıcıları (ODbL)', merkez, yaricap_m: yaricap, adaylar }, acik);
  const say = (f) => adaylar.filter(f).length;
  const satir = [
    `${adaylar.length} aday · müze/galeri ${say((a) => /museum|gallery/.test(a.etiketler.tourism ?? ''))} · tarihi ${say((a) => a.etiketler.historic)} · ibadet ${say((a) => a.etiketler.amenity === 'place_of_worship')} · park ${say((a) => a.etiketler.leisure)} · yemek/kafe ${say((a) => /restaurant|cafe/.test(a.etiketler.amenity ?? ''))} · doğa ${say((a) => a.etiketler.natural || a.etiketler.waterway)} · çarşı ${say(carsiAdayi)}`,
    `wikidata ${say((a) => a.etiketler.wikidata)} · opening_hours ${say((a) => a.etiketler.opening_hours)}${ad !== undefined ? ` · adla bulunan yol ${say((a) => adlaBulunanYol(a, ad))}` : ''}`,
    `şifreli sonuç: icerik-sonuc/${ortam.GITHUB_RUN_ID}`,
  ];
  duyuru('notice', 'OSM adayları', satir);
  await ozet(['### OSM adayları', ...satir.map((x) => `- ${x}`)]);
}


/**
 * Bir şehrin eşleştirme adayları: kareler sırayla sorulur, OSM kimliğiyle tekilleştirilir. Bir kare düşerse şehir hatalıdır.
 * `bitis`: koşu bütçesinin sonu (#266 KK4); dolarsa `SureBittiHatasi`. `ilerleme.kare`: sorulan kare sayısı (özet için).
 */
async function eslemeAdaylari(merkez, yaricap, bitis, ilerleme) {
  const adaylar = new Map();
  const kareler = eslemeKareleri(merkez, yaricap);
  ilerleme.toplamKare = kareler.length;
  for (const [i, kare] of kareler.entries()) {
    if (i) await bekle(1000);
    const veri = await overpassYeniden(eslemeSorgusu(kare), { bitis });
    ilerleme.kare = i + 1;
    for (const e of veri.elements ?? []) {
      const konum = osmOgeKonumu(e);
      const a = {
        osm: `${e.type}/${e.id}`,
        adlar: [e.tags?.name, e.tags?.['name:tr'], e.tags?.['name:en'], e.tags?.alt_name, e.tags?.official_name].filter(Boolean),
        ...konum,
      };
      if (a.adlar.length && konum) adaylar.set(a.osm, a);
    }
  }
  return [...adaylar.values()];
}

/**
 * Konumu Google'dan (google_30g) olan içerik satırları, şehirleriyle. Ad ve konum yalnız bellekte kalır, yazdırılmaz.
 * #205 Parça 1: konumu boşalmış (gece temizliği) satır eşleştirilemez (150 m denetimi konum ister), alınmaz; sayısı
 * `konum_kaynagi_kontrol()`'ün `konumsuz`unda. Konumu boşalmış şehrin merkezi yok sayılır (`Number(null)` 0 olurdu).
 */
async function googleSatirlari() {
  const satirlar = await sql(`
    select 'sehirler' as tablo, s.id, s.id as sehir_id, s.ad, s.lat, s.lng from public.sehirler s where s.konum_kaynagi = 'google_30g' and s.lat is not null
    union all
    select 'yerler', y.id, y.sehir_id, y.ad, y.lat, y.lng from public.yerler y where y.konum_kaynagi = 'google_30g' and y.lat is not null
    union all
    select 'gezi_duraklari', d.id, g.sehir_id, d.ad, d.lat, d.lng
      from public.gezi_duraklari d join public.gezi_gunleri gg on gg.id = d.gezi_gun_id join public.geziler g on g.id = gg.gezi_id
     where d.konum_kaynagi = 'google_30g' and d.lat is not null`);
  const merkezler = new Map((await sql('select id, slug, lat, lng from public.sehirler')).map((s) => [s.id, { slug: s.slug, lat: s.lat == null ? Number.NaN : Number(s.lat), lng: s.lng == null ? Number.NaN : Number(s.lng) }]));
  return { satirlar: satirlar.map((s) => ({ ...s, lat: Number(s.lat), lng: Number(s.lng) })), merkezler };
}

/**
 * #205 KK3: mevcut google_30g satırlar OSM eşleşmesiyle taşınır (ad + node'da OSM merkezi en çok 150 m). #424/#733: alan
 * (way/relation) eşleşmeleri sınır kutusuyla gönderilir, veritabanı kutuya ≤ 500 m kuralını yeniden denetler; yalnız bu kuralı
 * geçemeyenler (kutu yok ya da köşegeni 5 km'den büyük) gönderilmez, "elle işaretle" diye raporlanır. Şehir başına, şehir merkezi çevresindeki
 * daire en çok 6 km'lik karelere bölünüp sorulur; satır koordinatı dışarı gönderilmez, eşleştirme yerelde yapılır. Google'a gidilmez.
 * KURU (varsayılan): eşleştirir, icerik_konum_osm_esle'yi çağırır ve geri alır; yalnız sayılar raporlanır.
 * Eşleşmeyenler tablo başına sayı ve satır kimliğiyle (uuid) özete girer; ad ve koordinat yazılmaz.
 */
/** #266 KK4: osm-esle koşusunun toplam süre bütçesi (iş akışı 30 dk'da kesilir; özet yazılacak pay kalır). */
const OSM_ESLE_BUTCE_MS = 25 * 60_000;

async function osmEsle() {
  const { satirlar, merkezler } = await googleSatirlari();
  const TABLOLAR = ['sehirler', 'yerler', 'gezi_duraklari'];
  const sayi = Object.fromEntries(TABLOLAR.map((t) => [t, { toplam: 0, eslesen: 0, elle: [], eslesmeyen: [] }]));
  const eslesmeler = [];
  const sehirSatirlari = new Map();
  for (const s of satirlar) {
    if (!sehirSatirlari.has(s.sehir_id)) sehirSatirlari.set(s.sehir_id, []);
    sehirSatirlari.get(s.sehir_id).push(s);
  }
  const hataliSehir = [];
  const sehirOzeti = [];
  let merkezsiz = 0;
  // #266 KK4: koşunun toplam süre bütçesi; dolunca kalan şehirler hatalı sayılır, özet yine yazılır.
  const bitis = Date.now() + OSM_ESLE_BUTCE_MS;
  for (const [sehirId, liste] of sehirSatirlari) {
    const merkez = merkezler.get(sehirId);
    // #266 KK5: şehir merkezi yoksa satırlar atlanır ve sayılır (eşleşmeyen sayılmaz; yeniden denenecek bir Overpass hatası değil).
    if (!merkez || !Number.isFinite(merkez.lat) || !Number.isFinite(merkez.lng)) {
      merkezsiz += liste.length;
      continue;
    }
    let adaylar = [];
    const ilerleme = { kare: 0, toplamKare: 0 };
    const basla = Date.now();
    let durum = 'tamam';
    if (basla >= bitis) {
      durum = 'bütçe doldu';
      hataliSehir.push(merkez.slug);
    } else {
      try {
        adaylar = await eslemeAdaylari(merkez, eslemeYaricapi(merkez, liste), bitis, ilerleme);
      } catch (e) {
        // Yalnız Overpass/ağ hatası ve bütçe yakalanır; kod hatası koşuyu durdurur.
        if (!(e instanceof OverpassHatasi) && !(e instanceof SureBittiHatasi)) throw e;
        durum = e instanceof SureBittiHatasi ? 'bütçe doldu' : `hatalı (${e.durum ?? 'ağ'})`;
        hataliSehir.push(merkez.slug);
      }
    }
    sehirOzeti.push(`| ${merkez.slug} | ${ilerleme.kare}/${ilerleme.toplamKare} | ${Math.round((Date.now() - basla) / 1000)} sn | ${durum} |`);
    // #733: alan eşleşmesi kutusuyla gönderilir; veritabanı kuralını geçemeyen (kutusuz ya da kutusu 5 km'den büyük) ayrı sayılır.
    for (const s of liste) sayi[s.tablo].toplam += 1;
    const ayrim = osmEsleAyir(liste, adaylar);
    for (const e of ayrim.eslesmeler) {
      sayi[e.tablo].eslesen += 1;
      eslesmeler.push(e);
    }
    for (const e of ayrim.elle) sayi[e.tablo].elle.push(`${e.id} → ${e.osm_id}`);
    for (const e of ayrim.eslesmeyen) sayi[e.tablo].eslesmeyen.push(e.id);
  }
  const sonuc = eslesmeler.length
    ? await yazanCagri(`public.icerik_konum_osm_esle('${JSON.stringify(eslesmeler).replace(/'/g, "''")}'::jsonb)`, 'osm-esle')
    : { yazilan: {}, atlanan: {} };
  const satir = TABLOLAR.map(
    (t) =>
      `${t}: google_30g ${sayi[t].toplam} · eşleşen ${sayi[t].eslesen} · ${KURU ? 'yazılacak' : 'yazılan'} ${sonuc.yazilan?.[t] ?? 0} · atlanan ${sonuc.atlanan?.[t] ?? 0} · alan eşleşmesi (elle) ${sayi[t].elle.length} · eşleşmeyen ${sayi[t].eslesmeyen.length}`,
  );
  const elleSayi = TABLOLAR.reduce((n, t) => n + sayi[t].elle.length, 0);
  if (elleSayi) satir.push(`alan eşleşmesi ${elleSayi}: sınır kutusu yok ya da 5 km'den büyük, veritabanı kabul etmez, gönderilmedi — BO'da elle işaretle (özette kimlikler)`);
  if (hataliSehir.length) satir.push(`Overpass yanıt vermedi ya da bütçe doldu (bu şehirlerin satırları eşleşmeyen sayıldı): ${hataliSehir.join(', ')}`);
  if (merkezsiz) satir.push(`şehir merkezi olmadığı için atlanan satır: ${merkezsiz}`);
  satir.push(KURU ? 'KURU: yazılmadı (işlem geri alındı)' : 'yazıldı');
  duyuru(hataliSehir.length ? 'warning' : 'notice', 'OSM eşleştirmesi', satir);
  await ozet([
    '### OSM eşleştirmesi (#205 KK3)',
    ...satir.map((x) => `- ${x}`),
    '',
    '#### Şehirler (#266 KK4)',
    '| Şehir | Kare | Süre | Durum |',
    '|---|---|---|---|',
    ...sehirOzeti,
    '',
    '#### Alan eşleşmesi, sınır kutusu yok ya da 5 km\'den büyük — BO\'da elle işaretle (satır kimliği → OSM kimliği; #733)',
    ...TABLOLAR.flatMap((t) => (sayi[t].elle.length ? [`- ${t}: ${sayi[t].elle.join(', ')}`] : [])),
    '',
    '#### Eşleşmeyen satırlar (kimlik)',
    ...TABLOLAR.flatMap((t) => (sayi[t].eslesmeyen.length ? [`- ${t}: ${sayi[t].eslesmeyen.join(', ')}`] : [])),
  ]);
}

/** Planın mekan rehberleri: icerik/yerler/<şehir>/<rehber>.md (yoksa haritada yok; doğrulayıcı HATA verir). */
async function rehberleriOku(plan) {
  const sehir = plan.sehir?.yeni?.slug ?? plan.sehir?.slug;
  const rehberler = new Map();
  if (!SEHIR_SLUG.test(sehir ?? '')) return rehberler;
  for (const g of plan.gunler ?? []) {
    for (const d of g.duraklar ?? []) {
      if (typeof d?.rehber !== 'string' || !REHBER_DOSYA.test(d.rehber) || rehberler.has(d.rehber)) continue;
      try {
        rehberler.set(d.rehber, await readFile(`icerik/yerler/${sehir}/${d.rehber}.md`, 'utf8'));
      } catch {
        // dosya yok: doğrulayıcı HATA verir
      }
    }
  }
  return rehberler;
}

async function yukle() {
  const plan = await planOku();
  const { yeniden } = istekAl();
  const rehberler = await rehberleriOku(plan);
  const { slug: ilSlug, il } = await ilListesiOku(plan);
  const { hatalar, uyarilar } = planDenetle(plan, { rehberler, il, ilSlug });
  if (hatalar.length) {
    duyuru('error', `HATA (${hatalar.length}) · ${plan.gezi.slug}`, hatalar);
    throw new HatHatasi(`plan dosyasında ${hatalar.length} hata; yüklenmedi`);
  }

  // #345 KK2: kapak lisansları Google'dan ve yazmadan önce, kuru çalıştırmada da denetlenir.
  const kapaklar = await kapakHazirla(plan);
  // #882 KK2: kapak önerilerinin Commons beyanı da Google'dan önce denetlenir (lisans Commons'takiyle aynı olmalı).
  const oneriler = await oneriHazirla(plan);

  const idler = detayIdleri(plan);
  if (idler.length > EN_COK_DETAY) throw new HatHatasi(`en çok ${EN_COK_DETAY} mekan`);
  // #323 KK1: önce OSM (yeniden denemeyle), sonra Google detayı; Overpass düşerse Google'a istek gitmez.
  let konum;
  try {
    konum = await yuklemeKonumlari(plan, { googleFn: google });
  } catch (e) {
    if (e instanceof OsmOkumaHatasi) throw new HatHatasi(e.message);
    throw e;
  }
  const { osmKonumlari, yerler } = konum;
  const detaylar = new Map(yerler.filter((y) => !y.hata).map((y) => [y.place_id, y]));
  // #335: boş işletme durumu UYARI; CLOSED_* ve bilinmeyen değer HATA.
  const { hatalar: sorunlar, uyarilar: durumUyarilari } = mekanDurumuDenetle(idler, yerler, plan.sehir?.yeni?.place_id);
  if (sorunlar.length) {
    duyuru('error', `Mekan sorunu (${sorunlar.length}) · ${plan.gezi.slug}`, sorunlar);
    throw new HatHatasi('kapalı ya da bulunamayan mekan var; yüklenmedi');
  }

  // #205 KK2: OSM adayı olan duraklarda konum OSM'den (süresiz, atıfla); aday Google'daki yerle aynı mekan olmalı (node ≤ 150 m; #424 alan: sınır kutusunun içinde ya da kutuya ≤ 500 m).
  const osmSorunlari = osmKonumDenetle(plan, detaylar, osmKonumlari);
  if (osmSorunlari.length) {
    duyuru('error', `OSM sorunu (${osmSorunlari.length}) · ${plan.gezi.slug}`, osmSorunlari);
    throw new HatHatasi('OSM adayı bulunamadı ya da Google konumundan uzak; yüklenmedi');
  }

  const gun = gunleriDenetle(plan, detaylar, { osmKonumlari });
  const tumUyarilar = [...uyarilar, ...durumUyarilari, ...gun.uyarilar];
  duyuru('warning', `UYARI (${tumUyarilar.length}) · ${plan.gezi.slug}`, tumUyarilar);

  const yukleme = yuklemeVerisi(plan, detaylar, rehberler, osmKonumlari);
  const veri = JSON.stringify(yukleme);
  const durakSayisi = yukleme.gunler.reduce((t, g) => t + g.duraklar.length, 0);
  const osmDurak = yukleme.gunler.reduce((t, g) => t + g.duraklar.filter((d) => d.osm_id).length, 0);
  const etiket = dolarEtiketi(veri);
  const r = await yazanCagri(`public.icerik_gezi_taslak_yukle(${etiket}${veri}${etiket}::jsonb, ${yeniden === true})`, veri);
  // #311 (A2): eski yükleme fonksiyonu gelis'i sessizce yutmasın. KURU değilse yazılmış olur; gezi taslak kalır, düzeltip yeniden yüklenir.
  const gelisHatasi = gelisYazimHatasi(yukleme, r);
  if (gelisHatasi) {
    duyuru('error', `gelis · ${plan.gezi.slug}`, [gelisHatasi]);
    throw new HatHatasi(gelisHatasi);
  }

  const gunSatirlari = gun.gunler.map((g, i) => `${i + 1}. gün · ${g.durak} durak · ${g.sure} dk durak + ${g.yurume} dk yürüme${g.arac ? ` + ${g.arac} dk araç` : ''} · tahmini bitiş ${g.bitis}`);
  const satir = [
    `${KURU ? 'KURU: denetimler geçti, hiçbir şey yazılmadı' : 'YÜKLENDİ (taslak)'} · ${r.slug} · gezi_id ${r.gezi_id}${KURU ? ' (geri alındı)' : ''}`,
    `${r.gun_sayisi} gün · ${r.mekan_sayisi} durak · yazıda ${r.yazidaki_mekan} mekan izi · ${r.yeniden ? 'yeniden yazıldı' : 'yeni'}${r.yeni_sehir ? ' · yeni şehir (taslak)' : ''} · updated_at ${r.updated_at}`,
    `mekan rehberi: ${r.rehber_yazilan ?? 0} yazıldı (${r.yer_acilan ?? 0} yeni taslak yer) · atlanan ${(r.rehber_atlanan ?? []).length}${(r.rehber_atlanan ?? []).length ? ` (yayında ya da dolu: ${r.rehber_atlanan.join(', ')})` : ''}`,
    `amaç: ${r.amac_yazilan ?? 0} yere yazıldı · atlanan ${(r.amac_atlanan ?? []).length}${(r.amac_atlanan ?? []).length ? ` (yer satırı yok, yayında ya da dolu: ${r.amac_atlanan.join(', ')})` : ''}`,
    `konum: ${osmDurak} durak OSM · ${durakSayisi - osmDurak} durak Google (30 gün)`,
    ...gunSatirlari,
    ...(KURU ? [] : [`BO: ${editorLinki(r.gezi_id)}`]),
  ];
  duyuru('notice', `${KURU ? 'Kuru yükleme' : 'Yükleme'} · ${r.slug}`, satir);
  await ozet([`### ${KURU ? 'Kuru yükleme' : 'Yükleme'}`, ...satir.map((s) => `- ${s}`), ...tumUyarilar.map((u) => `- UYARI: ${u}`)]);
  if (!KURU && kapaklar.length) await kapaklariYukle(plan, kapaklar);
  else if (kapaklar.length) duyuru('notice', `Kapak · ${plan.gezi.slug}`, [`KURU: ${kapaklar.length} kapağın lisansı uygun; indirilmedi, yazılmadı`]);
  await onerileriYukle(oneriler, plan.gezi.slug);
  if (!KURU) await kontrol(r.slug);
  // #197: yeni şehir kimliğiyle açılır (place_id plandan; saat dilimi ve ülke kodu tek hafif yer isteğiyle). Olmazsa yükleme
  // bozulmaz: `sehirler` işlemi sonra doldurur.
  if (!KURU && r.yeni_sehir) {
    const yeni = plan.sehir.yeni;
    const konum = detaylar.get(yeni.place_id);
    let sonuc = 'yazıldı';
    try {
      const k = konum ? await sehirKimligiCoz({ ad: yeni.ad, lat: konum.lat, lng: konum.lng }, yeni.place_id) : null;
      if (!konum) sonuc = 'doldurulamadı: şehrin Google detayı yok';
      else if (!k) sonuc = 'doldurulamadı: eşleşmedi';
      else if (!(await sehirKimligiYaz(yeni.slug, k))) sonuc = 'doldurulamadı: yazılmadı';
    } catch (e) {
      sonuc = `doldurulamadı: ${e instanceof HatHatasi ? e.message : 'hata'}`;
    }
    // #368 KK4: hata yutulmaz — duyuru `error`, özette HATA (gezi yüklendi; `sehirler kuru=false` tekrar dener).
    const tamam = sonuc === 'yazıldı';
    duyuru(tamam ? 'notice' : 'error', `Şehir kimliği · ${yeni.slug}`, [tamam ? sonuc : `${sonuc} (sehirler kuru=false ile tekrar dene)`]);
    await ozet([`- ${tamam ? '' : 'HATA: '}şehir kimliği · ${yeni.slug}: ${sonuc}`]);
  }
}

/** #345 KK2: plandaki Commons kapaklarının lisansı; uygun olmayan varsa yükleme hiç başlamaz. */
async function kapakHazirla(plan) {
  const istekler = kapakIstekleri(plan);
  if (!istekler.length) return [];
  let bilgi;
  try {
    bilgi = await commonsBilgisi(istekler.map((i) => i.dosya));
  } catch (e) {
    throw new HatHatasi(`kapak bilgisi Commons'tan okunamadı (${e.message}); yüklenmedi`);
  }
  const { hatalar, hazir } = kapakDenetimi(istekler, bilgi);
  if (hatalar.length) {
    duyuru('error', `Kapak sorunu (${hatalar.length}) · ${plan.gezi.slug}`, hatalar);
    throw new HatHatasi('kapak lisansı uygun değil ya da dosya bulunamadı; yüklenmedi');
  }
  return hazir;
}

/** Commons'ın 1280 px standart küçük boyunu (#916) indirir, `icerik` kovasına koyar (aynı dosya aynı yol), sonra kapak alanlarını yazar. */
async function kapaklariYukle(plan, kapaklar) {
  const anahtar = await servisAnahtari();
  const yuklenen = [];
  const sorun = [];
  for (const k of kapaklar) {
    try {
      const govde = await kapakIndir(k.kucukUrl);
      const koy = await fetch(`${PROJE_URL}/storage/v1/object/icerik/${k.yol}`, {
        method: 'POST',
        headers: { authorization: `Bearer ${anahtar}`, apikey: anahtar, 'content-type': k.mime, 'x-upsert': 'true' },
        body: govde,
      });
      if (!koy.ok) throw new Error(`kova ${koy.status}`);
      yuklenen.push(k);
    } catch (e) {
      sorun.push(`${k.hedef} · ${k.dosya}: ${e.message}`);
    }
  }
  let yazim = { yazilan: 0, atlanan: [] };
  if (yuklenen.length) {
    const veri = JSON.stringify(kapakVerisi(plan, yuklenen, PROJE_URL));
    const etiket = dolarEtiketi(veri);
    yazim = jsonAl((await sql(`select public.icerik_kapak_yaz(${etiket}${veri}${etiket}::jsonb) as r`))[0].r);
  }
  const satir = [
    `${yuklenen.length}/${kapaklar.length} kapak kovaya kondu · ${yazim.yazilan} satıra yazıldı · ${(yazim.atlanan ?? []).length} atlandı (Ece'nin kapağı ya da yayında)`,
    ...yuklenen.map((k) => `${k.hedef} · ${k.dosya} · ${k.lisans}`),
  ];
  duyuru(sorun.length ? 'warning' : 'notice', `Kapak · ${plan.gezi.slug}`, [...satir, ...sorun]);
  await ozet(['### Kapak', ...satir.map((s) => `- ${s}`), ...sorun.map((s) => `- UYARI: ${s}`)]);
}

/** #882 KK2: plandaki kapak önerileri; Commons önerisinin lisansı, yazarı ve dosyası Commons API'den denetlenir (Pexels'te API yok). */
async function oneriHazirla(plan) {
  const { istekler, hatalar } = await onerileriHazirla(plan, { commonsBilgisiFn: commonsBilgisi });
  if (hatalar.length) {
    duyuru('error', `Kapak önerisi sorunu (${hatalar.length})`, hatalar);
    throw new HatHatasi('kapak önerisinin lisansı ya da yazarı Commons ile uyuşmuyor ya da dosya yok; yüklenmedi');
  }
  return istekler;
}

/**
 * #882 KK2 · adım (c): önceki iki secret'sız adımın (a: `kapak-indir.mjs` indirir, b: `gorsel-isle.cjs` ayrı kullanıcıyla
 * WebP yapar) çıktısını `KAPAK_DIZIN/webp/`den alır. Önerinin bilgisi (yol, lisans, atıf) dosyadan değil plandan gelir;
 * dosya yalnız WebP ve ≤ 5 MB ise ÖZEL `kapak-aday` kovasına konur (onaysız aday; uygulama göremez) ve `kapak_onerileri`'ne
 * satır yazılır. KURU: yalnız denetim. Bir öneri eksikse diğerleri devam eder (UYARI).
 */
async function onerileriYukle(oneriler, etiket) {
  if (!oneriler.length) return;
  if (KURU) {
    duyuru('notice', `Kapak önerisi · ${etiket}`, [`KURU: ${oneriler.length} önerinin biçimi ve lisansı uygun; indirilmedi, yazılmadı`]);
    return;
  }
  const dizin = ortam.KAPAK_DIZIN;
  if (!dizin) throw new HatHatasi('KAPAK_DIZIN yok (indirme ve çevirme adımları çalışmadı)');
  const anahtar = await servisAnahtari();
  const yuklenen = [];
  const sorun = [];
  for (const o of oneriler) {
    try {
      let webp;
      try {
        webp = await readFile(path.join(dizin, 'webp', `${dosyaAdi(o.yol)}.webp`));
      } catch {
        throw new Error('indirilemedi ya da çevrilemedi');
      }
      if (!webpGecerli(webp)) throw new Error("WebP değil ya da 5 MB'tan büyük");
      const koy = await fetch(`${PROJE_URL}/storage/v1/object/${ADAY_KOVA}/${o.yol}`, {
        method: 'POST',
        headers: { authorization: `Bearer ${anahtar}`, apikey: anahtar, 'content-type': 'image/webp', 'x-upsert': 'true' },
        body: webp,
      });
      if (!koy.ok) throw new Error(`kova ${koy.status}`);
      yuklenen.push(o);
    } catch (e) {
      sorun.push(`${o.hedef} ${o.slug} öneri ${o.sira} (${o.kaynak}): ${e.message}`);
    }
  }
  let eklenen = 0;
  let varOlan = 0;
  for (const veri of oneriVerisi(yuklenen)) {
    const metin = JSON.stringify(veri);
    const e = dolarEtiketi(metin);
    try {
      const r = jsonAl((await sql(`select public.icerik_kapak_onerisi_yaz(${e}${metin}${e}::jsonb) as r`))[0].r);
      eklenen += r.eklenen;
      varOlan += r.var_olan;
    } catch (h) {
      sorun.push(`${veri.hedef} ${veri.slug}: ${h instanceof HatHatasi ? h.message : 'yazılamadı'}`);
    }
  }
  const satir = [
    `${yuklenen.length}/${oneriler.length} öneri aday kovasına kondu (WebP, ≤ 1600 px) · ${eklenen} yeni satır · ${varOlan} zaten vardı`,
    ...yuklenen.map((o) => `${o.hedef} ${o.slug} · ${o.sira}. öneri · ${o.kaynak} · ${o.lisans}`),
    `BO: ${YONETIM_URL}/yonetim/kapaklar`,
  ];
  duyuru(sorun.length ? 'warning' : 'notice', `Kapak önerisi · ${etiket}`, [...satir, ...sorun]);
  await ozet(['### Kapak önerileri', ...satir.map((s) => `- ${s}`), ...sorun.map((s) => `- UYARI: ${s}`)]);
}

/**
 * #882 KK6: yalnız kapak önerileri — gezi plan dosyası (`icerik/geziler/<slug>.json`) ya da kapak dosyası
 * (`icerik/kapaklar/<gezi ya da şehir slug>.json`: {"surum": 1, "gezi"?: {"slug", "kapak_onerileri"}, "sehir"?: {…}}). Gezi ya da şehir
 * yayında olsa da öneri eklenir (kapak değişmez; Ece BO'da onaylar). Google'a gidilmez; gezi yeniden yüklenmez.
 */
async function kapakOneri() {
  const dosya = (ortam.DOSYA ?? '').trim();
  const m = /^icerik\/(geziler|kapaklar)\/([a-z0-9-]{2,80})\.json$/.exec(dosya);
  if (!m) throw new HatHatasi('dosya: icerik/geziler/<slug>.json ya da icerik/kapaklar/<şehir slug>.json olmalı');
  const plan = JSON.parse(await readFile(dosya, 'utf8'));
  const sehirSlug = plan?.sehir?.yeni?.slug ?? plan?.sehir?.slug;
  const hatalar = kapakOnerileriDenetle(plan);
  if (m[1] === 'geziler' && plan?.gezi?.slug !== m[2]) hatalar.push('dosya adı gezi.slug ile aynı olmalı');
  if (m[1] === 'kapaklar') {
    if (![plan?.gezi?.slug, sehirSlug].includes(m[2])) hatalar.push('kapaklar dosyası: dosya adı gezi.slug ya da sehir.slug ile aynı olmalı');
    const fazla = [
      ...Object.keys(plan ?? {}).filter((k) => !['surum', 'gezi', 'sehir'].includes(k)),
      ...['gezi', 'sehir'].flatMap((h) => Object.keys(plan?.[h] ?? {}).filter((k) => !['slug', 'kapak_onerileri'].includes(k)).map((k) => `${h}.${k}`)),
    ];
    if (fazla.length) hatalar.push(`kapaklar dosyasında yalnız surum, gezi/sehir.slug ve kapak_onerileri olur (fazla: ${fazla.join(', ')})`);
  }
  if (plan?.gezi?.kapak_onerileri && !SLUG.test(plan.gezi.slug ?? '')) hatalar.push('gezi.slug geçersiz');
  if (plan?.sehir?.kapak_onerileri && !SEHIR_SLUG.test(sehirSlug ?? '')) hatalar.push('sehir.slug geçersiz');
  if (!plan?.gezi?.kapak_onerileri && !plan?.sehir?.kapak_onerileri) hatalar.push('kapak_onerileri yok (gezi ya da sehir)');
  if (hatalar.length) {
    duyuru('error', `HATA (${hatalar.length}) · ${m[2]}`, hatalar);
    throw new HatHatasi(`dosyada ${hatalar.length} hata; yüklenmedi`);
  }
  await onerileriYukle(await oneriHazirla(plan), m[2]);
}

async function kontrol(slug = slugAl()) {
  const k = jsonAl((await sql(`select public.icerik_gezi_kontrol('${slug}') as k`))[0].k);
  if (!k) throw new HatHatasi(`gezi bulunamadı: ${slug}`);
  const satir = [
    `${k.slug} · ${k.durum} (yayin=${k.yayin}, yayin_at=${k.yayin_at ?? 'boş'}) · gezi_id ${k.gezi_id}`,
    `${k.gun_sayisi} gün · ${k.mekan_sayisi} durak (gün başına ${k.gunler.map((g) => g.durak).join('/')}) · place_id eksik ${k.place_id_eksik}`,
    `yazıdaki mekan: ${k.mekan_kart} kart, ${k.mekan_satir} bağlantı · foto ${k.foto} · kapak ${k.kapak ? 'var' : 'yok'}`,
    `mekan rehberi: ${k.rehber_dolu} durakta dolu (${k.rehber_yayinda} yayında) · ${k.yer_yok} durağın yer satırı yok`,
    `şehir ${k.sehir} (${k.sehir_yayin ? 'yayında' : 'taslak'}) · updated_at ${k.updated_at}`,
    `BO: ${editorLinki(k.gezi_id)}`,
  ];
  duyuru('notice', `Kontrol · ${k.slug}`, satir);
  await ozet(['### Kontrol', ...satir.map((s) => `- ${s}`)]);
}

async function sil() {
  const slug = slugAl();
  const r = await yazanCagri(`public.icerik_gezi_taslak_sil('${slug}')`, slug);
  const satir = `${KURU ? 'KURU: silinebilir, silinmedi' : 'SİLİNDİ'} · ${r.slug} · gezi_id ${r.gezi_id} · ${r.gun_sayisi} gün · ${r.mekan_sayisi} durak`;
  duyuru('notice', `${KURU ? 'Kuru silme' : 'Silme'} · ${r.slug}`, satir);
  await ozet([`### ${KURU ? 'Kuru silme' : 'Silme'}`, `- ${satir}`]);
}

// ---------------------------------------------------------------- kesfet-olc (#190 / #189 Ek 1)

// Ölçüm noktaları: issue'daki üç bölge. Sabit; istekle değişmez (log herkese açık, yalnız bu adlar ve sayılar yazılır).
const OLCUM_NOKTALARI = [
  { ad: 'Düzce merkez', lat: 40.8438, lng: 31.1565 },
  { ad: 'Eskişehir Odunpazarı', lat: 39.7637, lng: 30.5263 },
  { ad: 'İstanbul Sultanahmet', lat: 41.0055, lng: 28.9768 },
];
// supabase/functions/_shared/google.ts ile aynı kümeler (TURISTIK_BIRINCIL, ibadet tipleri, Turistik varsayılan eşiği).
const OLCUM_TURISTIK = new Set(['tourist_attraction', 'historical_landmark', 'historical_place', 'cultural_landmark', 'monument', 'sculpture', 'castle', 'museum', 'art_museum', 'history_museum', 'art_gallery', 'observation_deck']);
const OLCUM_IBADET = new Set(['mosque', 'church', 'synagogue', 'place_of_worship', 'hindu_temple']);
const OLCUM_ESIK = { yorum: 50, puan: 3.8 };
// Kaçan ibadet yerlerinden bilinenler: etiket bizim listemizden yazılır (Google'ın ad metni loga girmez). Sıra önemli.
const BILINEN_IBADET = [
  [/k[üu][çc][üu]k ayasofya|little hagia/i, 'Küçük Ayasofya'],
  [/ayasofya|hagia sophia/i, 'Ayasofya'],
  [/sultan ?ahmet|blue mosque/i, 'Sultanahmet Camii'],
  [/s[üu]leymaniye/i, 'Süleymaniye'],
  [/r[üu]stem pa[şs]a/i, 'Rüstem Paşa'],
  [/yeni cami|new mosque/i, 'Yeni Cami'],
  [/kur[şs]unlu/i, 'Kurşunlu'],
  [/alaeddin/i, 'Alaeddin Camii'],
];

/** Bir Turistik cevabının sayıları (yer adı, puan, koordinat yazılmaz). */
export function turistikSayilari(yerler) {
  const yorumda = (y) => (y.puan_sayisi ?? 0) >= OLCUM_ESIK.yorum;
  const esikte = (y) => yorumda(y) && (y.puan ?? 0) >= OLCUM_ESIK.puan;
  const s = { toplam: yerler.length, turistik: 0, turistikEsikte: 0, turistikYorumAlti: 0, turistikPuanAlti: 0, ibadet: 0, ibadetEsikte: 0, bilinen: [], diger: 0 };
  for (const y of yerler) {
    if (OLCUM_TURISTIK.has(y.primary_type)) {
      s.turistik += 1;
      if (esikte(y)) s.turistikEsikte += 1;
      else if (!yorumda(y)) s.turistikYorumAlti += 1;
      else s.turistikPuanAlti += 1;
    } else if (OLCUM_IBADET.has(y.primary_type)) {
      s.ibadet += 1;
      if (esikte(y)) {
        s.ibadetEsikte += 1;
        s.bilinen.push(BILINEN_IBADET.find(([desen]) => desen.test(y.ad ?? ''))?.[1] ?? 'diğer');
      }
    } else s.diger += 1;
  }
  return s;
}

/**
 * Yayındaki places-nearby'ye noktalar × yarıçaplar için Turistik isteği atar ve sayıları yazar. "İbadet (eşikte)" = birincil tipi
 * ibadet yeri olup Turistik eşiğini geçen yer: `includedPrimaryTypes` isteğinde gelmez (kaçan tarihî cami). Her istek
 * places-nearby sayacına 1 çağrı (önbellekte değilse 1 Google isteği) olarak yazılır.
 */
async function kesfetOlc() {
  const istek = istekAl();
  const yaricaplar = (Array.isArray(istek.yaricaplar) ? istek.yaricaplar : [1000, 3000]).map(Number).filter((r) => Number.isFinite(r) && r >= 100 && r <= 15000).slice(0, 3);
  if (!yaricaplar.length) throw new HatHatasi('yaricaplar: 100–15000 m arası 1–3 sayı');
  const anahtar = await servisAnahtari();
  const satirlar = [];
  const toplam = { istek: 0, google: 0, ibadetEsikte: 0 };
  for (const n of OLCUM_NOKTALARI) {
    for (const r of yaricaplar) {
      const cevap = await fetch(`${PROJE_URL}/functions/v1/places-nearby`, {
        method: 'POST',
        headers: { authorization: `Bearer ${anahtar}`, apikey: anahtar, 'content-type': 'application/json' },
        body: JSON.stringify({ merkez: { lat: n.lat, lng: n.lng }, yaricapM: r, cip: 'turistik', enFazla: 20 }),
      });
      toplam.istek += 1;
      const j = await cevap.json().catch(() => ({}));
      if (!cevap.ok) throw new HatHatasi(`places-nearby ${cevap.status}: ${typeof j.hata === 'string' ? j.hata.slice(0, 200) : 'hata'}`);
      if (!j.onbellek) toplam.google += 1;
      const s = turistikSayilari(Array.isArray(j.yerler) ? j.yerler : []);
      toplam.ibadetEsikte += s.ibadetEsikte;
      satirlar.push(
        `| ${n.ad} | ${r} m | ${s.toplam} | ${s.turistik} (${s.turistikEsikte}; yorum < ${OLCUM_ESIK.yorum}: ${s.turistikYorumAlti}, puan < ${OLCUM_ESIK.puan}: ${s.turistikPuanAlti}) | ${s.ibadet} (${s.ibadetEsikte}${s.bilinen.length ? `: ${s.bilinen.join(', ')}` : ''}) | ${s.diger} |${j.onbellek ? ' önbellek' : ''}`,
      );
    }
  }
  const baslik = '| Nokta | Yarıçap | Sonuç | Turistik birincil (eşikte; eşik altı nedeni) | İbadet birincil (eşikte: bilinenler) | Diğer |';
  duyuru('notice', 'Keşfet ölçümü', [baslik, ...satirlar, `istek ${toplam.istek} · Google ${toplam.google} · eşikte ibadet toplamı ${toplam.ibadetEsikte}`]);
  await ozet(['### Keşfet · Turistik ölçümü', '', baslik, '|---|---|---|---|---|---|', ...satirlar, '', `- istek ${toplam.istek} · Google ${toplam.google} · eşikte ibadet toplamı ${toplam.ibadetEsikte}`]);
}

// ---------------------------------------------------------------- #401 KK3: il önerileri

/**
 * `il`: icerik/iller/<il>.json doğrulanır, konumlar OSM'den okunur, liste BO'ya taslak yüklenir. #974 KK1: OSM kimliği olmayan
 * ve place_id'li satırın konumu `kuru=false` iken `icerik-google` `konum` ile alınır (Place Details Essentials, yalnız
 * `location`; satır başına tek istek) ve `google_30g` yazılır; kuru çalıştırmada bunlar için Google'a gidilmez. #1442: OSM'li
 * ve place_id'li satırın Google konumu (aynı istek) kuru dahil alınır; OSM konumuna 150 m'den uzaksa liste yüklenmez.
 * #1442 KK3a: liste yayındaysa `kuru=true` yalnız kimlik denetimini yapar (yükleme fonksiyonu çağrılmaz); `kuru=false` reddedilir.
 * Log ve özette sayı; kimlik satırlarında yalnız sıra kodu, place_id ve yuvarlanmış metre (ad ve koordinat basılmaz).
 */
async function ilYukle() {
  const dosya = (ortam.DOSYA ?? '').trim();
  if (!/^icerik\/iller\/[a-z0-9-]{2,60}\.json$/.test(dosya)) throw new HatHatasi('dosya: icerik/iller/<il>.json olmalı');
  const veri = JSON.parse(await readFile(dosya, 'utf8'));
  const { hatalar, uyarilar } = ilDenetle(veri, { dosyaSlug: path.basename(dosya, '.json'), kuru: KURU });
  if (hatalar.length) {
    duyuru('error', `HATA (${hatalar.length}) · il ${veri?.slug ?? ''}`, hatalar);
    throw new HatHatasi(`il dosyasında ${hatalar.length} hata; yüklenmedi`);
  }
  duyuru('warning', `UYARI (${uyarilar.length}) · il ${veri.slug}`, uyarilar);
  let osmKonumlari;
  try {
    osmKonumlari = await osmKonumlariOku(ilOsmIdleri(veri));
  } catch (e) {
    if (e instanceof OsmOkumaHatasi) throw new HatHatasi(e.message);
    throw e;
  }
  // #974 KK1: OSM'den sonra; Overpass düşerse Google'a istek gitmez. Bütçe doluysa (429) iş durur, liste yazılmaz.
  // #1442 KK-ek1 · KK3a: ön denetim, Google konumu, kimlik denetimi ve iki kapı `ilKimlikAdimi`'nda (saf, testli).
  let adim;
  try {
    adim = await ilKimlikAdimi({
      veri,
      osmKonumlari,
      kuru: KURU,
      onDenetimOku: async (slug) => (await sql(ilOnDenetimSql(slug)))[0],
      googleFn: google,
      bildir: duyuru,
    });
  } catch (e) {
    if (e instanceof IlKapiHatasi) throw new HatHatasi(e.message);
    throw e;
  }
  const { istenen, googleIdler, googleKonumlari, googleHata, kimlik, kimlikUyarilari } = adim;
  const kimlikSatiri = `kimlik: ${kimlik.denetlenen} yer denetlendi (Google konumu OSM'ye ≤ ${IL_KIMLIK_M} m) · ${kimlik.uyarilar.length} yer denetlenemedi`;
  // #1442 KK3a · #1460 inceleme 2: yayındaki liste, kuru: yalnız kimlik denetimi; yazan çağrı `ilYazimAdimi`'nda (saf, testli)
  // hiç yapılmaz, hiçbir şey yazılmaz.
  const yazim = await ilYazimAdimi({
    adim,
    slug: veri.slug,
    kimlikSatiri,
    bildir: duyuru,
    yukle: async () => {
      const yukleme = JSON.stringify(ilYuklemeVerisi(veri, osmKonumlari, googleKonumlari));
      const etiket = dolarEtiketi(yukleme);
      // #1331 KK3: yeniden yükleme taslak listeyi silip yazar; o ilin onaylı fotoğraf kopyaları ve aday dosyaları yetim kalır.
      // Yüklemeden önce okunur, yükleme başarılı olunca kovalardan silinir (DB satırına dokunulmaz).
      const yetim = KURU ? null : yetimYollari(jsonAl((await sql(ilKovaDosyalariSql(veri.slug)))[0].r));
      const r = await yazanCagri(`public.icerik_il_taslak_yukle(${etiket}${yukleme}${etiket}::jsonb)`, yukleme);
      return { r, yetim };
    },
  });
  if (!yazim.yazildi) {
    await ozet(['### Kuru kimlik denetimi (yayındaki liste)', ...yazim.satir.map((x) => `- ${x}`), ...kimlikUyarilari.map((u) => `- UYARI: ${u}`)]);
    return;
  }
  const { r, yetim } = yazim.sonuc;
  const { silinemeyen, sebepler } = yetim ? await yetimleriSil(yetim) : { silinemeyen: 0, sebepler: [] };
  // Eski yükleme fonksiyonu yeni alanları dönmez; ön denetim bunu Google'dan önce yakalar, burası yalnız güvence.
  if (googleKonumlari.size && r.google_konum === undefined) throw new HatHatasi("yükleme fonksiyonu Google konumunu tanımıyor (#974 migration'ı yok)");
  const osmKonum = r.osm_konum ?? r.konum;
  const googleKonum = r.google_konum ?? 0;
  const satir = [
    `${KURU ? 'KURU: denetimler geçti, hiçbir şey yazılmadı' : 'YÜKLENDİ (taslak)'} · il ${r.slug} · ${r.yer} yer · ${r.yeni ? 'yeni' : 'yeniden yazıldı'}`,
    `kategori: ${kategoriDagilimi(veri)}`,
    `konum: ${osmKonum} yer OSM · ${googleKonum} yer Google (30 gün) · ${r.yer - osmKonum - googleKonum} yer konumsuz`,
    kimlikSatiri,
    KURU
      ? `Google: ${istenen.length} istek (Essentials, yalnız konum; kimlik denetimi) · OSM'siz ${googleIdler.length} yerin konumu kuru çalıştırmada istenmedi`
      : `Google: ${istenen.length} istek (Essentials, yalnız konum) · OSM'siz ${googleIdler.length} yerden ${googleKonumlari.size} konum · ${googleHata} bulunamadı/hata`,
    ...(yetim && yetim.icerik.length + yetim.aday.length
      ? [`fotoğraf: ${yetim.icerik.length} onaylı kopya · ${yetim.aday.length} aday dosyası kovadan silindi${silinemeyen ? ` (${silinemeyen} silinemedi: ${sebepler.join(', ')})` : ''}`]
      : []),
    ...(KURU ? [] : [`BO: ${YONETIM_URL}/yonetim/il-onerileri?il=${r.slug}`]),
  ];
  duyuru('notice', `${KURU ? 'Kuru il yüklemesi' : 'İl yüklemesi'} · ${r.slug}`, satir);
  await ozet([`### ${KURU ? 'Kuru il yüklemesi' : 'İl yüklemesi'}`, ...satir.map((x) => `- ${x}`), ...uyarilar.map((u) => `- UYARI: ${u}`), ...kimlikUyarilari.map((u) => `- UYARI: ${u}`)]);
}

/**
 * #1442 KK3d: `il-kimlik` — yayındaki il listesinde şüpheli kimliklerin düzeltilmesi (`ilKimlikYaz.mjs`).
 * - `istek` = `{"bul": [1, 2], "koru": [2]}`: KK3d-1 yeniden bulma. Satırların OSM konumu okunur, `kimlik` 100 m ile aranır
 *   (IDs Only, ücretsiz), satır başına en çok 3 aday sırayla `konum` ile denetlenir (Essentials, yalnız `location`; ilk ≤ 100 m olanda durulur). Hiçbir şey yazılmaz
 *   (`kuru` fark etmez); öneri satırları `oN · eski → yeni/null`.
 * - `istek` boş: KK3d-3 dar yazım. Dosyadaki `place_id`'ler yayındaki listeye; yalnız `place_id`, yalnız OSM'li satır (OSM
 *   kimliğiyle eşlenir). Google'a gidilmez. `kuru=true` fark listesini yazar, yazan çağrı yapılmaz; `kuru=false`
 *   `icerik_il_place_id_yaz` (tek işlem, eski id uymazsa hiçbir şey yazılmaz).
 */
async function ilKimlik() {
  const dosya = (ortam.DOSYA ?? '').trim();
  if (!/^icerik\/iller\/[a-z0-9-]{2,60}\.json$/.test(dosya)) throw new HatHatasi('dosya: icerik/iller/<il>.json olmalı');
  const veri = JSON.parse(await readFile(dosya, 'utf8'));
  const { hatalar } = ilDenetle(veri, { dosyaSlug: path.basename(dosya, '.json'), kuru: true });
  if (hatalar.length) {
    duyuru('error', `HATA (${hatalar.length}) · il ${veri?.slug ?? ''}`, hatalar);
    throw new HatHatasi(`il dosyasında ${hatalar.length} hata; işlem yapılmadı`);
  }
  const istek = istekAl();
  if (istek.bul !== undefined || istek.koru !== undefined) {
    const hata = bulIstegiHatasi(istek);
    if (hata) throw new HatHatasi(hata);
    const secilen = veri.oneriler.filter((o) => istek.bul.includes(o.sira));
    let osmKonumlari;
    try {
      osmKonumlari = await osmKonumlariOku(ilOsmIdleri({ oneriler: secilen }));
    } catch (e) {
      if (e instanceof OsmOkumaHatasi) throw new HatHatasi(e.message);
      throw e;
    }
    const r = await ilKimlikYenidenBul({ veri, osmKonumlari, bul: istek.bul, koru: istek.koru ?? [], googleFn: google });
    const satir = [
      `il ${veri.slug} · ${istek.bul.length} satır · hiçbir şey yazılmadı (öneri; dosya elle düzeltilir, sonra il-kimlik dar yazım)`,
      ...ilLogSuzgeci(r.satirlar, veri),
      `Google: kimlik ${r.kimlikSorgu} sorgu (Text Search IDs Only, ücretsiz, ${IL_YENIDEN_BUL_M} m) · konum ${r.konumIstek} istek (Essentials, yalnız konum)`,
    ];
    duyuru('notice', `Kimlik yeniden bulma · ${veri.slug}`, satir);
    await ozet([`### Kimlik yeniden bulma · ${veri.slug}`, ...satir.map((x) => `- ${x}`)]);
    return;
  }
  if (Object.keys(istek).length) throw new HatHatasi('istek: boş (dar yazım) ya da {"bul": [...], "koru": [...]} (yeniden bulma)');
  let r;
  try {
    r = await ilDarYazimAdimi({
      veri,
      kuru: KURU,
      oku: async (slug) => (await sql(darYazimOkumaSql(slug)))[0],
      yaz: async (farklar) => jsonAl((await sql(`select ${darYazimCagrisi(veri.slug, farklar)} as r`))[0].r),
      bildir: (tur, baslik, satirlar) => duyuru(tur, baslik, ilLogSuzgeci(satirlar, veri)),
    });
  } catch (e) {
    if (e instanceof IlKapiHatasi) throw new HatHatasi(e.message);
    throw e;
  }
  await ozet([`### ${KURU ? 'Kuru dar yazım' : 'Dar yazım'} · ${veri.slug}`, ...ilLogSuzgeci(r.satir, veri).map((x) => `- ${x}`)]);
}

/**
 * #1318 KK1 · adım (c): il önerilerinin fotoğraf adayları. Adım (a) `yer-foto-indir.mjs` (secret'sız) adayları bulup
 * indirdi, (b) `gorsel-isle.cjs` ≤ 1200 px WebP yaptı. Burada aday bilgisi Commons'tan YENİDEN alınır (adım a'nın listesinden
 * yalnız başlıklar kullanılır), veritabanı durumuyla (`icerik_yer_foto_durumu`) bilinen dosyalar ve fotoğraflı ya da
 * bekleyen adaylı yerler atlanır, yer başına en çok 3 WebP ÖZEL `kapak-aday` kovasına konur ve satırlar yazılır.
 * KURU: yalnız aday sayısı (Commons'ta arar; indirmez, kovaya ve veritabanına gitmez). Loga yalnız il slug'ı, sıra, lisans
 * kısa adı ve sayı yazılır.
 */
/**
 * #1331 KK3: kovadaki dosyaları Storage API'siyle siler (service_role); dönüş: silinemeyen dosya sayısı ve sebepleri
 * (HTTP durum kodu ya da "ağ"; anahtar ve yol loga yazılmaz). İş durmaz.
 */
async function yetimleriSil({ icerik, aday }) {
  const anahtar = icerik.length || aday.length ? await servisAnahtari() : null;
  let silinemeyen = 0;
  const sebepler = new Set();
  for (const [kova, yollar] of [['icerik', icerik], [ADAY_KOVA, aday]]) {
    for (let i = 0; i < yollar.length; i += 100) {
      const parca = yollar.slice(i, i + 100);
      const cevap = await fetch(`${PROJE_URL}/storage/v1/object/${kova}`, {
        method: 'DELETE',
        headers: { authorization: `Bearer ${anahtar}`, apikey: anahtar, 'content-type': 'application/json' },
        body: JSON.stringify({ prefixes: parca }),
      }).catch(() => null);
      if (!cevap?.ok) {
        silinemeyen += parca.length;
        sebepler.add(`${kova} ${cevap ? `HTTP ${cevap.status}` : 'ağ'}`);
      }
    }
  }
  return { silinemeyen, sebepler: [...sebepler] };
}

/**
 * #1318 adım (c), #1574 B2d ile ortak: listeyi (adım a) denetler, bilgiyi Commons ve Openverse'ten yeniden alır, veritabanı
 * durumuyla seçer, WebP'leri kovaya koyar ve adayları yazar. `yerler` hattın güvendiği kaynaktan (il dosyası ya da kuyruk
 * veritabanı); listede yalnız onlarla aynı ad ve OSM'li yerler kullanılır. Döner {secilen, r, sorun}.
 */
async function yerFotoAdaylariniYaz({ il, yerler, liste, durum, dizin, anahtar }) {
  const bozuk = manifestDenetle(liste, il);
  if (bozuk) throw new HatHatasi(bozuk);
  // Yalnız dosyadaki yerler (adım a'nın listesi il dosyasıyla aynı olmalı). #1574 B2d: yer kimliği listeden değil, güvenilen
  // `yerler`den (kuyrukta veritabanı) alınır.
  const istenen = liste.yerler
    .filter((y) => yerler.some((h) => h.ad === y.ad && h.osm === y.osm))
    .map(({ oneri_id: _, ...y }) => {
      const h = yerler.find((x) => x.sira === y.sira && x.ad === y.ad && x.osm === y.osm);
      return h?.oneri_id ? { ...y, oneri_id: h.oneri_id } : y;
    });
  let bilgi;
  try {
    bilgi = await adayBilgisi(istenen.flatMap((y) => y.basliklar));
  } catch (e) {
    throw new HatHatasi(`Commons bilgisi alınamadı (${e.message.slice(0, 120)})`);
  }
  // #1574 B2c: Openverse adaylarının bilgisi kimlikle yeniden alınır; düşerse yalnız Commons adayları yazılır.
  const { bilgi: ovBilgi, hata: ovHata } = await openverseAyrinti(istenen.flatMap((y) => y.openverse ?? []));
  const ovSorun = ovHata ? [`Openverse bilgisi yarıda kaldı: ${ovHata}; okunamayan Openverse adayları yazılmadı`] : [];
  // Yalnız WebP'si hazır adaylar (çevrilemeyenin yerine havuzdaki sıradaki gelsin; inceleme 8).
  const hazir = new Set((await readdir(path.join(dizin, 'webp')).catch(() => [])).filter((d) => d.endsWith('.webp')));
  const hazirMi = (a) => a && hazir.has(`${dosyaAdi(yerFotoYolu(il, a.kaynak_url))}.webp`);
  const yerAdaylari = istenen.map((y) => ({
    ...y,
    adaylar: havuzBirlestir(
      adaySirala(y.basliklar.map((t) => bilgi.get(t)).filter(hazirMi)),
      (y.openverse ?? []).map((k) => ovBilgi.get(k)).filter(hazirMi),
      HAVUZ,
    ),
  }));
  const secilen = secim(il, yerAdaylari, durum);
  const sorun = [...ovSorun];
  for (const y of secilen) {
    const konan = [];
    for (const o of y.oneriler) {
      try {
        let webp;
        try {
          webp = await readFile(path.join(dizin, 'webp', `${dosyaAdi(o.yol)}.webp`));
        } catch {
          throw new Error('indirilemedi ya da çevrilemedi');
        }
        if (!webpGecerli(webp)) throw new Error("WebP değil ya da 5 MB'tan büyük");
        const koy = await fetch(`${PROJE_URL}/storage/v1/object/${ADAY_KOVA}/${o.yol}`, {
          method: 'POST',
          headers: { authorization: `Bearer ${anahtar}`, apikey: anahtar, 'content-type': 'image/webp', 'x-upsert': 'true' },
          body: webp,
        });
        if (!koy.ok) throw new Error(`kova ${koy.status}`);
        konan.push(o);
      } catch (e) {
        sorun.push(`sıra ${y.sira} aday ${o.sira}: ${e.message}`);
      }
    }
    // Kovaya konamayan aday yazılmaz; sıra 1'den ardışık kalır. #1574 B2d: adayı vardı ama hiçbiri konamadıysa işaretlenir.
    if (y.oneriler.length && !konan.length) y.kovaHatasi = true;
    y.oneriler = konan.map((o, i) => ({ ...o, sira: i + 1 }));
  }
  const yazim = yazimVerisi(il, secilen);
  let r = { eklenen: 0, var_olan: 0, eslesmeyen: 0, atlanan: 0 };
  if (yazim.yerler.length) {
    const metin = JSON.stringify(yazim);
    const e = dolarEtiketi(metin);
    r = jsonAl((await sql(`select public.icerik_yer_foto_onerisi_yaz(${e}${metin}${e}::jsonb) as r`))[0].r);
  }
  return { secilen, r, sorun };
}

async function yerFotoOneri() {
  const dosya = (ortam.DOSYA ?? '').trim();
  if (!/^icerik\/iller\/[a-z0-9-]{2,60}\.json$/.test(dosya)) throw new HatHatasi('dosya: icerik/iller/<il>.json olmalı');
  const { kategoriler, hata } = kategorileriAl(ortam.KATEGORI);
  if (hata) throw new HatHatasi(hata);
  const veri = JSON.parse(await readFile(dosya, 'utf8'));
  const il = path.basename(dosya, '.json');
  if (veri?.slug !== il) throw new HatHatasi('il dosyasının slug alanı dosya adıyla aynı olmalı');
  const yerler = hedefYerler(veri, kategoriler);
  const baslik = `${KURU ? 'Kuru yer fotoğrafı' : 'Yer fotoğrafı'} · ${il}`;

  if (KURU) {
    let konumlar = new Map();
    try {
      konumlar = await osmKonumlariOku(ilOsmIdleri({ oneriler: yerler }));
    } catch {
      // OSM düşerse yalnız adla aranır.
    }
    let bulunan = await adaylariBul(yerler, { il: veri.il, konumlar });
    // #1574 B2c: Openverse ikinci kaynak (yalnız metinle; düşerse yalnız Commons sayılır).
    let ovNot = '';
    {
      const { adaylar: ov, hata: ovHata } = await openverseAdaylariBul(yerler, { il: veri.il });
      const toplam = [...ov.values()].reduce((n, l) => n + l.length, 0);
      bulunan = bulunan.map((y) => ({ ...y, adaylar: havuzBirlestir(y.adaylar, ov.get(y.sira) ?? [], HAVUZ) }));
      ovNot = ` · ${toplam} Openverse adayı${ovHata ? ` (yarıda kaldı: ${ovHata})` : ''}`;
    }
    const satir = [
      `KURU: ${yerler.length} yer (${kategoriler.join(', ')}) · ${bulunan.filter((y) => y.adaylar.length).length} yerde aday var${ovNot} · indirilmedi, yazılmadı`,
      ...bulunan.map((y) => `sıra ${y.sira}: ${Math.min(y.adaylar.length, 3)} aday${y.adaylar.length > 3 ? ` (havuz ${y.adaylar.length})` : ''}`),
    ];
    duyuru('notice', baslik, satir);
    await ozet([`### ${baslik}`, ...satir.map((x) => `- ${x}`)]);
    return;
  }

  const dizin = ortam.KAPAK_DIZIN;
  if (!dizin) throw new HatHatasi('KAPAK_DIZIN yok (indirme ve çevirme adımları çalışmadı)');
  let liste;
  try {
    liste = JSON.parse(await readFile(path.join(dizin, 'yer-foto.json'), 'utf8'));
  } catch {
    throw new HatHatasi('aday listesi yok (indirme adımı çalışmadı)');
  }
  const durum = jsonAl((await sql(`select public.icerik_yer_foto_durumu('${il}') as r`))[0].r);
  const { secilen, r, sorun } = await yerFotoAdaylariniYaz({ il, yerler, liste, durum, dizin, anahtar: await servisAnahtari() });
  const say = (d) => secilen.filter((y) => y.durum === d).length;
  const adaysiz = secilen.filter((y) => y.durum === 'aday-yok' || (y.durum === 'secildi' && !y.oneriler.length));
  const satir = [
    `${yerler.length} yer (${kategoriler.join(', ')}) · ${r.eklenen} yeni aday · ${r.var_olan} zaten vardı${r.hatali ? ` · ${r.hatali} aday kısıta takıldı, atlandı` : ''}`,
    `atlanan: ${say('fotolu')} fotoğraflı · ${say('bekliyor')} bekleyen adaylı · ${say('eslesmedi') + (r.eslesmeyen ?? 0)} listede eşleşmedi`,
    ...secilen.filter((y) => y.oneriler.length).map((y) => `sıra ${y.sira}: ${y.oneriler.length} aday (${y.oneriler.map((o) => o.lisans).join(', ')})`),
    ...(adaysiz.length ? [`adayı çıkmayan: sıra ${adaysiz.map((y) => y.sira).join(', ')}`] : []),
    `BO: ${YONETIM_URL}/yonetim/il-onerileri?il=${il}`,
  ];
  duyuru(sorun.length ? 'warning' : 'notice', baslik, [...satir, ...sorun]);
  await ozet([`### ${baslik}`, ...satir.map((x) => `- ${x}`), ...sorun.map((x) => `- UYARI: ${x}`)]);
}

// ── #1574 B2d: "Yeni aday ara" kuyruğu (.github/workflows/yer-foto-kuyruk.yml) ──────────────────────────────────────────
// Üç adım: kuyruk-al (secret: en çok 20 isteği `calisiyor` yapar, yerleri secret'sız adıma dosyayla verir), yer-foto-kuyruk
// (secret: yerleri ve durumu YİNE veritabanından alır, adım a'nın listesine yalnız aday kimlikleri için bakar; sonucu
// yazar), yer-foto-kuyruk-hata (iş düşerse açık istekler `hata`). Loga yalnız il slug'ı, sıra ve sayı.

const kuyrukOku = async () => jsonAl((await sql('select public.icerik_yer_foto_kuyrugu() as r'))[0].r) ?? [];

async function istekleriBitir(sonuc) {
  if (!sonuc.length) return 0;
  const metin = JSON.stringify(sonuc);
  const e = dolarEtiketi(metin);
  return jsonAl((await sql(`select public.icerik_yer_foto_istekleri_bitir(${e}${metin}${e}::jsonb) as r`))[0].r);
}

async function yerFotoKuyrukAl() {
  const dizin = ortam.KAPAK_DIZIN;
  if (!dizin) throw new HatHatasi('KAPAK_DIZIN yok');
  const satirlar = jsonAl((await sql(`select public.icerik_yer_foto_kuyrugu_al(${KUYRUK_EN_COK}) as r`))[0].r) ?? [];
  const iller = kuyrukIlleri(satirlar);
  await mkdir(dizin, { recursive: true });
  await writeFile(path.join(dizin, 'kuyruk.json'), JSON.stringify({ iller }));
  if (ortam.GITHUB_OUTPUT) await appendFile(ortam.GITHUB_OUTPUT, `bos=${satirlar.length ? 'false' : 'true'}\n`);
  const satir = satirlar.length ? [`${satirlar.length} istek · ${iller.map((i) => `${i.il_slug} (${i.yerler.length})`).join(', ')}`] : ['kuyruk boş'];
  duyuru('notice', 'Yer fotoğrafı kuyruğu', satir);
}

async function yerFotoKuyruk() {
  const dizin = ortam.KAPAK_DIZIN;
  if (!dizin) throw new HatHatasi('KAPAK_DIZIN yok (indirme ve çevirme adımları çalışmadı)');
  const satirlar = await kuyrukOku();
  if (!satirlar.length) return duyuru('notice', 'Yer fotoğrafı kuyruğu', ['çalışan istek yok']);
  let listeler = [];
  try {
    listeler = JSON.parse(await readFile(path.join(dizin, 'yer-foto-kuyruk.json'), 'utf8'))?.iller ?? [];
  } catch {
    // Liste yoksa her il "arama" hatası alır.
  }
  const anahtar = await servisAnahtari();
  const secilenler = new Map();
  const ilHatasi = new Map();
  const satir = [];
  const sorunlar = [];
  for (const k of kuyrukIlleri(satirlar)) {
    const liste = Array.isArray(listeler) ? listeler.find((x) => x?.il_slug === k.il_slug) : null;
    try {
      if (!liste) throw new HatHatasi('aday listesi yok (arama düştü)');
      const durum = kuyrukDurumu(satirlar.filter((s) => s.il_slug === k.il_slug));
      const { secilen, r, sorun } = await yerFotoAdaylariniYaz({ il: k.il_slug, yerler: k.yerler, liste, durum, dizin, anahtar });
      secilenler.set(k.il_slug, secilen);
      satir.push(`${k.il_slug}: ${k.yerler.length} yer · ${r.eklenen} yeni aday`);
      sorunlar.push(...sorun.map((x) => `${k.il_slug} ${x}`));
    } catch (e) {
      ilHatasi.set(k.il_slug, 'arama');
      sorunlar.push(`${k.il_slug}: ${e instanceof HatHatasi ? e.message : `beklenmeyen hata (${e?.name ?? 'Error'})`}`);
    }
  }
  const sonuc = istekSonuclari(satirlar, secilenler, ilHatasi);
  const n = await istekleriBitir(sonuc);
  const hatali = sonuc.filter((x) => x.durum === 'hata').length;
  satir.unshift(`${satirlar.length} istek · ${n} kapandı · ${hatali} hata`);
  duyuru(sorunlar.length || hatali ? 'warning' : 'notice', 'Yer fotoğrafı kuyruğu', [...satir, ...sorunlar]);
  await ozet(['### Yer fotoğrafı kuyruğu', ...satir.map((x) => `- ${x}`), ...sorunlar.map((x) => `- UYARI: ${x}`)]);
}

/** İş akışı düştüyse (adım a, b ya da c): açık kalan istekler "arama" hatasıyla kapanır; panelde "Tekrar dene" çıkar. */
async function yerFotoKuyrukHata() {
  const satirlar = await kuyrukOku();
  const n = await istekleriBitir(satirlar.map((s) => ({ istek_id: s.istek_id, durum: 'hata', hata: 'arama' })));
  duyuru('warning', 'Yer fotoğrafı kuyruğu', [`iş düştü · ${n} istek hata olarak kapandı`]);
}

/**
 * #1574 B3b (#1592 A): `il-arastirma` — BO araştırma kuyruğunu editör oturumu adım adım işler (docs/07 › "BO araştırma
 * kuyruğu"). `istek.is`:
 * - `al` (+ `acik_anahtar`): sıradaki isteği alır (1. adım). İstek (odak notu dahil) yalnız şifreli sonuçta; logda il slug'ı
 *   ve istek id'si.
 * - `adim`: ilerleme (2–6, sayaç/toplam/aday sayısı). · `bitir`: bitti ya da hata (kod).
 * - `yaz` (+ `dosya` = icerik/arastirma/<il>.json): sonuç TASLAK olarak eklenir (`icerik_il_arastirma_yaz`); il listesi
 *   yeniden yüklenmez, var olan yer ve kararlar korunur. Konum yalnız OSM'den (Google'a gidilmez). `kuru` (varsayılan) yazmaz.
 */
async function ilArastirma() {
  const ham = istekAl();
  let istek;
  try {
    istek = arastirmaIstegi(ham);
  } catch (e) {
    throw new HatHatasi(e.message);
  }
  if (istek.is === 'al') {
    const acik = acikAnahtarAl(ham);
    const r = jsonAl((await sql(`select ${arastirmaCagrisi(istek)} as r`))[0].r);
    // Kuyruk boşsa şifreli dosya yazılmaz: iş akışı geçici dal açmaz (saatlik turda boş dal birikmez).
    if (r) await sifreliYaz({ zaman: new Date().toISOString(), istek: r }, acik);
    const satir = r ? [`istek alındı · il ${r.il_slug} · istek ${r.istek_id} · 1. adım`, `şifreli istek: icerik-sonuc/${ortam.GITHUB_RUN_ID}`] : ['kuyruk boş (ya da bir il çalışıyor)'];
    duyuru('notice', 'Araştırma kuyruğu', satir);
    return;
  }
  if (istek.is === 'adim' || istek.is === 'bitir') {
    const r = (await sql(`select ${arastirmaCagrisi(istek)} as r`))[0].r;
    if (r !== true) throw new HatHatasi(`istek ${istek.istek_id} çalışmıyor ya da adım geri gidiyor; yazılmadı`);
    duyuru('notice', 'Araştırma kuyruğu', [istek.is === 'adim' ? `istek ${istek.istek_id} · ${istek.adim}. adım` : `istek ${istek.istek_id} · ${istek.durum}${istek.hata ? ` (${istek.hata})` : ''}`]);
    return;
  }
  const dosya = (ortam.DOSYA ?? '').trim();
  if (!/^icerik\/arastirma\/[a-z0-9-]{2,60}\.json$/.test(dosya)) throw new HatHatasi('dosya: icerik/arastirma/<il>.json olmalı');
  const veri = JSON.parse(await readFile(dosya, 'utf8'));
  const { hatalar } = arastirmaDosyasiDenetle(veri, { dosyaSlug: path.basename(dosya, '.json') });
  if (hatalar.length) {
    duyuru('error', `HATA (${hatalar.length}) · araştırma ${veri?.il_slug ?? ''}`, hatalar);
    throw new HatHatasi(`araştırma dosyasında ${hatalar.length} hata; yazılmadı`);
  }
  // Dosya alınan isteğin ili için olmalı (yanlış ile yazılmasın): yazmadan önce denetlenir.
  const calisan = (await sql(`select il_slug from public.il_arastirma_istekleri where id = '${istek.istek_id}'::uuid and durum = 'calisiyor'`))[0];
  if (!calisan) throw new HatHatasi(`istek ${istek.istek_id} çalışmıyor; yazılmadı`);
  if (calisan.il_slug !== veri.il_slug) throw new HatHatasi(`istek ${calisan.il_slug} için, dosya ${veri.il_slug}; yazılmadı`);
  let osmKonumlari;
  try {
    osmKonumlari = await osmKonumlariOku(arastirmaOsmIdleri(veri));
  } catch (e) {
    if (e instanceof OsmOkumaHatasi) throw new HatHatasi(e.message);
    throw e;
  }
  const yukleme = JSON.stringify(arastirmaYazimVerisi(veri, osmKonumlari));
  const etiket = dolarEtiketi(yukleme);
  const r = await yazanCagri(`public.icerik_il_arastirma_yaz('${istek.istek_id}'::uuid, ${etiket}${yukleme}${etiket}::jsonb)`, yukleme);
  const satir = [...arastirmaYazimSatiri(r, { kuru: KURU }), ...(KURU ? [] : [`BO: ${YONETIM_URL}/yonetim/il-calisma/${r.il_slug}`])];
  duyuru('notice', `${KURU ? 'Kuru araştırma yazımı' : 'Araştırma yazımı'} · ${r.il_slug}`, satir);
  await ozet([`### ${KURU ? 'Kuru araştırma yazımı' : 'Araştırma yazımı'}`, ...satir.map((x) => `- ${x}`)]);
}

const ISLEMLER = { sehirler, osm, 'osm-esle': osmEsle, arastir, yukle, 'kapak-oneri': kapakOneri, il: ilYukle, 'il-kimlik': ilKimlik, kontrol: () => kontrol(), sil, 'kesfet-olc': kesfetOlc, 'yer-foto-oneri': yerFotoOneri,
  'yer-foto-kuyruk-al': yerFotoKuyrukAl, 'yer-foto-kuyruk': yerFotoKuyruk, 'yer-foto-kuyruk-hata': yerFotoKuyrukHata, 'il-arastirma': ilArastirma };

if (process.argv[1] && import.meta.url === new URL(`file://${path.resolve(process.argv[1])}`).href) {
  const is = ISLEMLER[ortam.ISLEM];
  try {
    if (!is) throw new HatHatasi(`bilinmeyen işlem: ${ortam.ISLEM}`);
    await is();
  } catch (e) {
    // Yalnız kendi iletilerimiz yazılır; beklenmeyen hatada yığın ve ileti (veri taşıyabilir) yazılmaz.
    duyuru('error', `${ortam.ISLEM ?? 'icerik'} başarısız`, e instanceof HatHatasi ? e.message : `beklenmeyen hata (${e?.name ?? 'Error'})`);
    process.exit(1);
  }
}
