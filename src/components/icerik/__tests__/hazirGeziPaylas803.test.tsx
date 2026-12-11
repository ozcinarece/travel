// #803 hazır gezi ekranı (`gezi/[slug]`) paylaş linki tarafı: KK1 Paylaş metnindeki link `https://{alan}/r/h/{slug}` (`/gezi/`
// üretilmez); KK2 yığın boşken geri ana sayfaya; KK5 girişten sonra dönüşte (`al=1`) Seyahatime al çekmecesi açık;
// KK9 linkten girişli açılışta `hazir_paylasim_acildi` (gezi kimliğiyle, bir kez), linksiz açılışta yazılmaz.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Share } from 'react-native';

import { t } from '@/i18n';

import GeziEkrani from '../../../app/gezi/[slug]';

const mockParam: Record<string, string> = { slug: 'eskisehirde-bir-gun' };
const mockRouter = { geriVar: false, back: jest.fn(), replace: jest.fn() };
const mockGezinme = { getState: jest.fn((): unknown => undefined), dispatch: jest.fn() };
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: { appDomain: 'tripmate.app' } } } }));
jest.mock('expo-router', () => ({
  // #809 KK+2: hazır gezi ekranı yığını okur ("Hazır gezilere bak").
  useNavigation: () => mockGezinme,
  useRoute: () => ({ key: 'gezi', name: 'gezi/[slug]' }),
  router: {
    navigate: jest.fn(),
    push: jest.fn(),
    replace: (...a: unknown[]) => mockRouter.replace(...a),
    back: () => mockRouter.back(),
    canGoBack: () => mockRouter.geriVar,
  },
  useLocalSearchParams: () => mockParam,
}));
jest.mock('@/features/icerik/sehirKapaklari', () => ({
  ...jest.requireActual<object>('@/features/icerik/sehirKapaklari'),
  useSehirKapaklari: () => ({ data: [] }),
}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } }, hazir: true, hesapli: true }) }));
jest.mock('@/features/mekanlar/sorgular', () => ({
  mekanIdBul: async () => null,
  useMekanlar: () => ({ data: [] }),
  useMekanlariYenile: () => jest.fn(),
  useMekanSil: () => ({ mutate: jest.fn(), mutateAsync: jest.fn(), isPending: false }),
  useMekanGuncelle: () => ({ mutate: jest.fn() }),
}));
jest.mock('@/features/gunler/sorgular', () => ({ useGunler: () => ({ data: [] }), useDuraklar: () => ({ data: [] }) }));
jest.mock('@/features/seyahatler/sorgular', () => ({ useSeyahatler: () => ({ data: [] }) }));
jest.mock('@/features/icerik/yerEkle', () => ({ hedefSeyahatler: (l: unknown[] | undefined) => l ?? [], useYereEkle: () => ({ mutateAsync: jest.fn() }), varsayilanHedef: () => null }));
const GEZI = {
  id: 'gz1',
  slug: 'eskisehirde-bir-gun',
  baslik: 'Eskişehir’de bir gün',
  ozet: null,
  yazi_md: null,
  yazar_ad: 'Editör',
  kapak_url: null,
  gun_sayisi: 1,
  mekan_sayisi: 1,
  amaclar: [],
  created_at: '2026-10-14T17:00:00Z',
  sehirler: { ad: 'Eskişehir', slug: 'eskisehir', kapak_url: null },
  gezi_gunleri: [{ id: 'G1', sira: 1, baslik: null, gezi_duraklari: [{ id: 'd1', sira: 1, place_id: 'p1', ad: 'Atlıhan', kategori: 'museum', sure_dk: 45, lat: 39.7, lng: 30.5 }] }],
};
const mockOlay = jest.fn();
jest.mock('@/features/icerik/sorgular', () => ({
  useGezi: () => ({ data: GEZI, isPending: false, isError: false }),
  useGeziAlinma: () => ({ data: 0 }),
  cozumSebebi: () => null,
  olayYaz: (...a: unknown[]) => mockOlay(...a),
}));
// #1378: davet ve paylaşım yolu olayı `icerik/olay`'dan yazar.
jest.mock('@/features/icerik/olay', () => ({ olayYaz: (...a: unknown[]) => mockOlay(...a) }));
jest.mock('@/features/icerik/fotolar', () => ({
  ...jest.requireActual<object>('@/features/icerik/fotolar'),
  useIcerikCanli: () => ({ data: new Map([['d1', { place_id: 'p1', foto_uri: null }]]) }),
}));
jest.mock('@/features/icerik/mekanBilgileri', () => ({ useIcerikMekanlari: () => ({ mekan: () => undefined, foto: () => null }) }));
jest.mock('@/components/icerik/GeziPlani', () => ({ GeziPlani: () => null }));
// #1058: "Seyahatime al"a giden yol arkadaşları (`arkadas`) sayfadan okunur.
const mockGeziAlProps = jest.fn((_p: { arkadas?: string }) => undefined);
jest.mock('@/components/icerik/GeziAl', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    GeziAl: (p: { acik?: boolean; arkadas?: string }) => {
      mockGeziAlProps(p);
      return p.acik === false ? null : <View testID="gezi-al" />;
    },
  };
});
// Harita bölümündeki geri ve paylaş daireleri (görünüm HazirGeziHaritasi'nda; burada yalnız geri çağrılar).
jest.mock('@/components/icerik/HazirGeziHaritasi', () => {
  const { Pressable, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    HazirGeziHaritasi: ({ onGeri, onPaylas }: { onGeri: () => void; onPaylas: () => void }) => (
      <View>
        <Pressable accessibilityLabel="harita-geri" onPress={onGeri} />
        <Pressable accessibilityLabel="harita-paylas" onPress={onPaylas} />
      </View>
    ),
    KalpDugmesi: () => null,
  };
});
jest.mock('@/components/mekan/MekanPaneli', () => ({ MekanPaneli: () => null }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));

