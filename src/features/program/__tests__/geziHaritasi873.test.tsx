// #873 (#871 takibi) ekranda: Konumum dokunuşu konum gelince sığdırır, 10 sn'de ya da elle kaydırınca düşer (KK1), mekan paneli açıkken Konumum görünür (KK2), gün hapının
// etiketi (KK5), Çıkar'ın Geri al süresinde pin, çizgi ve kart onsuz (KK6). Düzen geziModuUst871.test.tsx ile aynı.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import type { ReactNode } from 'react';

import { DURAK_PIN_ALT_TASMA, DURAK_PIN_UST_TASMA } from '@/components/harita/geo';
import { HaritaEkrani } from '@/components/harita/HaritaEkrani';
import { GEZI_KARTI_TAHMINI, KONUMUM_BEKLEME_MS } from '@/components/program/GeziKarti';
import { t } from '@/i18n';
import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import { hafifOnbellek } from '@/features/yerler/api';
import { tarihEkle } from '@/lib/takvim';
import { yerelTarih } from '@/lib/zaman';
import { sahte, sahteSifirla, type Tablolar } from '@/testYardim/sahteSupabase';

import { GUN_SIGDIRMA_ALT, GUN_SIGDIRMA_UST } from '../haritaVerisi';
import ProgramEkrani from '../../../app/seyahat/[id]/(sekmeler)/program';

let mockParametreler: Record<string, string> = {};
jest.mock('@/lib/supabase', () => jest.requireActual('@/testYardim/sahteSupabase'));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/features/davet/paylas', () => ({
  useDavetPaylas: () => ({ paylas: async () => undefined, onayAcik: false, onayKapat: () => undefined, onayla: async () => undefined }),
}));
jest.mock('react-native-maps', () => ({ __esModule: true, default: () => null, Marker: () => null, Polyline: () => null, Circle: () => null, PROVIDER_GOOGLE: 'google' }));
// Harita: son aldığı özellikler (pinler, sığdırma, dokunuşlar) kaydedilir.
const mockHarita: { son: Record<string, unknown> | null } = { son: null };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: Record<string, unknown>) => {
    mockHarita.son = p;
    return null;
  },
}));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
// Konum: test içinde değiştirilir (izin var, konum sonra gelir).
const mockKonum: { konum: { lat: number; lng: number } | null; izin: string } = { konum: null, izin: 'verildi' };
jest.mock('@/features/konum/useKonum', () => ({
  useKonum: () => ({ ...mockKonum, iste: () => undefined, ayarlariAc: () => undefined }),
  yakinDurakId: () => null,
}));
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

