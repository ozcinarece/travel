// #1107 Nereye küçükleri (#1103 incelemesi; kanvas `Kur_v39_Nereye`): geri okunun 44 pt alanı satırın içinde (KK1), önbellekte
// boş sonucu olan sorgudan yeni harfe geçince Autocomplete gecikmesi boyunca "Sonuç bulunamadı" yok (KK2), ✕ 22 pt daire içinde 12 pt SVG (KK3).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { GeziKurEkrani } from '@/components/geziKur/GeziKurEkrani';
import { ONERI_GECIKME_MS as G } from '@/features/yerler/api';
import { t } from '@/i18n';
import { minDokunma } from '@/theme';

// #1572: il tanıtımı yok (B1 öncesi gibi); il seçimi bugünkü yoldan sihirbazı açar.
jest.mock('@/features/geziKur/ilTanitimi', () => ({ ...jest.requireActual<object>('@/features/geziKur/ilTanitimi'), useIlTanitimi: () => ({ isPending: false, data: null }) }));
jest.mock('@/features/icerik/sehirKapaklari', () => ({
  ...jest.requireActual<object>('@/features/icerik/sehirKapaklari'),
  useSehirKapaklari: () => ({ data: [] }),
}));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
// #1504: yayındaki il kimliği yok (bugünkü yol; il kimliği nereye1504.test.tsx'te).
jest.mock('@/features/geziKur/ilKimligi', () => ({
  ...jest.requireActual<object>('@/features/geziKur/ilKimligi'),
  useIlKimlikleri: () => ({ data: {}, isError: false }),
}));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } }, hazir: true, hesapli: true }) }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), navigate: jest.fn(), canGoBack: () => true },
}));
jest.mock('@/features/icerik/kesfetAkisi', () => ({
  ...jest.requireActual<object>('@/features/icerik/kesfetAkisi'),
  useKesfetAkisi: () => ({ data: [], isLoading: false, isError: false }),
}));
jest.mock('@/features/arkadaslar/sorgular', () => ({ useArkadasPaylasimlari: () => ({ data: [] }), useArkadaslarim: () => ({ data: [] }) }));
jest.mock('@/features/icerik/sorgular', () => ({ useSehirler: () => ({ data: [{ id: 's-bolu', ad: 'Bolu', slug: 'bolu' }], isLoading: false }) }));
jest.mock('@/features/sihirbaz/girisler', () => ({
  adlaSehirSecimi: jest.fn(),
  sehirSecimi: jest.fn(),
  icerikSehirSecimi: jest.fn(),
  useIcerikSehirSecimi: () => ({ data: undefined }),
}));
jest.mock('@/features/icerik/ilOnerileri', () => ({
  ...jest.requireActual<object>('@/features/icerik/ilOnerileri'),
  useIlYerleri: () => ({ data: undefined }),
}));
// Gerçek `useOneriler` gibi: sorgu `ONERI_GECIKME_MS` gecikmeyle anahtara geçer; önbellekteki yanıt o anahtarınki, yoksa bekleniyor.
// #1140 KK2: süre gerçek değerden (300) farklı tutulur; ekran sabit yerine sayı kullanırsa ekran ile hook ayrışır ve "Qwx" sınaması düşer.
const mockOnbellek = new Map<string, { place_id: string; ana: string; ikincil: string; tipler: string[] }[]>();
jest.mock('@/features/yerler/api', () => {
  const { useGecikmeli } = jest.requireActual<typeof import('@/lib/useGecikmeli')>('@/lib/useGecikmeli');
  const gecikme = 450;
  return {
    ...jest.requireActual<object>('@/features/yerler/api'),
    ONERI_GECIKME_MS: gecikme,
    useSehirOnerileri: (g: string) => {
      const gecikmis = useGecikmeli(g.trim(), gecikme);
      const data = gecikmis.length >= 2 ? mockOnbellek.get(gecikmis) : undefined;
      return { data, isError: false, isFetching: gecikmis.length >= 2 && data === undefined };
    },
  };
});

