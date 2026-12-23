// #683 KK2: damgası olmayan ya da 30 günü geçmiş kaynakta "Tekrar kur" koordinatı now() ile tazelemez; şehir Google kimliğinden
// yeniden seçilir. KK3(2) (karar C, sunucu tetikleyicisi yok): istemci, damgasız kaynağın koordinatını yeni seyahate taşımaz.
// DB'de sütun NOT NULL; damgasız insert now() alır. Elle yazılan eski koordinat açığı karar C ile kayıtlı (#683); bu testler
// yalnız istemcinin savunma dalını doğrular, açığı kapatmaz. Maliyet: en çok 1 `hafifYerler` çağrısı. Supabase ve Places sahte.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { useSeyahatOlustur } from '@/features/seyahatler/sorgular';

import { tekrarSehri, useTekrarKaynagi } from '../girisler';

const mockKaynak = {
  id: 'kaynak',
  name: 'Bursa gezisi',
  city_place_id: 'c1',
  city_label: 'Bursa',
  country_code: 'TR',
  lat: 40.18,
  lng: 29.06,
  tz: 'Europe/Istanbul',
  google_fetched_at: null as string | null,
};
const mockYazilan: Record<string, unknown>[] = [];
// #897 KK4: `sehirler` (rehber şehirleri) sahte; varsayılan boş (Google yolu).
const mockSehirler: Record<string, unknown>[] = [];
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (tablo: string) => tablo === 'sehirler' ? (() => {
      const z: Record<string, unknown> = {};
      for (const ad of ['select', 'order', 'eq', 'or']) z[ad] = () => z;
      z.then = (coz: (v: unknown) => unknown, red: (e: unknown) => unknown) => Promise.resolve({ data: mockSehirler, error: null }).then(coz, red);
      return z;
    })() : ({
      select: () => ({ eq: () => ({ single: async () => ({ data: mockKaynak, error: null }) }) }),
      insert: (satir: Record<string, unknown>) => {
        mockYazilan.push(satir);
        return { select: () => ({ single: async () => ({ data: { id: 'yeni' }, error: null }) }) };
      },
    }),
  },
}));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ hesapli: true, session: { user: { id: 'u1' } } }) }));
const mockHafif = jest.fn(async (ids: string[]) => ids.map((place_id) => ({ place_id, ad: 'Bursa', lat: 40.19, lng: 29.07, tz: 'Europe/Istanbul', ulke_kodu: 'TR' })));
jest.mock('@/features/yerler/api', () => ({
  ...jest.requireActual<object>('@/features/yerler/api'),
  hafifYerler: (ids: string[]) => mockHafif(ids),
}));

const satir = { city_place_id: 'c1', city_label: 'Bursa', country_code: 'TR', tz: 'Europe/Istanbul', lat: 40.18, lng: 29.06 };
const gunOnce = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();

function sarici() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const Sarici = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return { qc, Sarici };
}

/** Tekrar kur akışı: kaynağı oku, yeni seyahati yaz; yazılan satırı döndürür. */
async function tekrarKur() {
  const { qc, Sarici } = sarici();
  const { result, unmount } = renderHook(() => ({ kaynak: useTekrarKaynagi('kaynak'), olustur: useSeyahatOlustur() }), { wrapper: Sarici });
  await waitFor(() => expect(result.current.kaynak.data).toBeDefined());
  await act(async () => {
    await result.current.olustur.mutateAsync({ sehir: result.current.kaynak.data!.sehir, name: null, start_date: null, end_date: null });
  });
  unmount();
  qc.clear();
  return mockYazilan[mockYazilan.length - 1];
}

beforeEach(() => {
  mockHafif.mockClear();
  mockYazilan.length = 0;
  mockKaynak.google_fetched_at = null;
  mockSehirler.length = 0;
});

describe('#683 KK2: damgasız ya da eski damgalı kaynak', () => {
  it('tekrarSehri null döner (damga now() sayılmaz)', () => {
    expect(tekrarSehri({ ...satir, google_fetched_at: null })).toBeNull();
    expect(tekrarSehri({ ...satir })).toBeNull();
    expect(tekrarSehri({ ...satir, google_fetched_at: '' })).toBeNull();
    expect(tekrarSehri({ ...satir, google_fetched_at: gunOnce(31) })).toBeNull();
  });

  it('şehir yeniden seçilir; tek hafifYerler çağrısı, seçim kaynağın koordinatını taşımaz', async () => {
    const { qc, Sarici } = sarici();
    const { result, unmount } = renderHook(() => useTekrarKaynagi('kaynak'), { wrapper: Sarici });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(mockHafif).toHaveBeenCalledTimes(1);
    expect(mockHafif).toHaveBeenCalledWith(['c1']);
    expect(result.current.data?.sehir).toMatchObject({ place_id: 'c1', lat: 40.19, lng: 29.07 });
    expect(result.current.data?.sehir.google_fetched_at ?? null).toBeNull();
    unmount();
    qc.clear();
  });

  it('ekran açıkken ikinci gözlemci yeni hafifYerler çağrısı yapmaz (staleTime: Infinity); kapanınca önbellek atılır (#717 KK5)', async () => {
    const { qc, Sarici } = sarici();
    const ilk = renderHook(() => useTekrarKaynagi('kaynak'), { wrapper: Sarici });
    await waitFor(() => expect(ilk.result.current.data).toBeDefined());
    const ikinci = renderHook(() => useTekrarKaynagi('kaynak'), { wrapper: Sarici });
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(ikinci.result.current.data).toBeDefined();
    expect(ikinci.result.current.isFetching).toBe(false);
    expect(mockHafif).toHaveBeenCalledTimes(1);
    ilk.unmount();
    ikinci.unmount();
    // gcTime: 0 → gözlemci kalmayınca kaynak önbellekten düşer (adı değişmiş kaynakta eski ad gelmez).
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(qc.getQueryCache().find({ queryKey: ['sihirbaz', 'tekrar', 'kaynak', ''] })).toBeUndefined();
    qc.clear();
  });

  it('#717 KK4: şehir seçimi düşerse otomatik yeniden deneme yok (en çok 1 hafifYerler)', async () => {
    mockHafif.mockRejectedValueOnce(new Error('ağ'));
    const { qc, Sarici } = sarici();
    // Varsayılanı açık bırakılan istemci: sorgunun kendi `retry: false`'u geçerli olmalı.
    qc.setDefaultOptions({ queries: { retry: 3, retryDelay: 1 } });
    const { result, unmount } = renderHook(() => useTekrarKaynagi('kaynak'), { wrapper: Sarici });
    await waitFor(() => expect(result.current.isError).toBe(true));
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(mockHafif).toHaveBeenCalledTimes(1);
    unmount();
    qc.clear();
  });
});

