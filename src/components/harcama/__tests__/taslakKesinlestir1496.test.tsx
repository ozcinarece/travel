// #1496 KK1: taslak kesinleşince "Harcama kesinleşti" bildirimi ve pencerenin kapanması, harcama listesi yeniden çekildikten
// sonra (en çok 3 sn): bildirim anında "Senin durumun" (benimNet) ve Toplam yeni değerde. KK3: çevrimdışıyken kesinleştirme
// duraklayıp süresiz dönmez; mevcut "Kesinleştirilemedi" çıkar, düğme yeniden etkin. Supabase sahte; Google yok.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { harcamaOzeti, type Harcama } from '@/features/harcama/hesap';
import { LISTE_BEKLEME_MS, useHarcamalar } from '@/features/harcama/sorgular';
import { useTaslakKesinlestir } from '@/features/yol/sorgular';
import { t } from '@/i18n';

import { TaslakPenceresi } from '../TaslakPenceresi';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
jest.mock('@/features/yol/olay', () => ({ yolOlayiYaz: () => undefined }));

let mockSatirlar: Record<string, unknown>[] = [];
let mockOkuma = 0;
let mockRpc = 0;
let mockCevrimdisi = false;
/** 'asili': ilk okumadan sonraki okumalar hiç dönmez. */
let mockSonrakiOkuma: 'normal' | 'asili' = 'normal';
jest.mock('@/lib/supabase', () => {
  const gecikme = () => new Promise((coz) => setTimeout(coz, 20));
  const zincir = (): Record<string, unknown> => {
    const z: Record<string, unknown> = {
      select: () => z,
      eq: () => z,
      order: () => z,
      then: (coz: (v: unknown) => unknown, red: (e: unknown) => unknown) => {
        mockOkuma += 1;
        const kopya = mockSatirlar.map((r) => ({ ...r }));
        if (mockOkuma > 1 && mockSonrakiOkuma === 'asili') return new Promise(() => undefined);
        return gecikme().then(() => ({ data: kopya, error: null })).then(coz, red);
      },
    };
    return z;
  };
  return {
    supabase: {
      from: () => zincir(),
      rpc: async (ad: string, a: Record<string, unknown>) => {
        mockRpc += 1;
        // Çevrimdışı: istek ağa çıkar ve düşer (fetch hatası supabase-js'te error olarak döner).
        if (mockCevrimdisi) return { data: null, error: { message: 'TypeError: Network request failed' } };
        if (ad !== 'harcama_kesinlestir') return { data: null, error: null };
        const tl = a.p_tl_kurus as number;
        mockSatirlar = mockSatirlar.map((r) =>
          r.id === a.p_id ? { ...r, taslak: false, tl_kurus: tl, tutar_kurus: tl, harcama_paylari: [{ user_id: 'ben', pay_kurus: tl / 2 }, { user_id: 'ayse', pay_kurus: tl / 2 }] } : r,
        );
        return { data: null, error: null };
      },
      functions: { invoke: async () => ({ data: null, error: { message: 'beklenmiyor' } }) },
      storage: { from: () => ({ createSignedUrl: async () => ({ data: null, error: { message: 'yok' } }) }) },
      channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
      removeChannel: () => undefined,
    },
  };
});

const taslak: Harcama = {
  id: 'h1',
  trip_id: 's1',
  aciklama: 'Benzin',
  tutar_kurus: 50000,
  para_birimi: 'TRY',
  tl_kurus: 50000,
  kategori: 'ulasim' as Harcama['kategori'],
  odeyen_id: 'ben',
  stop_id: null,
  fis_yolu: null,
  olusturan: 'ben',
  created_at: '2026-12-10T10:00:00Z',
  updated_at: '2026-12-10T10:00:00Z',
  taslak: true,
  harcama_paylari: [
    { user_id: 'ben', pay_kurus: 25000 },
    { user_id: 'ayse', pay_kurus: 25000 },
  ] as Harcama['harcama_paylari'],
};
const kisiler = { ad: (id: string) => (id === 'ben' ? 'Ece' : 'Ayşe') } as unknown as Parameters<typeof TaslakPenceresi>[0]['k'];

/** Ekrandaki "Senin durumun" ve Toplam ile aynı hesap (harcama sekmesi: harcamaOzeti). */
const ozet = (harcamalar: Harcama[] | undefined) => {
  const o = harcamaOzeti({ harcamalar: harcamalar ?? [], odesmeler: [], benId: 'ben', bugun: '2026-12-10', gununTarihi: (iso) => iso.slice(0, 10) });
  return { toplam: o.toplam, benimNet: o.benimNet };
};

let qc: QueryClient | null = null;
afterEach(() => {
  qc?.clear();
  onlineManager.setOnline(true);
  jest.useRealTimers();
});

