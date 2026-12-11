// #1364 KK4: Plan ve Gezi sekmesi aynı gecikmede aynı düğmeli bandı gösterir (12 dk yok, 16 dk var; eşik #629 KK1).
// #1364 KK3: bağlantı yokken Plan'daki "Saatleri kaydır" Gezi bandındaki gibi pasif ve aynı ipucunu verir.
// Gecikmenin kendisi (konum, kalan yol) `geriKalma.test`'te; burada iki ekran aynı değeri çiziyor mu, ona bakılır.
// #1384: Plan'daki düğme kanvas ölçüsünde (32 pt, dokunma 44 pt), açık etiketli; buradayken 12 dk'da yalnız "· sorun yok".
// #1399: düğme yazısı 800; görünen metin ve açık etiket tek anahtardan (`durakCekmecesi.saatleriKaydir`).
// Düzen geziModuUst871.test.tsx ile aynı.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { readFileSync } from 'fs';
import { join } from 'path';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor, within } from '@testing-library/react-native';
import type { ComponentType, ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { t } from '@/i18n';
import { yazi } from '@/theme';
import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import { hafifOnbellek } from '@/features/yerler/api';
import { tarihEkle } from '@/lib/takvim';
import { yerelTarih } from '@/lib/zaman';
import { sahteSifirla, type Tablolar } from '@/testYardim/sahteSupabase';

import GeziEkrani from '../../../app/seyahat/[id]/(sekmeler)/gezi';
import ProgramEkrani from '../../../app/seyahat/[id]/(sekmeler)/program';

let mockParametreler: Record<string, string> = {};
jest.mock('@/lib/supabase', () => jest.requireActual('@/testYardim/sahteSupabase'));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/features/davet/paylas', () => ({
  useDavetPaylas: () => ({ paylas: async () => undefined, onayAcik: false, onayKapat: () => undefined, onayla: async () => undefined }),
}));
jest.mock('react-native-maps', () => ({ __esModule: true, default: () => null, Marker: () => null, Polyline: () => null, Circle: () => null, PROVIDER_GOOGLE: 'google' }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
jest.mock('@/features/konum/useKonum', () => ({ useKonum: () => ({ konum: { lat: 39.79, lng: 30.52 }, izin: 'verildi' }), yakinDurakId: () => null }));
let mockCevrimdisi = false;
jest.mock('@/lib/baglanti', () => ({ useCevrimdisi: () => mockCevrimdisi }));
// İki ekranın ortak gecikme hesabı testte verilir; eşik ve bant kuralı (`gecikmeBandiGorunur`, `planGeriBandi`) gerçek kalır.
let mockDk: number | null = null;
let mockBurada = false;
jest.mock('@/features/program/geriKalma', () => {
  const gercek = jest.requireActual<typeof import('@/features/program/geriKalma')>('@/features/program/geriKalma');
  return {
    ...gercek,
    geriKalmaHesapla: () => (mockDk === null ? null : { dk: mockDk, hedefId: 'd1', oncekiId: null, yeniAyrilisDk: 9 * 60, burada: mockBurada }),
  };
});
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), push: jest.fn(), replace: jest.fn(), back: jest.fn(), setParams: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => mockParametreler,
  useGlobalSearchParams: () => ({}),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(() => cb(), [cb]),
  useNavigation: () => ({ addListener: () => () => undefined, isFocused: () => true, getState: () => ({ index: 0, routes: [{ name: 'program' }] }) }),
  useNavigationContainerRef: () => ({ getRootState: () => undefined }),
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
const durak = (id: string, day_id: string, place_ref: string, order_key: string, minutes = 60) => ({
  id,
  trip_id: 't1',
  day_id,
  place_ref,
  order_key,
  minutes,
  arrived_at: null,
  arrived_by: null,
  completed_at: null,
  completed_by: null,
  auto_completed: false,
  skipped: false,
});

/** Saatten bağımsız gezi günü: 1. gün 10 dk önce başladı, müze 2 saat → müze sıradaki. */
function geziGunu(): Tablolar {
  const bugun = yerelTarih(new Date(), IST);
  const [sa, dk] = new Intl.DateTimeFormat('en-GB', { timeZone: IST, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':').map(Number);
  const basDk = Math.max(0, sa * 60 + dk - 10);
  const iki = (n: number) => String(n).padStart(2, '0');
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
        start_date: bugun,
        end_date: tarihEkle(bugun, 2),
        hotel_place_id: null,
        hotel_lat: null,
        hotel_lng: null,
        hotel_label: null,
        day_start: '09:00:00',
        day_end: '20:00:00',
        invite_token: 'davet123',
      },
    ],
    days: [1, 2, 3].map((i) => ({
      id: `g${i}`,
      trip_id: 't1',
      index: i,
      date: tarihEkle(bugun, i - 1),
      start_time: i === 1 ? `${iki(Math.floor(basDk / 60))}:${iki(basDk % 60)}:00` : '09:30:00',
      end_time: null,
      order_manual: true,
      start_stay_id: null,
      end_stay_id: null,
    })),
    places: [mekan('m1', 'ChIJ-db-1', 'museum'), mekan('m22', 'ChIJ-google-2', 'park')],
    stops: [durak('d1', 'g1', 'm1', 'a0', 120), durak('d2', 'g2', 'm22', 'a0')],
    stays: [],
    members: [{ trip_id: 't1', user_id: 'ben', guest: false, display_name: 'Ece', role: 'owner', joined_at: '2026-10-01T00:00:00Z' }],
    profiles: [],
    oylar: [],
    bacak_modlari: [],
    sehirler: [],
    yerler: [],
    geziler: [],
  };
}