beforeEach(() => {
  mockOnbellek.clear();
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

const yaz = (metin: string) => fireEvent.changeText(screen.getByLabelText(t('geziKur.sehirEtiket')), metin);
const bekle = (ms: number) =>
  act(() => {
    jest.advanceTimersByTime(ms);
  });

describe('#1107 KK1 geri okunun dokunma alanı', () => {
  it('okun 6 pt alt taşması satırın alt boşluğunda; kutu 8 pt aşağıda, görünen aralık 14 pt', () => {
    render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    const ust = StyleSheet.flatten(screen.getByTestId('kur-ust').props.style);
    const geri = StyleSheet.flatten(within(screen.getByTestId('kur-ust')).getByLabelText(t('genel.geri')).props.style);
    expect(geri).toMatchObject({ width: minDokunma, height: minDokunma, marginVertical: -6 });
    expect(ust.paddingBottom).toBe(6);
    expect(ust.paddingTop).toBeGreaterThanOrEqual(6);
    // #1571 KK1: kutu yapışık sarmalın içinde; 8 pt boşluk sarmalın üst iç boşluğu.
    const kutu = StyleSheet.flatten(screen.getByTestId('kur-sehir-yapiskan').props.style);
    expect(kutu.paddingTop).toBe(8);
    expect((ust.paddingBottom as number) + (kutu.paddingTop as number)).toBe(14);
  });
});

describe('#1107 KK2 boş sonuçtan yeni harfe geçiş', () => {
  it('"Qw" boş döndükten sonra "Qwx" yazılınca gecikme boyunca "Sonuç bulunamadı" yok, çark var; yanıt boşsa sonra görünür', () => {
    mockOnbellek.set('Qw', []);
    const { rerender } = render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    yaz('Qw');
    bekle(G);
    expect(screen.getByText(t('geziKur.nereye.sonucBulunamadi'))).toBeTruthy();

    yaz('Qwx');
    expect(screen.queryByText(t('geziKur.nereye.sonucBulunamadi'))).toBeNull();
    expect(screen.getByTestId('nereye-bekliyor')).toBeTruthy();
    bekle(G - 1);
    expect(screen.queryByText(t('geziKur.nereye.sonucBulunamadi'))).toBeNull();
    expect(screen.getByTestId('nereye-bekliyor')).toBeTruthy();
    // Gecikme doldu, yanıt bekleniyor: yine çark.
    bekle(1);
    expect(screen.queryByText(t('geziKur.nereye.sonucBulunamadi'))).toBeNull();
    expect(screen.getByTestId('nereye-bekliyor')).toBeTruthy();
    // Yanıt boş geldi.
    mockOnbellek.set('Qwx', []);
    rerender(<GeziKurEkrani onKendiRota={jest.fn()} />);
    expect(screen.getByText(t('geziKur.nereye.sonucBulunamadi'))).toBeTruthy();
    expect(screen.queryByTestId('nereye-bekliyor')).toBeNull();
  });

  it('eski sorgunun sonuçları varken yeni harfte satırlar kalır, çark araya girmez', () => {
    mockOnbellek.set('Par', [{ place_id: 'p-paris', ana: 'Paris', ikincil: 'Fransa', tipler: [] }]);
    render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    yaz('Par');
    bekle(G);
    expect(screen.getByTestId('nereye-satir-0')).toBeTruthy();
    yaz('Pari');
    expect(screen.getByTestId('nereye-satir-0')).toBeTruthy();
    expect(screen.queryByTestId('nereye-bekliyor')).toBeNull();
    expect(screen.queryByText(t('geziKur.nereye.sonucBulunamadi'))).toBeNull();
  });
});

describe('#1107 KK3 ✕ simgesi (kanvas Kur_v39_Nereye)', () => {
  it('22 pt gri daire içinde 12 pt SVG çarpı (çizgi 3, beyaz); metin glifi yok', () => {
    render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    yaz('Bolu');
    const dugme = screen.getByLabelText(t('geziKur.sehirTemizle'));
    expect(StyleSheet.flatten(dugme.props.style)).toMatchObject({ width: 22, height: 22, borderRadius: 11, backgroundColor: '#C8CDD9' });
    const ic = within(dugme);
    expect(ic.UNSAFE_getByType(Svg).props).toMatchObject({ width: 12, height: 12, strokeWidth: 3, stroke: '#FFFFFF' });
    expect(ic.UNSAFE_getByType(Path).props.d).toBe('M6 6l12 12M18 6L6 18');
    expect(ic.queryByText('✕')).toBeNull();
  });
});

// #1571: popüler şehirlerin tema isteği bu testlerde yok (QueryClient yok).
jest.mock('@/features/geziKur/populer', () => ({ ...jest.requireActual<object>('@/features/geziKur/populer'), useIlTemalari: () => ({ data: undefined }) }));
