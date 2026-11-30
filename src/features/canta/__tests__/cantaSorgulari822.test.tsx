// #822 KK4 · KK6: çanta sorguları (sahte Supabase). KK4: art arda tür yazımında sunucuya son seçim en son yazılır ve ekran son
// seçimi görür. KK6: "doldurma gösterildi" bayrağı yazılamazsa iyimser değer geri alınır (sorgu yeniden okunur).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { useCantaTuru, useCantaTuruKaydet, useDoldurmaGosterildi, useDoldurmaGosterildiYaz } from '../sorgular';

const mockDb: { turler: string[]; bayrak: boolean; bayrakHatasi: boolean; yazilanTurler: string[][]; bekleyen: (() => void)[] } = {
  turler: [],
  bayrak: false,
  bayrakHatasi: false,
  yazilanTurler: [],
  bekleyen: [],
};

jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (tablo: string) => {
      let guncelle: string[] | null = null;
      let ekle = false;
      const zincir: Record<string, unknown> = {
        select: () => zincir,
        eq: () => zincir,
        single: () => zincir,
        update: (v: { canta_turleri: string[] }) => {
          guncelle = v.canta_turleri;
          return zincir;
        },
        upsert: () => {
          ekle = true;
          return zincir;
        },
        then: (coz: (v: unknown) => unknown) => {
          if (tablo === 'trips' && guncelle) {
            const deger = guncelle;
            // Tür yazımı elle bitirilir (yavaş ağ): bitince sunucu değeri değişir.
            return new Promise<void>((r) => {
              mockDb.bekleyen.push(() => {
                mockDb.yazilanTurler.push(deger);
                mockDb.turler = deger;
                r();
              });
            }).then(() => coz({ data: null, error: null }));
          }
          if (tablo === 'trips') return Promise.resolve({ data: { canta_turleri: mockDb.turler }, error: null }).then(coz);
          if (ekle) return Promise.resolve(mockDb.bayrakHatasi ? { data: null, error: { message: 'ağ' } } : { data: null, error: null }).then(coz);
          return Promise.resolve({ data: null, count: mockDb.bayrak ? 1 : 0, error: null }).then(coz);
        },
      };
      return zincir;
    },
  },
}));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));

let qc: QueryClient;
const sar = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
beforeEach(() => {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  Object.assign(mockDb, { turler: ['kamp'], bayrak: false, bayrakHatasi: false, yazilanTurler: [], bekleyen: [] });
});
afterEach(async () => {
  await qc.cancelQueries();
  qc.clear();
});

describe('#822 KK4 tür yazımı', () => {
  it('art arda üç dokunuş: önceki bitmeden yenisi gitmez, sunucuya en son son seçim yazılır, ekran son seçimi görür', async () => {
    const { result } = renderHook(() => ({ tur: useCantaTuru('t1'), kaydet: useCantaTuruKaydet('t1') }), { wrapper: sar });
    await waitFor(() => expect(result.current.tur.data).toEqual(['kamp']));
    act(() => {
      result.current.kaydet.mutate(['kamp', 'deniz']);
      result.current.kaydet.mutate(['deniz']);
      result.current.kaydet.mutate(['deniz', 'sehir']);
    });
    await waitFor(() => expect(result.current.tur.data).toEqual(['deniz', 'sehir']));
    // Yalnız ilk yazım yolda.
    expect(mockDb.bekleyen).toHaveLength(1);
    await act(async () => mockDb.bekleyen[0]());
    await waitFor(() => expect(mockDb.bekleyen).toHaveLength(2));
    // Aradaki seçim aradan sonra yenileme ile ekrana geri gelmez.
    expect(result.current.tur.data).toEqual(['deniz', 'sehir']);
    await act(async () => mockDb.bekleyen[1]());
    expect(mockDb.yazilanTurler).toEqual([['kamp', 'deniz'], ['deniz', 'sehir']]);
    await waitFor(() => expect(result.current.tur.data).toEqual(['deniz', 'sehir']));
    expect(mockDb.bekleyen).toHaveLength(2);
  });
});

describe('#822 KK6 doldurma bayrağı', () => {
  it('yazım düşerse iyimser "gösterildi" geri alınır (sunucudan yeniden okunur)', async () => {
    mockDb.bayrakHatasi = true;
    const { result } = renderHook(() => ({ gosterildi: useDoldurmaGosterildi('t1'), yaz: useDoldurmaGosterildiYaz('t1') }), { wrapper: sar });
    await waitFor(() => expect(result.current.gosterildi.data).toBe(false));
    act(() => result.current.yaz.mutate());
    await waitFor(() => expect(result.current.yaz.isError).toBe(true));
    await waitFor(() => expect(result.current.gosterildi.data).toBe(false));
    expect(result.current.gosterildi.isFetching).toBe(false);
  });

  it('yazım başarılıysa bayrak açık kalır', async () => {
    const { result } = renderHook(() => ({ gosterildi: useDoldurmaGosterildi('t1'), yaz: useDoldurmaGosterildiYaz('t1') }), { wrapper: sar });
    await waitFor(() => expect(result.current.gosterildi.data).toBe(false));
    act(() => result.current.yaz.mutate());
    await waitFor(() => expect(result.current.yaz.isSuccess).toBe(true));
    expect(result.current.gosterildi.data).toBe(true);
  });
});
