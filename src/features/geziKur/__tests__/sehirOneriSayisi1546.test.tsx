// #1546 (koşu 31 madde 3): Kur › Nereye'deki il satırının "İl · {n} öneri" sayısı sihirbazın "Hepsi N" sekmesiyle (#1575
// `AdimTripmateOnerileri`) aynı kaynaktan. KK1: ikisi de yayındaki il listesini aynı sorguyla (`useIlYerleri`: `gorunur = true`)
// alır; il satırı `ilListesiYerleri`'nden geçirir, sihirbaz adımı kimliksiz satırı süzer (#846 KK6: kimliksiz satır düşer). KK2: gizli bir satır ve kimliksiz bir satır içeren listede iki ekran aynı sayıyı verir;
// il satırı ham listenin uzunluğunu (`liste.length`) sayarsa bu test düşer.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { GeziKurEkrani } from '@/components/geziKur/GeziKurEkrani';
import { AdimTripmateOnerileri } from '@/components/sihirbaz/AdimTripmateOnerileri';
import { useIlYerleri, type IlYeri } from '@/features/icerik/ilOnerileri';
import { t } from '@/i18n';

/** Veritabanındaki satırlar: o2 kimliksiz (`place_id: null`; ilk 4 adın arasına düşer), o4 gizli (`gorunur: false`). Konumlar elle (Google verisi değil). */
type DbSatiri = IlYeri & { il_slug: string; gorunur: boolean };
const satir = (sira: number, ad: string, ek: Partial<DbSatiri> = {}): DbSatiri => ({
  id: `o${sira}`,
  il_slug: 'bolu',
  gorunur: true,
  sira,
  ad,
  kategori: 'doga',
  ilce: 'Merkez',
  merkeze_km: 3,
  neden: null,
  place_id: `bolu-${sira}`,
  primary_type: null,
  lat: 40.73 + sira / 1000,
  lng: 31.6 + sira / 1000,
  ...ek,
});
const mockDb: DbSatiri[] = [
  satir(1, 'Abant Gölü'),
  satir(2, 'Kimliksiz Yer', { place_id: null }),
  satir(3, 'Gölcük Tabiat Parkı'),
  satir(4, 'Gizli Yer', { gorunur: false }),
  satir(5, 'Yedigöller Milli Parkı'),
  satir(6, 'Mudurnu Arasta Çarşısı'),
];
/** Gizli ve kimliksiz satır düştükten sonra kalan öneri sayısı. */
const BEKLENEN = 4;

// PostgREST zinciri: `eq` süzgeci satırda olan sütunlara uygulanır (il_slug, gorunur); `il_listeleri.yayinda` hep yayında.
jest.mock('@/lib/supabase', () => {
  const sorgu = (satirlar: DbSatiri[]): Record<string, unknown> => ({
    select: () => sorgu(satirlar),
    order: () => sorgu(satirlar),
    eq: (sutun: string, deger: unknown) => sorgu(satirlar.filter((y) => !(sutun in y) || (y as Record<string, unknown>)[sutun] === deger)),
    then: (coz: (v: unknown) => unknown, red: (e: unknown) => unknown) => Promise.resolve({ data: satirlar, error: null }).then(coz, red),
  });
  return { supabase: { from: (tablo: string) => sorgu(tablo === 'il_oneriler' ? mockDb : []) } };
});

