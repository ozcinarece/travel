// #808: hazır gezi linkinin (/r/h/{slug}) önizleme etiketleri ve Cloudflare Pages worker'ındaki hazır gezi dalı.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { sabitEkle, workerKodu } from './web-davet-og.mjs';
import { HAZIR_SAYFA, hazirAyari, hazirEtiketleri, hazirMetni, hazirSlugu, paylasimAyari } from './web-paylasim-og.mjs';

const tr = JSON.parse(readFileSync(new URL('../src/i18n/tr.json', import.meta.url), 'utf8'));
const KOK = 'https://ornek.supabase.co';
const DEGERLER = { url: KOK + '/', anahtar: 'sb_publishable_ornek' };
const H = hazirAyari(tr, DEGERLER);
const P = paylasimAyari(tr, DEGERLER);
const DAVET = { gorselKoku: KOK + '/functions/v1/davetiye-gorsel', genislik: 1200, yukseklik: 630, alt: tr.davet.og.gorsel };
const HTML = '<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>Tripmate</title></head><body><div id="root"></div></body></html>';
const SAYFA = sabitEkle(HTML, H.sabit);
const SLUG = 'eskisehir-bir-gun';
const KOKEN = 'https://gezi-web.pages.dev';
const COMMONS = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Eski%C5%9Fehir_Odunpazar%C4%B1.jpg/1280px-Eski%C5%9Fehir_Odunpazar%C4%B1.jpg';
const BYSA = { yazar: 'Ali Veli', lisans: 'CC BY-SA 4.0', kaynak_url: 'https://commons.wikimedia.org/wiki/File:X.jpg' };
const OZET = { baslik: 'Eskişehir’de bir gün', sehir: 'Eskişehir', gun_sayisi: 3, durak_sayisi: 12, kapak_url: null, kapak_atif: null, amac: 'lezzet' };
const WHATSAPP = 'WhatsApp/2.23.20.0 A';
const IMESSAGE = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0';
const INSAN = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const meta = (e, ad) => (new RegExp('property="' + ad + '" content="([^"]*)"').exec(e) || [])[1];

test('KK1: sabit etiketler tr.json hazirGezi.og\'dan; sayfa r/h/[slug].html; RPC hazir_onizleme', () => {
  assert.equal(HAZIR_SAYFA, 'r/h/[slug].html');
  assert.equal(tr.hazirGezi.og.baslik, "Tripmate'te hazır gezi");
  assert.equal(tr.hazirGezi.og.aciklama, 'Gün gün plan, haritada duraklar. Arkadaşlarınla birlikte gez.');
  assert.match(H.sabit, /^<meta id="tripmate-og" property="og:site_name" content="Tripmate">/);
  assert.equal(meta(H.sabit, 'og:locale'), 'tr_TR');
  assert.equal(meta(H.sabit, 'og:title'), "Tripmate'te hazır gezi");
  assert.equal(meta(H.sabit, 'og:description'), tr.hazirGezi.og.aciklama);
  assert.match(H.sabit, /<meta name="description" content="Gün gün plan, haritada duraklar\. Arkadaşlarınla birlikte gez\.">/);
  assert.doesNotMatch(H.sabit, /og:image|og:url/);
  assert.equal(H.rpc, KOK + '/rest/v1/rpc/hazir_onizleme');
  // Paylaşım ayarı değişmedi.
  assert.equal(P.rpc, KOK + '/rest/v1/rpc/paylasim_onizleme');
  assert.notEqual(P.sabit, H.sabit);
  assert.ok(SAYFA.indexOf('tripmate-og') < SAYFA.indexOf('</head>'));
});

test('KK5: slug yalnız /r/h/{geziler.slug biçimi}; kopya, iki parça ve biçim dışı null', () => {
  assert.equal(hazirSlugu('/r/h/' + SLUG), SLUG);
  assert.equal(hazirSlugu('/r/h/' + SLUG + '/'), SLUG);
  assert.equal(hazirSlugu('/r/h/ab'), 'ab');
  for (const yol of ['/r/h/_slug', '/r/h/a', '/r/h/Eskisehir', '/r/h/' + 'a'.repeat(81), '/r/h/a%22b', '/r/h/a%3Cb%3E', '/r/h/%E0%A4%A', '/r/h/a/b', '/r/g/' + SLUG, '/r/' + SLUG, '/r/h/']) {
    assert.equal(hazirSlugu(yol), null, yol);
  }
});

