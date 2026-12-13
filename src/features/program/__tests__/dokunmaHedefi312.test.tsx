// #312 KK3: Plan haritasının saat çipi (32 pt), "İlkini puanla" (30 pt) ve otel haritasının "Bu bölgede ara" hapı (34 pt)
// görünüşü değişmeden 44 pt dokunma alanı alır (`hitSlop`). Android `hitSlop`'u üst kabın sınırında kestiği için pay, düğmenin
// kabında da yer almalı (satır yüksekliği ya da dolgusu). Program düzeni tekOtelEkle1447.test.tsx ile aynı.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import type { ReactTestInstance } from 'react-test-renderer';
import { StyleSheet, type Insets, type ViewStyle } from 'react-native';

import { EylemHapi } from '@/components/harita/HaritaEkrani';
import { t } from '@/i18n';
import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import { hafifOnbellek } from '@/features/yerler/api';
import { tarihEkle } from '@/lib/takvim';
import { yerelTarih } from '@/lib/zaman';
import { sahteSifirla, type Tablolar } from '@/testYardim/sahteSupabase';
import { dikeyDokunmaPayi, minDokunma } from '@/theme';

import ProgramEkrani from '../../../app/seyahat/[id]/(sekmeler)/program';

let mockParametreler: Record<string, string> = {};
jest.mock('@/lib/supabase', () => jest.requireActual('@/testYardim/sahteSupabase'));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/features/davet/paylas', () => ({
  useDavetPaylas: () => ({ paylas: async () => undefined, onayAcik: false, onayKapat: () => undefined, onayla: async () => undefined }),
}));
jest.mock('react-native-maps', () => ({ __esModule: true, default: () => null, Marker: () => null, Polyline: () => null, Circle: () => null, PROVIDER_GOOGLE: 'google' }));
jest.mock('@/components/harita/Harita', () => {
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Harita: ({ onHaritaBas }: { onHaritaBas?: () => void }) => <Pressable testID="harita-bas" onPress={onHaritaBas} /> };
});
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

/** 3 gün; 1. günde iki durak (09:30'dan 60'ar dk). */
function fikstur(baslangic: string): Tablolar {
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
    places: [mekan('m1', 'ChIJ-db-1', 'museum'), mekan('m22', 'ChIJ-google-2', 'park')],
    stops: [durak('d1', 'g1', 'm1', 'a0'), durak('d2', 'g1', 'm22', 'a1')],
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
    await r.qc.cancelQueries();
    r.qc.clear();
  }
  globalThis.fetch = eskiFetch;
  mockParametreler = {};
  jest.useRealTimers();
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

/** Görünen yükseklik + dikey `hitSlop` (sayı ya da kenar nesnesi). */
function dokunmaYuksekligi(dugme: { props: { style?: unknown; hitSlop?: number | Insets | null } }): number {
  const stil = StyleSheet.flatten(dugme.props.style as ViewStyle) ?? {};
  const pay = dugme.props.hitSlop;
  const ust = typeof pay === 'number' ? pay : (pay?.top ?? 0);
  const alt = typeof pay === 'number' ? pay : (pay?.bottom ?? 0);
  return Number(stil.height) + ust + alt;
}

type Dugum = ReactTestInstance;
/** Düğmeyi saran ilk yerel görünüm (satır). */
function kabi(dugme: Dugum): Dugum | null {
  let p = dugme.parent;
  while (p && typeof p.type !== 'string') p = p.parent;
  return p;
}
function kabinStili(dugme: Dugum): ViewStyle {
  return StyleSheet.flatten(kabi(dugme)?.props.style as ViewStyle) ?? {};
}

