// #870 Ana sayfa → Kur geçişi: parametre çözümü (KK1 · KK6), yığın geçişi (KK1 · KK4 · KK5), kutu kayması (KK2) ve hareketi
// azalt dalı (KK5). Hareketin kendisi Reanimated'da (UI iş parçacığı); jest'te resmi taklitle yalnız dallar sınanır.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { GeziKurEkrani } from '@/components/geziKur/GeziKurEkrani';
import { aramaGecisi, GERI_MS, kutuBaslangicFarki, yatayBaslangicFarki, yiginGecisi } from '@/features/geziKur/gecis';
import { t } from '@/i18n';

// #921: hareketi azalt kararı hareket dosyasından (tek kural); testte elle verilir.
// #1572: il tanıtımı yok (B1 öncesi gibi); il seçimi bugünkü yoldan sihirbazı açar.
jest.mock('@/features/geziKur/ilTanitimi', () => ({ ...jest.requireActual<object>('@/features/geziKur/ilTanitimi'), useIlTanitimi: () => ({ isPending: false, data: null }) }));
jest.mock('@/ui/hareketTemel', () => ({
  ...jest.requireActual<object>('@/ui/hareketTemel'),
  hareketiAzaltMi: jest.fn(() => false),
  useHareketiAzalt: jest.fn(() => false),
}));
// #895: şehir kapakları (RPC) testte `useSehirler` verisinden; kapak kuralı gerçek.
jest.mock('@/features/icerik/sehirKapaklari', () => ({
  ...jest.requireActual<object>('@/features/icerik/sehirKapaklari'),
  useSehirKapaklari: () => ({ data: jest.requireMock<{ useSehirler: () => { data?: unknown } }>('@/features/icerik/sorgular').useSehirler().data }),
}));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
// #1504: yayındaki il kimliği yok (bugünkü yol; il kimliği nereye1504.test.tsx'te).
jest.mock('@/features/geziKur/ilKimligi', () => ({
  ...jest.requireActual<object>('@/features/geziKur/ilKimligi'),
  useIlKimlikleri: () => ({ data: {}, isError: false }),
}));
// #1058: Nereye listesinin verisi (il listesi, Google Autocomplete) testte istek atmaz.
jest.mock('@/features/icerik/ilOnerileri', () => ({ ...jest.requireActual<object>('@/features/icerik/ilOnerileri'), useIlYerleri: () => ({ data: undefined }) }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useSehirOnerileri: () => ({ data: undefined, isError: false }) }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } }, hazir: true, hesapli: true }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), navigate: jest.fn(), canGoBack: () => true } }));
jest.mock('@/features/icerik/kesfetAkisi', () => ({ useKesfetAkisi: () => ({ data: [], isLoading: false, isError: false, isFetching: false, refetch: jest.fn() }) }));
jest.mock('@/features/arkadaslar/sorgular', () => ({ useArkadasPaylasimlari: () => ({ data: [] }) }));
jest.mock('@/features/icerik/sorgular', () => ({ useSehirler: () => ({ data: [] }) }));
jest.mock('@/features/geziKur/kimlerle', () => ({ useKimlerle: () => ({ secilenIdleri: [] }) }));

const azalt = jest.requireMock<{ useHareketiAzalt: jest.Mock }>('@/ui/hareketTemel').useHareketiAzalt;
const eskiYerTutucu = () => screen.queryByText(t('anasayfa.v9.ara'), { includeHiddenElements: true });

afterEach(() => {
  azalt.mockReturnValue(false);
});