/** 3 gün: 1. günde müze, 2. günde park (gezi gününde 1. güne kafe de eklenir). */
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
  mockHarita.son = null;
  mockKonum.konum = null;
  mockKonum.izin = 'verildi';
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
  jest.useRealTimers();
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
  return { ...r, qc, yeniden: () => r.rerender(<ProgramEkrani />) };
}
const bugun = () => yerelTarih(new Date(), IST);
/** Saatten bağımsız gezi günü: 1. gün 10 dk önce başladı, müze 2 saat → müze sıradaki, açılışta gezi kartı açık. */
function geziGunu(): Tablolar {
  const f = fikstur(bugun());
  const [sa, dk] = new Intl.DateTimeFormat('en-GB', { timeZone: IST, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':').map(Number);
  const basDk = Math.max(0, sa * 60 + dk - 10);
  const iki = (n: number) => String(n).padStart(2, '0');
  f.days = (f.days as { id: string }[]).map((g) => (g.id === 'g1' ? { ...g, start_time: `${iki(Math.floor(basDk / 60))}:${iki(basDk % 60)}:00` } : g));
  f.stops = [{ ...durak('d1', 'g1', 'm1', 'a0'), minutes: 120 }, durak('d3', 'g1', 'm333', 'a1'), durak('d2', 'g2', 'm22', 'a0')];
  return f;
}
const harita = () => mockHarita.son as {
  pinler: { id: string }[];
  cizgiler: { id: string }[];
  sigdir?: { noktalar: { lat: number; lng: number }[] };
  onPinBas: (id: string) => void;
};
const pinIdleri = () => harita().pinler.map((p) => p.id);
const KONUM = { lat: 39.7801, lng: 30.5222 };

describe('#873: gezi günü haritası küçükleri', () => {
  it('KK1: konum yokken Konumum\'a dokununca dönen gösterge; dokunuş saklanır, konum gelince konum + sıradaki sığdırılır', async () => {
    sahteSifirla(geziGunu(), {});
    mockParametreler = { gun: '1', harita: '1' };
    const r = ciz();
    await r.findByTestId('gezi-karti');
    expect(r.queryByTestId('konumum-yukleniyor')).toBeNull();
    const once = harita().sigdir;
    fireEvent.press(r.getByLabelText(t('geziKarti.konumum')));
    expect(r.getByTestId('konumum-yukleniyor')).toBeTruthy();
    expect(harita().sigdir).toBe(once);
    mockKonum.konum = KONUM;
    act(() => r.yeniden());
    await waitFor(() => expect(harita().sigdir?.noktalar[0]).toEqual(KONUM));
    expect(harita().sigdir!.noktalar).toHaveLength(2);
    expect(r.queryByTestId('konumum-yukleniyor')).toBeNull();
  });

  it('KK1: bekleyen istek 10 sn\'de düşer (gösterge ikona döner); konum sonra gelirse kamera kaymaz', async () => {
    sahteSifirla(geziGunu(), {});
    mockParametreler = { gun: '1', harita: '1' };
    const r = ciz();
    await r.findByTestId('gezi-karti');
    jest.useFakeTimers();
    fireEvent.press(r.getByLabelText(t('geziKarti.konumum')));
    expect(r.getByTestId('konumum-yukleniyor')).toBeTruthy();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(KONUMUM_BEKLEME_MS - 100);
    });
    expect(r.getByTestId('konumum-yukleniyor')).toBeTruthy();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(200);
    });
    expect(r.queryByTestId('konumum-yukleniyor')).toBeNull();
    jest.useRealTimers();
    mockKonum.konum = KONUM;
    act(() => r.yeniden());
    await new Promise((c) => setTimeout(c, 20));
    expect(harita().sigdir?.noktalar[0]).not.toEqual(KONUM);
  });

  it('KK1: harita elle kaydırılınca ya da mekan paneli açılınca bekleyen istek iptal', async () => {
    sahteSifirla(geziGunu(), {});
    mockParametreler = { gun: '1', harita: '1' };
    const r = ciz();
    await r.findByTestId('gezi-karti');
    fireEvent.press(r.getByLabelText(t('geziKarti.konumum')));
    expect(r.getByTestId('konumum-yukleniyor')).toBeTruthy();
    act(() => (harita() as unknown as { onKaydir: () => void }).onKaydir());
    expect(r.queryByTestId('konumum-yukleniyor')).toBeNull();
    // Yeniden dokun, sonra Mekan rehberi: istek düşer.
    fireEvent.press(r.getByLabelText(t('geziKarti.konumum')));
    expect(r.getByTestId('konumum-yukleniyor')).toBeTruthy();
    fireEvent.press(r.getByLabelText(new RegExp(`^${t('program.kart.mekanRehberi')}`)));
    await waitFor(() => expect(r.queryByTestId('gezi-karti')).toBeNull());
    mockKonum.konum = KONUM;
    act(() => r.yeniden());
    await new Promise((c) => setTimeout(c, 20));
    expect(harita().sigdir?.noktalar[0]).not.toEqual(KONUM);
  });

  it('KK1: dokunulmadıysa konum gelince kamera kendiliğinden kaymaz', async () => {
    sahteSifirla(geziGunu(), {});
    mockParametreler = { gun: '1', harita: '1' };
    const r = ciz();
    await r.findByTestId('gezi-karti');
    mockKonum.konum = KONUM;
    act(() => r.yeniden());
    await new Promise((c) => setTimeout(c, 20));
    expect(harita().sigdir?.noktalar[0]).not.toEqual(KONUM);
  });

  it('KK2: kart açıkken Mekan rehberi açılınca kart gizlenir; Konumum panelin altında kalır, tam halde ekran okuyucudan gizli', async () => {
    sahteSifirla(geziGunu(), {});
    mockParametreler = { gun: '1', harita: '1' };
    mockKonum.konum = KONUM;
    const r = ciz();
    await r.findByTestId('gezi-karti');
    fireEvent.press(r.getByLabelText(new RegExp(`^${t('program.kart.mekanRehberi')}`)));
    await waitFor(() => expect(r.queryByTestId('gezi-karti')).toBeNull());
    const alan = r.getByTestId('panel-ustu-alan', { includeHiddenElements: true });
    fireEvent(alan, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 760 } } });
    expect(r.getByTestId('panel-ustu-konumum', { includeHiddenElements: true })).toBeTruthy();
    // Panel tam ekran açılır (#142): düğme panelin altında, ekran okuyucuya kapalı (yarım halde açılır; bileşen testi).
    expect(alan.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  it('KK5: gün hapı "1. gün, 2 duraktan hiçbiri gezilmedi" okunur', async () => {
    sahteSifirla(geziGunu(), {});
    mockParametreler = { gun: '1', harita: '1' };
    const r = ciz();
    await waitFor(() => r.getByText(t('geziKarti.gunIlerleme', { n: 1, x: 0, y: 2 })));
    expect(r.getByLabelText('1. gün, 2 duraktan hiçbiri gezilmedi')).toBeTruthy();
  });

  it('KK6: Çıkar\'dan sonra Geri al süresinde pin, rota çizgisi ve kartın "Sonra" satırı onsuz; Geri al\'da geri gelir', async () => {
    sahteSifirla(geziGunu(), {});
    mockParametreler = { gun: '1', harita: '1' };
    const r = ciz();
    await r.findByTestId('gezi-karti');
    const KAFE = 'ChIJ-google-3';
    const cizgiIdleri = () => harita().cizgiler.map((c) => c.id);
    await waitFor(() => expect(pinIdleri()).toContain('m:m333'));
    expect(cizgiIdleri().some((id) => id.includes(KAFE))).toBe(true);
    expect(r.getByText(t('geziKarti.sonra'))).toBeTruthy();
    // Sıradaki olmayan durağın pini durak çekmecesini açar (#580).
    act(() => harita().onPinBas('m:m333'));
    fireEvent.press(await r.findByRole('button', { name: t('durakCekmecesi.cikar') }));
    await waitFor(() => expect(pinIdleri()).not.toContain('m:m333'));
    expect(pinIdleri()).toContain('m:m1');
    expect(cizgiIdleri().some((id) => id.includes(KAFE))).toBe(false);
    expect(r.queryByText(t('geziKarti.sonra'))).toBeNull();
    fireEvent.press(await r.findByRole('button', { name: t('listem.geriAl') }));
    await waitFor(() => expect(pinIdleri()).toContain('m:m333'));
    expect(cizgiIdleri().some((id) => id.includes(KAFE))).toBe(true);
    expect(r.getByText(t('geziKarti.sonra'))).toBeTruthy();
  });
});

