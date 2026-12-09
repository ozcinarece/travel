// #607 KK5: "Geri al" bandı görünürken gelen kısa bildirim kaybolmaz; bant kapanınca 3 sn gösterilir.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook } from '@testing-library/react-native';

import { useBantVarkenBeklet, useKisaBildirim } from '@/components/ui/KisaBildirim';
import type { GelenDavet } from '@/features/davet/uygulamaIci';

import GezilerimEkrani from '../../../app/(tabs)/(menu)/seyahatler';
import GezilerimTumuEkrani from '../../../app/gezilerim-tumu';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } }, hazir: true, hesapli: true }) }));
jest.mock('@/lib/baglanti', () => ({ useCevrimdisi: () => false }));
jest.mock('@/lib/anaSayfa', () => ({ useAnaSayfaBolumleri: () => ({ data: [], isPending: false }) }));
jest.mock('@/features/profil/sorgular', () => ({ useProfil: () => ({ data: { name: 'Ece Ö' } }) }));
jest.mock('@/features/icerik/sehirKapaklari', () => ({
  ...jest.requireActual<object>('@/features/icerik/sehirKapaklari'),
  useSehirKapaklari: () => ({ data: [], isLoading: false }),
}));
jest.mock('@/features/icerik/sorgular', () => ({ ...jest.requireActual<object>('@/features/icerik/sorgular'), useSehirler: () => ({ data: [] }) }));
jest.mock('@/features/davet/sorgular', () => ({ useSeyahattenAyril: () => ({ mutateAsync: jest.fn() }) }));
jest.mock('@/features/arkadaslar/sorgular', () => ({ useArkadasPaylasimlari: () => ({ data: [] }) }));
jest.mock('@/features/seyahatler/sorgular', () => ({
  useSeyahatler: () => ({ data: [], refetch: jest.fn(), isRefetching: false }),
  useSeyahatSil: () => ({ mutateAsync: jest.fn() }),
}));
let mockParam: { bolum?: string } = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParam,
  useNavigation: () => ({ setOptions: jest.fn() }),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));

// Davet eylemleri: ekranın verdiği bildirim işlevi yakalanır, bekleyen ret dışarıdan açılıp kapanır.
let mockBekleyen: GelenDavet | null = null;
let mockBildir: (m: string) => void = () => {};
jest.mock('@/features/davet/uygulamaIci', () => ({
  ...jest.requireActual<object>('@/features/davet/uygulamaIci'),
  useDavetlerim: () => ({ data: [] }),
  useDavetEylemleri: (onBildirim: (m: string) => void) => {
    mockBildir = onBildirim;
    return { davetler: [], yukleniyor: false, yenile: jest.fn(), katil: jest.fn(), katilan: null, reddet: jest.fn(), geriAl: jest.fn(), bekleyen: mockBekleyen };
  },
}));

const davet = { id: 'd1', trip_id: 't1', davet_eden_ad: 'Ayşe', davet_eden_foto: null, ad: null, sehir: 'Urla', start_date: null, end_date: null, gun_sayisi: 1, kisiler: [], olusturuldu: '2026-11-27T12:00:00Z' } as GelenDavet;

beforeEach(() => {
  jest.useFakeTimers();
  mockBekleyen = null;
  mockParam = {};
});
afterEach(() => {
  jest.useRealTimers();
});

describe('useKisaBildirim · askida', () => {
  const kur = () =>
    renderHook(({ bant }: { bant: boolean }) => {
      const b = useKisaBildirim();
      useBantVarkenBeklet(b.askida, bant);
      return b;
    }, { initialProps: { bant: false } });

  it('askıda değilken bugünkü gibi: hemen görünür, 3 sn sonra kalkar', () => {
    const h = kur();
    act(() => h.result.current.goster('Güncellenemedi'));
    expect(h.result.current.metin).toBe('Güncellenemedi');
    act(() => jest.advanceTimersByTime(3000));
    expect(h.result.current.metin).toBeNull();
  });

  it('bant varken gelen bildirim süresini bant arkasında harcamaz; bant kapanınca 3 sn görünür', () => {
    const h = kur();
    h.rerender({ bant: true });
    act(() => h.result.current.goster('Davet geri çevrilemedi, tekrar dene.'));
    expect(h.result.current.metin).toBeNull();
    act(() => jest.advanceTimersByTime(10000));
    h.rerender({ bant: false });
    expect(h.result.current.metin).toBe('Davet geri çevrilemedi, tekrar dene.');
    act(() => jest.advanceTimersByTime(2999));
    expect(h.result.current.metin).toBe('Davet geri çevrilemedi, tekrar dene.');
    act(() => jest.advanceTimersByTime(1));
    expect(h.result.current.metin).toBeNull();
  });

  it('bant açılırken ekranda olan bildirim de bekler, bant kapanınca baştan 3 sn', () => {
    const h = kur();
    act(() => h.result.current.goster('Güncellenemedi'));
    act(() => jest.advanceTimersByTime(2000));
    h.rerender({ bant: true });
    act(() => jest.advanceTimersByTime(5000));
    h.rerender({ bant: false });
    expect(h.result.current.metin).toBe('Güncellenemedi');
    act(() => jest.advanceTimersByTime(2999));
    expect(h.result.current.metin).toBe('Güncellenemedi');
  });

  it('bant sürerken birden çok bildirim gelirse sonuncusu; bant kapanınca bekleyen yoksa bir şey çıkmaz', () => {
    const h = kur();
    h.rerender({ bant: true });
    act(() => {
      h.result.current.goster('birinci');
      h.result.current.goster('ikinci');
    });
    h.rerender({ bant: false });
    expect(h.result.current.metin).toBe('ikinci');
    act(() => jest.advanceTimersByTime(3000));
    h.rerender({ bant: true });
    h.rerender({ bant: false });
    expect(h.result.current.metin).toBeNull();
  });
});

describe('ekranlar: bant kapanınca bildirim', () => {
  const sar = (el: React.ReactElement) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}>{el}</QueryClientProvider>
  );

  for (const [ad, Ekran, param] of [
    ['Gezilerim', GezilerimEkrani, {}],
    ['Tüm davetler', GezilerimTumuEkrani, { bolum: 'davetler' }],
  ] as const) {
    it(`${ad}: bant sürerken gelen ret hatası bant kalkınca görünür`, () => {
      mockParam = param;
      mockBekleyen = davet;
      const ekran = render(sar(<Ekran />));
      expect(ekran.getByTestId('geri-al-bandi')).toBeTruthy();
      act(() => mockBildir('Davet geri çevrilemedi, tekrar dene.'));
      act(() => jest.advanceTimersByTime(5000));
      mockBekleyen = null;
      ekran.rerender(sar(<Ekran />));
      expect(ekran.queryByTestId('geri-al-bandi')).toBeNull();
      expect(ekran.getByText('Davet geri çevrilemedi, tekrar dene.')).toBeTruthy();
      act(() => jest.advanceTimersByTime(3000));
      expect(ekran.queryByText('Davet geri çevrilemedi, tekrar dene.')).toBeNull();
    });
  }
});