// Kur › Nereye ekranının öbür kaynakları (nereye1083.test.tsx ile aynı).
jest.mock('@/features/icerik/sehirKapaklari', () => ({
  ...jest.requireActual<object>('@/features/icerik/sehirKapaklari'),
  useSehirKapaklari: () => ({ data: [] }),
}));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/features/geziKur/ilKimligi', () => ({
  ...jest.requireActual<object>('@/features/geziKur/ilKimligi'),
  useIlKimlikleri: () => ({ data: {}, isError: false }),
}));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } }, hazir: true, hesapli: true }) }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), navigate: jest.fn(), canGoBack: () => true },
}));
jest.mock('@/features/icerik/kesfetAkisi', () => ({
  ...jest.requireActual<object>('@/features/icerik/kesfetAkisi'),
  useKesfetAkisi: () => ({ data: [], isLoading: false, isError: false }),
}));
jest.mock('@/features/arkadaslar/sorgular', () => ({ useArkadasPaylasimlari: () => ({ data: [] }), useArkadaslarim: () => ({ data: [] }) }));
jest.mock('@/features/icerik/sorgular', () => ({ useSehirler: () => ({ data: [], isLoading: false }) }));
jest.mock('@/features/sihirbaz/girisler', () => ({
  adlaSehirSecimi: jest.fn(),
  sehirSecimi: jest.fn(),
  icerikSehirSecimi: jest.fn(),
  useIcerikSehirSecimi: () => ({ data: undefined }),
}));
// Google: Autocomplete, tam yer ve yakındaki diğer yerler yok (bu testte Google isteği yok).
jest.mock('@/features/yerler/api', () => ({
  ...jest.requireActual<object>('@/features/yerler/api'),
  useSehirOnerileri: () => ({ data: undefined, isError: false, isFetching: false }),
  useTamYer: () => ({ data: undefined }),
  useDigerYerler: () => ({ data: undefined, isError: false, isFetching: false }),
}));
// Sihirbazın "Neleri görmek istersin?" adımının öbür kaynakları (sihirbazHaritasi1056.test.tsx ile aynı).
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
jest.mock('@/features/konaklama/sorgular', () => ({ useKonaklamalar: () => ({ data: [] }) }));
jest.mock('@/features/mekanlar/sorgular', () => ({
  useMekanEkle: () => ({ mutateAsync: jest.fn(async () => undefined) }),
  useMekanSil: () => ({ mutateAsync: jest.fn(async () => undefined) }),
}));
jest.mock('@/features/sihirbaz/onerilenler', () => ({
  ...jest.requireActual<object>('@/features/sihirbaz/onerilenler'),
  useOnerilenler: () => ({ liste: [], yukleniyor: false, hata: false, tamami: true, merkezsizBos: false }),
}));

const SEYAHAT = { id: 't1', name: 'Bolu', city_label: 'Bolu', lat: 40.735, lng: 31.607, tz: 'Europe/Istanbul' } as never;

let istemci: QueryClient;
const Sarmal = ({ children }: { children: ReactNode }) => <QueryClientProvider client={istemci}>{children}</QueryClientProvider>;
beforeEach(() => {
  istemci = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => {
  istemci.clear();
});

/** Kur › Nereye: "Bolu" yazılınca vurgulu il satırının alt satırındaki sayı. */
async function ilSatiriSayisi(): Promise<number> {
  render(<GeziKurEkrani onKendiRota={jest.fn()} />, { wrapper: Sarmal });
  fireEvent.changeText(screen.getByLabelText(t('geziKur.sehirEtiket')), 'Bolu');
  const alt = await within(screen.getByTestId('nereye-satir-0')).findByText(/^İl · \d+ öneri · /);
  return Number(/^İl · (\d+) öneri/.exec(String(alt.props.children))![1]);
}

/** Sihirbaz il listesi adımı (#1575 `AdimTripmateOnerileri`, `yeni.tsx` ile aynı veri): aynı sorgunun listesiyle "Hepsi N" sekmesi. */
async function sihirbazSayisi(): Promise<number> {
  const { result } = renderHook(() => useIlYerleri({ slug: 'bolu', ad: 'Bolu', ilceler: null }), { wrapper: Sarmal });
  await waitFor(() => expect(result.current.data).toBeDefined());
  render(<AdimTripmateOnerileri seyahat={SEYAHAT} yerler={result.current.data!} havuz={[] as never} onHata={jest.fn()} onAc={jest.fn()} listeHazir />);
  const hepsi = screen.getByTestId('tm-sekme-hepsi');
  return Number(new RegExp(`^${t('sihirbaz.tm.hepsi')}, (\\d+)$`).exec(String(hepsi.props.accessibilityLabel))![1]);
}

describe('#1546 il satırı ile sihirbaz aynı öneri sayısı', () => {
  it('KK1 · KK2: gizli ve kimliksiz satır ikisinde de sayılmaz; il satırı = "Tüm Bolu" = 4', async () => {
    const il = await ilSatiriSayisi();
    const sihirbaz = await sihirbazSayisi();
    expect(il).toBe(BEKLENEN);
    expect(sihirbaz).toBe(BEKLENEN);
    expect(il).toBe(sihirbaz);
  });

  it('KK1: il satırındaki adlar da süzülmüş listeden (kimliksiz yer adlar arasında yok)', async () => {
    render(<GeziKurEkrani onKendiRota={jest.fn()} />, { wrapper: Sarmal });
    fireEvent.changeText(screen.getByLabelText(t('geziKur.sehirEtiket')), 'Bolu');
    expect(await within(screen.getByTestId('nereye-satir-0')).findByText('İl · 4 öneri · Abant, Gölcük, Yedigöller, Mudurnu')).toBeTruthy();
  });
});
