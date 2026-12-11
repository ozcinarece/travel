// #1407 KK4: konum yenilemede 404 ayrımı. Google sahte `fetch` ile taklit edilir (gerçek istek ve Google içeriği yok;
// kimlikler ve koordinatlar uydurma). Çalıştırma: `cd supabase/functions && deno test --no-lock --allow-env _shared/`.
import { GoogleHatasi, konumYenile } from './google.ts';
import { icerikKonumu, yenilemeAdimi } from './konumDenemesi.ts';
import { bosSonuc } from './placesYenile.ts';

function esit(a: unknown, b: unknown, mesaj: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${mesaj}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);
}

const GIZLI = 'ChIJgizliKimlik';
type Cevap = { durum: number; govde: string } | 'ag';
const notFound = { durum: 404, govde: JSON.stringify({ error: { code: 404, message: GIZLI, status: 'NOT_FOUND' } }) };
const govdesiz404 = { durum: 404, govde: '' };
const baska404 = { durum: 404, govde: '<html>Not Found</html>' };
const durumlu404 = { durum: 404, govde: JSON.stringify({ error: { code: 404, message: GIZLI, status: 'UNAVAILABLE' } }) };
const sunucu = { durum: 503, govde: JSON.stringify({ error: { code: 503, message: GIZLI, status: 'UNAVAILABLE' } }) };
const tamam = { durum: 200, govde: JSON.stringify({ location: { latitude: 40.5, longitude: 31.5 } }) };

/** Tek cevaplı sahte Google; `console.error` çağrılarını toplar. */
async function sahte<T>(c: Cevap, is: () => Promise<T>): Promise<{ sonuc?: T; hata?: unknown; loglar: unknown[][] }> {
  const asil = globalThis.fetch;
  const asilHata = console.error;
  const loglar: unknown[][] = [];
  Deno.env.set('GOOGLE_SERVER_KEY', 'sahte');
  globalThis.fetch = (() => (c === 'ag' ? Promise.reject(new TypeError('ag')) : Promise.resolve(new Response(c.govde || null, { status: c.durum })))) as typeof fetch;
  console.error = (...a: unknown[]) => void loglar.push(a);
  try {
    return { sonuc: await is(), loglar };
  } catch (e) {
    return { hata: e, loglar };
  } finally {
    globalThis.fetch = asil;
    console.error = asilHata;
  }
}

/** Çağrılan RPC adlarını kaydeden sahte veritabanı. */
function sahteRpc() {
  const cagrilar: string[] = [];
  const rpc = (ad: string) => {
    cagrilar.push(ad);
    return Promise.resolve({ data: ad === 'places_koordinat_yenile' ? 2 : [{ yer: 1 }], error: null });
  };
  return { rpc, cagrilar };
}

Deno.test('KK1: konumYenile yalnız 404 + NOT_FOUND ile null döner', async () => {
  const r = await sahte(notFound, () => konumYenile('a', 'location'));
  if (r.hata) throw r.hata;
  esit(r.sonuc, null, 'NOT_FOUND');
});

Deno.test('KK1: gövdesiz, HTML gövdeli ve başka durumlu 404 fırlatır', async () => {
  for (const [ad, c] of Object.entries({ govdesiz404, baska404, durumlu404 })) {
    const r = await sahte(c, () => konumYenile('a', 'location'));
    if (!(r.hata instanceof GoogleHatasi) || r.hata.durum !== 404) throw new Error(`${ad}: GoogleHatasi(404) bekleniyordu`);
  }
});

Deno.test('KK2: places-yenile NOT_FOUND\'da koordinatı boşaltır ve işaretler', async () => {
  const { rpc, cagrilar } = sahteRpc();
  const s = bosSonuc();
  const r = await sahte(notFound, () => yenilemeAdimi(rpc, 'a', s));
  if (r.hata) throw r.hata;
  esit(cagrilar, ['places_koordinat_bosalt', 'places_bulunamadi'], 'rpc');
  esit([s.bulunamadi, s.bosaltilan, s.hatali], [1, 1, 0], 'sayaçlar');
  esit(r.sonuc, { artArda: 'sifirla', google: false }, 'adım');
});

Deno.test('KK2: places-yenile başka her hatada boşaltmaz, işaretlemez; hata sayılır (sonraki koşuda yeniden denenir)', async () => {
  for (const [ad, c] of Object.entries({ govdesiz404, baska404, durumlu404, sunucu, ag: 'ag' as const })) {
    const { rpc, cagrilar } = sahteRpc();
    const s = bosSonuc();
    const r = await sahte(c, () => yenilemeAdimi(rpc, 'a', s));
    if (r.hata) throw r.hata;
    esit(cagrilar, [], `${ad} rpc`);
    esit([s.bulunamadi, s.bosaltilan, s.hatali], [0, 0, 1], `${ad} sayaçlar`);
    esit(r.sonuc, { artArda: 'artir', google: true }, `${ad} adım`);
  }
});

Deno.test('KK2: başarılı cevapta koordinat yazılır', async () => {
  const { rpc, cagrilar } = sahteRpc();
  const s = bosSonuc();
  const r = await sahte(tamam, () => yenilemeAdimi(rpc, 'a', s));
  if (r.hata) throw r.hata;
  esit(cagrilar, ['places_koordinat_yenile'], 'rpc');
  esit([s.yenilenen, s.satir], [1, 2], 'sayaçlar');
});

Deno.test('KK3: icerik-google konum — 404 yalnız NOT_FOUND; başka 404 502, 5xx kendi durumu, ağ 500', async () => {
  const beklenen: [Cevap, unknown][] = [
    [notFound, { place_id: 'a', hata: 404 }],
    [govdesiz404, { place_id: 'a', hata: 502 }],
    [baska404, { place_id: 'a', hata: 502 }],
    [durumlu404, { place_id: 'a', hata: 502 }],
    [sunucu, { place_id: 'a', hata: 503 }],
    ['ag', { place_id: 'a', hata: 500 }],
    [tamam, { place_id: 'a', lat: 40.5, lng: 31.5 }],
  ];
  for (const [c, b] of beklenen) {
    const r = await sahte(c, () => icerikKonumu('a'));
    if (r.hata) throw r.hata;
    esit(r.sonuc, b, JSON.stringify(c));
  }
});

Deno.test('KK4: hata logu yalnız etiket, tür ve durum; place_id ve Google metni yok', async () => {
  const r1 = await sahte(durumlu404, () => yenilemeAdimi(sahteRpc().rpc, GIZLI, bosSonuc()));
  const r2 = await sahte(sunucu, () => icerikKonumu(GIZLI));
  const r3 = await sahte('ag', () => yenilemeAdimi(sahteRpc().rpc, GIZLI, bosSonuc()));
  esit(r1.loglar, [['places-yenile: google', 'GoogleHatasi', 404]], 'places-yenile logu');
  esit(r2.loglar, [['icerik-google konum', 'GoogleHatasi', 503]], 'icerik-google logu');
  esit(r3.loglar, [['places-yenile: google', 'TypeError', 'ag']], 'ağ logu');
  for (const l of [r1, r2, r3].flatMap((r) => r.loglar)) if (JSON.stringify(l).includes('ChIJ')) throw new Error('logda gizli metin');
});
