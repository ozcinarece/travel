// #840 Gezilerim seçim modu küçükleri 3: Android kaydırma bayrağı, deneme süresi, duyuru şablonu, odak dönüşü, Android canlı bölge.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, BackHandler, Platform, ScrollView } from 'react-native';

import * as erisim from '@/lib/erisimOdagi';
import { DENEME_SURESI, PROGRAM_BAYRAK_SURESI } from '@/features/seyahatler/kaydirmaYeri';
import { hataDuyurusu, ODAK_DONUS_GECIKME, silmeGruplari } from '@/features/seyahatler/topluSecim';
import tr from '@/i18n/tr.json';
import type { SeyahatOzet } from '@/lib/tipler';

import GezilerimEkrani from '../../../app/(tabs)/(menu)/seyahatler';
import GezilerimTumuEkrani from '../../../app/gezilerim-tumu';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } }, hazir: true, hesapli: true }) }));
jest.mock('@/lib/baglanti', () => ({ useCevrimdisi: () => false }));
jest.mock('@/lib/anaSayfa', () => ({ useAnaSayfaBolumleri: () => ({ data: [], isPending: false }) }));
jest.mock('@/features/profil/sorgular', () => ({ useProfil: () => ({ data: { name: 'Ece Ö' } }) }));
// #1000: şehir kapakları (RPC) testte beklenmez; ekran iskeletsiz, doğrudan içerikle açılır.
jest.mock('@/features/icerik/sehirKapaklari', () => ({ ...jest.requireActual<object>('@/features/icerik/sehirKapaklari'), useSehirKapaklari: () => ({ data: [], isLoading: false }) }));
jest.mock('@/features/icerik/sorgular', () => ({ ...jest.requireActual<object>('@/features/icerik/sorgular'), useSehirler: () => ({ data: [] }) }));
const mockAyril = jest.fn<(id: string) => Promise<void>>();
jest.mock('@/features/davet/sorgular', () => ({ useSeyahattenAyril: () => ({ mutateAsync: mockAyril }) }));
jest.mock('@/components/paylasim/PaylasimCekmecesi', () => ({ PaylasimCekmecesi: () => null }));
jest.mock('@/features/arkadaslar/sorgular', () => ({ useArkadasPaylasimlari: () => ({ data: [] }) }));
jest.mock('@/features/davet/uygulamaIci', () => ({
  ...jest.requireActual<object>('@/features/davet/uygulamaIci'),
  useDavetlerim: () => ({ data: [] }),
  useDavetEylemleri: () => ({ davetler: [], yenile: jest.fn(), katil: jest.fn(), katilan: null, reddet: jest.fn(), geriAl: jest.fn(), bekleyen: null }),
}));
let mockVeri: SeyahatOzet[] = [];
const mockSil = jest.fn<(id: string) => Promise<void>>();
jest.mock('@/features/seyahatler/sorgular', () => ({
  useSeyahatler: () => ({ data: mockVeri, refetch: jest.fn(), isRefetching: false }),
  useSeyahatSil: () => ({ mutateAsync: mockSil }),
}));
let mockParam: { bolum?: string } = {};
const mockSecenek = jest.fn<(o: { tabBarStyle?: { display?: string } }) => void>();
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParam,
  useNavigation: () => mockNavigasyon,
  // Odak kancası: testte ekran hep odakta; `useFocusEffect` gibi cb değişince yeniden kurulur.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
const mockNavigasyon = { setOptions: (o: { tabBarStyle?: { display?: string } }) => mockSecenek(o) };

const tz = 'Europe/Istanbul';
type Uye = SeyahatOzet['members'][number];
const uye = (user_id: string, display_name: string, role: Uye['role'] = 'member'): Uye => ({ user_id, role, display_name, guest: false });
const ben = uye('ben', 'Ece Ö', 'owner');
const seyahat = (id: string, name: string, start_date: string | null, end_date: string | null, members: Uye[] = [ben]) =>
  ({ id, name, city_label: name, start_date, end_date, tz, members, places: [{ count: 4 }], stays: [], hotel_place_id: null, created_at: '2026-01-01' }) as unknown as SeyahatOzet;

let istemci: QueryClient | undefined;
afterEach(() => {
  istemci?.clear();
  mockVeri = [];
  mockParam = {};
  jest.clearAllMocks();
});
const ciz = (ekran: 'gezilerim' | 'gecmis' = 'gezilerim') => {
  istemci = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(<QueryClientProvider client={istemci}>{ekran === 'gezilerim' ? <GezilerimEkrani /> : <GezilerimTumuEkrani />}</QueryClientProvider>);
};