describe('#870 parametreler', () => {
  it('KK1 · KK6: yalnız gecis=arama geçiş açar; y sayı değilse ölçüsüz', () => {
    expect(aramaGecisi('arama', '412')).toEqual({ kutuY: 412 });
    expect(aramaGecisi('arama', '412.5')).toEqual({ kutuY: 412.5 });
    expect(aramaGecisi('arama', undefined)).toEqual({ kutuY: null });
    expect(aramaGecisi('arama', '')).toEqual({ kutuY: null });
    expect(aramaGecisi('arama', 'abc')).toEqual({ kutuY: null });
    // Kur'un diğer girişleri ve hareketi azalt: geçiş yok.
    expect(aramaGecisi(undefined, '412')).toBeNull();
    expect(aramaGecisi('dogrudan', '412')).toBeNull();
  });

  it('KK1 · KK4 · KK5: kutudan gelince kısa solma (≤ 200 ms), hareketi azaltta geçiş yok, diğer girişler varsayılan', () => {
    expect(yiginGecisi('arama')).toEqual({ animation: 'fade', animationDuration: GERI_MS });
    expect(GERI_MS).toBeLessThanOrEqual(200);
    expect(yiginGecisi('dogrudan')).toEqual({ animation: 'none' });
    expect(yiginGecisi(undefined)).toBeNull();
    expect(yiginGecisi('baska')).toBeNull();
  });

  it('KK2: kutu ana sayfadaki yerinden başlar (iki kutunun dikey ortası üst üste)', () => {
    // Ana sayfa kutusu y=400 (54 pt, #901; ortası 427); Kur kutusu y=120 (56 pt, ortası 148) → 279 pt aşağıdan başlar.
    expect(kutuBaslangicFarki(400, 120)).toBe(279);
    // Kutu Kur'dakinden yukarıdaysa aşağı doğru kayar.
    expect(kutuBaslangicFarki(80, 120)).toBe(-41);
  });
});

describe('#901 KK3 yatay açılış', () => {
  it('x ve genişlik ikisi de sayıysa geçer; biri eksikse yalnız y', () => {
    expect(aramaGecisi('arama', '412', '32', '326')).toEqual({ kutuY: 412, kutuX: 32, kutuG: 326 });
    expect(aramaGecisi('arama', '412', '32', undefined)).toEqual({ kutuY: 412 });
    expect(aramaGecisi('arama', '412', 'abc', '326')).toEqual({ kutuY: 412 });
    expect(aramaGecisi('arama', '412', '32', '0')).toEqual({ kutuY: 412 });
  });

  it('Kur kutusu ana sayfadakinin kenarlarından başlar: alanın içindeki kutu her yandan 16 pt içeride', () => {
    // 390 pt ekran: ana sayfa kutusu x=32, 326 pt; Kur kutusu x=16, 358 pt.
    expect(yatayBaslangicFarki(32, 326, 16, 358)).toEqual({ sol: 16, sag: 16 });
    expect(yatayBaslangicFarki(16, 358, 16, 358)).toEqual({ sol: 0, sag: 0 });
  });
});

describe('#870 Kur açılışı', () => {
  it('KK2: kutudan gelince ana sayfanın yer tutucusu kutuda, ekran okuyucuya gizli; Kur yer tutucusu yerinde', () => {
    render(<GeziKurEkrani onKendiRota={jest.fn()} gecis={{ kutuY: 400 }} />);
    expect(screen.getByLabelText(t('geziKur.sehirEtiket')).props.placeholder).toBe(t('geziKur.sehirYer'));
    expect(eskiYerTutucu()).toBeTruthy();
    expect(screen.queryByText(t('anasayfa.v9.ara'))).toBeNull();
    expect(screen.getByText(t('geziKur.baslik'))).toBeTruthy();
    expect(screen.getByTestId('kur-sehir-yapiskan')).toBeTruthy();
  });

  it('KK5: hareketi azalt açıksa geçiş yok (eski yer tutucu çizilmez)', () => {
    azalt.mockReturnValue(true);
    render(<GeziKurEkrani onKendiRota={jest.fn()} gecis={{ kutuY: 400 }} />);
    expect(eskiYerTutucu()).toBeNull();
    expect(screen.getByLabelText(t('geziKur.sehirEtiket'))).toBeTruthy();
  });

  it('KK6: ölçü yoksa ya da başka girişten gelindiyse kutu oynamaz, ekran aynı', () => {
    const { unmount } = render(<GeziKurEkrani onKendiRota={jest.fn()} gecis={{ kutuY: null }} />);
    expect(eskiYerTutucu()).toBeNull();
    expect(screen.getByTestId('kur-sehir-yapiskan')).toBeTruthy();
    unmount();
    render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    expect(eskiYerTutucu()).toBeNull();
    expect(screen.getByTestId('kur-sehir-kutu')).toBeTruthy();
  });
});

