// #1494: "Harcama eklendi" bildirimi (formun onSuccess'i) çıktığında yeni harcama listede (useHarcamalar önbelleği) olmalı.
// Kök neden: useHarcamaKaydet onSettled'da invalidateQueries'i beklemiyordu; mutasyon, liste yeniden çekilmeden bitiyordu.
// Supabase sahte: harcama_kaydet rpc'si satırı tabloya ekler; liste okuması bir tık geciktirilir (ağ gibi).
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { Harcama } from '../hesap';
import { LISTE_BEKLEME_MS, useHarcamaKaydet, useHarcamalar, type HarcamaKaydi } from '../sorgular';

jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: async () => ({ canceled: true }) }));

let mockSatirlar: Record<string, unknown>[] = [];
let mockKaydetHatasi: { message: string } | null = null;
let mockOkuma = 0;
/** 'asili': ilk okumadan sonra okumalar hiç dönmez; 'hata': hata döner (uygulamada yeniden denenir). */
let mockSonrakiOkuma: 'normal' | 'asili' | 'hata' = 'normal';
jest.mock('@/lib/supabase', () => {
  const gecikme = () => new Promise((coz) => setTimeout(coz, 20));
  const zincir = (): Record<string, unknown> => {
    const z: Record<string, unknown> = {
      select: () => z,
      eq: () => z,
      order: () => z,
      then: (coz: (v: unknown) => unknown, red: (e: unknown) => unknown) => {
        mockOkuma += 1;
        const kopya = [...mockSatirlar];
        if (mockOkuma > 1 && mockSonrakiOkuma === 'asili') return new Promise(() => undefined);
        if (mockOkuma > 1 && mockSonrakiOkuma === 'hata') return Promise.resolve({ data: null, error: { message: 'ağ yok' } }).then(coz, red);
        return gecikme().then(() => ({ data: kopya, error: null })).then(coz, red);
      },
    };
    return z;
  };
  return {
    supabase: {
      from: () => zincir(),
      rpc: async (_ad: string, a: Record<string, unknown>) => {
        if (mockKaydetHatasi) return { data: null, error: mockKaydetHatasi };
        mockSatirlar = [{ id: 'yeni', trip_id: a.p_trip_id, aciklama: a.p_aciklama, tutar_kurus: a.p_tutar_kurus, tl_kurus: a.p_tl_kurus, harcama_paylari: a.p_paylar }, ...mockSatirlar];
        return { data: 'yeni', error: null };
      },
    },
  };
});

const kayit: HarcamaKaydi = {
  id: null,
  aciklama: 'Kahvaltı',
  tutar_kurus: 25000,
  para_birimi: 'TRY',
  tl_kurus: 25000,
  kategori: 'yemek' as HarcamaKaydi['kategori'],
  odeyen_id: 'ben',
  stop_id: null,
  fis_yolu: null,
  bolusum_modu: 'esit',
  paylar: [{ user_id: 'ben', pay_kurus: 12500 }, { user_id: 'o', pay_kurus: 12500 }],
};

let qc: QueryClient;
afterEach(() => {
  qc?.clear();
  jest.useRealTimers();
});

/** sorguDeneme: liste sorgusunun yeniden deneme sayısı (uygulamada KokKabugu: 3; gecikmeler 1+2+4 sn). */
function kur(sorguDeneme = 0) {
  mockSatirlar = [];
  mockKaydetHatasi = null;
  mockOkuma = 0;
  mockSonrakiOkuma = 'normal';
  qc = new QueryClient({ defaultOptions: { queries: { retry: sorguDeneme, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  const sarmal = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return renderHook(() => ({ liste: useHarcamalar('s1'), kaydet: useHarcamaKaydet('s1') }), { wrapper: sarmal });
}

describe('#1494 Kaydet → bildirim anında liste dolu', () => {
  it('formun onSuccess’i çalıştığında yeni harcama önbellekte ve toplamda; tek okuma, tek kayıt', async () => {
    const { result } = kur();
    await waitFor(() => expect(result.current.liste.isSuccess).toBe(true));
    expect(result.current.liste.data).toEqual([]);

    let bildirimAnindaki: Harcama[] | undefined;
    let bildirim = 0;
    await act(async () => {
      result.current.kaydet.mutate(kayit, {
        onSuccess: () => {
          bildirim += 1;
          bildirimAnindaki = qc.getQueryData<Harcama[]>(['harcamalar', 's1']);
        },
      });
    });
    await waitFor(() => expect(bildirim).toBe(1));
    expect(bildirimAnindaki?.map((h) => h.id)).toEqual(['yeni']);
    expect(bildirimAnindaki?.reduce((a, h) => a + h.tl_kurus, 0)).toBe(25000);
    expect(mockOkuma).toBe(2); // ilk yükleme + kayıttan sonra bir yeniden çekme (hatasız yolda çift çekme yok)
  });

  it('kayıt başarısızsa onError çalışır, bildirim yok; liste yine yenilenir', async () => {
    const { result } = kur();
    await waitFor(() => expect(result.current.liste.isSuccess).toBe(true));
    mockKaydetHatasi = { message: 'ağ yok' };
    let hata = 0;
    let bildirim = 0;
    await act(async () => {
      result.current.kaydet.mutate(kayit, { onSuccess: () => (bildirim += 1), onError: () => (hata += 1) });
    });
    await waitFor(() => expect(hata).toBe(1));
    expect(bildirim).toBe(0);
    await waitFor(() => expect(mockOkuma).toBe(2));
    expect(result.current.liste.data).toEqual([]);
  });

  it.each<[string, 'asili' | 'hata', number]>([
    ['asılı', 'asili', 0],
    ['hatalı ve yeniden deneniyor', 'hata', 3],
  ])('liste yeniden çekmesi %s olsa da mutasyon en çok ~3 sn sonra başarıyla biter', async (_ad, durum, deneme) => {
    jest.useFakeTimers();
    const { result } = kur(deneme);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(50);
    });
    expect(result.current.liste.isSuccess).toBe(true);
    mockSonrakiOkuma = durum;
    let bildirim = 0;
    let hata = 0;
    await act(async () => {
      result.current.kaydet.mutate(kayit, { onSuccess: () => (bildirim += 1), onError: () => (hata += 1) });
      await jest.advanceTimersByTimeAsync(LISTE_BEKLEME_MS - 100);
    });
    expect(bildirim).toBe(0);
    expect(result.current.kaydet.isPending).toBe(true);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(200);
    });
    expect(bildirim).toBe(1);
    expect(hata).toBe(0);
    expect(result.current.kaydet.isSuccess).toBe(true);
    expect(LISTE_BEKLEME_MS).toBeLessThanOrEqual(3000);
  });
});