const paylasimOlaylari = () => mockOlay.mock.calls.filter((c) => c[0] === 'hazir_paylasim_acildi');

beforeEach(() => {
  jest.clearAllMocks();
  for (const k of Object.keys(mockParam)) delete mockParam[k];
  mockParam.slug = 'eskisehirde-bir-gun';
  mockRouter.geriVar = false;
});

describe('#803 hazır gezi ekranı', () => {
  it('KK1: Paylaş metnindeki link https://{alan}/r/h/{slug}; /gezi/ biçimi üretilmez', async () => {
    const paylas = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    render(<GeziEkrani />);
    fireEvent.press(screen.getByLabelText('harita-paylas'));
    expect(paylas).toHaveBeenCalledTimes(1);
    const mesaj = (paylas.mock.calls[0][0] as { message: string }).message;
    expect(mesaj).toBe(t('gezi.paylasMetin', { baslik: GEZI.baslik, link: 'https://tripmate.app/r/h/eskisehirde-bir-gun' }));
    expect(mesaj).not.toMatch(/\/gezi\//);
    paylas.mockRestore();
  });

  it('KK5: girişten sonra dönüşte (al=1) Seyahatime al çekmecesi açık; linksiz açılışta kapalı', async () => {
    const { unmount } = render(<GeziEkrani />);
    expect(screen.queryByTestId('gezi-al')).toBeNull();
    unmount();
    mockParam.al = '1';
    mockParam.paylasim = '1';
    render(<GeziEkrani />);
    await act(async () => {});
    expect(screen.getByTestId('gezi-al')).toBeTruthy();
    expect(screen.getByText(t('gezi.al'))).toBeTruthy();
  });

  it('KK9: linkten girişli açılışta hazir_paylasim_acildi gezi kimliğiyle bir kez; linksiz açılışta yazılmaz', async () => {
    const { unmount } = render(<GeziEkrani />);
    await act(async () => {});
    expect(paylasimOlaylari()).toHaveLength(0);
    unmount();
    mockParam.paylasim = '1';
    const ikinci = render(<GeziEkrani />);
    await act(async () => {});
    ikinci.rerender(<GeziEkrani />);
    await act(async () => {});
    expect(paylasimOlaylari()).toEqual([['hazir_paylasim_acildi', 'gz1']]);
  });

  it('KK2: yığın boşken geri ana sayfaya; önceki ekran varsa ona döner', () => {
    render(<GeziEkrani />);
    fireEvent.press(screen.getByLabelText('harita-geri'));
    expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)');
    expect(mockRouter.back).not.toHaveBeenCalled();
    mockRouter.geriVar = true;
    fireEvent.press(screen.getByLabelText('harita-geri'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });
});

describe('#1058 (#574) arkadaşla geliş', () => {
  it('"Nasıl bir gezi?"den gelen `arkadas` "Seyahatime al"a iletilir; arkadaşsız açılışta boş', async () => {
    mockParam.arkadas = 'u1,u2';
    const { unmount } = render(<GeziEkrani />);
    fireEvent.press(screen.getByText(t('gezi.al')));
    await act(async () => {});
    expect(screen.getByTestId('gezi-al')).toBeTruthy();
    expect(mockGeziAlProps).toHaveBeenLastCalledWith(expect.objectContaining({ arkadas: 'u1,u2' }));
    unmount();
    delete mockParam.arkadas;
    mockGeziAlProps.mockClear();
    render(<GeziEkrani />);
    fireEvent.press(screen.getByText(t('gezi.al')));
    await act(async () => {});
    expect(mockGeziAlProps).toHaveBeenLastCalledWith(expect.objectContaining({ arkadas: undefined }));
  });
});
