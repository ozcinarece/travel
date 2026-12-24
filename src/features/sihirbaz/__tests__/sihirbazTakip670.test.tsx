// #670 sihirbaz takibi 3: büyük yazıda ipucu kesilmez (KK1); kaydedilen yerler gelmeyince söylenir (KK2); ekleme düşerse plan
// kalır (KK3); tarih seçicilerde "bugün" şehrin saatiyle (KK4); etikette yıl (KK5).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { AdimNeZaman, gunEtiketi } from '@/components/sihirbaz/AdimNeZaman';
import { TarihSecici } from '@/components/ui/TarihSecici';
import { t } from '@/i18n';
import { baslikStili } from '@/theme';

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
jest.mock('@/components/mekan/MekanPaneli', () => ({ MekanPaneli: () => null }));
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
  mockOlustur.mockImplementation(async () => 'yeni');
  mockGunKur.mockImplementation(async () => undefined);
  mockSehriKur.mutateAsync.mockImplementation(async () => undefined);
  mockYerEkle.mutateAsync.mockImplementation(async () => undefined);
});
afterEach(() => {
  jest.useRealTimers();
});

const ortak = { onAralik: jest.fn(), tarihsizGun: null, onTarihsizGun: jest.fn() };
/** Saat ilerletmeden yalnız "şimdi"yi sabitler (render ve testing-library zamanlayıcıları gerçek kalır). */
const simdi = (iso: string) =>
  jest.useFakeTimers({ now: new Date(iso), doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame'] });

describe('#670 KK1 büyük yazıda ipucu kesilmez', () => {
  it('ipucu tek satıra sıkıştırılmaz, küçültülmez', () => {
    render(<AdimNeZaman {...ortak} aralik={{ gidis: '2099-01-10', donus: null }} enCokGun={60} />);
    const ipucu = screen.getByTestId('donus-ipucu');
    expect(ipucu.props.children).toBe('Dönüş günü? En çok 60 gün.');
    expect(ipucu.props.numberOfLines).toBeUndefined();
    expect(ipucu.props.adjustsFontSizeToFit).toBeFalsy();
  });

  it('satırın yeri ipucunun görünmez kopyasıyla ayrılı: ipucu yokken de aynı metin yer tutar (takvim kaymaz)', () => {
    const { rerender } = render(<AdimNeZaman {...ortak} aralik={null} enCokGun={60} />);
    const yer = () => screen.getByTestId('donus-ipucu-yeri', { includeHiddenElements: true });
    expect(yer().props.children).toBe('Dönüş günü? En çok 60 gün.');
    expect(yer().props.numberOfLines).toBeUndefined();
    expect(StyleSheet.flatten(yer().props.style)).toMatchObject({ opacity: 0 });
    // Kopya ekran okuyucuya okunmaz; görünen ipucu kopyanın üstünde durur, akışta yer kaplamaz.
    expect(yer().props.importantForAccessibility).toBe('no-hide-descendants');
    expect(yer().props.accessibilityElementsHidden).toBe(true);
    expect(yer().props['aria-hidden']).toBe(true);
    expect(StyleSheet.flatten(screen.getByTestId('donus-ipucu').props.style)).toMatchObject({ position: 'absolute' });
    expect(screen.getByTestId('donus-ipucu').props.children).toBe('');
    rerender(<AdimNeZaman {...ortak} aralik={{ gidis: '2099-01-10', donus: null }} enCokGun={60} />);
    expect(yer().props.children).toBe('Dönüş günü? En çok 60 gün.');
  });
});

const yerlerleBasla = async () => {
  mockParams = { sehir: 's-bolu', yerler: 'y1,y2', n: '1' };
  const ekran = render(<SihirbazEkrani />);
  fireEvent.press(await screen.findByText(t('sihirbaz.devam')));
  fireEvent.press(await screen.findByText(t('sihirbaz.nezaman.belliDegil')));
  return ekran;
};

describe('#670 KK2 ilk kurulumda kaydedilen yerler gelmediyse', () => {
  it('sessizce 3. adıma geçmez, "bilgiler gelmedi" der; yerler gelince Devam ekler ve geçer, yeni seyahat açılmaz', async () => {
    mockYerlerGeldi = false;
    const ekran = await yerlerleBasla();
    fireEvent.press(screen.getByText(t('sihirbaz.devam')));
    expect(await screen.findByText(t('sihirbaz.nereye.veriBekleniyor'))).toBeTruthy();
    // Hâlâ Ne zaman adımında; yer eklenmedi.
    expect(screen.getByText(t('sihirbaz.nezaman.belliMi'))).toBeTruthy();
    expect(mockOlustur).toHaveBeenCalledTimes(1);
    expect(mockYerEkle.mutateAsync).not.toHaveBeenCalled();
    mockYerlerGeldi = true;
    ekran.rerender(<SihirbazEkrani />);
    fireEvent.press(screen.getByText(t('sihirbaz.devam')));
    expect(await screen.findByText(t('sihirbaz.onerilenler.baslik'))).toBeTruthy();
    expect(mockYerEkle.mutateAsync).toHaveBeenCalledTimes(1);
    expect(mockOlustur).toHaveBeenCalledTimes(1);
  });
});

describe('#670 KK3 ekleme düşerse plan kalır', () => {
  it('ilk kurulumda ekleme düşer → 3. adıma geçilir; geri dönüp Devam yerleri yeniden ekler, sonra bir daha eklemez', async () => {
    const ucuncuAdim = () => screen.findByText(t('sihirbaz.onerilenler.baslik'));
    const ikinciAdimaDon = async () => {
      fireEvent.press(screen.getByLabelText(t('sihirbaz.geri')));
      expect(await screen.findByText(t('sihirbaz.nezaman.belliMi'))).toBeTruthy();
    };
    mockYerEkle.mutateAsync.mockRejectedValueOnce(new Error('ağ'));
    await yerlerleBasla();
    fireEvent.press(screen.getByText(t('sihirbaz.devam')));
    // Bugünkü davranış: sessiz geçilir.
    expect(await ucuncuAdim()).toBeTruthy();
    expect(mockYerEkle.mutateAsync).toHaveBeenCalledTimes(1);
    await ikinciAdimaDon();
    fireEvent.press(screen.getByText(t('sihirbaz.devam')));
    expect(await ucuncuAdim()).toBeTruthy();
    expect(mockYerEkle.mutateAsync).toHaveBeenCalledTimes(2);
    expect(mockYerEkle.mutateAsync).toHaveBeenLastCalledWith({ seyahatId: 'yeni', yerler: [expect.objectContaining({ place_id: 'pid-y1' }), expect.objectContaining({ place_id: 'pid-y2' })] });
    expect(mockOlustur).toHaveBeenCalledTimes(1);
    // Bu kez eklendi: plan temizlendi, üçüncü Devam eklemez.
    await ikinciAdimaDon();
    fireEvent.press(screen.getByText(t('sihirbaz.devam')));
    expect(await ucuncuAdim()).toBeTruthy();
    expect(mockYerEkle.mutateAsync).toHaveBeenCalledTimes(2);
  });
});

describe('#670 KK4 tarih seçicide "bugün" seyahatin saatiyle', () => {
  // #702 KK5: hücre etiketi ISO değil, `gunEtiketi` biçiminde ("14 Ocak Perşembe").
  const gunRengi = (gun: string) => StyleSheet.flatten(within(screen.getByLabelText(gunEtiketi(gun, false, 2027))).getByText(String(Number(gun.slice(8)))).props.style).color;

  it('dilim verilmezse İstanbul: UTC 23:30 → ertesi gün, 14 Ocak geçmiş gün', () => {
    simdi('2027-01-14T23:30:00Z');
    render(<TarihSecici acik deger={null} onKapat={jest.fn()} onSec={jest.fn()} />);
    expect(gunRengi('2027-01-14')).toBe(gunRengi('2027-01-13'));
    expect(gunRengi('2027-01-14')).not.toBe(gunRengi('2027-01-16'));
  });

  it('verilen dilim kullanılır (UTC: 14 Ocak bugün, geçmiş değil)', () => {
    simdi('2027-01-14T23:30:00Z');
    render(<TarihSecici acik deger={null} onKapat={jest.fn()} onSec={jest.fn()} tz="UTC" />);
    expect(gunRengi('2027-01-14')).not.toBe(gunRengi('2027-01-13'));
    expect(gunRengi('2027-01-15')).toBe(gunRengi('2027-01-16'));
  });
});

describe('#325 KK2: takvim başlığı ölçekte', () => {
  it('başlık bölüm ölçeği: Figtree 800, 20 / −0,3', () => {
    render(<TarihSecici acik deger={null} onKapat={jest.fn()} onSec={jest.fn()} />);
    expect(StyleSheet.flatten(screen.getByText(t('takvim.baslikGidis')).props.style)).toMatchObject(baslikStili(20));
  });
});

describe('#670 KK5 etikette yıl', () => {
  it('bu yılın dışındaki gün yılıyla okunur, bu yılınki yılsız', () => {
    expect(gunEtiketi('2027-01-02', true, 2026)).toBe('2 Ocak 2027 Cumartesi, seçilemez');
    expect(gunEtiketi('2026-12-30', false, 2026)).toBe('30 Aralık Çarşamba');
  });

  it('takvimde yıl, şehrin "bugün"ünün yılına göre', () => {
    simdi('2026-12-31T22:30:00Z');
    // İstanbul'da 1 Ocak 2027: Ocak günleri yılsız, aralık günleri yıllı.
    render(<AdimNeZaman {...ortak} aralik={null} />);
    expect(screen.getByTestId('gun-2027-01-02').props.accessibilityLabel).toBe('2 Ocak Cumartesi');
    fireEvent.press(screen.getByLabelText(t('sihirbaz.nezaman.oncekiAy')));
    expect(screen.getByTestId('gun-2026-12-30').props.accessibilityLabel).toBe('30 Aralık 2026 Çarşamba, seçilemez');
  });
});
