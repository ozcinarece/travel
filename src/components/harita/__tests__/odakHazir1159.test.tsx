// #1159 öz-inceleme (KK1, Android): `odak` harita hazır olunca uygulanır. react-native-maps 1.27.2 Android `onMapReady`'den
// önceki `animateToRegion`'ı düşürür; Plan haritası artık merkez değişince yeniden kurulmadığı için geç gelen şehir konumu
// kameradan gider. Hazırdan önce gelen istek hazır olunca bir kez uygulanır; yeniden bağlanma (ikinci onMapReady, yeni nesil)
// eski isteği yeniden oynatmaz. Koordinatlar uydurmadır.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { Harita } from '../Harita.native';
import type { HaritaOdagi } from '../tipler';

jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('../pinOnYukleme', () => ({ usePinGorselleri: () => true }));
const mockNative: { hazir?: () => void; bolgeler: { latitude: number; longitude: number }[] } = { bolgeler: [] };
jest.mock('react-native-maps', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const react = jest.requireActual<typeof import('react')>('react');
  const MapView = react.forwardRef((p: { children?: unknown; onMapReady?: () => void }, ref) => {
    react.useImperativeHandle(ref, () => ({
      animateToRegion: (b: { latitude: number; longitude: number }) => mockNative.bolgeler.push(b),
      animateCamera: () => undefined,
      fitToCoordinates: () => undefined,
      pointForCoordinate: async () => ({ x: 0, y: 0 }),
    }));
    mockNative.hazir = p.onMapReady;
    return <View>{p.children as never}</View>;
  });
  const Bos = () => null;
  return { __esModule: true, default: MapView, Marker: Bos, Circle: Bos, Polyline: Bos, PROVIDER_GOOGLE: 'google' };
});
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }) }));

const YEDEK = { lat: 39, lng: 35 };
const SEHIR = { lat: 40.73, lng: 31.6 };

beforeEach(() => {
  mockNative.bolgeler.length = 0;
  jest.replaceProperty(Platform, 'OS', 'android');
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('#1159 Harita.native odak hazırı bekler', () => {
  it('hazırdan önce gelen odak hazır olunca bir kez uygulanır; yeniden bağlanma onu yeniden oynatmaz', () => {
    const odak: HaritaOdagi = { konum: SEHIR, zoom: 13, sayac: 0 };
    const ekran = render(<Harita merkez={YEDEK} zoom={6} />);
    ekran.rerender(<Harita merkez={YEDEK} zoom={6} odak={odak} />);
    expect(mockNative.bolgeler).toHaveLength(0);
    act(() => mockNative.hazir?.());
    expect(mockNative.bolgeler).toHaveLength(1);
    expect(mockNative.bolgeler[0]).toMatchObject({ latitude: SEHIR.lat, longitude: SEHIR.lng });
    // Aynı istek yeniden çizimde tekrar uygulanmaz.
    ekran.rerender(<Harita merkez={YEDEK} zoom={6} odak={odak} />);
    // #79 yeniden bağlanma: eşikten sonra ikinci onMapReady → yeni nesil (hazır false), sonra yeniden hazır.
    const simdi = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(simdi + 5_000);
    act(() => mockNative.hazir?.());
    act(() => mockNative.hazir?.());
    expect(mockNative.bolgeler).toHaveLength(1);
  });

  it('hazırken gelen yeni odak hemen uygulanır', () => {
    const ekran = render(<Harita merkez={YEDEK} zoom={6} />);
    act(() => mockNative.hazir?.());
    ekran.rerender(<Harita merkez={YEDEK} zoom={6} odak={{ konum: SEHIR, zoom: 13, sayac: 1 }} />);
    expect(mockNative.bolgeler).toHaveLength(1);
  });
});
