// davetiye-gorsel — #667 KK2 (#231): davet linkinin Open Graph önizleme görseli. GET ?t={davet token'ı} → 1200×630 PNG:
// "Planın hazır" davetiye kartı (`_shared/davetiyeKarti.ts`), uygulamadaki kartla aynı.
//
// Herkese açık (WhatsApp gibi önizleme tarayıcıları oturum taşımaz; JWT geçidi kapalı dağıtılır, supabase-migrate.yml):
// token'ı bilen herkes görür, yani davet sayfasının (/r/{token}) zaten gösterdiğinden fazlası yok; davet edenin adı ve
// yüzü görselde hiç yok (#231). Veri yalnız `davet_ozeti`nden (sayfanın kullandığı RPC).
//
// Önbellek: anahtar = SHA-256(görsel sürümü + kartın görünen her şeyi). Görsel özel `davetiye` kovasında
// `{trip_id}/{anahtar}.png`; aynı kart için ikinci kez çizilmez. Kart değişince yeni görsel çizilir, aynı seyahatin eski
// görselleri silinir (yalnız önbellek). Cevap `Cache-Control: public, max-age=600`.
//
// Dış istek: Google'a SIFIR. Kapak yalnız Commons ya da kendi `icerik` kovamızdan (izin listesi); yazı tipi ve resvg
// WebAssembly'si yalnız soğuk başlangıçta bir kez, sabit sürümle npm CDN'inden. Log'a token, seyahat kimliği yazılmaz.
import { createClient } from 'npm:@supabase/supabase-js@2';
import satori from 'npm:satori@0.18.3';
import { initWasm, Resvg } from 'npm:@resvg/resvg-wasm@2.6.2';

import { GORSEL, kartAgaci, kartModeli, onbellekGirdisi, type OzetGirdisi } from '../_shared/davetiyeKarti.ts';

