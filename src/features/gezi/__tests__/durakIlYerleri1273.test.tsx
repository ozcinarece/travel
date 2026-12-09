// #1273 KK3 · KK4: durakların il listesi satırları — seyahatin ilinin listesinde olmayan yer diğer illerin listesinden (yedek,
// yalnız eksik kimliklerle ve birincil liste geldikten sonra); il listesindeki ad rehber adından (`yerler.ad`) önce gelir.
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { IlYeri, YedekIlYeri } from '@/features/icerik/ilOnerileri';

import { useBilinenMekanlar, useDurakIlYerleri } from '../bilinenMekanlar';

const mockYedekIstekleri: string[][] = [];
const mockYedek: YedekIlYeri[] = [];
jest.mock('@/lib/supabase', () => ({
  supabase: {
    // Yedek sorgu: `.in('place_id', ids)` — istenen kimlikler kaydedilir, yalnız onların satırları döner.
    from: () => {
      let ids: string[] = [];
      const zincir: Record<string, unknown> = {
        select: () => zincir,
        eq: () => zincir,
        order: () => zincir,
        in: (_alan: string, v: string[]) => {
          ids = v;
          mockYedekIstekleri.push(v);
          return zincir;
        },
        then: (coz: (v: unknown) => unknown) => Promise.resolve({ data: mockYedek.filter((y) => ids.includes(y.place_id ?? '')), error: null }).then(coz),
      };
      return zincir;
    },
    // Rehber (`yerler.ad`): ortak yerin rehberde başka adı var.
    rpc: async () => ({ data: [{ place_id: 'ortak', ad: 'Rehber adı', kategori: 'mosque', lat: 40, lng: 31, kapak_url: null, foto_yol: null }], error: null }),
  },
}));
jest.mock('expo-router', () => ({ useFocusEffect: () => undefined }));

const yer = (place_id: string, ad: string, kategori: IlYeri['kategori'], sira = 1): IlYeri => ({
  id: `${place_id}-${sira}`,
  sira,
  ad,
  kategori,
  ilce: null,
  merkeze_km: null,
  neden: null,
  place_id,
  primary_type: null,
  lat: null,
  lng: null,
});

function sarmal() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return function Sarmal({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  };
}

describe('#1273 KK3 · KK4: durak il yerleri', () => {
  it('birincil gelmeden yedek istenmez; sonra yalnız listede olmayan kimlikler; aynı yer iki yedek ilde → alfabetik ilk', async () => {
    mockYedekIstekleri.length = 0;
    mockYedek.splice(0, mockYedek.length, { ...yer('baska', 'Zonguldak adı', 'manzara'), il_slug: 'zonguldak' }, { ...yer('baska', 'Amasya adı', 'tarih'), il_slug: 'amasya' });
    const ids = ['ortak', 'baska', 'hicbiri'];
    const { result, rerender } = renderHook(({ yukleniyor }: { yukleniyor: boolean }) => useDurakIlYerleri({ data: yukleniyor ? undefined : [yer('ortak', 'Bolu adı', 'doga')], isLoading: yukleniyor }, ids), {
      wrapper: sarmal(),
      initialProps: { yukleniyor: true },
    });
    expect(mockYedekIstekleri).toEqual([]);
    rerender({ yukleniyor: false });
    await waitFor(() => expect(result.current.get('baska')?.ad).toBe('Amasya adı'));
    expect(mockYedekIstekleri).toEqual([['baska', 'hicbiri']]);
    expect(result.current.get('ortak')?.ad).toBe('Bolu adı');
    expect(result.current.get('baska')?.kategori).toBe('tarih');
    expect(result.current.has('hicbiri')).toBe(false);
  });

  it('KK4: yer hem rehberde hem il listesindeyse il listesindeki ad önce; tür listedeki kategori', async () => {
    const il = new Map([['ortak', yer('ortak', 'Liste adı', 'tarih')]]);
    const { result } = renderHook(() => useBilinenMekanlar(['ortak'], false, il), { wrapper: sarmal() });
    await waitFor(() => expect(result.current.yukleniyor).toBe(false));
    expect(result.current.icerikAdi('ortak')).toBe('Liste adı');
    expect(result.current.ad({ place_id: 'ortak' })).toBe('Liste adı');
    expect(result.current.tur({ place_id: 'ortak', primary_type: 'mosque' })).toBe('Tarih');
    // İl listesinde olmayan yerde rehber adı kalır.
    const yalnizRehber = renderHook(() => useBilinenMekanlar(['ortak'], false), { wrapper: sarmal() });
    await waitFor(() => expect(yalnizRehber.result.current.icerikAdi('ortak')).toBe('Rehber adı'));
  });
});
