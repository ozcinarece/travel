// #332 KK6 (gövde): Listem'de ad yüklenmemişken (places-light düştü, satırda "…") konumu boşalmış mekânın yol tarifine "…"
// gitmez; diğer yol tarifi çağrıları gibi boş ad (`?? ''`, yolTarifiHedefi'nde "-").
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';
import type { ReactNode } from 'react';

import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import { hafifOnbellek } from '@/features/yerler/api';
import { sahteSifirla } from '@/testYardim/sahteSupabase';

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
// Mekan paneli: yalnız yol tarifi düğmesi.
jest.mock('@/components/mekan/MekanPaneli', () => {
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return { MekanPaneli: ({ onYolTarifi }: { onYolTarifi?: () => void }) => <Pressable testID="yol-tarifi" onPress={onYolTarifi} /> };
});

const eskiFetch = globalThis.fetch;
const acik: { unmount: () => void; qc: QueryClient }[] = [];
beforeEach(() => {
  globalThis.fetch = (async () => {
    throw new Error('ağ isteği beklenmiyordu');
  }) as unknown as typeof fetch;
  hafifOnbellek.temizle();
  sahteSifirla({
    trips: [{ id: 't1', name: 'Gezi', city_label: 'Eskişehir', country_code: 'TR', lat: null, lng: null, tz: 'Europe/Istanbul', start_date: null, end_date: null, day_start: '09:00:00', day_end: '20:00:00', invite_token: 'd' }],
    days: [{ id: 'g1', trip_id: 't1', index: 1, date: null, start_time: '09:30:00', end_time: null, order_manual: true, start_stay_id: null, end_stay_id: null }],
    // Konumu 30 günde boşalmış mekân; adı places-light'tan gelemiyor (sahte Edge Function hata verir).
    places: [{ id: 'm1', trip_id: 't1', place_id: 'ChIJ-konumsuz', primary_type: 'museum', lat: null, lng: null, google_fetched_at: '', default_minutes: 60, added_by: 'ben', note: null, created_at: '2026-10-01T00:00:00Z' }],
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

describe('#332 KK6: Listem yol tarifi', () => {
  it('ad yüklenmemişse hedefe "…" değil boş ad ("-") gider', async () => {
    const ac = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    ciz();
    // Satırda yer tutucu "…" görünür; dokununca panel açılır.
    fireEvent.press(await screen.findByText('…'));
    fireEvent.press(await screen.findByTestId('yol-tarifi'));
    expect(ac).toHaveBeenCalledTimes(1);
    const url = ac.mock.calls[0][0] as string;
    expect(url).toContain('destination=-&');
    expect(url).not.toContain(encodeURIComponent('…'));
    expect(url).toContain('destination_place_id=ChIJ-konumsuz');
    ac.mockRestore();
  });
});

describe('#898 KK7: Listem "Sırala" menüsü seçili sıralamayı bildirir', () => {
  it('açık sıralama "seçili"; değişince öteki seçili olur', async () => {
    ciz();
    fireEvent.press(await screen.findByText('Sırala: Plan sırası'));
    // Menü satırı: etiketi yok, metninden okunur (üstteki "Sırala: …" düğmesi ayrı).
    const satir = (ad: string) => screen.getAllByRole('button', { name: ad }).find((b) => b.props.accessibilityLabel === undefined)!;
    expect(satir('Plan sırası').props.accessibilityState).toEqual({ selected: true });
    expect(satir('En çok oy').props.accessibilityState?.selected).toBeFalsy();
    fireEvent.press(satir('En çok oy'));
    fireEvent.press(await screen.findByText('Sırala: En çok oy'));
    expect(satir('En çok oy').props.accessibilityState).toEqual({ selected: true });
    expect(satir('Plan sırası').props.accessibilityState?.selected).toBeFalsy();
  });
});
