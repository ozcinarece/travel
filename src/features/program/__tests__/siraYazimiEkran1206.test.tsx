// #1206 (#1202 takibi) ekranda: otomatik sıra yazımı hata verince bant görünür, sıra eski kalır, aynı sıra ikinci kez gönderilmez;
// sonraki başarılı yazım bandı kaldırır ve "neden bu gün" satırı görünür (KK2). Başarılı sıra yazımı yalnız kendi bandını kaldırır,
// başka eylemin hatası kalır (KK1). Başka eylemin başarısı sıra bandını kaldırmaz (#1227). Sıra bandı güne bağlıdır (#1234 KK6). Sürükle-bırak kaydedilemezse gün "elle sıralı" kalmaz (KK4). Düzen geziHaritasi873.test.tsx ile aynı.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AccessibilityInfo, AppState, type AppStateStatus, StyleSheet } from 'react-native';

import { HaritaEkrani } from '@/components/harita/HaritaEkrani';
import { PlanGenel, PlanGunDetayi, PlanHaritasi } from '@/components/plan/PlanV13';
import { GunKartlari } from '@/components/program/GunKartlari';
import { t } from '@/i18n';
import { gerekceleriKaydet, nedenBuGunTemizle } from '@/features/plan/nedenBuGun';
import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import { hafifOnbellek } from '@/features/yerler/api';
import { baglantiyiIzle, baglantiyiSifirla, cevrimdisiMi } from '@/lib/baglanti';
import type { Gun } from '@/lib/tipler';
import { tarihEkle } from '@/lib/takvim';
import { yerelTarih } from '@/lib/zaman';
import { sahte, sahteSifirla, type Tablolar } from '@/testYardim/sahteSupabase';

import ProgramEkrani from '../../../app/seyahat/[id]/(sekmeler)/program';

type Sira = { id: string; order_key: string }[];
/** `durak_sirasi_yaz`: `hata` doluysa o hatayla döner; `bekle` verilirse cevap onu bekler. Başarıda sahte `stops` güncellenir. */
const mockSira: { hata: unknown; bekle: Promise<void> | null; cagrilar: Sira[] } = { hata: null, bekle: null, cagrilar: [] };
/** `stops` güncellemesi (sürükle-bırak) bu hatayla düşer. */
const mockDurakHatasi: { hata: unknown } = { hata: null };
/** #1261: `days` okuması bu hatayla düşer (sunucudan yenileme). */
const mockGunOkumaHatasi: { hata: unknown } = { hata: null };
jest.mock('@/lib/supabase', () => {
  const asil = jest.requireActual<typeof import('@/testYardim/sahteSupabase')>('@/testYardim/sahteSupabase');
  return {
    ...asil,
    supabase: {
      ...asil.supabase,
      rpc: async (ad: string, args: { p_sira?: Sira; p_place_ids?: string[] }) => {
        if (ad !== 'durak_sirasi_yaz') return asil.supabase.rpc(ad, args);
        mockSira.cagrilar.push(args.p_sira!);
        if (mockSira.bekle) await mockSira.bekle;
        if (mockSira.hata) return { data: null, error: mockSira.hata };
        const yeni = new Map(args.p_sira!.map((u) => [u.id, u.order_key]));
        asil.sahte.tablolar.stops = (asil.sahte.tablolar.stops as { id: string; order_key: string }[]).map((d) => (yeni.has(d.id) ? { ...d, order_key: yeni.get(d.id)! } : d));
        return { data: null, error: null };
      },
      // Yürüyüş matrisi boş döner (kuş uçuşu kestirimi); Google'a istek yok, matris beklemede kalmaz.
      functions: {
        invoke: async (ad: string) => (ad === 'route-matrix' ? { data: { bacaklar: [] }, error: null } : asil.supabase.functions.invoke(ad)),
      },
      from: (tablo: string) => {
        if (tablo === 'days' && mockGunOkumaHatasi.hata) {
          const sonuc = Promise.resolve({ data: null, error: mockGunOkumaHatasi.hata });
          const zincir: Record<string, unknown> = { then: sonuc.then.bind(sonuc) };
          zincir.select = zincir.eq = zincir.order = () => zincir;
          return zincir;
        }
        return tablo === 'stops' && mockDurakHatasi.hata ? { update: () => ({ eq: async () => ({ data: null, error: mockDurakHatasi.hata }) }) } : asil.supabase.from(tablo);
      },
    },
  };
});
// #1246 KK4: bandın web canlı bölgesini (`webCanliBolge`) taşıdığı görülsün diye web değeri; duyuru kancası asıl.
jest.mock('@/lib/duyuru', () => ({ ...jest.requireActual<object>('@/lib/duyuru'), webCanliBolge: { 'aria-live': 'polite' } }));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/features/davet/paylas', () => ({
  useDavetPaylas: () => ({ paylas: async () => undefined, onayAcik: false, onayKapat: () => undefined, onayla: async () => undefined }),
}));
jest.mock('react-native-maps', () => ({ __esModule: true, default: () => null, Marker: () => null, Polyline: () => null, Circle: () => null, PROVIDER_GOOGLE: 'google' }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
// Sürükle-bırak: listenin `onTasi`'si yakalanır (KK4).
const mockSirala: { onTasi: ((from: number, to: number) => boolean | void) | null; onSatirBas: ((durakId: string) => void) | null } = { onTasi: null, onSatirBas: null };
jest.mock('@/components/program/SiralaListesi', () => ({
  // #1519 KK3: panel üstündeki satırların yatay payı gerçek değerle (hata satırı testi).
  LISTE_YATAY: jest.requireActual<{ LISTE_YATAY: number }>('@/components/program/SiralaListesi').LISTE_YATAY,
  SiralaListesi: (p: { onTasi: (from: number, to: number) => boolean | void; onSatirBas: (durakId: string) => void }) => {
    mockSirala.onTasi = p.onTasi;
    mockSirala.onSatirBas = p.onSatirBas;
    return null;
  },
}));
// #1227: mekan paneli yakalanır; süre değişikliği sıra yazımını tetiklemeyen başarılı bir eylemdir.
const mockPanel: { onSure: ((fark: number) => void) | null } = { onSure: null };
jest.mock('@/components/mekan/MekanPaneli', () => ({
  MekanPaneli: (p: { onSure: (fark: number) => void }) => {
    mockPanel.onSure = p.onSure;
    return null;
  },
}));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
jest.mock('@/features/konum/useKonum', () => ({
  useKonum: () => ({ konum: null, izin: 'verildi', iste: () => undefined, ayarlariAc: () => undefined }),
  yakinDurakId: () => null,
}));
let mockParametreler: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), push: jest.fn(), replace: jest.fn(), back: jest.fn(), setParams: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => mockParametreler,
  useGlobalSearchParams: () => ({}),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(() => cb(), [cb]),
  useNavigation: () => ({ addListener: () => () => undefined, isFocused: () => true, getState: () => ({ index: 0, routes: [{ name: 'program' }] }) }),
}));

