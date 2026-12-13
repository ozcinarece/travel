// #1504 "Şehri seç"ten tarih adımına: rehberli şehrin (yayındaki `sehirler` satırı) il satırı Google çözümüne gitmez (KK2, KK5);
// rehberli olmayan il ve ilçe bugünkü yoldan (adıyla Google'da) çözülür, istek sayısı değişmez (KK3); çözülürken satırda bugünkü
// çark (KK4); sihirbazın açılma çağrısında test kullanıcısının ölçüm işareti (KK1, yalnız web).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { GeziKurEkrani } from '@/components/geziKur/GeziKurEkrani';
import { SIHIRBAZ_ISARETI, sihirbazAcilisIsaretle } from '@/features/geziKur/olcum';
import { t } from '@/i18n';

jest.mock('@/features/icerik/sehirKapaklari', () => ({
  ...jest.requireActual<object>('@/features/icerik/sehirKapaklari'),
  useSehirKapaklari: () => ({ data: [] }),
}));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } }, hazir: true, hesapli: true }) }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), navigate: jest.fn(), canGoBack: () => true },
}));
jest.mock('@/features/icerik/kesfetAkisi', () => ({
  ...jest.requireActual<object>('@/features/icerik/kesfetAkisi'),
  useKesfetAkisi: () => ({ data: [], isLoading: false, isError: false }),
}));
jest.mock('@/features/arkadaslar/sorgular', () => ({ useArkadasPaylasimlari: () => ({ data: [] }), useArkadaslarim: () => ({ data: [] }) }));
// Varsayılan: Bolu rehberli (yayındaki `sehirler` satırı); Kars ve Mudurnu yalnız il / ilçe tablosunda. Üretimdeki Bolu (il listesi
// yayında, `sehirler` satırı görünmüyor) için `mockSehirler = []` ("#1504 KK2 açık" testi).
const REHBERLI_BOLU = [{ id: 's-bolu', ad: 'Bolu', slug: 'bolu' }];
let mockSehirler: { id: string; ad: string; slug: string }[] = REHBERLI_BOLU;
jest.mock('@/features/icerik/sorgular', () => ({ useSehirler: () => ({ data: mockSehirler, isLoading: false }) }));

const mockSecim = { place_id: 'p-x', ad: 'Kars', ikincil: 'Türkiye', lat: 40.6, lng: 43.1, tz: 'Europe/Istanbul', country_code: 'TR' };
const mockAdla = jest.fn(async (_ad: string, _girdi?: string): Promise<typeof mockSecim> => mockSecim);
jest.mock('@/features/sihirbaz/girisler', () => ({
  adlaSehirSecimi: (ad: string, girdi?: string) => mockAdla(ad, girdi),
  sehirSecimi: jest.fn(),
  icerikSehirSecimi: jest.fn(),
  useIcerikSehirSecimi: () => ({ data: undefined }),
}));
jest.mock('@/features/icerik/ilOnerileri', () => ({
  ...jest.requireActual<object>('@/features/icerik/ilOnerileri'),
  useIlYerleri: () => ({ data: [{ ad: 'Abant Gölü' }] }),
}));
const mockGoogleIstegi = jest.fn((_g: string) => undefined);
jest.mock('@/features/yerler/api', () => ({
  ...jest.requireActual<object>('@/features/yerler/api'),
  useSehirOnerileri: (g: string) => {
    mockGoogleIstegi(g);
    return { data: undefined, isError: false, isFetching: false };
  },
}));

const yaz = (metin: string) => fireEvent.changeText(screen.getByLabelText(t('geziKur.sehirEtiket')), metin);
const isaret = () => (globalThis as unknown as Record<string, { sayi: number; son: number } | undefined>)[SIHIRBAZ_ISARETI];
const asilOS = Platform.OS;

beforeEach(() => {
  mockSehirler = REHBERLI_BOLU;
  jest.clearAllMocks();
  delete (globalThis as unknown as Record<string, unknown>)[SIHIRBAZ_ISARETI];
});
afterEach(() => {
  Platform.OS = asilOS;
});

describe('#1504 KK5 rehberli (yayındaki sehirler satırı olan) il', () => {
  it('rehberli il satırı: sihirbaz aynı dokunuşta açılır, adlaSehirSecimi hiç çağrılmaz, çark yok', () => {
    const onKendi = jest.fn();
    render(<GeziKurEkrani onKendiRota={onKendi} />);
    yaz('Bolu');
    const satir = screen.getByTestId('nereye-satir-0');
    fireEvent.press(satir);
    // Açılma çağrısının biçimi nereye1058.test.tsx'te; burada yalnız beklemeden açıldığı ve Google'a gidilmediği.
    expect(onKendi).toHaveBeenCalledTimes(1);
    expect(mockAdla).not.toHaveBeenCalled();
    expect(satir.props.accessibilityState).toEqual(expect.objectContaining({ busy: false }));
    // Yazarken de Google'a gidilmedi (kendi verimizde eşleşme var).
    expect(mockGoogleIstegi).not.toHaveBeenCalledWith(expect.stringMatching(/./));
  });
});

