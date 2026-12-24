// #874 KK1 (#872 takip): Rehberden sekmesinde hata varken art arda "Tekrar dene" süren isteği iptal edip yeniden başlatmaz.
// Yer adları uydurmadır (Google verisi yok).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { useOnerilenler } from '@/features/sihirbaz/onerilenler';
import type { Sehir } from '@/lib/tipler';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
const mockYerler = [{ id: 'y1', ad: 'Uydurma Kale', kapak_url: 'https://example.com/k.jpg', lat: 39.7, lng: 30.5 }];
const mockYerPlaceId = jest.fn<(y: { id: string }) => Promise<string | null>>();
jest.mock('@/features/icerik/sorgular', () => ({
  useSehirYerleri: (id?: string) => (id ? { data: mockYerler, isPending: false, isSuccess: true, isError: false } : { data: undefined, isPending: true, isSuccess: false, isError: false }),
  yerPlaceId: (y: { id: string }) => mockYerPlaceId(y),
}));
jest.mock('@/features/yerler/api', () => ({
  ...jest.requireActual<object>('@/features/yerler/api'),
  yakinYerler: async () => [],
  hafifOnbellek: { getirHepsi: async () => ({}) },
}));

const SEYAHAT = { id: 's874', city_label: 'Kasaba', lat: 39.7, lng: 30.5 };
const REHBER = { id: 'sehir-874', ad: 'Kasaba' } as unknown as Sehir;

let qc: QueryClient;
beforeEach(() => {
  mockYerPlaceId.mockReset();
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
});
const Sarmal = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;

describe('#874 KK1 Rehberden yeniden deneme', () => {
  it('istek sürerken ikinci "Tekrar dene" yeni istek başlatmaz; istek bitince liste gelir', async () => {
    mockYerPlaceId.mockRejectedValueOnce(new Error('TypeError: Network request failed'));
    const { result } = renderHook(() => useOnerilenler(SEYAHAT, REHBER, 'rehber'), { wrapper: Sarmal });
    await waitFor(() => expect(result.current.hata).toBe(true));
    expect(mockYerPlaceId).toHaveBeenCalledTimes(1);

    let bitir: (v: string) => void = () => undefined;
    mockYerPlaceId.mockImplementation(() => new Promise<string>((r) => (bitir = r)));
    act(() => result.current.yenidenDene());
    await waitFor(() => expect(mockYerPlaceId).toHaveBeenCalledTimes(2));
    // Hata hâlâ görünürken art arda dokunuşlar.
    act(() => result.current.yenidenDene());
    act(() => result.current.yenidenDene());
    await new Promise((r) => setTimeout(r, 20));
    expect(mockYerPlaceId).toHaveBeenCalledTimes(2);

    await act(async () => bitir('pid-874'));
    await waitFor(() => expect(result.current.liste.map((m) => m.place_id)).toEqual(['pid-874']));
    expect(result.current.hata).toBe(false);
  });

  it('önceki listesi varken düşen yenilemede de art arda "Tekrar dene" süren isteği iptal etmez (tek yeni istek)', async () => {
    mockYerPlaceId.mockResolvedValueOnce('pid-ilk');
    const { result } = renderHook(() => useOnerilenler(SEYAHAT, REHBER, 'rehber'), { wrapper: Sarmal });
    await waitFor(() => expect(result.current.liste.map((m) => m.place_id)).toEqual(['pid-ilk']));
    mockYerPlaceId.mockRejectedValueOnce(new Error('TypeError: Network request failed'));
    await act(async () => {
      await qc.refetchQueries({ queryKey: ['sihirbaz-rehber'] });
    });
    expect(qc.getQueryState(['sihirbaz-rehber', REHBER.id, 'y1'])?.status).toBe('error');
    expect(mockYerPlaceId).toHaveBeenCalledTimes(2);
    // Gözlemcinin bildirimi (notifyManager) bir tik sonra çizilir; kanca hata halini görsün.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });

    let bitir: (v: string) => void = () => undefined;
    mockYerPlaceId.mockImplementation(() => new Promise<string>((r) => (bitir = r)));
    act(() => result.current.yenidenDene());
    await waitFor(() => expect(mockYerPlaceId).toHaveBeenCalledTimes(3));
    act(() => result.current.yenidenDene());
    act(() => result.current.yenidenDene());
    await new Promise((r) => setTimeout(r, 20));
    expect(mockYerPlaceId).toHaveBeenCalledTimes(3);
    await act(async () => bitir('pid-874'));
    await waitFor(() => expect(result.current.liste.map((m) => m.place_id)).toEqual(['pid-874']));
  });
});
