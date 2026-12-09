// #1273 KK2: Listem satırında il listesinden (#401) eklenen yerin türü listedeki kategoriden ("Tarih · 1 sa"); tipi boş olduğu
// için "Mekan" yazıyordu. Google'a istek yok (il listesi kendi veritabanımız).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import { hafifOnbellek } from '@/features/yerler/api';
import { sahte, sahteSifirla } from '@/testYardim/sahteSupabase';

import ListemEkrani from '../../../app/seyahat/[id]/listem';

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
const mekan = (id: string, place_id: string, primary_type: string | null) => ({
  id,
  trip_id: 't1',
  place_id,
  primary_type,
  lat: 40.73,
  lng: 31.6,
  google_fetched_at: '',
  default_minutes: 60,
  added_by: 'ben',
  note: null,
  created_at: '2026-10-01T00:00:00Z',
});
beforeEach(() => {
  globalThis.fetch = (async () => {
    throw new Error('ağ isteği beklenmiyordu');
  }) as unknown as typeof fetch;
  hafifOnbellek.temizle();
  sahteSifirla({
    trips: [{ id: 't1', name: 'Gezi', city_label: 'Bolu', country_code: 'TR', lat: null, lng: null, tz: 'Europe/Istanbul', start_date: null, end_date: null, day_start: '09:00:00', day_end: '20:00:00', invite_token: 'd' }],
    days: [{ id: 'g1', trip_id: 't1', index: 1, date: null, start_time: '09:30:00', end_time: null, order_manual: true, start_stay_id: null, end_stay_id: null }],
    // İl listesinden eklenen yer: tipi boş. İkincisi listede yok: tipinin etiketi.
    places: [mekan('m1', 'ChIJ-il-1273', null), mekan('m2', 'ChIJ-muze-1273', 'museum')],
    il_oneriler: [
      { id: 'i1', sira: 1, ad: 'Mudurnu Yıldırım Bayezid Camii', kategori: 'tarih', ilce: 'Mudurnu', merkeze_km: 45, neden: null, place_id: 'ChIJ-il-1273', primary_type: null, lat: 40.47, lng: 31.2 },
    ],
    sehirler: [],
    stops: [],
    stays: [],
    members: [{ trip_id: 't1', user_id: 'ben', guest: false, display_name: 'Ece', role: 'owner', joined_at: '2026-10-01T00:00:00Z' }],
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

describe('#1273 KK2: Listem durak türü', () => {
  it('il listesindeki yer listedeki kategoriyle ("Tarih · 1 sa"), listede olmayan tipinin etiketiyle; "Mekan" yok', async () => {
    ciz();
    expect(await screen.findByText(/^Tarih · /)).toBeTruthy();
    expect(screen.getByText(/^Müze · /)).toBeTruthy();
    expect(screen.queryByText(/^Mekan · /)).toBeNull();
    expect(sahte.tablo).toContain('il_oneriler');
    expect(sahte.invoke.filter((ad) => ad !== 'places-light')).toEqual([]);
  });
});
