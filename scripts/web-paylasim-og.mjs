// #432 KK4: gezi paylaşım linkinin (/r/g/{token}) WhatsApp ve iMessage önizlemesi (Open Graph). Önizleme tarayıcıları JS
// çalıştırmaz; etiketler HTML'de olmalı. #696'daki davet kalıbının (scripts/web-davet-og.mjs) genişlemesi:
//   1. Sabit etiketler (genel başlık ve açıklama; tr.json `paylasim.og`) derlemede `r/g/[token].html`'e yazılır. Bot
//      tanınmazsa, link kapalıysa ya da Supabase cevap vermezse önizleme bunlarla çıkar.
//   2. Cloudflare Pages `_worker.js` (web-davet-og.mjs üretir) `/r/g/{token}` isteğinde, YALNIZ önizleme botlarında
//      (WhatsApp, iMessage'ın kullandığı facebookexternalhit/Twitterbot, Telegram…) `paylasim_onizleme` RPC'sini anon
//      olarak çağırır ve sabit etiketlerin yerine gezinin başlığını ("Ayşe'nin Eskişehir gezisi"), açıklamasını
//      ("3 gün · 12 durak · 3 kişi gezdi") ve kapağını yazar. İnsan ziyaretçide RPC yok, sayfa statik kopyadır.
// Kapak: seyahatin şehrinin editör kapağı (Commons küçük resmi ya da kendi `icerik` kovamız; izin listesi davetiye-gorsel'in
// `kapakIndirilebilir`'i ile aynı). Google fotoğrafı ya da başka adres hiç yazılmaz. Yeni Edge Function ya da görsel çizimi yok.
// #707 ürün kararı (Commons atfı B): WhatsApp/iMessage og:image:alt'ı göstermez, yani atıf kartta görünmez. Bu yüzden
// og:image yalnız atıf gerektirmeyen kapakta yazılır: kendi fotoğrafımız (`kapak_atif.yazar` = "Tripmate", kaynaksız) ya da CC0 /
// kamu malı (PD) lisansı (`atifsizGorsel`).
// #715: kapak yoksa ya da atıf gerektiriyorsa (CC BY / CC BY-SA, atfı bilinmeyen) og:image amaç zemini görselidir: kanvas 3f,
// web yayınında sabit `/og/amac-<ton>.png` (1200×630, scripts/og-amac-gorselleri.mjs; derlemede dist/og/'ye kopyalanır).
// Ton: seyahat bir hazır geziden geldiyse o gezinin ilk amacı (`paylasim_onizleme` `amac`), yoksa ya da tanınmıyorsa `yok`.
// #808: hazır gezi linki (/r/h/{slug}, #803) aynı kalıbı kullanır: sabit etiketler (tr.json `hazirGezi.og`) derlemede
// `r/h/[slug].html`'e; yalnız önizleme botlarında `hazir_onizleme` RPC'si (anon, sayaçsız, yalnız yayındaki gezi) ile
// gezinin başlığı ("og:title" = gezinin başlığı), "3 gün · 12 durak" ve aynı görsel kuralı (`gorselliEtiketler`).
// Bu dosya saf modüldür (Node API'si ve import.meta yok): Jest de içe aktarır (uygulama metinleriyle eşlik testi).

export const SAYFA = 'r/g/[token].html';
/** #808: hazır gezi linkinin sayfası (`/r/h/{slug}`, #803). */
export const HAZIR_SAYFA = 'r/h/[slug].html';
/** Sabit etiket bloğunun kimliği (davet sayfasınınkiyle aynı ad; her sayfada bir blok). */
export const SABIT_ID = 'tripmate-og';
/** Supabase'e en çok bu kadar beklenir; sonra sabit etiketlerle dönülür (WhatsApp'ın tarayıcısı birkaç saniye bekler). */
export const ZAMAN_ASIMI_MS = 2500;
/** #715: amaç zemini görsellerinin ölçüsü (scripts/og-amac-gorselleri.mjs `OG_OLCU`) ve web'deki klasörü. */
export const AMAC_GORSEL = { genislik: 1200, yukseklik: 630, klasor: 'og' };

// ---- Worker'a olduğu gibi kopyalanan fonksiyonlar (dış değişken kullanmazlar; testler doğrudan çağırır) ----

