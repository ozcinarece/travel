// #754 Gezilerim v17 (UX önerileri kanvası r35: `Gezilerim_v17_Secim` · `Gezilerim_v17_SilOnay`): basılı tutunca çoklu seçim,
// toplu silme / ayrılma.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, Alert, BackHandler, Platform, ScrollView, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { AltMenu } from '@/components/menu/AltMenu';
import { secimAlt, secimBildirimAlti } from '@/components/seyahatler/SecimModu';
import { kisilerMetni, onayMaddeleri, secimDegistir, silmeGruplari, sonucMetni, topluCalistir, tumunuDegistir, yalnizAyrilma, type Parca } from '@/features/seyahatler/topluSecim';
import { ayrilmaEkli } from '@/lib/ek';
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
const { router: mockRouter } = jest.requireMock<{ router: Record<'push' | 'navigate', jest.Mock> }>('expo-router');

const tz = 'Europe/Istanbul';
type Uye = SeyahatOzet['members'][number];
const uye = (user_id: string, display_name: string, role: Uye['role'] = 'member'): Uye => ({ user_id, role, display_name, guest: false });
const ben = uye('ben', 'Ece Ö', 'owner');
const seyahat = (id: string, name: string, start_date: string | null, end_date: string | null, members: Uye[] = [ben]) =>
  ({ id, name, city_label: name, start_date, end_date, tz, members, places: [{ count: 4 }], stays: [], hotel_place_id: null, created_at: '2026-01-01' }) as unknown as SeyahatOzet;
const duz = (p: Parca[]) => p.map((x) => x.metin).join('');
const kalinlar = (p: Parca[]) => p.filter((x) => x.kalin).map((x) => x.metin);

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

