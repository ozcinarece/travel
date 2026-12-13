// #1496 KK2: Kaydet'e aynı karede iki dokunuş (isPending çizilmeden) tek kayıt başlatır. KK3: çevrimdışıyken kayıt duraklayıp
// süresiz dönmez; mevcut "Kaydedilemedi" çıkar ve Kaydet yeniden etkin. Supabase sahte; harcama_kaydet elle çözülür. Google yok.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { t } from '@/i18n';
import type { Uye } from '@/lib/tipler';

import { HarcamaFormu } from '../HarcamaFormu';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => ({}),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));

type RpcSonucu = { data: unknown; error: { message: string } | null };
let mockKaydetCagrisi = 0;
let mockKaydetCoz: ((s: RpcSonucu) => void) | null = null;
let mockCevrimdisi = false;
jest.mock('@/lib/supabase', () => {
  const zincir = (): Record<string, unknown> => {
    const z: Record<string, unknown> = new Proxy(
      {},
      {
        get: (_h, ad) => (ad === 'then' ? (coz: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(coz) : () => z),
      },
    );
    return z;
  };
  return {
    supabase: {
      from: () => zincir(),
      rpc: (ad: string) => {
        if (ad !== 'harcama_kaydet') return Promise.resolve({ data: [], error: null });
        mockKaydetCagrisi += 1;
        // Çevrimdışı: istek ağa çıkar ve düşer (fetch hatası supabase-js'te error olarak döner).
        if (mockCevrimdisi) return Promise.resolve({ data: null, error: { message: 'TypeError: Network request failed' } });
        return new Promise<RpcSonucu>((coz) => {
          mockKaydetCoz = coz;
        });
      },
      functions: { invoke: async () => ({ data: null, error: { message: 'beklenmiyor' } }) },
      storage: { from: () => ({ createSignedUrl: async () => ({ data: null, error: { message: 'yok' } }) }) },
      channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
      removeChannel: () => undefined,
    },
  };
});

const uye = (user_id: string, display_name: string, role: Uye['role']): Uye => ({ trip_id: 't1', user_id, guest: false, display_name, role, joined_at: '2026-12-01T10:00:00Z' });
const uyeler = [uye('ben', 'Ece', 'owner'), uye('ayse', 'Ayşe', 'member')];
const seyahat = { id: 't1', country_code: 'TR', city_label: 'Bolu', lat: 40.73, lng: 31.6 };

let qc: QueryClient | null = null;
afterEach(() => {
  qc?.clear();
  onlineManager.setOnline(true);
  mockKaydetCagrisi = 0;
  mockKaydetCoz = null;
  mockCevrimdisi = false;
});

async function formuAc() {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  const istemci = qc;
  const sarmal = ({ children }: { children: ReactNode }) => <QueryClientProvider client={istemci}>{children}</QueryClientProvider>;
  const onKapat = jest.fn();
  const onBildirim = jest.fn();
  const r = render(<HarcamaFormu acik onKapat={onKapat} seyahat={seyahat} uyeler={uyeler} onBildirim={onBildirim} />, { wrapper: sarmal });
  await waitFor(() => r.getByLabelText('Tutar'));
  fireEvent.changeText(r.getByLabelText('Tutar'), '250');
  return { r, onKapat, onBildirim };
}

const kaydetDugmesi = (r: Awaited<ReturnType<typeof formuAc>>['r']) => r.getByText(t('harcama.form.kaydet'));

describe('#1496 KK2 Kaydet çift dokunuş', () => {
  it('aynı karede iki basış (isPending çizilmeden) → harcama_kaydet bir kez', async () => {
    const { r, onBildirim, onKapat } = await formuAc();
    const dugme = kaydetDugmesi(r);
    act(() => {
      fireEvent.press(dugme);
      fireEvent.press(dugme);
    });
    await waitFor(() => expect(mockKaydetCoz).not.toBeNull());
    expect(mockKaydetCagrisi).toBe(1);
    await act(async () => {
      mockKaydetCoz!({ data: 'yeni', error: null });
    });
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.form.eklendi')));
    expect(onBildirim).toHaveBeenCalledTimes(1);
    expect(onKapat).toHaveBeenCalledTimes(1);
    expect(mockKaydetCagrisi).toBe(1);
  });

  it('kayıt hatayla bitince Kaydet yeniden basılabilir (koruma serbest kalır)', async () => {
    const { r } = await formuAc();
    fireEvent.press(kaydetDugmesi(r));
    await waitFor(() => expect(mockKaydetCoz).not.toBeNull());
    await act(async () => {
      mockKaydetCoz!({ data: null, error: { message: 'sunucu' } });
    });
    await waitFor(() => r.getByText(t('harcama.form.kaydedilemedi')));
    mockKaydetCoz = null;
    fireEvent.press(kaydetDugmesi(r));
    await waitFor(() => expect(mockKaydetCoz).not.toBeNull());
    expect(mockKaydetCagrisi).toBe(2);
  });
});

describe('#1496 KK3 çevrimdışı kayıt', () => {
  it('çevrimdışıyken süresiz dönmez: "Kaydedilemedi" çıkar, Kaydet yeniden etkin', async () => {
    const { r, onBildirim, onKapat } = await formuAc();
    act(() => onlineManager.setOnline(false));
    mockCevrimdisi = true;
    fireEvent.press(kaydetDugmesi(r));
    await waitFor(() => r.getByText(t('harcama.form.kaydedilemedi')));
    expect(mockKaydetCagrisi).toBe(1);
    expect(onBildirim).not.toHaveBeenCalled();
    expect(onKapat).not.toHaveBeenCalled();
    // Döner gösterge yerine "Kaydet" yazısı; düğme (atası) etkin, yeniden denenebilir.
    await waitFor(() => expect(kaydetDugmesi(r)).toBeEnabled());
    mockCevrimdisi = false;
    fireEvent.press(kaydetDugmesi(r));
    await waitFor(() => expect(mockKaydetCagrisi).toBe(2));
  });
});
