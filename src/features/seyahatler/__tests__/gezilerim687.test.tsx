// #687 Gezilerim v14 (UX önerileri kanvası › "Gezilerim v14 · ONAYLI": `Gezilerim_v14_Dolu` · `Gezilerim_v14_Bos`).
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { ArkadasPaylasimi } from '@/features/arkadaslar/sorgular';
import type { GelenDavet } from '@/features/davet/uygulamaIci';
import {
  arkadaslarNerede,
  arkadaslarNeredeMetni,
  davetAltV14,
  davetleriBol,
  ekipKisileri,
  gecmisAltV14,
  gezilerimBolumleri,
  kisiRengi,
  simdiBasligi,
  yaklasanAltV14,
} from '@/features/seyahatler/gezilerim';
import { kimlerleKisileri, kimlerleSecilenler } from '@/features/geziKur/kimlerle';
import { SimdiKarti, YaklasanKarti } from '@/components/seyahatler/GezilerimV14';
import { gezilerimV14 } from '@/theme';
import type { SeyahatOzet } from '@/lib/tipler';
import { dikeyKaydirmaIcerigi, duzStil, hostCocuklar, stilY, stilYuksekligi } from '@/testYardim/yerlesim';

import GezilerimEkrani from '../../../app/(tabs)/(menu)/seyahatler';
import GezilerimTumuEkrani from '../../../app/gezilerim-tumu';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
// #1000 inceleme 2 · 2: hesapsız oturum (liste sorgusu kapalı) için değiştirilebilir.
let mockHesapli = true;
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } }, hazir: true, hesapli: mockHesapli }) }));
jest.mock('@/lib/baglanti', () => ({ useCevrimdisi: () => false }));
jest.mock('@/lib/anaSayfa', () => ({ useAnaSayfaBolumleri: () => ({ data: [], isPending: false }) }));
jest.mock('@/features/profil/sorgular', () => ({ useProfil: () => ({ data: { name: 'Ece Ö' } }) }));
// #1000: şehir kapakları (RPC); inceleme 2 · 1: iskelet bunları beklemez (yükleniyor da olsa içerik çizilir).
let mockKapakYukleniyor = false;
jest.mock('@/features/icerik/sehirKapaklari', () => ({
  ...jest.requireActual<object>('@/features/icerik/sehirKapaklari'),
  useSehirKapaklari: () => (mockKapakYukleniyor ? { data: undefined, isLoading: true } : { data: [], isLoading: false }),
}));
jest.mock('@/features/icerik/sorgular', () => ({ ...jest.requireActual<object>('@/features/icerik/sorgular'), useSehirler: () => ({ data: [] }) }));
jest.mock('@/features/davet/sorgular', () => ({ useSeyahattenAyril: () => ({ mutateAsync: jest.fn() }) }));
jest.mock('@/components/paylasim/PaylasimCekmecesi', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { PaylasimCekmecesi: ({ seyahat }: { seyahat: { id: string } }) => <Text testID="paylasim-cekmecesi">{seyahat.id}</Text> };
});
let mockAkis: ArkadasPaylasimi[] = [];
jest.mock('@/features/arkadaslar/sorgular', () => ({ useArkadasPaylasimlari: () => ({ data: mockAkis }) }));
let mockDavetler: GelenDavet[] = [];
let mockDavetYukleniyor = false;
let mockParam: { bolum?: string } = {};
const mockReddet = jest.fn();
const mockKatil = jest.fn();
jest.mock('@/features/davet/uygulamaIci', () => ({
  ...jest.requireActual<object>('@/features/davet/uygulamaIci'),
  useDavetlerim: () => ({ data: mockDavetler }),
  useDavetEylemleri: () => ({ davetler: mockDavetler, yukleniyor: mockDavetYukleniyor, yenile: jest.fn(), katil: mockKatil, katilan: null, reddet: mockReddet, geriAl: jest.fn(), bekleyen: null }),
}));
let mockSorgu: { data?: SeyahatOzet[]; isError?: boolean; isFetching?: boolean; isLoading?: boolean; fetchStatus?: string } = { data: [] };
const mockYenile = jest.fn();
jest.mock('@/features/seyahatler/sorgular', () => ({
  useSeyahatler: () => ({ ...mockSorgu, refetch: mockYenile, isRefetching: false }),
  useSeyahatSil: () => ({ mutateAsync: jest.fn() }),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParam,
  useNavigation: () => ({ setOptions: jest.fn() }),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
const { router: mockRouter } = jest.requireMock<{ router: Record<'push' | 'navigate' | 'back', jest.Mock> }>('expo-router');

const tz = 'Europe/Istanbul';
const uye = (user_id: string, display_name: string, guest = false) => ({ user_id, role: user_id === 'ben' ? 'owner' : 'member', display_name, guest });
const seyahat = (id: string, city_label: string, start_date: string | null, end_date: string | null, members = [uye('ben', 'Ece Ö'), uye('ayse', 'Ayşe K')]) =>
  ({ id, name: null, city_label, start_date, end_date, tz, members, places: [{ count: 4 }], stays: [], hotel_place_id: null, created_at: '2026-01-01' }) as unknown as SeyahatOzet;
const davet = (id: string, extra: Partial<GelenDavet> = {}): GelenDavet => ({
  id,
  trip_id: `t-${id}`,
  davet_eden_ad: 'Deniz',
  davet_eden_foto: null,
  ad: null,
  sehir: 'Bozcaada',
  start_date: '2099-12-13',
  end_date: '2099-12-14',
  gun_sayisi: 2,
  kisiler: [
    { sira: 0, ad: 'Deniz', foto: null },
    { sira: 1, ad: 'Mert', foto: null },
  ],
  olusturuldu: '2026-11-01',
  ...extra,
});
const paylasim = (id: string, paylasan: string, ad: string, sehir: string) => ({ id, paylasan, paylasan_ad: ad, foto: null, sehir }) as unknown as ArkadasPaylasimi;

let istemci: QueryClient | undefined;
afterEach(() => {
  istemci?.clear();
  mockAkis = [];
  mockDavetler = [];
  mockDavetYukleniyor = false;
  mockSorgu = { data: [] };
  mockParam = {};
  mockHesapli = true;
  mockKapakYukleniyor = false;
  jest.clearAllMocks();
});
const ciz = () => {
  istemci = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={istemci}>
      <GezilerimEkrani />
    </QueryClientProvider>,
  );
};

describe('saf kurallar', () => {
  // 21 Kasım 22:30 UTC = İstanbul'da 22 Kasım.
  const an = new Date('2026-11-21T22:30:00Z');

  it('KK4: yaklaşanda tarihliler tarih sırasıyla önce, tarihsizler ("Tarih bekliyor") en sonda; süren ayrı', () => {
    const b = gezilerimBolumleri(
      [seyahat('tarihsiz', 'Urla', null, null), seyahat('uzak', 'Mardin', '2027-03-01', '2027-03-02'), seyahat('yakin', 'Kapadokya', '2026-12-06', '2026-12-08'), seyahat('suren', 'Bursa', '2026-11-21', '2026-11-24')],
      an,
    );
    expect(b.simdi.map((s) => s.id)).toEqual(['suren']);
    expect(b.yaklasan.map((s) => s.id)).toEqual(['yakin', 'uzak', 'tarihsiz']);
    expect(yaklasanAltV14(b.yaklasan[0], an)).toBe('6 Aralık · 14 gün kaldı');
    expect(yaklasanAltV14(b.yaklasan[2], an)).toBe('Tarih bekliyor');
  });

  it('KK5: geçmiş yeniden eskiye, ilk 3; toplam "Tümü (N)" için', () => {
    const b = gezilerimBolumleri(
      [
        seyahat('eylul', 'Datça', '2026-09-01', '2026-09-04'),
        seyahat('kasim', 'Eskişehir', '2026-11-10', '2026-11-15'),
        seyahat('mayis', 'Edirne', '2026-05-01', '2026-05-02'),
        seyahat('ekim', 'Konya', '2026-10-01', '2026-10-02'),
      ],
      an,
    );
    expect(b.gecmis.map((s) => s.id)).toEqual(['kasim', 'ekim', 'eylul']);
    expect(b.gecmisToplam).toBe(4);
    expect(gecmisAltV14(b.gecmis[0], 2026)).toBe('Kasım · 6 gün');
    expect(gecmisAltV14(seyahat('x', 'X', '2025-11-10', '2025-11-11'), 2026)).toBe('Kasım 2025 · 2 gün');
  });

  it('KK3: "{şehir} · N. gün" trips.tz ile (cihaz saatiyle değil)', () => {
    // UTC'de hâlâ 21 Kasım; İstanbul'da 22 Kasım → 2. gün.
    expect(simdiBasligi(seyahat('s', 'Bursa', '2026-11-21', '2026-11-24'), an)).toBe('Bursa · 2. gün');
    expect(simdiBasligi({ ...seyahat('s', 'Bursa', '2026-11-21', '2026-11-24'), tz: 'America/New_York' }, an)).toBe('Bursa · 1. gün');
  });

  it('KK2: en çok 2 davet + "Tüm davetler"; tarih yoksa "Tarih belli değil"', () => {
    expect(davetleriBol([1, 2])).toEqual({ gorunen: [1, 2], fazla: false });
    expect(davetleriBol([1, 2, 3])).toEqual({ gorunen: [1, 2], fazla: true });
    expect(davetAltV14(davet('a'))).toBe('13–14 Aralık · 2 gün');
    expect(davetAltV14(davet('b', { start_date: null, end_date: null, gun_sayisi: 3 }))).toBe('Tarih belli değil · 3 gün');
  });

  it('KK7: ekip = benden başka, misafir olmayan üyeler; "Kimlerle?" en çok 3 yuvarlak, ekibin hepsi seçili', () => {
    expect(ekipKisileri(seyahat('x', 'X', null, null, [uye('ben', 'Ece'), uye('ayse', 'Ayşe'), uye('misafir', 'Misafir', true), uye('mert', 'Mert')]), 'ben')).toEqual(['ayse', 'mert']);
    const a = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ user_id: id, ad: id, foto: null, misafir: false }));
    const ilk = ['b', 'c', 'd', 'e'];
    const kisiler = kimlerleKisileri(a, ilk);
    expect(kisiler.map((k) => k.id)).toEqual(['b', 'c', 'd']);
    expect(kimlerleSecilenler(a, kisiler, ilk, new Set(ilk)).map((k) => k.id)).toEqual(['b', 'c', 'd', 'e']);
  });

  it('KK6: arkadaşlar satırı akışın ilk 2 farklı kişisi; "Ayşe Mardin\'de, Mert Safranbolu\'da"', () => {
    const k = arkadaslarNerede([paylasim('1', 'a', 'Ayşe Kaya', 'Mardin'), paylasim('2', 'a', 'Ayşe Kaya', 'Urla'), paylasim('3', 'm', 'Mert', 'Safranbolu'), paylasim('4', 'd', 'Deniz', 'Datça')]);
    expect(k.map((x) => x.id)).toEqual(['a', 'm']);
    expect(arkadaslarNeredeMetni(k)).toBe("Ayşe Mardin'de, Mert Safranbolu'da");
    expect(arkadaslarNerede([])).toEqual([]);
  });
});