describe('#312 KK3: dikeyDokunmaPayi', () => {
  it('alçak düğmeyi 44 pt\'ye tamamlar; 44 ve üstünde pay yok', () => {
    expect(minDokunma).toBe(44);
    expect(dikeyDokunmaPayi(32)).toEqual({ top: 6, bottom: 6 });
    expect(dikeyDokunmaPayi(30)).toEqual({ top: 7, bottom: 7 });
    expect(dikeyDokunmaPayi(34)).toEqual({ top: 5, bottom: 5 });
    // Tek sayılı farkta yukarı yuvarlanır (alan 44'ün altına düşmez).
    expect(dikeyDokunmaPayi(33)).toEqual({ top: 6, bottom: 6 });
    expect(dikeyDokunmaPayi(44)).toEqual({ top: 0, bottom: 0 });
    expect(dikeyDokunmaPayi(48)).toEqual({ top: 0, bottom: 0 });
  });
});

describe('#312 KK3: "Bu bölgede ara" hapı', () => {
  it('34 pt görünür, dokunma alanı ≥ 44 pt; pay satırın dolgusunda, hap yerinde (negatif üst kenar)', () => {
    const basildi = jest.fn();
    const r = render(<EylemHapi metin={t('otel.bolgedeAra')} onPress={basildi} />);
    const dugme = r.getByRole('button');
    expect(StyleSheet.flatten(dugme.props.style).height).toBe(34);
    expect(dokunmaYuksekligi(dugme)).toBeGreaterThanOrEqual(44);
    const satir = kabinStili(dugme);
    const pay = dugme.props.hitSlop as Insets;
    expect(satir.paddingVertical).toBeGreaterThanOrEqual(pay.top!);
    expect(satir.marginTop).toBe(-(satir.paddingVertical as number));
    fireEvent.press(dugme);
    expect(basildi).toHaveBeenCalledTimes(1);
  });
});

describe('#312 KK3: Plan haritası', () => {
  it('saat çipi 32 pt görünür, dokunma alanı ≥ 44 pt; pay grup yüzlerinin 44 pt satırında kalır', async () => {
    sahteSifirla(fikstur(tarihEkle(yerelTarih(new Date(), IST), 12)), {});
    mockParametreler = { gun: '1', harita: '1' };
    const r = ciz();
    const cip = await r.findByTestId('saat-cipi');
    expect(StyleSheet.flatten(cip.props.style).height).toBe(32);
    expect(dokunmaYuksekligi(cip)).toBeGreaterThanOrEqual(44);
    // Satırdaki grup yüzleri 44 pt: satır 44 pt yüksek, çipin payı (ortalı) satırın içinde.
    const satir = kabi(cip)!;
    expect(StyleSheet.flatten(satir.props.style).alignItems).toBe('center');
    const enYuksek = Math.max(...satir.findAll((n) => typeof n.type === 'string' && n !== cip).map((n) => Number(StyleSheet.flatten(n.props.style)?.minHeight ?? 0)));
    expect(enYuksek).toBeGreaterThanOrEqual(dokunmaYuksekligi(cip));
  });

  it('"İlkini puanla" 30 pt görünür, dokunma alanı ≥ 44 pt; pay satırın üst ve alt dolgusunda', async () => {
    // Bugün 12.00 İstanbul: iki durak da geçilmiş (bitti), ikisi de puanlanmamış → katlı haritada "İlkini puanla".
    jest.useFakeTimers({ doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'hrtime'] });
    jest.setSystemTime(new Date(`${yerelTarih(new Date(), IST)}T09:00:00Z`));
    sahteSifirla(fikstur(yerelTarih(new Date(), IST)), {});
    mockParametreler = { gun: '1', harita: '1' };
    const r = ciz();
    const hap = await r.findByTestId('ilkini-puanla');
    expect(r.getByText(t('program.ilkiniPuanla'))).toBeTruthy();
    expect(StyleSheet.flatten(hap.props.style).height).toBe(30);
    expect(dokunmaYuksekligi(hap)).toBeGreaterThanOrEqual(44);
    const pay = hap.props.hitSlop as Insets;
    const satir = kabinStili(hap);
    expect(satir.paddingTop).toBeGreaterThanOrEqual(pay.top!);
    expect(satir.paddingBottom).toBeGreaterThanOrEqual(pay.bottom!);
    await waitFor(() => expect(r.qc.isFetching()).toBe(0), { timeout: 5000 });
  });
});