/** `_redirects`'teki "/r/g/:token /r/g/_token 200" kuralının kapsadığı yol (tek parça; kimlikli link `/r/g/{uuid}` dahil). */
export function paylasimYolu(yol) {
  return /^\/r\/g\/[^/]+\/?$/.test(yol);
}

/** `/r/g/{token}` yolundan token (24 karakter, `TOKEN_BICIMI`); kimlikli link, kopya sayfa ve biçim dışı → null. */
export function paylasimTokeni(yol) {
  const m = /^\/r\/g\/([^/]+)\/?$/.exec(yol);
  if (!m) return null;
  let t;
  try {
    t = decodeURIComponent(m[1]);
  } catch (e) {
    return null;
  }
  return /^[A-Za-z0-9_-]{24}$/.test(t) ? t : null;
}

/**
 * Link önizlemesi yapan bot mu. iMessage (Apple) kullanıcı ajanında "facebookexternalhit … Twitterbot" geçer; WhatsApp
 * "WhatsApp/…". Tanınmayan bot sabit etiketleri görür (önizleme yine çıkar, yalnız genel metinle).
 */
export function onizlemeBotu(ua) {
  return /WhatsApp|facebookexternalhit|Facebot|Twitterbot|TelegramBot|Slackbot|Discordbot|LinkedInBot|SkypeUriPreview|Viber/i.test(String(ua || ''));
}

/** Open Graph bloğu. Sabit etiketler (derleme) ve bota özel etiketler (worker) aynı fonksiyonla yazılır. */
export function ogEtiketleri(o) {
  const k = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const m = (ad, deger) => '<meta property="' + ad + '" content="' + k(deger) + '">';
  let e =
    '<meta id="tripmate-og" property="og:site_name" content="' + k(o.marka) + '">' +
    m('og:type', 'website') +
    m('og:locale', 'tr_TR') +
    m('og:title', o.baslik) +
    m('og:description', o.aciklama) +
    '<meta name="description" content="' + k(o.aciklama) + '">';
  if (o.url) e += m('og:url', o.url);
  if (o.gorsel) {
    e += m('og:image', o.gorsel);
    // #715 KK4: ölçü yalnız boyutu bilinen görselde (amaç zemini 1200×630).
    if (o.genislik && o.yukseklik) e += m('og:image:width', o.genislik) + m('og:image:height', o.yukseklik);
    e += m('og:image:alt', o.alt || o.baslik);
    e += '<meta name="twitter:card" content="summary_large_image">' + '<meta name="twitter:image" content="' + k(o.gorsel) + '">';
  }
  return e;
}

/** `src/i18n` `t`'nin yer tutucu biçimi: "{ad}". */
export function yaz(metin, degerler) {
  return String(metin).replace(/\{(\w+)\}/g, (tam, ad) => (degerler[ad] === undefined ? tam : String(degerler[ad])));
}

/** `src/lib/ek.ts` `ilgiEkli`'nin aynısı (eşlik testi: src/features/paylasim/__tests__/paylasimOnizleme432.test.ts). */
export function ilgiEkli(ad) {
  const UNLU = 'aeıioöuü';
  const temiz = ad.trim();
  const son = temiz.slice(-1).toLocaleLowerCase('tr');
  if (!/\p{L}/u.test(son)) return null;
  const sonUnlu = [...temiz.toLocaleLowerCase('tr')].reverse().find((h) => UNLU.includes(h)) || 'e';
  const unlu = 'aı'.includes(sonUnlu) ? 'ı' : 'ei'.includes(sonUnlu) ? 'i' : 'ou'.includes(sonUnlu) ? 'u' : 'ü';
  return temiz + "'" + (UNLU.includes(son) ? 'n' : '') + unlu + 'n';
}

/**
 * Başlık ve açıklama; uygulamanın paylaşım mesajıyla aynı (PaylasimCekmecesi `paylasimBasligi`, baslik.ts
 * `paylasimOzeti`): "Ayşe'nin Eskişehir gezisi" · "3 gün · 12 durak · 3 kişi gezdi". Özet beklenen biçimde değilse null.
 */