const IST = 'Europe/Istanbul';
const mekan = (id: string, place_id: string, primary_type: string, lat: number) => ({
  id,
  trip_id: 't1',
  place_id,
  primary_type,
  lat,
  lng: 30.52,
  google_fetched_at: '',
  default_minutes: 60,
  added_by: 'ben',
  note: null,
  created_at: '2026-10-01T00:00:00Z',
});
const durak = (id: string, place_ref: string, order_key: string) => ({
  id,
  trip_id: 't1',
  day_id: 'g1',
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

/**
 * Gelecekte 2 günlük gezi; 1. gün elle sıralanmamış. Müze (m1) güneyde, park (m2) kuzeyde uzakta, kafe (m3) müzenin yanında.
 * `enKisa` false: sıra müze → park → kafe (en kısa yol müze → kafe → park; otomatik yazım gerekir).
 */
function fikstur(enKisa: boolean): Tablolar {
  const bas = tarihEkle(yerelTarih(new Date(), IST), 10);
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
    days: [1, 2].map((i) => ({ id: `g${i}`, trip_id: 't1', index: i, date: tarihEkle(bas, i - 1), start_time: '09:30:00', end_time: null, order_manual: false, start_stay_id: null, end_stay_id: null })),
    places: [mekan('m1', 'ChIJ-1', 'museum', 39.77), mekan('m2', 'ChIJ-2', 'park', 39.8), mekan('m3', 'ChIJ-3', 'cafe', 39.771)],
    stops: enKisa ? [durak('d1', 'm1', 'a0'), durak('d3', 'm3', 'a1'), durak('d2', 'm2', 'a2')] : [durak('d1', 'm1', 'a0'), durak('d2', 'm2', 'a1'), durak('d3', 'm3', 'a2')],
    stays: [],
    members: [{ trip_id: 't1', user_id: 'ben', guest: false, display_name: 'Ece', role: 'owner', joined_at: '2026-10-01T00:00:00Z' }],
    profiles: [],
    oylar: [],
    bacak_modlari: [],
    sehirler: [],
    yerler: [],
  };
}
/** "Planı kur": kafe kapalılık yüzünden 1. güne kondu (#1071); imza o anki (eski) sıra. */
function gerekceYaz() {
  gerekceleriKaydet(
    't1',
    { gunler: [{ gunId: 'g1', index: 1, mekanlar: [{ id: 'm3', lat: 39.771, lng: 30.52, dakika: 60 }], ziyaretDk: 60, yolDk: 0, arabaBacagi: 0 }], gerekceler: new Map([['m3', { tur: 'kapali', gunIndex: 1, yakinlar: [] }]]) },
    sahte.tablolar.stops as { day_id: string; place_ref: string; order_key: string }[],
  );
}

const eskiFetch = globalThis.fetch;
const acik: { unmount: () => void; qc: QueryClient }[] = [];
beforeEach(() => {
  globalThis.fetch = (async () => {
    throw new Error('ağ isteği beklenmiyordu');
  }) as unknown as typeof fetch;
  hafifOnbellek.temizle();
  nedenBuGunTemizle();
  mockSira.hata = null;
  mockSira.bekle = null;
  mockSira.cagrilar = [];
  mockDurakHatasi.hata = null;
  mockGunOkumaHatasi.hata = null;
  mockSirala.onTasi = null;
  mockSirala.onSatirBas = null;
  mockPanel.onSure = null;
});
afterEach(async () => {
  while (acik.length) {
    const r = acik.pop()!;
    // Testin içinde zaten kapatılmış olabilir.
    try {
      r.unmount();
    } catch {
      /* kapalı */
    }
    await r.qc.cancelQueries();
    r.qc.clear();
  }
  globalThis.fetch = eskiFetch;
  mockParametreler = {};
});

function ciz() {
  // gcTime sonsuz: süpürme zamanlayıcısı jest'i açık tutmasın.
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  const sarmal = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <SeyahatIdSaglayici id="t1">{children}</SeyahatIdSaglayici>
    </QueryClientProvider>
  );
  const r = render(<ProgramEkrani />, { wrapper: sarmal });
  acik.push({ unmount: r.unmount, qc });
  return { ...r, qc, yeniden: () => r.rerender(<ProgramEkrani />) };
}
/** Alt sayfa (sıra listesi ve hata bandı) ekran yüksekliği ölçülünce çizilir. */
function olc(r: ReturnType<typeof ciz>) {
  const ekran = r.UNSAFE_getByType(HaritaEkrani).findAll((x) => typeof x.type === 'string' && !!x.props.onLayout)[0];
  fireEvent(ekran, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 800 } } });
}
const siraAnahtarlari = () => (sahte.tablolar.stops as { id: string; order_key: string }[]).map((d) => `${d.id}:${d.order_key}`);
/** Bugün olmayan günün düzenleme görünümü: gün haritası + yarı açık sıra listesi (#1060, #1089). */
const DUZENLE = { gun: '1', duzenle: '1' };
const bekle = () => act(async () => new Promise<void>((r) => setTimeout(r, 0)));