describe('saf kurallar', () => {
  const tek = seyahat('t1', 'Eskişehir Gezisi', '2026-11-01', '2026-11-06');
  const tek2 = seyahat('t2', 'Bolu Gezisi', '2026-11-10', '2026-11-12');
  const ortak = seyahat('o1', 'Bursa Gezisi', '2026-11-14', '2026-11-18', [ben, uye('a', 'Ayşe K'), uye('m', 'Mert Y')]);
  const uyeOlunan = seyahat('u1', 'Düzce Gezisi', '2026-11-20', '2026-11-22', [uye('d', 'Deniz', 'owner'), uye('ben', 'Ece Ö')]);

  it('KK4: seçim üç gruba ayrılır; yalnız boş olmayan gruplar yazılır, adlar kalın', () => {
    const g = silmeGruplari([tek, ortak, tek2, uyeOlunan], 'ben');
    expect(g.tek.map((s) => s.id)).toEqual(['t1', 't2']);
    expect(g.ortak.map((s) => s.id)).toEqual(['o1']);
    expect(g.ayril.map((s) => s.id)).toEqual(['u1']);
    const m = onayMaddeleri(g, 'ben');
    expect(m.map(duz)).toEqual([
      'Eskişehir Gezisi ve Bolu Gezisi kalıcı olarak silinir.',
      "Bursa Gezisi'nde Ayşe ve Mert de var; onlar için de silinir.",
      "Düzce Gezisi'nden ayrılırsın; diğerleri için durur.",
    ]);
    expect(kalinlar(m[0])).toEqual(['Eskişehir Gezisi', 'Bolu Gezisi']);
    expect(kalinlar(m[1])).toEqual(['Bursa Gezisi']);
    expect(onayMaddeleri(silmeGruplari([tek], 'ben'), 'ben').map(duz)).toEqual(['Eskişehir Gezisi kalıcı olarak silinir.']);
  });

  it('KK4: üç ve üstü ad "A, B ve C"; ayrılmada ek yalnız sonuncuda', () => {
    const u2 = seyahat('u2', 'Kars', null, null, [uye('d', 'Deniz', 'owner'), uye('ben', 'Ece Ö')]);
    const m = onayMaddeleri(silmeGruplari([tek, tek2, seyahat('t3', 'Urla', null, null), uyeOlunan, u2], 'ben'), 'ben');
    expect(duz(m[0])).toBe('Eskişehir Gezisi, Bolu Gezisi ve Urla kalıcı olarak silinir.');
    expect(duz(m[1])).toBe("Düzce Gezisi ve Kars'tan ayrılırsın; diğerleri için durur.");
  });

  it('KK4: ikiden fazla kişi "Ayşe ve 3 kişi daha"; #510 adı gizli üye "1 kişi daha" sayılır; "de / da" ünlüye göre', () => {
    expect(kisilerMetni([ben, uye('a', 'Ayşe'), uye('m', 'Mert'), uye('o', 'Okan'), uye('z', 'Zeynep')], 'ben')).toBe('Ayşe ve 3 kişi daha');
    expect(kisilerMetni([ben, uye('a', 'Ayşe'), uye('g', ' ')], 'ben')).toBe('Ayşe ve 1 kişi daha');
    expect(kisilerMetni([ben, uye('g', '')], 'ben')).toBe('1 kişi daha');
    expect(kisilerMetni([ben, uye('o', 'Okan Demir')], 'ben')).toBe('Okan da');
    expect(ayrilmaEkli('Bursa')).toBe("Bursa'dan");
    expect(ayrilmaEkli('Eskişehir Gezisi')).toBe("Eskişehir Gezisi'nden");
    expect(ayrilmaEkli('Gezi 2026')).toBeNull();
    // Ek bulunamazsa yedek kelime.
    const g = silmeGruplari([seyahat('x', 'Gezi 2026', null, null, [uye('d', 'Deniz', 'owner'), uye('ben', 'Ece Ö')])], 'ben');
    expect(duz(onayMaddeleri(g, 'ben')[0])).toBe('Gezi 2026 gezisinden ayrılırsın; diğerleri için durur.');
  });

  it('KK5: sırayla çalışır, biri hata verirse diğerleri sürer; bildirim metni', async () => {
    const sira: string[] = [];
    const sil = jest.fn(async (id: string) => {
      sira.push(id);
      if (id === 't2') throw new Error('x');
    });
    const ayril = jest.fn(async (id: string) => {
      sira.push(id);
    });
    const g = silmeGruplari([tek, tek2, ortak, uyeOlunan], 'ben');
    const sonuc = await topluCalistir(g, sil, ayril);
    expect(sonuc).toEqual({ silinen: 2, ayrilan: 1, hatali: 1, hataliIdler: ['t2'] });
    expect(sira).toEqual(['t1', 't2', 'o1', 'u1']);
    const yalnizSil = silmeGruplari([tek, tek2, ortak], 'ben');
    expect(sonucMetni({ silinen: 3, ayrilan: 0, hatali: 0 }, yalnizSil)).toBe('3 gezi silindi');
    expect(sonucMetni({ silinen: 2, ayrilan: 0, hatali: 1 }, yalnizSil)).toBe('2 gezi silindi, 1 silinemedi');
    expect(sonucMetni({ silinen: 0, ayrilan: 0, hatali: 2 }, yalnizSil)).toBe('Silinemedi. Tekrar dene.');
  });

  it('#761 inceleme 2: yalnız ayrılmada "sil" denmez; karışıkta silinen ve ayrılan ayrı sayılır, hata "işlenemedi"', () => {
    const u2 = seyahat('u2', 'Kars', null, null, [uye('d', 'Deniz', 'owner'), uye('ben', 'Ece Ö')]);
    const ayrilma = silmeGruplari([uyeOlunan, u2], 'ben');
    expect(yalnizAyrilma(ayrilma)).toBe(true);
    expect(yalnizAyrilma(silmeGruplari([tek, uyeOlunan], 'ben'))).toBe(false);
    expect(yalnizAyrilma(silmeGruplari([tek], 'ben'))).toBe(false);
    expect(sonucMetni({ silinen: 0, ayrilan: 2, hatali: 0 }, ayrilma)).toBe('2 geziden ayrıldın');
    // #763 KK+1: yalnız ayrılmada kısmi hata "ayrılamadı"; "işlenemedi" yalnız karışıkta.
    expect(sonucMetni({ silinen: 0, ayrilan: 1, hatali: 1 }, ayrilma)).toBe('1 geziden ayrıldın, 1 ayrılamadı');
    expect(sonucMetni({ silinen: 0, ayrilan: 0, hatali: 2 }, ayrilma)).toBe('Ayrılamadın. Tekrar dene.');
    const karisik = silmeGruplari([tek, tek2, uyeOlunan], 'ben');
    expect(sonucMetni({ silinen: 2, ayrilan: 1, hatali: 0 }, karisik)).toBe('2 gezi silindi, 1 geziden ayrıldın');
    expect(sonucMetni({ silinen: 2, ayrilan: 0, hatali: 1 }, karisik)).toBe('2 gezi silindi, 1 işlenemedi');
    expect(sonucMetni({ silinen: 0, ayrilan: 1, hatali: 2 }, karisik)).toBe('1 geziden ayrıldın, 2 işlenemedi');
    // #763 KK+2: karışıkta hepsi düşerse "Silinemedi" değil.
    expect(sonucMetni({ silinen: 0, ayrilan: 0, hatali: 3 }, karisik)).toBe('Yapılamadı. Tekrar dene.');
  });

  it('KK2: seçim 0 → mod kapanır; hepsi seçiliyken "Seçimi kaldır" boşaltır', () => {
    expect(secimDegistir(new Set(['a']), 'a')).toBeNull();
    expect([...(secimDegistir(new Set(['a']), 'b') ?? [])]).toEqual(['a', 'b']);
    expect([...(tumunuDegistir(new Set(['a']), ['a', 'b']) ?? [])]).toEqual(['a', 'b']);
    expect(tumunuDegistir(new Set(['a', 'b']), ['a', 'b'])).toBeNull();
    expect(secimAlt(ortak)).toBe('Kasım · 5 gün · 3 kişi');
    expect(secimAlt(tek)).toBe('Kasım · 6 gün');
  });
});

