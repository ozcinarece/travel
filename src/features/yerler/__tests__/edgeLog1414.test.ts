import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

// #1414 KK1–KK2: Edge Function'ların hata logunda Google'ın hata metni yok (gizliYok kalıbı). Her işleyici Jest'te gerçekten
// çalıştırılır: `Deno.serve` işleyiciyi yakalar, `npm:@supabase/supabase-js@2` taklit istemciyle değiştirilir; Google, sayaç
// ve sınır RPC'leri sahte `fetch` (ağ yok). Google her istekte gizli metinli bir hata gövdesi döner; loglarda bu metin
// geçmemeli, yalnız etiket, hata türü ve HTTP durumu (`GoogleHatasi`, KK-ek2). Kimlik, koordinat ve metinler uydurma.
// KK-ek1: places-yenile'de adımdaki RPC fırlatsa da turun sonunda 30 gün boşaltması (`places_koordinat_bosalt`) yapılır.

type Isleyici = (istek: Request) => Promise<Response>;
type Sonuc = { data?: unknown; error: { code?: string; message?: string } | null };

const GIZLI = 'ChIJgizliYerKimligi Bearer eyJsecret';
const ORTAM: Record<string, string> = {
  SUPABASE_URL: 'https://sahte.supabase.test',
  SUPABASE_ANON_KEY: 'sahte-anon',
  SUPABASE_SERVICE_ROLE_KEY: 'sahte-servis',
  GOOGLE_SERVER_KEY: 'sahte-google',
};
const TRIP = '11111111-2222-3333-4444-555555555555';
const GUN = '66666666-7777-8888-9999-000000000000';

/** Senaryo: tablo → sonuç, RPC → sonuç (ya da fırlatan söz). Çağrılan RPC adları kaydedilir. */
/** `tablo`'nun ikinci değeri: sorgu bir yazım mı (`upsert`, `update`, `delete`; #1426 yazım hatası testleri). */
type Senaryo = { tablo: (ad: string, yazim: boolean) => Sonuc; rpc: (ad: string) => Sonuc | Promise<Sonuc>; rpcler: string[] };
let mockSenaryo: Senaryo;

function mockSorgu(tablo: string) {
  const k: Record<string, unknown> = {};
  let yazim = false;
  for (const ad of ['select', 'eq', 'in', 'gte', 'or', 'not', 'order', 'limit', 'maybeSingle']) k[ad] = () => k;
  for (const ad of ['upsert', 'update', 'delete'])
    k[ad] = () => {
      yazim = true;
      return k;
    };
  k.then = (tamam: (s: Sonuc) => unknown, red?: (e: unknown) => unknown) => Promise.resolve(mockSenaryo.tablo(tablo, yazim)).then(tamam, red);
  return k;
}

jest.mock(
  'npm:@supabase/supabase-js@2',
  () => ({
    createClient: () => ({
      auth: { getClaims: async () => ({ data: { claims: { sub: 'sahte-kullanici', role: 'authenticated' } }, error: null }) },
      from: (tablo: string) => mockSorgu(tablo),
      rpc: async (ad: string) => {
        mockSenaryo.rpcler.push(ad);
        return mockSenaryo.rpc(ad);
      },
    }),
  }),
  { virtual: true },
);

/** Google'ın cevabı: varsayılan gizli metinli 503 (JSON gövde, `status: UNAVAILABLE`). */
let google: (url: string) => Response | Promise<Response>;
const googleHatasi = () =>
  new Response(JSON.stringify({ error: { code: 503, message: GIZLI, status: 'UNAVAILABLE' } }), { status: 503 });

function isleyiciYukle(fonksiyon: string): Isleyici {
  let yakalanan: Isleyici | undefined;
  (globalThis as { Deno?: unknown }).Deno = {
    serve: (h: Isleyici) => {
      yakalanan = h;
    },
    env: { get: (ad: string) => ORTAM[ad] },
  };
  jest.isolateModules(() => {
    jest.requireActual(`../../../../supabase/functions/${fonksiyon}/index.ts`);
  });
  if (!yakalanan) throw new Error('Deno.serve çağrılmadı');
  return yakalanan;
}