describe('#1206: otomatik sıra yazımı ekranda', () => {
  it('KK2: RPC hata verir → bant görünür, sıra eski, aynı sıra ikinci kez gitmez; sıra hedefteyse bant kalkar; sonraki yazım başarılı, "neden bu gün" görünür', async () => {
    sahteSifirla(fikstur(false), {});
    gerekceYaz();
    mockSira.hata = { code: 'P0002', message: 'durak sırası yazılamadı (1 / 3)' };
    mockParametreler = DUZENLE;
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(mockSira.cagrilar).toHaveLength(1));
    // Hedef: müze → kafe → park.
    expect(mockSira.cagrilar[0].map((u) => u.id)).toEqual(['d1', 'd3', 'd2']);
    await waitFor(() => expect(r.getAllByText(t('program.siraHata')).length).toBeGreaterThan(0));
    expect(siraAnahtarlari()).toEqual(['d1:a0', 'd2:a1', 'd3:a2']);
    // Yeniden çizim ve önbellek tazelemesi aynı sırayı yeniden göndermez.
    act(() => r.yeniden());
    await bekle();
    await bekle();
    expect(mockSira.cagrilar).toHaveLength(1);

    // Sonraki değişiklik (park atlanır, sonra geri alınır) aynı ekranda yeniden dener; bu kez başarılı, sıra yeni.
    const parkAtlandi = (v: boolean) =>
      act(async () => {
        sahte.tablolar.stops = (sahte.tablolar.stops as { id: string; skipped: boolean }[]).map((d) => (d.id === 'd2' ? { ...d, skipped: v } : d));
        await r.qc.invalidateQueries({ queryKey: ['duraklar', 't1'] });
      });
    await parkAtlandi(true);
    // #1557 KK3: tek `setTimeout(0)` beklemesi yerine sorgular durulana kadar beklenir (#1555'in CI'ında bu adım bir kez düştü).
    // Eski iddia ("bant görünür") yalnız durak sorgusu yenilenmeden önce doğruydu ve yarışa bağlıydı: park atlanınca kalan iki
    // durağın sırası (müze → kafe) zaten hedefte, bant açıkken çalışan efekt bandı kaldırır (#1241 KK1, #1246 KK1). Sıra yine
    // ikinci kez gönderilmez.
    await waitFor(() => expect(r.qc.isFetching()).toBe(0));
    await waitFor(() => expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0));
    expect(mockSira.cagrilar).toHaveLength(1);
    mockSira.hata = null;
    await parkAtlandi(false);
    await waitFor(() => expect(mockSira.cagrilar).toHaveLength(2));
    expect(mockSira.cagrilar[1].map((u) => u.id)).toEqual(['d1', 'd3', 'd2']);
    // Başarılı yazımın bandı kaldırması #1227 KK2 testinde; burada yazımın sırayı değiştirdiği sınanır.
    await waitFor(() => expect(siraAnahtarlari()).not.toEqual(['d1:a0', 'd2:a1', 'd3:a2']));
    expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0);
    expect(siraAnahtarlari()).not.toEqual(['d1:a0', 'd2:a1', 'd3:a2']);
    // Gün listesinde kafenin "neden bu gün" satırı (imza yeni sıraya taşındı); sıra yeniden gönderilmez.
    r.unmount();
    mockParametreler = { gun: '1' };
    const r3 = ciz();
    await waitFor(() => expect(r3.getByText(t('plan.nedenBuGun.kapali'))).toBeTruthy());
    expect(mockSira.cagrilar).toHaveLength(2);
  });

  it('KK1: başka eylemin hatası, ardından gelen başarılı sıra yazımında görünür kalır', async () => {
    sahteSifirla(fikstur(false), {});
    let birak: () => void = () => undefined;
    mockSira.bekle = new Promise<void>((r) => (birak = r));
    mockParametreler = DUZENLE;
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(mockSira.cagrilar).toHaveLength(1));
    await waitFor(() => expect(mockSirala.onTasi).not.toBeNull());
    // Sıra yazımı sürerken sürükle-bırak kaydedilemez → bant (aynı metin).
    mockDurakHatasi.hata = { message: 'ağ yok' };
    act(() => mockSirala.onTasi!(0, 2));
    await waitFor(() => expect(r.getAllByText(t('program.hata')).length).toBeGreaterThan(0));
    // Sıra yazımı başarıyla biter: bant sıra yazımının değil, kalır.
    await act(async () => {
      birak();
      await new Promise<void>((res) => setTimeout(res, 0));
    });
    await bekle();
    expect(r.getAllByText(t('program.hata')).length).toBeGreaterThan(0);
  });

  it('#1227 KK2: sıra bandı başka eylemin başarısıyla kalkmaz, yalnız başarılı sıra yazımıyla kalkar', async () => {
    sahteSifirla(fikstur(false), {});
    mockSira.hata = { code: 'P0002', message: 'durak sırası yazılamadı (1 / 3)' };
    mockParametreler = DUZENLE;
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(mockSira.cagrilar).toHaveLength(1));
    await waitFor(() => expect(r.getAllByText(t('program.siraHata')).length).toBeGreaterThan(0));
    // Başka bir eylem başarıyla biter (müzenin süresi +15 dk): sıra hâlâ kaydedilmedi, bant kalır.
    await waitFor(() => expect(mockSirala.onSatirBas).not.toBeNull());
    act(() => mockSirala.onSatirBas!('d1'));
    await waitFor(() => expect(mockPanel.onSure).not.toBeNull());
    await act(async () => mockPanel.onSure!(15));
    const sureYazimi = () => r.qc.getMutationCache().getAll().find((m) => (m.state.variables as { minutes?: number } | undefined)?.minutes === 75);
    await waitFor(() => expect(sureYazimi()?.state.status).toBe('success'));
    await bekle();
    expect(r.getAllByText(t('program.siraHata')).length).toBeGreaterThan(0);
    expect(mockSira.cagrilar).toHaveLength(1);
    // Sıra yazımı başarıyla yeniden denenir (park atlanır, geri alınır): bant kalkar.
    mockSira.hata = null;
    const parkAtlandi = (v: boolean) =>
      act(async () => {
        sahte.tablolar.stops = (sahte.tablolar.stops as { id: string; skipped: boolean }[]).map((d) => (d.id === 'd2' ? { ...d, skipped: v } : d));
        await r.qc.invalidateQueries({ queryKey: ['duraklar', 't1'] });
      });
    await parkAtlandi(true);
    await bekle();
    await parkAtlandi(false);
    await waitFor(() => expect(mockSira.cagrilar).toHaveLength(2));
    await waitFor(() => expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0));
  });

  it('#1227: sıra yazımı düşer → sürükle-bırak başarılı (gün elle sıralı) → sıra bandı kalkar', async () => {
    sahteSifirla(fikstur(false), {});
    mockSira.hata = { code: 'P0002', message: 'durak sırası yazılamadı (1 / 3)' };
    mockParametreler = DUZENLE;
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(mockSira.cagrilar).toHaveLength(1));
    await waitFor(() => expect(r.getAllByText(t('program.siraHata')).length).toBeGreaterThan(0));
    await waitFor(() => expect(mockSirala.onTasi).not.toBeNull());
    await act(async () => mockSirala.onTasi!(0, 2));
    await waitFor(() => expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0));
    expect(mockSira.cagrilar).toHaveLength(1);
  });

  it('#1234 KK6: sıra bandı güne bağlı; başka günde görünmez, başka günün sürükle-bırakıyla kalkmaz', async () => {
    // 2. gün elle sıralı (otomatik yazım yok), iki durağı var: orada sürükle-bırak yapılabilir.
    const f = fikstur(false);
    f.days = (f.days as Gun[]).map((g) => (g.id === 'g2' ? { ...g, order_manual: true } : g));
    f.places = [...f.places, mekan('m4', 'ChIJ-4', 'museum', 39.78), mekan('m5', 'ChIJ-5', 'park', 39.79)];
    f.stops = [...f.stops, { ...durak('d4', 'm4', 'b0'), day_id: 'g2' }, { ...durak('d5', 'm5', 'b1'), day_id: 'g2' }];
    sahteSifirla(f, {});
    mockSira.hata = { code: 'P0002', message: 'durak sırası yazılamadı (1 / 3)' };
    mockParametreler = DUZENLE;
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(mockSira.cagrilar).toHaveLength(1));
    await waitFor(() => expect(r.getAllByText(t('program.siraHata')).length).toBeGreaterThan(0));
    // 2. güne geç: 1. günün bandı burada görünmez.
    const gunSec = (id: string) => act(() => r.UNSAFE_getByType(GunKartlari).props.onSec(id));
    gunSec('g2');
    await bekle();
    expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0);
    // 2. günde sürükle-bırak başarıyla kaydedilir.
    await waitFor(() => expect(mockSirala.onTasi).not.toBeNull());
    await act(async () => mockSirala.onTasi!(0, 1));
    const tasima = () => r.qc.getMutationCache().getAll().find((m) => (m.state.variables as { id?: string } | undefined)?.id === 'd4');
    await waitFor(() => expect(tasima()?.state.status).toBe('success'));
    await bekle();
    expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0);
    // 1. güne dön: yeniden deneme yanıt bekler; bant (kaydedilmemiş sıra) 1. günde durur.
    mockSira.bekle = new Promise<void>(() => undefined);
    gunSec('g1');
    await bekle();
    expect(r.getAllByText(t('program.siraHata')).length).toBeGreaterThan(0);
  });

  it('#1234 KK6: başka günün başarılı sıra yazımı önceki günün bandını kaldırmaz', async () => {
    // 2. gün de otomatik sırada ve sırası en kısa değil (1. günle aynı düzen): ona geçince kendi sırası yazılır.
    const f = fikstur(false);
    f.places = [...f.places, mekan('m4', 'ChIJ-4', 'museum', 39.77), mekan('m5', 'ChIJ-5', 'park', 39.8), mekan('m6', 'ChIJ-6', 'cafe', 39.771)];
    f.stops = [...f.stops, { ...durak('d4', 'm4', 'b0'), day_id: 'g2' }, { ...durak('d5', 'm5', 'b1'), day_id: 'g2' }, { ...durak('d6', 'm6', 'b2'), day_id: 'g2' }];
    sahteSifirla(f, {});
    mockSira.hata = { code: 'P0002', message: 'durak sırası yazılamadı (1 / 3)' };
    mockParametreler = DUZENLE;
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(mockSira.cagrilar).toHaveLength(1));
    await waitFor(() => expect(r.getAllByText(t('program.siraHata')).length).toBeGreaterThan(0));
    // 2. günün sıra yazımı başarılı.
    mockSira.hata = null;
    const gunSec = (id: string) => act(() => r.UNSAFE_getByType(GunKartlari).props.onSec(id));
    gunSec('g2');
    await waitFor(() => expect(mockSira.cagrilar).toHaveLength(2));
    expect(mockSira.cagrilar[1].map((u) => u.id)).toEqual(['d4', 'd6', 'd5']);
    await bekle();
    expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0);
    // 1. güne dön: yeniden deneme yanıt bekler; 1. günün bandı durur.
    mockSira.bekle = new Promise<void>(() => undefined);
    gunSec('g1');
    await bekle();
    expect(r.getAllByText(t('program.siraHata')).length).toBeGreaterThan(0);
  });

  it('KK4: taşıma kaydedilemezse iyimser "elle sıralı" işareti geri alınır', async () => {
    sahteSifirla(fikstur(true), {});
    mockParametreler = DUZENLE;
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(mockSirala.onTasi).not.toBeNull());
    const gun1 = () => r.qc.getQueryData<Gun[]>(['gunler', 't1'])?.find((g) => g.id === 'g1');
    await waitFor(() => expect(gun1()).toBeDefined());
    expect(gun1()!.order_manual).toBe(false);
    mockDurakHatasi.hata = { message: 'ağ yok' };
    act(() => mockSirala.onTasi!(0, 2));
    expect(gun1()!.order_manual).toBe(true);
    await waitFor(() => expect(r.getAllByText(t('program.hata')).length).toBeGreaterThan(0));
    expect(gun1()!.order_manual).toBe(false);
    expect((sahte.tablolar.days as Gun[]).find((g) => g.id === 'g1')!.order_manual).toBe(false);
  });
});

