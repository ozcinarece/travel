// #717 KK1–KK3: Tekrar kur kaynağı (ya da şehrin yeniden seçimi) beklenirken boş "Nereye" yerine çark; düşerse hata kutusu ve
// yalnız bu sorguyu yeniden çalıştıran "Tekrar dene"; kaynak gelince plan her zaman kurulur (kopya yapılır). Sorgu sahte.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, ActivityIndicator, Platform } from 'react-native';

import { t } from '@/i18n';

import SihirbazEkrani from '../../../app/(tabs)/yeni';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/features/geziKur/kurTercihleri', () => ({ ...jest.requireActual<object>('@/features/geziKur/kurTercihleri'), useIlgiAlanlari: () => ({ data: undefined, isPending: false }), useOnerilenUsler: () => ({ data: undefined, isPending: false }), useKurTercihleriKaydet: () => ({ mutateAsync: jest.fn() }) }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } }, hazir: true, hesapli: true }) }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ tekrar: 'kaynak', n: '1' }),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
const { router: mockRouter } = jest.requireMock<{ router: { replace: jest.Mock; back: jest.Mock } }>('expo-router');

const mockSehir = { place_id: 'p-bolu', ad: 'Bolu', ikincil: '', lat: 40.7, lng: 31.6, tz: 'Europe/Istanbul', country_code: 'TR' };
type KaynakDurumu = { data?: { id: string; sehir: typeof mockSehir; ad: string }; isError: boolean; isFetching: boolean; fetchStatus: 'fetching' | 'idle'; refetch: jest.Mock };
const mockRefetch = jest.fn();
let mockKaynakDurumu: KaynakDurumu;
let mockKaynakArgs: unknown[] = [];
const mockKopyala = jest.fn<(k: string, h: string) => Promise<number>>();
jest.mock('@/features/sihirbaz/girisler', () => ({
  seyahatiKopyala: (k: string, h: string) => mockKopyala(k, h),
  useTekrarKaynagi: (...a: unknown[]) => { mockKaynakArgs = a; return mockKaynakDurumu; },
  useIcerikSehirSecimi: () => ({ data: undefined }),
}));
const mockOlustur = jest.fn(async () => 'yeni');
const mockTarih = { mutateAsync: jest.fn<() => Promise<void>>(async () => undefined), isPending: false };
const mockBos = { data: undefined };
const mockMut = { mutate: jest.fn(), mutateAsync: jest.fn(async () => undefined), isPending: false };
jest.mock('@/features/seyahatler/sorgular', () => ({
  useSeyahatOlustur: () => ({ mutateAsync: mockOlustur, isPending: false }),
  useSeyahatAdiKaydet: () => mockMut,
  // Seyahat kurulduktan sonra taslak, seçilen tarihlerle gelir (tarih değişmedi → yalnız kopya yeniden denenir).
  useSeyahat: (id?: string) =>
    id ? { data: { id, name: 'Bolu gezisi', city_label: 'Bolu', city_place_id: 'p-bolu', lat: 40.7, lng: 31.6, tz: 'Europe/Istanbul', country_code: 'TR', start_date: '2026-12-10', end_date: '2026-12-11' } } : mockBos,
}));
jest.mock('@/features/gunler/sorgular', () => ({
  useGunler: (id?: string) => (id ? { data: [{ id: 'g1' }, { id: 'g2' }] } : mockBos),
  useDuraklar: (id?: string) => (id ? { data: [] } : mockBos),
}));
jest.mock('@/features/mekanlar/sorgular', () => ({
  useMekanlar: (id?: string) => (id ? { data: [] } : mockBos),
  useMekanEkle: () => mockMut,
  useMekanSil: () => mockMut,
  useMekanGuncelle: () => mockMut,
}));
jest.mock('@/features/profil/sorgular', () => ({ useProfil: () => ({ data: { onboarding_done_at: 'x' } }), useProfilGuncelle: () => mockMut }));
jest.mock('@/features/icerik/sorgular', () => ({
  icerikPlaceId: async () => null,
  olayYaz: jest.fn(),
  sehirEslestir: () => null,
  useSehirler: () => ({ data: [] }),
  useYerlerIle: () => ({ data: [] }),
}));
// #574 KK-ek1: sihirbaz yol arkadaşını okur (bu girişte yok).
jest.mock('@/features/arkadaslar/sorgular', () => ({ useArkadaslarim: () => ({ data: [] }) }));
jest.mock('@/features/davet/uygulamaIci', () => ({ useDavetGonder: () => ({ mutateAsync: jest.fn() }) }));
jest.mock('@/features/icerik/yerEkle', () => ({ useYerleriEkle: () => mockMut }));
jest.mock('@/features/icerik/ilOnerileri', () => ({ ilSlugu: () => null, ilEslesmesi: () => null, useIlYerleri: () => mockBos }));
jest.mock('@/features/sihirbaz/planUygula', () => ({ ...jest.requireActual<object>('@/features/sihirbaz/planUygula'), usePlaniUygula: () => mockMut, usePlanOnizlemeOnceligi: () => undefined }));
jest.mock('@/features/sihirbaz/taslak', () => ({
  ...jest.requireActual<object>('@/features/sihirbaz/taslak'),
  useTaslakSehri: () => mockMut,
  useTaslakTarihi: () => mockTarih,
}));
jest.mock('@/components/mekan/MekanPaneli', () => ({ MekanPaneli: () => null }));
jest.mock('@/components/sihirbaz/AdimOnerilenler', () => ({ AdimOnerilenler: () => null }));
jest.mock('@/components/sihirbaz/PlanCubugu', () => ({ PlanCubugu: () => null }));
jest.mock('@/components/sihirbaz/AdimNereye', () => ({ AdimNereye: () => null }));
jest.mock('@/components/sihirbaz/AdimNeZaman', () => {
  const { Pressable: P, Text: T } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    AdimNeZaman: ({ onAralik }: { onAralik: (a: { gidis: string; donus: string }) => void }) => (
      <>
        <P onPress={() => onAralik({ gidis: '2026-12-10', donus: '2026-12-11' })}>
          <T>tarih-sec</T>
        </P>
        <P onPress={() => onAralik({ gidis: '2026-12-20', donus: '2026-12-21' })}>
          <T>tarih-degistir</T>
        </P>
      </>
    ),
  };
});


