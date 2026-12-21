// #1445 KK1: Plan ekranı içerik adını (bizim içeriğimiz, Google adından farklı) gün haritasındaki pine ve alt sayfadaki listeye
// aynı geçirir. program.tsx'teki `icerikAdi` prop'ları silinirse pin Google adını yazar ve bu test düşer.
// Gün hapı prop'u da aynı yoldan sınanır (diğer günün pini). Panel başlığı bileşen düzeyinde panelBaslik1437'de.
// KK2 ekran düzeyinde: içerik adı yalnız boşluksa pin de liste de Google adına düşer (boşluk `bilinen.icerikAdi`'de, kaynağında
// elenir; satırlardaki `gorunenAd` ikinci güvence). Düzen rotaSiraBekler1542 ile aynı.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { HaritaEkrani } from '@/components/harita/HaritaEkrani';
import { nedenBuGunTemizle } from '@/features/plan/nedenBuGun';
import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import { hafifOnbellek, type HafifYer } from '@/features/yerler/api';
import { tarihEkle } from '@/lib/takvim';
import { yerelTarih } from '@/lib/zaman';
import { sahteSifirla, type Tablolar } from '@/testYardim/sahteSupabase';

import ProgramEkrani from '../../../app/seyahat/[id]/(sekmeler)/program';

jest.mock('@/lib/supabase', () => jest.requireActual('@/testYardim/sahteSupabase'));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/features/davet/paylas', () => ({
  useDavetPaylas: () => ({ paylas: async () => undefined, onayAcik: false, onayKapat: () => undefined, onayla: async () => undefined }),
}));
jest.mock('react-native-maps', () => ({ __esModule: true, default: () => null, Marker: () => null, Polyline: () => null, Circle: () => null, PROVIDER_GOOGLE: 'google' }));
// Harita: son aldığı pinler kaydedilir.
type HaritaOzellikleri = { pinler: { id: string; tur: string; etiket?: string; ad?: string }[]; hap?: { metin: string } | null; onPinBas: (id: string) => void };
const mockHarita: { son: HaritaOzellikleri | null } = { son: null };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaOzellikleri) => {
    mockHarita.son = p;
    return null;
  },
}));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
jest.mock('@/features/konum/useKonum', () => ({
  useKonum: () => ({ konum: null, izin: 'verildi', iste: () => undefined, ayarlariAc: () => undefined }),
  yakinDurakId: () => null,
}));
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), push: jest.fn(), replace: jest.fn(), back: jest.fn(), setParams: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => ({ gun: '1', duzenle: '1' }),
  useGlobalSearchParams: () => ({}),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(() => cb(), [cb]),
  useNavigation: () => ({ addListener: () => () => undefined, isFocused: () => true, getState: () => ({ index: 0, routes: [{ name: 'program' }] }) }),
}));