describe('#1241: kaydedilmemiş sıra kalmayınca bant kalkar, bant duyurulur', () => {
  /** 1. günün sıra yazımı düşer, bant görünür. Sonraki yeniden denemeler yanıt bekler (bandı onlar kaldırmaz). */
  async function bantli() {
    sahteSifirla(fikstur(false), {});
    mockSira.hata = { code: 'P0002', message: 'durak sırası yazılamadı (1 / 3)' };
    mockParametreler = DUZENLE;
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(mockSira.cagrilar).toHaveLength(1));
    await waitFor(() => expect(r.getAllByText(t('program.siraHata')).length).toBeGreaterThan(0));
    mockSira.bekle = new Promise<void>(() => undefined);
    return r;
  }
  // Büyük ekran soğuk çalışmada yavaş yeniden çiziliyor; varsayılan 1 sn yetmeyebiliyor.
  const UZUN = { timeout: 5000 };
  const tazele = (r: ReturnType<typeof ciz>, anahtar: string) => act(async () => r.qc.invalidateQueries({ queryKey: [anahtar, 't1'] }));

  it('KK1: gün başka yerden elle sıralı olunca bant kalkar', async () => {
    const r = await bantli();
    sahte.tablolar.days = (sahte.tablolar.days as Gun[]).map((g) => (g.id === 'g1' ? { ...g, order_manual: true } : g));
    await tazele(r, 'gunler');
    await waitFor(() => expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0), UZUN);
    expect(mockSira.cagrilar).toHaveLength(1);
  });

  it("KK1: durak sayısı 2'nin altına inince bant kalkar", async () => {
    const r = await bantli();
    sahte.tablolar.stops = (sahte.tablolar.stops as { id: string }[]).filter((d) => d.id === 'd1');
    await tazele(r, 'duraklar');
    await waitFor(() => expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0), UZUN);
    expect(mockSira.cagrilar).toHaveLength(1);
  });

  // #1246 KK1: gün değiştirmeden (aynı günün haritasında dururken) kalkar.
  it('KK1: sıra başka yerden hedefe yazılınca bant kalkar, sıra yeniden gönderilmez', async () => {
    const r = await bantli();
    // Hedef sıra (müze → kafe → park) başka bir üyenin cihazından yazıldı.
    const yeni: Record<string, string> = { d1: 'a0', d3: 'a1', d2: 'a2' };
    sahte.tablolar.stops = (sahte.tablolar.stops as { id: string; order_key: string }[]).map((d) => ({ ...d, order_key: yeni[d.id] }));
    await tazele(r, 'duraklar');
    await waitFor(() => expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0), UZUN);
    expect(mockSira.cagrilar).toHaveLength(1);
  });

  // #1252 KK2: sıra yazımı efekti yalnız durak kimliği/atlanma değişince yeniden çalışır; mekan konumu değişince çalışmaz. Sıra
  // böylece hedefe gelirse bandı yalnız bant efekti kaldırır (efekt kaldırılırsa bu test düşer).
  it('#1252 KK2: mekan konumu değişip mevcut sıra hedefe gelince (sıra yazımı yeniden çalışmadan) bant kalkar', async () => {
    const r = await bantli();
    // Park müze ile kafenin arasına taşındı: müze → park → kafe artık en kısa sıra; sıra (kimlikler) değişmedi.
    sahte.tablolar.places = (sahte.tablolar.places as { id: string; lat: number }[]).map((m) => (m.id === 'm2' ? { ...m, lat: 39.7705 } : m));
    await tazele(r, 'mekanlar');
    await waitFor(() => expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0), UZUN);
    expect(mockSira.cagrilar).toHaveLength(1);
    expect(siraAnahtarlari()).toEqual(['d1:a0', 'd2:a1', 'd3:a2']);
  });

  it("KK1: konumlu durak 2'nin altına inince (konumsuzlar yerinde kalır) bant kalkar", async () => {
    const r = await bantli();
    sahte.tablolar.places = (sahte.tablolar.places as { id: string }[]).map((m) => (m.id === 'm1' ? m : { ...m, lat: null, lng: null }));
    await tazele(r, 'mekanlar');
    await waitFor(() => expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0), UZUN);
    expect(mockSira.cagrilar).toHaveLength(1);
  });

  it('KK2: hata bandı çıkınca ekran okuyucuya duyurulur (native: announceForAccessibility; web: aria-live)', async () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    duyur.mockClear();
    try {
      const r = await bantli();
      expect(r.getAllByText(t('program.siraHata')).length).toBeGreaterThan(0);
      expect(duyur).toHaveBeenCalledWith(t('program.siraHata'));
    } finally {
      duyur.mockRestore();
    }
  });
});