const bekliyor = (): KaynakDurumu => ({ data: undefined, isError: false, isFetching: true, fetchStatus: 'fetching', refetch: mockRefetch });
const dustu = (): KaynakDurumu => ({ data: undefined, isError: true, isFetching: false, fetchStatus: 'idle', refetch: mockRefetch });
const geldi = (): KaynakDurumu => ({ data: { id: 'kaynak', sehir: mockSehir, ad: 'Bolu gezisi' }, isError: false, isFetching: false, fetchStatus: 'idle', refetch: mockRefetch });

beforeEach(() => {
  mockRefetch.mockClear();
  mockKopyala.mockReset();
  mockRouter.replace.mockClear();
  mockRouter.back.mockClear();
});

describe('#717 Tekrar kur kaynağı beklenirken', () => {
  it('KK1: boş Nereye adımı yok, çark var; geri tuşu çalışır', () => {
    mockKaynakDurumu = bekliyor();
    render(<SihirbazEkrani />);
    expect(screen.UNSAFE_queryByType(ActivityIndicator)).toBeTruthy();
    expect(screen.queryByText(t('sihirbaz.nereye.baslik'))).toBeNull();
    // KK3: bekleme sırasında Devam yok, adım değiştirilemez.
    expect(screen.queryByText(t('sihirbaz.devam'))).toBeNull();
    fireEvent.press(screen.getByLabelText(t('sihirbaz.kapat')));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('KK2: düşerse hata kutusu; "Tekrar dene" yalnız kaynak sorgusunu yeniden çalıştırır', () => {
    mockKaynakDurumu = dustu();
    render(<SihirbazEkrani />);
    expect(screen.getByText(t('sihirbaz.tekrarKaynakHata'))).toBeTruthy();
    expect(screen.queryByText(t('sihirbaz.nereye.baslik'))).toBeNull();
    fireEvent.press(screen.getByText(t('sihirbaz.onerilenler.tekrarDene')));
    expect(mockRefetch).toHaveBeenCalledTimes(1);
    expect(mockOlustur).not.toHaveBeenCalled();
  });

  it('kapalı sorgu (idle, hata yok): bekleme gösterilmez, sonsuz çark olmaz', () => {
    mockKaynakDurumu = { ...bekliyor(), fetchStatus: 'idle', isFetching: false };
    render(<SihirbazEkrani />);
    expect(screen.UNSAFE_queryByType(ActivityIndicator)).toBeNull();
  });

  it('KK3: hatadan sonra kaynak gelince 2. adım açılır ve plan kopyalanır (düz yeni seyahate dönmez)', async () => {
    mockKopyala.mockResolvedValue(3);
    mockKaynakDurumu = dustu();
    const ekran = render(<SihirbazEkrani />);
    fireEvent.press(screen.getByText(t('sihirbaz.onerilenler.tekrarDene')));
    mockKaynakDurumu = geldi();
    ekran.rerender(<SihirbazEkrani />);
    fireEvent.press(await screen.findByText('tarih-sec'));
    fireEvent.press(screen.getByText(t('sihirbaz.devam')));
    await waitFor(() => expect(mockKopyala).toHaveBeenCalledWith('kaynak', 'yeni'));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/seyahat/[id]/(sekmeler)/program', params: { id: 'yeni' } }));
  });
});

describe('#727 Tekrar kur bekleme ve hata ekran okuyucuda', () => {
  const ilkPlatform = Platform.OS;
  const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  beforeEach(() => { duyur.mockClear(); });
  afterEach(() => { Platform.OS = ilkPlatform; });

  it('KK2: bekleme çarkının adı "Gezi bilgileri yükleniyor"', () => {
    mockKaynakDurumu = bekliyor();
    render(<SihirbazEkrani />);
    expect(screen.UNSAFE_getByType(ActivityIndicator).props.accessibilityLabel).toBe(t('sihirbaz.tekrarKaynakYukleniyor'));
    expect(t('sihirbaz.tekrarKaynakYukleniyor')).toBe('Gezi bilgileri yükleniyor');
  });

  it('KK1: ekran kaynağı giriş numarasıyla ister', () => {
    mockKaynakDurumu = bekliyor();
    render(<SihirbazEkrani />);
    expect(mockKaynakArgs).toEqual(['kaynak', '1']);
  });

  it('KK3: iOS\'ta hata görününce bir kez duyurulur; yeniden çizimde tekrar okunmaz', () => {
    Platform.OS = 'ios';
    mockKaynakDurumu = dustu();
    const ekran = render(<SihirbazEkrani />);
    expect(duyur).toHaveBeenCalledTimes(1);
    expect(duyur).toHaveBeenCalledWith(t('sihirbaz.tekrarKaynakHata'));
    ekran.rerender(<SihirbazEkrani />);
    expect(duyur).toHaveBeenCalledTimes(1);
    // Yeniden denemede çark, sonra yine hata: yeni görünüş yeniden duyurulur.
    mockKaynakDurumu = bekliyor();
    ekran.rerender(<SihirbazEkrani />);
    mockKaynakDurumu = dustu();
    ekran.rerender(<SihirbazEkrani />);
    expect(duyur).toHaveBeenCalledTimes(2);
  });

  it('KK3: Android\'de duyuru yok, canlı bölge kalır (iki kez okunmaz)', () => {
    Platform.OS = 'android';
    mockKaynakDurumu = dustu();
    render(<SihirbazEkrani />);
    expect(duyur).not.toHaveBeenCalled();
    expect(screen.getByText(t('sihirbaz.tekrarKaynakHata')).props.accessibilityLiveRegion).toBe('polite');
  });
});
