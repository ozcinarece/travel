// #737 Parça 2 yayın güvenliği: JS, Parça 1'in migration'ı canlıya gitmeden telefona ulaşabilir. Tablo yoksa (PostgREST
// PGRST205) "Nasıl gidelim?" girişi görünmez ve yeniden denenmez; ana harcama sorgusuna `taslak` süzgeci eklenmez.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { useHarcamalar } from '@/features/harcama/sorgular';

import { useYolGirisi } from '../giris';
import { useYolHazir } from '../sorgular';

const mockDurum: { yolHatasi: { code: string; message: string } | null; istekler: string[]; esitlikler: [string, unknown][] } = {
  yolHatasi: null,
  istekler: [],
  esitlikler: [],
};

jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (tablo: string) => {
      mockDurum.istekler.push(tablo);
      const zincir: Record<string, unknown> = {};
      const sonuc = () => {
        if (tablo === 'yol_ayarlari' && mockDurum.yolHatasi) return Promise.resolve({ data: null, error: mockDurum.yolHatasi });
        if (tablo === 'yol_ayarlari') return Promise.resolve({ data: { benzin_kurus: 5500, tuketim_l_100km: 7, guncellendi: '2026-11-29' }, error: null });
        return Promise.resolve({ data: [], error: null });
      };
      zincir.select = () => zincir;
      zincir.order = () => zincir;
      zincir.eq = (sutun: string, deger: unknown) => {
        mockDurum.esitlikler.push([sutun, deger]);
        return zincir;
      };
      zincir.maybeSingle = sonuc;
      zincir.then = (ok: (v: unknown) => unknown, ret: (e: unknown) => unknown) => sonuc().then(ok, ret);
      return zincir;
    },
    functions: { invoke: () => Promise.reject(new Error('Google çağrısı beklenmiyor')) },
  },
}));

const istemciler: QueryClient[] = [];
function sarmal() {
  const qc = new QueryClient({ defaultOptions: { queries: { retryDelay: 0, gcTime: Infinity } } });
  istemciler.push(qc);
  return function Sarmal({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  };
}

const seyahat = { city_place_id: 'ChIJ-eskisehir', city_label: 'Eskişehir' };

beforeEach(() => {
  mockDurum.yolHatasi = null;
  mockDurum.istekler = [];
  mockDurum.esitlikler = [];
});
afterEach(() => {
  for (const qc of istemciler.splice(0)) qc.clear();
});
const bekle = () => act(async () => {
  await new Promise((r) => setTimeout(r, 30));
});

describe('useYolHazir / useYolGirisi', () => {
  it('tablo yoksa (PGRST205) false; bir kez sorulur, yeniden denenmez', async () => {
    mockDurum.yolHatasi = { code: 'PGRST205', message: "Could not find the table 'public.yol_ayarlari' in the schema cache" };
    const { result } = renderHook(() => ({ hazir: useYolHazir(), giris: useYolGirisi(seyahat) }), { wrapper: sarmal() });
    await waitFor(() => expect(mockDurum.istekler.filter((x) => x === 'yol_ayarlari').length).toBeGreaterThan(0));
    await bekle();
    expect(result.current.hazir).toBe(false);
    expect(result.current.giris.gorunur).toBe(false);
    expect(mockDurum.istekler.filter((x) => x === 'yol_ayarlari')).toHaveLength(1);
  });

  it('42P01 de gizler', async () => {
    mockDurum.yolHatasi = { code: '42P01', message: 'relation "public.yol_ayarlari" does not exist' };
    const { result } = renderHook(() => useYolHazir(), { wrapper: sarmal() });
    await bekle();
    expect(result.current).toBe(false);
  });

  it('ayarlar okunursa hazır; ev şehri yoksa giriş görünür (ekran ilk açılışta sorar)', async () => {
    const { result } = renderHook(() => ({ hazir: useYolHazir(), giris: useYolGirisi(seyahat) }), { wrapper: sarmal() });
    await waitFor(() => expect(result.current.hazir).toBe(true));
    await waitFor(() => expect(result.current.giris.gorunur).toBe(true));
    expect(result.current.giris.varis).toBe('Eskişehir');
  });
});

describe('harcama sorgusu', () => {
  it('`taslak` sütununa süzgeç yok (sütun yokken de çalışır)', async () => {
    const { result } = renderHook(() => useHarcamalar('T1'), { wrapper: sarmal() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockDurum.esitlikler.map(([s]) => s)).toEqual(['trip_id']);
  });
});
