// #318 inceleme 4: seyahat merkezi boşsa harita Türkiye ortasında açılmasın; Tekrar kur null merkezle seyahat doğurmasın.
// #332 KK1–KK3: hook yükleniyor / hata halini döndürür; rehber şehrinde Google'a gidilmez.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';

import { haritaMerkezi, YEDEK_MERKEZ, YEDEK_ZOOM, yedekMerkezMi } from '@/lib/konum';
import { rehberTekrarSehri, tekrarSehri } from '@/features/sihirbaz/girisler';

import type { Sehir } from '@/lib/tipler';

import { canliMerkezGerekli, MERKEZ_YENIDEN_DENEME_MS, rehberMerkezi, rehberSehri, seyahatMerkeziSec, useSeyahatMerkezi } from '../merkez';

// Supabase: `sehirler` tablosu ve places-light (Google) sahte; Google çağrıları sayılır, cevap testte ayarlanır.
const mockDurum = {
  sehirler: [] as unknown[],
  sehirlerBekle: null as Promise<void> | null,
  google: 0,
  googleCevap: null as null | (() => Promise<{ data: unknown; error: unknown }>),
};
jest.mock('@/lib/supabase', () => {
  const zincir: Record<string, unknown> = {};
  // PostgREST zinciri: süzgeçler (#881 yayın şartı: eq, or) ve sıralama aynı nesneyi döner.
  for (const ad of ['select', 'order', 'eq', 'or']) zincir[ad] = () => zincir;
  zincir.then = (coz: (v: unknown) => unknown, red: (e: unknown) => unknown) =>
    (mockDurum.sehirlerBekle ?? Promise.resolve()).then(() => ({ data: mockDurum.sehirler, error: null })).then(coz, red);
  return {
    supabase: {
      from: () => zincir,
      functions: {
        invoke: async () => {
          mockDurum.google++;
          return mockDurum.googleCevap ? mockDurum.googleCevap() : { data: { yerler: [] }, error: null };
        },
      },
    },
  };
});

const sehir = (s: Partial<Sehir>): Sehir => ({ id: 's1', ad: 'Bolu', slug: 'bolu', kapak_url: null, lat: 40.73, lng: 31.6, place_id: 'ChIJ-bolu', tz: 'Europe/Istanbul', ...s });

describe('#318 inceleme 4: seyahat merkezi', () => {
  it('kayıtlı merkez varsa o kullanılır, canlı istek gerekmez', () => {
    const s = { lat: 40.18, lng: 29.06, city_place_id: 'c1' };
    expect(canliMerkezGerekli(s)).toBe(false);
    expect(seyahatMerkeziSec(s, { lat: 1, lng: 2 })).toEqual({ lat: 40.18, lng: 29.06 });
  });

  it('merkez boşsa şehir kimliğinden canlı konum kullanılır', () => {
    const s = { lat: null, lng: null, city_place_id: 'c1' };
    expect(canliMerkezGerekli(s)).toBe(true);
    expect(seyahatMerkeziSec(s, null)).toBeNull();
    expect(seyahatMerkeziSec(s, { lat: 38.42, lng: 27.14 })).toEqual({ lat: 38.42, lng: 27.14 });
  });

  it('şehir kimliği yoksa canlı istek gitmez', () => {
    expect(canliMerkezGerekli({ lat: null, lng: null, city_place_id: null })).toBe(false);
  });

  it('hiç koordinat yoksa yedek merkez ülke ölçeğinde (zoom ≈ 5) açılır', () => {
    const m = haritaMerkezi(null, { lat: null, lng: null });
    expect(m).toEqual(YEDEK_MERKEZ);
    expect(yedekMerkezMi(m)).toBe(true);
    expect(YEDEK_ZOOM).toBe(5);
    expect(yedekMerkezMi(haritaMerkezi({ lat: 40.18, lng: 29.06 }))).toBe(false);
  });

  it('Tekrar kur: kaynağın merkezi boşsa seçim null döner (şehir Google kimliğinden yeniden seçilir)', () => {
    const satir = { city_place_id: 'c1', city_label: 'Bursa', country_code: 'TR', tz: 'Europe/Istanbul' };
    expect(tekrarSehri({ ...satir, lat: null, lng: null })).toBeNull();
    const damga = new Date().toISOString();
    expect(tekrarSehri({ ...satir, lat: 40.18, lng: 29.06, google_fetched_at: damga })).toEqual({ place_id: 'c1', ad: 'Bursa', ikincil: '', lat: 40.18, lng: 29.06, tz: 'Europe/Istanbul', country_code: 'TR', google_fetched_at: damga });
  });
});