export function onizlemeMetni(oz, M) {
  if (!oz || typeof oz !== 'object') return null;
  const sayi = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null);
  const sehir = typeof oz.sehir === 'string' ? oz.sehir.trim().slice(0, 120) : '';
  const gun = sayi(oz.gun_sayisi);
  const durak = sayi(oz.durak_sayisi);
  const kisi = sayi(oz.kisi_sayisi);
  if (!sehir || gun === null || durak === null) return null;
  const ad = typeof oz.paylasan === 'string' ? oz.paylasan.trim().slice(0, 60) : '';
  const ekli = ad ? ilgiEkli(ad) : null;
  const baslik = ekli ? yaz(M.kimin, { ad: ekli, sehir }) : yaz(M.kiminsiz, { sehir });
  const parcalar = [yaz(M.gun, { n: gun }), yaz(M.durak, { n: durak })];
  const kip = oz.kisi_kip === 'gidiyor' ? M.kisiGidiyor : oz.kisi_kip === 'geziyor' ? M.kisiGeziyor : M.kisi;
  if (kisi !== null && kisi > 1) parcalar.push(yaz(kip, { n: kisi }));
  return { baslik, aciklama: parcalar.join(' · '), sehir };
}

/**
 * Kapak yalnız editörün kaynaklarından: Commons küçük resmi (`/thumb/…/<genişlik>px-…`, en çok 1280) ya da kendi `icerik`
 * kovamız. supabase/functions/_shared/davetiyeKarti.ts `kapakIndirilebilir` ile aynı kural; başka adres (Google dahil) yok.
 */
