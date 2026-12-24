import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { readFileSync } from 'fs';
import { join } from 'path';

// #1375 KK2/KK4: route-legs önbellek yazımı cevabı bekletmez; yazım düşse de cevap döner, loga içerik girmez.
// arkaPlan.ts bir Deno modülü (uygulamanın tsc denetimine girmesin diye) — tipi burada yazılıp çalışma anında yüklenir.
type YazimSonucu = { error: { code?: string | null; message?: string } | null };
type Modul = {
  arkaPlandaYaz: (etiket: string, yaz: () => PromiseLike<YazimSonucu>, bekletici?: (is: Promise<unknown>) => void) => Promise<void>;
};
const { arkaPlandaYaz } = jest.requireActual<Modul>('../../../../supabase/functions/_shared/arkaPlan');

const GIZLI = 'ChIJgizliYerKimligi polyline_abc Bearer eyJsecret';

/** route-legs'in sonu gibi: yazımı başlatır, beklemeden cevabı döner. */
function cevapVer(yaz: () => PromiseLike<YazimSonucu>, bekletici: (is: Promise<unknown>) => void) {
  arkaPlandaYaz('walk_cache upsert (route-legs)', yaz, bekletici);
  return { bacaklar: [{ from_key: 'a', to_key: 'b' }] };
}

