// #795 KK2–KK3: yol olaylarının meta'sı yalnız { tur, kisi }; oy ve taslak sorgu katmanında olay yazar.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';

import { yolOlayiYaz, yolOlayMetasi } from '../olay';
import { useTaslakEkle, useYolOyVer } from '../sorgular';

const mockOlayYaz = jest.fn((..._a: unknown[]) => Promise.resolve());
jest.mock('@/features/icerik/sorgular', () => ({ olayYaz: (...a: unknown[]) => mockOlayYaz(...a) }));

describe('yol olayı (#795 KK3)', () => {
  it('yalnız tur ve kisi; kişi 1–12 tam sayıya çekilir', () => {
    expect(yolOlayMetasi('tren', 4)).toEqual({ tur: 'tren', kisi: 4 });
    expect(yolOlayMetasi('araba', 0)).toEqual({ tur: 'araba', kisi: 1 });
    expect(yolOlayMetasi('ucak', 40)).toEqual({ tur: 'ucak', kisi: 12 });
  });

  it('çağıranın nesnesindeki fazladan alan (ad, tutar, şehir) olaya sızmaz', async () => {
    const meta = { tur: 'otobus' as const, kisi: 3, sehir: 'Bursa', tutar: 120000 };
    await yolOlayiYaz('yol_oy', 'T1', meta);
    expect(mockOlayYaz).toHaveBeenCalledWith('yol_oy', 'T1', { tur: 'otobus', kisi: 3 });
  });
});

// KK2: oy ve taslak sorgu katmanında yazılınca olay düşer (ekran dosyasına dokunulmadan).
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({ upsert: () => Promise.resolve({ error: null }) }),
    rpc: () => Promise.resolve({ data: 'h1', error: null }),
  },
}));

describe('yol sorguları olay yazar (#795 KK2)', () => {
  // gcTime sonsuz: jest'i bekleten zamanlayıcı kalmasın.
  const istemci = () => new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  const sarmal = (qc: QueryClient) =>
    function Sarmal({ children }: { children: ReactNode }) {
      return createElement(QueryClientProvider, { client: qc }, children);
    };

  beforeEach(() => {
    mockOlayYaz.mockClear();
  });

  it('oy: yol_oy { tur: seçenek, kisi }; kişi verilmezse üye sayısı', async () => {
    const qc = istemci();
    qc.setQueryData(['uyeler', 'T1'], [{}, {}, {}]);
    const { result } = renderHook(() => useYolOyVer('T1'), { wrapper: sarmal(qc) });
    await act(() => result.current.mutateAsync({ secenek: 'tren', ilkOy: true }));
    expect(mockOlayYaz).toHaveBeenCalledWith('yol_oy', 'T1', { tur: 'tren', kisi: 3 });
    await act(() => result.current.mutateAsync({ secenek: 'araba', ilkOy: false, kisi: 5 }));
    expect(mockOlayYaz).toHaveBeenLastCalledWith('yol_oy', 'T1', { tur: 'araba', kisi: 5 });
  });

  it('taslak: yol_taslak { tur: araba, kisi: arabadakiler }; açıklama ve tutar yazılmaz', async () => {
    const qc = istemci();
    const { result } = renderHook(() => useTaslakEkle('T1'), { wrapper: sarmal(qc) });
    await act(() => result.current.mutateAsync({ aciklama: 'İstanbul → Bursa', tl_kurus: 240000, odeyen: 'ben', kisiler: ['ben', 'a', 'b', 'c'] }));
    expect(mockOlayYaz).toHaveBeenCalledWith('yol_taslak', 'T1', { tur: 'araba', kisi: 4 });
  });
});
