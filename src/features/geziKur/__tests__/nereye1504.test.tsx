// #1504 "Şehri seç"ten tarih adımına: rehberli şehrin (yayındaki `sehirler` satırı) il satırı Google çözümüne gitmez (KK2, KK5);
// Ürün kararı C (KK2c): il listesi yayında ama şehir satırı taslaksa kimlik `il_sehir_kimlikleri` RPC'sinden gelir, Google'a
// gidilmez; kimlik yoksa bugünkü yol. Rehberli olmayan il ve ilçe bugünkü yoldan (adıyla Google'da) çözülür, istek sayısı
// değişmez (KK3); çözülürken satırda bugünkü çark (KK4); sihirbazın açılma çağrısında test kullanıcısının ölçüm işareti (KK1, yalnız web).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Platform } from 'react-native';

import { GeziKurEkrani } from '@/components/geziKur/GeziKurEkrani';
import { SIHIRBAZ_ISARETI, sihirbazAcilisIsaretle } from '@/features/geziKur/olcum';
import { t } from '@/i18n';

// #1572: il tanıtımı yok (B1 öncesi gibi); il seçimi bugünkü yoldan sihirbazı açar.
jest.mock('@/features/geziKur/ilTanitimi', () => ({ ...jest.requireActual<object>('@/features/geziKur/ilTanitimi'), useIlTanitimi: () => ({ isPending: false, data: null }) }));
jest.mock('@/features/icerik/sehirKapaklari', () => ({
  ...jest.requireActual<object>('@/features/icerik/sehirKapaklari'),
  useSehirKapaklari: () => ({ data: [] }),
}));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
// #1504 KK2c: `il_sehir_kimlikleri` RPC'si (gerçek `useIlKimlikleri`, sahte istemci).
type KimlikSatiri = { il_slug: string; place_id: string | null; tz: string | null; ulke_kodu: string | null; lat: number | null; lng: number | null; google_fetched_at: string | null };
// Damga test anına göre (2 gün önce): sabit tarih 30 gün sonra eskir ve konum boşalırdı.
const TAZE_DAMGA = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
const BOLU_KIMLIGI: KimlikSatiri = { il_slug: 'bolu', place_id: 'ChIJ_test_bolu', tz: 'Europe/Istanbul', ulke_kodu: 'TR', lat: 40.73, lng: 31.6, google_fetched_at: TAZE_DAMGA };
const mockRpc = jest.fn(async (_ad: string): Promise<{ data: KimlikSatiri[] | null; error: Error | null }> => ({ data: [BOLU_KIMLIGI], error: null }));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (ad: string) => mockRpc(ad) } }));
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
  // #1546: il satırı `ilListesiYerleri`'nden sayar; kimlikli, `sira`lı satır.
  useIlYerleri: () => ({ data: [{ id: 'y1', sira: 1, ad: 'Abant Gölü', kategori: 'doga', ilce: null, merkeze_km: null, neden: null, place_id: 'p-1', primary_type: null, lat: null, lng: null }] }),
}));
const mockGoogleIstegi = jest.fn((_g: string) => undefined);
jest.mock('@/features/yerler/api', () => ({
  ...jest.requireActual<object>('@/features/yerler/api'),
  useSehirOnerileri: (g: string) => {
    mockGoogleIstegi(g);
    return { data: undefined, isError: false, isFetching: false };
  },
}));

let istemci: QueryClient;
const render = (el: ReactElement) => rtlRender(<QueryClientProvider client={istemci}>{el}</QueryClientProvider>);
/** Kimlikler önceden yüklenene kadar (yazınca tek istek). */
const kimliklerYuklendi = async () => {
  await waitFor(() => expect(mockRpc).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(istemci.getQueryState(['il-sehir-kimlikleri'])?.status).not.toBe('pending'));
  // React Query gözlemcilere bir sonraki turda bildirir: ekran sonucu görsün.
  await act(async () => new Promise((coz) => setTimeout(coz, 0)));
};
const yaz = (metin: string) => fireEvent.changeText(screen.getByLabelText(t('geziKur.sehirEtiket')), metin);
const isaret = () => (globalThis as unknown as Record<string, { sayi: number; son: number } | undefined>)[SIHIRBAZ_ISARETI];
const asilOS = Platform.OS;

beforeEach(() => {
  mockSehirler = REHBERLI_BOLU;
  jest.clearAllMocks();
  istemci = new QueryClient({ defaultOptions: { queries: { retryDelay: 0, gcTime: Infinity } } });
  delete (globalThis as unknown as Record<string, unknown>)[SIHIRBAZ_ISARETI];
});
afterEach(() => {
  Platform.OS = asilOS;
  istemci.clear();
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
    // Yazarken de Google'a gidilmedi (kendi verimizde eşleşme var). Dolaylı ölçü: ekran `useSehirOnerileri`'ni her çizimde çağırır,
    // Autocomplete kapalıyken boş metinle; boş olmayan bir metinle çağrı, Google'a giden bir öneri isteği demek.
    expect(mockGoogleIstegi).not.toHaveBeenCalledWith(expect.stringMatching(/./));
  });
});

