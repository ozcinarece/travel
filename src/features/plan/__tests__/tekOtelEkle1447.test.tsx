// #1447 KK1: otel yokken Plan gün haritasında tek "Otel ekle": haritanın üstündeki şerit (eski `OtelSeridi`) kalktı, tek giriş
// listedeki başlangıç satırı ("Başlangıç: otel yok · + Otel ekle"). Düzen listemGun539.test.tsx ile aynı.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { t } from '@/i18n';
import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import { hafifOnbellek } from '@/features/yerler/api';
import { tarihEkle } from '@/lib/takvim';
import { yerelTarih } from '@/lib/zaman';
import { sahteSifirla, type Tablolar } from '@/testYardim/sahteSupabase';

import ProgramEkrani from '../../../app/seyahat/[id]/(sekmeler)/program';

let mockParametreler: Record<string, string> = {};
jest.mock('@/lib/supabase', () => jest.requireActual('@/testYardim/sahteSupabase'));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/features/davet/paylas', () => ({
  useDavetPaylas: () => ({ paylas: async () => undefined, onayAcik: false, onayKapat: () => undefined, onayla: async () => undefined }),
}));
jest.mock('react-native-maps', () => ({ __esModule: true, default: () => null, Marker: () => null, Polyline: () => null, Circle: () => null, PROVIDER_GOOGLE: 'google' }));
// Harita: yalnız "haritaya dokun" (açılışta öne gelen durak kartını kapatır, alt sayfa yeniden görünür).
jest.mock('@/components/harita/Harita', () => {
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Harita: ({ onHaritaBas }: { onHaritaBas?: () => void }) => <Pressable testID="harita-bas" onPress={onHaritaBas} /> };
});
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
let mockIzin = 'yok';
jest.mock('@/features/konum/useKonum', () => ({ useKonum: () => ({ konum: null, izin: mockIzin }), yakinDurakId: () => null }));
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), push: jest.fn(), replace: jest.fn(), back: jest.fn(), setParams: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => mockParametreler,
  useGlobalSearchParams: () => ({}),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(() => cb(), [cb]),
  useNavigation: () => ({ addListener: () => () => undefined, isFocused: () => true, getState: () => ({ index: 0, routes: [{ name: 'program' }] }) }),
}));

const IST = 'Europe/Istanbul';
const mekan = (id: string, place_id: string, primary_type: string) => ({
  id,
  trip_id: 't1',
  place_id,
  primary_type,
  lat: 39.77 + id.length * 0.001,
  lng: 30.52,
  google_fetched_at: '',
  default_minutes: 60,
  added_by: 'ben',
  note: null,
  created_at: `2026-10-0${id.length}T00:00:00Z`,
});
const durak = (id: string, day_id: string, place_ref: string, order_key: string) => ({
  id,
  trip_id: 't1',
  day_id,
  place_ref,
  order_key,
  minutes: 60,
  arrived_at: null,
  arrived_by: null,
  completed_at: null,
  completed_by: null,
  auto_completed: false,
  skipped: false,
});

/** 3 gün (12 gün sonra): 1. günde müze, 2. günde park; kafe güne konmamış (Listem'de bekliyor). */
function fikstur(baslangic: string, bosIkinciGun = false): Tablolar {
  return {
    trips: [
      {
        id: 't1',
        name: 'Eskişehir Gezisi',
        city_label: 'Eskişehir',
        country_code: 'TR',
        lat: 39.7767,
        lng: 30.5206,
        tz: IST,
        start_date: baslangic,
        end_date: tarihEkle(baslangic, 2),
        hotel_place_id: null,
        hotel_lat: null,
        hotel_lng: null,
        hotel_label: null,
        day_start: '09:00:00',
        day_end: '20:00:00',
        invite_token: 'davet123',
      },
    ],
    days: [1, 2, 3].map((i) => ({ id: `g${i}`, trip_id: 't1', index: i, date: tarihEkle(baslangic, i - 1), start_time: '09:30:00', end_time: null, order_manual: true, start_stay_id: null, end_stay_id: null })),
    places: [mekan('m1', 'ChIJ-db-1', 'museum'), mekan('m22', 'ChIJ-google-2', 'park'), mekan('m333', 'ChIJ-google-3', 'cafe')],
    stops: bosIkinciGun ? [durak('d1', 'g1', 'm1', 'a0'), durak('d2', 'g1', 'm22', 'a1')] : [durak('d1', 'g1', 'm1', 'a0'), durak('d2', 'g2', 'm22', 'a0')],
    stays: [],
    members: [{ trip_id: 't1', user_id: 'ben', guest: false, display_name: 'Ece', role: 'owner', joined_at: '2026-10-01T00:00:00Z' }],
    profiles: [],
    oylar: [],
    bacak_modlari: [],
    sehirler: [],
    yerler: [],
  };
}

