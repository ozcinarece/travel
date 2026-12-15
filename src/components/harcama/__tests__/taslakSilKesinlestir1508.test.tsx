// #1508: taslak penceresinde ters yön ve ekran okuyucu. KK1: silme sürerken Kesinleştir pasif, "Silindi" ile
// "Kesinleştirilemedi" art arda çıkmaz. KK2: onay açıkken kesinleştirme başlarsa onaydaki Sil sessiz kalmaz (tek bildirim).
// KK3: pasif Sil'in ekran okuyucu gerekçesi. KK4: koruma kaldırılınca ilgili test düşer. Supabase sahte (#1502 kalıbı); Google yok.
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
let mockOnayBasligi = '';
let mockOnayGovdesi = '';
let mockOnayCevabi: () => Promise<boolean> = async () => true;
jest.mock('@/lib/onay', () => ({
  onayIste: (baslik: string, govde: string) => {
    mockOnaySay += 1;
    mockOnayBasligi = baslik;
    mockOnayGovdesi = govde;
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
let mockSil = 0;
let mockSilHata = false;
/** Doluysa harcamalar.delete bu söz çözülene dek bekler (silme "sürüyor" hali). */
let mockSilKapisi: Promise<void> | null = null;
jest.mock('@/lib/supabase', () => {
  const gecikme = () => new Promise((coz) => setTimeout(coz, 20));
  const zincir = (): Record<string, unknown> => {
    let silme = false;
    const z: Record<string, unknown> = {
      delete: () => {
        silme = true;
        return z;
      },
      select: () => z,
      eq: () => z,
      order: () => z,
      then: (coz: (v: unknown) => unknown, red: (e: unknown) => unknown) => {
        if (silme) {
          mockSil += 1;
          const kapi = mockSilKapisi ?? Promise.resolve();
          return kapi
            .then(() => {
              if (mockSilHata) return { data: null, error: { message: 'TypeError: Network request failed' } };
              mockSatirlar = [];
              return { data: null, error: null };
            })
            .then(coz, red);
        }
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
  mockSilKapisi = null;
  mockOnaySay = 0;
  mockOnayCevabi = async () => true;
});

function ciz(onBildirim = jest.fn(), onKapat = jest.fn()) {
  mockSatirlar = [{ ...taslak }];
  mockOkuma = 0;
  mockRpc = 0;
  mockSil = 0;
  mockSilHata = false;
  mockSilKapisi = null;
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

/** Silmeyi "sürüyor" halinde tutar; döndürülen işlev bırakır. */
function silKapisiKur() {
  let birak: () => void = () => undefined;
  mockSilKapisi = new Promise<void>((coz) => {
    birak = coz;
  });
  return () => birak();
}

const silDugmesi = (r: ReturnType<typeof render>) => r.getByRole('button', { name: t('harcama.taslak.sil') });
const kesinlestirDugmesi = (r: ReturnType<typeof render>) => r.getByRole('button', { name: t('harcama.taslak.kesinlestir') });

describe('#1508 KK1 silme sürerken Kesinleştir pasif', () => {
  it('Kesinleştir başta etkin, silme sürerken pasif; silme hatayla bitince yeniden etkin', async () => {
    const { r, onBildirim } = ciz();
    expect(kesinlestirDugmesi(r)).toBeEnabled();
    const birak = silKapisiKur();
    mockSilHata = true;
    fireEvent.press(silDugmesi(r));
    await waitFor(() => expect(mockSil).toBe(1));
    await waitFor(() => expect(kesinlestirDugmesi(r)).toBeDisabled());
    expect(kesinlestirDugmesi(r).props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    expect(kesinlestirDugmesi(r).props.accessibilityHint).toBe(t('harcama.taslak.kesinlestirPasif'));
    await act(async () => birak());
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.taslak.silinemedi')));
    await waitFor(() => expect(kesinlestirDugmesi(r)).toBeEnabled());
    expect(kesinlestirDugmesi(r).props.accessibilityHint).toBeUndefined();
  });

  it('Sil onaylandığı karede basılan Kesinleştir RPC çağırmaz; "Silindi" ile "Kesinleştirilemedi" art arda çıkmaz', async () => {
    const { r, onBildirim } = ciz();
    const birak = silKapisiKur();
    await act(async () => {
      fireEvent.press(silDugmesi(r));
      await Promise.resolve();
      await Promise.resolve();
      fireEvent.press(r.getByText(t('harcama.taslak.kesinlestir')));
    });
    await act(async () => birak());
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.taslak.silindi')));
    expect(mockRpc).toBe(0);
    expect(onBildirim).not.toHaveBeenCalledWith(t('harcama.taslak.kesinlesmedi'));
    expect(onBildirim).toHaveBeenCalledTimes(1);
  });
});

describe('#1508 KK2 onay açıkken kesinleştirme başlarsa Sil sessiz kalmaz', () => {
  it('kesinleştirme sürerken onaydaki Sil: silinmez, tek bildirim "kesinleşti, silinmedi"', async () => {
    const { r, onBildirim, onKapat } = ciz();
    let evet: (v: boolean) => void = () => undefined;
    mockOnayCevabi = () => new Promise<boolean>((coz) => (evet = coz));
    fireEvent.press(silDugmesi(r));
    expect(mockOnaySay).toBe(1);
    const birak = kapiKur();
    fireEvent.press(r.getByText(t('harcama.taslak.kesinlestir')));
    await waitFor(() => expect(mockRpc).toBe(1));
    await act(async () => evet(true));
    await act(async () => birak());
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.taslak.kesinlestiSilinmedi')));
    expect(onBildirim).toHaveBeenCalledTimes(1);
    expect(onKapat).toHaveBeenCalledTimes(1);
    expect(mockSil).toBe(0);
  });

  it('kesinleştirme onay cevaplanmadan bittiyse onaydaki Sil: silinmez, "kesinleştiği için silinmedi" der', async () => {
    const { r, onBildirim } = ciz();
    let evet: (v: boolean) => void = () => undefined;
    mockOnayCevabi = () => new Promise<boolean>((coz) => (evet = coz));
    fireEvent.press(silDugmesi(r));
    fireEvent.press(r.getByText(t('harcama.taslak.kesinlestir')));
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.taslak.kesinlesti')));
    await act(async () => evet(true));
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.taslak.kesinlestigiIcinSilinmedi')));
    expect(mockSil).toBe(0);
    expect(onBildirim).not.toHaveBeenCalledWith(t('harcama.taslak.silindi'));
  });

  it('kesinleştirme sürerken onaydaki Sil, kesinleştirme hatayla biterse: silinmez, tek bildirim ikisini söyler', async () => {
    const { r, onBildirim } = ciz();
    let evet: (v: boolean) => void = () => undefined;
    mockOnayCevabi = () => new Promise<boolean>((coz) => (evet = coz));
    fireEvent.press(silDugmesi(r));
    const birak = kapiKur();
    mockCevrimdisi = true;
    await act(async () => {
      fireEvent.press(r.getByText(t('harcama.taslak.kesinlestir')));
    });
    await waitFor(() => expect(mockRpc).toBe(1));
    await act(async () => evet(true));
    await act(async () => birak());
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.taslak.kesinlesmediSilinmedi')));
    expect(onBildirim).toHaveBeenCalledTimes(1);
    expect(mockSil).toBe(0);
  });

  it('Vazgeç denirse bildirim değişmez: yalnız "Harcama kesinleşti"', async () => {
    const { r, onBildirim } = ciz();
    let evet: (v: boolean) => void = () => undefined;
    mockOnayCevabi = () => new Promise<boolean>((coz) => (evet = coz));
    fireEvent.press(silDugmesi(r));
    const birak = kapiKur();
    fireEvent.press(r.getByText(t('harcama.taslak.kesinlestir')));
    await act(async () => evet(false));
    await act(async () => birak());
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.taslak.kesinlesti')));
    expect(onBildirim).toHaveBeenCalledTimes(1);
  });
});

describe('#1508 KK3 pasif Sil ekran okuyucu gerekçesi', () => {
  it('kesinleştirme sürerken Sil ipucu verir, bitince ipucu kalkar', async () => {
    const { r, onBildirim } = ciz();
    expect(silDugmesi(r).props.accessibilityHint).toBeUndefined();
    const birak = kapiKur();
    mockCevrimdisi = true;
    fireEvent.press(r.getByText(t('harcama.taslak.kesinlestir')));
    await waitFor(() => expect(silDugmesi(r)).toBeDisabled());
    expect(silDugmesi(r).props.accessibilityHint).toBe(t('harcama.taslak.silPasif'));
    await act(async () => birak());
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.taslak.kesinlesmedi')));
    await waitFor(() => expect(silDugmesi(r).props.accessibilityHint).toBeUndefined());
  });
});

describe('#1515 KK1 aynı karede iki Sil basışı', () => {
  it('ikisi de onayı geçse de yalnız bir silme başlar, tek "Taslak silindi"', async () => {
    const { r, onBildirim } = ciz();
    const birak = silKapisiKur();
    await act(async () => {
      fireEvent.press(silDugmesi(r));
      fireEvent.press(silDugmesi(r));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockOnaySay).toBe(2);
    expect(mockOnayBasligi).toBe(t('harcama.taslak.silBaslik'));
    // #1522 KK1: gövde de taslağa özel; ortak "Bakiyeler yeniden hesaplanır" değil.
    expect(mockOnayGovdesi).toBe(t('harcama.taslak.silMetin'));
    expect(mockOnayGovdesi).not.toBe(t('harcama.form.silMetin'));
    await act(async () => birak());
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.taslak.silindi')));
    expect(mockSil).toBe(1);
    expect(onBildirim).toHaveBeenCalledTimes(1);
  });
});

describe('#1515 KK2–KK3 bildirim metinleri', () => {
  it('#1522 KK1: Sil onayının gövdesi taslağın bakiyeye girmediğini ve kimin geri alabileceğini söyler', () => {
    expect(t('harcama.taslak.silMetin')).toBe("Taslak bakiyelere girmez. Ekleyen ya da gezinin sahibi Grup penceresindeki Son değişiklikler'den geri alabilir.");
  });

  it('hatalı kesinleştirmede neyin silinmediği yazar', () => {
    expect(t('harcama.taslak.kesinlesmediSilinmedi')).toBe('Kesinleştirilemedi; taslak silinmedi. Tekrar dene.');
  });

  it('kesinleşmeden önceki hal "taslak", kesinleşmiş hal "harcama" diye geçer', () => {
    const oncesi = ['silBaslik', 'silMetin', 'kesinlesmediSilinmedi', 'kesinlestirPasif', 'silPasif', 'silindi', 'silinemedi'] as const;
    const sonrasi = ['kesinlesti', 'kesinlestiSilinmedi', 'kesinlestigiIcinSilinmedi'] as const;
    for (const a of oncesi) {
      const m = t(`harcama.taslak.${a}`).toLocaleLowerCase('tr');
      expect(m).toContain('taslak');
      expect(m).not.toContain('harcama');
    }
    for (const a of sonrasi) {
      const m = t(`harcama.taslak.${a}`).toLocaleLowerCase('tr');
      expect(m).toContain('harcama');
      expect(m).not.toContain('taslak');
    }
  });
});
