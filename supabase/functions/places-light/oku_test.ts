// #1379 KK4: places-light'ın 404 / 5xx ayrımı. Google sahte `fetch` ile taklit edilir (gerçek istek ve Google içeriği yok;
// kimlikler ve koordinatlar uydurma). Çalıştırma: `cd supabase/functions && deno test --no-lock --allow-env places-light/`.
import { GoogleHatasi } from '../_shared/google.ts';
import { lightOku, type LightSecenek } from './oku.ts';

const SECENEK: LightSecenek = { sehir: false, saatler: false, foto: false, ozet: false, puansiz: true };

function esit(a: unknown, b: unknown, mesaj: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${mesaj}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);
}

/** Kimliğe göre durum: listede yoksa 200 (uydurma kayıt). Giden istek sayısını sayar. */
async function sahteGoogle<T>(durumlar: Record<string, number>, is: () => Promise<T>): Promise<{ sonuc: T | undefined; hata: unknown; istek: number }> {
  const asil = globalThis.fetch;
  Deno.env.set('GOOGLE_SERVER_KEY', 'sahte');
  let istek = 0;
  globalThis.fetch = ((girdi: string | URL | Request) => {
    istek++;
    const url = new URL(typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url);
    const id = decodeURIComponent(url.pathname.split('/').pop() ?? '');
    const durum = durumlar[id] ?? 200;
    if (durum !== 200) return Promise.resolve(new Response(JSON.stringify({ error: { code: durum } }), { status: durum }));
    return Promise.resolve(Response.json({ id, location: { latitude: 1, longitude: 2 } }));
  }) as typeof fetch;
  try {
    return { sonuc: await is(), hata: undefined, istek };
  } catch (e) {
    return { sonuc: undefined, hata: e, istek };
  } finally {
    globalThis.fetch = asil;
  }
}

Deno.test('KK1: tek kimlik 404 bütün isteği düşürmez; o kimlik bulunamayan, diğerleri normal', async () => {
  const r = await sahteGoogle({ b: 404 }, () => lightOku(['a', 'b', 'c'], undefined, SECENEK));
  if (r.hata) throw r.hata;
  esit(r.sonuc?.yerler.map((y) => y?.place_id ?? null), ['a', null, 'c'], 'yerler sırası');
  esit(r.sonuc?.bulunamayan, ['b'], 'bulunamayan');
  // KK3: kimlik başına bir istek; yeniden deneme yok.
  esit(r.istek, 3, 'istek sayısı');
});

Deno.test('KK1: 5xx ve kota (429) bütün isteği düşürür (index.ts 502 döner)', async () => {
  for (const durum of [500, 503, 429]) {
    const r = await sahteGoogle({ b: durum }, () => lightOku(['a', 'b', 'c'], undefined, SECENEK));
    if (!(r.hata instanceof GoogleHatasi) || r.hata.durum !== durum) throw new Error(`${durum}: GoogleHatasi bekleniyordu`);
    esit(r.istek, 3, `${durum} istek sayısı`);
  }
});

Deno.test('KK1: 404 ile 5xx aynı istekteyse 5xx kazanır (502)', async () => {
  const r = await sahteGoogle({ a: 404, b: 503 }, () => lightOku(['a', 'b'], undefined, SECENEK));
  if (!(r.hata instanceof GoogleHatasi) || r.hata.durum !== 503) throw new Error('503 GoogleHatasi bekleniyordu');
});

Deno.test('KK1: hepsi 404 → boş değil, null yerler ve hepsi bulunamayan', async () => {
  const r = await sahteGoogle({ a: 404 }, () => lightOku(['a'], undefined, SECENEK));
  if (r.hata) throw r.hata;
  esit(r.sonuc, { yerler: [null], bulunamayan: ['a'] }, 'cevap');
});