function hazirla() {
  mockSatirlar = [{ ...taslak }];
  mockOkuma = 0;
  mockRpc = 0;
  mockCevrimdisi = false;
  mockSonrakiOkuma = 'normal';
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  const istemci = qc;
  return function Sarmal({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={istemci}>{children}</QueryClientProvider>;
  };
}

/** Harcama sekmesi gibi listeyi izleyen gözlemci + taslak penceresi. */
function Ekran(p: { harcama: Harcama | null; onKapat: () => void; onBildirim: (m: string) => void }) {
  useHarcamalar('s1');
  return <TaslakPenceresi harcama={p.harcama} seyahatId="s1" benId="ben" k={kisiler} onKapat={p.onKapat} onBildirim={p.onBildirim} />;
}

describe('#1496 KK1 taslak kesinleşince bildirim yeni liste ile', () => {
  it('"Harcama kesinleşti" çıktığında Toplam ve "Senin durumun" yeni değerde; pencere ondan sonra kapanır', async () => {
    const sarmal = hazirla();
    let bildirimAnindaki: { toplam: number; benimNet: number } | null = null;
    let kapanmaAnindaki: { toplam: number; benimNet: number } | null = null;
    const onBildirim = jest.fn((m: string) => {
      if (m === t('harcama.taslak.kesinlesti')) bildirimAnindaki = ozet(qc!.getQueryData<Harcama[]>(['harcamalar', 's1']));
    });
    const onKapat = jest.fn(() => {
      kapanmaAnindaki = ozet(qc!.getQueryData<Harcama[]>(['harcamalar', 's1']));
    });
    const r = render(<Ekran harcama={taslak} onKapat={onKapat} onBildirim={onBildirim} />, { wrapper: sarmal });
    await waitFor(() => expect(mockOkuma).toBe(1));
    await waitFor(() => expect(ozet(qc!.getQueryData<Harcama[]>(['harcamalar', 's1']))).toEqual({ toplam: 0, benimNet: 0 }));

    fireEvent.changeText(r.getByLabelText(t('harcama.taslak.tutar')), '600');
    fireEvent.press(r.getByText(t('harcama.taslak.kesinlestir')));
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.taslak.kesinlesti')));
    expect(bildirimAnindaki).toEqual({ toplam: 60000, benimNet: 30000 });
    expect(kapanmaAnindaki).toEqual({ toplam: 60000, benimNet: 30000 });
    expect(onKapat).toHaveBeenCalledTimes(1);
    expect(mockRpc).toBe(1);
    expect(mockOkuma).toBe(2); // ilk yükleme + kesinleştirmeden sonra bir yeniden çekme (hatasız yolda çift çekme yok)
  });

  it('kesinleştirme sürerken pencere kapanırsa bildirim yine çıkar, kapanmış pencere yeniden kapatılmaz', async () => {
    const sarmal = hazirla();
    const onBildirim = jest.fn();
    const onKapat = jest.fn();
    const r = render(<Ekran harcama={taslak} onKapat={onKapat} onBildirim={onBildirim} />, { wrapper: sarmal });
    await waitFor(() => expect(mockOkuma).toBe(1));
    fireEvent.press(r.getByText(t('harcama.taslak.kesinlestir')));
    r.rerender(<Ekran harcama={null} onKapat={onKapat} onBildirim={onBildirim} />);
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.taslak.kesinlesti')));
    expect(onKapat).not.toHaveBeenCalled();
  });

  it('liste yeniden çekmesi asılı kalsa da kesinleştirme en çok ~3 sn sonra başarıyla biter', async () => {
    jest.useFakeTimers();
    const sarmal = hazirla();
    const { result } = renderHook(() => ({ liste: useHarcamalar('s1'), kes: useTaslakKesinlestir('s1') }), { wrapper: sarmal });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(50);
    });
    expect(result.current.liste.isSuccess).toBe(true);
    mockSonrakiOkuma = 'asili';
    let bildirim = 0;
    await act(async () => {
      result.current.kes.mutate({ id: 'h1', tl_kurus: 60000 }, { onSuccess: () => (bildirim += 1) });
      await jest.advanceTimersByTimeAsync(LISTE_BEKLEME_MS - 100);
    });
    expect(bildirim).toBe(0);
    expect(result.current.kes.isPending).toBe(true);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(200);
    });
    expect(bildirim).toBe(1);
    expect(result.current.kes.isSuccess).toBe(true);
  });
});

describe('#1496 KK3 çevrimdışı kesinleştirme', () => {
  it('çevrimdışıyken süresiz dönmez: "Kesinleştirilemedi" çıkar, Kesinleştir yeniden etkin', async () => {
    const sarmal = hazirla();
    const onBildirim = jest.fn();
    const onKapat = jest.fn();
    const r = render(<Ekran harcama={taslak} onKapat={onKapat} onBildirim={onBildirim} />, { wrapper: sarmal });
    await waitFor(() => expect(mockOkuma).toBe(1));
    act(() => onlineManager.setOnline(false));
    mockCevrimdisi = true;
    fireEvent.press(r.getByText(t('harcama.taslak.kesinlestir')));
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.taslak.kesinlesmedi')));
    expect(mockRpc).toBe(1);
    expect(onKapat).not.toHaveBeenCalled();
    await waitFor(() => expect(r.getByRole('button', { name: t('harcama.taslak.kesinlestir') })).toBeEnabled());
  });
});
