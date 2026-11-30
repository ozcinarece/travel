// #667 KK2 (#231): davet linkinin (/r/{token}) Open Graph önizlemesi. WhatsApp gibi önizleme tarayıcıları JS çalıştırmaz;
// etiketler HTML'de olmalı. İki parça:
//   1. Sabit etiketler (başlık, açıklama; tr.json `davet.og`) derlemede `r/[token].html`'e yazılır (#231 1. adım).
//   2. Token'a özel görsel (`og:image` = Edge Function `davetiye-gorsel`, davetiye kartının PNG'si) ve `og:url` sayfa
//      sunulurken eklenir: Cloudflare Pages `_worker.js` yalnız `/r/{token}` isteklerinde çalışır (`_routes.json`; /r/g/* ve
//      /r/h/* de worker'da; diğer her şey doğrudan statik). Worker Supabase'e ya da Google'a istek atmaz; yalnız HTML'e etiket ekler.
// #432 KK4: aynı worker paylaşım linkini (/r/g/{token}) de karşılar (scripts/web-paylasim-og.mjs): sayfaya sabit etiketler
// derlemede yazılır; yalnız önizleme botlarının isteğinde `paylasim_onizleme` RPC'si (anon, sayaçsız) okunur. Google yok.
// #808: hazır gezi linki (/r/h/{slug}) de aynı kalıpla: sabit etiketler `r/h/[slug].html`'e, botta `hazir_onizleme`.
// Supabase adresi istemci paketine zaten gömülü EXPO_PUBLIC_ değeridir (web-davet-ozet.mjs ile aynı kaynak).
// Kullanım: node scripts/web-davet-og.mjs dist   (web-derle.sh'ta web-davet-ozet.mjs'ten sonra, web-yonlendirmeler.js'ten önce)
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { supabaseDegerleri } from './web-davet-ozet.mjs';
import { AMAC_OG_TONLARI, amacOgDosyasi } from './og-amac-gorselleri.mjs';
import { AMAC_GORSEL, HAZIR_SAYFA, SAYFA as PAYLASIM_SAYFA, hazirAyari, paylasimAyari, paylasimWorkerKodu } from './web-paylasim-og.mjs';

export const SAYFA = 'r/[token].html';
export const SABIT_ID = 'tripmate-og';
export const GORSEL = { genislik: 1200, yukseklik: 630 };
/** Worker'ın çalıştığı yollar: davet (/r/{token}), paylaşım (/r/g/{token}, #432 KK4) ve hazır gezi (/r/h/{slug}, #803) sayfaları. */
export const YOLLAR = { version: 1, include: ['/r/*'], exclude: [] };