describe('ekran', () => {
  const gecmis1 = seyahat('g1', 'Eskişehir Gezisi', '2026-10-01', '2026-10-03');
  const gecmis2 = seyahat('g2', 'Bursa Gezisi', '2026-09-01', '2026-09-03', [ben, uye('a', 'Ayşe K')]);
  const gelecek = seyahat('y1', 'Mardin', '2099-03-01', '2099-03-02');

  it('KK1 · KK2 · KK3: basılı tutunca mod açılır, basılan seçili; dokunmak seçer / bırakır, gezi açılmaz; 0 → mod kapanır', () => {
    mockVeri = [gecmis1, gecmis2, gelecek];
    const uyari = jest.spyOn(Alert, 'alert');
    const e = ciz();
    fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
    expect(uyari).not.toHaveBeenCalled();
    expect(e.getByTestId('secim-modu')).toBeTruthy();
    expect(e.getByText('1 seçildi')).toBeTruthy();
    expect(e.getByTestId('secim-satir-y1').props.accessibilityState).toMatchObject({ checked: true });
    // Yaklaşan gezi seçili: "Tekrar kur" yok.
    expect(e.queryByTestId('secim-tekrar')).toBeNull();
    fireEvent.press(e.getByTestId('secim-satir-g1'));
    expect(e.getByText('2 seçildi')).toBeTruthy();
    expect(e.getByText('2 geziyi sil')).toBeTruthy();
    expect(mockRouter.push).not.toHaveBeenCalled();
    // #761 inceleme 1: modda alt menü gizli (kanvas `Gezilerim_v17_Secim`).
    expect(mockSecenek).toHaveBeenLastCalledWith({ tabBarStyle: { display: 'none' } });
    fireEvent.press(e.getByTestId('secim-satir-y1'));
    // KK3: yalnız 1 geçmiş gezi seçili → "Tekrar kur".
    fireEvent.press(e.getByTestId('secim-tekrar'));
    expect(mockRouter.navigate).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ tekrar: 'g1' }) }));
    expect(e.queryByTestId('secim-modu')).toBeNull();
    expect(mockSecenek).toHaveBeenLastCalledWith({ tabBarStyle: undefined });
  });

  it('#761 inceleme 1: odaktaki ekran tabBarStyle display none verince alt menü çizilmez', () => {
    const state = { index: 0, routes: [{ key: 's', name: 'seyahatler' }] };
    const props = (tabBarStyle?: object) => ({ state, descriptors: { s: { options: { tabBarStyle } } }, navigation: { emit: jest.fn(), navigate: jest.fn() } }) as unknown as Parameters<typeof AltMenu>[0];
    expect(render(<AltMenu {...props({ display: 'none' })} />).queryByTestId('alt-menu-seyahatlerim')).toBeNull();
    expect(render(<AltMenu {...props()} />).getByTestId('alt-menu-seyahatlerim')).toBeTruthy();
  });

  it('KK2: "Tümünü seç" → "Seçimi kaldır" → mod kapanır; ✕ ve Android geri tuşu kapatır', () => {
    mockVeri = [gecmis1, gecmis2, gelecek];
    const e = ciz();
    fireEvent(e.getByTestId('gezilerim-gecmis-g1').children[0] as never, 'longPress');
    fireEvent.press(e.getByText('Tümünü seç'));
    expect(e.getByText('3 seçildi')).toBeTruthy();
    fireEvent.press(e.getByText('Seçimi kaldır'));
    expect(e.queryByTestId('secim-modu')).toBeNull();
    fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
    fireEvent.press(e.getByTestId('secim-cik'));
    expect(e.queryByTestId('secim-modu')).toBeNull();
    const dinle = jest.spyOn(BackHandler, 'addEventListener');
    fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
    const geri = dinle.mock.calls.at(-1)?.[1] as () => boolean;
    let tuketti = false;
    act(() => {
      tuketti = geri();
    });
    expect(tuketti).toBe(true);
    expect(e.queryByTestId('secim-modu')).toBeNull();
  });

  it('KK4 · KK5 · #763 KK2: onay sayfası grupları yazar; biri silinemezse diğerleri sürer, mod açık kalır, yalnız düşen seçili', async () => {
    mockVeri = [gecmis1, gecmis2, gelecek];
    mockSil.mockImplementation(async (id) => {
      if (id === 'g2') throw new Error('x');
    });
    const e = ciz();
    fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
    fireEvent.press(e.getByTestId('secim-satir-g1'));
    fireEvent.press(e.getByTestId('secim-satir-g2'));
    fireEvent.press(e.getByTestId('secim-sil'));
    expect(e.getByText('3 gezi silinsin mi?')).toBeTruthy();
    expect(e.getByText('Bu geri alınamaz.')).toBeTruthy();
    expect(e.getByText(/Mardin ve Eskişehir Gezisi/)).toBeTruthy();
    expect(e.getByText(/Ayşe de var; onlar için de silinir\./)).toBeTruthy();
    // Çift dokunuş ikinci kez silmez.
    fireEvent.press(e.getByTestId('secim-onay-sil'));
    fireEvent.press(e.getByTestId('secim-onay-sil'));
    await waitFor(() => expect(e.getByText('2 gezi silindi, 1 silinemedi')).toBeTruthy());
    expect(mockSil.mock.calls.map((c) => c[0])).toEqual(['y1', 'g1', 'g2']);
    // Silinenler listeden kalkınca (yenileme) yalnız düşen g2 seçili kalır.
    mockVeri = [gecmis2];
    e.rerender(
      <QueryClientProvider client={istemci!}>
        <GezilerimEkrani />
      </QueryClientProvider>,
    );
    expect(e.getByTestId('secim-modu')).toBeTruthy();
    expect(e.getByText('1 seçildi')).toBeTruthy();
    expect(e.getByTestId('secim-satir-g2').props.accessibilityState).toMatchObject({ checked: true });
    expect(e.queryByText('1 gezi silinsin mi?')).toBeNull();
  });

  it('#763 KK2: hepsi düşerse mod açık, seçim aynen kalır; hepsi geçerse mod kapanır', async () => {
    mockVeri = [gecmis1, gelecek];
    mockSil.mockRejectedValue(new Error('x'));
    const e = ciz();
    fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
    fireEvent.press(e.getByTestId('secim-satir-g1'));
    fireEvent.press(e.getByTestId('secim-sil'));
    fireEvent.press(e.getByTestId('secim-onay-sil'));
    await waitFor(() => expect(e.getByText('Silinemedi. Tekrar dene.')).toBeTruthy());
    expect(e.getByText('2 seçildi')).toBeTruthy();
    mockSil.mockResolvedValue(undefined);
    fireEvent.press(e.getByTestId('secim-sil'));
    fireEvent.press(e.getByTestId('secim-onay-sil'));
    await waitFor(() => expect(e.getByText('2 gezi silindi')).toBeTruthy());
    expect(e.queryByTestId('secim-modu')).toBeNull();
  });

  it('#763 KK3: silme sürerken ✕, Tümünü seç, satırlar ve Vazgeç soluk ve kilitli', async () => {
    mockVeri = [gecmis1, gelecek];
    let bitir: () => void = () => {};
    mockSil.mockImplementation(() => new Promise<void>((c) => (bitir = c)));
    const e = ciz();
    fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
    fireEvent.press(e.getByTestId('secim-sil'));
    fireEvent.press(e.getByTestId('secim-onay-sil'));
    const soluk = (id: string) => StyleSheet.flatten(e.getByTestId(id).props.style as StyleProp<ViewStyle>).opacity;
    await waitFor(() => expect(soluk('secim-cik')).toBe(0.4));
    expect(soluk('secim-tumu')).toBe(0.4);
    expect(soluk('secim-satir-g1')).toBe(0.4);
    expect(soluk('secim-onay-vazgec')).toBe(0.4);
    expect(e.getByTestId('secim-satir-g1').props.accessibilityState).toMatchObject({ checked: false, disabled: true });
    fireEvent.press(e.getByTestId('secim-satir-g1'));
    expect(e.getByText('1 seçildi')).toBeTruthy();
    await act(async () => bitir());
    await waitFor(() => expect(e.queryByTestId('secim-modu')).toBeNull());
  });

  it('#763 KK4 · #794 KK3: iOS\'ta "N seçildi" yalnız toplu değişiklikte duyurulur; açılışta ve tek satırda duyurulmaz', () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const os = Platform.OS;
    Platform.OS = 'ios';
    try {
      mockVeri = [gecmis1, gelecek];
      const e = ciz();
      fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
      expect(duyur).not.toHaveBeenCalled();
      fireEvent.press(e.getByTestId('secim-satir-g1'));
      fireEvent.press(e.getByTestId('secim-satir-g1'));
      expect(duyur).not.toHaveBeenCalled();
      fireEvent.press(e.getByText('Tümünü seç'));
      expect(duyur).toHaveBeenLastCalledWith('2 seçildi');
    } finally {
      Platform.OS = os;
    }
  });

  it('#763 KK1: basılan satır ekran dışındaysa ona kaydırılır; moddan çıkınca liste eski yerine döner', () => {
    const kaydir = jest.spyOn(ScrollView.prototype, 'scrollTo');
    mockVeri = [gecmis1, gecmis2, gelecek];
    const e = ciz();
    const ana = e.UNSAFE_getAllByType(ScrollView)[0];
    fireEvent(ana, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 700 } } });
    fireEvent(ana, 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 0, y: 420 } } });
    fireEvent(e.getByTestId('gezilerim-gecmis-g2').children[0] as never, 'longPress');
    fireEvent(e.getByTestId('secim-liste'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 300 } } });
    fireEvent(e.getByTestId('secim-satir-g2'), 'layout', { nativeEvent: { layout: { x: 0, y: 400, width: 390, height: 88 } } });
    // İçerik boyu belli olmadan kaydırılmaz.
    expect(kaydir).not.toHaveBeenCalled();
    fireEvent(e.getByTestId('secim-liste'), 'contentSizeChange', 390, 1000);
    expect(kaydir).toHaveBeenLastCalledWith({ y: 294, animated: false });
    fireEvent.press(e.getByTestId('secim-cik'));
    kaydir.mockClear();
    fireEvent(e.UNSAFE_getAllByType(ScrollView)[0], 'contentSizeChange', 390, 1600);
    expect(kaydir).toHaveBeenLastCalledWith({ y: 420, animated: false });
    // Liste kısaldıysa (silme sonrası) yer içerik boyuyla sınırlanır.
    fireEvent(e.UNSAFE_getAllByType(ScrollView)[0], 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 700 } } });
    fireEvent(e.UNSAFE_getAllByType(ScrollView)[0], 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 0, y: 420 } } });
    fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
    fireEvent.press(e.getByTestId('secim-cik'));
    fireEvent(e.UNSAFE_getAllByType(ScrollView)[0], 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 700 } } });
    fireEvent(e.UNSAFE_getAllByType(ScrollView)[0], 'contentSizeChange', 390, 900);
    expect(kaydir).toHaveBeenLastCalledWith({ y: 200, animated: false });
    kaydir.mockRestore();
  });

  it('#794 KK1: bildirim alt çubuğun 1 px üst çizgisi dahil tam 12 pt üstünde', () => {
    // Çubuk: 1 çizgi + 12 üst iç + 52 düğme + max(12, güvenli alan).
    expect(secimBildirimAlti(0)).toBe(1 + 12 + 52 + 12 + 12);
    expect(secimBildirimAlti(34)).toBe(1 + 12 + 52 + 34 + 12);
  });

  it('#794 KK2 · KK3 · #840 KK5: iOS\'ta tek satır dokunuşu duyurulmaz; Tümünü seç ve hata sonrası (kuyrukta) duyurulur', async () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const kuyruk = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => {});
    const os = Platform.OS;
    Platform.OS = 'ios';
    try {
      mockVeri = [gecmis1, gecmis2, gelecek];
      mockSil.mockImplementation(async (id) => {
        if (id === 'g2') throw new Error('x');
      });
      const e = ciz();
      fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
      fireEvent.press(e.getByTestId('secim-satir-g1'));
      fireEvent.press(e.getByTestId('secim-satir-g1'));
      expect(duyur).not.toHaveBeenCalled();
      fireEvent.press(e.getByText('Tümünü seç'));
      expect(duyur).toHaveBeenLastCalledWith('3 seçildi');
      expect(duyur).toHaveBeenCalledTimes(1);
      fireEvent.press(e.getByTestId('secim-sil'));
      fireEvent.press(e.getByTestId('secim-onay-sil'));
      await waitFor(() => expect(kuyruk).toHaveBeenLastCalledWith('2 gezi silindi, 1 silinemedi. 1 seçildi', { queue: true }));
      expect(kuyruk).toHaveBeenCalledTimes(1);
      expect(duyur).toHaveBeenCalledTimes(1);
    } finally {
      Platform.OS = os;
    }
  });

  it('#794 KK2 · #840 KK3: iOS\'ta hepsi düşerse sonuç metni seçimle birlikte tek duyuruda okunur (çift nokta yok)', async () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => {});
    const os = Platform.OS;
    Platform.OS = 'ios';
    try {
      mockVeri = [gecmis1, gelecek];
      mockSil.mockRejectedValue(new Error('x'));
      const e = ciz();
      fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
      fireEvent.press(e.getByTestId('secim-satir-g1'));
      fireEvent.press(e.getByTestId('secim-sil'));
      fireEvent.press(e.getByTestId('secim-onay-sil'));
      await waitFor(() => expect(duyur).toHaveBeenLastCalledWith('Silinemedi. Tekrar dene. 2 seçildi', { queue: true }));
      expect(duyur).toHaveBeenCalledTimes(1);
    } finally {
      Platform.OS = os;
    }
  });

  it('#794 KK2 · #840 KK6: Android\'de sonuç bildirimden (canlı bölge) okunur; yalnız kalan seçim duyurulur', async () => {
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const os = Platform.OS;
    Platform.OS = 'android';
    try {
      mockVeri = [gecmis1, gelecek];
      mockSil.mockRejectedValue(new Error('x'));
      const e = ciz();
      fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
      fireEvent.press(e.getByText('Tümünü seç'));
      fireEvent.press(e.getByTestId('secim-sil'));
      fireEvent.press(e.getByTestId('secim-onay-sil'));
      expect(duyur).toHaveBeenLastCalledWith('2 seçildi');
      duyur.mockClear();
      await waitFor(() => expect(e.getByText('Silinemedi. Tekrar dene.')).toBeTruthy());
      expect(duyur).toHaveBeenCalledTimes(1);
      expect(duyur).toHaveBeenLastCalledWith('2 seçildi');
    } finally {
      Platform.OS = os;
    }
  });

  it('#794 KK4: kırpılan dönüş içerik büyüdükçe en çok 2 kez daha denenir; hedefe varınca ya da elle kaydırınca durur', () => {
    const kaydir = jest.spyOn(ScrollView.prototype, 'scrollTo');
    mockVeri = [gecmis1, gecmis2, gelecek];
    const e = ciz();
    const ana = () => e.UNSAFE_getAllByType(ScrollView)[0];
    fireEvent(ana(), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 700 } } });
    fireEvent(ana(), 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 0, y: 900 } } });
    fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
    fireEvent.press(e.getByTestId('secim-cik'));
    kaydir.mockClear();
    fireEvent(ana(), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 700 } } });
    // 1. deneme: içerik 1000 → en çok 300'e kaydırılabilir (kırpıldı).
    fireEvent(ana(), 'contentSizeChange', 390, 1000);
    expect(kaydir).toHaveBeenLastCalledWith({ y: 300, animated: false });
    // Aynı boy hak yemez.
    fireEvent(ana(), 'contentSizeChange', 390, 1000);
    expect(kaydir).toHaveBeenCalledTimes(1);
    // 2. deneme: içerik 1400 → 700 (yine kırpıldı).
    fireEvent(ana(), 'contentSizeChange', 390, 1400);
    expect(kaydir).toHaveBeenLastCalledWith({ y: 700, animated: false });
    // 3. deneme: içerik 1500 → 800 (son hak).
    fireEvent(ana(), 'contentSizeChange', 390, 1500);
    expect(kaydir).toHaveBeenLastCalledWith({ y: 800, animated: false });
    // Hak bitti.
    fireEvent(ana(), 'contentSizeChange', 390, 2000);
    expect(kaydir).toHaveBeenCalledTimes(3);
    // Ekran okuyucuyla kaydırma da (momentum sonu) denemeleri bitirir.
    fireEvent(ana(), 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 0, y: 900 } } });
    fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
    fireEvent.press(e.getByTestId('secim-cik'));
    kaydir.mockClear();
    fireEvent(ana(), 'contentSizeChange', 390, 1000);
    fireEvent(ana(), 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 0, y: 100 } } });
    fireEvent(ana(), 'contentSizeChange', 390, 1600);
    expect(kaydir).toHaveBeenCalledTimes(1);

    // Hedefe varınca durur.
    fireEvent(ana(), 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 0, y: 400 } } });
    fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
    fireEvent.press(e.getByTestId('secim-cik'));
    kaydir.mockClear();
    fireEvent(ana(), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 700 } } });
    fireEvent(ana(), 'contentSizeChange', 390, 1200);
    expect(kaydir).toHaveBeenLastCalledWith({ y: 400, animated: false });
    fireEvent(ana(), 'contentSizeChange', 390, 1600);
    expect(kaydir).toHaveBeenCalledTimes(1);

    // Kullanıcı kendisi kaydırınca kalan denemeler biter.
    fireEvent(ana(), 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 0, y: 900 } } });
    fireEvent(e.getByTestId('gezilerim-yaklasan-y1'), 'longPress');
    fireEvent.press(e.getByTestId('secim-cik'));
    kaydir.mockClear();
    fireEvent(ana(), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 700 } } });
    fireEvent(ana(), 'contentSizeChange', 390, 1000);
    expect(kaydir).toHaveBeenLastCalledWith({ y: 300, animated: false });
    fireEvent(ana(), 'scrollEndDrag', { nativeEvent: { contentOffset: { x: 0, y: 120 } } });
    fireEvent(ana(), 'contentSizeChange', 390, 1600);
    expect(kaydir).toHaveBeenCalledTimes(1);
    kaydir.mockRestore();
  });

  it('#793 inceleme 1: son satıra basılı tutunca hedef içerik boyuyla sınırlanır (iOS\'ta altta boşluk kalmaz)', () => {
    const kaydir = jest.spyOn(ScrollView.prototype, 'scrollTo');
    mockVeri = [gecmis1, gecmis2, gelecek];
    const e = ciz();
    fireEvent(e.getByTestId('gezilerim-gecmis-g2').children[0] as never, 'longPress');
    const liste = e.getByTestId('secim-liste');
    fireEvent(liste, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 300 } } });
    fireEvent(e.getByTestId('secim-satir-g2'), 'layout', { nativeEvent: { layout: { x: 0, y: 900, width: 390, height: 88 } } });
    fireEvent(liste, 'contentSizeChange', 390, 988);
    // Ortalamak 794 isterdi; en büyük kaydırma 988 - 300 = 688.
    expect(kaydir).toHaveBeenLastCalledWith({ y: 688, animated: false });
    expect(kaydir).toHaveBeenCalledTimes(1);
    kaydir.mockRestore();
  });

  it('Geçmiş ekranında da basılı tutunca seçim; üyesi olduğun gezi ayrılır', async () => {
    mockParam = { bolum: 'gecmis' };
    const uyeOlunan = seyahat('u1', 'Düzce Gezisi', '2026-08-01', '2026-08-03', [uye('d', 'Deniz', 'owner'), uye('ben', 'Ece Ö')]);
    mockVeri = [gecmis1, uyeOlunan];
    mockAyril.mockResolvedValue(undefined);
    const e = ciz('gecmis');
    fireEvent(e.getByRole('button', { name: /^Düzce Gezisi,/ }), 'longPress');
    expect(e.getByText('1 seçildi')).toBeTruthy();
    expect(e.getByTestId('secim-tekrar')).toBeTruthy();
    // #761 inceleme 2: yalnız ayrılmada "sil" denmez.
    expect(e.getByTestId('secim-sil').props.accessibilityLabel).toBe('Ayrıl');
    fireEvent.press(e.getByTestId('secim-sil'));
    expect(e.getByText('1 geziden ayrılınsın mı?')).toBeTruthy();
    expect(e.queryByText('1 gezi silinsin mi?')).toBeNull();
    expect(e.getByText("Düzce Gezisi'nden ayrılırsın; diğerleri için durur.")).toBeTruthy();
    // #763 KK+3: yalnız ayrılmada "Bu geri alınamaz." yerine davet notu.
    expect(e.getByText('Yeniden katılmak için davet gerekir.')).toBeTruthy();
    expect(e.queryByText('Bu geri alınamaz.')).toBeNull();
    expect(e.getByTestId('secim-onay-sil').props.accessibilityLabel).toBe('Ayrıl');
    fireEvent.press(e.getByTestId('secim-onay-sil'));
    await waitFor(() => expect(e.getByText('1 geziden ayrıldın')).toBeTruthy());
    expect(mockAyril).toHaveBeenCalledWith('u1');
    expect(mockSil).not.toHaveBeenCalled();
  });
});
