// #1494 inceleme: Kaydet sürerken form kapanırsa (X, arka plan, sürükleme, Android geri) FormIcerigi unmount olur. Kayıt
// sonra başarıyla biterse kaydedilen harcamanın fişi silinmemeli ve "Harcama eklendi" yine çıkmalı. Kayıt başarısızsa
// eski davranış: bu açılışta yüklenen fiş temizlenir. Supabase sahte; harcama_kaydet elle çözülür. Google yok.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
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

const mockFisSil = jest.fn(async (_yol: string) => undefined);
jest.mock('@/features/harcama/sorgular', () => ({
  ...jest.requireActual<object>('@/features/harcama/sorgular'),
  fisSecVeYukle: async () => 't1/fis.jpg',
  fisSil: (yol: string) => mockFisSil(yol),
}));

type RpcSonucu = { data: unknown; error: { message: string } | null };
let mockKaydetCoz: ((s: RpcSonucu) => void) | null = null;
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
      rpc: (ad: string) =>
        ad === 'harcama_kaydet'
          ? new Promise<RpcSonucu>((coz) => {
              mockKaydetCoz = coz;
            })
          : Promise.resolve({ data: [], error: null }),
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
  mockFisSil.mockClear();
  mockKaydetCoz = null;
});

async function kaydetVeKapat() {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  const istemci = qc;
  const sarmal = ({ children }: { children: ReactNode }) => <QueryClientProvider client={istemci}>{children}</QueryClientProvider>;
  const onKapat = jest.fn();
  const onBildirim = jest.fn();
  const ciz = (acik: boolean) => <HarcamaFormu acik={acik} onKapat={onKapat} seyahat={seyahat} uyeler={uyeler} onBildirim={onBildirim} />;
  const r = render(ciz(true), { wrapper: sarmal });
  await waitFor(() => r.getByLabelText('Tutar'));
  fireEvent.changeText(r.getByLabelText('Tutar'), '250');
  fireEvent.press(r.getByLabelText(t('harcama.form.fisEkle')));
  await waitFor(() => r.getByLabelText(t('harcama.form.fisDegistir')));
  fireEvent.press(r.getByText('Kaydet'));
  await waitFor(() => expect(mockKaydetCoz).not.toBeNull());
  // Kayıt sürerken form kapatılır: içerik unmount.
  r.rerender(ciz(false));
  await waitFor(() => expect(r.queryByLabelText('Tutar')).toBeNull());
  return { r, onKapat, onBildirim };
}

describe('#1494 Kaydet sürerken form kapanınca', () => {
  it('kayıt başarılı biterse kaydedilen harcamanın fişi silinmez ve "Harcama eklendi" yine çıkar', async () => {
    const { onBildirim, onKapat } = await kaydetVeKapat();
    await act(async () => {
      mockKaydetCoz!({ data: 'yeni', error: null });
    });
    await waitFor(() => expect(onBildirim).toHaveBeenCalledWith(t('harcama.form.eklendi')));
    await act(async () => {
      await new Promise((c) => setTimeout(c, 20));
    });
    expect(mockFisSil).not.toHaveBeenCalledWith('t1/fis.jpg');
    // Kapanmış formu yeniden kapatmaya çalışmaz (araya açılan yeni formu kapatmasın).
    expect(onKapat).not.toHaveBeenCalled();
  });

  it('kayıt başarısızsa bu açılışta yüklenen fiş temizlenir; bildirim yok', async () => {
    const { onBildirim } = await kaydetVeKapat();
    await act(async () => {
      mockKaydetCoz!({ data: null, error: { message: 'ağ yok' } });
    });
    await waitFor(() => expect(mockFisSil).toHaveBeenCalledWith('t1/fis.jpg'));
    expect(onBildirim).not.toHaveBeenCalled();
  });
});