const eskiFetch = globalThis.fetch;
const acik: { unmount: () => void; qc: QueryClient }[] = [];
beforeEach(() => {
  globalThis.fetch = (async () => {
    throw new Error('ağ isteği beklenmiyordu');
  }) as unknown as typeof fetch;
  hafifOnbellek.temizle();
});
afterEach(async () => {
  while (acik.length) {
    const r = acik.pop()!;
    r.unmount();
    // Haritadaki (sahte) rota sorguları yolda kalabilir; durdurulmazsa bitince gc zamanlayıcısı jest'i açık tutar.
    await r.qc.cancelQueries();
    r.qc.clear();
  }
  globalThis.fetch = eskiFetch;
  mockParametreler = {};
  mockIzin = 'yok';
});

function ciz() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const sarmal = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <SeyahatIdSaglayici id="t1">{children}</SeyahatIdSaglayici>
    </QueryClientProvider>
  );
  const r = render(<ProgramEkrani />, { wrapper: sarmal });
  acik.push({ unmount: r.unmount, qc });
  return { ...r, qc };
}
const bas = () => tarihEkle(yerelTarih(new Date(), IST), 12);

/** Harita ekranı ölçülünce alt sayfa çizilir; açılışta öne gelen durak kartı haritaya dokunarak kapanır; "Çizelgeyi aç" ile yarı açılır. */
async function paneliAc(r: ReturnType<typeof ciz>) {
  fireEvent.press(await r.findByTestId('harita-bas'));
  for (const n of r.UNSAFE_root.findAll((x) => typeof x.props.onLayout === 'function')) {
    fireEvent(n, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } } });
  }
  await waitFor(() => expect(r.getAllByRole('button', { name: t('program.paneliAc') }).length).toBeGreaterThan(0));
  fireEvent.press(r.getAllByRole('button', { name: t('program.paneliAc') })[0]);
}

describe('#1447 KK1: otelsiz günde tek "Otel ekle"', () => {
  it('otel yok: ekranda tek "Otel ekle" (listedeki başlangıç satırı)', async () => {
    sahteSifirla(fikstur(bas()), {});
    mockParametreler = { gun: '1', harita: '1' };
    const r = ciz();
    await paneliAc(r);
    await waitFor(() => r.getByText(t('gunOteli.baslangicYok')));
    // #1511 KK4: giriş metinle değil kimlikle sayılır (metin değişse de test anlamını korur).
    expect(r.getAllByTestId('otelEkle')).toHaveLength(1);
    expect(within(r.getByTestId('otelEkle')).getByText(t('gunOteli.ekle'))).toBeTruthy();
  });
});

describe('#1447 KK3: boş günde de yatay 16', () => {
  it('durağı olmayan gün: başlangıç satırı, boş gün metni ve "Listende bekliyor" soldan ve sağdan 16 pt', async () => {
    sahteSifirla(fikstur(bas(), true), {});
    mockParametreler = { gun: '3', harita: '1' };
    const r = ciz();
    await paneliAc(r);
    const govde = await r.findByTestId('bosGunGovdesi');
    const stil = StyleSheet.flatten(govde.props.style);
    expect(stil.paddingHorizontal).toBe(16);
    expect(stil.paddingLeft ?? 16).toBe(16);
    expect(stil.paddingRight ?? 16).toBe(16);
    // Üç parça da bu kabın içinde.
    expect(within(govde).getByText(t('gunOteli.baslangicYok'))).toBeTruthy();
    expect(within(govde).getByText(/henüz durak yok$/)).toBeTruthy();
    expect(within(govde).getByTestId('listemBekliyor')).toBeTruthy();
  });
});

describe('#1511 KK1: panel üstündeki satırlar listeyle aynı yatay 16', () => {
  const yatay = (el: { props: Record<string, unknown> }) => {
    const stil = StyleSheet.flatten(el.props.style as never) as { paddingHorizontal?: number; paddingLeft?: number; paddingRight?: number };
    return [stil.paddingLeft ?? stil.paddingHorizontal, stil.paddingRight ?? stil.paddingHorizontal];
  };
  it('harita uyarısı satırı (yürüyüş süreleri alınamadı) soldan ve sağdan 16 pt', async () => {
    // İki duraklı gün: ağ isteği düşer (beforeEach), matris hatası uyarısı çıkar.
    sahteSifirla(fikstur(bas(), true), {});
    mockParametreler = { gun: '1', harita: '1' };
    const r = ciz();
    await paneliAc(r);
    const uyari = await r.findByTestId('harita-uyari-satiri');
    expect(yatay(uyari)).toEqual([16, 16]);
  });
  it('konum izni uyarısı (bugün, izin reddedildi) soldan ve sağdan 16 pt', async () => {
    mockIzin = 'reddedildi';
    sahteSifirla(fikstur(yerelTarih(new Date(), IST)), {});
    mockParametreler = { gun: '1', harita: '1' };
    const r = ciz();
    await paneliAc(r);
    const izin = await r.findByTestId('konumIzniSatiri');
    expect(yatay(izin)).toEqual([16, 16]);
  });
});
