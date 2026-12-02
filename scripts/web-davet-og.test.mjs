// #667 KK2 (#231): davet sayfasının önizleme etiketleri ve Cloudflare Pages worker'ı.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { SABIT_ID, YOLLAR, davetTokeni, sabitEkle, sabitEtiketler, tokenEtiketleri, workerKodu } from './web-davet-og.mjs';

const tr = JSON.parse(readFileSync(new URL('../src/i18n/tr.json', import.meta.url), 'utf8'));
const AYAR = { gorselKoku: 'https://ornek.supabase.co/functions/v1/davetiye-gorsel', genislik: 1200, yukseklik: 630, alt: tr.davet.og.gorsel };
const HTML = '<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>Tripmate</title></head><body><div id="root"></div></body></html>';

test('sabit etiketler: #231 metinleri tr.json\'dan, </head>\'den önce, bir kez', () => {
  const etiket = sabitEtiketler(tr.davet.og, tr.marka.ad);
  assert.match(etiket, /property="og:title" content="Tripmate · Seyahat planına davet"/);
  assert.match(etiket, /property="og:description" content="Günleri ve durakları gör, sen de katıl."/);
  const bir = sabitEkle(HTML, etiket);
  assert.ok(bir.indexOf(SABIT_ID) < bir.indexOf('</head>'));
  assert.equal(sabitEkle(bir, etiket), bir);
  assert.match(sabitEtiketler({ baslik: 'a"<b>', aciklama: 'c&d' }, 'X'), /content="a&quot;&lt;b&gt;".*content="c&amp;d"/);
});

test('token yalnız /r/{token} yolundan ve davet token biçiminde', () => {
  assert.equal(davetTokeni('/r/Ab3dE5gH'), 'Ab3dE5gH');
  assert.equal(davetTokeni('/r/Ab3dE5gH/'), 'Ab3dE5gH');
  for (const yol of ['/r/_token', '/r/g/Pq1Rs2Tu3Vw4Xy5Za6Bc7De8', '/r/', '/r/a', '/r/%E0%A4%A', '/r/a%22b%3Cc', '/r/' + 'a'.repeat(65), '/giris']) {
    assert.equal(davetTokeni(yol), null, yol);
  }
  // #432 KK4: paylaşım (/r/g/*) da worker'dan geçer (web-paylasim-og.test.mjs).
  assert.deepEqual(YOLLAR, { version: 1, include: ['/r/*'], exclude: [] });
});

