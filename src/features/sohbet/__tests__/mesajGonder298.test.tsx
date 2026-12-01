// #298 KK7: mesaj gönderimi düşerse iyimser (geçici) balon önbellekte kalmaz; bu arada gelen başka mesajlar silinmez.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { Mesaj } from '../sohbet';
import { useMesajGonder } from '../sorgular';

jest.mock('@/lib/exifTemizle', () => ({ konumuTemizle: jest.fn() }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));
let mockHata = true;
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      insert: () => ({
        select: () => ({
          single: async () => (mockHata ? { data: null, error: { message: 'bağlantı yok' } } : { data: { id: 'sunucu-1' }, error: null }),
        }),
      }),
    }),
  },
}));

const mesaj = (id: string, ek: Partial<Mesaj> = {}): Mesaj => ({ id, trip_id: 't1', user_id: 'ayse', tur: 'metin', metin: id, place_id: null, oylama_id: null, foto_yolu: null, created_at: '2026-11-30T08:00:00Z', silindi_at: null, ...ek });

const acik: QueryClient[] = [];
afterEach(() => {
  while (acik.length) acik.pop()!.clear();
});

function kur() {
  // Sorgu dinleyen ekran yok: `onSettled` yenilemesi önbelleği tazelemez (bağlantı kopukken olduğu gibi).
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  acik.push(qc);
  qc.setQueryData<Mesaj[]>(['mesajlar', 't1'], [mesaj('eski')]);
  const sarmal = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useMesajGonder('t1'), { wrapper: sarmal });
  return { qc, result, liste: () => qc.getQueryData<Mesaj[]>(['mesajlar', 't1']) ?? [] };
}

describe('#298 KK7 · iyimser balon hata olunca geri alınır', () => {
  it('mekan gönderimi düşünce geçici mesaj listede kalmaz; gönderim sırasında gelen mesaj korunur', async () => {
    mockHata = true;
    const { qc, result, liste } = kur();
    act(() => result.current.mutate({ tur: 'mekan', place_id: 'ChIJ-x', metin: 'Buraya gidelim' }));
    // İyimser: hemen görünür.
    await waitFor(() => expect(liste().some((m) => m.id.startsWith('gecici-'))).toBe(true));
    // Bu arada canlı kanaldan başka bir mesaj düştü.
    act(() => qc.setQueryData<Mesaj[]>(['mesajlar', 't1'], (e) => [mesaj('canli'), ...(e ?? [])]));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(liste().some((m) => m.id.startsWith('gecici-'))).toBe(false);
    expect(liste().map((m) => m.id)).toEqual(['canli', 'eski']);
  });

  it('metin gönderimi düşünce de geçici balon kalmaz', async () => {
    mockHata = true;
    const { result, liste } = kur();
    act(() => result.current.mutate({ tur: 'metin', metin: 'Selam' }));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(liste().map((m) => m.id)).toEqual(['eski']);
  });

  it('başarılı gönderimde balon geri alınmaz (sunucu yanıtı gelene kadar görünür)', async () => {
    mockHata = false;
    const { result, liste } = kur();
    act(() => result.current.mutate({ tur: 'metin', metin: 'Selam' }));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(liste().some((m) => m.id.startsWith('gecici-'))).toBe(true);
  });
});