describe('#332 KK3: rehber şehri merkezi', () => {
  it('Google kimliğiyle ya da adla eşleşen rehber şehrinin koordinatı; koordinatı boşalmışsa null', () => {
    const sehirler = [sehir({})];
    expect(rehberMerkezi({ lat: null, lng: null, city_place_id: 'ChIJ-bolu', city_label: 'Bolu, Türkiye' }, sehirler)).toEqual({ lat: 40.73, lng: 31.6 });
    expect(rehberMerkezi({ lat: null, lng: null, city_place_id: 'ChIJ-baska', city_label: 'bolu' }, sehirler)).toEqual({ lat: 40.73, lng: 31.6 });
    expect(rehberMerkezi({ lat: null, lng: null, city_place_id: 'ChIJ-izmir', city_label: 'İzmir' }, sehirler)).toBeNull();
    expect(rehberMerkezi({ lat: null, lng: null, city_place_id: 'ChIJ-bolu', city_label: 'Bolu' }, [sehir({ lat: null, lng: null })])).toBeNull();
    expect(rehberMerkezi({ lat: null, lng: null, city_place_id: 'ChIJ-bolu', city_label: 'Bolu' }, undefined)).toBeNull();
  });
});

describe('#332 useSeyahatMerkezi: yükleniyor, hata, rehber şehri', () => {
  const acik: { qc: QueryClient; unmount: () => void }[] = [];
  beforeEach(() => {
    mockDurum.sehirler = [];
    mockDurum.sehirlerBekle = null;
    mockDurum.google = 0;
    mockDurum.googleCevap = null;
  });
  afterEach(async () => {
    while (acik.length) {
      const { qc, unmount } = acik.pop()!;
      unmount();
      await qc.cancelQueries();
      qc.clear();
    }
  });
  const ciz = (seyahat: Parameters<typeof useSeyahatMerkezi>[0]) => {
    // Uygulamadaki gibi `birKezDene` (hook'un kendi `retry`'ı) geçerli; varsayılanlar yalnız gc için.
    const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: qc }, children);
    const r = renderHook(() => useSeyahatMerkezi(seyahat), { wrapper });
    acik.push({ qc, unmount: r.unmount });
    return r;
  };
  const bos = { lat: null, lng: null, city_place_id: 'ChIJ-izmir', city_label: 'İzmir' };

  it('kayıtlı merkez: istek yok, yükleniyor değil', async () => {
    const { result } = ciz({ lat: 38.4, lng: 27.1, city_place_id: 'ChIJ-izmir', city_label: 'İzmir' });
    expect(result.current).toMatchObject({ merkez: { lat: 38.4, lng: 27.1 }, yukleniyor: false, hata: false });
    await act(async () => undefined);
    expect(mockDurum.google).toBe(0);
  });

  it('KK3: rehber şehrinde Google isteği gitmez; merkez şehrin koordinatı', async () => {
    mockDurum.sehirler = [sehir({})];
    const { result } = ciz({ lat: null, lng: null, city_place_id: 'ChIJ-bolu', city_label: 'Bolu' });
    expect(result.current.yukleniyor).toBe(true);
    await waitFor(() => expect(result.current.merkez).toEqual({ lat: 40.73, lng: 31.6 }));
    expect(result.current).toMatchObject({ yukleniyor: false, hata: false });
    expect(mockDurum.google).toBe(0);
  });

  it('KK1: rehber şehirleri ve Google şehir konumu beklenirken yükleniyor; gelince merkez', async () => {
    let sehirlerBirak!: () => void;
    mockDurum.sehirlerBekle = new Promise((c) => (sehirlerBirak = c));
    let googleBirak!: () => void;
    const googleBekle = new Promise<void>((c) => (googleBirak = c));
    mockDurum.googleCevap = async () => {
      await googleBekle;
      return { data: { yerler: [{ place_id: 'ChIJ-izmir', ad: 'İzmir', lat: 38.42, lng: 27.14 }] }, error: null };
    };
    const { result } = ciz(bos);
    expect(result.current).toMatchObject({ merkez: null, yukleniyor: true, hata: false });
    // Rehber şehirleri gelmeden Google'a gidilmez.
    await act(async () => undefined);
    expect(mockDurum.google).toBe(0);
    await act(async () => sehirlerBirak());
    await waitFor(() => expect(mockDurum.google).toBe(1));
    expect(result.current).toMatchObject({ merkez: null, yukleniyor: true, hata: false });
    await act(async () => googleBirak());
    await waitFor(() => expect(result.current.merkez).toEqual({ lat: 38.42, lng: 27.14 }));
    expect(result.current).toMatchObject({ yukleniyor: false, hata: false });
  });

  it('KK2: şehir konumu alınamazsa hata; yeniden deneme tek istek atar ve sürerken yükleniyor', async () => {
    mockDurum.googleCevap = async () => ({ data: null, error: new Error('TypeError: Network request failed') });
    const { result } = ciz(bos);
    // `birKezDene`: bir otomatik yeniden deneme (2 istek), sonra hata.
    await waitFor(() => expect(result.current.hata).toBe(true), { timeout: 5000 });
    expect(result.current).toMatchObject({ merkez: null, yukleniyor: false });
    const once = mockDurum.google;
    expect(once).toBe(2);
    let birak!: () => void;
    const bekle = new Promise<void>((c) => (birak = c));
    mockDurum.googleCevap = async () => {
      await bekle;
      return { data: { yerler: [{ place_id: 'ChIJ-izmir', ad: 'İzmir', lat: 38.42, lng: 27.14 }] }, error: null };
    };
    // #897 KK1: dokunuşla deneme son denemeden 30 sn sonra istek atar.
    const simdi = Date.now();
    const saat = jest.spyOn(Date, 'now').mockReturnValue(simdi + MERKEZ_YENIDEN_DENEME_MS + 1);
    act(() => result.current.yenidenDene());
    saat.mockRestore();
    await waitFor(() => expect(result.current).toMatchObject({ yukleniyor: true, hata: false }));
    await act(async () => birak());
    await waitFor(() => expect(result.current.merkez).toEqual({ lat: 38.42, lng: 27.14 }));
    expect(mockDurum.google).toBe(once + 1);
  });

  it('#897 KK1: 30 sn içinde iki dokunuş → istek yok, hata kalır; bağlantı dönüşü beklemeye takılmaz', async () => {
    mockDurum.googleCevap = async () => ({ data: null, error: new Error('TypeError: Network request failed') });
    const { result } = ciz(bos);
    await waitFor(() => expect(result.current.hata).toBe(true), { timeout: 5000 });
    const once = mockDurum.google;
    act(() => result.current.yenidenDene());
    act(() => result.current.yenidenDene());
    await act(async () => undefined);
    expect(mockDurum.google).toBe(once);
    expect(result.current).toMatchObject({ hata: true, yukleniyor: false });
    // 30 sn sonra dokunuş bir deneme açar; aynı andaki ikinci dokunuş süren isteği iptal edip yenisini açmaz.
    const simdi = Date.now();
    const saat = jest.spyOn(Date, 'now').mockReturnValue(simdi + MERKEZ_YENIDEN_DENEME_MS + 1);
    act(() => result.current.yenidenDene());
    act(() => result.current.yenidenDene());
    saat.mockRestore();
    await waitFor(() => expect(result.current.yukleniyor).toBe(true));
    await waitFor(() => expect(result.current).toMatchObject({ hata: true, yukleniyor: false }), { timeout: 5000 });
    // Tek deneme: istek + `birKezDene`'nin bir yeniden denemesi.
    const sonra = mockDurum.google;
    expect(sonra).toBe(once + 2);
    // Az önce denendi: dokunuş yine istek atmaz; bağlantı dönüşü ise 30 sn dolmadan da hemen dener.
    act(() => result.current.yenidenDene());
    await act(async () => undefined);
    expect(mockDurum.google).toBe(sonra);
    act(() => result.current.yenidenDene({ baglanti: true }));
    await waitFor(() => expect(mockDurum.google).toBeGreaterThan(sonra));
    await waitFor(() => expect(result.current).toMatchObject({ hata: true, yukleniyor: false }), { timeout: 5000 });
  });

  it('KK1/KK2: Google şehir için sonuç döndürmezse hata (öneri yok metni çıkmaz)', async () => {
    mockDurum.googleCevap = async () => ({ data: { yerler: [] }, error: null });
    const { result } = ciz(bos);
    await waitFor(() => expect(result.current.hata).toBe(true));
    expect(result.current).toMatchObject({ merkez: null, yukleniyor: false });
    expect(mockDurum.google).toBe(1);
  });
});