describe('#1504 KK2c · KK5 il listesi yayında, şehir satırı taslak (üretimdeki Bolu)', () => {
  const BOLU_SECIMI = { place_id: 'ChIJ_test_bolu', ad: 'Bolu', ikincil: '', lat: 40.73, lng: 31.6, tz: 'Europe/Istanbul', country_code: 'TR', google_fetched_at: TAZE_DAMGA };
  beforeEach(() => {
    mockSehirler = [];
  });

  it('kimlik önceden yüklü: sihirbaz aynı dokunuşta RPC kimliğiyle açılır, adlaSehirSecimi hiç çağrılmaz, çark yok', async () => {
    const onKendi = jest.fn();
    render(<GeziKurEkrani onKendiRota={onKendi} />);
    yaz('Bolu');
    await kimliklerYuklendi();
    const satir = screen.getByTestId('nereye-satir-0');
    fireEvent.press(satir);
    expect(onKendi).toHaveBeenCalledTimes(1);
    expect(onKendi).toHaveBeenCalledWith({ secim: BOLU_SECIMI, il: 'bolu' }, undefined);
    expect(mockAdla).not.toHaveBeenCalled();
    expect(satir.props.accessibilityState).toEqual(expect.objectContaining({ busy: false }));
    // KK3: tek RPC (kendi veritabanımız), dokunuşta yeni istek yok; Google'a istek yok (`adlaSehirSecimi` çağrılmadı; Autocomplete
    // için dolaylı ölçü: `useSehirOnerileri` yalnız boş metinle, yani kapalı çağrıldı).
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith('il_sehir_kimlikleri');
    expect(mockGoogleIstegi).not.toHaveBeenCalledWith(expect.stringMatching(/./));
  });

  it('kimlikler yüklenirken dokunuş: satırda çark (KK4), aynı istek beklenir, sonra kimlikle açılır; Google yok', async () => {
    let ver: (v: { data: KimlikSatiri[]; error: null }) => void = () => undefined;
    mockRpc.mockImplementationOnce(() => new Promise((coz) => (ver = coz)));
    const onKendi = jest.fn();
    render(<GeziKurEkrani onKendiRota={onKendi} />);
    yaz('Bolu');
    await waitFor(() => expect(mockRpc).toHaveBeenCalledTimes(1));
    fireEvent.press(screen.getByTestId('nereye-satir-0'));
    expect(screen.getByTestId('nereye-satir-0').props.accessibilityState).toEqual(expect.objectContaining({ busy: true }));
    expect(onKendi).not.toHaveBeenCalled();
    await act(async () => ver({ data: [BOLU_KIMLIGI], error: null }));
    await waitFor(() => expect(onKendi).toHaveBeenCalledWith({ secim: BOLU_SECIMI, il: 'bolu' }, undefined));
    expect(mockAdla).not.toHaveBeenCalled();
    expect(mockRpc).toHaveBeenCalledTimes(1);
  });

  it('30 günü geçmiş konum (RPC konumu boş verir): kimlikle, konumsuz açılır', async () => {
    mockRpc.mockResolvedValueOnce({ data: [{ ...BOLU_KIMLIGI, lat: null, lng: null, google_fetched_at: null }], error: null });
    const onKendi = jest.fn();
    render(<GeziKurEkrani onKendiRota={onKendi} />);
    yaz('Bolu');
    await kimliklerYuklendi();
    fireEvent.press(screen.getByTestId('nereye-satir-0'));
    expect(onKendi).toHaveBeenCalledWith({ secim: { ...BOLU_SECIMI, lat: null, lng: null, google_fetched_at: null }, il: 'bolu' }, undefined);
    expect(mockAdla).not.toHaveBeenCalled();
  });

  it.each([
    ['eşleşen şehir yok (satır yok)', { data: [], error: null }],
    ['place_id boş', { data: [{ ...BOLU_KIMLIGI, place_id: null }], error: null }],
    ['RPC hatası', { data: null, error: new Error('ağ') }],
  ])('kimlik yoksa bugünkü yol: %s → adlaSehirSecimi bir kez (Google)', async (_ad, cevap) => {
    mockRpc.mockResolvedValue(cevap as { data: KimlikSatiri[] | null; error: Error | null });
    const onKendi = jest.fn();
    render(<GeziKurEkrani onKendiRota={onKendi} />);
    yaz('Bolu');
    await kimliklerYuklendi();
    fireEvent.press(screen.getByTestId('nereye-satir-0'));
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
    // #1504 KK2c: yayındaki illerin kimliği yazınca önceden yüklenir; Kars'ın kimliği yok → bugünkü yol.
    await kimliklerYuklendi();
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
