// #871 (Ürün, kanvas `Harita_GeziGunu`): gezi günü haritasında üstte yalnız "‹ Gezi" ve gün hapı (gün kartları, grup yüzleri
// yok); gezi kartı açıkken harita alt dolgusu kart yüksekliği + 12 (Google logosu kartın üstünde). Gezi modu dışı değişmez.
// Düzen listemGun539.test.tsx ile aynı.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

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
// Harita: son aldığı alt dolgu (Google logosunun yeri) kaydedilir.
const mockAltBosluk: (number | undefined)[] = [];
jest.mock('@/components/harita/Harita', () => ({
  Harita: ({ altBosluk }: { altBosluk?: number }) => {
    mockAltBosluk.push(altBosluk);
    return null;
  },
}));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
jest.mock('@/features/konum/useKonum', () => ({ useKonum: () => ({ konum: null, izin: 'yok' }), yakinDurakId: () => null }));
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

/** 3 gün: 1. günde müze, 2. günde park. */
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
  mockAltBosluk.length = 0;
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
const bugun = () => yerelTarih(new Date(), IST);
/** Saatten bağımsız gezi günü: 1. gün 10 dk önce başladı, müze 2 saat → müze sıradaki, açılışta gezi kartı açık. */
function geziGunu(): Tablolar {
  const f = fikstur(bugun());
  const [sa, dk] = new Intl.DateTimeFormat('en-GB', { timeZone: IST, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':').map(Number);
  const basDk = Math.max(0, sa * 60 + dk - 10);
  const iki = (n: number) => String(n).padStart(2, '0');
  f.days = (f.days as { id: string }[]).map((g) => (g.id === 'g1' ? { ...g, start_time: `${iki(Math.floor(basDk / 60))}:${iki(basDk % 60)}:00` } : g));
  f.stops = [{ ...durak('d1', 'g1', 'm1', 'a0'), minutes: 120 }, durak('d2', 'g2', 'm22', 'a0')];
  return f;
}
const sonAltBosluk = () => mockAltBosluk[mockAltBosluk.length - 1];

describe('#871: gezi günü haritasının üst bölgesi ve alt dolgusu', () => {
  it('gezi gününde üstte yalnız "‹ Gezi" ve gün hapı: gün kartları ve grup yüzleri yok', async () => {
    sahteSifirla(geziGunu(), {});
    mockParametreler = { gun: '1', harita: '1' };
    const r = ciz();
    await waitFor(() => r.getByText(t('seyahatMenusu.gezi')));
    // Gün hapı ("1. gün · 0 / 1 gezildi") gezi modunun geldiğini gösterir.
    await waitFor(() => r.getByText(t('geziKarti.gunIlerleme', { n: 1, x: 0, y: 1 })));
    // Gün kartının etiketi "1. gün · N durak" (#873 KK5'ten beri gün hapı da "1. gün, …" ile başlar).
    expect(r.queryByLabelText(new RegExp(`^${t('program.gunSec', { n: 1 })} · `))).toBeNull();
    expect(r.queryByLabelText(t('gunler.gunEkle'))).toBeNull();
    expect(r.queryByLabelText(/^Gezidekiler, \d+ kişi$/)).toBeNull();
  });

  it('gezi kartı açıkken harita alt dolgusu = kartın ölçülen yüksekliği + 12 (ölçülmeden 250 + 12)', async () => {
    sahteSifirla(geziGunu(), {});
    mockParametreler = { gun: '1', harita: '1' };
    const r = ciz();
    const kart = await r.findByTestId('gezi-karti');
    expect(sonAltBosluk()).toBe(262);
    // Kartın sürükleme yakalayıcısı fireEvent'i engeller; onLayout doğrudan çağrılır.
    act(() => kart.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 366, height: 231 } } }));
    expect(sonAltBosluk()).toBe(243);
  });

  it('gezi modu dışında (gelecek gün) gün kartları, grup yüzleri ve kabuğun alt dolgusu yerinde', async () => {
    sahteSifirla(fikstur(tarihEkle(bugun(), 12)), {});
    mockParametreler = { gun: '1', harita: '1' };
    const r = ciz();
    await waitFor(() => r.getByLabelText(new RegExp(`^${t('program.gunSec', { n: 1 })}`)));
    expect(r.getByLabelText(t('gunler.gunEkle'))).toBeTruthy();
    expect(r.getByLabelText(/^Gezidekiler, \d+ kişi$/)).toBeTruthy();
    expect(r.queryByTestId('gezi-karti')).toBeNull();
    expect(sonAltBosluk()).not.toBe(262);
  });
});

// #1005 KK-ek2 (#570 KK4 ile tutarlı): tek günlük gezide haritadaki gün çipine uzun basmak gün menüsünü açmaz; çok günlüde açar.
describe('#1005 KK-ek2: gün çipine uzun basma', () => {
  const cip = (r: ReturnType<typeof ciz>, n: number) => r.getByLabelText(new RegExp(`^${t('program.gunSec', { n })} · `));

  it('tek günlük gezide gün çipine uzun basma bir şey yapmaz', async () => {
    const bas = tarihEkle(bugun(), 12);
    const f = fikstur(bas);
    f.trips = [{ ...(f.trips[0] as object), end_date: bas }];
    f.days = f.days.slice(0, 1);
    f.stops = f.stops.filter((d) => (d as { day_id: string }).day_id === 'g1');
    sahteSifirla(f, {});
    mockParametreler = { gun: '1', harita: '1' };
    const r = ciz();
    await waitFor(() => cip(r, 1));
    expect(cip(r, 1).props.onLongPress).toBeUndefined();
    fireEvent(cip(r, 1), 'longPress');
    await new Promise((c) => setTimeout(c, 100));
    expect(r.queryByText(t('gunMenusu.kaldir'))).toBeNull();
  });

  it('çok günlü gezide gün çipine uzun basma gün menüsünü açar', async () => {
    sahteSifirla(fikstur(tarihEkle(bugun(), 12)), {});
    mockParametreler = { gun: '1', harita: '1' };
    const r = ciz();
    await waitFor(() => cip(r, 2));
    fireEvent(cip(r, 2), 'longPress');
    await waitFor(() => r.getByText(t('gunMenusu.kaldir')));
  });
});