test('KK2: başlık gezinin başlığı, açıklama "3 gün · 12 durak"; bozuk özet null', () => {
  assert.deepEqual(hazirMetni(OZET, H.metin), { baslik: 'Eskişehir’de bir gün', aciklama: '3 gün · 12 durak', sehir: 'Eskişehir' });
  assert.equal(hazirMetni({ ...OZET, baslik: '  Kısa gezi  ' }, H.metin).baslik, 'Kısa gezi');
  for (const bozuk of [null, [], {}, 'x', { ...OZET, baslik: ' ' }, { ...OZET, baslik: null }, { ...OZET, sehir: '' }, { ...OZET, gun_sayisi: '3' }, { ...OZET, durak_sayisi: -1 }]) {
    assert.equal(hazirMetni(bozuk, H.metin), null, JSON.stringify(bozuk));
  }
});

test('KK2 · KK3 · KK5: etiketler; görsel #715 kuralı (atıfsız kapak, yoksa amaç zemini, yoksa amac-yok); og:url', () => {
  const e = hazirEtiketleri(OZET, SLUG, KOKEN, H);
  assert.equal(meta(e, 'og:title'), 'Eskişehir’de bir gün');
  assert.equal(meta(e, 'og:description'), '3 gün · 12 durak');
  assert.equal(meta(e, 'og:url'), KOKEN + '/r/h/' + SLUG);
  assert.equal(meta(e, 'og:site_name'), 'Tripmate');
  // Kapak yok → gezinin ilk amacının zemini, ölçüyle.
  assert.equal(meta(e, 'og:image'), KOKEN + '/og/amac-lezzet.png');
  assert.equal(meta(e, 'og:image:width'), '1200');
  assert.equal(meta(e, 'og:image:height'), '630');
  assert.equal(meta(e, 'og:image:alt'), 'Eskişehir gezisi');
  assert.match(e, /twitter:card" content="summary_large_image"/);
  // Amaç yok ya da tanınmıyor → amac-yok.
  for (const amac of [null, undefined, '', 'deniz', '../x']) assert.equal(meta(hazirEtiketleri({ ...OZET, amac }, SLUG, KOKEN, H), 'og:image'), KOKEN + '/og/amac-yok.png', String(amac));
  // Atıf gerektirmeyen editör kapağı (CC0, Tripmate) → kapak, ölçüsüz.
  const cc0 = hazirEtiketleri({ ...OZET, kapak_url: COMMONS, kapak_atif: { yazar: 'Ali Veli', lisans: 'CC0' } }, SLUG, KOKEN, H);
  assert.equal(meta(cc0, 'og:image'), COMMONS);
  assert.doesNotMatch(cc0, /og:image:width|amac-/);
  // Atıf gereken kapak → amaç zemini; kapak adresi yazılmaz.
  const bysa = hazirEtiketleri({ ...OZET, kapak_url: COMMONS, kapak_atif: BYSA }, SLUG, KOKEN, H);
  assert.equal(meta(bysa, 'og:image'), KOKEN + '/og/amac-lezzet.png');
  assert.doesNotMatch(bysa, /upload\.wikimedia|Ali Veli/);
  // Google ya da başka adres hiç yazılmaz (atıfsız kapak olsa bile).
  for (const kapak_url of ['https://lh3.googleusercontent.com/p/abc', 'https://maps.googleapis.com/maps/api/place/photo?photoreference=x', 'https://places.googleapis.com/v1/places/x/photos/y/media', 'https://kotu.example/x.jpg']) {
    const g = hazirEtiketleri({ ...OZET, kapak_url, kapak_atif: { yazar: 'Tripmate' } }, SLUG, KOKEN, H);
    assert.doesNotMatch(g, /google|kotu\.example/, kapak_url);
    assert.equal(meta(g, 'og:image'), KOKEN + '/og/amac-lezzet.png');
  }
  // KK5: kaçış; her `<` bir meta etiketi açar.
  const kotu = hazirEtiketleri({ ...OZET, baslik: '"><script>alert(1)</script>', sehir: 'A&B"<i>' }, SLUG, 'https://x"><b>', H);
  assert.ok(kotu.split('<').slice(1).every((p) => p.startsWith('meta ')), kotu);
  assert.doesNotMatch(kotu, /="[^"]*"[^ >]/);
  assert.match(kotu, /&quot;&gt;&lt;script&gt;/);
  assert.equal(hazirEtiketleri({ ...OZET, baslik: '' }, SLUG, KOKEN, H), null);
});

async function worker() {
  return (await import('data:text/javascript,' + encodeURIComponent(workerKodu(DAVET, P, H)))).default;
}

function sahteAssets(sayfa = { durum: 200, tur: 'text/html; charset=utf-8', govde: SAYFA }) {
  const istekler = [];
  return {
    istekler,
    fetch: async (istek) => {
      const u = new URL(istek.url);
      istekler.push(u.pathname);
      if (u.pathname === '/r/h/_slug') return new Response(sayfa.govde, { status: sayfa.durum, headers: { 'content-type': sayfa.tur, etag: 'x', 'content-length': '1' } });
      return new Response('statik ' + u.pathname, { status: 200, headers: { 'content-type': 'text/plain' } });
    },
  };
}

/** Supabase taklidi: yalnız hazir_onizleme; her dış istek kaydedilir (başka adres testi düşürür). */
async function supabaseIle(cevap, fn) {
  const cagrilar = [];
  const eski = globalThis.fetch;
  globalThis.fetch = async (adres, ayar) => {
    cagrilar.push({ adres: String(adres), govde: ayar && ayar.body, basliklar: ayar && ayar.headers });
    if (String(adres) !== H.rpc) assert.fail('beklenmeyen dış istek: ' + adres);
    return typeof cevap === 'function' ? cevap(ayar) : new Response(JSON.stringify(cevap), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    await fn(cagrilar);
  } finally {
    globalThis.fetch = eski;
  }
}

const iste = (w, yol, ua, assets, ayar = {}) => w.fetch(new Request(KOKEN + yol, { ...ayar, headers: { 'user-agent': ua, ...(ayar.headers || {}) } }), { ASSETS: assets });

test('KK2 worker: WhatsApp ve iMessage botuna gezinin başlığı ve açıklaması; tek RPC (p_slug), Google yok', async () => {
  const w = await worker();
  for (const ua of [WHATSAPP, IMESSAGE]) {
    await supabaseIle(OZET, async (cagrilar) => {
      const assets = sahteAssets();
      const c = await iste(w, '/r/h/' + SLUG, ua, assets);
      assert.equal(c.status, 200);
      const html = await c.text();
      assert.equal(meta(html, 'og:title'), 'Eskişehir’de bir gün');
      assert.equal(meta(html, 'og:description'), '3 gün · 12 durak');
      assert.equal(meta(html, 'og:url'), KOKEN + '/r/h/' + SLUG);
      assert.equal(meta(html, 'og:image'), KOKEN + '/og/amac-lezzet.png');
      assert.equal((html.match(/og:title/g) || []).length, 1);
      assert.doesNotMatch(html, /hazır gezi"/, 'genel blok değişti');
      assert.doesNotMatch(html, /google/i);
      // #816 KK3: yayındaki hazır gezi kısa süre paylaşılan önbelleğe girer; User-Agent'a göre ayrılır.
      assert.equal(c.headers.get('cache-control'), 'public, max-age=60');
      assert.match(c.headers.get('vary') || '', /User-Agent/);
      assert.deepEqual(assets.istekler, ['/r/h/_slug']);
      assert.equal(cagrilar.length, 1);
      assert.deepEqual(JSON.parse(cagrilar[0].govde), { p_slug: SLUG });
      assert.equal(cagrilar[0].basliklar.apikey, 'sb_publishable_ornek');
    });
  }
});

test('KK2: insan ziyaretçide Supabase isteği yok; kopya sayfa sabit etiketlerle', async () => {
  const w = await worker();
  await supabaseIle(OZET, async (cagrilar) => {
    for (const yol of ['/r/h/' + SLUG, '/r/h/' + SLUG + '/', '/r/h/' + SLUG + '?eski=1', '/r/h/Bozuk_Slug']) {
      for (const ua of [INSAN, '', 'curl/8.0']) {
        const c = await iste(w, yol, ua, sahteAssets());
        assert.equal(c.status, 200, yol);
        const html = await c.text();
        assert.equal(meta(html, 'og:title'), "Tripmate'te hazır gezi", yol);
        assert.doesNotMatch(html, /og:image/, yol);
        assert.match(c.headers.get('vary') || '', /User-Agent/);
        // #816 KK3: insan ziyaretçi cevabı değişmez (statik kopyanın başlıkları; taklitte Cache-Control yok).
        assert.equal(c.headers.get('cache-control'), null, yol);
      }
    }
    // Bot da olsa biçim dışı slug ve kopya sayfanın kendisi: RPC yok.
    for (const yol of ['/r/h/Bozuk_Slug', '/r/h/_slug', '/r/h/a', '/r/h/a%22b']) {
      assert.equal(meta(await (await iste(w, yol, WHATSAPP, sahteAssets())).text(), 'og:title'), "Tripmate'te hazır gezi", yol);
    }
    // HEAD: gövdesiz, RPC yok.
    const bas = await iste(w, '/r/h/' + SLUG, WHATSAPP, sahteAssets(), { method: 'HEAD' });
    assert.equal(bas.status, 200);
    assert.equal(await bas.text(), '');
    assert.equal(cagrilar.length, 0);
  });
});

test('KK1 · KK4: yayında olmayan/bilinmeyen gezi (RPC null), Supabase hatası ya da zaman aşımı → sabit etiketler', async () => {
  const w = await worker();
  const durumlar = [
    null,
    () => new Response('{"message":"x"}', { status: 500 }),
    () => new Response('<html>', { status: 200 }),
    () => Promise.reject(new Error('ağ')),
    (ayar) => new Promise((_, ret) => ayar.signal.addEventListener('abort', () => ret(new Error('zaman aşımı')))),
    { ...OZET, baslik: '' },
    [OZET],
  ];
  for (const cevap of durumlar) {
    await supabaseIle(cevap, async () => {
      const c = await iste(w, '/r/h/' + SLUG, WHATSAPP, sahteAssets());
      assert.equal(c.status, 200);
      const html = await c.text();
      assert.equal(meta(html, 'og:title'), "Tripmate'te hazır gezi");
      assert.doesNotMatch(html, /og:image|Eskişehir/);
      // #816 KK3: sabit etiketli cevap statik kopyanın başlıklarıyla; kısa önbellek yalnız gezinin özetinde.
      assert.equal(c.headers.get('cache-control'), null);
    });
  }
});

test('worker: sabit blok yoksa RPC gitmez; kopya gelmezse ya da POST ise istek statik sunucuya', async () => {
  const w = await worker();
  await supabaseIle(OZET, async (cagrilar) => {
    assert.equal(await (await iste(w, '/r/h/' + SLUG, WHATSAPP, sahteAssets({ durum: 200, tur: 'text/html', govde: HTML }))).text(), HTML);
    assert.equal(await (await iste(w, '/r/h/' + SLUG, WHATSAPP, sahteAssets({ durum: 404, tur: 'text/html', govde: '' }))).text(), 'statik /r/h/' + SLUG);
    assert.equal(await (await iste(w, '/r/h/' + SLUG, WHATSAPP, sahteAssets(), { method: 'POST', body: 'x' })).text(), 'statik /r/h/' + SLUG);
    assert.equal(await (await iste(w, '/r/h/a/b', WHATSAPP, sahteAssets())).text(), 'statik /r/h/a/b');
    assert.equal(cagrilar.length, 0);
  });
});