const eskiFetch = globalThis.fetch;
const acik: { unmount: () => void; qc: QueryClient }[] = [];
beforeEach(() => {
  globalThis.fetch = (async () => {
    throw new Error('ağ isteği beklenmiyordu');
  }) as unknown as typeof fetch;
  hafifOnbellek.temizle();
  mockCevrimdisi = false;
  mockDk = null;
  mockBurada = false;
  sahteSifirla(geziGunu(), {});
});
afterEach(async () => {
  while (acik.length) {
    const r = acik.pop()!;
    r.unmount();
    await r.qc.cancelQueries();
    r.qc.clear();
  }
  globalThis.fetch = eskiFetch;
  mockParametreler = {};
});

function ciz(Ekran: ComponentType) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const sarmal = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <SeyahatIdSaglayici id="t1">{children}</SeyahatIdSaglayici>
    </QueryClientProvider>
  );
  const r = render(<Ekran />, { wrapper: sarmal });
  acik.push({ unmount: r.unmount, qc });
  return r;
}

/** Plan: gezi günü haritası (gün hapı gelince gezi modu hazır). */
async function plan() {
  mockParametreler = { gun: '1', harita: '1' };
  const r = ciz(ProgramEkrani);
  await waitFor(() => r.getByText(t('geziKarti.gunIlerleme', { n: 1, x: 0, y: 1 })));
  return r;
}
/** Gezi: bugünün planı çizildi (sıradaki durak "ŞİMDİ"). */
async function gezi() {
  mockParametreler = {};
  const r = ciz(GeziEkrani);
  await waitFor(() => expect(JSON.stringify(r.toJSON())).toContain('ŞİMDİ'));
  return r;
}

const planKaydir = (r: Awaited<ReturnType<typeof plan>>) => r.queryByTestId('plan-saatleri-kaydir');
const geziKaydir = (r: Awaited<ReturnType<typeof gezi>>) => r.queryByTestId('gecikme-kaydir');

describe('#1364 KK4: Plan ve Gezi aynı gecikmede aynı bandı gösterir', () => {
  it('12 dk: iki sekmede de düğmeli bant yok', async () => {
    mockDk = 12;
    const p = await plan();
    expect(planKaydir(p)).toBeNull();
    expect(p.queryByText(t('program.gerideyiz', { dk: 12 }))).toBeNull();
    const g = await gezi();
    expect(geziKaydir(g)).toBeNull();
    expect(g.queryByText(/dk gerideyiz$/)).toBeNull();
  }, 20000);

  it('16 dk: iki sekmede de düğmeli bant var', async () => {
    mockDk = 16;
    const p = await plan();
    await waitFor(() => expect(planKaydir(p)).not.toBeNull());
    expect(p.getByText(t('program.gerideyiz', { dk: 16 }))).toBeTruthy();
    const g = await gezi();
    await waitFor(() => expect(geziKaydir(g)).not.toBeNull());
    expect(g.getByText(/^16 dk gerideyiz$/)).toBeTruthy();
  }, 20000);
});