export function kapakAdresi(adres, depo) {
  if (typeof adres !== 'string' || !adres || adres.length > 500) return null;
  if (!/^(?:[A-Za-z0-9._~/:(),-]|%[0-9A-Fa-f]{2})+$/.test(adres) || /(\.\.|%2e|%2f|%5c|%25|\\)/i.test(adres)) return null;
  const kova = String(depo).replace(/\/+$/, '') + '/storage/v1/object/public/icerik/';
  if (/^https:\/\//.test(kova) && adres.startsWith(kova)) return adres;
  const m = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/thumb\/[0-9a-f]\/[0-9a-f]{2}\/[^/]+\/(?:(?:lossy|lossless)-)?(?:page\d+-)?(\d{2,5})px-[^/]+$/.exec(adres);
  return m && Number(m[1]) <= 1280 ? adres : null;
}

/**
 * #707: kapak, önizleme kartında atıfsız gösterilebilir mi. Evet: kendi fotoğrafımız (yazar "Tripmate", kaynak sayfası yok;
 * kapakAtfi.ts `tripmateMi` ile aynı) ya da atıf gerektirmeyen TEK lisans: CC0 ("CC0", "CC0 1.0", "CC0-1.0 Universal",
 * "CC Zero"…) ve kamu malı ("PD", "PD-old-70", "Public domain", "Public Domain Mark 1.0", "Kamu malı"…). Büyük-küçük harf
 * ve sürüm eki fark etmez; değer baştan sona eşleşmeli: "CC0, CC BY-SA 4.0", "PD + CC BY" gibi birleşik ifade hayır.
 * CC BY, CC BY-SA, "PDM", lisanssız yazar, bozuk ya da eksik atıf: hayır.
 */
export function atifsizGorsel(atif) {
  if (!atif || typeof atif !== 'object' || Array.isArray(atif)) return false;
  if (typeof atif.yazar === 'string' && atif.yazar.trim() === 'Tripmate' && !atif.kaynak_url) return true;
  const l = typeof atif.lisans === 'string' ? atif.lisans.trim() : '';
  return (
    /^cc[- ]?(?:0|zero)(?:[ -]v?\d+(?:\.\d+)*)?(?: universal)?$/i.test(l) ||
    /^(?:pd(?:-[a-z0-9]+)*|public[- ]domain(?: mark(?: v?\d+(?:\.\d+)*)?)?|kamu mal[ıiIİ])$/i.test(l)
  );
}

/** Görselin alt metni: "Eskişehir kapak fotoğrafı. Fotoğraf: X, lisans CC BY-SA 4.0" (atıf `kapak.erisim*` metinleriyle). */
export function kapakAlti(sehir, atif, M) {
  const alt = yaz(M.gorsel, { sehir });
  if (!atif || typeof atif !== 'object' || Array.isArray(atif)) return alt;
  const yazar = typeof atif.yazar === 'string' ? atif.yazar.trim().slice(0, 200) : '';
  if (!yazar) return alt;
  const lisans = typeof atif.lisans === 'string' ? atif.lisans.trim().slice(0, 60) : '';
  const a = yazar === 'Tripmate' ? M.erisimTripmate : lisans ? yaz(M.erisim, { yazar, lisans }) : yaz(M.erisimLisanssiz, { yazar });
  return alt + '. ' + a;
}

/**
 * #715 KK3: amaç zemini görselinin tonu. `src/theme.ts` `amacTonlari` anahtarlarından biri (`yok` dahil); başka her değer
 * (null, bilinmeyen amaç) `yok`. Liste scripts/og-amac-gorselleri.mjs `AMAC_OG_TONLARI` ile aynı (test).
 */
export function amacTonu(amac) {
  return ['kultur_tarih', 'lezzet', 'doga', 'yavas', 'gece', 'cocuklu'].indexOf(amac) >= 0 ? amac : 'yok';
}

/**
 * Kartın görseli (#707 · #715): atıf gerektirmeyen editör kapağı, yoksa amaç zemini (`/og/amac-<ton>.png`). `ortak`:
 * marka, başlık, açıklama, url. Paylaşım (/r/g) ve hazır gezi (/r/h, #808) aynı kuralı kullanır.
 */
export function gorselliEtiketler(ortak, oz, sehir, koken, P) {
  const kapak = atifsizGorsel(oz.kapak_atif) ? kapakAdresi(oz.kapak_url, P.depo) : null;
  if (kapak) return ogEtiketleri({ ...ortak, gorsel: kapak, alt: kapakAlti(sehir, oz.kapak_atif, P.metin) });
  // #715 KK2 · KK4: kapak yok ya da atıf gerektiriyor → amaç zemini (statik, boyutu bilinen); alt "{Şehir} gezisi".
  return ogEtiketleri({
    ...ortak,
    gorsel: koken + '/' + P.amacGorsel.klasor + '/amac-' + amacTonu(oz.amac) + '.png',
    genislik: P.amacGorsel.genislik,
    yukseklik: P.amacGorsel.yukseklik,
    alt: yaz(P.metin.amacGorsel, { sehir }),
  });
}

/** Bota özel blok; özet kullanılamazsa null (sabit etiketler kalır). */
export function onizlemeEtiketleri(oz, token, koken, P) {
  const metin = onizlemeMetni(oz, P.metin);
  if (!metin) return null;
  return gorselliEtiketler({ marka: P.marka, baslik: metin.baslik, aciklama: metin.aciklama, url: koken + '/r/g/' + token }, oz, metin.sehir, koken, P);
}

/**
 * #808: hazır gezi linki (`/r/h/{slug}`) yolundan slug; `geziler.slug` biçimi (`^[a-z0-9-]{2,80}$`, uygulamada
 * `SLUG_BICIMI`). Kopya sayfa (`_slug`), iki parçalı yol ve biçim dışı → null (RPC gitmez).
 */
export function hazirSlugu(yol) {
  const m = /^\/r\/h\/([^/]+)\/?$/.exec(yol);
  if (!m) return null;
  let s;
  try {
    s = decodeURIComponent(m[1]);
  } catch (e) {
    return null;
  }
  return /^[a-z0-9-]{2,80}$/.test(s) ? s : null;
}

/**
 * #808 KK2: hazır gezinin başlığı (`og:title` = gezinin başlığı) ve açıklaması ("3 gün · 12 durak"; paylaşımın sayı
 * metinleri, kişi yok). Özet beklenen biçimde değilse null.
 */
export function hazirMetni(oz, M) {
  if (!oz || typeof oz !== 'object' || Array.isArray(oz)) return null;
  const sayi = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null);
  const baslik = typeof oz.baslik === 'string' ? oz.baslik.trim().slice(0, 120) : '';
  const sehir = typeof oz.sehir === 'string' ? oz.sehir.trim().slice(0, 120) : '';
  const gun = sayi(oz.gun_sayisi);
  const durak = sayi(oz.durak_sayisi);
  if (!baslik || !sehir || gun === null || durak === null) return null;
  return { baslik, aciklama: yaz(M.gun, { n: gun }) + ' · ' + yaz(M.durak, { n: durak }), sehir };
}