describe('#1246: sıra bandı aynı ekranda ve listede kalkar, duyuru görünen banda bağlı', () => {
  const UZUN = { timeout: 5000 };
  const HATA = { code: 'P0002', message: 'durak sırası yazılamadı (1 / 3)' };
  const duyurulanlar = (duyur: { mock: { calls: unknown[][] } }) => duyur.mock.calls.filter(([m]) => m === t('program.hata') || m === t('program.siraHata')).length;
  const tazele = (r: ReturnType<typeof ciz>, anahtar: string) => act(async () => r.qc.invalidateQueries({ queryKey: [anahtar, 't1'] }));
  /** Gün detayından (liste) "Haritayı aç": sıra yazımı düşer, bant çıkar; sonra haritadan gün detayına dönülür. */
  async function listedeBantli() {
    sahteSifirla(fikstur(false), {});
    mockSira.hata = HATA;
    mockParametreler = { gun: '1' };
    const r = ciz();
    await waitFor(() => expect(r.UNSAFE_getAllByType(PlanHaritasi).length).toBeGreaterThan(0));
    act(() => r.UNSAFE_getAllByType(PlanHaritasi)[0].props.onPress());
    await waitFor(() => olc(r));
    await waitFor(() => expect(mockSira.cagrilar).toHaveLength(1));
    await bekle();
    mockSira.bekle = new Promise<void>(() => undefined);
    act(() => r.UNSAFE_getByType(HaritaEkrani).props.geri());
    await waitFor(() => expect(r.UNSAFE_getAllByType(PlanGunDetayi)).toHaveLength(1));
    await waitFor(() => expect(r.getAllByText(t('program.siraHata')).length).toBeGreaterThan(0));
    return r;
  }

  it('KK2 · KK4: gün detayı listesinde bant görünür (web canlı bölge); gün elle sıralı olunca kalkar', async () => {
    const r = await listedeBantli();
    const bant = r.getByText(t('program.siraHata'));
    expect(bant.props['aria-live']).toBe('polite');
    sahte.tablolar.days = (sahte.tablolar.days as Gun[]).map((g) => (g.id === 'g1' ? { ...g, order_manual: true } : g));
    await tazele(r, 'gunler');
    await waitFor(() => expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0), UZUN);
    expect(mockSira.cagrilar).toHaveLength(1);
  });

  it("KK2: gün detayı listesinde durak 2'nin altına inince bant kalkar; listede sıra yazılmaz", async () => {
    const r = await listedeBantli();
    sahte.tablolar.stops = (sahte.tablolar.stops as { id: string }[]).filter((d) => d.id === 'd1');
    await tazele(r, 'duraklar');
    await waitFor(() => expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0), UZUN);
    expect(mockSira.cagrilar).toHaveLength(1);
  });

  it('KK3: sıra bandı açıkken yeni bir eylem hatası (aynı metin) yeniden duyurulur', async () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    duyur.mockClear();
    try {
      sahteSifirla(fikstur(false), {});
      mockSira.hata = HATA;
      mockParametreler = DUZENLE;
      const r = ciz();
      await waitFor(() => olc(r));
      await waitFor(() => expect(r.getAllByText(t('program.siraHata')).length).toBeGreaterThan(0));
      mockSira.bekle = new Promise<void>(() => undefined);
      await waitFor(() => expect(duyurulanlar(duyur)).toBe(1));
      // Müzenin süresi kaydedilemez: aynı metinli eylem hatası, yeni olay.
      mockDurakHatasi.hata = { message: 'ağ yok' };
      await waitFor(() => expect(mockSirala.onSatirBas).not.toBeNull());
      act(() => mockSirala.onSatirBas!('d1'));
      await waitFor(() => expect(mockPanel.onSure).not.toBeNull());
      await act(async () => mockPanel.onSure!(15));
      await waitFor(() => expect(duyurulanlar(duyur)).toBe(2));
      // Eylem hatası bir sonraki eylemle temizlenir, altındaki sıra bandı görünür kalır: yeniden duyurulmaz.
      mockDurakHatasi.hata = null;
      await act(async () => mockPanel.onSure!(15));
      await bekle();
      expect(r.getAllByText(t('program.siraHata')).length).toBeGreaterThan(0);
      expect(duyurulanlar(duyur)).toBe(2);
    } finally {
      duyur.mockRestore();
    }
  });

  it('#1252 KK1: gün detayında yol çizgisi uyarısı bantta görünür ve native ekran okuyucuya da duyurulur', async () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    duyur.mockClear();
    try {
      // Sıra zaten en kısa (sıra bandı yok); sahte route-legs 429 verir → gün detayı haritası tahmini çizgi, bantta yol çizgisi uyarısı.
      sahteSifirla(fikstur(true), {});
      mockParametreler = { gun: '1' };
      const r = ciz();
      await waitFor(() => expect(r.UNSAFE_getAllByType(PlanGunDetayi)).toHaveLength(1));
      const bant = await waitFor(() => r.getByText(t('program.yolCizgisiHata')), UZUN);
      expect(bant.props['aria-live']).toBe('polite');
      expect(r.queryAllByText(t('program.hata'))).toHaveLength(0);
      await waitFor(() => expect(duyur).toHaveBeenCalledWith(t('program.yolCizgisiHata')));
      expect(duyur.mock.calls.filter(([m]) => m === t('program.yolCizgisiHata'))).toHaveLength(1);
    } finally {
      duyur.mockRestore();
    }
  });

  it('KK3: genel bakışta görünmeyen sıra bandı duyurulmaz', async () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    duyur.mockClear();
    try {
      sahteSifirla(fikstur(false), {});
      let birak: () => void = () => undefined;
      mockSira.bekle = new Promise<void>((res) => (birak = res));
      mockSira.hata = HATA;
      mockParametreler = DUZENLE;
      const r = ciz();
      await waitFor(() => olc(r));
      await waitFor(() => expect(mockSira.cagrilar).toHaveLength(1));
      // Yazım sürerken haritadan çıkılır: genel bakış (seçili gün 1. gün).
      act(() => r.UNSAFE_getByType(HaritaEkrani).props.geri());
      await waitFor(() => expect(r.UNSAFE_getAllByType(PlanGenel)).toHaveLength(1));
      // Yazım düşer: bant 1. günde açılır ama genel bakışta görünmez, duyurulmaz.
      await act(async () => {
        birak();
        await new Promise<void>((res) => setTimeout(res, 0));
      });
      await bekle();
      expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0);
      expect(duyurulanlar(duyur)).toBe(0);
    } finally {
      duyur.mockRestore();
    }
  });

  it('KK5: yazım sürerken gün elle sıraya geçer, yazım sonra düşer → bant gelmez, duyurulmaz', async () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    duyur.mockClear();
    try {
      sahteSifirla(fikstur(false), {});
      let birak: () => void = () => undefined;
      mockSira.bekle = new Promise<void>((res) => (birak = res));
      mockSira.hata = HATA;
      mockParametreler = DUZENLE;
      const r = ciz();
      await waitFor(() => olc(r));
      await waitFor(() => expect(mockSira.cagrilar).toHaveLength(1));
      await waitFor(() => expect(mockSirala.onTasi).not.toBeNull());
      // Sürükle-bırak: gün iyimser olarak hemen elle sıralı; kayıt başarılı (sahte istemci yazmaz, sunucu hali elle verilir).
      sahte.tablolar.days = (sahte.tablolar.days as Gun[]).map((g) => (g.id === 'g1' ? { ...g, order_manual: true } : g));
      act(() => mockSirala.onTasi!(0, 2));
      expect(r.qc.getQueryData<Gun[]>(['gunler', 't1'])?.find((g) => g.id === 'g1')?.order_manual).toBe(true);
      // Taşıma kaydı biter; otomatik sıra yazımı hâlâ yanıt bekliyor.
      const gunYazimi = () => r.qc.getMutationCache().getAll().find((m) => (m.state.variables as { order_manual?: boolean } | undefined)?.order_manual === true);
      await waitFor(() => expect(gunYazimi()?.state.status).toBe('success'));
      await bekle();
      await act(async () => {
        birak();
        await new Promise<void>((res) => setTimeout(res, 0));
      });
      await bekle();
      expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0);
      expect(duyurulanlar(duyur)).toBe(0);
    } finally {
      duyur.mockRestore();
    }
  });
});

