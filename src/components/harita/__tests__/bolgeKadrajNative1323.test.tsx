// #1323: native sığdırma (`fitToCoordinates`) kadraj isteğinin yan paylarını (`sol` / `sag`) `edgePadding`'e verir; verilmezse
// 48 / 48 (öbür haritalar eskisi gibi). Dar ekranda web ile aynı kuralla kısılır (`yanPaylari`). Koordinatlar uydurmadır.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';

import { Harita } from '../Harita.native';
import type { HaritaSigdirma, Konum } from '../tipler';

jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('../pinOnYukleme', () => ({ usePinGorselleri: () => true }));
const mockNative: { hazir?: () => void; sigdir: { edgePadding: Record<string, number> }[] } = { sigdir: [] };
jest.mock('react-native-maps', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const react = jest.requireActual<typeof import('react')>('react');
  const MapView = react.forwardRef((p: { children?: unknown; onMapReady?: () => void }, ref) => {
    react.useImperativeHandle(ref, () => ({
      animateToRegion: () => undefined,
      animateCamera: () => undefined,
      fitToCoordinates: (_c: unknown, o: { edgePadding: Record<string, number> }) => mockNative.sigdir.push(o),
      pointForCoordinate: async () => ({ x: 0, y: 0 }),
    }));
    mockNative.hazir = p.onMapReady;
    return <View>{p.children as never}</View>;
  });
  const Bos = () => null;
  return { __esModule: true, default: MapView, Marker: Bos, Circle: Bos, Polyline: Bos, PROVIDER_GOOGLE: 'google' };
});
const mockEn = { deger: 390 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: mockEn.deger, height: 844, scale: 2, fontScale: 1 }) }));

const NOKTALAR: Konum[] = [
  { lat: 40.4636, lng: 31.2072 },
  { lat: 40.4855, lng: 31.2405 },
];

function sigdir(k: HaritaSigdirma) {
  render(<Harita merkez={NOKTALAR[0]} zoom={13} sigdir={k} />);
  act(() => mockNative.hazir?.());
  return mockNative.sigdir.at(-1)?.edgePadding;
}

beforeEach(() => {
  mockNative.sigdir.length = 0;
  mockEn.deger = 390;
});

describe('#1323 native sığdırma: yan paylar istekten', () => {
  it('edgePadding sol / sağ istekteki `sol` / `sag`', () => {
    expect(sigdir({ noktalar: NOKTALAR, ust: 144, alt: 16, sol: 120, sag: 140 })).toEqual({ top: 144, right: 140, bottom: 16, left: 120 });
  });

  it('yan pay verilmezse 48 / 48', () => {
    expect(sigdir({ noktalar: NOKTALAR, ust: 144, alt: 16 })).toEqual({ top: 144, right: 48, bottom: 16, left: 48 });
  });

  it('dar ekranda web ile aynı kısma: ikisi birlikte enden 80 px yemez', () => {
    mockEn.deger = 260;
    expect(sigdir({ noktalar: NOKTALAR, ust: 144, alt: 16, sol: 162, sag: 162 })).toEqual({ top: 144, right: 90, bottom: 16, left: 90 });
  });
});
