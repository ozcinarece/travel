// #732: gizlilik seçeneği her ekranda aynı. Profil, Ayarlar ve Profil Düzenle iki seçenek gösterir ("Birlikte gezdiğim
// kişiler", "Yalnız ben"); eski `everyone` kaydı üçünde de "Birlikte gezdiğim kişiler ✓" (seçili) görünür (KK1, KK4). "Herkes"
// hiçbir yerde yok (KK2). Kayıtlı seçeneğe dokunmak `everyone`'ı `friends`'e çevirmez; veri taşınmaz.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import { ProfilV12 } from '@/components/profil/ProfilV12';
import { t } from '@/i18n';
import type { ProfilOzeti } from '@/features/profil/profilV12';
import { profilAnahtari } from '@/features/profil/sorgular';
import type { HaritaGizliligi, Profil } from '@/lib/tipler';

import AyarlarEkrani from '../../../app/ayarlar';
import ProfilDuzenle from '../../../app/profil-duzenle';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-location', () => ({ getForegroundPermissionsAsync: async () => ({ status: 'granted' }) }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('@/lib/izler', () => ({ sonHatayiOku: async () => null, sonHatayiSil: () => undefined }));
jest.mock('@/features/auth/giris', () => ({ cikis: jest.fn() }));
jest.mock('@/features/icerik/sorgular', () => ({ useSehirler: () => ({ data: [] }) }));
jest.mock('@/features/harcama/sorgular', () => ({
  useIbanlar: () => ({ data: new Map() }),
  useIbanKaydet: () => ({ mutateAsync: jest.fn(), isPending: false }),
}));
jest.mock('@/lib/baglanti', () => ({ useCevrimdisi: () => false }));
jest.mock('@/components/paylasim/PaylasimCekmecesi', () => ({ PaylasimCekmecesi: () => null }));
jest.mock('@/features/arkadaslar/sorgular', () => ({ useArkadaslarim: () => ({ data: [] }) }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ece' } }, hazir: true, hesapli: true }) }));
jest.mock('expo-router', () => {
  const { Fragment } = jest.requireActual<typeof import('react')>('react');
  return {
    router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
    Link: Fragment,
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
  };
});

// Sunucu: tek kullanıcının gizlilik ayarı; her `update` kaydedilir.
let mockGizlilik: HaritaGizliligi = 'everyone';
const mockYazilan: { map_visibility?: HaritaGizliligi }[] = [];
// #741 KK1: true iken `update` düşer (sunucu değişmez).
let mockYazmaHatasi = false;
jest.mock('@/lib/supabase', () => {
  const profil = () => ({ id: 'ece', name: 'Ece Özçınar', username: 'ece', photo_url: null, map_visibility: mockGizlilik });
  const zincir = (): Record<string, unknown> => {
    const z: Record<string, unknown> = {};
    z.select = () => z;
    z.eq = () => z;
    z.update = (d: { map_visibility?: HaritaGizliligi }) => {
      mockYazilan.push(d);
      if (mockYazmaHatasi) z.hata = true;
      else if (d.map_visibility) mockGizlilik = d.map_visibility;
      return z;
    };
    z.single = async () => (z.hata ? { data: null, error: { message: 'ağ yok' } } : { data: profil(), error: null });
    z.maybeSingle = async () => ({ data: profil(), error: null });
    return z;
  };
  return {
    supabase: {
      from: () => zincir(),
      rpc: jest.fn(async () => ({ data: { ...mockOzet(), gizlilik: mockGizlilik }, error: null })),
      functions: { invoke: jest.fn() },
    },
  };
});

const mockOzet = (): ProfilOzeti => ({
  id: 'ece',
  ad: 'Ece Özçınar',
  foto: null,
  kendi: true,
  gizlilik: 'everyone',
  harita_acik: true,
  gidilen: [6],
  istek: [],
  benim_istek: null,
  yol_arkadasi: 1,
  rozetler: {},
  geziler: [],
});

let istemci: QueryClient | undefined;
afterEach(() => {
  istemci?.clear();
  mockGizlilik = 'everyone';
  mockYazilan.length = 0;
  mockYazmaHatasi = false;
  jest.clearAllMocks();
});
const ciz = (ekran: React.ReactElement) => {
  istemci = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  istemci.setQueryData(profilAnahtari('ece'), { id: 'ece', name: 'Ece Özçınar', username: 'ece', photo_url: null, map_visibility: mockGizlilik } as Profil);
  return render(<QueryClientProvider client={istemci}>{ekran}</QueryClientProvider>);
};

describe('#732 KK4: eski `everyone` kaydı üç ekranda da "Birlikte gezdiğim kişiler ✓"', () => {
  it('Profil', async () => {
    const e = ciz(<ProfilV12 kisi="ece" />);
    fireEvent.press(await e.findByTestId('profil-gizlilik'));
    expect(await e.findByText('Birlikte gezdiğim kişiler ✓')).toBeTruthy();
    expect(e.getByText('Yalnız ben')).toBeTruthy();
    expect(e.queryByText(/Herkes/)).toBeNull();
  });

  it('Ayarlar: satır değeri ve seçici; aynı seçeneğe dokunmak bir şey yazmaz, "Yalnız ben" yazar', async () => {
    const e = ciz(<AyarlarEkrani />);
    expect(await e.findByText('Birlikte gezdiğim kişiler')).toBeTruthy();
    fireEvent.press(e.getByText('Haritanı kimler görsün'));
    expect(await e.findByText('Birlikte gezdiğim kişiler ✓')).toBeTruthy();
    expect(e.getByText('Yalnız ben')).toBeTruthy();
    expect(e.queryByText(/Herkes|Arkadaşlarım|Sadece ben/)).toBeNull();

    fireEvent.press(e.getByText('Birlikte gezdiğim kişiler ✓'));
    // `mutate` yazmayı bir mikro görev sonra yapar: önce bekle, sonra yazılmadığını doğrula.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(mockYazilan).toHaveLength(0);

    fireEvent.press(e.getByText('Haritanı kimler görsün'));
    fireEvent.press(await e.findByText('Yalnız ben'));
    await waitFor(() => expect(mockGizlilik).toBe('me'));
  });

  it('#741 KK1: Ayarlar\'da kayıt düşerse "Kaydedilemedi" bildirimi; ✓ eski seçenekte kalır', async () => {
    mockYazmaHatasi = true;
    const e = ciz(<AyarlarEkrani />);
    expect(await e.findByText('Birlikte gezdiğim kişiler')).toBeTruthy();
    fireEvent.press(e.getByText('Haritanı kimler görsün'));
    fireEvent.press(await e.findByText('Yalnız ben'));
    expect(await e.findByText(t('profilV12.kaydedilemedi'))).toBeTruthy();
    expect(mockYazilan).toEqual([{ map_visibility: 'me' }]);
    expect(e.getByText('Birlikte gezdiğim kişiler')).toBeTruthy();
    fireEvent.press(e.getByText('Haritanı kimler görsün'));
    expect(await e.findByText('Birlikte gezdiğim kişiler ✓')).toBeTruthy();
    expect(e.queryByText('Yalnız ben ✓')).toBeNull();
  });

  it('Profil Düzenle: iki çip, "Birlikte gezdiğim kişiler" seçili; ona dönmek kaydı değiştirmez', async () => {
    const e = ciz(<ProfilDuzenle />);
    // #741 KK2: çipler tek seçimli grup: radiogroup içinde radio + checked. Grup `accessible` değil (çipler tek tek odaklanır),
    // bu yüzden rolle sorgulanmaz; çipin atalarında aranır.
    const birlikte = await e.findByRole('radio', { name: 'Birlikte gezdiğim kişiler' });
    let ata = birlikte.parent;
    while (ata && ata.props.accessibilityRole !== 'radiogroup') ata = ata.parent;
    expect(ata?.props.accessibilityRole).toBe('radiogroup');
    const yalniz = e.getByRole('radio', { name: 'Yalnız ben' });
    expect(birlikte.props.accessibilityState).toMatchObject({ checked: true });
    expect(yalniz.props.accessibilityState).toMatchObject({ checked: false });
    expect(e.queryByText(/Herkes|Arkadaşlarım|Sadece ben/)).toBeNull();

    // "Yalnız ben"e geçip geri dönünce kayıt yine `everyone`: Kaydet pasif, hiçbir şey yazılmaz.
    fireEvent.press(yalniz);
    await waitFor(() => expect(e.getByRole('radio', { name: 'Yalnız ben' }).props.accessibilityState).toMatchObject({ checked: true }));
    fireEvent.press(e.getByRole('radio', { name: 'Birlikte gezdiğim kişiler' }));
    await waitFor(() => expect(e.getByRole('radio', { name: 'Birlikte gezdiğim kişiler' }).props.accessibilityState).toMatchObject({ checked: true }));
    const kaydet = e.getByRole('button', { name: 'Kaydet' });
    expect(kaydet.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(kaydet);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(mockYazilan).toHaveLength(0);
  });
});
