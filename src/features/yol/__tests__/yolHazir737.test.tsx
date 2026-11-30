// #737 Parça 2 yayın güvenliği: JS, Parça 1'in migration'ı canlıya gitmeden telefona ulaşabilir. Tablo yoksa (PostgREST
// PGRST205) "Nasıl gidelim?" girişi görünmez ve yeniden denenmez; ana harcama sorgusuna `taslak` süzgeci eklenmez.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { useHarcamalar } from '@/features/harcama/sorgular';

import { useYolGirisi } from '../giris';
import { evSehriAnahtari, useEvSehri, useYolHazir } from '../sorgular';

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

beforeEach(async () => {
  await AsyncStorage.clear();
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

describe('KK1 ev şehri ortak kaynaktan', () => {
  it('yol ekranında kaydedilen ev şehri, ayrı bileşendeki gezi sayfası girişini hemen günceller ve cihaza yazılır', async () => {
    const Sarmal = sarmal();
    const giris = renderHook(() => useYolGirisi(seyahat), { wrapper: Sarmal });
    const ekran = renderHook(() => useEvSehri(), { wrapper: Sarmal });
    await waitFor(() => expect(giris.result.current.gorunur).toBe(true));
    expect(giris.result.current.kalkis).toBeNull();

    const istanbul = { place_id: 'ChIJ-istanbul-737', ad: 'İstanbul' };
    act(() => ekran.result.current.kaydet(istanbul));
    await waitFor(() => expect(ekran.result.current.evSehri).toEqual(istanbul));
    await waitFor(() => expect(giris.result.current.kalkis).toEqual(istanbul));
    expect(giris.result.current.gorunur).toBe(true);
    await waitFor(async () => expect(await AsyncStorage.getItem(evSehriAnahtari('ben'))).toBe(JSON.stringify(istanbul)));
  });

  it('cihazdaki değer bir kez okunur ve bütün bileşenlere aynı gelir', async () => {
    await AsyncStorage.setItem(evSehriAnahtari('ben'), JSON.stringify({ place_id: 'ChIJ-ankara-7370', ad: 'Ankara' }));
    const okuma = jest.spyOn(AsyncStorage, 'getItem');
    okuma.mockClear();
    const Sarmal = sarmal();
    const a = renderHook(() => useEvSehri(), { wrapper: Sarmal });
    const b = renderHook(() => useEvSehri(), { wrapper: Sarmal });
    await waitFor(() => expect(a.result.current.yuklendi && b.result.current.yuklendi).toBe(true));
    expect(a.result.current.evSehri?.ad).toBe('Ankara');
    expect(b.result.current.evSehri?.ad).toBe('Ankara');
    expect(okuma.mock.calls.filter(([k]) => k === evSehriAnahtari('ben'))).toHaveLength(1);
    okuma.mockRestore();
  });
});

describe('harcama sorgusu', () => {
  it('`taslak` sütununa süzgeç yok (sütun yokken de çalışır)', async () => {
    const { result } = renderHook(() => useHarcamalar('T1'), { wrapper: sarmal() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockDurum.esitlikler.map(([s]) => s)).toEqual(['trip_id']);
  });
});
