// #848 inceleme (#835 KK10): il listesi olmayan şehirde öneriler alınamadıysa (hata ya da günlük sınır; liste "Öneriler
// alınamadı. Haritadan devam edebilirsin.") alt çubuk main'deki v24 öncesi çubuğa döner: "Haritaya geç" görünür ve Keşfet'e
// gider (çıkmaz yok). Öneriler varken (ya da boş çipte) v24 çubuğu değişmez. Öneri listesi sahte (`useOnerilenler`).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { useOnerilenler as UseOnerilenler } from '@/features/sihirbaz/onerilenler';

import { t } from '@/i18n';

import SihirbazEkrani from '../../../app/(tabs)/yeni';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/features/geziKur/kurTercihleri', () => ({ ...jest.requireActual<object>('@/features/geziKur/kurTercihleri'), useIlgiAlanlari: () => ({ data: undefined, isPending: false }), useOnerilenUsler: () => ({ data: undefined, isPending: false }), useKurTercihleriKaydet: () => ({ mutateAsync: jest.fn() }) }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } }, hazir: true, hesapli: true }) }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ sehir: 's-bolu', yerler: 'y1', n: '1' }),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
const { router: mockRouter } = jest.requireMock<{ router: { replace: jest.Mock } }>('expo-router');

const mockSehir = { place_id: 'p-bolu', ad: 'Bolu', ikincil: '', lat: 40.7, lng: 31.6, tz: 'Europe/Istanbul', country_code: 'TR' };
jest.mock('@/features/sihirbaz/girisler', () => ({
  seyahatiKopyala: jest.fn(),
  useTekrarKaynagi: () => ({ data: undefined }),
  useIcerikSehirSecimi: () => ({ data: mockSehir }),
  yeniGirisNo: () => '1',
}));
const mockBos = { data: undefined };
const mockMut = { mutate: jest.fn(), mutateAsync: jest.fn(async () => undefined), isPending: false };
jest.mock('@/features/seyahatler/sorgular', () => ({
  useSeyahatOlustur: () => ({ mutateAsync: async () => 'yeni', isPending: false }),
  useSeyahatAdiKaydet: () => mockMut,
  useSeyahat: (id?: string) =>
    id ? { data: { id, name: 'Bolu gezisi', city_label: 'Bolu', city_place_id: 'p-bolu', lat: 40.7, lng: 31.6, tz: 'Europe/Istanbul', country_code: 'TR', start_date: null, end_date: null } } : mockBos,
}));
jest.mock('@/features/gunler/sorgular', () => ({
  useGunler: (id?: string) => (id ? { data: [{ id: 'g1' }, { id: 'g2' }] } : mockBos),
  useDuraklar: (id?: string) => (id ? { data: [] } : mockBos),
}));
let mockHavuz: object[] = [];
jest.mock('@/features/mekanlar/sorgular', () => ({
  useMekanlar: (id?: string) => (id ? { data: mockHavuz } : mockBos),
  useMekanEkle: () => mockMut,
  useMekanSil: () => mockMut,
  useMekanGuncelle: () => mockMut,
}));
jest.mock('@/features/profil/sorgular', () => ({ useProfil: () => ({ data: { onboarding_done_at: 'x' } }), useProfilGuncelle: () => mockMut }));
jest.mock('@/features/icerik/sorgular', () => ({
  icerikPlaceId: async (y: { id: string }) => `pid-${y.id}`,
  olayYaz: jest.fn(),
  sehirEslestir: () => null,
  useSehirler: () => ({ data: [] }),
  useSehirYerleri: () => ({ data: undefined, isPending: false }),
  useYerlerIle: (idler: string[]) => ({ data: idler.length ? [{ id: 'y1', kategori: 'museum', lat: 40.7, lng: 31.6, sehirler: { ad: 'Bolu' } }] : [] }),
}));
jest.mock('@/features/arkadaslar/sorgular', () => ({ useArkadaslarim: () => ({ data: [] }) }));
jest.mock('@/features/davet/uygulamaIci', () => ({ useDavetGonder: () => ({ mutateAsync: jest.fn() }) }));
jest.mock('@/features/icerik/yerEkle', () => ({ useYerleriEkle: () => mockMut }));
// İl listesi yayında değil.
jest.mock('@/features/icerik/ilOnerileri', () => ({ ilSlugu: () => null, ilEslesmesi: () => null, useIlYerleri: () => mockBos, useIlFotolari: () => mockBos }));
jest.mock('@/features/sihirbaz/planUygula', () => ({ ...jest.requireActual<object>('@/features/sihirbaz/planUygula'), usePlaniUygula: () => mockMut, usePlanOnizlemeOnceligi: () => undefined }));
jest.mock('@/features/sihirbaz/taslak', () => ({
  ...jest.requireActual<object>('@/features/sihirbaz/taslak'),
  tarihsizGunleriKur: async () => undefined,
  useTaslakSehri: () => mockMut,
  useTaslakTarihi: () => mockMut,
}));
jest.mock('@/features/konaklama/sorgular', () => ({ useKonaklamalar: () => ({ data: [] }) }));
jest.mock('@/components/mekan/MekanPaneli', () => ({ MekanPaneli: () => null }));
jest.mock('@/components/sihirbaz/AdimIlOnerileri', () => ({ AdimIlOnerileri: () => null }));
jest.mock('@/components/sihirbaz/AdimNereye', () => ({ AdimNereye: () => null }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));

