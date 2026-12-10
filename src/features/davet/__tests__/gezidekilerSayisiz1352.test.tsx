// #1352 KK1–KK3: grup penceresini açan yüz düğmesi, üye sayısı henüz yokken (yükleniyor ya da hata) ekran okuyucuya yalnız
// "Gezidekiler" der; "Gezidekiler, 0 kişi" yanlış bilgiydi. Sayı gelince "Gezidekiler, {n} kişi". Listem ekranı gerçek
// kancalarla çizilir; yalnız `useUyeler` "yükleniyor" haline alınabilir.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { t } from '@/i18n';
import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import { hafifOnbellek } from '@/features/yerler/api';
import { sahteSifirla } from '@/testYardim/sahteSupabase';

import ListemEkrani from '../../../app/seyahat/[id]/listem';
import { gezidekilerEtiketi } from '../gezidekiler';

let mockUyelerYukleniyor = false;
jest.mock('@/features/mekanlar/sorgular', () => {
  const gercek = jest.requireActual<typeof import('@/features/mekanlar/sorgular')>('@/features/mekanlar/sorgular');
  return {
    ...gercek,
    useUyeler: (...a: Parameters<typeof gercek.useUyeler>) => (mockUyelerYukleniyor ? { data: undefined, isPending: true } : gercek.useUyeler(...a)),
  };
});
jest.mock('@/lib/supabase', () => jest.requireActual('@/testYardim/sahteSupabase'));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), push: jest.fn(), replace: jest.fn(), back: jest.fn(), setParams: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => ({}),
  useGlobalSearchParams: () => ({}),
  useFocusEffect: () => undefined,
}));
jest.mock('react-native-maps', () => ({ __esModule: true, default: () => null, Marker: () => null, Polyline: () => null, Circle: () => null, PROVIDER_GOOGLE: 'google' }));
jest.mock('@/components/mekan/MekanPaneli', () => ({ MekanPaneli: () => null }));

const eskiFetch = globalThis.fetch;
const acik: { unmount: () => void; qc: QueryClient }[] = [];
const uye = (user_id: string, display_name: string, joined_at: string) => ({ trip_id: 't1', user_id, guest: false, display_name, role: 'member', joined_at });

beforeEach(() => {
  mockUyelerYukleniyor = false;
  globalThis.fetch = (async () => {
    throw new Error('ağ isteği beklenmiyordu');
  }) as unknown as typeof fetch;
  hafifOnbellek.temizle();
  sahteSifirla({
    trips: [{ id: 't1', name: 'Gezi', city_label: 'Bolu', country_code: 'TR', lat: null, lng: null, tz: 'Europe/Istanbul', start_date: null, end_date: null, day_start: '09:00:00', day_end: '20:00:00', invite_token: 'd' }],
    days: [{ id: 'g1', trip_id: 't1', index: 1, date: null, start_time: '09:30:00', end_time: null, order_manual: true, start_stay_id: null, end_stay_id: null }],
    places: [],
    il_oneriler: [],
    sehirler: [],
    stops: [],
    stays: [],
    members: [uye('ben', 'Ece', '2026-10-01T00:00:00Z'), uye('ayse', 'Ayşe', '2026-10-02T00:00:00Z'), uye('mert', 'Mert', '2026-10-03T00:00:00Z')],
    profiles: [],
    oylar: [],
    bacak_modlari: [],
  });
});
afterEach(async () => {
  while (acik.length) {
    const r = acik.pop()!;
    r.unmount();
    await r.qc.cancelQueries();
    r.qc.clear();
  }
  globalThis.fetch = eskiFetch;
});

function ciz() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const sarmal = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <SeyahatIdSaglayici id="t1">{children}</SeyahatIdSaglayici>
    </QueryClientProvider>
  );
  const r = render(<ListemEkrani />, { wrapper: sarmal });
  acik.push({ unmount: r.unmount, qc });
}

describe('#1352 KK1 etiket yardımcısı', () => {
  it('sayı yokken (yükleniyor, hata) ya da 0 iken yalnız "Gezidekiler"; sayı gelince "Gezidekiler, {n} kişi"', () => {
    expect(t('seyahatV7.seyahattekilerSayisiz')).toBe('Gezidekiler');
    expect(gezidekilerEtiketi(undefined)).toBe('Gezidekiler');
    expect(gezidekilerEtiketi(0)).toBe('Gezidekiler');
    expect(gezidekilerEtiketi(1)).toBe('Gezidekiler, 1 kişi');
    expect(gezidekilerEtiketi(3)).toBe('Gezidekiler, 3 kişi');
  });
});

describe('#1352 KK3 Listem yüz düğmesi', () => {
  it('üyeler yüklenirken düğme "Gezidekiler" der, "0 kişi" demez', async () => {
    mockUyelerYukleniyor = true;
    ciz();
    expect(await screen.findByLabelText('Gezidekiler')).toBeTruthy();
    expect(screen.queryByLabelText(/^Gezidekiler, \d+ kişi$/)).toBeNull();
  });

  it('3 üyeyle "Gezidekiler, 3 kişi"', async () => {
    ciz();
    expect(await screen.findByLabelText('Gezidekiler, 3 kişi')).toBeTruthy();
    expect(screen.queryByLabelText('Gezidekiler')).toBeNull();
  });
});