describe('#1504 KK2 açık: üretimdeki durum', () => {
  it('#1504 KK2 açık: il listesi yayında ama sehirler satırı görünmüyor → bugün adlaSehirSecimi bir kez çağrılır (Google)', async () => {
    // Üretimdeki Bolu (koşu 29): satır yalnız il tablosundan, `sehir` yok. KK2 karşılanınca bu test değişmeli.
    mockSehirler = [];
    const onKendi = jest.fn();
    render(<GeziKurEkrani onKendiRota={onKendi} />);
    yaz('Bolu');
    fireEvent.press(screen.getByTestId('nereye-satir-0'));
    expect(onKendi).not.toHaveBeenCalled();
    expect(mockAdla).toHaveBeenCalledTimes(1);
    expect(mockAdla).toHaveBeenCalledWith('Bolu', 'Bolu');
    await waitFor(() => expect(onKendi).toHaveBeenLastCalledWith({ secim: mockSecim }, undefined));
  });
});

describe('#1504 KK3 · KK4 rehberli olmayan il ve ilçe bugünkü yoldan', () => {
  it('Kars (yalnız il tablosunda): adıyla bir kez çözülür; çözülürken satırda çark, sonra tarih adımı', async () => {
    let bitir: (s: typeof mockSecim) => void = () => undefined;
    mockAdla.mockImplementationOnce(() => new Promise((coz) => (bitir = coz)));
    const onKendi = jest.fn();
    render(<GeziKurEkrani onKendiRota={onKendi} />);
    yaz('Kars');
    fireEvent.press(screen.getByTestId('nereye-satir-0'));
    expect(mockAdla).toHaveBeenCalledTimes(1);
    expect(mockAdla).toHaveBeenCalledWith('Kars', 'Kars');
    // KK4: bugünkü `mesgul` göstergesi (çözüm sürerken satır meşgul).
    expect(screen.getByTestId('nereye-satir-0').props.accessibilityState).toEqual(expect.objectContaining({ busy: true }));
    expect(onKendi).not.toHaveBeenCalled();
    // İkinci dokunuş ikinci istek açmaz.
    fireEvent.press(screen.getByTestId('nereye-satir-0'));
    expect(mockAdla).toHaveBeenCalledTimes(1);
    await act(async () => bitir(mockSecim));
    await waitFor(() => expect(onKendi).toHaveBeenLastCalledWith({ secim: mockSecim }, undefined));
    expect(screen.getByTestId('nereye-satir-0').props.accessibilityState).toEqual(expect.objectContaining({ busy: false }));
  });

  it('Mudurnu (ilçe): il adıyla çözülür', async () => {
    const onKendi = jest.fn();
    render(<GeziKurEkrani onKendiRota={onKendi} />);
    yaz('Mudurnu');
    fireEvent.press(screen.getByTestId('nereye-satir-0'));
    expect(mockAdla).toHaveBeenCalledWith('Mudurnu', 'Mudurnu, Bolu');
    await waitFor(() => expect(onKendi).toHaveBeenCalledTimes(1));
  });
});

describe('#1504 KK1 ölçüm işareti', () => {
  it('web: sihirbazın açılma çağrısında sayaç ve sayfa saati; native: yazılmaz', () => {
    Platform.OS = 'ios';
    sihirbazAcilisIsaretle();
    expect(isaret()).toBeUndefined();
    Platform.OS = 'web';
    sihirbazAcilisIsaretle();
    sihirbazAcilisIsaretle();
    expect(isaret()).toEqual({ sayi: 2, son: expect.any(Number) });
  });

  it('web: rehberli satırda ve Google çözümünden sonra işaret, açılma çağrısıyla aynı anda', async () => {
    Platform.OS = 'web';
    const onKendi = jest.fn(() => expect(isaret()?.sayi).toBeGreaterThan(0));
    render(<GeziKurEkrani onKendiRota={onKendi} />);
    yaz('Bolu');
    fireEvent.press(screen.getByTestId('nereye-satir-0'));
    expect(isaret()?.sayi).toBe(1);
    yaz('Kars');
    fireEvent.press(screen.getByTestId('nereye-satir-0'));
    await waitFor(() => expect(onKendi).toHaveBeenCalledTimes(2));
    expect(isaret()?.sayi).toBe(2);
  });
});
