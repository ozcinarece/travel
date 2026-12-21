// #1318 KK1–KK2: il önerilerine (icerik/iller/<il>.json) lisanslı fotoğraf adayı. Kapak önerisi hattının (#882) yere
// genişlemesi; aday bulma ajan değil, bu betik (Actions'ta, token harcamaz). Saf kurallar burada, testli.
// - Arama: Commons geosearch (önerinin OSM konumuna ≤ 300 m, dosya ad alanı) ve ad araması (`<ad> <il>`, dosya ad alanı).
// - Süzgeç: jpg/png/webp, kısa kenar ≥ 800 px, lisans kapakOneri.mjs beyaz listesi (CC0, PD, CC BY, CC BY-SA; NC/ND ret),
//   yazar boş değil, indirme adresi yalnız Commons sunucuları (`COMMONS_INDIRME_HOSTLARI`).
// - Sıra: "Quality images" ya da "Featured pictures" etiketi, sonra daha yeni, sonra daha büyük dosya.
// - Yer başına HAVUZ kadar aday indirilir; hat (adım c) veritabanında bilinen (reddedilen dahil) dosyaları atlayıp en çok
//   3'ünü kovaya koyar. Böylece "Hepsini reddet"ten sonraki arama yeni dosya önerir.
// Konum yalnız OSM'den (Google konumu Commons'a gönderilmez, PRD §7). Loglara yalnız slug, sıra, lisans kısa adı ve sayı.
import { createHash } from 'node:crypto';

import { COMMONS_API, COMMONS_DOSYA, commonsAdresNormal, commonsIndirmeAdresiDuz, KULLANICI_AJANI, lisansCoz, yazarBul } from './kapak.mjs';
import { oneriDenetle } from './kapakOneri.mjs';
import { IL_KATEGORILERI } from './il.mjs';
import { OPENVERSE_HAVUZ, OPENVERSE_KIMLIK } from './openverse.mjs';

export const VARSAYILAN_KATEGORI = ['doga', 'manzara'];
export const GEO_YARICAP_M = 300;
export const KISA_KENAR_EN_AZ = 800;
export const EN_COK_ADAY = 3;
/** İndirilen aday havuzu (yer başına): "Hepsini reddet"ten sonra da yeni aday kalsın (3 aday × 4 tur; inceleme 1). */
export const HAVUZ = 12;
/** WebP uzun kenarı (KK: ≤ 1200 px); Commons'tan 1280 standart basamağı istenir (#916), `gorsel-isle.cjs` küçültür. */
export const YER_FOTO_KENAR = 1200;
export const YER_FOTO_COMMONS_GENISLIK = 1280;
/** İstekler arası bekleme (Commons API hız sınırı; https://www.mediawiki.org/wiki/API:Etiquette): sıralı ve aralıklı. */
export const ISTEK_ARASI_MS = 250;
export const KALITE_KATEGORILERI = ['Category:Quality images', 'Category:Featured pictures on Wikimedia Commons'];
const TURLER = new Set(['image/jpeg', 'image/png', 'image/webp']);
const EN_UZUN_URL = 500;

