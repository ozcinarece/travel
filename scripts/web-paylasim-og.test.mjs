// #432 KK4: gezi paylaşım linkinin (/r/g/{token}) önizleme etiketleri ve Cloudflare Pages worker'ındaki paylaşım dalı.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { sabitEkle, workerKodu } from './web-davet-og.mjs';
import { AMAC_OG_TONLARI } from './og-amac-gorselleri.mjs';
import { amacTonu, atifsizGorsel, kapakAdresi, kapakAlti, ilgiEkli, onizlemeBotu, onizlemeEtiketleri, onizlemeMetni, paylasimAyari, paylasimTokeni } from './web-paylasim-og.mjs';

const tr = JSON.parse(readFileSync(new URL('../src/i18n/tr.json', import.meta.url), 'utf8'));
const KOK = 'https://ornek.supabase.co';
const P = paylasimAyari(tr, { url: KOK + '/', anahtar: 'sb_publishable_ornek' });
const DAVET = { gorselKoku: KOK + '/functions/v1/davetiye-gorsel', genislik: 1200, yukseklik: 630, alt: tr.davet.og.gorsel };
const HTML = '<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>Tripmate</title></head><body><div id="root"></div></body></html>';
const SAYFA = sabitEkle(HTML, P.sabit);
const TOKEN = 'Pq1Rs2Tu3Vw4Xy5Za6Bc7De8';
const COMMONS = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Eski%C5%9Fehir_Odunpazar%C4%B1.jpg/1280px-Eski%C5%9Fehir_Odunpazar%C4%B1.jpg';
const OZET = {
  paylasan: 'Ayşe',
  sehir: 'Eskişehir',
  gun_sayisi: 3,
  durak_sayisi: 12,
  kisi_sayisi: 3,
  kisi_kip: 'gezdi',
  kapak_url: COMMONS,
  kapak_atif: { yazar: 'Ali Veli', lisans: 'CC0', kaynak_url: 'https://commons.wikimedia.org/wiki/File:X.jpg' },
};
/** #707: atıf gereken kapak (Commons CC BY-SA); önizlemede görsel yok. */
const BYSA = { yazar: 'Ali Veli', lisans: 'CC BY-SA 4.0', kaynak_url: 'https://commons.wikimedia.org/wiki/File:X.jpg' };
const KOVA = KOK + '/storage/v1/object/public/icerik/sehir/eskisehir.jpg';
const WHATSAPP = 'WhatsApp/2.23.20.0 A';
const IMESSAGE = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0';
const INSAN = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