describe('#905: gün bandı haritada', () => {
  it('gezi kartı açıkken "N. gün eklendi · Geri al" bandı kartın üstünde (Çıkar bandıyla aynı yükseklik), 80 değil', async () => {
    sahteSifirla(geziGunu(), {});
    // #1005 KK5: gün sunucuda eklenir (`gun_ekle`).
    sahte.rpcCevaplari = { gun_ekle: { id: 'g2', index: 2, bitis: null } };
    mockParametreler = { gun: '1', harita: '1' };
    const r = ciz();
    await r.findByTestId('gezi-karti');
    // Kart kapalı: alt sayfa açılır, ⋯ → "Gün ekle"; bant sekme çubuğunun üstünde (80).
    act(() => (harita() as unknown as { onHaritaBas: () => void }).onHaritaBas());
    await waitFor(() => expect(r.queryByTestId('gezi-karti')).toBeNull());
    // Alt sayfa ekran yüksekliği ölçülünce çizilir.
    const ekran = r.UNSAFE_getByType(HaritaEkrani).findAll((x) => typeof x.type === 'string' && !!x.props.onLayout)[0];
    fireEvent(ekran, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 800 } } });
    fireEvent.press(r.getAllByLabelText(t('program.paneliAc'))[0]);
    fireEvent.press(await r.findByLabelText(t('program.diger')));
    fireEvent.press(await r.findByText(t('plan.gunEkle')));
    const bant = await r.findByTestId('geri-al-bandi');
    expect(r.getByText(t('gunMenusu.eklendi', { n: 2 }))).toBeTruthy();
    expect(StyleSheet.flatten(bant.props.style).bottom).toBe(80);
    // Bant açıkken sıradakinin pinine dokunulup gezi kartı açılınca bant kartın üstüne çıkar (Çıkar bandıyla aynı hesap).
    act(() => harita().onPinBas('m:m1'));
    await r.findByTestId('gezi-karti');
    expect(StyleSheet.flatten(r.getByTestId('geri-al-bandi').props.style).bottom).toBe(12 + GEZI_KARTI_TAHMINI + 8);
  });
});

// #1321: Plan gün haritasının sığdırma payı işaretçinin kenarına göre (`gunSigdirmasi`); ekran eski düz paya (üst +16, alt 24)
// dönerse en alttaki durağın adı ve puanı alt sayfanın arkasında kalır.
describe('#1321: Plan gün haritası sığdırması', () => {
  it('gün açılınca alt pay GUN_SIGDIRMA_ALT (pinin alt taşması + boşluk), üst pay seçili karenin yarısı + 4', async () => {
    sahteSifirla(fikstur(tarihEkle(bugun(), 20)), {});
    mockParametreler = { gun: '1', harita: '1' };
    ciz();
    await waitFor(() => expect((mockHarita.son as { sigdir?: unknown } | null)?.sigdir).toBeTruthy());
    const sig = (mockHarita.son as { sigdir: { noktalar: unknown[]; ust: number; alt: number } }).sigdir;
    expect(sig.noktalar.length).toBeGreaterThan(0);
    expect(sig.alt).toBe(GUN_SIGDIRMA_ALT);
    expect(sig.alt).toBeGreaterThanOrEqual(DURAK_PIN_ALT_TASMA);
    // Başlık alanı testte ölçülmez (0): üst pay yalnız GUN_SIGDIRMA_UST.
    expect(sig.ust).toBe(GUN_SIGDIRMA_UST);
    expect(sig.ust).toBeGreaterThanOrEqual(DURAK_PIN_UST_TASMA);
  });
});