/** #808: hazır gezinin bota özel bloğu (görsel kuralı paylaşımla aynı); özet kullanılamazsa null. */
export function hazirEtiketleri(oz, slug, koken, P) {
  const metin = hazirMetni(oz, P.metin);
  if (!metin) return null;
  return gorselliEtiketler({ marka: P.marka, baslik: metin.baslik, aciklama: metin.aciklama, url: koken + '/r/h/' + slug }, oz, metin.sehir, koken, P);
}

/**
 * Önizleme RPC'si (`P.rpc`: `paylasim_onizleme` ya da `hazir_onizleme`; anon, sayaç artmaz). `govde`: RPC parametreleri.
 * Hata, zaman aşımı ya da kapalı/bilinmeyen link → null.
 */
export async function onizlemeAl(govde, P) {
  const c = new AbortController();
  const z = setTimeout(() => c.abort(), P.zamanAsimi);
  try {
    const r = await fetch(P.rpc, {
      method: 'POST',
      headers: { apikey: P.anahtar, Authorization: 'Bearer ' + P.anahtar, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(govde),
      signal: c.signal,
    });
    if (!r.ok) return null;
    const o = await r.json();
    return o && typeof o === 'object' && !Array.isArray(o) ? o : null;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(z);
  }
}

/**
 * Önizleme sayfası isteği (`/r/g/{…}`, `/r/h/{…}`). Pages, worker'ın karşıladığı isteklerde `_redirects`'e güvenilmez:
 * kopya sayfa (`kopya`: `/r/g/_token`, `/r/h/_slug`) burada istenir (davet sayfasıyla aynı). İnsan ziyaretçi, tanınmayan
 * bot ve biçim dışı kimlik (`kimlik` null) kopyayı olduğu gibi alır; Supabase'e istek yalnız `uret()` içinde, yalnız botta.
 * `onbellek`: linke özel bot cevabının `Cache-Control`'ü (varsayılan `private, no-store`; #816 KK3: `/r/h` kısa süre paylaşılır).
 */
export async function botCevabi(istek, env, url, kopya, kimlik, sabit, uret, onbellek = 'private, no-store') {
  if (istek.method !== 'GET' && istek.method !== 'HEAD') return env.ASSETS.fetch(istek);
  const sayfa = await env.ASSETS.fetch(new Request(new URL(kopya, url), { method: 'GET', headers: { accept: istek.headers.get('accept') || 'text/html' } }));
  if (sayfa.status !== 200 || !(sayfa.headers.get('content-type') || '').includes('text/html')) return env.ASSETS.fetch(istek);
  // #709 KK4: cevap User-Agent'a göre değişir (bot önizleme etiketlerini alır); paylaşılan önbellek statik kopyayı bota, bot
  // cevabını insana vermesin diye her cevapta `Vary: User-Agent`. HEAD gövdesiz ve RPC'siz: hiçbir zaman bot cevabı değil,
  // statik kopyanın durumu ve başlıkları (biçim dışı kimlikte de GET'in döndüğü kopyayla aynı).
  const statik = new Headers(sayfa.headers);
  statik.append('vary', 'User-Agent');
  if (istek.method === 'HEAD') return new Response(null, { status: sayfa.status, headers: statik });
  if (!kimlik || !onizlemeBotu(istek.headers.get('user-agent'))) return new Response(sayfa.body, { status: sayfa.status, headers: statik });
  const html = await sayfa.text();
  const basliklar = new Headers(statik);
  basliklar.delete('content-length');
  basliklar.delete('etag');
  let govde = html;
  try {
    // Sabit blok bulunamazsa (derleme değişti) etiket yazılmaz: iki og:title olmasın.
    if (html.includes(sabit)) {
      const etiket = await uret();
      if (etiket) {
        govde = html.replace(sabit, () => etiket);
        // `/r/g`: linke özel içerik paylaşılan önbelleğe girmez (link sonradan kapanabilir). `/r/h` (#816 KK3): yayındaki
        // hazır gezi herkese açık; `public, max-age=60` ile yayından kalkan gezi en çok 1 dakika görünür.
        basliklar.set('cache-control', onbellek);
      }
    }
  } catch (e) {
    govde = html;
  }
  return new Response(govde, { status: 200, headers: basliklar });
}

/** `/r/g/{…}` isteği (#432 KK4): yalnız botta `paylasim_onizleme`. */
export function paylasimCevabi(istek, env, url, P) {
  const token = paylasimTokeni(url.pathname);
  return botCevabi(istek, env, url, '/r/g/_token', token, P.sabit, async () => {
    const ozet = await onizlemeAl({ p_token: token }, P);
    return ozet ? onizlemeEtiketleri(ozet, token, url.origin, P) : null;
  });
}

/** #808: `/r/h/{slug}` isteği; yalnız botta `hazir_onizleme` (anon, sayaçsız, yalnız yayındaki gezi). */
export function hazirCevabi(istek, env, url, H) {
  const slug = hazirSlugu(url.pathname);
  return botCevabi(istek, env, url, '/r/h/_slug', slug, H.sabit, async () => {
    const ozet = await onizlemeAl({ p_slug: slug }, H);
    return ozet ? hazirEtiketleri(ozet, slug, url.origin, H) : null;
  }, 'public, max-age=60');
}

/** Worker'a eklenen kaynak (fonksiyonlar). `PAYLASIM` ve `HAZIR` sabitleri web-davet-og.mjs `workerKodu`'nda yazılır. */
export function paylasimWorkerKodu() {
  return [
    paylasimYolu, paylasimTokeni, onizlemeBotu, ogEtiketleri, yaz, ilgiEkli, onizlemeMetni, kapakAdresi, atifsizGorsel, kapakAlti, amacTonu,
    gorselliEtiketler, onizlemeEtiketleri, hazirSlugu, hazirMetni, hazirEtiketleri, onizlemeAl, botCevabi, paylasimCevabi, hazirCevabi,
  ]
    .map((f) => f.toString())
    .join('\n');
}

/** Derleme: sabit blok (genel metin) ve worker ayarı. `supabase`: { url, anahtar } (EXPO_PUBLIC_ değerleri). */
export function paylasimAyari(tr, supabase) {
  const kok = supabase.url.replace(/\/+$/, '');
  const sabit = ogEtiketleri({ marka: tr.marka.ad, baslik: tr.paylasim.og.baslik, aciklama: tr.paylasim.og.aciklama });
  const p = tr.paylasim;
  const k = tr.kapak;
  return {
    sabit,
    marka: tr.marka.ad,
    rpc: kok + '/rest/v1/rpc/paylasim_onizleme',
    anahtar: supabase.anahtar,
    depo: kok,
    zamanAsimi: ZAMAN_ASIMI_MS,
    amacGorsel: AMAC_GORSEL,
    metin: {
      kimin: p.kimin,
      kiminsiz: p.kiminsiz,
      gun: p.gun,
      durak: p.durak,
      kisi: p.kisi,
      kisiGidiyor: p.kisiGidiyor,
      kisiGeziyor: p.kisiGeziyor,
      gorsel: p.og.gorsel,
      amacGorsel: p.og.amacGorsel,
      erisim: k.erisim,
      erisimLisanssiz: k.erisimLisanssiz,
      erisimTripmate: k.erisimTripmate,
    },
  };
}

/**
 * #808 KK1 · KK2: hazır gezi sayfasının sabit bloğu (tr.json `hazirGezi.og`) ve worker ayarı. Sayı metinleri, kapak ve
 * amaç görseli kuralı paylaşımınkiyle aynı; RPC `hazir_onizleme`.
 */
export function hazirAyari(tr, supabase) {
  const p = paylasimAyari(tr, supabase);
  const o = tr.hazirGezi.og;
  return {
    ...p,
    sabit: ogEtiketleri({ marka: tr.marka.ad, baslik: o.baslik, aciklama: o.aciklama }),
    rpc: p.depo + '/rest/v1/rpc/hazir_onizleme',
  };
}
