// #1448 KK4: sihirbazın haritası ilk açılışta gri ve zeminsizdi; Maps JS yalnız harita adımı çizilince yüklenmeye başlıyordu
// (seyahat kurulurken hiç yüklenmiyordu). "Devam"a dokunulunca, seyahat kurulurken (harita adımı açılmadan) ön yükleme başlar.
// Düzeltme geri alınırsa (ön yükleme yok) bu test düşer.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { t } from '@/i18n';

import SihirbazEkrani from '../../../app/(tabs)/yeni';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/features/geziKur/kurTercihleri', () => ({ ...jest.requireActual<object>('@/features/geziKur/kurTercihleri'), useIlgiAlanlari: () => ({ data: undefined, isPending: false }), useOnerilenUsler: () => ({ data: undefined, isPending: false }), useKurTercihleriKaydet: () => ({ mutateAsync: jest.fn() }) }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } }, hazir: true, hesapli: true }) }));
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));

const mockSehir = { place_id: 'p-bolu', ad: 'Bolu', ikincil: '', lat: 40.7, lng: 31.6, tz: 'Europe/Istanbul', country_code: 'TR' };
const mockKars = { place_id: 'p-kars', ad: 'Kars', ikincil: '', lat: 40.6, lng: 43.1, tz: 'Europe/Istanbul', country_code: 'TR' };
let mockKaynakSehir: typeof mockSehir = mockSehir;
const mockKopyala = jest.fn<(k: string, h: string) => Promise<number>>();
jest.mock('@/features/sihirbaz/girisler', () => ({
  seyahatiKopyala: (k: string, h: string) => mockKopyala(k, h),
  useTekrarKaynagi: (id?: string) => ({ data: id ? { id: 'kaynak', sehir: mockKaynakSehir, ad: 'Bolu gezisi' } : undefined }),
  useIcerikSehirSecimi: () => ({ data: mockSehir }),
  yeniGirisNo: () => '1',
}));
const mockOlustur = jest.fn<() => Promise<string>>(async () => 'yeni');
const mockBos = { data: undefined };
const mockMut = { mutate: jest.fn(), mutateAsync: jest.fn(async () => undefined), isPending: false };
const mockSehriKur = { mutateAsync: jest.fn<() => Promise<void>>(async () => undefined), isPending: false };
const mockTarihKur = { mutateAsync: jest.fn<(a: { seyahatId: string; secim: unknown }) => Promise<void>>(async () => undefined), isPending: false };
const mockGunKur = jest.fn<(id: string, n: number) => Promise<void>>(async () => undefined);
const mockYerEkle = { mutateAsync: jest.fn<(a: { seyahatId: string; yerler: { place_id: string | null }[] }) => Promise<void>>(async () => undefined), isPending: false };
let mockMekanlar: { id: string; place_id: string }[] = [];
jest.mock('@/features/seyahatler/sorgular', () => ({
  useSeyahatOlustur: () => ({ mutateAsync: mockOlustur, isPending: false }),
  useSeyahatAdiKaydet: () => mockMut,
  useSeyahat: (id?: string) =>
    id ? { data: { id, name: 'Bolu gezisi', city_label: 'Bolu', city_place_id: 'p-bolu', lat: 40.7, lng: 31.6, tz: 'Europe/Istanbul', country_code: 'TR', start_date: null, end_date: null } } : mockBos,
}));
jest.mock('@/features/gunler/sorgular', () => ({
  useGunler: (id?: string) => (id ? { data: [{ id: 'g1' }] } : mockBos),
  useDuraklar: (id?: string) => (id ? { data: [] } : mockBos),
}));
jest.mock('@/features/mekanlar/sorgular', () => ({
  useMekanlar: (id?: string) => (id ? { data: mockMekanlar } : mockBos),
  useMekanEkle: () => mockMut,
  useMekanSil: () => mockMut,
  useMekanGuncelle: () => mockMut,
}));
jest.mock('@/features/profil/sorgular', () => ({ useProfil: () => ({ data: { onboarding_done_at: 'x' } }), useProfilGuncelle: () => mockMut }));
const mockKaydedilenler = [
  { id: 'y1', kategori: 'museum', lat: 40.7, lng: 31.6, sehirler: { ad: 'Bolu' } },
  { id: 'y2', kategori: 'park', lat: 40.71, lng: 31.61, sehirler: { ad: 'Bolu' } },
];
let mockYerlerGeldi = true;
const mockYerVerisi = () => (mockYerlerGeldi ? mockKaydedilenler : undefined);
jest.mock('@/features/icerik/sorgular', () => ({
  icerikPlaceId: async (y: { id: string }) => `pid-${y.id}`,
  olayYaz: jest.fn(),
  sehirEslestir: () => null,
  useSehirler: () => ({ data: [] }),
  useYerlerIle: (idler: string[]) => ({ data: idler.length ? mockYerVerisi() : [] }),
}));
jest.mock('@/features/arkadaslar/sorgular', () => ({ useArkadaslarim: () => ({ data: [] }) }));
jest.mock('@/features/davet/uygulamaIci', () => ({ useDavetGonder: () => ({ mutateAsync: jest.fn() }) }));
jest.mock('@/features/icerik/yerEkle', () => ({ useYerleriEkle: () => mockYerEkle }));
jest.mock('@/features/icerik/ilOnerileri', () => ({ ilSlugu: () => null, ilEslesmesi: () => null, useIlYerleri: () => mockBos }));
jest.mock('@/features/sihirbaz/planUygula', () => ({ ...jest.requireActual<object>('@/features/sihirbaz/planUygula'), usePlaniUygula: () => mockMut, usePlanOnizlemeOnceligi: () => undefined }));
jest.mock('@/features/sihirbaz/taslak', () => ({
  ...jest.requireActual<object>('@/features/sihirbaz/taslak'),
  tarihsizGunleriKur: (id: string, n: number) => mockGunKur(id, n),
  useTaslakSehri: () => mockSehriKur,
  useTaslakTarihi: () => mockTarihKur,
}));
// #1448: ön yükleme bileşeni işaretlenir (web'de Maps JS yükleyicisi; burada yalnız çizilip çizilmediği).
jest.mock('@/components/harita/haritaOnYukleme', () => {
  const { View: V } = jest.requireActual<typeof import('react-native')>('react-native');
  return { HaritaOnYukleme: () => <V testID="harita-on-yukleme" /> };
});
jest.mock('@/components/mekan/MekanPaneli', () => ({ MekanPaneli: () => null }));
jest.mock('@/components/sihirbaz/AdimIlOnerileri', () => ({ AdimIlOnerileri: () => null }));
jest.mock('@/components/sihirbaz/AdimOnerilenler', () => ({ AdimOnerilenler: () => null }));
jest.mock('@/components/sihirbaz/PlanCubugu', () => ({ PlanCubugu: () => null }));
jest.mock('@/components/sihirbaz/AdimNereye', () => {
  const { Pressable: P, Text: T } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    AdimNereye: ({ onSehir }: { onSehir: (s: typeof mockKars) => void }) => (
      <P onPress={() => onSehir(mockKars)}>
        <T>kars-sec</T>
      </P>
    ),
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockKaynakSehir = mockSehir;
  mockMekanlar = [];
  mockYerlerGeldi = true;
});