describe('arkaPlandaYaz (#1375)', () => {
  let hata: jest.SpiedFunction<typeof console.error>;
  beforeEach(() => {
    hata = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => hata.mockRestore());

  const loglar = () => hata.mock.calls.map((c: unknown[]) => c.map(String).join(' ')).join('\n');

  it('cevap yazımı beklemez: hiç bitmeyen yazımda da cevap hemen döner, söz waitUntil\'e verilir', () => {
    const verilen: Promise<unknown>[] = [];
    const yaz = jest.fn(() => new Promise<YazimSonucu>(() => undefined));
    const cevap = cevapVer(yaz, (is) => verilen.push(is));
    expect(cevap.bacaklar).toHaveLength(1);
    expect(verilen).toHaveLength(1);
  });

  it('yazım reddedilirse cevap döner; söz reddedilmez, loga yalnız hata türü girer', async () => {
    const verilen: Promise<unknown>[] = [];
    const cevap = cevapVer(() => Promise.reject(new TypeError(GIZLI)), (is) => verilen.push(is));
    expect(cevap.bacaklar).toHaveLength(1);
    await expect(verilen[0]).resolves.toBeUndefined();
    expect(hata).toHaveBeenCalledWith('walk_cache upsert (route-legs)', 'yazılamadı', 'TypeError');
    expect(loglar()).not.toContain('ChIJ');
    expect(loglar()).not.toContain('eyJ');
  });

  it('yazım eşzamanlı fırlatırsa cevap döner, hata loglanır', async () => {
    const verilen: Promise<unknown>[] = [];
    const cevap = cevapVer(
      () => {
        throw new Error(GIZLI);
      },
      (is) => verilen.push(is),
    );
    expect(cevap.bacaklar).toHaveLength(1);
    await expect(verilen[0]).resolves.toBeUndefined();
    expect(hata).toHaveBeenCalledWith('walk_cache upsert (route-legs)', 'yazılamadı', 'Error');
    expect(loglar()).not.toContain('ChIJ');
  });

  it('Supabase { error } dönerse yalnız hata kodu loglanır (mesaj değil)', async () => {
    const is = arkaPlandaYaz('etiket', async () => ({ error: { code: '23505', message: GIZLI } }), () => undefined);
    await expect(is).resolves.toBeUndefined();
    expect(hata).toHaveBeenCalledWith('etiket', 'yazılamadı', '23505');
    expect(loglar()).not.toContain('ChIJ');
  });

  it('başarılı yazımda log yok', async () => {
    await arkaPlandaYaz('etiket', async () => ({ error: null }), () => undefined);
    expect(hata).not.toHaveBeenCalled();
  });

  it('EdgeRuntime yokken (varsayılan bekletici) yazım yine başlar ve düşerse söz reddedilmez', async () => {
    const yaz = jest.fn(() => Promise.reject(new Error(GIZLI)));
    const is = arkaPlandaYaz('etiket', yaz);
    await expect(is).resolves.toBeUndefined();
    expect(yaz).toHaveBeenCalledTimes(1);
    expect(hata).toHaveBeenCalledWith('etiket', 'yazılamadı', 'Error');
  });

  it('EdgeRuntime varsa söz waitUntil\'e verilir', async () => {
    const waitUntil = jest.fn();
    (globalThis as { EdgeRuntime?: unknown }).EdgeRuntime = { waitUntil };
    try {
      const is = arkaPlandaYaz('etiket', async () => ({ error: null }));
      expect(waitUntil).toHaveBeenCalledWith(is);
      await is;
    } finally {
      delete (globalThis as { EdgeRuntime?: unknown }).EdgeRuntime;
    }
  });

  it('bekletici fırlatsa da cevap etkilenmez', async () => {
    const cevap = cevapVer(async () => ({ error: null }), () => {
      throw new Error('waitUntil yok');
    });
    expect(cevap.bacaklar).toHaveLength(1);
    expect(hata).toHaveBeenCalledWith('walk_cache upsert (route-legs)', 'waitUntil', 'Error');
  });
});

// #1396 KK2: route-legs işleyicisi Jest'te gerçekten çalıştırılır (kaynağa regex yerine davranış). `Deno.serve` işleyiciyi yakalar,
// `npm:@supabase/supabase-js@2` taklit istemciyle değiştirilir; Google ve sayaç RPC'leri sahte `fetch` (ağ yok). Kimlikler,
// koordinatlar ve polyline uydurma; gerçek Google içeriği yok.
type Sonuc = { data?: unknown; error: { code?: string; message?: string } | null };
type Isleyici = (istek: Request) => Promise<Response>;

const TRIP = '11111111-2222-3333-4444-555555555555';
const KALKIS_SEHRI = 'ChIJsahteKalkisSehri01';
const ORTAM: Record<string, string> = {
  SUPABASE_URL: 'https://sahte.supabase.test',
  SUPABASE_ANON_KEY: 'sahte-anon',
  SUPABASE_SERVICE_ROLE_KEY: 'sahte-servis',
  GOOGLE_SERVER_KEY: 'sahte-google',
};

/** Senaryo: tablo/işlem → sonuç (ya da söz). İşlemler kaydedilir. */
type Senaryo = {
  sonuc: (tablo: string, islem: string) => Sonuc | Promise<Sonuc>;
  rpc?: (ad: string) => Sonuc;
  islemler: string[];
  /** #1411 KK1: `upsert`e verilen satırlar (çağrı başına bir dizi). */
  yazilan?: unknown[];
};
let mockSenaryo: Senaryo;

/** Zincirlenebilir, `then`li sahte sorgu kurucusu (Supabase gibi: `await` edilince sonuç). */
function mockSorgu(tablo: string) {
  let islem = 'select';
  const k: Record<string, unknown> = {};
  for (const ad of ['select', 'eq', 'in', 'or', 'not', 'maybeSingle']) k[ad] = () => k;
  for (const ad of ['upsert', 'update']) {
    k[ad] = (satirlar?: unknown) => {
      islem = ad;
      if (ad === 'upsert') (mockSenaryo.yazilan ??= []).push(satirlar);
      return k;
    };
  }
  k.then = (tamam: (s: Sonuc) => unknown, red?: (e: unknown) => unknown) => {
    mockSenaryo.islemler.push(`${tablo}.${islem}`);
    return Promise.resolve(mockSenaryo.sonuc(tablo, islem)).then(tamam, red);
  };
  return k;
}

jest.mock(
  'npm:@supabase/supabase-js@2',
  () => ({
    createClient: () => ({
      auth: { getClaims: async () => ({ data: { claims: { sub: 'sahte-kullanici', role: 'authenticated' } }, error: null }) },
      from: (tablo: string) => mockSorgu(tablo),
      rpc: async (ad: string) => {
        mockSenaryo.islemler.push(`rpc.${ad}`);
        return mockSenaryo.rpc?.(ad) ?? { error: null };
      },
    }),
  }),
  { virtual: true },
);

/** Sahte Google: computeRoutes'un gövdesindeki moda göre cevap; sayaç RPC'leri (sınır, api_sayac) her zaman sığar. */
type GoogleCevabi = (mod: string, govde: Record<string, unknown>) => Response | Promise<Response>;
let google: GoogleCevabi;
const rota = (sn: number, poly: string) => Response.json({ routes: [{ duration: `${sn}s`, distanceMeters: sn, polyline: { encodedPolyline: poly } }] });

async function isleyiciYukle(): Promise<Isleyici> {
  let yakalanan: Isleyici | undefined;
  (globalThis as { Deno?: unknown }).Deno = {
    serve: (h: Isleyici) => {
      yakalanan = h;
    },
    env: { get: (ad: string) => ORTAM[ad] },
  };
  jest.isolateModules(() => {
    jest.requireActual('../../../../supabase/functions/route-legs/index.ts');
  });
  if (!yakalanan) throw new Error('Deno.serve çağrılmadı');
  return yakalanan;
}

const istek = (govde: unknown) =>
  new Request('https://sahte.supabase.test/functions/v1/route-legs', {
    method: 'POST',
    headers: { authorization: 'Bearer sahte-jeton', 'content-type': 'application/json' },
    body: JSON.stringify(govde),
  });

/**
 * Sözün `ms` içinde bitip bitmediği (bitmediyse 'bekledi'). Yazım hiç bitmediği için yazımı bekleyen işleyici hiç dönmez; süre
 * yalnız testi bitirmek için (yük altında yanlış alarm vermesin diye cömert).
 */
async function bitti<T>(soz: Promise<T>, ms = 3000): Promise<T | 'bekledi'> {
  let zamanlayici: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([soz, new Promise<'bekledi'>((r) => (zamanlayici = setTimeout(() => r('bekledi'), ms)))]);
  } finally {
    clearTimeout(zamanlayici);
  }
}