test('sabit etiketler: genel metin tr.json\'dan, Supabase adresi ve anahtar worker ayarında', () => {
  assert.match(P.sabit, /id="tripmate-og"/);
  assert.match(P.sabit, /og:title" content="Tripmate · Paylaşılan gezi"/);
  assert.match(P.sabit, /og:description" content="Günleri ve durakları gör, beğenirsen kendi seyahatine al."/);
  assert.doesNotMatch(P.sabit, /og:image/);
  assert.equal(P.rpc, KOK + '/rest/v1/rpc/paylasim_onizleme');
  assert.equal(P.depo, KOK);
  assert.ok(SAYFA.indexOf('tripmate-og') < SAYFA.indexOf('</head>'));
});

test('token yalnız /r/g/{24 karakter}; kimlikli link, kopya ve biçim dışı null', () => {
  assert.equal(paylasimTokeni('/r/g/' + TOKEN), TOKEN);
  assert.equal(paylasimTokeni('/r/g/' + TOKEN + '/'), TOKEN);
  for (const yol of ['/r/g/_token', '/r/g/0b1c2d3e-0000-4000-8000-000000000001', '/r/g/kisa', '/r/g/' + TOKEN + 'x', '/r/g/%E0%A4%A', '/r/g/a%22b%3Cc' + 'x'.repeat(18), '/r/' + TOKEN, '/r/g/a/b']) {
    assert.equal(paylasimTokeni(yol), null, yol);
  }
});

test('önizleme botları: WhatsApp ve iMessage tanınır, tarayıcı tanınmaz', () => {
  for (const ua of [WHATSAPP, IMESSAGE, 'TelegramBot (like TwitterBot)', 'Slackbot-LinkExpanding 1.0', 'facebookexternalhit/1.1']) assert.ok(onizlemeBotu(ua), ua);
  for (const ua of [INSAN, '', null, undefined, 'curl/8.0']) assert.ok(!onizlemeBotu(ua), String(ua));
});

test('metin: KK9 başlığı ve uygulamanın özet satırı', () => {
  assert.deepEqual(onizlemeMetni(OZET, P.metin), { baslik: "Ayşe'nin Eskişehir gezisi", aciklama: '3 gün · 12 durak · 3 kişi gezdi', sehir: 'Eskişehir' });
  assert.equal(onizlemeMetni({ ...OZET, paylasan: null, kisi_sayisi: 1 }, P.metin).baslik, 'Eskişehir gezisi');
  assert.equal(onizlemeMetni({ ...OZET, kisi_sayisi: 1 }, P.metin).aciklama, '3 gün · 12 durak');
  assert.equal(onizlemeMetni({ ...OZET, kisi_kip: 'gidiyor' }, P.metin).aciklama, '3 gün · 12 durak · 3 kişi gidiyor');
  assert.equal(onizlemeMetni({ ...OZET, kisi_kip: 'geziyor' }, P.metin).aciklama, '3 gün · 12 durak · 3 kişi geziyor');
  assert.equal(onizlemeMetni({ ...OZET, paylasan: 'Ece 2' }, P.metin).baslik, 'Eskişehir gezisi');
  assert.equal(ilgiEkli('Mert'), "Mert'in");
  assert.equal(ilgiEkli('Ayşe'), "Ayşe'nin");
  for (const bozuk of [null, {}, { ...OZET, sehir: ' ' }, { ...OZET, gun_sayisi: '3' }, { ...OZET, durak_sayisi: -1 }]) assert.equal(onizlemeMetni(bozuk, P.metin), null);
});

test('kapak: yalnız Commons küçük resmi (≤1280) ya da kendi icerik kovamız; Google ve diğerleri yok', () => {
  assert.equal(kapakAdresi(COMMONS, KOK), COMMONS);
  const kova = KOK + '/storage/v1/object/public/icerik/sehir/eskisehir.jpg';
  assert.equal(kapakAdresi(kova, KOK), kova);
  for (const adres of [
    null,
    '',
    'https://upload.wikimedia.org/wikipedia/commons/a/ab/Eskisehir.jpg',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/E.jpg/2560px-E.jpg',
    'https://maps.googleapis.com/maps/api/place/photo?photoreference=x',
    'https://places.googleapis.com/v1/places/x/photos/y/media',
    'https://lh3.googleusercontent.com/p/abc',
    'http://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/E.jpg/800px-E.jpg',
    KOK + '/storage/v1/object/public/davetiye/x.png',
    KOK + '/storage/v1/object/public/icerik/../davetiye/x.png',
    KOK + '/storage/v1/object/public/icerik/%2e%2e/x.png',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/E.jpg/800px-E.jpg"><script>',
    'https://ornek.supabase.co.kotu.example/storage/v1/object/public/icerik/x.jpg',
  ]) {
    assert.equal(kapakAdresi(adres, KOK), null, String(adres));
  }
});

test('kapak alt metni atfı taşır', () => {
  assert.equal(kapakAlti('Eskişehir', BYSA, P.metin), 'Eskişehir kapak fotoğrafı. Fotoğraf: Ali Veli, lisans CC BY-SA 4.0');
  assert.equal(kapakAlti('Eskişehir', { yazar: 'Tripmate' }, P.metin), 'Eskişehir kapak fotoğrafı. Fotoğraf: Tripmate');
  assert.equal(kapakAlti('Eskişehir', { yazar: 'Ali' }, P.metin), 'Eskişehir kapak fotoğrafı. Fotoğraf: Ali');
  assert.equal(kapakAlti('Eskişehir', null, P.metin), 'Eskişehir kapak fotoğrafı');
});

test('bota özel etiketler: kaçışlı; kapaksızda amaç zemini (#715)', () => {
  const e = onizlemeEtiketleri(OZET, TOKEN, 'https://gezi-web.pages.dev', P);
  assert.match(e, /og:title" content="Ayşe'nin Eskişehir gezisi"/);
  assert.match(e, /og:description" content="3 gün · 12 durak · 3 kişi gezdi"/);
  assert.match(e, new RegExp('og:url" content="https://gezi-web\\.pages\\.dev/r/g/' + TOKEN + '"'));
  assert.ok(e.includes('og:image" content="' + COMMONS + '"'));
  assert.match(e, /twitter:card" content="summary_large_image"/);
  // Kapak görselinde ölçü yazılmaz (kova görselinin ölçüsü bilinmiyor; #707).
  assert.doesNotMatch(e, /og:image:width|og:image:height/);
  const kapaksiz = onizlemeEtiketleri({ ...OZET, kapak_url: null }, TOKEN, 'https://gezi-web.pages.dev', P);
  assert.ok(kapaksiz.includes('og:image" content="https://gezi-web.pages.dev/og/amac-yok.png"'), kapaksiz);
  const kotu = onizlemeEtiketleri({ ...OZET, paylasan: '"><script>alert(1)</script>', sehir: 'A&B"<i>' }, TOKEN, 'https://x"><b>', P);
  // Her `<` bir meta etiketini açar; her öznitelik değeri tırnakla kapanır ve ardından boşluk ya da `>` gelir.
  assert.ok(kotu.split('<').slice(1).every((p) => p.startsWith('meta ')), kotu);
  assert.doesNotMatch(kotu, /="[^"]*"[^ >]/);
  assert.doesNotMatch(onizlemeEtiketleri({ ...OZET, paylasan: 'Ay"şe<b>' }, TOKEN, 'https://x', P), /<b>|"şe/);
  assert.match(kotu, /A&amp;B&quot;&lt;i&gt;/);
  assert.equal(onizlemeEtiketleri({ ...OZET, sehir: null }, TOKEN, 'https://x', P), null);
});

test('#707 Commons atfı B: kapak yalnız Tripmate ve CC0/PD kapakta; atıf gereken kapakta amaç zemini (#715)', () => {
  for (const lisans of ['CC0', ' CC0 ', 'CC0 1.0', 'CC0-1.0', 'CC0 1.0 Universal', 'cc0', 'CC-Zero', 'CC Zero', 'PD', 'pd', 'PD-old-70', 'PD-US', 'Public domain', 'Public Domain Mark 1.0', 'Kamu malı', 'KAMU MALI']) {
    assert.equal(atifsizGorsel({ yazar: 'Ali', lisans }), true, lisans);
  }
  assert.equal(atifsizGorsel({ yazar: 'Tripmate' }), true);
  assert.equal(atifsizGorsel({ yazar: ' Tripmate ', lisans: null }), true);
  // `tripmateMi` gibi: kaynak sayfası olan "Tripmate" atfı kendi fotoğrafımız sayılmaz; lisansına bakılır.
  assert.equal(atifsizGorsel({ yazar: 'Tripmate', lisans: 'CC BY-SA 4.0', kaynak_url: 'https://commons.wikimedia.org/wiki/File:X.jpg' }), false);
  assert.equal(atifsizGorsel({ yazar: 'Tripmate', kaynak_url: 'https://commons.wikimedia.org/wiki/File:X.jpg' }), false);
  assert.equal(atifsizGorsel({ yazar: 'Tripmate', lisans: 'CC0', kaynak_url: 'https://commons.wikimedia.org/wiki/File:X.jpg' }), true);
  for (const lisans of ['CC BY-SA 4.0', 'CC BY-SA 3.0', 'cc by-sa', 'CC BY 4.0', 'CC BY 2.0', 'GFDL', 'PDM', 'CC01', '', null,
    // Birleşik ifade: değer tek lisans olmalı (#707 öz-inceleme).
    'CC0, CC BY-SA 4.0', 'PD, CC BY 2.0', 'CC0; CC BY 4.0', 'CC0 + CC BY-SA', 'PD + CC BY', 'Public domain, CC BY-SA 4.0', 'Kamu malı / CC BY', 'CC0 1.0 CC BY-SA', 'PD-old CC BY']) {
    assert.equal(atifsizGorsel({ yazar: 'Ali', lisans }), false, String(lisans));
  }
  for (const a of [null, undefined, 'CC0', ['CC0'], {}, { lisans: 'CC BY-SA 4.0' }]) assert.equal(atifsizGorsel(a), false, JSON.stringify(a));

  const etiket = (oz) => onizlemeEtiketleri({ ...OZET, ...oz }, TOKEN, 'https://gezi-web.pages.dev', P);
  // Atıf gereken: kapak yazılmaz, yerine amaç zemini (#715); başlık ve açıklama kalır.
  for (const kapak_atif of [BYSA, { ...BYSA, lisans: 'CC BY 4.0' }, { ...BYSA, lisans: 'CC0, CC BY-SA 4.0' }, { ...BYSA, yazar: 'Tripmate' }, { yazar: 'Ali' }, null]) {
    const e = etiket({ kapak_atif });
    assert.doesNotMatch(e, /upload\.wikimedia|kapak fotoğrafı/, JSON.stringify(kapak_atif));
    assert.ok(e.includes('og:image" content="https://gezi-web.pages.dev/og/amac-yok.png"'), JSON.stringify(kapak_atif));
    assert.match(e, /og:title" content="Ayşe'nin Eskişehir gezisi"/);
    assert.match(e, /og:description" content="3 gün · 12 durak · 3 kişi gezdi"/);
  }
  // Kendi kovamızdaki Tripmate fotoğrafı, Commons CC0 ve PD: görsel var.
  const tripmate = etiket({ kapak_url: KOVA, kapak_atif: { yazar: 'Tripmate' } });
  assert.ok(tripmate.includes('og:image" content="' + KOVA + '"'));
  assert.match(tripmate, /og:image:alt" content="Eskişehir kapak fotoğrafı\. Fotoğraf: Tripmate"/);
  const cc0 = etiket({});
  assert.ok(cc0.includes('og:image" content="' + COMMONS + '"'));
  assert.match(cc0, /twitter:card" content="summary_large_image"/);
  assert.ok(etiket({ kapak_atif: { ...BYSA, lisans: 'Public domain' } }).includes('og:image" content="' + COMMONS + '"'));
  // İzin listesi hâlâ geçerli: CC0 bile olsa Google adresi yazılmaz (kapak yok sayılır → amaç zemini).
  const google = etiket({ kapak_url: 'https://lh3.googleusercontent.com/p/abc' });
  assert.doesNotMatch(google, /googleusercontent/);
  assert.ok(google.includes('og:image" content="https://gezi-web.pages.dev/og/amac-yok.png"'));
});

test('#715 KK2–KK5: kapaksız ya da atıf gereken kapakta amaç zemini; ölçü ve alt yalnız onda', () => {
  const KOKEN = 'https://gezi-web.pages.dev';
  const etiket = (oz) => onizlemeEtiketleri({ ...OZET, ...oz }, TOKEN, KOKEN, P);
  const meta = (e, ad) => (new RegExp('property="' + ad + '" content="([^"]*)"').exec(e) || [])[1];
  // KK5: CC BY-SA kapak → amaç görseli (tam etiket seti).
  const bysa = etiket({ kapak_atif: BYSA, amac: 'lezzet' });
  assert.equal(meta(bysa, 'og:image'), KOKEN + '/og/amac-lezzet.png');
  assert.equal(meta(bysa, 'og:image:width'), '1200');
  assert.equal(meta(bysa, 'og:image:height'), '630');
  assert.equal(meta(bysa, 'og:image:alt'), 'Eskişehir gezisi');
  assert.match(bysa, /twitter:card" content="summary_large_image"/);
  assert.ok(bysa.includes('twitter:image" content="' + KOKEN + '/og/amac-lezzet.png"'));
  assert.doesNotMatch(bysa, /upload\.wikimedia|Ali Veli/);
  assert.match(bysa, /og:title" content="Ayşe'nin Eskişehir gezisi"/);
  // Sıra: og:image, ölçüler, alt (davet kartıyla aynı).
  assert.ok(bysa.indexOf('og:image"') < bysa.indexOf('og:image:width') && bysa.indexOf('og:image:height') < bysa.indexOf('og:image:alt'));
  // KK5: kapaksız → amaç görseli; amacı olmayan → `yok`.
  for (const ton of Object.keys(AMAC_OG_TONLARI)) {
    assert.equal(meta(etiket({ kapak_url: null, kapak_atif: null, amac: ton }), 'og:image'), KOKEN + '/og/amac-' + ton + '.png', ton);
  }
  assert.equal(meta(etiket({ kapak_url: null, kapak_atif: null }), 'og:image'), KOKEN + '/og/amac-yok.png');
  // KK5: bilinmeyen amaç → `yok` (adres dışına yol yazılamaz).
  for (const amac of ['deniz', 'LEZZET', '../x', 'lezzet.png', '', null, 3, ['lezzet'], { a: 1 }, 'constructor', 'toString']) {
    assert.equal(amacTonu(amac), 'yok', JSON.stringify(amac));
    assert.equal(meta(etiket({ kapak_url: null, amac }), 'og:image'), KOKEN + '/og/amac-yok.png', JSON.stringify(amac));
  }
  // KK5: Tripmate kapak → kapak; ölçü ve "{Şehir} gezisi" yok (bugünkü davranış).
  const tripmate = etiket({ kapak_url: KOVA, kapak_atif: { yazar: 'Tripmate' }, amac: 'lezzet' });
  assert.equal(meta(tripmate, 'og:image'), KOVA);
  assert.equal(meta(tripmate, 'og:image:alt'), 'Eskişehir kapak fotoğrafı. Fotoğraf: Tripmate');
  assert.doesNotMatch(tripmate, /og:image:width|og:image:height|amac-|og:image:alt" content="Eskişehir gezisi"/);
  // CC0 kapak da kapak kalır.
  assert.equal(meta(etiket({ amac: 'gece' }), 'og:image'), COMMONS);
  // KK4: alt metni tr.json'dan; şehir kaçışlı.
  assert.equal(tr.paylasim.og.amacGorsel, '{sehir} gezisi');
  assert.equal(meta(etiket({ kapak_url: null, sehir: 'A"<b>' }), 'og:image:alt'), 'A&quot;&lt;b&gt; gezisi');
  // Ölçü, üretilen görselle aynı; amaç listesi görsellerle aynı.
  assert.deepEqual([P.amacGorsel.genislik, P.amacGorsel.yukseklik], [1200, 630]);
  const amaclar = Object.keys(AMAC_OG_TONLARI).filter((t) => t !== 'yok');
  assert.deepEqual(amaclar.map(amacTonu), amaclar);
});

async function worker() {
  return (await import('data:text/javascript,' + encodeURIComponent(workerKodu(DAVET, P)))).default;
}

function sahteAssets(sayfa = { durum: 200, tur: 'text/html; charset=utf-8', govde: SAYFA }) {
  const istekler = [];
  return {
    istekler,
    fetch: async (istek) => {
      const u = new URL(istek.url);
      istekler.push(u.pathname);
      if (u.pathname === '/r/g/_token') return new Response(sayfa.govde, { status: sayfa.durum, headers: { 'content-type': sayfa.tur, etag: 'x', 'content-length': '1' } });
      return new Response('statik ' + u.pathname, { status: 200, headers: { 'content-type': 'text/plain' } });
    },
  };
}

/** Supabase taklidi: yalnız paylasim_onizleme; çağrılar kaydedilir. */
async function supabaseIle(cevap, fn) {
  const cagrilar = [];
  const eski = globalThis.fetch;
  globalThis.fetch = async (adres, ayar) => {
    cagrilar.push({ adres: String(adres), govde: ayar && ayar.body, basliklar: ayar && ayar.headers });
    if (String(adres) !== P.rpc) assert.fail('beklenmeyen dış istek: ' + adres);
    return typeof cevap === 'function' ? cevap(ayar) : new Response(JSON.stringify(cevap), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    await fn(cagrilar);
  } finally {
    globalThis.fetch = eski;
  }
}

const iste = (w, yol, ua, assets, ayar = {}) => w.fetch(new Request('https://gezi-web.pages.dev' + yol, { ...ayar, headers: { 'user-agent': ua, ...(ayar.headers || {}) } }), { ASSETS: assets });

test('worker: WhatsApp ve iMessage botuna gezinin başlığı, açıklaması ve kapağı; tek RPC, Google yok', async () => {
  const w = await worker();
  for (const ua of [WHATSAPP, IMESSAGE]) {
    await supabaseIle(OZET, async (cagrilar) => {
      const assets = sahteAssets();
      const c = await iste(w, '/r/g/' + TOKEN, ua, assets);
      assert.equal(c.status, 200);
      const html = await c.text();
      assert.match(html, /og:title" content="Ayşe'nin Eskişehir gezisi"/);
      assert.ok(html.includes('og:image" content="' + COMMONS + '"'));
      assert.doesNotMatch(html, /Paylaşılan gezi/, 'genel blok değişti');
      assert.equal((html.match(/og:title/g) || []).length, 1);
      assert.ok(html.indexOf('og:image') < html.indexOf('</head>'));
      assert.equal(c.headers.get('cache-control'), 'private, no-store');
      assert.equal(c.headers.get('etag'), null);
      assert.deepEqual(assets.istekler, ['/r/g/_token']);
      assert.equal(cagrilar.length, 1);
      assert.deepEqual(JSON.parse(cagrilar[0].govde), { p_token: TOKEN });
      assert.equal(cagrilar[0].basliklar.apikey, 'sb_publishable_ornek');
    });
  }
});

test('#707 · #715 worker: CC BY-SA kapakta bota amaç zemini (başlık ve açıklama var); Tripmate kapakta kapak', async () => {
  const w = await worker();
  await supabaseIle({ ...OZET, kapak_atif: BYSA, amac: 'doga' }, async (cagrilar) => {
    const html = await (await iste(w, '/r/g/' + TOKEN, WHATSAPP, sahteAssets())).text();
    assert.match(html, /og:title" content="Ayşe'nin Eskişehir gezisi"/);
    assert.match(html, /og:description" content="3 gün · 12 durak · 3 kişi gezdi"/);
    assert.doesNotMatch(html, /upload\.wikimedia/);
    assert.ok(html.includes('og:image" content="https://gezi-web.pages.dev/og/amac-doga.png"'), html);
    assert.match(html, /og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="Eskişehir gezisi"/);
    assert.equal(cagrilar.length, 1);
  });
  await supabaseIle({ ...OZET, kapak_url: KOVA, kapak_atif: { yazar: 'Tripmate' } }, async () => {
    const html = await (await iste(w, '/r/g/' + TOKEN, IMESSAGE, sahteAssets())).text();
    assert.ok(html.includes('og:image" content="' + KOVA + '"'));
  });
});

test('worker: insan ziyaretçide RPC yok, kopya sayfa olduğu gibi (genel etiketlerle)', async () => {
  const w = await worker();
  await supabaseIle(OZET, async (cagrilar) => {
    for (const yol of ['/r/g/' + TOKEN, '/r/g/0b1c2d3e-0000-4000-8000-000000000001', '/r/g/kisa']) {
      const c = await iste(w, yol, INSAN, sahteAssets());
      assert.equal(c.status, 200, yol);
      const html = await c.text();
      assert.match(html, /Paylaşılan gezi/, yol);
      assert.doesNotMatch(html, /og:image/, yol);
    }
    // Bot da olsa biçim dışı ya da kimlikli linkte RPC yok.
    for (const yol of ['/r/g/0b1c2d3e-0000-4000-8000-000000000001', '/r/g/kisa', '/r/g/_token']) {
      assert.match(await (await iste(w, yol, WHATSAPP, sahteAssets())).text(), /Paylaşılan gezi/, yol);
    }
    // HEAD: gövdesiz, RPC yok.
    const bas = await iste(w, '/r/g/' + TOKEN, WHATSAPP, sahteAssets(), { method: 'HEAD' });
    assert.equal(bas.status, 200);
    assert.equal(await bas.text(), '');
    assert.equal(cagrilar.length, 0);
  });
});

test('#709 KK4: her cevapta Vary: User-Agent; biçim dışı tokenda HEAD bot cevabı değil, statik kopyanın başlıkları', async () => {
  const w = await worker();
  await supabaseIle(OZET, async (cagrilar) => {
    const insan = await iste(w, '/r/g/' + TOKEN, INSAN, sahteAssets());
    assert.match(insan.headers.get('vary') || '', /User-Agent/);
    assert.notEqual(insan.headers.get('cache-control'), 'private, no-store');
    const bot = await iste(w, '/r/g/' + TOKEN, WHATSAPP, sahteAssets());
    assert.match(bot.headers.get('vary') || '', /User-Agent/);
    assert.match(await bot.text(), /og:title/);
    const rpc = cagrilar.length;
    for (const yol of ['/r/g/kisa', '/r/g/' + TOKEN]) {
      const bas = await iste(w, yol, WHATSAPP, sahteAssets(), { method: 'HEAD' });
      assert.equal(bas.status, 200, yol);
      assert.equal(await bas.text(), '', yol);
      assert.match(bas.headers.get('vary') || '', /User-Agent/, yol);
      assert.notEqual(bas.headers.get('cache-control'), 'private, no-store', yol);
    }
    assert.equal(cagrilar.length, rpc);
  });
});

test('worker: kapalı/bilinmeyen link, Supabase hatası ya da zaman aşımı → genel etiketler (sayfa yine açılır)', async () => {
  const w = await worker();
  const durumlar = [
    null,
    () => new Response('{"message":"x"}', { status: 500 }),
    () => new Response('<html>', { status: 200 }),
    () => Promise.reject(new Error('ağ')),
    (ayar) => new Promise((_, ret) => ayar.signal.addEventListener('abort', () => ret(new Error('zaman aşımı')))),
    { ...OZET, sehir: '' },
  ];
  for (const cevap of durumlar) {
    await supabaseIle(cevap, async () => {
      const c = await iste(w, '/r/g/' + TOKEN, WHATSAPP, sahteAssets());
      assert.equal(c.status, 200);
      const html = await c.text();
      assert.match(html, /Paylaşılan gezi/);
      assert.doesNotMatch(html, /og:image/);
      assert.notEqual(c.headers.get('cache-control'), 'private, no-store');
    });
  }
});

test('worker: sabit blok yoksa etiket yazılmaz ve RPC gitmez; kopya gelmezse istek statik sunucuya', async () => {
  const w = await worker();
  await supabaseIle(OZET, async (cagrilar) => {
    const c = await iste(w, '/r/g/' + TOKEN, WHATSAPP, sahteAssets({ durum: 200, tur: 'text/html', govde: HTML }));
    assert.equal(await c.text(), HTML);
    assert.equal(cagrilar.length, 0);
    const d = await iste(w, '/r/g/' + TOKEN, WHATSAPP, sahteAssets({ durum: 308, tur: 'text/plain', govde: '' }));
    assert.equal(await d.text(), 'statik /r/g/' + TOKEN);
    const post = await iste(w, '/r/g/' + TOKEN, WHATSAPP, sahteAssets(), { method: 'POST', body: 'x' });
    assert.equal(await post.text(), 'statik /r/g/' + TOKEN);
  });
});

test('worker: davet yolu değişmedi; diğer yollar statik', async () => {
  const w = await worker();
  await supabaseIle(OZET, async (cagrilar) => {
    const assets = sahteAssets();
    for (const yol of ['/giris', '/r/g/a/b', '/assets/x.js']) {
      assert.equal(await (await iste(w, yol, WHATSAPP, assets)).text(), 'statik ' + yol);
    }
    assert.equal(cagrilar.length, 0);
  });
});