const gecmis1 = seyahat('g1', 'Eskişehir Gezisi', '2026-10-01', '2026-10-03');
const gecmis2 = seyahat('g2', 'Bursa Gezisi', '2026-09-01', '2026-09-03', [ben, uye('a', 'Ayşe K')]);
const gelecek = seyahat('y1', 'Mardin', '2099-03-01', '2099-03-02');
const ana = (e: ReturnType<typeof ciz>) => e.UNSAFE_getAllByType(ScrollView)[0];
const yerlesSonra = (e: ReturnType<typeof ciz>) => fireEvent(ana(e), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 700 } } });

describe('#840 KK1 · KK2: kaydırma yeri', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('KK1: programla kaydırmanın kendi momentum sonu "kullanıcı kaydırdı" sayılmaz; kırpılan hedefe dönüş sürer', () => {
    const kaydir = jest.spyOn(ScrollView.prototype, 'scrollTo');
    mockVeri = [gecmis1, gecmis2, gelecek];
    const e = ciz();
    yerlesSonra(e);
    fireEvent(ana(e), 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 0, y: 900 } } });
    fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
    fireEvent.press(e.getByTestId('secim-cik'));
    kaydir.mockClear();
    yerlesSonra(e);
    fireEvent(ana(e), 'contentSizeChange', 390, 1000);
    expect(kaydir).toHaveBeenLastCalledWith({ y: 300, animated: false });
    // Android: scrollTo'nun ardından aynı yerde biten momentum (bizim kaydırmamız).
    fireEvent(ana(e), 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 0, y: 300 } } });
    fireEvent(ana(e), 'contentSizeChange', 390, 1400);
    expect(kaydir).toHaveBeenLastCalledWith({ y: 700, animated: false });
    expect(kaydir).toHaveBeenCalledTimes(2);
    // Başka yerde biten momentum (ekran okuyucuyla kaydırma) kullanıcınındır: denemeler biter.
    fireEvent(ana(e), 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 0, y: 150 } } });
    fireEvent(ana(e), 'contentSizeChange', 390, 1600);
    expect(kaydir).toHaveBeenCalledTimes(2);
    kaydir.mockRestore();
  });

  it('KK1: bayrak kısa sürede iner; sonra aynı yerde biten momentum da kullanıcınındır', () => {
    jest.useFakeTimers();
    const kaydir = jest.spyOn(ScrollView.prototype, 'scrollTo');
    mockVeri = [gecmis1, gecmis2, gelecek];
    const e = ciz();
    yerlesSonra(e);
    fireEvent(ana(e), 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 0, y: 900 } } });
    fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
    fireEvent.press(e.getByTestId('secim-cik'));
    kaydir.mockClear();
    yerlesSonra(e);
    fireEvent(ana(e), 'contentSizeChange', 390, 1000);
    act(() => jest.advanceTimersByTime(PROGRAM_BAYRAK_SURESI + 1));
    fireEvent(ana(e), 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 0, y: 300 } } });
    fireEvent(ana(e), 'contentSizeChange', 390, 1400);
    expect(kaydir).toHaveBeenCalledTimes(1);
    kaydir.mockRestore();
  });

  it('KK2: moddan çıktıktan DENEME_SURESI sonra gelen içerik büyümesi listeyi eski yere sıçratmaz', () => {
    const kaydir = jest.spyOn(ScrollView.prototype, 'scrollTo');
    const simdi = jest.spyOn(Date, 'now');
    simdi.mockReturnValue(1_000_000);
    mockVeri = [gecmis1, gecmis2, gelecek];
    const e = ciz();
    yerlesSonra(e);
    fireEvent(ana(e), 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 0, y: 900 } } });
    fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
    fireEvent.press(e.getByTestId('secim-cik'));
    kaydir.mockClear();
    yerlesSonra(e);
    fireEvent(ana(e), 'contentSizeChange', 390, 1000);
    expect(kaydir).toHaveBeenCalledTimes(1);
    // Süre içinde: dener.
    simdi.mockReturnValue(1_000_000 + DENEME_SURESI - 1);
    fireEvent(ana(e), 'contentSizeChange', 390, 1400);
    expect(kaydir).toHaveBeenCalledTimes(2);
    // Süre doldu (ör. dakikalar sonra gelen yenileme): kalan hak kullanılmaz.
    simdi.mockReturnValue(1_000_000 + DENEME_SURESI + 60_000);
    fireEvent(ana(e), 'contentSizeChange', 390, 1500);
    expect(kaydir).toHaveBeenCalledTimes(2);
    simdi.mockRestore();
    kaydir.mockRestore();
  });
});