// #1261: sıra bandı kendi metniyle (KK2); bant açıkken ön plana dönüş ya da bağlantının gelmesi o günün sırasını bir kez yeniden
// yazar, başarıda bant kalkar (KK1); harita ve liste görünümünde (KK3).
describe('#1261: sıra bandı kendiliğinden yeniden dener', () => {
  const UZUN = { timeout: 5000 };
  const HATA = { code: 'P0002', message: 'durak sırası yazılamadı (1 / 3)' };
  // PostgREST'in ağ hatası biçimi (`agHatasi`): sunucuya ulaşılamadı.
  const AG_HATASI = { message: 'TypeError: Network request failed', code: '' };
  let dinleyiciler: Set<(d: AppStateStatus) => void>;
  beforeEach(() => {
    dinleyiciler = new Set();
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_tur: string, f: (d: AppStateStatus) => void) => {
      dinleyiciler.add(f);
      return { remove: () => dinleyiciler.delete(f) };
    }) as unknown as typeof AppState.addEventListener);
  });
  afterEach(() => {
    jest.restoreAllMocks();
    baglantiyiSifirla();
  });
  const durumaGec = (d: AppStateStatus) => act(() => dinleyiciler.forEach((f) => f(d)));
  /** Arka plandan ön plana dönüş. */
  const onPlanaDon = async () => {
    await durumaGec('background');
    await durumaGec('active');
  };

  async function haritadaBantli() {
    sahteSifirla(fikstur(false), {});
    mockSira.hata = HATA;
    mockParametreler = DUZENLE;
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(mockSira.cagrilar).toHaveLength(1));
    await waitFor(() => expect(r.getAllByText(t('program.siraHata')).length).toBeGreaterThan(0));
    return r;
  }
  /** Gün detayından (liste) "Haritayı aç": sıra yazımı düşer; haritadan gün detayına dönülür, bant listede görünür. */
  async function listedeBantli(cizici: () => ReturnType<typeof ciz> = ciz) {
    sahteSifirla(fikstur(false), {});
    mockSira.hata = HATA;
    mockParametreler = { gun: '1' };
    const r = cizici();
    await waitFor(() => expect(r.UNSAFE_getAllByType(PlanHaritasi).length).toBeGreaterThan(0));
    act(() => r.UNSAFE_getAllByType(PlanHaritasi)[0].props.onPress());
    await waitFor(() => olc(r));
    await waitFor(() => expect(mockSira.cagrilar).toHaveLength(1));
    await bekle();
    act(() => r.UNSAFE_getByType(HaritaEkrani).props.geri());
    await waitFor(() => expect(r.UNSAFE_getAllByType(PlanGunDetayi)).toHaveLength(1));
    await waitFor(() => expect(r.getAllByText(t('program.siraHata')).length).toBeGreaterThan(0));
    return r;
  }

  it('KK2: sıra bandı kendi metnini gösterir; öbür eylem hatası `program.hata` ile kalır', async () => {
    const r = await haritadaBantli();
    expect(r.queryAllByText(t('program.hata'))).toHaveLength(0);
    // Müzenin süresi kaydedilemez: eylem hatası kendi metniyle.
    mockSira.bekle = new Promise<void>(() => undefined);
    mockDurakHatasi.hata = { message: 'ağ yok' };
    await waitFor(() => expect(mockSirala.onSatirBas).not.toBeNull());
    act(() => mockSirala.onSatirBas!('d1'));
    await waitFor(() => expect(mockPanel.onSure).not.toBeNull());
    await act(async () => mockPanel.onSure!(15));
    await waitFor(() => expect(r.getAllByText(t('program.hata')).length).toBeGreaterThan(0));
  });

  it('KK1 · KK4: haritada ön plana dönüş → tek yeniden yazım → bant kalkar; bant yokken yeniden yazım olmaz', async () => {
    const r = await haritadaBantli();
    // Ön plana dönmeden yeniden yazım yok.
    await bekle();
    expect(mockSira.cagrilar).toHaveLength(1);
    mockSira.hata = null;
    await onPlanaDon();
    await waitFor(() => expect(mockSira.cagrilar).toHaveLength(2));
    expect(mockSira.cagrilar[1].map((u) => u.id)).toEqual(['d1', 'd3', 'd2']);
    await waitFor(() => expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0), UZUN);
    // Bant kalktı: sonraki ön plana dönüşler yazmaz.
    await onPlanaDon();
    await bekle();
    expect(mockSira.cagrilar).toHaveLength(2);
  });

  it('KK1: yeniden deneme her olayda en çok bir kez; yazım sürerken aynı imza yeniden gönderilmez, düşerse bant kalır', async () => {
    const r = await haritadaBantli();
    let birak: () => void = () => undefined;
    mockSira.bekle = new Promise<void>((res) => (birak = res));
    await onPlanaDon();
    await waitFor(() => expect(mockSira.cagrilar).toHaveLength(2));
    // Yazım yanıt beklerken yeni ön plana dönüş: aynı imza yazılmakta, gönderilmez.
    await onPlanaDon();
    await bekle();
    expect(mockSira.cagrilar).toHaveLength(2);
    // Yazım yine düşer: bant kalır; sonraki ön plana dönüş bir kez daha dener.
    await act(async () => {
      birak();
      await new Promise<void>((res) => setTimeout(res, 0));
    });
    await bekle();
    expect(r.getAllByText(t('program.siraHata')).length).toBeGreaterThan(0);
    mockSira.bekle = null;
    mockSira.hata = null;
    await onPlanaDon();
    await waitFor(() => expect(mockSira.cagrilar).toHaveLength(3));
    await waitFor(() => expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0), UZUN);
  });

  it('KK3 · KK4: listede (gün detayı) ön plana dönüş → düşen sıra bir kez yeniden yazılır → bant kalkar', async () => {
    const r = await listedeBantli();
    mockSira.hata = null;
    await onPlanaDon();
    await waitFor(() => expect(mockSira.cagrilar).toHaveLength(2));
    expect(mockSira.cagrilar[1]).toEqual(mockSira.cagrilar[0]);
    await waitFor(() => expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0), UZUN);
    expect(r.UNSAFE_getAllByType(PlanGunDetayi)).toHaveLength(1);
    expect(siraAnahtarlari()).not.toEqual(['d1:a0', 'd2:a1', 'd3:a2']);
  });

  it('KK3: listede sıra başka yerden değiştiyse düşen (eski) sıra gönderilmez', async () => {
    const r = await listedeBantli();
    mockSira.hata = null;
    // Başka bir üye sırayı değiştirdi (park başa); listede hedef hesaplanamaz, eski yazım onu ezmez.
    const yeni: Record<string, string> = { d2: 'Zz', d1: 'a0', d3: 'a2' };
    sahte.tablolar.stops = (sahte.tablolar.stops as { id: string; order_key: string }[]).map((d) => ({ ...d, order_key: yeni[d.id] }));
    await act(async () => r.qc.invalidateQueries({ queryKey: ['duraklar', 't1'] }));
    await bekle();
    await onPlanaDon();
    await bekle();
    expect(mockSira.cagrilar).toHaveLength(1);
  });

  // Ürün isteği (#1294): yeniden denemeden önce gün ve duraklar sunucudan yenilenir; arka plandayken başka bir üye günü elle
  // sıraladıysa (önbellekte `order_manual` false, sunucuda true) yazılmaz, bant kalkar. Yenileme kaldırılırsa bu testler düşer.
  const sunucudaElleSirali = () => {
    sahte.tablolar.days = (sahte.tablolar.days as Gun[]).map((g) => (g.id === 'g1' ? { ...g, order_manual: true } : g));
  };
  it('haritada: önbellekte elle sıralı değil, sunucuda elle sıralı → ön plana dönüş → sıra yazılmaz, bant kalkar', async () => {
    const r = await haritadaBantli();
    mockSira.hata = null;
    sunucudaElleSirali();
    expect(r.qc.getQueryData<Gun[]>(['gunler', 't1'])?.find((g) => g.id === 'g1')?.order_manual).toBe(false);
    await onPlanaDon();
    await waitFor(() => expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0), UZUN);
    await bekle();
    expect(mockSira.cagrilar).toHaveLength(1);
  });

  it('listede: önbellekte elle sıralı değil, sunucuda elle sıralı → ön plana dönüş → düşen sıra gönderilmez, bant kalkar', async () => {
    const r = await listedeBantli();
    mockSira.hata = null;
    sunucudaElleSirali();
    await onPlanaDon();
    await waitFor(() => expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0), UZUN);
    await bekle();
    expect(mockSira.cagrilar).toHaveLength(1);
  });

  it('haritada: sunucuda sıra başka bir üyece değişmiş → hedef taze sırayla hesaplanır, eski önbellekteki sıra gönderilmez', async () => {
    const r = await haritadaBantli();
    mockSira.hata = null;
    // Başka bir üye sırayı müze → kafe → park yaptı (hedef sıra): yazılacak bir şey kalmadı.
    const yeni: Record<string, string> = { d1: 'a0', d3: 'a1', d2: 'a2' };
    sahte.tablolar.stops = (sahte.tablolar.stops as { id: string; order_key: string }[]).map((d) => ({ ...d, order_key: yeni[d.id] }));
    await onPlanaDon();
    await waitFor(() => expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0), UZUN);
    await bekle();
    expect(mockSira.cagrilar).toHaveLength(1);
  });

  it('yenileme düşerse sıra yazılmaz, bant kalır; sonraki ön plana dönüşte yenileme gelince yazılır', async () => {
    const r = await haritadaBantli();
    mockSira.hata = null;
    mockGunOkumaHatasi.hata = { code: 'PGRST000', message: 'sunucu hatası' };
    await onPlanaDon();
    await bekle();
    await bekle();
    expect(mockSira.cagrilar).toHaveLength(1);
    expect(r.getAllByText(t('program.siraHata')).length).toBeGreaterThan(0);
    mockGunOkumaHatasi.hata = null;
    await onPlanaDon();
    await waitFor(() => expect(mockSira.cagrilar).toHaveLength(2));
    await waitFor(() => expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0), UZUN);
  });

  it('KK1 · KK3: listede bağlantı gelince düşen sıra bir kez yeniden yazılır → bant kalkar', async () => {
    let birakIzle: () => void = () => undefined;
    const r = await listedeBantli(() => {
      const c = ciz();
      birakIzle = baglantiyiIzle(c.qc);
      return c;
    });
    try {
      // Bağlantı kopar: ön plana dönüşteki yeniden yazım ağ hatasıyla düşer, bant kalır.
      mockSira.hata = AG_HATASI;
      await onPlanaDon();
      await waitFor(() => expect(mockSira.cagrilar).toHaveLength(2));
      await waitFor(() => expect(cevrimdisiMi()).toBe(true));
      expect(r.getAllByText(t('program.siraHata')).length).toBeGreaterThan(0);
      // Bağlantı gelir (ağdan ard arda iki başarılı sorgu).
      mockSira.hata = null;
      await act(async () => r.qc.refetchQueries({ queryKey: ['gunler', 't1'] }));
      await act(async () => r.qc.refetchQueries({ queryKey: ['gunler', 't1'] }));
      await waitFor(() => expect(cevrimdisiMi()).toBe(false));
      await waitFor(() => expect(mockSira.cagrilar).toHaveLength(3));
      await waitFor(() => expect(r.queryAllByText(t('program.siraHata'))).toHaveLength(0), UZUN);
      await bekle();
      expect(mockSira.cagrilar).toHaveLength(3);
    } finally {
      birakIzle();
    }
  });
});