describe('#1364 KK3: Plan\'da çevrimdışı "Saatleri kaydır" Gezi bandındaki gibi pasif', () => {
  it('bağlantı yokken iki sekmede de pasif, aynı ipucu ve aynı soluk görünüm', async () => {
    mockDk = 16;
    mockCevrimdisi = true;
    const p = await plan();
    await waitFor(() => expect(planKaydir(p)).not.toBeNull());
    const g = await gezi();
    await waitFor(() => expect(geziKaydir(g)).not.toBeNull());
    for (const d of [planKaydir(p)!, geziKaydir(g)!]) {
      expect(d.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
      expect(d.props.accessibilityHint).toBe(t('durakCekmecesi.saatleriKaydirCevrimdisi'));
      expect(StyleSheet.flatten(d.props.style).opacity).toBe(0.4);
    }
  }, 20000);

  it('bağlantı varken Plan\'daki düğme etkin, ipucu yok', async () => {
    mockDk = 16;
    const p = await plan();
    await waitFor(() => expect(planKaydir(p)).not.toBeNull());
    const d = planKaydir(p)!;
    expect(d.props.accessibilityState).toEqual(expect.objectContaining({ disabled: false }));
    expect(d.props.accessibilityHint).toBeUndefined();
    expect(StyleSheet.flatten(d.props.style).opacity).toBeUndefined();
  }, 20000);
});

describe('#1384: Plan\'daki "Saatleri kaydır" kanvas ölçüsü, etiket ve "sorun yok" bandı', () => {
  it('KK3: buradayken 12 dk — "· sorun yok" bilgi bandı var, düğme yok', async () => {
    mockDk = 12;
    mockBurada = true;
    const p = await plan();
    await waitFor(() => expect(p.getByText(t('program.gerideyizSorunYok', { dk: 12 }))).toBeTruthy());
    expect(p.getByTestId('plan-geri-bandi')).toBeTruthy();
    expect(planKaydir(p)).toBeNull();
  }, 20000);

  it('KK1: düğme 32 pt, iç boşluk 10, yazı 12; hitSlop ile dokunma alanı en az 44 pt', async () => {
    mockDk = 16;
    const p = await plan();
    await waitFor(() => expect(planKaydir(p)).not.toBeNull());
    const d = planKaydir(p)!;
    const st = StyleSheet.flatten(d.props.style);
    expect(st.height).toBe(32);
    expect(st.paddingHorizontal).toBe(10);
    expect(st.borderRadius).toBe(10);
    const hs = d.props.hitSlop as { top?: number; bottom?: number };
    expect(32 + (hs?.top ?? 0) + (hs?.bottom ?? 0)).toBeGreaterThanOrEqual(44);
    // Bandın içinde kalır (48 pt bant, 1,5 pt kenar: taraf başına en çok 6), komşu öğelere binmez; yatayda gerekmez.
    expect(hs?.top ?? 0).toBeLessThanOrEqual(6);
    expect(hs?.bottom ?? 0).toBeLessThanOrEqual(6);
    const metin = StyleSheet.flatten(p.getByText(t('durakCekmecesi.saatleriKaydir')).props.style);
    expect(metin.fontSize).toBe(12);
    // #1399 KK1: yazı 800 (kanvas 12/800); `yazi.kalin` (700) yapılınca düşer.
    expect(metin.fontFamily).toBe(yazi.ekstra);
  }, 20000);

  it('KK2: düğmenin açık etiketi Gezi bandındakiyle aynı', async () => {
    mockDk = 16;
    const p = await plan();
    await waitFor(() => expect(planKaydir(p)).not.toBeNull());
    expect(planKaydir(p)!.props.accessibilityLabel).toBe(t('durakCekmecesi.saatleriKaydir'));
    const g = await gezi();
    await waitFor(() => expect(geziKaydir(g)).not.toBeNull());
    expect(geziKaydir(g)!.props.accessibilityLabel).toBe(planKaydir(p)!.props.accessibilityLabel);
  }, 20000);

  it('#1399 KK2: Plan düğmesinde görünen metin ile açık etiket aynı anahtardan (Gezi\'deki gibi)', async () => {
    mockDk = 16;
    const p = await plan();
    await waitFor(() => expect(planKaydir(p)).not.toBeNull());
    const d = planKaydir(p)!;
    expect(within(d).getByText(d.props.accessibilityLabel as string)).toBeTruthy();
    expect(d.props.accessibilityLabel).toBe(t('durakCekmecesi.saatleriKaydir'));
    // İki anahtarın metni aynı olduğu için ekran bunu ayırt edemez; kaynakta ikinci bir anahtar kalmasın.
    const kaynak = readFileSync(join(__dirname, '../../../app/seyahat/[id]/(sekmeler)/program.tsx'), 'utf8');
    expect(kaynak).not.toContain('program.saatleriKaydir');
  }, 20000);
});