const istek = (fonksiyon: string, govde: unknown, jeton = 'sahte-jeton') =>
  new Request(`https://sahte.supabase.test/functions/v1/${fonksiyon}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${jeton}`, 'content-type': 'application/json' },
    body: JSON.stringify(govde),
  });

let hata: jest.SpiedFunction<typeof console.error>;
let asilFetch: typeof fetch;
const loglar = () => JSON.stringify(hata.mock.calls);

beforeEach(() => {
  mockSenaryo = { tablo: () => ({ data: null, error: null }), rpc: () => ({ data: null, error: null }), rpcler: [] };
  google = googleHatasi;
  hata = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  asilFetch = globalThis.fetch;
  globalThis.fetch = (async (girdi: string | URL | Request) => {
    const url = typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url;
    if (url.endsWith('/rest/v1/rpc/places_sinir_artir')) return Response.json(true);
    if (url.endsWith('/rest/v1/rpc/yorum_kotasi')) return Response.json({ kullanilan: 0, sinir: null });
    if (url.includes('/rest/v1/rpc/')) return Response.json(null);
    if (/^https:\/\/(places|routes)\.googleapis\.com\//.test(url)) return google(url);
    throw new Error(`beklenmeyen istek ${url}`);
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = asilFetch;
  delete (globalThis as { Deno?: unknown }).Deno;
  jest.restoreAllMocks();
});

/**
 * Loga Google metni girmedi; `etiket` için yalnız tür, durum ve Google durum kodu yazıldı. Routes hataları (`routes.ts`) gövde
 * durumunu ayrıştırmaz: `googleDurumu` yok, log üç değerli.
 */
function gizliYok(etiket: string, ...beklenen: unknown[]) {
  expect(hata).toHaveBeenCalledWith(etiket, ...(beklenen.length ? beklenen : ['GoogleHatasi', 503, 'UNAVAILABLE']));
  const l = loglar();
  expect(l).not.toContain('ChIJgizli');
  expect(l).not.toContain('eyJ');
  expect(l).not.toContain('Bearer');
}

const MERKEZ = { lat: 40.73, lng: 31.6 };

describe('#1414 KK1–KK2: Google hatasında log yalnız etiket, tür ve durum', () => {
  it('places-light', async () => {
    const c = await isleyiciYukle('places-light')(istek('places-light', { ids: ['ChIJsahteA'] }));
    expect(c.status).toBe(502);
    gizliYok('places-light google');
  });

  it('places-full', async () => {
    const c = await isleyiciYukle('places-full')(istek('places-full', { id: 'ChIJsahteA' }));
    expect(c.status).toBe(502);
    gizliYok('places-full google');
  });

  it('places-nearby (çip ve Diğer sekmesi)', async () => {
    const isleyici = isleyiciYukle('places-nearby');
    expect((await isleyici(istek('places-nearby', { merkez: MERKEZ, cip: 'turistik' }))).status).toBe(502);
    gizliYok('places-nearby google');
    expect((await isleyici(istek('places-nearby', { merkez: MERKEZ, diger: 'hepsi' }))).status).toBe(502);
    gizliYok('places-nearby diger google');
  });

  it('places-reviews', async () => {
    const c = await isleyiciYukle('places-reviews')(istek('places-reviews', { id: 'ChIJsahteA' }));
    expect(c.status).toBe(502);
    gizliYok('places-reviews google');
  });

  it('places-autocomplete (öneri ve kimlik)', async () => {
    const isleyici = isleyiciYukle('places-autocomplete');
    expect((await isleyici(istek('places-autocomplete', { input: 'kale', sessionToken: 'oturum1234' }))).status).toBe(502);
    gizliYok('places-autocomplete google');
    expect((await isleyici(istek('places-autocomplete', { kimlik: true, input: 'kale', merkez: MERKEZ }))).status).toBe(502);
    gizliYok('places-autocomplete kimlik');
  });

  it('resolve-link', async () => {
    const c = await isleyiciYukle('resolve-link')(istek('resolve-link', { url: 'https://www.google.com/maps/place/?q=place_id:ChIJsahteA' }));
    expect(c.status).toBe(502);
    gizliYok('resolve-link google');
  });

  it('places-photo (tek ve toplu; Google HTTP hatasında `fotoUri` null döner, log yalnız ağ hatasında)', async () => {
    google = () => Promise.reject(new TypeError(GIZLI));
    const isleyici = isleyiciYukle('places-photo');
    expect((await isleyici(istek('places-photo', { ad: 'places/ChIJsahteA/photos/foto1' }))).status).toBe(502);
    gizliYok('places-photo', 'TypeError');
    expect((await isleyici(istek('places-photo', { adlar: ['places/ChIJsahteA/photos/foto1'] }))).status).toBe(200);
    gizliYok('places-photo toplu', 'TypeError');
  });

  it('route-matrix', async () => {
    mockSenaryo.tablo = (t) => {
      if (t === 'trips') return { data: { id: TRIP }, error: null };
      if (t === 'places') return { data: [{ place_id: 'pA', lat: 40.7, lng: 31.6 }, { place_id: 'pB', lat: 40.71, lng: 31.61 }], error: null };
      return { data: [], error: null };
    };
    const c = await isleyiciYukle('route-matrix')(istek('route-matrix', { trip_id: TRIP, noktalar: ['pA', 'pB'] }));
    expect(c.status).toBe(200);
    expect(await c.json()).toEqual({ bacaklar: [], eksik: true });
    gizliYok('route-matrix google', 'GoogleHatasi', 503);
  });

  it('gezi-rota', async () => {
    mockSenaryo.tablo = (t) => {
      if (t === 'gezi_gunleri') {
        const durak = (id: string, sira: number) => ({ id, sira, lat: 40.7 + sira / 100, lng: 31.6, gelis: null });
        return { data: { id: GUN, gezi_id: 'g1', gezi_duraklari: [durak('d1', 1), durak('d2', 2)] }, error: null };
      }
      return { data: [], error: null };
    };
    mockSenaryo.rpc = (ad) => ({ data: ad === 'gezi_yayinda', error: null });
    const c = await isleyiciYukle('gezi-rota')(istek('gezi-rota', { gezi_gun_id: GUN }));
    expect(c.status).toBe(200);
    expect(await c.json()).toEqual({ bacaklar: [], onbellek: true, eksik: true });
    gizliYok('gezi-rota google', 'GoogleHatasi', 503);
  });

  it('Google gövdesi JSON değilse (ayrıştırma hatasının metni cevap parçası taşır) loga yalnız tür girer', async () => {
    google = () => new Response(`<html>${GIZLI}</html>`, { status: 200 });
    const c = await isleyiciYukle('places-full')(istek('places-full', { id: 'ChIJsahteA' }));
    expect(c.status).toBe(500);
    // Tür Deno'da `SyntaxError`; Jest'te hata Node'un `Response.json`'ından (başka realm) geldiği için `object`. İkisinde de
    // etiket ve tek bir tür değeri, metin yok.
    const satir = hata.mock.calls.find((c) => c[0] === 'places-full');
    expect(satir).toHaveLength(2);
    expect(loglar()).not.toContain('ChIJgizli');
  });
});

describe('#1414 KK-ek1: places-yenile adımı fırlatsa da tur boşaltmayla biter', () => {
  it('places_koordinat_yenile reddedilirse places_koordinat_bosalt yine çağrılır; cevap 500, logda içerik yok', async () => {
    google = () => Response.json({ location: { latitude: 40.5, longitude: 31.5 } });
    mockSenaryo.rpc = (ad) => {
      if (ad === 'places_yenilenecekler') return { data: [{ place_id: 'ChIJsahteA' }, { place_id: 'ChIJsahteB' }], error: null };
      if (ad === 'places_yenileme_artir') return { data: true, error: null };
      if (ad === 'places_koordinat_yenile') return Promise.reject(new TypeError(GIZLI));
      return { data: 0, error: null };
    };
    const c = await isleyiciYukle('places-yenile')(istek('places-yenile', {}, ORTAM.SUPABASE_SERVICE_ROLE_KEY));
    expect(c.status).toBe(500);
    expect(mockSenaryo.rpcler).toEqual(['places_yenilenecekler', 'places_yenileme_artir', 'places_koordinat_yenile', 'places_koordinat_bosalt']);
    expect(hata).toHaveBeenCalledWith('places-yenile işlenmeyen', 'TypeError');
    expect(loglar()).not.toContain('ChIJgizli');
  });

  it('adım fırlatmazsa davranış aynı: boşaltma bir kez, cevap 200', async () => {
    google = () => Response.json({ location: { latitude: 40.5, longitude: 31.5 } });
    mockSenaryo.rpc = (ad) => {
      if (ad === 'places_yenilenecekler') return { data: [{ place_id: 'ChIJsahteA' }], error: null };
      if (ad === 'places_yenileme_artir') return { data: true, error: null };
      return { data: 1, error: null };
    };
    const c = await isleyiciYukle('places-yenile')(istek('places-yenile', {}, ORTAM.SUPABASE_SERVICE_ROLE_KEY));
    expect(c.status).toBe(200);
    expect(mockSenaryo.rpcler.filter((r) => r === 'places_koordinat_bosalt')).toHaveLength(1);
  });
});

/** #1426: Google dışı hata yolları. Hata metni (PostgREST `message`, Sentry gövdesi, RPC gövdesi) gizli değer taşır; loga girmemeli. */
const GIZLI_YAZIM = { code: '22P02', message: `invalid input syntax for type uuid: "${GIZLI}"` };
const gizliMetinYok = () => {
  const l = loglar();
  expect(l).not.toContain('ChIJgizli');
  expect(l).not.toContain('eyJ');
  expect(l).not.toContain('invalid input');
};
const geziGunu = (gelis: string | null) => ({
  data: {
    id: GUN,
    gezi_id: 'g1',
    gezi_duraklari: [1, 2].map((sira) => ({ id: `d${sira}`, sira, lat: 40.7 + sira / 100, lng: 31.6, gelis: sira === 2 ? gelis : null })),
  },
  error: null,
});
const yuruyusRotasi = () => Response.json({ routes: [{ legs: [{ duration: '600s', distanceMeters: 700, polyline: { encodedPolyline: 'abc' } }] }] });

describe('#1426 KK1: gezi-rota DRIVE dalının logu', () => {
  it('araç rotası Google hatası verirse log yalnız etiket, tür ve durum; yürüyüş yolu yine yazılır', async () => {
    mockSenaryo.tablo = (t) => (t === 'gezi_gunleri' ? geziGunu('arac') : { data: [], error: null });
    mockSenaryo.rpc = (ad) => ({ data: ad === 'gezi_yayinda', error: null });
    let sira = 0;
    google = () => (sira++ === 0 ? yuruyusRotasi() : googleHatasi());
    const c = await isleyiciYukle('gezi-rota')(istek('gezi-rota', { gezi_gun_id: GUN }));
    expect(c.status).toBe(200);
    expect(sira).toBe(2);
    expect(((await c.json()) as { bacaklar: { mod: string }[] }).bacaklar).toEqual([expect.objectContaining({ mod: 'DRIVE', saniye: 600 })]);
    gizliYok('gezi-rota google (DRIVE)', 'GoogleHatasi', 503);
  });
});

describe('#1426 KK2: Google dışı hata loglarında yalnız etiket, kod ya da tür', () => {
  it('gezi-rota: önbellek upsert\'ü düşerse (silme başarılı) yalnız PostgREST kodu', async () => {
    let yazimSirasi = 0;
    mockSenaryo.tablo = (t, yazim) => {
      if (t === 'gezi_gunleri') return geziGunu(null);
      if (!yazim) return { data: [], error: null };
      // İlk yazım günün eski satırlarını silen `delete`, ikincisi `upsert`.
      return yazimSirasi++ === 0 ? { data: null, error: null } : { data: null, error: GIZLI_YAZIM };
    };
    mockSenaryo.rpc = (ad) => ({ data: ad === 'gezi_yayinda', error: null });
    google = yuruyusRotasi;
    const c = await isleyiciYukle('gezi-rota')(istek('gezi-rota', { gezi_gun_id: GUN }));
    expect(c.status).toBe(200);
    expect(yazimSirasi).toBe(2);
    expect(hata).toHaveBeenCalledWith('gezi-rota yazım', '22P02');
    gizliMetinYok();
  });

  it('route-matrix: walk_cache yazımı düşerse yalnız PostgREST kodu', async () => {
    mockSenaryo.tablo = (t, yazim) => {
      if (t === 'trips') return { data: { id: TRIP }, error: null };
      if (t === 'places') return { data: [{ place_id: 'pA', lat: 40.7, lng: 31.6 }, { place_id: 'pB', lat: 40.71, lng: 31.61 }], error: null };
      return yazim ? { data: null, error: GIZLI_YAZIM } : { data: [], error: null };
    };
    google = () =>
      Response.json([
        { originIndex: 0, destinationIndex: 1, duration: '120s', distanceMeters: 150, condition: 'ROUTE_EXISTS' },
        { originIndex: 1, destinationIndex: 0, duration: '125s', distanceMeters: 150, condition: 'ROUTE_EXISTS' },
      ]);
    const c = await isleyiciYukle('route-matrix')(istek('route-matrix', { trip_id: TRIP, noktalar: ['pA', 'pB'] }));
    expect(c.status).toBe(200);
    expect(hata).toHaveBeenCalledWith('walk_cache upsert', '22P02');
    gizliMetinYok();
  });

  describe('sentry-ozet', () => {
    const SENTRY = { SENTRY_AUTH_TOKEN: 'sahte-sentry', SENTRY_ORG: 'org', SENTRY_PROJECT: 'proje' };
    let sentry: () => Response | Promise<Response>;
    beforeEach(() => {
      Object.assign(ORTAM, SENTRY);
      const onceki = globalThis.fetch;
      globalThis.fetch = (async (girdi: string | URL | Request, secenek?: RequestInit) => {
        const url = typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url;
        if (url.endsWith('/rest/v1/rpc/is_admin')) return Response.json(true);
        if (url.startsWith('https://sentry.io/')) return sentry();
        return onceki(girdi, secenek);
      }) as typeof fetch;
    });
    afterEach(() => {
      for (const ad of Object.keys(SENTRY)) delete ORTAM[ad];
    });

    it('Sentry hata cevabı verirse gövde değil yalnız HTTP durumu', async () => {
      sentry = () => new Response(`{"detail":"${GIZLI}"}`, { status: 401 });
      const c = await isleyiciYukle('sentry-ozet')(istek('sentry-ozet', {}));
      expect(c.status).toBe(502);
      expect(hata).toHaveBeenCalledWith('sentry-ozet', 401);
      gizliMetinYok();
    });

    it('gövde iptali reddedilse de cevap 502 (#1432 KK2)', async () => {
      sentry = () => {
        const c = new Response(`{"detail":"${GIZLI}"}`, { status: 503 });
        Object.defineProperty(c, 'body', { value: { cancel: () => Promise.reject(new TypeError(GIZLI)) } });
        return c;
      };
      const c = await isleyiciYukle('sentry-ozet')(istek('sentry-ozet', {}));
      expect(c.status).toBe(502);
      expect(hata).toHaveBeenCalledWith('sentry-ozet', 503);
      expect(hata).toHaveBeenCalledTimes(1);
      gizliMetinYok();
    });

    it('gövdesiz 503 de 502 döner, log yalnız durum (#1438 KK2)', async () => {
      sentry = () => new Response(null, { status: 503 });
      const c = await isleyiciYukle('sentry-ozet')(istek('sentry-ozet', {}));
      expect(c.status).toBe(502);
      expect(hata).toHaveBeenCalledWith('sentry-ozet', 503);
      expect(hata).toHaveBeenCalledTimes(1);
      gizliMetinYok();
    });

    it('istek fırlatırsa yalnız hata türü', async () => {
      sentry = () => Promise.reject(new TypeError(GIZLI));
      const c = await isleyiciYukle('sentry-ozet')(istek('sentry-ozet', {}));
      expect(c.status).toBe(500);
      expect(hata).toHaveBeenCalledWith('sentry-ozet', 'TypeError');
      gizliMetinYok();
    });
  });

  describe('icerik-google bütçe', () => {
    let butce: () => Response | Promise<Response>;
    beforeEach(() => {
      const onceki = globalThis.fetch;
      globalThis.fetch = (async (girdi: string | URL | Request, secenek?: RequestInit) => {
        const url = typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url;
        if (url.endsWith('/rest/v1/rpc/icerik_google_butcesi')) return butce();
        return onceki(girdi, secenek);
      }) as typeof fetch;
    });
    const puanIstegi = () =>
      isleyiciYukle('icerik-google')(istek('icerik-google', { islem: 'puan', idler: ['ChIJsahteA1234'] }, ORTAM.SUPABASE_SERVICE_ROLE_KEY));

    it('RPC hata cevabı verirse gövde değil yalnız HTTP durumu; Google çağrılmaz', async () => {
      butce = () => new Response(JSON.stringify(GIZLI_YAZIM), { status: 400 });
      let googleCagri = 0;
      google = () => {
        googleCagri += 1;
        return googleHatasi();
      };
      const c = await puanIstegi();
      expect(c.status).toBe(503);
      expect(googleCagri).toBe(0);
      expect(hata).toHaveBeenCalledWith('icerik-google bütçe okunamadı', 400);
      gizliMetinYok();
    });

    it('RPC isteği fırlatırsa yalnız hata türü', async () => {
      butce = () => Promise.reject(new TypeError(GIZLI));
      const c = await puanIstegi();
      expect(c.status).toBe(503);
      expect(hata).toHaveBeenCalledWith('icerik-google bütçe okunamadı', 'TypeError');
      gizliMetinYok();
    });
  });
});

describe('#1426 KK3: googleDurumu loga yalnız kısa sabit kod biçimindeyse girer', () => {
  const durumlu = (status: string) => () => new Response(JSON.stringify({ error: { code: 503, message: 'x', status } }), { status: 503 });

  it.each([
    ['küçük harfli ve gizli metinli', `gizli ${GIZLI}`],
    ['41 karakter', 'A'.repeat(41)],
    ['boşluklu büyük harf', 'NOT FOUND'],
    // #1432 KK1: boşluksuz küçük harf; süzgeç `[A-Za-z_]` olursa düşer.
    ['boşluksuz küçük harf', 'not_found'],
  ])('%s durum BILINMIYOR yazılır', async (_ad, status) => {
    google = durumlu(status);
    const c = await isleyiciYukle('places-full')(istek('places-full', { id: 'ChIJsahteA' }));
    expect(c.status).toBe(502);
    gizliYok('places-full google', 'GoogleHatasi', 503, 'BILINMIYOR');
    expect(loglar()).not.toContain(status);
  });

  it('uyan durum (40 karaktere kadar büyük harf ve alt çizgi) olduğu gibi yazılır', async () => {
    google = durumlu('RESOURCE_EXHAUSTED');
    await isleyiciYukle('places-full')(istek('places-full', { id: 'ChIJsahteA' }));
    gizliYok('places-full google', 'GoogleHatasi', 503, 'RESOURCE_EXHAUSTED');
    google = durumlu('A'.repeat(40));
    await isleyiciYukle('places-full')(istek('places-full', { id: 'ChIJsahteA' }));
    expect(hata).toHaveBeenCalledWith('places-full google', 'GoogleHatasi', 503, 'A'.repeat(40));
  });
});