describe('#1297: Plan haritasının uyarı satırı ekran okuyucuya duyurulur', () => {
  it('KK1 · KK3: yol çizgisi uyarısı çıkınca metinle bir kez duyurulur (web: aria-live); aynı metinle yeniden çizimde yeniden duyurulmaz', async () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    duyur.mockClear();
    const yolDuyurulari = () => duyur.mock.calls.filter(([m]) => m === t('program.yolCizgisiHata')).length;
    try {
      // Sıra zaten en kısa (sıra bandı yok); sahte route-legs 429 verir → harita tahmini çizgi, üstte uyarı satırı.
      sahteSifirla(fikstur(true), {});
      mockParametreler = DUZENLE;
      const r = ciz();
      await waitFor(() => olc(r));
      const satir = await waitFor(() => r.getByTestId('harita-uyari-satiri'), { timeout: 5000 });
      expect(satir.props.children).toBe(t('program.yolCizgisiHata'));
      expect(satir.props['aria-live']).toBe('polite');
      // Haritada bant uyarıyı taşımaz; duyuru yalnız satırdan gelir.
      expect(r.queryAllByText(t('program.hata'))).toHaveLength(0);
      await waitFor(() => expect(yolDuyurulari()).toBe(1));
      act(() => r.yeniden());
      await bekle();
      await bekle();
      expect(r.getByTestId('harita-uyari-satiri').props.children).toBe(t('program.yolCizgisiHata'));
      expect(yolDuyurulari()).toBe(1);
    } finally {
      duyur.mockRestore();
    }
  });
});