describe('#1448 Maps JS ön yüklemesi', () => {
  it('"Devam"la seyahat kurulurken başlar; harita adımı açılmadan önce', async () => {
    let kur: (id: string) => void = () => undefined;
    mockOlustur.mockImplementation(() => new Promise<string>((r) => (kur = r)));
    mockParams = { sehir: 's-bolu', yerler: 'y1,y2', n: '1' };
    render(<SihirbazEkrani />);
    fireEvent.press(await screen.findByText(t('sihirbaz.devam')));
    fireEvent.press(await screen.findByText(t('sihirbaz.nezaman.belliDegil')));
    // Tarih seçilirken henüz yüklenmez.
    expect(screen.queryByTestId('harita-on-yukleme')).toBeNull();
    fireEvent.press(screen.getByText(t('sihirbaz.devam')));
    // Seyahat kuruluyor (istek sürüyor), harita adımı daha açılmadı: yükleme başladı.
    expect(await screen.findByTestId('harita-on-yukleme')).toBeTruthy();
    expect(screen.queryByText(t('sihirbaz.onerilenler.baslik'))).toBeNull();
    expect(mockOlustur).toHaveBeenCalledTimes(1);
    await act(async () => kur('yeni'));
    expect(await screen.findByText(t('sihirbaz.onerilenler.baslik'))).toBeTruthy();
  });
});