// Öneri listesi: 'hata' = istek düştü ya da günlük sınır (`useOnerilenler` ikisinde de `hata`, liste boş).
let mockDurum: 'tamam' | 'bos' | 'hata' = 'tamam';
const mockOneri = { place_id: 'g1', ad: 'Kurşunlu Külliyesi', primary_type: 'mosque', lat: 40.7, lng: 31.6, puan: 4.5, puan_sayisi: 500, foto_uri: null, neden: null, dakika: 60 };
jest.mock('@/features/sihirbaz/onerilenler', () => ({
  ...jest.requireActual<object>('@/features/sihirbaz/onerilenler'),
  useOnerilenler: () => ({ liste: mockDurum === 'tamam' ? [mockOneri] : [], yukleniyor: false, hata: mockDurum === 'hata' }),
}));

let mockYakinBekleyen: string | null = null;
// Günlük sınır: Places fonksiyonu 429 → `GunlukSinir` (yalnız aşağıdaki kanca testinde çağrılır).
jest.mock('@/features/yerler/api', () => {
  const asil = jest.requireActual<typeof import('@/features/yerler/api')>('@/features/yerler/api');
  // `mockYakinBekleyen`deki çip hiç dönmez (istek sürüyor).
  return { ...asil, yakinYerler: ({ cip }: { cip: string }) => (mockYakinBekleyen === cip ? new Promise(() => {}) : Promise.reject(new asil.GunlukSinir())) };
});

const ucuncuAdim = async () => {
  render(<SihirbazEkrani />);
  fireEvent.press(await screen.findByText(t('sihirbaz.devam')));
  fireEvent.press(await screen.findByText(t('sihirbaz.nezaman.belliDegil')));
  fireEvent.press(screen.getByText(t('sihirbaz.devam')));
  expect(await screen.findByText(t('sihirbaz.onerilenler.baslik'))).toBeTruthy();
};

beforeEach(() => {
  jest.clearAllMocks();
  mockDurum = 'tamam';
  mockHavuz = [];
  mockYakinBekleyen = null;
});