describe('#925 Kur açılışı küçükleri', () => {
  const duz = (st: unknown) => StyleSheet.flatten(st as never) as Record<string, unknown>;

  it('KK4: yatay açılış kenar boşluğuyla (margin) değil; kutunun kenar boşluğu sabit 16', () => {
    render(<GeziKurEkrani onKendiRota={jest.fn()} gecis={{ kutuY: 400, kutuX: 32, kutuG: 326 }} />);
    const stil = duz(screen.getByTestId('kur-sehir-kutu').props.style);
    expect(stil.marginHorizontal).toBe(16);
    expect(stil.marginLeft).toBeUndefined();
    expect(stil.marginRight).toBeUndefined();
  });

  it('KK5: solan eski yazı rengini Kur yer tutucusunun rengine doğru değiştirir (aynı renkte buluşur)', () => {
    // Resmi taklitte `interpolateColor` boş döner; çağrıyı yakalayıp başlangıç rengini veririz.
    const reanimated = jest.requireMock<{ interpolateColor: (...a: unknown[]) => unknown }>('react-native-reanimated');
    const renkGecisi = jest.spyOn(reanimated, 'interpolateColor').mockImplementation((...a: unknown[]) => (a[2] as string[])[0]);
    try {
      render(<GeziKurEkrani onKendiRota={jest.fn()} gecis={{ kutuY: 400 }} />);
      expect(renkGecisi).toHaveBeenCalledWith(0, [0, 1], ['#0E1430', '#9AA0B4']);
      const yer = screen.getByLabelText(t('geziKur.sehirEtiket'));
      // Son renk Kur yer tutucusunun rengi.
      expect(yer.props.placeholderTextColor).toBe('#9AA0B4');
      expect(duz(eskiYerTutucu()!.props.style)).toMatchObject({ color: '#0E1430' });
      // #1039 KK2: saydamlık yazıyı saran alanda.
      expect(duz(screen.getByTestId('kur-eski-yer-tutucu', { includeHiddenElements: true }).props.style)).toMatchObject({ opacity: 1 });
    } finally {
      renkGecisi.mockRestore();
    }
  });

  it('#1039 KK2: eski yer tutucu kutuyu dolduran alanın ortasında, "Hangi şehir?" ile aynı satırda (üst üste iki satır yok)', () => {
    render(<GeziKurEkrani onKendiRota={jest.fn()} gecis={{ kutuY: 400 }} />);
    const alan = duz(screen.getByTestId('kur-eski-yer-tutucu', { includeHiddenElements: true }).props.style);
    expect(alan).toMatchObject({ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, justifyContent: 'center' });
    // Yazının kendisi mutlak konumlu değil: web'de kutunun üstüne yapışmaz.
    expect(duz(eskiYerTutucu()!.props.style).position).toBeUndefined();
  });

  it('#896 KK4: eski yer tutucu dokunuşu geçirir; `pointerEvents` prop değil stilde (web uyarısı yok)', () => {
    render(<GeziKurEkrani onKendiRota={jest.fn()} gecis={{ kutuY: 400 }} />);
    const alan = screen.getByTestId('kur-eski-yer-tutucu', { includeHiddenElements: true });
    expect(alan.props.pointerEvents).toBeUndefined();
    expect(duz(alan.props.style)).toMatchObject({ pointerEvents: 'none' });
  });
});


// #1571: popüler şehirlerin tema isteği bu testlerde yok (QueryClient yok).
jest.mock('@/features/geziKur/populer', () => ({ ...jest.requireActual<object>('@/features/geziKur/populer'), useIlTemalari: () => ({ data: undefined }) }));