describe('#897 KK3: adla eşleşmede şehir sınırı', () => {
  it('aynı adlı iki şehir → rehber merkezi yok (merkez Google\'dan)', () => {
    const iki = [sehir({}), sehir({ id: 's2', slug: 'bolu-2', lat: 41.0, lng: 32.0, place_id: 'ChIJ-bolu-2' })];
    expect(rehberMerkezi({ lat: null, lng: null, city_place_id: 'ChIJ-baska', city_label: 'Bolu' }, iki)).toBeNull();
    // Kimlik tutuyorsa ad sayısı önemli değil.
    expect(rehberMerkezi({ lat: null, lng: null, city_place_id: 'ChIJ-bolu-2', city_label: 'Bolu' }, iki)).toEqual({ lat: 41.0, lng: 32.0 });
  });

  it('tek şehir o adı taşıyorsa adla eşleşir', () => {
    expect(rehberSehri({ lat: null, lng: null, city_place_id: 'ChIJ-baska', city_label: 'Bolu' }, [sehir({})])?.id).toBe('s1');
  });
});

describe('#897 KK4: Tekrar kur rehber şehrinde Google\'sız', () => {
  const satir = { city_place_id: 'ChIJ-bolu', city_label: 'Bolu', country_code: 'TR', tz: 'Europe/Istanbul', lat: null, lng: null };
  const simdi = new Date('2026-12-22T12:00:00Z');

  it('rehber şehrinin koordinatı ve damgası seçime geçer', () => {
    const damga = '2026-12-10T00:00:00Z';
    expect(rehberTekrarSehri(satir, [sehir({ google_fetched_at: damga })], simdi)).toEqual({
      place_id: 'ChIJ-bolu', ad: 'Bolu', ikincil: '', lat: 40.73, lng: 31.6, tz: 'Europe/Istanbul', country_code: 'TR', google_fetched_at: damga,
    });
  });

  it('rehber şehri yok, koordinatı boş ya da damgası 30 günü geçmiş → null (Google yolu)', () => {
    expect(rehberTekrarSehri(satir, [], simdi)).toBeNull();
    expect(rehberTekrarSehri(satir, undefined, simdi)).toBeNull();
    expect(rehberTekrarSehri(satir, [sehir({ lat: null, lng: null })], simdi)).toBeNull();
    expect(rehberTekrarSehri(satir, [sehir({ google_fetched_at: '2026-11-01T00:00:00Z' })], simdi)).toBeNull();
  });
});