const IST = 'Europe/Istanbul';
const A = 'ChIJ-A';
const B = 'ChIJ-B';
const C = 'ChIJ-C';
const mekan = (id: string, place_id: string, lat: number) => ({
  id,
  trip_id: 't1',
  place_id,
  primary_type: 'museum',
  lat,
  lng: 30.52,
  google_fetched_at: '',
  default_minutes: 60,
  added_by: 'ben',
  note: null,
  created_at: '2026-10-01T00:00:00Z',
});
const durak = (id: string, place_ref: string, order_key: string, day_id = 'g1') => ({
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

/** Gelecekte 2 günlük gezi; 1. gün elle sıralı (sıra yazımı yok), A sonra B; 2. günde C. */
function fikstur(): Tablolar {
  const bas = tarihEkle(yerelTarih(new Date(), IST), 10);
  return {
    trips: [
      {
        id: 't1',
        name: 'Gezi',
        city_label: 'Şehir',
        country_code: 'TR',
        lat: 39.7767,
        lng: 30.5206,
        tz: IST,
        start_date: bas,
        end_date: tarihEkle(bas, 1),
        hotel_place_id: null,
        hotel_lat: null,
        hotel_lng: null,
        hotel_label: null,
        day_start: '09:00:00',
        day_end: '20:00:00',
        invite_token: 'davet123',
      },
    ],
    days: [1, 2].map((i) => ({ id: `g${i}`, trip_id: 't1', index: i, date: tarihEkle(bas, i - 1), start_time: '09:00:00', end_time: null, order_manual: true, start_stay_id: null, end_stay_id: null })),
    places: [mekan('mA', A, 39.77), mekan('mB', B, 39.772), mekan('mC', C, 39.775)],
    stops: [durak('dA', 'mA', 'a0'), durak('dB', 'mB', 'a1'), durak('dC', 'mC', 'a0', 'g2')],
    stays: [],
    members: [{ trip_id: 't1', user_id: 'ben', guest: false, display_name: 'Ece', role: 'owner', joined_at: '2026-10-01T00:00:00Z' }],
    profiles: [],
    oylar: [],
    bacak_modlari: [],
    sehirler: [],
    yerler: [],
  };
}
const googleYeri = (place_id: string, ad: string, lat: number) =>
  ({ place_id, ad, lat, lng: 30.52, primary_type: 'museum', tz: null, puan: null, puan_sayisi: null, acik: null, ulke_kodu: 'TR' }) as unknown as HafifYer;

const eskiFetch = globalThis.fetch;
const acik: { unmount: () => void; qc: QueryClient }[] = [];
beforeEach(() => {
  globalThis.fetch = (async () => {
    throw new Error('ağ isteği beklenmiyordu');
  }) as unknown as typeof fetch;
  hafifOnbellek.temizle();
  nedenBuGunTemizle();
  mockHarita.son = null;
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
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  const sarmal = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <SeyahatIdSaglayici id="t1">{children}</SeyahatIdSaglayici>
    </QueryClientProvider>
  );
  const r = render(<ProgramEkrani />, { wrapper: sarmal });
  acik.push({ unmount: r.unmount, qc });
  return r;
}
/** Alt sayfa (sıra listesi) ekran yüksekliği ölçülünce çizilir. */
function olc(r: ReturnType<typeof ciz>) {
  const ekran = r.UNSAFE_getByType(HaritaEkrani).findAll((x) => typeof x.type === 'string' && !!x.props.onLayout)[0];
  fireEvent(ekran, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 800 } } });
}
/** Seçili günün numaralı pinlerinin altındaki ad, numara sırasıyla. */
const pinAdlari = () =>
  (mockHarita.son?.pinler ?? [])
    .filter((p) => p.tur === 'durak' && p.etiket)
    .sort((a, b) => Number(a.etiket) - Number(b.etiket))
    .map((p) => p.ad);

describe('#1445 Plan gün haritası: pin adı listedeki adla aynı (ekran düzeyinde)', () => {
  it('KK1: içerik adı Google adından farklı — 1. pinin etiketi listedeki 1. durağın adı (içerik adı)', async () => {
    sahteSifirla(fikstur(), { [A]: { ad: 'Bizim Müze', kategori: 'Müze' } });
    hafifOnbellek.yaz([googleYeri(A, 'Google Müze', 39.77), googleYeri(B, 'Saat Kulesi', 39.772), googleYeri(C, 'Google Kule', 39.775)], 'saatli');
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(pinAdlari()).toEqual(['Bizim Müze', 'Saat Kulesi']));
    // Listedeki 1. durak aynı adla; Google adı ekranda hiç yok.
    expect(r.getAllByText('Bizim Müze').length).toBeGreaterThan(0);
    expect(r.queryByText('Google Müze')).toBeNull();
    await act(async () => undefined);
  });

  it('KK1: diğer günün pinine dokununca gün hapı da içerik adını yazar (Google adını değil)', async () => {
    sahteSifirla(fikstur(), { [C]: { ad: 'Bizim Kule', kategori: 'Müze' } });
    hafifOnbellek.yaz([googleYeri(A, 'Google Müze', 39.77), googleYeri(B, 'Saat Kulesi', 39.772), googleYeri(C, 'Google Kule', 39.775)], 'saatli');
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(pinAdlari()).toEqual(['Google Müze', 'Saat Kulesi']));
    act(() => mockHarita.son!.onPinBas('m:mC'));
    await waitFor(() => expect(mockHarita.son?.hap?.metin).toMatch(/ · Bizim Kule$/));
    expect(mockHarita.son?.hap?.metin).not.toContain('Google Kule');
    await act(async () => undefined);
  });

  it('KK2: içerik adı yalnız boşluksa pin de liste de Google adına düşer (boş etiket yok)', async () => {
    sahteSifirla(fikstur(), { [A]: { ad: '   ', kategori: 'Müze' } });
    hafifOnbellek.yaz([googleYeri(A, 'Google Müze', 39.77), googleYeri(B, 'Saat Kulesi', 39.772), googleYeri(C, 'Google Kule', 39.775)], 'saatli');
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(pinAdlari()).toEqual(['Google Müze', 'Saat Kulesi']));
    expect(r.getAllByText('Google Müze').length).toBeGreaterThan(0);
    await act(async () => undefined);
  });
});
