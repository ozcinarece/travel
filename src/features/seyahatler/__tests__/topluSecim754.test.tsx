// #754 Gezilerim v17 (UX önerileri kanvası r35: `Gezilerim_v17_Secim` · `Gezilerim_v17_SilOnay`): basılı tutunca çoklu seçim,
// toplu silme / ayrılma.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert, BackHandler } from 'react-native';

import { secimAlt } from '@/components/seyahatler/SecimModu';
import { kisilerMetni, onayMaddeleri, secimDegistir, silmeGruplari, sonucMetni, topluCalistir, tumunuDegistir, type Parca } from '@/features/seyahatler/topluSecim';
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
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParam,
}));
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
    const sonuc = await topluCalistir(silmeGruplari([tek, tek2, ortak, uyeOlunan], 'ben'), sil, ayril);
    expect(sonuc).toEqual({ basarili: 3, hatali: 1 });
    expect(sira).toEqual(['t1', 't2', 'o1', 'u1']);
    expect(sonucMetni(3, 0)).toBe('3 gezi silindi');
    expect(sonucMetni(2, 1)).toBe('2 gezi silindi, 1 silinemedi');
    expect(sonucMetni(0, 2)).toBe('Silinemedi. Tekrar dene.');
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
    expect(e.getByTestId('secim-satir-y1').props.accessibilityState).toEqual({ checked: true });
    // Yaklaşan gezi seçili: "Tekrar kur" yok.
    expect(e.queryByTestId('secim-tekrar')).toBeNull();
    fireEvent.press(e.getByTestId('secim-satir-g1'));
    expect(e.getByText('2 seçildi')).toBeTruthy();
    expect(e.getByText('2 geziyi sil')).toBeTruthy();
    expect(mockRouter.push).not.toHaveBeenCalled();
    fireEvent.press(e.getByTestId('secim-satir-y1'));
    // KK3: yalnız 1 geçmiş gezi seçili → "Tekrar kur".
    fireEvent.press(e.getByTestId('secim-tekrar'));
    expect(mockRouter.navigate).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ tekrar: 'g1' }) }));
    expect(e.queryByTestId('secim-modu')).toBeNull();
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

  it('KK4 · KK5: onay sayfası grupları yazar; biri silinemezse diğerleri sürer, kısa bildirim, mod kapanır', async () => {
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
    expect(e.queryByTestId('secim-modu')).toBeNull();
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
    fireEvent.press(e.getByTestId('secim-sil'));
    expect(e.getByText("Düzce Gezisi'nden ayrılırsın; diğerleri için durur.")).toBeTruthy();
    fireEvent.press(e.getByTestId('secim-onay-sil'));
    await waitFor(() => expect(e.getByText('1 gezi silindi')).toBeTruthy());
    expect(mockAyril).toHaveBeenCalledWith('u1');
    expect(mockSil).not.toHaveBeenCalled();
  });
});
