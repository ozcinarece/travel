// #1502: taslak penceresinde Kesinleştir'e aynı karede iki basış RPC'yi bir kez çağırır (KK1); kesinleştirme sürerken
// Sil pasif, bitince (başarı ya da hata) eski haline döner (KK2). KK3: koruma kaldırılınca ilgili test düşer.
// Supabase sahte (#1496 testindeki kalıp); Google yok.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { Harcama } from '@/features/harcama/hesap';
import { t } from '@/i18n';

import { TaslakPenceresi } from '../TaslakPenceresi';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/oturum', () => ({
  useOturum: () => ({
    session: { user: { id: 'ben', is_anonymous: false } },
    hazir: true,
    hesapli: true,
  }),
}));
jest.mock('@/features/yol/olay', () => ({ yolOlayiYaz: () => undefined }));
/** Sil onayı: varsayılan hemen "evet"; bir testte elle bırakılır. */
let mockOnaySay = 0;
let mockOnayCevabi: () => Promise<boolean> = async () => true;
jest.mock('@/lib/onay', () => ({
  onayIste: () => {
    mockOnaySay += 1;
    return mockOnayCevabi();
  },
}));

let mockSatirlar: Record<string, unknown>[] = [];
let mockOkuma = 0;
let mockRpc = 0;
let mockCevrimdisi = false;
/** 'asili': ilk okumadan sonraki okumalar hiç dönmez. */
let mockSonrakiOkuma: 'normal' | 'asili' = 'normal';
/** Doluysa harcama_kesinlestir bu söz çözülene dek bekler (kesinleştirme "sürüyor" hali). */
let mockRpcKapisi: Promise<void> | null = null;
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
        return gecikme()
          .then(() => ({ data: kopya, error: null }))
          .then(coz, red);
      },
    };
    return z;
  };
  return {
    supabase: {
      from: () => zincir(),
      rpc: async (ad: string, a: Record<string, unknown>) => {
        mockRpc += 1;
        if (mockRpcKapisi) await mockRpcKapisi;
        // Çevrimdışı: istek ağa çıkar ve düşer (fetch hatası supabase-js'te error olarak döner).
        if (mockCevrimdisi)
          return {
            data: null,
            error: { message: 'TypeError: Network request failed' },
          };
        if (ad !== 'harcama_kesinlestir') return { data: null, error: null };
        const tl = a.p_tl_kurus as number;
        mockSatirlar = mockSatirlar.map((r) =>
          r.id === a.p_id
            ? {
                ...r,
                taslak: false,
                tl_kurus: tl,
                tutar_kurus: tl,
                harcama_paylari: [
                  { user_id: 'ben', pay_kurus: tl / 2 },
                  { user_id: 'ayse', pay_kurus: tl / 2 },
                ],
              }
            : r,
        );
        return { data: null, error: null };
      },
      functions: {
        invoke: async () => ({ data: null, error: { message: 'beklenmiyor' } }),
      },
      storage: {
        from: () => ({
          createSignedUrl: async () => ({
            data: null,
            error: { message: 'yok' },
          }),
        }),
      },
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
const kisiler = {
  ad: (id: string) => (id === 'ben' ? 'Ece' : 'Ayşe'),
} as unknown as Parameters<typeof TaslakPenceresi>[0]['k'];

let qc: QueryClient | null = null;
afterEach(() => {
  qc?.clear();
  mockRpcKapisi = null;
  mockOnaySay = 0;
  mockOnayCevabi = async () => true;
});

function ciz(onBildirim = jest.fn(), onKapat = jest.fn()) {
  mockSatirlar = [{ ...taslak }];
  mockOkuma = 0;
  mockRpc = 0;
  mockCevrimdisi = false;
  mockSonrakiOkuma = 'normal';
  mockRpcKapisi = null;
  qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  const istemci = qc;
  const Sarmal = ({ children }: { children: ReactNode }) => <QueryClientProvider client={istemci}>{children}</QueryClientProvider>;
  const r = render(<TaslakPenceresi harcama={taslak} seyahatId="s1" benId="ben" k={kisiler} onKapat={onKapat} onBildirim={onBildirim} />, { wrapper: Sarmal });
  return { r, onBildirim, onKapat };
}

/** Kesinleştirmeyi "sürüyor" halinde tutar; döndürülen işlev bırakır. */
function kapiKur() {
  let birak: () => void = () => undefined;
  mockRpcKapisi = new Promise<void>((coz) => {
    birak = coz;
  });
  return () => birak();
}

const silDugmesi = (r: ReturnType<typeof render>) => r.getByRole('button', { name: t('harcama.taslak.sil') });

describe('#1502 KK1 Kesinleştir çift dokunuş', () => {
  it('aynı karede iki basışta harcama_kesinlestir bir kez çağrılır', async () => {
    const { r, onBildirim } = ciz();
    const dugme = r.getByText(t('harcama.taslak.kesinlestir'));
    act(() => {
      fireEvent.press(dugme);
      fireEvent.press(dugme);
    });
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.taslak.kesinlesti')));
    expect(mockRpc).toBe(1);
    expect(onBildirim).toHaveBeenCalledTimes(1);
  });

  it('hatadan sonra koruma serbest kalır: yeniden basış RPC çağrısını yineler', async () => {
    const { r, onBildirim } = ciz();
    mockCevrimdisi = true;
    fireEvent.press(r.getByText(t('harcama.taslak.kesinlestir')));
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.taslak.kesinlesmedi')));
    await waitFor(() => expect(r.getByRole('button', { name: t('harcama.taslak.kesinlestir') })).toBeEnabled());
    mockCevrimdisi = false;
    fireEvent.press(r.getByText(t('harcama.taslak.kesinlestir')));
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.taslak.kesinlesti')));
    expect(mockRpc).toBe(2);
  });

  it('başarıdan sonra da koruma serbest kalır (pencere açık kalırsa yeniden basış çağrı yapar)', async () => {
    const { r, onBildirim } = ciz();
    fireEvent.press(r.getByText(t('harcama.taslak.kesinlestir')));
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.taslak.kesinlesti')));
    await waitFor(() => expect(r.getByRole('button', { name: t('harcama.taslak.kesinlestir') })).toBeEnabled());
    fireEvent.press(r.getByText(t('harcama.taslak.kesinlestir')));
    await waitFor(() => expect(mockRpc).toBe(2));
  });
});

describe('#1502 KK2 kesinleştirme sürerken Sil pasif', () => {
  it('Sil başta etkin, kesinleştirme sürerken pasif, başarıyla bitince yeniden etkin', async () => {
    const { r, onBildirim } = ciz();
    expect(silDugmesi(r)).toBeEnabled();
    const birak = kapiKur();
    fireEvent.press(r.getByText(t('harcama.taslak.kesinlestir')));
    await waitFor(() => expect(mockRpc).toBe(1));
    expect(silDugmesi(r)).toBeDisabled();
    expect(silDugmesi(r).props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    await act(async () => birak());
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.taslak.kesinlesti')));
    await waitFor(() => expect(silDugmesi(r)).toBeEnabled());
  });

  it('kesinleştirme hatayla bitince Sil yeniden etkin', async () => {
    const { r, onBildirim } = ciz();
    const birak = kapiKur();
    mockCevrimdisi = true;
    fireEvent.press(r.getByText(t('harcama.taslak.kesinlestir')));
    await waitFor(() => expect(mockRpc).toBe(1));
    expect(silDugmesi(r)).toBeDisabled();
    await act(async () => birak());
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.taslak.kesinlesmedi')));
    await waitFor(() => expect(silDugmesi(r)).toBeEnabled());
  });
});

describe('#1502 KK2 Sil, Kesinleştir ile yarışmaz', () => {
  it('Kesinleştir ile aynı karede basılan Sil onay sormaz, silmez', async () => {
    const { r, onBildirim } = ciz();
    const birak = kapiKur();
    act(() => {
      fireEvent.press(r.getByText(t('harcama.taslak.kesinlestir')));
      fireEvent.press(silDugmesi(r));
    });
    expect(mockOnaySay).toBe(0);
    await act(async () => birak());
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.taslak.kesinlesti')));
    expect(onBildirim).not.toHaveBeenCalledWith(t('harcama.taslak.silindi'));
    expect(onBildirim).not.toHaveBeenCalledWith(t('harcama.taslak.silinemedi'));
  });

  it('Sil onayı açıkken kesinleştirme başlarsa onaydan sonra silinmez', async () => {
    const { r, onBildirim } = ciz();
    let evet: (v: boolean) => void = () => undefined;
    mockOnayCevabi = () => new Promise<boolean>((coz) => (evet = coz));
    fireEvent.press(silDugmesi(r));
    expect(mockOnaySay).toBe(1);
    const birak = kapiKur();
    fireEvent.press(r.getByText(t('harcama.taslak.kesinlestir')));
    await act(async () => evet(true));
    await act(async () => birak());
    // #1508 KK2: yok sayılan Sil kesinleşme bildiriminde söylenir.
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.taslak.kesinlestiSilinmedi')));
    expect(onBildirim).not.toHaveBeenCalledWith(t('harcama.taslak.silindi'));
    expect(onBildirim).not.toHaveBeenCalledWith(t('harcama.taslak.silinemedi'));
  });
});
