// #1503 KK1 (#1501 küçükleri): web'de yer kartı açılınca ekran okuyucu odağı ad düğmesine `erisimOdagi`'den bir kez verilir
// (#943: web'de `findNodeHandle` yok, odak tek yoldan; `YerKarti33`'ün KK9 etkisi). Çağrı silinirse ya da yeniden web atlaması
// konursa bu test düşer. Gerçek `HaritaListe`; yalnız yerel harita (react-native-maps) ve `erisimOdagi` taklit. Yer adları ve
// konumlar uydurmadır (Google verisi yok). KK3: yalnız test dosyası.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { erisimOdagi } from '@/lib/erisimOdagi';

jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(() => Promise.resolve({ type: 'opened' })) }));
jest.mock('@/lib/supabase', () => ({ supabase: { functions: { invoke: async () => ({ data: null, error: null }) } } }));
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/erisimOdagi', () => ({ erisimOdagi: jest.fn() }));
jest.mock('@/components/harita/pinOnYukleme', () => ({ usePinGorselleri: () => true }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: () => ({ data: undefined }) }));

type Olay = { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number };
type NativeP = { onRegionChangeComplete?: (b: Olay) => void; onMapReady?: () => void };
const mockNative: { son: NativeP } = { son: {} };
function mockHaritaYaz(p: NativeP) {
  mockNative.son = p;
}
jest.mock('react-native-maps', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const react = jest.requireActual<typeof import('react')>('react');
  const MapView = react.forwardRef((p: NativeP & { children?: unknown }, ref) => {
    react.useImperativeHandle(ref, () => ({
      animateToRegion: () => undefined,
      animateCamera: () => undefined,
      fitToCoordinates: () => undefined,
      pointForCoordinate: async () => ({ x: 0, y: 0 }),
    }));
    mockHaritaYaz(p);
    return <View>{p.children as never}</View>;
  });
  const Marker = (p: { children?: unknown; accessibilityLabel?: string }) => <View accessibilityLabel={p.accessibilityLabel}>{p.children as never}</View>;
  const Bos = () => null;
  return { __esModule: true, default: MapView, Marker, Circle: Bos, Polyline: Bos, PROVIDER_GOOGLE: 'google' };
});

const MERKEZ = { lat: 40.735, lng: 31.607 };
const yer = (n: number, ad: string, lat: number, lng: number): HaritaListeYeri => ({
  place_id: `p${n}`,
  ad,
  no: n,
  lat,
  lng,
  ilce: 'Merkez',
  kategori: 'carsi',
  kategoriAdi: 'Çarşı',
  primary_type: 'tourist_attraction',
  neden: null,
});
const BIR = yer(1, 'Örnek Çarşı', MERKEZ.lat, MERKEZ.lng);
const IKI = yer(2, 'Örnek Kale', MERKEZ.lat + 0.003, MERKEZ.lng + 0.004);

function kur() {
  const r = render(
    <HaritaListe
      testID="kap"
      yerler={[BIR, IKI]}
      kategoriler={null}
      ipucuAnahtari="test1503"
      kategori={null}
      onKategori={() => undefined}
      ilAdi="Bolu"
      otel={MERKEZ}
      merkez={MERKEZ}
      ilkMerkez={MERKEZ}
      ilkZoom={14}
      tz="Europe/Istanbul"
      listede={() => false}
      listeHazir
      onDegistir={() => undefined}
      onAc={() => undefined}
    />,
  );
  act(() => {
    r.getByTestId('kap').props.onLayout({ nativeEvent: { layout: { width: 390, height: 760, x: 0, y: 0 } } });
    mockNative.son.onMapReady?.();
  });
  act(() => mockNative.son.onRegionChangeComplete?.({ latitude: MERKEZ.lat, longitude: MERKEZ.lng, latitudeDelta: 0.02, longitudeDelta: 0.02 }));
  act(() => {
    jest.advanceTimersByTime(1000);
  });
  // Liste sayfası açılır (satırlar görünür).
  fireEvent.press(r.getByTestId('v33-tutamak'));
  act(() => {
    jest.advanceTimersByTime(1000);
  });
  return r;
}

const odak = jest.mocked(erisimOdagi);
/** Ad düğmesinin örneği: `erisimOdagi`'ye verilen görünüm bu olmalı (başka bir öğe değil). */
const adDugmesi = () => screen.getByTestId('v33-kart-ayrinti');
/**
 * `erisimOdagi`'ye verilen görünüm ad düğmesi mi: `adRef` Pressable'ın içindeki View'in örneğidir. Ad düğmesinin yerel öğesinden
 * yukarı, `testID`'si hâlâ `v33-kart-ayrinti` olan bileşenlerde (Pressable → View) aranır; kartın başka bir öğesi sayılmaz.
 */
const adaMi = (g: unknown) => {
  let n = adDugmesi() as unknown as { instance?: unknown; parent?: unknown; props?: { testID?: string } } | null;
  while (n && n.props?.testID === 'v33-kart-ayrinti') {
    if (g != null && n.instance === g) return true;
    n = n.parent as typeof n;
  }
  return false;
};

const ILK_OS = Object.getOwnPropertyDescriptor(Platform, 'OS');
beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'web' });
  odak.mockClear();
});
afterEach(() => {
  if (ILK_OS) Object.defineProperty(Platform, 'OS', ILK_OS);
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('#1503 KK1 · web: yer kartı açılınca odak ad düğmesine erisimOdagi ile', () => {
  it('kart açılınca (sayfa oturduktan sonra) erisimOdagi tam bir kez, ad düğmesiyle çağrılır', () => {
    expect(Platform.OS).toBe('web');
    kur();
    odak.mockClear();
    fireEvent.press(screen.getByTestId('satir-p2'));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Kale');
    // Sayfa oturmadan odak verilmez.
    expect(odak.mock.calls.filter(([g]) => adaMi(g))).toHaveLength(0);
    act(() => {
      jest.advanceTimersByTime(400);
    });
    const adaCagrilar = odak.mock.calls.filter(([g]) => adaMi(g));
    expect(adaCagrilar).toHaveLength(1);
    // Kart açık kaldıkça yeniden çağrılmaz.
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(odak.mock.calls.filter(([g]) => adaMi(g))).toHaveLength(1);
  });

  it('kart kapanıp başka yerin kartı açılınca yeni kartın adına yine bir kez', () => {
    kur();
    fireEvent.press(screen.getByTestId('satir-p2'));
    act(() => {
      jest.advanceTimersByTime(400);
    });
    fireEvent.press(screen.getByTestId('v33-kart-kapat'));
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    odak.mockClear();
    fireEvent.press(screen.getByTestId('satir-p1'));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Çarşı');
    act(() => {
      jest.advanceTimersByTime(400);
    });
    expect(odak.mock.calls.filter(([g]) => adaMi(g))).toHaveLength(1);
  });
});