describe('#848 öneriler alınamadıysa "Haritaya geç" (il listesi yok)', () => {
  it('hata (istek düştü ya da günlük sınır): liste nedeni söyler; alt çubuk main\'deki gibi "Haritaya geç" ile Keşfet\'e götürür', async () => {
    mockDurum = 'hata';
    await ucuncuAdim();
    expect(screen.getByText(t('sihirbaz.onerilenler.hata'))).toBeTruthy();
    // v24 çubuğu yok; eski çubuk (doluluksuz): "Beğendiklerini ekle" + "Haritaya geç".
    expect(screen.queryByTestId('plan-cubugu-v24')).toBeNull();
    expect(screen.queryByTestId('gun-cubuklari')).toBeNull();
    expect(screen.getByText(t('sihirbaz.onerilenler.ozetBos'))).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: t('sihirbaz.onerilenler.haritayaGec') }));
    expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/seyahat/[id]/(sekmeler)/kesfet', params: { id: 'yeni' } });
  });

  it('hata ama seçim var: "Planı kur" etkin, çıkmaz yok → v24 çubuğu kalır', async () => {
    mockDurum = 'hata';
    mockHavuz = [{ id: 'h1', place_id: 'g9', primary_type: 'museum', lat: 40.71, lng: 31.61, default_minutes: 60, name: null }];
    await ucuncuAdim();
    expect(screen.getByText(t('sihirbaz.onerilenler.hata'))).toBeTruthy();
    expect(screen.getByTestId('plan-cubugu-v24')).toBeTruthy();
    expect(screen.queryByText(t('sihirbaz.onerilenler.haritayaGec'))).toBeNull();
  });

  it.each<[string, 'tamam' | 'bos']>([
    ['öneriler geldi', 'tamam'],
    ['çip boş (hata değil)', 'bos'],
  ])('%s: v24 çubuğu değişmez, "Haritaya geç" yok', async (_ad, durum) => {
    mockDurum = durum;
    await ucuncuAdim();
    expect(screen.getByTestId('plan-cubugu-v24')).toBeTruthy();
    expect(screen.getByText(t('sihirbaz.onerilenler.ozetBosV24'))).toBeTruthy();
    expect(screen.queryByText(t('sihirbaz.onerilenler.haritayaGec'))).toBeNull();
  });
});

describe('#848 günlük sınır öneri listesinde hata sayılır ("Haritaya geç" durumu)', () => {
  it.each<[string, 'yemek' | 'gormen']>([
    ['Yemek', 'yemek'],
    ['Görmen gerekenler (rehbersiz şehir, varsayılan sekme)', 'gormen'],
  ])('%s: çipin Google isteği 429 (GunlukSinir) → hata, liste boş', async (_ad, cip) => {
    const { useOnerilenler } = jest.requireActual<{ useOnerilenler: typeof UseOnerilenler }>('@/features/sihirbaz/onerilenler');
    const istemci = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    const sarmal = ({ children }: { children: ReactNode }) => <QueryClientProvider client={istemci}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useOnerilenler({ id: 's848', lat: 40.7, lng: 31.6, city_label: 'Bolu' }, undefined, cip), { wrapper: sarmal });
    await waitFor(() => expect(result.current.hata).toBe(true));
    expect(result.current.liste).toEqual([]);
    istemci.clear();
  });
  it('Görmen gerekenler: bir Google isteği düştü, öbürü sürüyor → henüz hata yok (çubuk gidip gelmez)', async () => {
    mockYakinBekleyen = 'gormen';
    const { useOnerilenler } = jest.requireActual<{ useOnerilenler: typeof UseOnerilenler }>('@/features/sihirbaz/onerilenler');
    const istemci = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    const sarmal = ({ children }: { children: ReactNode }) => <QueryClientProvider client={istemci}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useOnerilenler({ id: 's848b', lat: 40.7, lng: 31.6, city_label: 'Bolu' }, undefined, 'gormen'), { wrapper: sarmal });
    await new Promise((r) => setTimeout(r, 1500));
    expect(result.current.hata).toBe(false);
    expect(result.current.tamami).toBe(false);
    istemci.clear();
  });
});