test('token etiketleri: görsel Edge Function\'dan, 1200×630; adres kaçışlı', () => {
  const e = tokenEtiketleri('Ab3dE5gH', 'https://gezi-web.pages.dev', AYAR);
  assert.match(e, /property="og:image" content="https:\/\/ornek\.supabase\.co\/functions\/v1\/davetiye-gorsel\?t=Ab3dE5gH"/);
  assert.match(e, /property="og:url" content="https:\/\/gezi-web\.pages\.dev\/r\/Ab3dE5gH"/);
  assert.match(e, /og:image:width" content="1200".*og:image:height" content="630"/);
  assert.match(e, /twitter:card" content="summary_large_image"/);
  assert.doesNotMatch(tokenEtiketleri('a_b-c1', 'https://x"><script>', AYAR), /"><script>/);
});

const PAYLASIM = { sabit: '<meta id="tripmate-og">', marka: 'Tripmate', rpc: 'https://ornek.supabase.co/rest/v1/rpc/paylasim_onizleme', anahtar: 'anon', depo: 'https://ornek.supabase.co', zamanAsimi: 100, metin: {} };

const HAZIR = { ...PAYLASIM, rpc: 'https://ornek.supabase.co/rest/v1/rpc/hazir_onizleme' };

async function worker() {
  const kod = workerKodu(AYAR, PAYLASIM, HAZIR);
  return (await import('data:text/javascript,' + encodeURIComponent(kod))).default;
}

function sahteAssets(sayfa = { durum: 200, tur: 'text/html; charset=utf-8', govde: sabitEkle(HTML, sabitEtiketler(tr.davet.og, tr.marka.ad)) }) {
  const istekler = [];
  return {
    istekler,
    fetch: async (istek) => {
      const u = new URL(istek.url);
      istekler.push(u.pathname);
      if (u.pathname === '/r/_token') return new Response(sayfa.govde, { status: sayfa.durum, headers: { 'content-type': sayfa.tur, etag: 'x', 'content-length': '1' } });
      return new Response('statik ' + u.pathname, { status: 200, headers: { 'content-type': 'text/plain' } });
    },
  };
}

test('worker: /r/{token} sayfasına görsel etiketi ekler; dış istek yok', async () => {
  const w = await worker();
  const assets = sahteAssets();
  const disaIstek = globalThis.fetch;
  globalThis.fetch = () => assert.fail('worker dışarı istek atmamalı');
  try {
    const c = await w.fetch(new Request('https://gezi-web.pages.dev/r/Ab3dE5gH'), { ASSETS: assets });
    assert.equal(c.status, 200);
    const html = await c.text();
    assert.match(html, /og:image" content="https:\/\/ornek\.supabase\.co\/functions\/v1\/davetiye-gorsel\?t=Ab3dE5gH"/);
    assert.match(html, /og:title/);
    assert.ok(html.indexOf('og:image') < html.indexOf('</head>'));
    assert.equal(c.headers.get('etag'), null);
    assert.deepEqual(assets.istekler, ['/r/_token']);
    // Diğer yollar ve bozuk token: statik sunucuya olduğu gibi.
    assert.doesNotMatch(await (await w.fetch(new Request('https://gezi-web.pages.dev/r/_token'), { ASSETS: assets })).text(), /og:image/);
    for (const yol of ['/r/a/b', '/r/g/a/b', '/giris', '/assets/x.js', '/.well-known/assetlinks.json']) {
      assert.equal(await (await w.fetch(new Request('https://gezi-web.pages.dev' + yol), { ASSETS: assets })).text(), 'statik ' + yol);
    }
    // Biçim dışı token: _redirects'in yaptığı gibi davet sayfası (etiketsiz), 404 değil.
    for (const yol of ['/r/x', '/r/a%22b']) {
      const c2 = await w.fetch(new Request('https://gezi-web.pages.dev' + yol), { ASSETS: assets });
      assert.equal(c2.status, 200, yol);
      const h2 = await c2.text();
      assert.match(h2, /og:title/, yol);
      assert.doesNotMatch(h2, /og:image/, yol);
    }
  } finally {
    globalThis.fetch = disaIstek;
  }
});

test('worker: kopya sayfa gelmezse istek olduğu gibi statik sunucuya (sayfa yine açılır)', async () => {
  const w = await worker();
  const assets = sahteAssets({ durum: 308, tur: 'text/plain', govde: '' });
  const c = await w.fetch(new Request('https://gezi-web.pages.dev/r/Ab3dE5gH'), { ASSETS: assets });
  assert.equal(await c.text(), 'statik /r/Ab3dE5gH');
});

test('worker: kopya istenirken koşullu başlık gitmez; hata olursa statik sunucuya düşer', async () => {
  const w = await worker();
  const gorulen = [];
  const assets = {
    fetch: async (istek) => {
      gorulen.push(istek.headers.get('if-none-match'));
      return new Response(HTML, { status: 200, headers: { 'content-type': 'text/html' } });
    },
  };
  let gecis = false;
  const c = await w.fetch(new Request('https://gezi-web.pages.dev/r/Ab3dE5gH', { headers: { 'if-none-match': '"x"' } }), { ASSETS: assets }, { passThroughOnException: () => (gecis = true) });
  assert.equal(c.status, 200);
  assert.deepEqual(gorulen, [null]);
  assert.equal(gecis, true);
  const bas = await w.fetch(new Request('https://gezi-web.pages.dev/r/Ab3dE5gH', { method: 'HEAD' }), { ASSETS: assets });
  assert.equal(bas.status, 200);
  assert.equal(await bas.text(), '');
});

test('#803 KK7: worker /r/h/{slug} için hazır gezi kopya sayfasını getirir (etiketsiz); diğer iki parçalı yollar statik', async () => {
  const w = await worker();
  const istekler = [];
  const assets = {
    fetch: async (istek) => {
      const u = new URL(istek.url);
      istekler.push(u.pathname);
      if (u.pathname === '/r/h/_slug') return new Response('hazir sayfa', { status: 200, headers: { 'content-type': 'text/html' } });
      return new Response('statik ' + u.pathname, { status: 200, headers: { 'content-type': 'text/plain' } });
    },
  };
  for (const yol of ['/r/h/eskisehir-bir-gun', '/r/h/eskisehir-bir-gun/']) {
    const c = await w.fetch(new Request('https://gezi-web.pages.dev' + yol), { ASSETS: assets });
    assert.equal(c.status, 200, yol);
    assert.equal(await c.text(), 'hazir sayfa', yol);
  }
  assert.deepEqual(istekler, ['/r/h/_slug', '/r/h/_slug']);
  const bas = await w.fetch(new Request('https://gezi-web.pages.dev/r/h/x-y', { method: 'HEAD' }), { ASSETS: assets });
  assert.equal(bas.status, 200);
  assert.equal(await bas.text(), '');
  for (const yol of ['/r/h/a/b', '/r/a/b', '/gezi/x-y']) {
    assert.equal(await (await w.fetch(new Request('https://gezi-web.pages.dev' + yol), { ASSETS: assets })).text(), 'statik ' + yol);
  }
  // Kopya gelmezse istek olduğu gibi statik sunucuya.
  const yok = {
    fetch: async (istek) => (new URL(istek.url).pathname === '/r/h/_slug' ? new Response('', { status: 404 }) : new Response('statik', { status: 200 })),
  };
  assert.equal(await (await w.fetch(new Request('https://gezi-web.pages.dev/r/h/x-y'), { ASSETS: yok })).text(), 'statik');
  // Kopya HTML değilse (ör. hata sayfası metni) de statik sunucuya.
  const duz = {
    fetch: async (istek) => new Response(new URL(istek.url).pathname === '/r/h/_slug' ? 'duz metin' : 'statik', { status: 200, headers: { 'content-type': 'text/plain' } }),
  };
  assert.equal(await (await w.fetch(new Request('https://gezi-web.pages.dev/r/h/x-y?eski=1'), { ASSETS: duz })).text(), 'statik');
});