describe('route-legs işleyicisi (#1375 KK2, #1396)', () => {
  let isleyici: Isleyici;
  let asilFetch: typeof fetch;
  let hata: jest.SpiedFunction<typeof console.error>;
  const loglar = () => hata.mock.calls.map((c: unknown[]) => c.map(String).join(' ')).join('\n');

  beforeAll(async () => {
    isleyici = await isleyiciYukle();
  });
  afterAll(() => {
    delete (globalThis as { Deno?: unknown }).Deno;
  });
  beforeEach(() => {
    hata = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    asilFetch = globalThis.fetch;
    globalThis.fetch = (async (girdi: string | URL | Request, secenek?: RequestInit) => {
      const url = typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url;
      if (url.includes('/rest/v1/rpc/')) return Response.json(null);
      if (url.startsWith('https://routes.googleapis.com/')) {
        const govde = JSON.parse(String(secenek?.body ?? '{}')) as Record<string, unknown>;
        return google(String(govde.travelMode), govde);
      }
      throw new Error(`beklenmeyen istek ${url}`);
    }) as typeof fetch;
  });
  afterEach(() => {
    globalThis.fetch = asilFetch;
    hata.mockRestore();
  });

  /** Seyahatte iki nokta (a, b); önbellek boş; araba seçimi `araba` listesinde. */
  function gezi(o: { yaz?: () => Promise<Sonuc>; araba?: string[]; rpc?: Sonuc; guncelle?: Sonuc } = {}) {
    mockSenaryo = {
      islemler: [],
      rpc: () => o.rpc ?? { error: null },
      sonuc: (tablo, islem) => {
        if (tablo === 'trips') return { data: { id: TRIP }, error: null };
        if (tablo === 'places') {
          return {
            data: [
              { place_id: 'yerA', lat: 41.01, lng: 28.97 },
              { place_id: 'yerB', lat: 41.02, lng: 28.98 },
              { place_id: 'yerC', lat: 41.03, lng: 28.99 },
            ],
            error: null,
          };
        }
        if (tablo === 'bacak_modlari') return { data: (o.araba ?? []).map((c) => ({ from_key: c.split('>')[0], to_key: c.split('>')[1], mod: 'araba' })), error: null };
        if (tablo === 'walk_cache' && islem === 'select') return { data: [], error: null };
        if (tablo === 'walk_cache' && islem === 'upsert') return o.yaz ? o.yaz() : { error: null };
        if (tablo === 'walk_cache' && islem === 'update') return o.guncelle ?? { error: null };
        throw new Error(`beklenmeyen sorgu ${tablo}.${islem}`);
      },
    };
  }

  it('cevap walk_cache yazımı bitmeden döner; yazım başlamıştır', async () => {
    let yazimBitir: (s: Sonuc) => void = () => undefined;
    gezi({ yaz: () => new Promise<Sonuc>((r) => (yazimBitir = r)) });
    google = () => rota(300, 'sahte_poly');
    const cevap = await bitti(isleyici(istek({ trip_id: TRIP, bacaklar: [{ from: { key: 'yerA' }, to: { key: 'yerB' } }] })));
    // Mutasyon: `await arkaPlandaYaz(...)` olursa işleyici yazımı bekler, burada 'bekledi' döner.
    expect(cevap).not.toBe('bekledi');
    const r = cevap as Response;
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({
      bacaklar: [expect.objectContaining({ from_key: 'yerA', to_key: 'yerB', seconds: 300, polyline: 'sahte_poly' })],
    });
    expect(mockSenaryo.islemler).toContain('walk_cache.upsert');
    yazimBitir({ error: null });
  }, 10_000);

  it('yazım düşerse cevap yine döner; loga yalnız hata kodu girer', async () => {
    gezi({ yaz: async () => ({ error: { code: '23505', message: GIZLI } }) });
    google = () => rota(300, 'sahte_poly');
    const r = await isleyici(istek({ trip_id: TRIP, bacaklar: [{ from: { key: 'yerA' }, to: { key: 'yerB' } }] }));
    expect(r.status).toBe(200);
    await new Promise((s) => setTimeout(s, 0));
    expect(hata).toHaveBeenCalledWith('walk_cache upsert (route-legs)', 'yazılamadı', '23505');
    expect(loglar()).not.toContain('ChIJ');
  });

  it('#1396 KK1: Google hatası, rota yok RPC hatası ve araba yolu yazım hatası loglarına GIZLI girmez', async () => {
    // a>b: Google 500 (gövdesi GIZLI) → eksik. b>c: yürüyüş rotası yok, araba seçili → RPC ve drive_* güncellemesi düşer.
    gezi({ araba: ['yerB>yerC'], rpc: { error: { code: 'P0001', message: GIZLI } }, guncelle: { error: { code: '42501', message: GIZLI } } });
    google = (mod, govde) => {
      const lat = (govde.origin as { location: { latLng: { latitude: number } } }).location.latLng.latitude;
      if (lat === 41.01) return new Response(GIZLI, { status: 500 });
      return mod === 'WALK' ? Response.json({ routes: [] }) : rota(900, 'sahte_araba');
    };
    const r = await isleyici(
      istek({ trip_id: TRIP, bacaklar: [{ from: { key: 'yerA' }, to: { key: 'yerB' } }, { from: { key: 'yerB' }, to: { key: 'yerC' } }] }),
    );
    expect(r.status).toBe(200);
    const g = (await r.json()) as { eksik?: boolean; eksikler?: string[] };
    expect(g.eksikler).toEqual(['yerA>yerB']);
    expect(mockSenaryo.islemler).toEqual(expect.arrayContaining(['rpc.walk_cache_rota_yok', 'walk_cache.update']));
    expect(hata).toHaveBeenCalledWith('route-legs google', 500);
    expect(hata).toHaveBeenCalledWith('walk_cache_rota_yok (route-legs)', 'P0001');
    expect(hata).toHaveBeenCalledWith('walk_cache araba (route-legs, rota yok)', '42501');
    expect(loglar()).not.toContain('ChIJ');
    expect(loglar()).not.toContain('eyJ');
  });

  it('#1400 KK3 · #1411 KK1: Google dışı hata fırlatılmaz; loga yalnız türü, cevap 500; başarılı bacak yine önbelleğe yazılır', async () => {
    gezi();
    // a>b: Google isteği ağ hatasıyla (GoogleHatasi değil) düşer. b>c: başarılı → #1411 KK1: walk_cache'e yazılır.
    google = (_mod, govde) => {
      const lat = (govde.origin as { location: { latLng: { latitude: number } } }).location.latLng.latitude;
      if (lat === 41.01) throw new TypeError(GIZLI);
      return rota(300, 'sahte_poly');
    };
    const r = await bitti(
      isleyici(istek({ trip_id: TRIP, bacaklar: [{ from: { key: 'yerA' }, to: { key: 'yerB' } }, { from: { key: 'yerB' }, to: { key: 'yerC' } }] })),
    );
    // Mutasyon: `else throw e` geri gelirse işleyici reddedilir (Deno'nun varsayılan işleyicisi ham mesajı loglar).
    expect(r).not.toBe('bekledi');
    const c = r as Response;
    expect(c.status).toBe(500);
    const metin = await c.text();
    expect(metin).not.toContain('ChIJ');
    expect(metin).not.toContain('eyJ');
    expect(JSON.parse(metin)).toEqual({ hata: 'sunucu hatası' });
    expect(hata).toHaveBeenCalledWith('route-legs', 'TypeError');
    expect(loglar()).not.toContain('ChIJ');
    expect(loglar()).not.toContain('eyJ');
    // #1411 KK1. Mutasyon: 500 dönüşü yazımdan önceye alınırsa upsert hiç çağrılmaz.
    expect(mockSenaryo.yazilan).toEqual([
      [expect.objectContaining({ trip_id: TRIP, from_key: 'yerB', to_key: 'yerC', seconds: 300, polyline: 'sahte_poly', rota_yok_at: null })],
    ]);
  });

  it('#1411 KK1: beklenmeyen hatada rotasız bacağın araba yolu (yeniAraba) da yazılır; "rota yok" bayrağından sonra', async () => {
    // a>b: ağ hatası (GoogleHatasi değil). b>c: yürüyüş rotası yok, araba seçili → bayrak RPC'si + drive_* güncellemesi.
    gezi({ araba: ['yerB>yerC'] });
    google = (mod, govde) => {
      const lat = (govde.origin as { location: { latLng: { latitude: number } } }).location.latLng.latitude;
      if (lat === 41.01) throw new TypeError(GIZLI);
      return mod === 'WALK' ? Response.json({ routes: [] }) : rota(900, 'sahte_araba');
    };
    const r = await isleyici(
      istek({ trip_id: TRIP, bacaklar: [{ from: { key: 'yerA' }, to: { key: 'yerB' } }, { from: { key: 'yerB' }, to: { key: 'yerC' } }] }),
    );
    expect(r.status).toBe(500);
    expect(await r.json()).toEqual({ hata: 'sunucu hatası' });
    const i = mockSenaryo.islemler;
    expect(i).toEqual(expect.arrayContaining(['rpc.walk_cache_rota_yok', 'walk_cache.update']));
    expect(i.indexOf('rpc.walk_cache_rota_yok')).toBeLessThan(i.indexOf('walk_cache.update'));
    expect(loglar()).not.toContain('ChIJ');
  });

  describe('yol işlemi (#737)', () => {
    function yolGezisi(yaz: Sonuc = { error: null }) {
      mockSenaryo = {
        islemler: [],
        sonuc: (tablo, islem) => {
          if (tablo === 'trips') return { data: { id: TRIP, city_place_id: 'ChIJsahteVarisSehri02' }, error: null };
          if (tablo === 'yol_mesafeleri' && islem === 'select') return { data: null, error: null };
          if (tablo === 'yol_mesafeleri' && islem === 'upsert') return yaz;
          throw new Error(`beklenmeyen sorgu ${tablo}.${islem}`);
        },
      };
    }
    const yolIstegi = () => istek({ trip_id: TRIP, yol: { kalkis_place_id: KALKIS_SEHRI } });

    it('Google hatası: loga yalnız durum', async () => {
      yolGezisi();
      google = () => new Response(GIZLI, { status: 403 });
      const r = await isleyici(yolIstegi());
      expect(await r.json()).toEqual({ yol: null, onbellek: false, eksik: true });
      expect(hata).toHaveBeenCalledWith('route-legs yol google', 403);
      expect(loglar()).not.toContain('ChIJ');
    });

    it('beklenmeyen hata: ham hata değil, yalnız türü', async () => {
      yolGezisi();
      google = () => {
        throw new TypeError(GIZLI);
      };
      const r = await isleyici(yolIstegi());
      expect(r.status).toBe(500);
      expect(hata).toHaveBeenCalledWith('route-legs yol', 'TypeError');
      expect(loglar()).not.toContain('ChIJ');
      expect(loglar()).not.toContain('eyJ');
    });

    it('#759 KK5: Google\'a gitmeden önce ayrı `yol` sayacından geçer (kullanıcı başına 20), `rota` sayılmaz', async () => {
      yolGezisi();
      const sayaclar: Record<string, unknown>[] = [];
      const oncekiFetch = globalThis.fetch;
      globalThis.fetch = (async (girdi: string | URL | Request, secenek?: RequestInit) => {
        const url = typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url;
        if (url.endsWith('/rest/v1/rpc/places_sinir_artir')) sayaclar.push(JSON.parse(String(secenek?.body)) as Record<string, unknown>);
        return oncekiFetch(girdi, secenek);
      }) as typeof fetch;
      google = () => Response.json({ routes: [{ duration: '3600s', distanceMeters: 90000 }] });
      const r = await isleyici(yolIstegi());
      expect(await r.json()).toEqual({ yol: { metre: 90000, saniye: 3600 }, onbellek: false });
      expect(sayaclar).toEqual([expect.objectContaining({ p_kategori: 'yol', p_sinir: 20, p_adet: 1, p_toplam_sinir: null })]);
    });

    it('yol_mesafeleri yazılamazsa cevap döner; loga yalnız kod', async () => {
      yolGezisi({ error: { code: '23514', message: GIZLI } });
      google = () => Response.json({ routes: [{ duration: '3600s', distanceMeters: 90000 }] });
      const r = await isleyici(yolIstegi());
      expect(await r.json()).toEqual({ yol: { metre: 90000, saniye: 3600 }, onbellek: false });
      expect(hata).toHaveBeenCalledWith('yol_mesafeleri upsert', '23514');
      expect(loglar()).not.toContain('ChIJ');
    });

    // Sona: dolan sayaç bu izolatta günün sonuna kadar işaretli kalır (sinir.ts `dolu`); ardından gelen yol testi 429 alırdı.
    it('#759 KK5: `yol` sayacı doluysa Google\'a gidilmez (429)', async () => {
      yolGezisi();
      const oncekiFetch = globalThis.fetch;
      globalThis.fetch = (async (girdi: string | URL | Request, secenek?: RequestInit) => {
        const url = typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url;
        // Yalnız `yol` dolu: değişiklik geri alınıp `rota` sayılsaydı geçer ve test düşerdi.
        if (url.endsWith('/rest/v1/rpc/places_sinir_artir') && (JSON.parse(String(secenek?.body)) as { p_kategori?: string }).p_kategori === 'yol')
          return Response.json(false);
        return oncekiFetch(girdi, secenek);
      }) as typeof fetch;
      const googleCagrisi = jest.fn(() => Response.json({ routes: [] }));
      google = googleCagrisi;
      const r = await isleyici(yolIstegi());
      expect(r.status).toBe(429);
      expect(googleCagrisi).not.toHaveBeenCalled();
    });
  });
});