/** `kategori` girdisi: virgüllü liste; boşsa varsayılan. Bilinmeyen kategori hata. */
export function kategorileriAl(metin) {
  const liste = String(metin ?? '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
  if (!liste.length) return { kategoriler: [...VARSAYILAN_KATEGORI], hata: null };
  const bilinmeyen = liste.filter((k) => !IL_KATEGORILERI.includes(k));
  if (bilinmeyen.length) return { kategoriler: [], hata: `kategori: ${bilinmeyen.join(', ')} bilinmiyor (${IL_KATEGORILERI.join(', ')})` };
  return { kategoriler: [...new Set(liste)], hata: null };
}

/** Aranacak yerler: kategorisi seçili olanlar, dosyadaki sırayla. */
export function hedefYerler(veri, kategoriler) {
  return (veri?.oneriler ?? [])
    .filter((o) => o && kategoriler.includes(o.kategori) && typeof o.ad === 'string' && o.ad.trim())
    .map((o) => ({ sira: o.sira, ad: o.ad.trim(), osm: typeof o.osm === 'string' ? o.osm : null }));
}

const adres = (parametreler) => {
  const u = new URL(COMMONS_API);
  for (const [k, v] of Object.entries({ action: 'query', format: 'json', formatversion: '2', ...parametreler })) u.searchParams.set(k, String(v));
  return u.toString();
};

export const geoAramaAdresi = ({ lat, lng }) =>
  adres({ list: 'geosearch', gscoord: `${lat}|${lng}`, gsradius: GEO_YARICAP_M, gsnamespace: 6, gslimit: 50 });

export const adAramaAdresi = (ad, il) => adres({ list: 'search', srsearch: `${ad} ${il}`.trim(), srnamespace: 6, srlimit: 20 });

export const bilgiAdresi = (basliklar) =>
  adres({
    prop: 'imageinfo|categories',
    iiprop: 'url|size|mime|timestamp|extmetadata',
    iiextmetadatafilter: 'LicenseShortName|License|Artist|Credit|Attribution',
    iiurlwidth: YER_FOTO_COMMONS_GENISLIK,
    clcategories: KALITE_KATEGORILERI.join('|'),
    cllimit: 'max',
    titles: basliklar.join('|'),
  });

/** Aramadan dönen dosya başlıkları (yalnız `File:` ve resim uzantısı). */
export function basliklariAl(j) {
  const ham = [...(j?.query?.geosearch ?? []), ...(j?.query?.search ?? [])].map((s) => s?.title);
  return ham.filter((t) => typeof t === 'string' && COMMONS_DOSYA.test(t));
}

/** Kovadaki yol: `yer/<il>/<24 hex>.webp` (aynı dosya aynı ilde hep aynı yere). */
export function yerFotoYolu(il, kaynakUrl) {
  return `yer/${il}/${createHash('sha256').update(kaynakUrl).digest('hex').slice(0, 24)}.webp`;
}

/**
 * Commons `imageinfo` sayfası → aday ya da null (süzgeçten geçmedi). Aday biçimi kapak önerisiyle aynı (kaynak, kaynak_url,
 * sayfa_url, lisans, yazar, atif) ve `oneriDenetle` ile ayrıca denetlenir; ek alanlar: baslik, indir, kalite, zaman, piksel.
 */
export function adayDegerlendir(sayfa) {
  // #1331 KK5: bir adayın bozuk alanı (ör. geçersiz `&#…;`) yalnız o adayı atlatır; arama sürer.
  try {
    return adayDegerlendirIc(sayfa);
  } catch {
    return null;
  }
}

function adayDegerlendirIc(sayfa) {
  const b = sayfa?.imageinfo?.[0];
  if (!b || sayfa.missing || !TURLER.has(b.mime)) return null;
  if (!(Math.min(b.width ?? 0, b.height ?? 0) >= KISA_KENAR_EN_AZ)) return null;
  const { kabul, lisans } = lisansCoz(b.extmetadata);
  const yazar = yazarBul(b.extmetadata);
  if (!kabul || !yazar) return null;
  const indir = commonsAdresNormal(b.thumburl);
  if (!commonsIndirmeAdresiDuz(indir)) return null;
  const aday = {
    kaynak: 'commons',
    kaynak_url: commonsAdresNormal(b.url),
    sayfa_url: b.descriptionurl,
    lisans,
    yazar,
    atif: [...`Foto: ${yazar} · ${lisans}`].slice(0, 300).join(''),
  };
  if (typeof aday.kaynak_url !== 'string' || aday.kaynak_url.length > EN_UZUN_URL || oneriDenetle(aday, 'aday').length) return null;
  const kategoriler = (sayfa.categories ?? []).map((c) => c?.title);
  return {
    ...aday,
    baslik: sayfa.title,
    indir,
    kalite: KALITE_KATEGORILERI.some((k) => kategoriler.includes(k)),
    zaman: String(b.timestamp ?? ''),
    piksel: (b.width ?? 0) * (b.height ?? 0),
  };
}

/** Tercih sırası: kalite etiketi, sonra yeni, sonra büyük; eşitlikte başlık (kararlı). */
export function adaySirala(adaylar) {
  return [...adaylar].sort(
    (a, b) => Number(b.kalite) - Number(a.kalite) || b.zaman.localeCompare(a.zaman) || b.piksel - a.piksel || a.baslik.localeCompare(b.baslik),
  );
}

const bekleVarsayilan = (ms) => new Promise((r) => setTimeout(r, ms));

/** Commons API çağrısı: User-Agent'lı, sıralı, aralıklı; 429/503'te bir kez bekleyip yeniden dener. */
export async function commonsJson(url, { fetchFn = fetch, bekle = bekleVarsayilan } = {}) {
  for (let deneme = 1; ; deneme++) {
    await bekle(ISTEK_ARASI_MS);
    const cevap = await fetchFn(url, { headers: { 'user-agent': KULLANICI_AJANI } });
    if (cevap.ok) return cevap.json();
    if (deneme >= 2 || ![429, 503].includes(cevap.status)) throw new Error(`Commons API ${cevap.status}`);
    await bekle(5000);
  }
}

/** Başlıkların bilgisi (50'şerli) → değerlendirilmiş adaylar (Map başlık → aday). */
export async function adayBilgisi(basliklar, secenek = {}) {
  const sonuc = new Map();
  const tekil = [...new Set(basliklar)];
  for (let i = 0; i < tekil.length; i += 50) {
    const j = await commonsJson(bilgiAdresi(tekil.slice(i, i + 50)), secenek);
    for (const sayfa of j?.query?.pages ?? []) {
      const a = adayDegerlendir(sayfa);
      if (a) sonuc.set(sayfa.title, a);
    }
  }
  return sonuc;
}

/**
 * Yer başına aday havuzu (en çok HAVUZ, sıralı). `konumlar`: OSM kimliği → {lat, lng} (`osmKonumlariOku`). Konumu olmayan
 * yer yalnız adla aranır. Döner [{sira, ad, osm, adaylar[]}].
 */
export async function adaylariBul(yerler, { il, konumlar = new Map(), ...secenek }) {
  const sonuc = [];
  for (const yer of yerler) {
    const basliklar = [];
    const konum = yer.osm ? konumlar.get(yer.osm) : null;
    if (konum) basliklar.push(...basliklariAl(await commonsJson(geoAramaAdresi(konum), secenek)));
    basliklar.push(...basliklariAl(await commonsJson(adAramaAdresi(yer.ad, il), secenek)));
    const bilgi = basliklar.length ? await adayBilgisi(basliklar, secenek) : new Map();
    sonuc.push({ ...yer, adaylar: adaySirala([...bilgi.values()]).slice(0, HAVUZ) });
  }
  return sonuc;
}

/** Adayın adım (a) → (c) anahtarı: Commons'ta dosya başlığı, Openverse'te (#1574 B2c) kayıt kimliği. */
export const adayAnahtari = (a) => (a.kaynak === 'openverse' ? a.ov : a.baslik);

/**
 * Adım (a) → (c) arası liste: yalnız Commons başlıkları ve Openverse kimlikleri (hat bilgiyi iki kaynaktan yeniden alır,
 * dosyaya güvenmez). `inen`: indirilen adayların anahtarları (`adayAnahtari`).
 */
export function manifest(il, bulunan, inen) {
  return {
    il_slug: il,
    yerler: bulunan.map((y) => {
      const indi = y.adaylar.filter((a) => inen.has(adayAnahtari(a)));
      return {
        sira: y.sira,
        ad: y.ad,
        osm: y.osm,
        basliklar: indi.filter((a) => a.kaynak !== 'openverse').map((a) => a.baslik),
        openverse: indi.filter((a) => a.kaynak === 'openverse').map((a) => a.ov),
      };
    }),
  };
}

/** Adım (c): listenin biçimi; bozuksa hata metni. */
export function manifestDenetle(m, il) {
  if (!m || typeof m !== 'object' || m.il_slug !== il || !Array.isArray(m.yerler)) return 'aday listesi bu ile ait değil ya da bozuk';
  for (const y of m.yerler) {
    if (!y || typeof y.ad !== 'string' || !Array.isArray(y.basliklar) || y.basliklar.length > HAVUZ) return 'aday listesinde bozuk yer';
    if (y.osm !== null && typeof y.osm !== 'string') return 'aday listesinde bozuk OSM kimliği';
    // `|` ve köşeli parantez içeren başlık (titles= içinde ek dosya) reddedilir: kapak.mjs COMMONS_DOSYA.
    if (y.basliklar.some((t) => typeof t !== 'string' || !COMMONS_DOSYA.test(t))) return 'aday listesinde bozuk başlık';
    // #1574 B2c: Openverse kimlikleri (eski listede alan yok = boş).
    const ov = y.openverse ?? [];
    if (!Array.isArray(ov) || ov.length > OPENVERSE_HAVUZ || ov.some((k) => typeof k !== 'string' || !OPENVERSE_KIMLIK.test(k))) {
      return 'aday listesinde bozuk Openverse kimliği';
    }
  }
  return null;
}

const adAnahtari = (ad) => String(ad ?? '').trim().toLocaleLowerCase('tr-TR');

/**
 * Veritabanı durumuyla seçim (`icerik_yer_foto_durumu`): yer OSM'le, yoksa adla eşlenir. Eşleşmeyen, fotoğrafı ya da
 * bekleyen adayı olan yer atlanır; bilinen (bekleyen, onaylı ya da reddedilmiş) dosya yeniden önerilmez; en çok 3.
 * Döner [{sira, ad, osm, durum: 'secildi'|'eslesmedi'|'fotolu'|'bekliyor'|'aday-yok', oneriler[]}].
 */
export function secim(il, yerAdaylari, durum) {
  return yerAdaylari.map((y) => {
    // #1574 B2d: kuyruk yolunda yer kimliğiyle (aynı ad ya da OSM'li başka yerle karışmasın).
    const d = y.oneri_id
      ? durum.find((x) => x.oneri_id === y.oneri_id)
      : (y.osm && durum.find((x) => x.osm === y.osm)) || durum.find((x) => adAnahtari(x.ad) === adAnahtari(y.ad));
    const temel = { sira: y.sira, ad: y.ad, osm: y.osm, ...(y.oneri_id ? { oneri_id: y.oneri_id } : {}), oneriler: [] };
    if (!d) return { ...temel, durum: 'eslesmedi' };
    if (d.fotolu) return { ...temel, durum: 'fotolu' };
    if (Number(d.bekleyen) > 0) return { ...temel, durum: 'bekliyor' };
    const bilinen = new Set(d.bilinen ?? []);
    const oneriler = y.adaylar
      .filter((a) => !bilinen.has(a.kaynak_url))
      .slice(0, EN_COK_ADAY)
      .map((a, i) => ({ ...a, sira: i + 1, yol: yerFotoYolu(il, a.kaynak_url) }));
    return { ...temel, durum: oneriler.length ? 'secildi' : 'aday-yok', oneriler };
  });
}

/** Veritabanına giden veri (`icerik_yer_foto_onerisi_yaz`): yalnız kovaya konan adaylar. */
export function yazimVerisi(il, yerler) {
  return {
    il_slug: il,
    yerler: yerler
      .filter((y) => y.oneriler.length)
      .map((y) => ({
        ...(y.oneri_id ? { oneri_id: y.oneri_id } : {}),
        osm: y.osm,
        ad: y.ad,
        oneriler: y.oneriler.map(({ sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif }) => ({ sira, yol, kaynak, kaynak_url, sayfa_url, lisans, yazar, atif })),
      })),
  };
}

const ONAYLI_YOL = /\/storage\/v1\/object\/public\/icerik\/(kapak\/oneri\/yer\/[a-z0-9-]{2,60}\/[0-9a-f]{24}\.webp)$/;
const ADAY_YOLU = /^yer\/[a-z0-9-]{2,60}\/[0-9a-f]{24}\.webp$/;

/**
 * #1331 KK3: il listesi yeniden yüklenmeden önce o ilin kovadaki dosyaları (onaylı kopyalar `icerik`te, adaylar `kapak-aday`da).
 * Slug çağıran tarafta doğrulanmış olmalı (`ilDenetle`); yine de desen dışıysa hata.
 */
export function ilKovaDosyalariSql(slug) {
  if (!/^[a-z0-9-]{2,60}$/.test(slug ?? '')) throw new Error('slug geçersiz');
  return `select jsonb_build_object(
    'foto', coalesce((select jsonb_agg(o.foto_url) from public.il_oneriler o where o.il_slug = '${slug}' and o.foto_url is not null), '[]'::jsonb),
    'aday', coalesce((select jsonb_agg(y.yol) from public.yer_foto_onerileri y join public.il_oneriler o on o.id = y.oneri_id
                      where o.il_slug = '${slug}'), '[]'::jsonb)) as r`;
}

/** Sorgu sonucu → silinecek yollar. Yalnız yer fotoğrafı desenine uyanlar (başka dosyaya dokunulmaz). Saf; testli. */
export function yetimYollari(r) {
  const icerik = (Array.isArray(r?.foto) ? r.foto : []).map((u) => ONAYLI_YOL.exec(String(u ?? ''))?.[1]).filter(Boolean);
  const aday = (Array.isArray(r?.aday) ? r.aday : []).filter((y) => typeof y === 'string' && ADAY_YOLU.test(y));
  return { icerik: [...new Set(icerik)], aday: [...new Set(aday)] };
}

// ── #1574 B2d: "Yeni aday ara" kuyruğu (`yer_foto_istekleri`, `.github/workflows/yer-foto-kuyruk.yml`) ─────────────────────
// Kuyruktaki yer il dosyasından değil veritabanından gelir (BO'dan eklenen yer de): ad ve OSM kimliği; Google kullanılmaz.
// Kategori süzgeci yok: istenen her yer aranır. Tek çalıştırmada en çok KUYRUK_EN_COK yer (veritabanı da sınırlar).
export const KUYRUK_EN_COK = 20;
const IL_SLUG = /^[a-z0-9-]{2,60}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Kuyruk satırları (`icerik_yer_foto_kuyrugu`) → il başına {il_slug, il, yerler: [{sira, ad, osm}]} (secret'sız adımın girdisi). */
export function kuyrukIlleri(satirlar) {
  const iller = new Map();
  for (const s of Array.isArray(satirlar) ? satirlar.slice(0, KUYRUK_EN_COK) : []) {
    if (!s || !IL_SLUG.test(s.il_slug ?? '') || typeof s.ad !== 'string' || !s.ad.trim() || !Number.isInteger(s.sira)) continue;
    if (!iller.has(s.il_slug)) iller.set(s.il_slug, { il_slug: s.il_slug, il: String(s.il ?? ''), yerler: [] });
    const oneri = typeof s.oneri_id === 'string' && UUID.test(s.oneri_id) ? { oneri_id: s.oneri_id } : {};
    iller.get(s.il_slug).yerler.push({ sira: s.sira, ad: s.ad.trim(), osm: typeof s.osm === 'string' ? s.osm : null, ...oneri });
  }
  return [...iller.values()];
}

/** Adım (a): kuyruk dosyasının biçimi; bozuksa hata metni. */
export function kuyrukDenetle(k) {
  if (!k || !Array.isArray(k.iller)) return 'kuyruk dosyası bozuk';
  let n = 0;
  for (const il of k.iller) {
    if (!il || !IL_SLUG.test(il.il_slug ?? '') || typeof il.il !== 'string' || !Array.isArray(il.yerler)) return 'kuyrukta bozuk il';
    for (const y of il.yerler) {
      if (
        !y ||
        !Number.isInteger(y.sira) ||
        typeof y.ad !== 'string' ||
        !y.ad.trim() ||
        (y.osm !== null && typeof y.osm !== 'string') ||
        (y.oneri_id !== undefined && !UUID.test(String(y.oneri_id)))
      ) {
        return 'kuyrukta bozuk yer';
      }
      n++;
    }
  }
  return n > KUYRUK_EN_COK ? `kuyrukta ${KUYRUK_EN_COK}'den çok yer` : null;
}

/** Kuyruk satırının hat seçimindeki durum biçimi (`secim`'in `durum` girdisi; `icerik_yer_foto_durumu` ile aynı alanlar). */
export const kuyrukDurumu = (satirlar) =>
  satirlar.map(({ oneri_id, osm, ad, kategori, fotolu, bekleyen, bilinen }) => ({ oneri_id, osm, ad, kategori, fotolu, bekleyen, bilinen }));

/**
 * Hattın sonucu → istek sonuçları (`icerik_yer_foto_istekleri_bitir`). `secilenler`: il → `secim` çıktısı (kovaya
 * konanlarla; `kovaHatasi`: adayı vardı ama hiçbiri kovaya konamadı). `ilHatasi`: il → hata kodu (liste yok, arama düştü).
 * Aday yazılan yer bitti (n); adayı çıkmayan, fotoğraflı ya da bekleyen adaylı yer bitti (0); diğerleri hata.
 */
export function istekSonuclari(satirlar, secilenler, ilHatasi = new Map()) {
  return satirlar.map((s) => {
    const kod = ilHatasi.get(s.il_slug);
    if (kod) return { istek_id: s.istek_id, durum: 'hata', hata: kod };
    const y = (secilenler.get(s.il_slug) ?? []).find((x) => (x.oneri_id ? x.oneri_id === s.oneri_id : x.sira === s.sira && x.ad === String(s.ad ?? '').trim()));
    if (!y) return { istek_id: s.istek_id, durum: 'hata', hata: 'arama' };
    if (y.durum === 'eslesmedi') return { istek_id: s.istek_id, durum: 'hata', hata: 'eslesmedi' };
    if (y.kovaHatasi) return { istek_id: s.istek_id, durum: 'hata', hata: 'kova' };
    return { istek_id: s.istek_id, durum: 'bitti', aday_sayisi: Math.min(y.oneriler?.length ?? 0, EN_COK_ADAY) };
  });
}