describe('#1519 KK3: hata satırı da panel üstündeki öteki satırlar gibi yatay 16', () => {
  it('sıra kaydedilemedi bandı (`programHataSatiri`) soldan ve sağdan 16 pt', async () => {
    sahteSifirla(fikstur(false), {});
    gerekceYaz();
    mockSira.hata = { code: 'P0002', message: 'durak sırası yazılamadı (1 / 3)' };
    mockParametreler = DUZENLE;
    const r = ciz();
    await waitFor(() => olc(r));
    const satir = await r.findByTestId('programHataSatiri');
    const stil = StyleSheet.flatten(satir.props.style) as { paddingHorizontal?: number; paddingLeft?: number; paddingRight?: number };
    expect([stil.paddingLeft ?? stil.paddingHorizontal, stil.paddingRight ?? stil.paddingHorizontal]).toEqual([16, 16]);
  });

  it('#1519 KK1: sıra değişmeyecekse (aynı yer, listede olmayan satır) `onTasi` false döner; taşınınca true', async () => {
    sahteSifirla(fikstur(false), {});
    mockParametreler = DUZENLE;
    const r = ciz();
    await waitFor(() => olc(r));
    await waitFor(() => expect(mockSirala.onTasi).not.toBeNull());
    expect(mockSirala.onTasi!(0, 0)).toBe(false);
    expect(mockSirala.onTasi!(0, 99)).toBe(false);
    let sonuc: boolean | void = undefined;
    act(() => {
      sonuc = mockSirala.onTasi!(0, 1);
    });
    expect(sonuc).toBe(true);
    await bekle();
  });
});