export function kacir(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** 1. adım: sabit etiketler (her davet sayfasında aynı). */
export function sabitEtiketler(metin, marka) {
  const m = (ad, deger) => `<meta property="${ad}" content="${kacir(deger)}">`;
  return (
    `<meta id="${SABIT_ID}" property="og:site_name" content="${kacir(marka)}">` +
    m('og:type', 'website') +
    m('og:locale', 'tr_TR') +
    m('og:title', metin.baslik) +
    m('og:description', metin.aciklama) +
    `<meta name="description" content="${kacir(metin.aciklama)}">`
  );
}

/** Etiketleri `</head>`'den hemen önce yazar; varsa dokunmaz. */
export function sabitEkle(html, etiketler) {
  if (html.includes(`id="${SABIT_ID}"`)) return html;
  const i = html.search(/<\/head>/i);
  if (i < 0) throw new Error('</head> bulunamadı');
  return html.slice(0, i) + etiketler + html.slice(i);
}

// ---- Worker'a olduğu gibi kopyalanan fonksiyonlar (dış değişken kullanmazlar; testler doğrudan çağırır) ----

/**
 * `_redirects`'teki "/r/:token /r/_token 200" kuralının kapsadığı yol mu (tek parça). Worker bu yolların hepsini kopya
 * sayfayla kendisi cevaplar: Pages, worker'ın karşıladığı isteklerde `_redirects`'e güvenilmez; bozuk token da bugünkü gibi
 * davet sayfasını ("link tanınmadı") açsın, 404 olmasın.
 */
export function davetYolu(yol) {
  return /^\/r\/[^/]+\/?$/.test(yol);
}

/**
 * #803: hazır gezi paylaş linki (`/r/h/{slug}`, tek parça). `_routes.json` bütün `/r/*`'ı worker'a verdiği için Pages'in
 * `_redirects` yeniden yazması bu yolda çalışmaz; worker kopya sayfayı (`/r/h/_slug`) kendisi getirir. #808: yalnız
 * önizleme botlarına gezinin etiketleri (web-paylasim-og.mjs `hazirCevabi`).
 */
export function hazirYolu(yol) {
  return /^\/r\/h\/[^/]+\/?$/.test(yol);
}

/** `/r/{token}` yolundan token; biçim dışıysa (ya da kopya sayfanın kendisi) null. */
export function davetTokeni(yol) {
  const m = /^\/r\/([^/]+)\/?$/.exec(yol);
  if (!m) return null;
  let t;
  try {
    t = decodeURIComponent(m[1]);
  } catch (e) {
    return null;
  }
  return t !== '_token' && /^[A-Za-z0-9_-]{6,64}$/.test(t) ? t : null;
}

/** 2. adım: token'a özel etiketler (görsel ve sayfa adresi). */
export function tokenEtiketleri(token, koken, ayar) {
  const k = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const gorsel = ayar.gorselKoku + '?t=' + encodeURIComponent(token);
  return (
    '<meta property="og:url" content="' + k(koken + '/r/' + encodeURIComponent(token)) + '">' +
    '<meta property="og:image" content="' + k(gorsel) + '">' +
    '<meta property="og:image:type" content="image/png">' +
    '<meta property="og:image:width" content="' + ayar.genislik + '">' +
    '<meta property="og:image:height" content="' + ayar.yukseklik + '">' +
    '<meta property="og:image:alt" content="' + k(ayar.alt) + '">' +
    '<meta name="twitter:card" content="summary_large_image">' +
    '<meta name="twitter:image" content="' + k(gorsel) + '">'
  );
}

export function tokenEkle(html, etiketler) {
  const i = html.search(/<\/head>/i);
  return i < 0 ? html : html.slice(0, i) + etiketler + html.slice(i);
}

/**
 * #715 KK1: amaç zemini görselleri (assets/og/, scripts/og-amac-gorselleri.mjs) web yayınında sabit adreste:
 * `dist/og/amac-<ton>.png` → `/og/amac-<ton>.png`. Biri eksikse derleme durur (worker o adresi yazar).
 */
export function amacGorselleriniKopyala(dist, kaynak = fileURLToPath(new URL('../assets/og/', import.meta.url))) {
  const hedef = path.join(dist, AMAC_GORSEL.klasor);
  mkdirSync(hedef, { recursive: true });
  return Object.keys(AMAC_OG_TONLARI).map((ton) => {
    const ad = amacOgDosyasi(ton);
    if (!existsSync(path.join(kaynak, ad))) throw new Error(`amaç görseli yok: ${ad} (node scripts/og-amac-gorselleri.mjs)`);
    copyFileSync(path.join(kaynak, ad), path.join(hedef, ad));
    return AMAC_GORSEL.klasor + '/' + ad;
  });
}

/** Cloudflare Pages `_worker.js` (ES modülü). Hata olursa sayfa etiketsiz ama çalışır halde döner. */
export function workerKodu(ayar, paylasim, hazir) {
  return `// Üretildi: scripts/web-davet-og.mjs (#667 KK2, #432 KK4, #808). Elle düzenleme.
const AYAR = ${JSON.stringify(ayar)};
const PAYLASIM = ${JSON.stringify(paylasim)};
const HAZIR = ${JSON.stringify(hazir)};
${paylasimWorkerKodu()}
${davetYolu.toString()}
${hazirYolu.toString()}
${davetTokeni.toString()}
${tokenEtiketleri.toString()}
${tokenEkle.toString()}
export default {
  async fetch(istek, env, ctx) {
    // Worker'da beklenmeyen bir hata olursa istek statik sunucuya düşer (bugünkü davranış).
    if (ctx && typeof ctx.passThroughOnException === 'function') ctx.passThroughOnException();
    const url = new URL(istek.url);
    if (paylasimYolu(url.pathname)) return paylasimCevabi(istek, env, url, PAYLASIM);
    // #803: hazır gezi paylaş linki: "/r/h/:slug /r/h/_slug 200" kuralının yaptığı yeniden yazmanın aynısı; #808: yalnız
    // önizleme botuna gezinin etiketleri (insan ziyaretçide Supabase isteği yok).
    if (hazirYolu(url.pathname)) return hazirCevabi(istek, env, url, HAZIR);
    if (!davetYolu(url.pathname) || (istek.method !== 'GET' && istek.method !== 'HEAD')) return env.ASSETS.fetch(istek);
    // Statik kopya (/r/_token); _redirects kuralının yaptığı yeniden yazmanın aynısı. Koşullu başlıklar (If-None-Match)
    // gönderilmez: kopyanın 304'ü bu adresin önbelleğine ait değil.
    const sayfa = await env.ASSETS.fetch(new Request(new URL('/r/_token', url), { method: 'GET', headers: { accept: istek.headers.get('accept') || 'text/html' } }));
    // Kopya gelmezse (yönlendirme, hata) istek olduğu gibi statik sunucuya: sayfa etiketsiz ama bugünkü gibi açılır.
    if (sayfa.status !== 200 || !(sayfa.headers.get('content-type') || '').includes('text/html')) return env.ASSETS.fetch(istek);
    const token = davetTokeni(url.pathname);
    // Biçim dışı token: kopya etiketsiz (sayfa "link tanınmadı" der; görsel isteği yok).
    if (!token) return istek.method === 'HEAD' ? new Response(null, { status: 200, headers: sayfa.headers }) : sayfa;
    try {
      const html = tokenEkle(await sayfa.text(), tokenEtiketleri(token, url.origin, AYAR));
      const basliklar = new Headers(sayfa.headers);
      basliklar.delete('content-length');
      basliklar.delete('etag');
      return new Response(istek.method === 'HEAD' ? null : html, { status: 200, headers: basliklar });
    } catch (e) {
      return env.ASSETS.fetch(istek);
    }
  },
};
`;
}

function calistir(dist) {
  const degerler = supabaseDegerleri();
  if (!degerler) {
    console.error('EXPO_PUBLIC_SUPABASE_URL tanımlı değil: önizleme etiketleri yazılmadı');
    process.exit(1);
  }
  const tr = JSON.parse(readFileSync(new URL('../src/i18n/tr.json', import.meta.url), 'utf8'));
  const dosya = path.join(dist, SAYFA);
  if (!existsSync(dosya)) {
    console.error(`sayfa yok: ${SAYFA}`);
    process.exit(1);
  }
  writeFileSync(dosya, sabitEkle(readFileSync(dosya, 'utf8'), sabitEtiketler(tr.davet.og, tr.marka.ad)));
  // #432 KK4: paylaşım sayfasına genel etiketler (bot tanınmazsa ya da link kapalıysa önizleme bunlarla çıkar).
  const paylasim = paylasimAyari(tr, degerler);
  const paylasimDosyasi = path.join(dist, PAYLASIM_SAYFA);
  if (!existsSync(paylasimDosyasi)) {
    console.error(`sayfa yok: ${PAYLASIM_SAYFA}`);
    process.exit(1);
  }
  writeFileSync(paylasimDosyasi, sabitEkle(readFileSync(paylasimDosyasi, 'utf8'), paylasim.sabit));
  // #808 KK1: hazır gezi sayfasına genel etiketler (bot tanınmazsa, slug bozuksa ya da Supabase cevap vermezse bunlar).
  const hazir = hazirAyari(tr, degerler);
  const hazirDosyasi = path.join(dist, HAZIR_SAYFA);
  if (!existsSync(hazirDosyasi)) {
    console.error(`sayfa yok: ${HAZIR_SAYFA}`);
    process.exit(1);
  }
  writeFileSync(hazirDosyasi, sabitEkle(readFileSync(hazirDosyasi, 'utf8'), hazir.sabit));
  // #715 KK1: kapaksız ya da atıf gereken kapaklı gezinin önizleme görseli.
  const gorseller = amacGorselleriniKopyala(dist);
  const ayar = { gorselKoku: `${degerler.url.replace(/\/+$/, '')}/functions/v1/davetiye-gorsel`, genislik: GORSEL.genislik, yukseklik: GORSEL.yukseklik, alt: tr.davet.og.gorsel };
  writeFileSync(path.join(dist, '_worker.js'), workerKodu(ayar, paylasim, hazir));
  writeFileSync(path.join(dist, '_routes.json'), JSON.stringify(YOLLAR) + '\n');
  console.log(`önizleme etiketleri: ${SAYFA}, ${PAYLASIM_SAYFA}, ${HAZIR_SAYFA}, _worker.js, _routes.json; ${gorseller.length} amaç görseli (${AMAC_GORSEL.klasor}/)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = process.argv[2];
  if (!dist) {
    console.error('kullanım: node scripts/web-davet-og.mjs <dist>');
    process.exit(1);
  }
  calistir(dist);
}