describe('#840 KK3: duyuru şablonu', () => {
  it('sonuç ve kalan seçim tr.json şablonundan; kısmi sonuçta nokta şablonda, tam cümlede ikinci nokta yok', () => {
    const g = silmeGruplari([gecmis1, gecmis2], 'ben');
    expect(tr.gezilerimV17.duyuru).toBe('{sonuc}. {n} seçildi');
    expect(hataDuyurusu({ silinen: 1, ayrilan: 0, hatali: 1 }, g, 1)).toBe('1 gezi silindi, 1 silinemedi. 1 seçildi');
    expect(hataDuyurusu({ silinen: 0, ayrilan: 0, hatali: 2 }, g, 2)).toBe('Silinemedi. Tekrar dene. 2 seçildi');
    const ayril = silmeGruplari([seyahat('u1', 'Düzce', null, null, [uye('d', 'Deniz', 'owner'), uye('ben', 'Ece Ö')])], 'ben');
    expect(hataDuyurusu({ silinen: 0, ayrilan: 0, hatali: 1 }, ayril, 1)).toBe('Ayrılamadın. Tekrar dene. 1 seçildi');
    const karisik = silmeGruplari([gecmis1, seyahat('u1', 'Düzce', null, null, [uye('d', 'Deniz', 'owner'), uye('ben', 'Ece Ö')])], 'ben');
    expect(hataDuyurusu({ silinen: 0, ayrilan: 0, hatali: 2 }, karisik, 2)).toBe('Yapılamadı. Tekrar dene. 2 seçildi');
  });

  it('hiçbiri işlenemeyince kullanılan üç metin tam cümle (sonu nokta); `duyuruCumle` buna güvenir', () => {
    for (const m of [tr.seyahatler.silHata, tr.davet.grup.ayrilHata, tr.gezilerimV17.yapilamadi]) expect(m.endsWith('.')).toBe(true);
  });
});