// DB'de sütun NOT NULL; damgasız insert now() alır. Elle yazılan eski koordinat açığı karar C ile kayıtlı (#683).
describe('#683 KK3(2): damga vermeden yazılan kopya, istemci savunması (karar C; DB açığı kayıtlı)', () => {
  it('damgasız kaynak satırı (canlıda NOT NULL, savunma): istemci kaynağın koordinatını taşımaz, Google koordinatı yazılır', async () => {
    const once = Date.now();
    const yazilan = await tekrarKur();
    expect(mockHafif).toHaveBeenCalledTimes(1);
    expect(yazilan).toMatchObject({ city_place_id: 'c1', lat: 40.19, lng: 29.07 });
    // Damga, koordinatın Google'dan alındığı an (şimdi); yaşı bilinmeyen kaynak koordinatına verilmez.
    expect(new Date(yazilan.google_fetched_at as string).getTime()).toBeGreaterThanOrEqual(once - 1000);
  });

  it('30 günü geçmiş damgalı kaynaktan Tekrar kur: şehir yeniden seçilir, eski koordinat yazılmaz', async () => {
    mockKaynak.google_fetched_at = gunOnce(31);
    const yazilan = await tekrarKur();
    expect(mockHafif).toHaveBeenCalledTimes(1);
    expect(yazilan).toMatchObject({ lat: 40.19, lng: 29.07 });
  });

  it('taze damgalı kaynaktan Tekrar kur: Google çağrısı yok, kaynağın damgası taşınır', async () => {
    const damga = gunOnce(10);
    mockKaynak.google_fetched_at = damga;
    const yazilan = await tekrarKur();
    expect(mockHafif).not.toHaveBeenCalled();
    expect(yazilan).toMatchObject({ lat: 40.18, lng: 29.06, google_fetched_at: damga });
  });
});

describe('#897 KK4: Tekrar kur rehber şehrinde Google\'sız', () => {
  it('merkezi boşalmış kaynağın şehri rehber şehriyse koordinat bizim verimizden; hafifYerler çağrılmaz', async () => {
    const damga = gunOnce(5);
    mockSehirler.push({ id: 's-bursa', ad: 'Bursa', slug: 'bursa', kapak_url: null, lat: 40.2, lng: 29.1, google_fetched_at: damga, place_id: 'c1', tz: 'Europe/Istanbul', ulke_kodu: 'TR', geziler: [{ count: 1 }] });
    const yazilan = await tekrarKur();
    expect(mockHafif).not.toHaveBeenCalled();
    expect(yazilan).toMatchObject({ city_place_id: 'c1', lat: 40.2, lng: 29.1, google_fetched_at: damga });
  });

  it('rehber şehri yoksa Google yolu (1 hafifYerler)', async () => {
    const yazilan = await tekrarKur();
    expect(mockHafif).toHaveBeenCalledTimes(1);
    expect(yazilan).toMatchObject({ lat: 40.19, lng: 29.07 });
  });
});

describe('#727 KK1: sorgu anahtarında giriş numarası', () => {
  it('Yeni sekmesi açık kalırken aynı kaynağa yeni girişle dönülünce yeni ad görünür; giriş başına 1 hafifYerler', async () => {
    const { qc, Sarici } = sarici();
    const { result, rerender, unmount } = renderHook(({ n }: { n: string }) => useTekrarKaynagi('kaynak', n), { wrapper: Sarici, initialProps: { n: '1' } });
    try {
      await waitFor(() => expect(result.current.data?.ad).toBe('Bursa gezisi'));
      expect(mockHafif).toHaveBeenCalledTimes(1);
      mockKaynak.name = 'Bursa hafta sonu';
      // Aynı giriş (aynı `n`): ikinci gözlemci çağrı yapmaz, ad önbellekten.
      const ikinci = renderHook(() => useTekrarKaynagi('kaynak', '1'), { wrapper: Sarici });
      await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
      expect(ikinci.result.current.data?.ad).toBe('Bursa gezisi');
      expect(ikinci.result.current.isFetching).toBe(false);
      expect(mockHafif).toHaveBeenCalledTimes(1);
      ikinci.unmount();
      // Yeni giriş (yeni `n`), ekran sökülmeden: kaynak yeniden okunur.
      rerender({ n: '2' });
      await waitFor(() => expect(result.current.data?.ad).toBe('Bursa hafta sonu'));
      expect(mockHafif).toHaveBeenCalledTimes(2);
    } finally {
      mockKaynak.name = 'Bursa gezisi';
      unmount();
      qc.clear();
    }
  });
});