describe('ekran', () => {
  it('KK1–KK5: başlık, + Yeni gezi, en çok 2 davet + Tüm davetler, Şimdi, Yaklaşan ızgara, Geçmiş ilk 3 + Tümü (N)', async () => {
    mockDavetler = [davet('a'), davet('b'), davet('c')];
    mockSorgu = {
      data: [
        seyahat('suren', 'Bursa', '2000-01-01', '2999-12-31'),
        seyahat('gelecek', 'Kapadokya', '2999-01-12', '2999-01-14'),
        seyahat('taslak', 'Urla', null, null),
        seyahat('g1', 'Eskişehir', '2026-11-01', '2026-11-06'),
        seyahat('g2', 'Datça', '2026-09-01', '2026-09-04'),
        seyahat('g3', 'Konya', '2026-08-01', '2026-08-02'),
        seyahat('g4', 'Edirne', '2026-05-01', '2026-05-02'),
      ],
    };
    const ekran = ciz();
    expect(ekran.getByRole('header', { name: 'Gezilerim' })).toBeTruthy();
    // #597 KK2: ♥ Kaydettiklerim yalnız Keşfet'in üst çubuğunda.
    expect(ekran.queryByRole('button', { name: 'Kaydettiklerim' })).toBeNull();
    const yeni = ekran.getByTestId('gezilerim-yeni');
    expect(StyleSheet.flatten(yeni.props.style)).toMatchObject({ height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: '#152a6b' });
    fireEvent.press(yeni);
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/(tabs)/yeni', params: { n: expect.any(String) } });

    // KK2
    expect(ekran.getByTestId('davet-satiri-a')).toBeTruthy();
    expect(ekran.getByTestId('davet-satiri-b')).toBeTruthy();
    expect(ekran.queryByTestId('davet-satiri-c')).toBeNull();
    expect(ekran.getAllByText("Deniz seni Bozcaada'ya çağırıyor")).toHaveLength(2);
    fireEvent.press(ekran.getAllByText('Şimdi değil')[0]);
    expect(mockReddet).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
    fireEvent.press(ekran.getAllByRole('button', { name: 'Katıl' })[1]);
    expect(mockKatil).toHaveBeenCalledWith(expect.objectContaining({ id: 'b' }));
    fireEvent.press(ekran.getByText('Tüm davetler'));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/gezilerim-tumu', params: { bolum: 'davetler' } });

    // KK3
    const simdi = ekran.getByTestId('gezilerim-simdi');
    expect(StyleSheet.flatten(simdi.props.style)).toMatchObject({ height: 168, borderRadius: 20 });
    expect(ekran.getByText('Şimdi')).toBeTruthy();
    expect(ekran.getByText(/^Bursa · \d+\. gün$/)).toBeTruthy();
    expect(ekran.getByText('Aç')).toBeTruthy();

    // KK4: tarihsiz en sonda
    expect(ekran.getByText('Yaklaşan')).toBeTruthy();
    expect(StyleSheet.flatten(ekran.getByTestId('gezilerim-yaklasan-gelecek').props.style)).toMatchObject({ height: 176, borderRadius: 18 });
    expect(ekran.getByText('Tarih bekliyor')).toBeTruthy();
    expect(ekran.getByText(/^12 Ocak · \d+ gün kaldı$/)).toBeTruthy();
    const yaklasanlar = ekran.getAllByTestId(/^gezilerim-yaklasan-/).map((n) => n.props.testID);
    expect(yaklasanlar).toEqual(['gezilerim-yaklasan-gelecek', 'gezilerim-yaklasan-taslak']);

    // KK5
    const gecmis = ekran.getAllByTestId(/^gezilerim-gecmis-/).map((n) => n.props.testID);
    expect(gecmis).toEqual(['gezilerim-gecmis-g1', 'gezilerim-gecmis-g2', 'gezilerim-gecmis-g3']);
    expect(ekran.getAllByText('Bu ekiple yine git')).toHaveLength(1);
    expect(ekran.getAllByText('Paylaş')).toHaveLength(2);
    fireEvent.press(ekran.getByText('Tümü (4)'));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/gezilerim-tumu', params: { bolum: 'gecmis' } });
    // #454: Paylaş çekmecesi açılır.
    fireEvent.press(ekran.getAllByText('Paylaş')[0]);
    expect(ekran.getByTestId('paylasim-cekmecesi').props.children).toBe('g2');
    // KK7: gezi oluşturma eski ekiple ("Kimlerle?"de seçili) açılır; davet gezi kurulunca gider.
    fireEvent.press(ekran.getByText('Bu ekiple yine git'));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/(tabs)/yeni', params: { arkadas: 'ayse', n: expect.any(String) } });
    expect(ekran.queryByTestId('gezilerim-bos')).toBeNull();
  });

  it('KK5: tek geçmiş gezide de "Tümü (1)" (eski listeye yol, KK8); yalnız gidilen son gezide "Paylaş"', () => {
    mockSorgu = { data: [seyahat('g1', 'Eskişehir', '2026-11-01', '2026-11-06', [uye('ben', 'Ece')])] };
    const ekran = ciz();
    expect(ekran.getByRole('link', { name: 'Bütün geçmiş geziler, 1' })).toBeTruthy();
    expect(ekran.queryByText('Bu ekiple yine git')).toBeNull();
    expect(ekran.getByText('Paylaş')).toBeTruthy();
  });

  it('KK8: geçmiş satırında uzun basma / ekran okuyucu menüsü "Tekrar kur" ile', () => {
    mockSorgu = { data: [seyahat('g1', 'Eskişehir', '2026-11-01', '2026-11-06')] };
    const ekran = ciz();
    const satir = ekran.getByRole('button', { name: /^Eskişehir,/ });
    expect((satir.props.accessibilityActions as { label: string }[]).map((a) => a.label)).toEqual(['Tekrar kur', 'Geziyi sil']);
    fireEvent(satir, 'accessibilityAction', { nativeEvent: { actionName: 'tekrar' } });
    expect(mockRouter.navigate).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/(tabs)/yeni', params: expect.objectContaining({ tekrar: 'g1' }) }));
  });

  it('KK6: boş hal — başlık, alt metin, + Yeni gezi başlat, Geziye katıl alanı; arkadaş satırı akıştan', async () => {
    mockAkis = [paylasim('1', 'a', 'Ayşe', 'Mardin'), paylasim('2', 'm', 'Mert', 'Safranbolu')];
    const ekran = ciz();
    expect(ekran.getByTestId('gezilerim-bos')).toBeTruthy();
    expect(ekran.queryByTestId('gezilerim-yeni')).toBeNull();
    expect(ekran.getByText('İlk gezini birlikte kur')).toBeTruthy();
    expect(ekran.getByText('Şehir ya da tarih belli olmasa da başlayabilirsin')).toBeTruthy();
    const baslat = ekran.getByTestId('gezilerim-yeni-baslat');
    expect(StyleSheet.flatten(baslat.props.style)).toMatchObject({ height: 52, borderRadius: 26, backgroundColor: '#ff7a1a' });
    fireEvent.press(baslat);
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/(tabs)/yeni', params: { n: expect.any(String) } });
    expect(ekran.queryByLabelText('Linki buraya yapıştır')).toBeNull();
    const katilBag = ekran.getByRole('button', { name: 'Davet linkin mi var? Geziye katıl' });
    expect(katilBag.props.accessibilityState).toMatchObject({ expanded: false });
    fireEvent.press(katilBag);
    expect(ekran.getByTestId('gezilerim-katil-bag').props.accessibilityState).toMatchObject({ expanded: true });
    const alan = ekran.getByLabelText('Linki buraya yapıştır');
    fireEvent.changeText(alan, 'https://tripmate.app/r/abcd1234');
    fireEvent(alan, 'submitEditing');
    await waitFor(() => expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/r/[token]', params: { token: 'abcd1234' } }));
    expect(ekran.getByText("Ayşe Mardin'de, Mert Safranbolu'da")).toBeTruthy();
    fireEvent.press(ekran.getByTestId('gezilerim-arkadaslar'));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/(tabs)/arkadaslar');
  });

  it('KK6: akış boşsa arkadaş satırı gizli', () => {
    const ekran = ciz();
    expect(ekran.getByTestId('gezilerim-bos')).toBeTruthy();
    expect(ekran.queryByTestId('gezilerim-arkadaslar')).toBeNull();
  });

  it('#1000 KK2: geziler gelse de davetler beklenirken iskelet kalır; ikisi bitince tek seferde içerik, davet kartı yerinde', async () => {
    mockSorgu = { data: [seyahat('y1', 'Kapadokya', '2099-12-06', '2099-12-08')] };
    mockDavetYukleniyor = true;
    const e = ciz();
    await waitFor(() => expect(e.getByTestId('gezilerim-iskelet', { includeHiddenElements: true })).toBeTruthy());
    expect(e.queryByText('Yaklaşan')).toBeNull();
    mockDavetYukleniyor = false;
    mockDavetler = [davet('a')];
    e.rerender(
      <QueryClientProvider client={istemci!}>
        <GezilerimEkrani />
      </QueryClientProvider>,
    );
    expect(e.queryByTestId('gezilerim-iskelet', { includeHiddenElements: true })).toBeNull();
    expect(e.getByTestId('davet-satiri-a')).toBeTruthy();
    expect(e.getByText('Yaklaşan')).toBeTruthy();
    expect(e.getByTestId('gezilerim-kapsayici').props['aria-busy']).toBe(false);
  });

  it('yüklenirken iskelet (#1000, 300 ms sonra; kapsayıcı aria-busy), hatada metin + Tekrar dene (ham hata yok)', async () => {
    mockSorgu = { data: undefined, isError: false, isFetching: true, isLoading: true };
    const yukleme = ciz();
    expect(yukleme.getByTestId('gezilerim-kapsayici').props['aria-busy']).toBe(true);
    await waitFor(() => expect(yukleme.getByTestId('gezilerim-iskelet', { includeHiddenElements: true })).toBeTruthy());
    expect(yukleme.queryByTestId('gezilerim-bos')).toBeNull();
    yukleme.unmount();
    mockSorgu = { data: undefined, isError: true, isFetching: false };
    const hata = ciz();
    expect(hata.getByText('Seyahatler yüklenemedi.')).toBeTruthy();
    fireEvent.press(hata.getByRole('button', { name: 'Tekrar dene' }));
    expect(mockYenile).toHaveBeenCalledTimes(1);
  });

  it('#1018 KK1 (#1000): çevrimdışı bekletilen sorgu (fetchStatus paused) — veri yok, hata yok: sonsuz iskelet değil bağlantı satırı + Tekrar dene; veri gelince içerik', async () => {
    mockSorgu = { data: undefined, isError: false, isFetching: false, isLoading: false, fetchStatus: 'paused' };
    const e = ciz();
    expect(e.getByTestId('gezilerim-cevrimdisi')).toBeTruthy();
    expect(e.getByText('Bağlantı yok. Bağlanınca tekrar dene.')).toBeTruthy();
    expect(e.getByTestId('gezilerim-kapsayici').props['aria-busy']).toBe(false);
    await act(async () => new Promise((r) => setTimeout(r, 400)));
    expect(e.queryByTestId('gezilerim-iskelet', { includeHiddenElements: true })).toBeNull();
    const once = mockYenile.mock.calls.length;
    fireEvent.press(e.getByRole('button', { name: 'Tekrar dene' }));
    expect(mockYenile.mock.calls.length).toBe(once + 1);
    mockSorgu = { data: [seyahat('y1', 'Kapadokya', '2099-12-06', '2099-12-08')] };
    e.rerender(
      <QueryClientProvider client={istemci!}>
        <GezilerimEkrani />
      </QueryClientProvider>,
    );
    expect(e.queryByTestId('gezilerim-cevrimdisi')).toBeNull();
    expect(e.getByText('Yaklaşan')).toBeTruthy();
  });

  it('#1000 inceleme 2 · 2: hesapsız oturum (sorgu kapalı, liste hiç gelmez) — iskelette kalmaz; boş hal, aria-busy yok', async () => {
    mockHesapli = false;
    mockSorgu = { data: undefined, isError: false, isFetching: false, isLoading: false };
    const e = ciz();
    expect(e.getByTestId('gezilerim-bos')).toBeTruthy();
    expect(e.getByTestId('gezilerim-kapsayici').props['aria-busy']).toBe(false);
    await act(async () => new Promise((r) => setTimeout(r, 400)));
    expect(e.queryByTestId('gezilerim-iskelet', { includeHiddenElements: true })).toBeNull();
    expect(e.getByTestId('gezilerim-bos')).toBeTruthy();
  });

  it('#1000 inceleme 2 · 1: kapaklar (şehir RPC) beklenmez; liste ve davetler gelince içerik çizilir', () => {
    mockKapakYukleniyor = true;
    mockSorgu = { data: [seyahat('y1', 'Kapadokya', '2099-12-06', '2099-12-08')] };
    const e = ciz();
    expect(e.getByText('Yaklaşan')).toBeTruthy();
    expect(e.getByTestId('gezilerim-kapsayici').props['aria-busy']).toBe(false);
  });

  it('#1000 inceleme 2 · 5: içerikten sonra liste yeniden boşalırsa çizilen iskelet beklemedir (aria-busy)', () => {
    mockSorgu = { data: [seyahat('y1', 'Kapadokya', '2099-12-06', '2099-12-08')] };
    const e = ciz();
    expect(e.getByTestId('gezilerim-kapsayici').props['aria-busy']).toBe(false);
    mockSorgu = { data: undefined, isError: false, isFetching: true, isLoading: false };
    e.rerender(
      <QueryClientProvider client={istemci!}>
        <GezilerimEkrani />
      </QueryClientProvider>,
    );
    expect(e.getByTestId('gezilerim-iskelet', { includeHiddenElements: true })).toBeTruthy();
    expect(e.getByTestId('gezilerim-kapsayici').props['aria-busy']).toBe(true);
  });

  // KK5: jest'te yerleşim yok; yükseklik ve y render edilmiş stilden (`testYardim/yerlesim`).
  it('#1000 KK5: içerik iskeletin yerinde başlar ve en az onun kadar uzun; başlık satırı ve "+ Yeni gezi" kıpırdamaz', async () => {
    const kaydirmaIcerigi = (e: ReturnType<typeof ciz>) => {
      return dikeyKaydirmaIcerigi(e.UNSAFE_root);
    };
    const olc = (e: ReturnType<typeof ciz>, id: string) => {
      const kok = kaydirmaIcerigi(e);
      const [ust] = hostCocuklar(kok);
      const yer = e.getByTestId(id, { includeHiddenElements: true });
      const ilk = hostCocuklar(yer)[0];
      return { ustY: stilY(kok, ust), ustYukseklik: stilYuksekligi(ust), yerY: stilY(kok, yer), ilkKartUstu: duzStil(ilk).marginTop, yukseklik: stilYuksekligi(yer) };
    };
    mockSorgu = { data: undefined, isError: false, isFetching: true, isLoading: true };
    const e = ciz();
    await waitFor(() => e.getByTestId('gezilerim-iskelet', { includeHiddenElements: true }));
    const iskelet = olc(e, 'gezilerim-iskelet');
    // Kanvastaki dolu hal: süren gezi, iki yaklaşan, iki geçmiş.
    mockSorgu = {
      data: [
        seyahat('s1', 'Bursa', '2000-01-01', '2099-12-31'),
        seyahat('y1', 'Kapadokya', '2099-12-06', '2099-12-08'),
        seyahat('y2', 'Mardin', '2099-12-20', '2099-12-22'),
        seyahat('g1', 'Datça', '2001-09-01', '2001-09-04'),
        seyahat('g2', 'Konya', '2001-10-01', '2001-10-02'),
      ],
    };
    e.rerender(
      <QueryClientProvider client={istemci!}>
        <GezilerimEkrani />
      </QueryClientProvider>,
    );
    const icerik = olc(e, 'gezilerim-icerik');
    expect(icerik.ustY).toBe(iskelet.ustY);
    expect(icerik.ustYukseklik).toBe(iskelet.ustYukseklik);
    expect(icerik.yerY).toBe(iskelet.yerY);
    expect(icerik.ilkKartUstu).toBe(iskelet.ilkKartUstu);
    expect(icerik.yukseklik).toBeGreaterThanOrEqual(iskelet.yukseklik);
  });

  // İnceleme 2 · 6 (Ürün'e soru): iskelet panodaki dolu hali çizer; süren gezi yoksa Şimdi kartının yeri (168 + 14) kalkar.
  // Bugünkü davranış belgelenir: yukarıdakiler sabit, aşağıdakiler (Yaklaşan ve altı) iskeletten içeriğe tek bir kez yukarı kayar.
  it('#1000 KK5: süren gezi yok — başlık satırı ve içerik başı sabit; Yaklaşan ve altı bir kez (Şimdi kartı kadar) yukarı kayar', async () => {
    mockSorgu = { data: undefined, isError: false, isFetching: true, isLoading: true };
    const e = ciz();
    await waitFor(() => e.getByTestId('gezilerim-iskelet', { includeHiddenElements: true }));
    const kok = dikeyKaydirmaIcerigi(e.UNSAFE_root);
    const [ust] = hostCocuklar(kok);
    const isk = e.getByTestId('gezilerim-iskelet', { includeHiddenElements: true });
    const once = { ustY: stilY(kok, ust), yerY: stilY(kok, isk), yaklasanY: stilY(kok, isk) + stilY(isk, hostCocuklar(isk)[1]) };
    mockSorgu = {
      data: [seyahat('y1', 'Kapadokya', '2099-12-06', '2099-12-08'), seyahat('y2', 'Mardin', '2099-12-20', '2099-12-22'), seyahat('g1', 'Datça', '2001-09-01', '2001-09-04')],
    };
    e.rerender(
      <QueryClientProvider client={istemci!}>
        <GezilerimEkrani />
      </QueryClientProvider>,
    );
    const kok2 = dikeyKaydirmaIcerigi(e.UNSAFE_root);
    const icerik = e.getByTestId('gezilerim-icerik');
    const yaklasanBasligi = hostCocuklar(icerik)[0];
    expect(within(yaklasanBasligi).getByText('Yaklaşan')).toBeTruthy();
    const sonra = { ustY: stilY(kok2, hostCocuklar(kok2)[0]), yerY: stilY(kok2, icerik), yaklasanY: stilY(kok2, icerik) + stilY(icerik, yaklasanBasligi) };
    expect(sonra.ustY).toBe(once.ustY);
    expect(sonra.yerY).toBe(once.yerY);
    // Tek kayma: Şimdi kartının yeri (168 + üst boşluk 14) kadar yukarı.
    expect(once.yaklasanY - sonra.yaklasanY).toBe(168 + 14);
  });
});

describe('Tümü ekranı (KK2 · KK5 · KK8, eski liste düzeni)', () => {
  const cizTumu = () => {
    istemci = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    return render(
      <QueryClientProvider client={istemci}>
        <GezilerimTumuEkrani />
      </QueryClientProvider>,
    );
  };

  it('Geçmiş: ekran başlığı "Geçmiş", GEÇMİŞ bölüm başlığı yok; bütün biten geziler', () => {
    mockParam = { bolum: 'gecmis' };
    mockSorgu = { data: ['a', 'b', 'c', 'd'].map((id, i) => seyahat(id, `Şehir ${id}`, `2026-0${i + 1}-01`, `2026-0${i + 1}-02`)) };
    const ekran = cizTumu();
    expect(ekran.getByRole('header', { name: 'Geçmiş' })).toBeTruthy();
    expect(ekran.queryByText('GEÇMİŞ')).toBeNull();
    expect(ekran.getAllByRole('button', { name: /^Şehir / })).toHaveLength(4);
  });

  it('Geçmiş boşsa nötr metin ("+ Seyahat" cümlesi yok)', () => {
    mockParam = { bolum: 'gecmis' };
    const ekran = cizTumu();
    expect(ekran.getByText('Biten gezin olunca burada görünür.')).toBeTruthy();
    expect(ekran.queryByText(/\+ Seyahat/)).toBeNull();
  });

  it('Davetler: bütün davetler; kutu boşalınca geri döner', () => {
    mockParam = { bolum: 'davetler' };
    mockDavetler = [davet('a'), davet('b'), davet('c')];
    const ekran = cizTumu();
    expect(ekran.getByTestId('davet-satiri-c')).toBeTruthy();
    expect(mockRouter.back).not.toHaveBeenCalled();
    ekran.unmount();
    mockDavetler = [];
    cizTumu();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });
});

describe('yüz rengi kişiye sabit (#692 inceleme)', () => {
  const zemin = (ekran: ReturnType<typeof render>, ad: string) =>
    StyleSheet.flatten(ekran.getByLabelText(ad, { includeHiddenElements: true }).props.style).backgroundColor;

  it('aynı kişi iki kartta (farklı sırada) aynı renk; renk paletten ve sıradan bağımsız', () => {
    const ece = { id: 'u-ece', ad: 'Ece' };
    const mert = { id: 'u-mert', ad: 'Mert' };
    const ayse = { id: 'u-ayse', ad: 'Ayşe' };
    const ortak = { kapak: null, eylemler: [], onAc: () => {}, onUzunBas: () => {} };
    const ekran = render(
      <>
        <SimdiKarti {...ortak} kimlik="s1" baslik="Bursa · 2. gün" yuzler={[ece, mert]} />
        <YaklasanKarti {...ortak} kimlik="s2" ad="Mardin" alt="Mart" yuzler={[ayse, mert, ece]} />
      </>,
    );
    const eceZeminleri = ekran.getAllByLabelText('Ece', { includeHiddenElements: true }).map((n) => StyleSheet.flatten(n.props.style).backgroundColor);
    expect(eceZeminleri).toHaveLength(2);
    expect(eceZeminleri[0]).toBe(eceZeminleri[1]);
    expect(eceZeminleri[0]).toBe(kisiRengi('u-ece', gezilerimV14.yuzler).zemin);
    const mertZeminleri = ekran.getAllByLabelText('Mert', { includeHiddenElements: true }).map((n) => StyleSheet.flatten(n.props.style).backgroundColor);
    expect(mertZeminleri[0]).toBe(mertZeminleri[1]);
    expect(zemin(ekran, 'Ayşe')).toBe(kisiRengi('u-ayse', gezilerimV14.yuzler).zemin);
  });

  it('kisiRengi kararlı ve paletin içinde; farklı kimlikler paleti dolaşır', () => {
    expect(kisiRengi('u-ece', gezilerimV14.yuzler)).toBe(kisiRengi('u-ece', gezilerimV14.yuzler));
    const secilenler = new Set(Array.from({ length: 50 }, (_, i) => kisiRengi(`kisi-${i}`, gezilerimV14.yuzler)));
    for (const r of secilenler) expect(gezilerimV14.yuzler).toContain(r);
    expect(secilenler.size).toBeGreaterThan(1);
  });
});
