// #1330 KK3: Android `fitToCoordinates` `edgePadding` birimi dp'dir — react-native-maps 1.27.2 Android'de değeri kendisi
// `density` ile px'e çevirir (`MapView.java` `appendMapPadding`). Bu yüzden Harita.native payı PixelRatio ile çevirmez; çevirse
// pay iki kez çarpılırdı (3x ekranda 59 dp alt pay 531 px olurdu). Kütüphane yükseltilip bu davranış değişirse ikinci test düşer.
// Koordinatlar uydurmadır.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { join } from 'path';
import { PixelRatio, Platform } from 'react-native';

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
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }) }));

const NOKTALAR: Konum[] = [
  { lat: 40.4636, lng: 31.2072 },
  { lat: 40.4855, lng: 31.2405 },
];

beforeEach(() => {
  mockNative.sigdir.length = 0;
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.spyOn(PixelRatio, 'get').mockReturnValue(3);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('#1330 KK3 Android edgePadding birimi (dp)', () => {
  it('Android 3x ekranda edgePadding istekteki dp değerleriyle aynen gider (PixelRatio ile çarpılmaz)', () => {
    const k: HaritaSigdirma = { noktalar: NOKTALAR, ust: 83, alt: 59 };
    render(<Harita merkez={NOKTALAR[0]} zoom={13} sigdir={k} />);
    act(() => mockNative.hazir?.());
    expect(mockNative.sigdir.at(-1)?.edgePadding).toEqual({ top: 83, right: 48, bottom: 59, left: 48 });
  });

  it('react-native-maps Android kaynağı edgePadding\'i density ile kendisi px\'e çevirir; JS aynen geçirir', () => {
    const kok = join(__dirname, '../../../../node_modules/react-native-maps');
    const surum = (JSON.parse(readFileSync(join(kok, 'package.json'), 'utf8')) as { version: string }).version;
    expect(surum.startsWith('1.27.')).toBe(true);
    const java = readFileSync(join(kok, 'android/src/main/java/com/rnmaps/maps/MapView.java'), 'utf8');
    const ek = java.slice(java.indexOf('private void appendMapPadding'));
    expect(ek).toMatch(/double density = getResources\(\)\.getDisplayMetrics\(\)\.density;/);
    for (const yan of ['Left', 'Top', 'Right', 'Bottom']) expect(ek).toContain(`edge${yan}Padding = (int) (i${yan} * density);`);
    // fitToCoordinates edgePadding'i appendMapPadding'e verir (eski ve yeni mimari aynı MapView.fitToCoordinates'e iner).
    const fit = java.slice(java.indexOf('public void fitToCoordinates'), java.indexOf('private void appendMapPadding'));
    expect(fit).toContain('appendMapPadding(edgePadding.getInt("left"), edgePadding.getInt("top"), edgePadding.getInt("right"), edgePadding.getInt("bottom"));');
    const fabric = readFileSync(join(kok, 'src/createFabricMap.tsx'), 'utf8');
    expect(fabric).toContain('JSON.stringify(edgePadding)');
  });
});