describe('#840 KK4: moddan çıkınca odak modu açan karta döner', () => {
  afterEach(() => {
    jest.useRealTimers();
  });
  const odakSpy = () => jest.spyOn(erisim, 'erisimOdagi').mockImplementation(() => {});

  it('✕ ile çıkınca odak basılı tutulan karta; ayrı "seçimden çıkıldı" duyurusu yok', () => {
    jest.useFakeTimers();
    const odak = odakSpy();
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    mockVeri = [gecmis1, gecmis2, gelecek];
    const e = ciz();
    fireEvent(e.getByTestId('gezilerim-gecmis-g2').children[0] as never, 'longPress');
    fireEvent.press(e.getByTestId('secim-satir-g1'));
    fireEvent.press(e.getByTestId('secim-cik'));
    expect(odak).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(ODAK_DONUS_GECIKME));
    expect(odak).toHaveBeenCalledTimes(1);
    // Kartın basılabilir öğesi (gecmis satırının ilk çocuğu) odaklanır.
    const hedef = odak.mock.calls[0][0] as unknown as { props: { accessibilityLabel: string } };
    expect(hedef.props.accessibilityLabel).toMatch(/^Bursa Gezisi, /);
    expect(duyur).not.toHaveBeenCalled();
    odak.mockRestore();
  });

  it('"Seçimi kaldır" ✕ ile aynı davranır (Gezilerim ve Geçmiş ekranı)', () => {
    jest.useFakeTimers();
    const odak = odakSpy();
    mockVeri = [gecmis1, gelecek];
    const e = ciz();
    fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
    fireEvent.press(e.getByText('Tümünü seç'));
    fireEvent.press(e.getByText('Seçimi kaldır'));
    expect(e.queryByTestId('secim-modu')).toBeNull();
    act(() => jest.advanceTimersByTime(ODAK_DONUS_GECIKME));
    expect(odak).toHaveBeenCalledTimes(1);
    expect((odak.mock.calls[0][0] as unknown as { props: { testID: string } }).props.testID).toBe('gezilerim-yaklasan-y1');
    e.unmount();
    odak.mockClear();

    mockParam = { bolum: 'gecmis' };
    mockVeri = [gecmis1, gecmis2];
    const g = ciz('gecmis');
    fireEvent(g.getByText('Bursa Gezisi'), 'longPress');
    fireEvent.press(g.getByTestId('secim-cik'));
    act(() => jest.advanceTimersByTime(ODAK_DONUS_GECIKME));
    expect(odak).toHaveBeenCalledTimes(1);
    expect((odak.mock.calls[0][0] as unknown as { props: { accessibilityLabel: string } }).props.accessibilityLabel).toMatch(/Bursa Gezisi/);
    odak.mockRestore();
  });

  it('Android geri tuşuyla çıkışta da odak döner; Tekrar kur (başka sekmeye geçiş) odağı taşımaz', () => {
    jest.useFakeTimers();
    const odak = odakSpy();
    mockVeri = [gecmis1, gelecek];
    const e = ciz();
    const dinle = jest.spyOn(BackHandler, 'addEventListener');
    fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
    const geri = dinle.mock.calls.at(-1)?.[1] as () => boolean;
    act(() => {
      geri();
    });
    act(() => jest.advanceTimersByTime(ODAK_DONUS_GECIKME));
    expect(odak).toHaveBeenCalledTimes(1);
    odak.mockClear();
    // Yalnız 1 geçmiş gezi seçili → "Tekrar kur": mod kapanır ama odak gizlenen sekmedeki karta gitmez.
    fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
    fireEvent.press(e.getByTestId('secim-satir-g1'));
    fireEvent.press(e.getByTestId('secim-satir-y1'));
    fireEvent.press(e.getByTestId('secim-tekrar'));
    expect(e.queryByTestId('secim-modu')).toBeNull();
    act(() => jest.advanceTimersByTime(ODAK_DONUS_GECIKME));
    expect(odak).not.toHaveBeenCalled();
    dinle.mockRestore();
    odak.mockRestore();
  });

  it('çıkıştan hemen sonra (odak verilmeden) yeniden açılan mod eski dönüşü taşımaz', async () => {
    const odak = odakSpy();
    mockVeri = [gecmis1, gelecek];
    mockSil.mockResolvedValue(undefined);
    const e = ciz();
    fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
    fireEvent.press(e.getByTestId('secim-cik'));
    fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
    fireEvent.press(e.getByTestId('secim-satir-g1'));
    fireEvent.press(e.getByTestId('secim-satir-y1'));
    fireEvent.press(e.getByTestId('secim-sil'));
    fireEvent.press(e.getByTestId('secim-onay-sil'));
    await act(async () => new Promise((r) => setTimeout(r, 100)));
    expect(e.queryByTestId('secim-modu')).toBeNull();
    await act(async () => new Promise((r) => setTimeout(r, ODAK_DONUS_GECIKME + 50)));
    const kartlar = odak.mock.calls.filter(([v]) => (v as unknown as { props?: { testID?: string } } | null)?.props?.testID === 'gezilerim-yaklasan-y1');
    expect(kartlar).toHaveLength(0);
    odak.mockRestore();
  });

  it('silme sonrası kapanışta odak karta taşınmaz (satır gitmiş olabilir; sonuç bildirimi okunur)', async () => {
    const odak = odakSpy();
    mockVeri = [gecmis1, gelecek];
    mockSil.mockResolvedValue(undefined);
    const e = ciz();
    // Modu Mardin açar; Mardin bırakılıp yalnız Eskişehir silinir: Mardin kartı listede kalır ama odak ona dönmez.
    fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
    fireEvent.press(e.getByTestId('secim-satir-g1'));
    fireEvent.press(e.getByTestId('secim-satir-y1'));
    fireEvent.press(e.getByTestId('secim-sil'));
    fireEvent.press(e.getByTestId('secim-onay-sil'));
    await act(async () => new Promise((r) => setTimeout(r, 100)));
    await waitFor(() => expect(e.queryByTestId('secim-modu')).toBeNull());
    expect(e.getByTestId('gezilerim-yaklasan-y1')).toBeTruthy();
    await act(async () => new Promise((r) => setTimeout(r, ODAK_DONUS_GECIKME + 50)));
    const kartlar = odak.mock.calls.filter(([v]) => (v as unknown as { props?: { testID?: string } } | null)?.props?.testID === 'gezilerim-yaklasan-y1');
    expect(kartlar).toHaveLength(0);
    odak.mockRestore();
  });
});

describe('#840 KK6: Android\'de sayaç yalnız toplu değişiklikte okunur', () => {
  it('sayaç canlı bölge değil; tek satır duyurulmaz, Tümünü seç duyurulur', () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const os = Platform.OS;
    Platform.OS = 'android';
    try {
      mockVeri = [gecmis1, gelecek];
      const e = ciz();
      fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
      const sayac = e.getByText('1 seçildi');
      expect(sayac.props.accessibilityLiveRegion).toBeUndefined();
      fireEvent.press(e.getByTestId('secim-satir-g1'));
      expect(e.getByText('2 seçildi').props.accessibilityLiveRegion).toBeUndefined();
      expect(duyur).not.toHaveBeenCalled();
      fireEvent.press(e.getByText('Seçimi kaldır'));
      fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
      fireEvent.press(e.getByText('Tümünü seç'));
      expect(duyur).toHaveBeenLastCalledWith('2 seçildi');
      expect(duyur).toHaveBeenCalledTimes(1);
    } finally {
      Platform.OS = os;
    }
  });
});