describe('route-legs kaynak (#1375 KK3)', () => {
  const kaynak = readFileSync(join(__dirname, '../../../../supabase/functions/route-legs/index.ts'), 'utf8');

  it('KK3: ikinci sayaç denetimi yerinde', () => {
    expect(kaynak).toContain("const paralelAraba = plan.kesinAraba.length > 0 && !(await sinirKontrol(k, 'rota', plan.kesinAraba.length));");
  });
});

// #1400 KK2: ortak Edge modülleri (`sayac.ts`, `sinir.ts`, `kesfetAyari.ts`) hata logunda yalnız etiket + HTTP durumu ya da hata
// türü yazar; cevap gövdesi (GIZLI) ve hata metni loga girmez. Her durum taze modülle (izolat belleği sıfır) çalışır.
describe('ortak Edge modülleri log (#1400 KK2)', () => {
  type FetchSahte = () => Response | Promise<Response>;
  let asilFetch: typeof fetch;
  let hata: jest.SpiedFunction<typeof console.error>;
  const loglar = () => hata.mock.calls.map((c: unknown[]) => c.map(String).join(' ')).join('\n');
  const gizliYok = () => {
    for (const parca of ['ChIJ', 'eyJ', 'polyline_abc', 'Bearer', 'sahte-servis']) expect(loglar()).not.toContain(parca);
  };

  beforeEach(() => {
    hata = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    asilFetch = globalThis.fetch;
    (globalThis as { Deno?: unknown }).Deno = {
      env: { get: (ad: string) => ({ SUPABASE_URL: 'https://sahte.supabase.test', SUPABASE_SERVICE_ROLE_KEY: 'sahte-servis' })[ad] },
    };
  });
  afterEach(() => {
    globalThis.fetch = asilFetch;
    hata.mockRestore();
    delete (globalThis as { Deno?: unknown }).Deno;
  });

  function yukle<T>(dosya: string, sahte: FetchSahte): T {
    globalThis.fetch = (async () => sahte()) as typeof fetch;
    let m: T | undefined;
    jest.isolateModules(() => {
      m = jest.requireActual<T>(`../../../../supabase/functions/_shared/${dosya}`);
    });
    return m as T;
  }
  const govdeli = () => new Response(GIZLI, { status: 500 });
  const atar = () => {
    throw new TypeError(GIZLI);
  };
  // 200 ama gövde JSON değil: ayrıştırıcının iletisi gövdeden parça taşır. Hata bu (test) bağlamda üretilir; Jest'te undici'nin
  // `Response.json()` hatası başka bir realm'den gelir (`instanceof Error` düşer), Deno'da tek realm var.
  const bozukJson = () => ({ ok: true, status: 200, json: async () => JSON.parse(GIZLI), body: null }) as unknown as Response;

  describe('sayac.ts', () => {
    type M = { sayacli: (ad: string, h: (i: Request) => Promise<Response>) => (i: Request) => Promise<Response> };
    async function cagir(sahte: FetchSahte) {
      const { sayacli } = yukle<M>('sayac.ts', sahte);
      await sayacli('deneme', async () => new Response('{}'))(new Request('https://sahte.test/', { method: 'POST' }));
      await new Promise((s) => setTimeout(s, 0));
    }
    it('RPC 500: yalnız HTTP durumu', async () => {
      await cagir(govdeli);
      expect(hata).toHaveBeenCalledWith('api_sayac', 500);
      gizliYok();
    });
    it('fetch fırlatırsa: yalnız hata türü', async () => {
      await cagir(atar);
      expect(hata).toHaveBeenCalledWith('api_sayac', 'TypeError');
      gizliYok();
    });
    it('#1411 KK2: işleyici fırlatırsa yakalanır; loga yalnız etiket + hata türü, cevap sabit metinli 500', async () => {
      const { sayacli } = yukle<M>('sayac.ts', () => Response.json(null));
      const sar = sayacli('deneme', async () => {
        throw new TypeError(GIZLI);
      });
      // Mutasyon: `catch` kaldırılırsa söz reddedilir (Deno'nun varsayılan işleyicisi ham metni loglar).
      const r = await sar(new Request('https://sahte.test/', { method: 'POST' }));
      expect(r.status).toBe(500);
      const metin = await r.text();
      expect(JSON.parse(metin)).toEqual({ hata: 'sunucu hatası' });
      expect(metin).not.toContain('ChIJ');
      expect(r.headers.get('access-control-allow-origin')).toBe('*');
      expect(hata).toHaveBeenCalledWith('deneme işlenmeyen', 'TypeError');
      gizliYok();
    });
    it('#1411 KK2: Error olmayan değer fırlatılırsa da yalnız türü', async () => {
      const { sayacli } = yukle<M>('sayac.ts', () => Response.json(null));
      const r = await sayacli('deneme', () => Promise.reject(GIZLI))(new Request('https://sahte.test/', { method: 'POST' }));
      expect(r.status).toBe(500);
      expect(hata).toHaveBeenCalledWith('deneme işlenmeyen', 'string');
      gizliYok();
    });
    it('#1415 KK1: işleyici fırlatırsa çağrı yine sayılır; api_sayac_artir p_cagri: 1 ile tam bir kez', async () => {
      const govdeler: unknown[] = [];
      const { sayacli } = yukle<M>('sayac.ts', () => Response.json(null));
      globalThis.fetch = (async (girdi: string | URL | Request, secenek?: RequestInit) => {
        if (String(girdi).endsWith('/rest/v1/rpc/api_sayac_artir')) govdeler.push(JSON.parse(String(secenek?.body)));
        return Response.json(null);
      }) as typeof fetch;
      // Mutasyon: hata yoluna `cagri -= 1` eklenirse p_cagri 0 olur (ya da RPC hiç gitmez), test düşer.
      const r = await sayacli('deneme', async () => {
        throw new TypeError(GIZLI);
      })(new Request('https://sahte.test/', { method: 'POST' }));
      await new Promise((s) => setTimeout(s, 0));
      expect(r.status).toBe(500);
      expect(govdeler).toEqual([{ p_fonksiyon: 'deneme', p_cagri: 1, p_google: 0 }]);
    });
    it('#1415 KK2: 500 cevabı hata() ile; CORS başlıkları diğer cevaplarla aynı', async () => {
      const { sayacli } = yukle<M>('sayac.ts', () => Response.json(null));
      let http: { hata: (m: string, d?: number) => Response } | undefined;
      jest.isolateModules(() => {
        http = jest.requireActual('../../../../supabase/functions/_shared/http.ts');
      });
      const r = await sayacli('deneme', () => Promise.reject(GIZLI))(new Request('https://sahte.test/', { method: 'POST' }));
      const beklenen = http!.hata('sunucu hatası', 500);
      expect(r.status).toBe(500);
      expect(await r.text()).toBe(await beklenen.text());
      expect(Object.fromEntries(r.headers)).toEqual(Object.fromEntries(beklenen.headers));
      expect(r.headers.get('access-control-allow-headers')).toBe('authorization, x-client-info, apikey, content-type');
      expect(r.headers.get('access-control-allow-methods')).toBe('POST, OPTIONS');
    });
  });

  describe('sinir.ts', () => {
    type M = { sinirKontrol: (k: { ozet: string; misafir: boolean }, kategori: string, adet?: number) => Promise<Response | null> };
    const kontrol = (sahte: FetchSahte) => yukle<M>('sinir.ts', sahte).sinirKontrol({ ozet: 'sahte-ozet', misafir: false }, 'rota', 1);
    it('RPC 500: yalnız kategori + HTTP durumu, kayıtlı kullanıcı geçer', async () => {
      expect(await kontrol(govdeli)).toBeNull();
      expect(hata).toHaveBeenCalledWith('places_sinir_artir', 'rota', 500);
      gizliYok();
    });
    it('fetch fırlatırsa: yalnız hata türü', async () => {
      expect(await kontrol(atar)).toBeNull();
      expect(hata).toHaveBeenCalledWith('places_sinir_artir', 'rota', 'TypeError');
      gizliYok();
    });
    it('bozuk JSON: yalnız hata türü (ayrıştırıcı iletisi gövdeden parça taşır)', async () => {
      expect(await kontrol(bozukJson)).toBeNull();
      expect(hata).toHaveBeenCalledWith('places_sinir_artir', 'rota', 'SyntaxError');
      gizliYok();
    });
  });

  describe('kesfetAyari.ts', () => {
    type M = { kesfetAyari: () => Promise<{ gizli: ReadonlySet<string> }> };
    const oku = (sahte: FetchSahte) => yukle<M>('kesfetAyari.ts', sahte).kesfetAyari();
    it('RPC 500: yalnız HTTP durumu, varsayılan ayar döner', async () => {
      expect((await oku(govdeli)).gizli.size).toBe(0);
      expect(hata).toHaveBeenCalledWith('kesfet_suzgec_ayarlari', 500);
      gizliYok();
    });
    it('fetch fırlatırsa: yalnız hata türü', async () => {
      await oku(atar);
      expect(hata).toHaveBeenCalledWith('kesfet_suzgec_ayarlari', 'TypeError');
      gizliYok();
    });
    it('bozuk JSON: yalnız hata türü', async () => {
      await oku(bozukJson);
      expect(hata).toHaveBeenCalledWith('kesfet_suzgec_ayarlari', 'SyntaxError');
      gizliYok();
    });
    it('ortam değişkeni yoksa sabit etiket; istek gitmez', async () => {
      (globalThis as { Deno?: unknown }).Deno = { env: { get: () => undefined } };
      const sahte = jest.fn(govdeli);
      await oku(sahte);
      expect(sahte).not.toHaveBeenCalled();
      expect(hata).toHaveBeenCalledWith('kesfet_suzgec_ayarlari', 'ortam degiskeni eksik');
    });
  });
});