const KOVA = 'davetiye';
/** Davet token'ı (trips.invite_token) biçimi; başka her şey 404 (veritabanına gitmeden). */
const TOKEN = /^[A-Za-z0-9_-]{6,64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const KAPAK_EN_COK = 4 * 1024 * 1024;
/** Dış istekler (kapak, soğuk başlangıçta yazı tipi ve wasm) en çok bu kadar bekler; takılan istek fonksiyonu tutmaz. */
const KAPAK_SURESI_MS = 4000;
const CDN_SURESI_MS = 8000;
const RESVG_SURUM = '2.6.2';
const FIGTREE_SURUM = '0.4.1';
const CDNLER = ['https://cdn.jsdelivr.net/npm', 'https://unpkg.com'];
// Wikimedia kullanıcı ajanı kuralı: tanıtıcı ad (kişisel bilgi yok; içerik hattıyla aynı).
const KULLANICI_AJANI = 'TripmateDavetiye/1.0 (https://github.com/ozcinarece/travel)';

const cevap = (govde: BodyInit | null, durum: number, ek: Record<string, string> = {}) =>
  new Response(govde, { status: durum, headers: { 'Access-Control-Allow-Origin': '*', ...ek } });
const yok = () => cevap('bulunamadı', 404, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=60' });
const png = (veri: Uint8Array | Blob, sure = 600) => cevap(veri as BodyInit, 200, { 'content-type': 'image/png', 'cache-control': `public, max-age=${sure}` });

async function cdndenAl(yol: string): Promise<Uint8Array> {
  for (const kok of CDNLER) {
    try {
      const c = await fetch(`${kok}/${yol}`, { signal: AbortSignal.timeout(CDN_SURESI_MS) });
      if (c.ok) return new Uint8Array(await c.arrayBuffer());
      await c.body?.cancel();
    } catch {
      // sıradaki CDN
    }
  }
  throw new Error('kaynak indirilemedi');
}

/** Soğuk başlangıçta bir kez: resvg WebAssembly ve Figtree 400/700/800. Önce paketin kendi dosyası, yoksa CDN. */
let hazirlik: Promise<{ name: string; data: ArrayBuffer; weight: 400 | 700 | 800; style: 'normal' }[]> | null = null;
function hazirla() {
  hazirlik ??= (async () => {
    let wasm: Uint8Array;
    try {
      wasm = await Deno.readFile(new URL(import.meta.resolve(`npm:@resvg/resvg-wasm@${RESVG_SURUM}/index_bg.wasm`)));
    } catch {
      wasm = await cdndenAl(`@resvg/resvg-wasm@${RESVG_SURUM}/index_bg.wasm`);
    }
    await initWasm(wasm);
    const agirliklar = [
      [400, '400Regular'],
      [700, '700Bold'],
      [800, '800ExtraBold'],
    ] as const;
    return Promise.all(
      agirliklar.map(async ([weight, ad]) => ({
        name: 'Figtree',
        data: (await cdndenAl(`@expo-google-fonts/figtree@${FIGTREE_SURUM}/${ad}/Figtree_${ad}.ttf`)).slice().buffer as ArrayBuffer,
        weight,
        style: 'normal' as const,
      })),
    );
  })().catch((e) => {
    hazirlik = null;
    throw e;
  });
  return hazirlik;
}

/** Gövdeyi en çok `sinir` bayta kadar okur; aşarsa okumayı keser ve null döner (content-length olmasa da bellek sınırlı). */
async function sinirliOku(c: Response, sinir: number): Promise<Uint8Array | null> {
  if (!c.body) return null;
  const okuyucu = c.body.getReader();
  const parcalar: Uint8Array[] = [];
  let toplam = 0;
  for (;;) {
    const { done, value } = await okuyucu.read();
    if (done) break;
    toplam += value.byteLength;
    if (toplam > sinir) {
      await okuyucu.cancel();
      return null;
    }
    parcalar.push(value);
  }
  const veri = new Uint8Array(toplam);
  let i = 0;
  for (const p of parcalar) {
    veri.set(p, i);
    i += p.byteLength;
  }
  return veri;
}

/** Kapak fotoğrafı data: adresi; JPEG/PNG değilse, büyükse, geç kalırsa ya da inmezse null (yer tutucu çizilir). */
async function kapakVerisi(url: string): Promise<string | null> {
  try {
    const c = await fetch(url, { headers: { 'user-agent': KULLANICI_AJANI }, redirect: 'error', signal: AbortSignal.timeout(KAPAK_SURESI_MS) });
    const tur = (c.headers.get('content-type') ?? '').split(';')[0].trim();
    const boyut = Number(c.headers.get('content-length') ?? '0');
    if (!c.ok || !['image/jpeg', 'image/png'].includes(tur) || boyut > KAPAK_EN_COK) {
      await c.body?.cancel();
      return null;
    }
    const veri = await sinirliOku(c, KAPAK_EN_COK);
    if (!veri) return null;
    let ikili = '';
    for (let i = 0; i < veri.length; i += 0x8000) ikili += String.fromCharCode(...veri.subarray(i, i + 0x8000));
    return `data:${tur};base64,${btoa(ikili)}`;
  } catch {
    return null;
  }
}

async function ozetle(metin: string): Promise<string> {
  const ham = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(metin));
  return [...new Uint8Array(ham)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (istek) => {
  if (istek.method === 'OPTIONS') return cevap(null, 204, { 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS' });
  if (istek.method !== 'GET' && istek.method !== 'HEAD') return cevap('yalnızca GET', 405);
  const token = new URL(istek.url).searchParams.get('t') ?? '';
  if (!TOKEN.test(token)) return yok();
  const url = Deno.env.get('SUPABASE_URL');
  const anahtar = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anahtar) return cevap('yapılandırma eksik', 500);
  const servis = createClient(url, anahtar, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data: ozet, error } = await servis.rpc('davet_ozeti', { token });
  if (error) {
    console.error('davetiye-gorsel: özet okunamadı', error.code ?? '');
    return cevap('geçici hata', 503, { 'retry-after': '30' });
  }
  const o = ozet as OzetGirdisi | null;
  if (!o || typeof o.trip_id !== 'string' || !UUID.test(o.trip_id)) return yok();

  const model = kartModeli(o, url);
  const yol = `${o.trip_id}/${await ozetle(onbellekGirdisi(model))}.png`;
  const kova = servis.storage.from(KOVA);
  const { data: onbellekte } = await kova.download(yol);
  if (onbellekte) return png(onbellekte);

  // Önbellekte yok: çiz, yaz, aynı seyahatin eski görsellerini sil.
  let cizim: Uint8Array;
  let kapak: string | null = null;
  try {
    const fonts = await hazirla();
    const ciz = async (k: string | null) => {
      const svg = await satori(kartAgaci(model, k) as unknown as Parameters<typeof satori>[0], { width: GORSEL.genislik, height: GORSEL.yukseklik, fonts });
      return new Resvg(svg, { fitTo: { mode: 'width', value: GORSEL.genislik } }).render().asPng();
    };
    kapak = model.kapak ? await kapakVerisi(model.kapak.url) : null;
    try {
      cizim = await ciz(kapak);
    } catch (e) {
      // Kapak çözülemediyse (bozuk dosya) kart yer tutucuyla çizilir; görsel yine çıkar.
      if (!kapak) throw e;
      kapak = null;
      cizim = await ciz(null);
    }
  } catch (e) {
    console.error('davetiye-gorsel: çizilemedi', e instanceof Error ? e.name : '');
    return cevap('geçici hata', 503, { 'retry-after': '30' });
  }
  // Kapak bekleniyordu ama inmedi (geçici olabilir): yer tutuculu görsel bu anahtarla önbelleğe yazılmaz (yoksa kart
  // değişene kadar kapaksız kalır) ve kısa süre önbelleklenir; sonraki istek kapağı yeniden dener.
  if (model.kapak && !kapak) return png(cizim, 60);
  const { error: yazmaHatasi } = await kova.upload(yol, cizim, { contentType: 'image/png', upsert: true });
  if (yazmaHatasi) {
    console.error('davetiye-gorsel: önbelleğe yazılamadı');
  } else {
    const { data: liste } = await kova.list(o.trip_id, { limit: 100 });
    const eskiler = (liste ?? []).map((d) => `${o.trip_id}/${d.name}`).filter((ad) => ad !== yol && ad.endsWith('.png'));
    if (eskiler.length > 0) await kova.remove(eskiler);
  }
  return png(cizim);
});
