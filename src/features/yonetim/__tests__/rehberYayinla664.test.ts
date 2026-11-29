import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';

import { adsizMekanMesaji } from '../rehberTaslak';
import { useRehberYazari } from '../rehberYazari';
import { rehberAdsizSayisi, rehberYayinla } from '../sehirSorgulari';

type Cevap = { data: unknown; error: unknown };
const mockCagrilar: { ad: string; argumanlar: Record<string, unknown> }[] = [];
const mockCevaplar = new Map<string, Cevap[]>();
const mockTablolar: Record<string, unknown> = {};
jest.mock('@/lib/supabase', () => {
  // `from(t).select().eq().order()` ve `.maybeSingle()`: tablo cevabı `mockTablolar`dan.
  const sorgu = (tablo: string) => {
    const cevap = () => Promise.resolve({ data: mockTablolar[tablo] ?? null, error: null });
    const zincir: Record<string, unknown> = {};
    zincir.select = () => zincir;
    zincir.eq = () => zincir;
    zincir.limit = () => zincir;
    zincir.order = () => Object.assign(cevap(), zincir);
    zincir.maybeSingle = cevap;
    return zincir;
  };
  return {
    supabase: {
      from: (tablo: string) => sorgu(tablo),
      rpc: async (ad: string, argumanlar: Record<string, unknown>) => {
        mockCagrilar.push({ ad, argumanlar });
        return mockCevaplar.get(ad)?.shift() ?? { data: 0, error: null };
      },
    },
  };
});

const S = '11111111-1111-4111-8111-000000000001';
const T = '2026-11-28T10:00:00.123456+00:00';

beforeEach(() => {
  mockCagrilar.length = 0;
  mockCevaplar.clear();
});

// #664 KK1 · KK2: yayına Google adı (`p_adlar`) gitmez; iki argüman her sunucu sürümünde çalışır.
describe('rehberYayinla (#664)', () => {
  it('yalnız p_sehir ve p_beklenen gider', async () => {
    mockCevaplar.set('rehber_yayinla', [{ data: 2, error: null }]);
    await expect(rehberYayinla(S, T)).resolves.toBe(2);
    expect(mockCagrilar).toEqual([{ ad: 'rehber_yayinla', argumanlar: { p_sehir: S, p_beklenen: T } }]);
  });

  it('hata çıkar (40001 çakışma)', async () => {
    mockCevaplar.set('rehber_yayinla', [{ data: null, error: { code: '40001' } }]);
    await expect(rehberYayinla(S, T)).rejects.toEqual({ code: '40001' });
  });
});

// #664 KK3: adsız mekan sayısı ayrı fonksiyondan; migration beklerken (PGRST202) 0.
describe('rehberAdsizSayisi (#664)', () => {
  it('sayı döner', async () => {
    mockCevaplar.set('rehber_adsiz_mekan_sayisi', [{ data: 3, error: null }]);
    await expect(rehberAdsizSayisi(S)).resolves.toBe(3);
    expect(mockCagrilar).toEqual([{ ad: 'rehber_adsiz_mekan_sayisi', argumanlar: { p_sehir: S } }]);
  });

  it('fonksiyon yoksa (PGRST202) 0; başka hata çıkar', async () => {
    mockCevaplar.set('rehber_adsiz_mekan_sayisi', [{ data: null, error: { code: 'PGRST202' } }, { data: null, error: { code: '42501' } }]);
    await expect(rehberAdsizSayisi(S)).resolves.toBe(0);
    await expect(rehberAdsizSayisi(S)).rejects.toEqual({ code: '42501' });
  });
});

// #664 KK2 · KK3 · KK5: editörde seçilen mekanın Google adı yayına gitmez; adsız mekan sayısı yayın sonucuyla döner, mesajda görünür.
describe('useRehberYazari yayinla (#664)', () => {
  const sarmal = () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    const Sarmal = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: qc }, children);
    return Sarmal;
  };
  beforeEach(() => {
    mockTablolar.sehir_rehberi = [];
    mockTablolar.sehir_rehberi_taslak = {
      bolumler: [{ id: 'b', baslik: 'Ne yenir', ozet: null, govde: '::mekan[ChIJ-cam-sanat-0003]\n\n::mekan[ChIJ-met-helva-00002]', gizli: false, bolum: null }],
      bilinen: {},
      updated_at: T,
      yayinlandi_at: null,
    };
  });

  it('Google adı gönderilmez; adsız sayısı mesaja girer', async () => {
    mockCevaplar.set('rehber_yayinla', [{ data: 0, error: null }]);
    mockCevaplar.set('rehber_adsiz_mekan_sayisi', [{ data: 2, error: null }]);
    const { result, unmount } = renderHook(() => useRehberYazari(S, 60_000), { wrapper: sarmal() });
    await waitFor(() => expect(result.current.bolumler).toHaveLength(1));
    act(() => {
      result.current.mekanSecildi({ place_id: 'ChIJ-cam-sanat-0003', ad: 'Google Adı', lat: 39.7, lng: 30.5, primary_type: 'museum' } as never);
    });
    let sonuc: { acilan: number; adsiz: number } | undefined;
    await act(async () => {
      sonuc = await result.current.yayinla();
    });
    expect(sonuc).toEqual({ acilan: 0, adsiz: 2 });
    expect(mockCagrilar.find((c) => c.ad === 'rehber_yayinla')?.argumanlar).toEqual({ p_sehir: S, p_beklenen: T });
    expect(JSON.stringify(mockCagrilar)).not.toContain('Google Adı');
    expect(adsizMekanMesaji(sonuc!.adsiz)).toBe('2 mekânın adı yok, yer olarak açılmadı. Bağlantı metnine ad yazıp yeniden yayınla.');
    unmount();
  });

  it('sayım okunamazsa yayın yine başarılı, mesaj satırsız', async () => {
    mockCevaplar.set('rehber_yayinla', [{ data: 1, error: null }]);
    mockCevaplar.set('rehber_adsiz_mekan_sayisi', [{ data: null, error: { code: '500' } }]);
    const { result, unmount } = renderHook(() => useRehberYazari(S, 60_000), { wrapper: sarmal() });
    await waitFor(() => expect(result.current.bolumler).toHaveLength(1));
    let sonuc: { acilan: number; adsiz: number } | undefined;
    await act(async () => {
      sonuc = await result.current.yayinla();
    });
    expect(sonuc).toEqual({ acilan: 1, adsiz: 0 });
    expect(adsizMekanMesaji(sonuc!.adsiz)).toBeNull();
    unmount();
  });
});
