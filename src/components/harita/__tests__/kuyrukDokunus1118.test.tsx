// #1118 (Ürün, PR #1124 madde 1; #1057 D1 gerilemesi): uzak kaymada `k:` kuyruğu ile `kn:` gerçek konum noktası AYNI koordinatta.
// Native'de işaretçi dokunuşunun koordinatı işaretçinin konumudur (Android; iOS Google da aynı) — koordinat ikisini ayıramaz.
// Kuyruğa (çizgisine) dokunuş her platformda sahibine (`pinBas(sahip)`) gider; noktanın dokunulmazlığı bunu bozmaz.
// Yerel harita (react-native-maps) taklittir: olay, gerçek kütüphane gibi işaretçinin `identifier`'ını `id` olarak taşır
// (iOS'ta yoksa "unknown", Android'de null). Konumlar uydurmadır.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';
import type { ComponentType } from 'react';
import { Platform } from 'react-native';

import { kuyrukNoktasiPini, kuyrukPini, yiginPini } from '../cekirdek/pinler';
import type { HaritaPini, HaritaProps } from '../tipler';

jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('../pinOnYukleme', () => ({ usePinGorselleri: () => true }));

type Koordinat = { latitude: number; longitude: number };
type MarkerP = { children?: unknown; coordinate: Koordinat; zIndex?: number; identifier?: string; tappable?: boolean };
type NativeP = {
  onMarkerPress?: (e: { nativeEvent: { coordinate: Koordinat; id?: string | null; action?: string } }) => void;
  onRegionChangeComplete?: (b: Koordinat & { latitudeDelta: number; longitudeDelta: number }) => void;
  onMapReady?: () => void;
};
const mockNative: { son: NativeP } = { son: {} };
jest.mock('react-native-maps', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const react = jest.requireActual<typeof import('react')>('react');
  const MapView = react.forwardRef((p: NativeP & { children?: unknown }, ref) => {
    react.useImperativeHandle(ref, () => ({ animateToRegion: () => undefined, animateCamera: () => undefined, fitToCoordinates: () => undefined, pointForCoordinate: async () => ({ x: 0, y: 0 }) }));
    mockNative.son = p;
    return <View>{p.children as never}</View>;
  });
  const Marker = (p: MarkerP) => (
    <View testID="isaretci" {...({ isaretci: p } as object)}>
      {p.children as never}
    </View>
  );
  const Bos = () => null;
  return { __esModule: true, default: MapView, Marker, Circle: Bos, Polyline: Bos, PROVIDER_GOOGLE: 'google' };
});

/* eslint-disable @typescript-eslint/no-require-imports */
const { Harita } = require('../Harita.native') as { Harita: ComponentType<HaritaProps> };
/* eslint-enable @typescript-eslint/no-require-imports */

const MERKEZ = { lat: 40.735, lng: 31.607 };
/** 400 pt ekranda 0,04° → 1° = 10 000 pt. */
const DELTA = 0.04;
const OLCEK = 10000;
const GERCEK = MERKEZ;
const SAHIP = 'o:p1';
/** Seçili pin 104 pt yukarı kaymış (uzak kayma). */
const SECILI: HaritaPini = { id: SAHIP, tur: 'listede', konum: { lat: GERCEK.lat + 104 / OLCEK, lng: GERCEK.lng }, renk: '#152A6B', secili: true };
/** Kalan yığın hapı noktanın 10 pt sağında: nokta hapın üstünde. */
const HAP = yiginPini({ kimlik: 'p2', konum: { lat: GERCEK.lat, lng: GERCEK.lng + 10 / OLCEK }, ad: 'Merkez', sayi: 5, erisim: 'Merkez, 5 yer' });
const PINLER: HaritaPini[] = [HAP, SECILI, kuyrukPini(SAHIP, GERCEK, { dx: 0, dy: -104 }), kuyrukNoktasiPini(SAHIP, GERCEK)];

const ilkOS = Platform.OS;
beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
});
afterEach(() => {
  Platform.OS = ilkOS;
  jest.restoreAllMocks();
});

function kur(os: 'ios' | 'android', pinler = PINLER) {
  Platform.OS = os;
  const onPinBas = jest.fn();
  render(<Harita merkez={MERKEZ} zoom={16} pinler={pinler} onPinBas={onPinBas} />);
  act(() => {
    mockNative.son.onMapReady?.();
    mockNative.son.onRegionChangeComplete?.({ latitude: MERKEZ.lat, longitude: MERKEZ.lng, latitudeDelta: DELTA, longitudeDelta: DELTA });
  });
  return onPinBas;
}
/** Kuyruk görünümlü işaretçi: z 0 → `k:` (çizgi), z 1600 → `kn:` (nokta). Kimliğe bakmadan bulunur. */
function kuyrukIsaretcisi(z: number): MarkerP {
  const i = screen.getAllByTestId('isaretci').find((n) => n.findAll((c) => c.props.testID === 'pin-kuyruk').length > 0 && (n.props as { isaretci: MarkerP }).isaretci.zIndex === z);
  expect(i).toBeDefined();
  return (i!.props as { isaretci: MarkerP }).isaretci;
}
/** Gerçek kütüphane gibi: koordinat = işaretçinin konumu; `id` = identifier (iOS'ta yoksa "unknown", Android'de null). */
function bas(os: 'ios' | 'android', m: MarkerP) {
  act(() => mockNative.son.onMarkerPress?.({ nativeEvent: { action: 'marker-press', coordinate: m.coordinate, id: m.identifier ?? (os === 'ios' ? 'unknown' : null) } }));
}

describe('#1118 Ürün madde 1: kuyruğa dokunuş sahibine (#1057 D1), nokta dokunulmazlığı bozmaz', () => {
  it.each(['ios', 'android'] as const)('%s: kuyruğun (çizgi) işaretçisine dokunuş → pinBas(sahip); koordinat noktayla aynı', (os) => {
    const onPinBas = kur(os);
    const kuyruk = kuyrukIsaretcisi(0);
    const nokta = kuyrukIsaretcisi(1600);
    // Ön koşul: ikisi aynı koordinatta (koordinat dokunuşu ayıramaz).
    expect(kuyruk.coordinate).toEqual(nokta.coordinate);
    bas(os, kuyruk);
    expect(onPinBas).toHaveBeenCalledTimes(1);
    expect(onPinBas).toHaveBeenCalledWith(SAHIP);
  });

  it('iOS: nokta dokunulmaz (`tappable={false}`), kuyruk dokunulur', () => {
    kur('ios');
    expect(kuyrukIsaretcisi(1600).tappable).toBe(false);
    expect(kuyrukIsaretcisi(0).tappable).toBe(true);
  });

  it('Android: noktaya dokunuş (tappable yok) seçili pini yeniden seçmez, altındaki yığın hapına gider', () => {
    const onPinBas = kur('android');
    bas('android', kuyrukIsaretcisi(1600));
    expect(onPinBas).toHaveBeenCalledTimes(1);
    expect(onPinBas).toHaveBeenCalledWith(HAP.id);
  });

  it('Android: noktanın altında hap yoksa dokunuş (iOS\'ta alttaki kuyruğa düştüğü gibi) sahibine; ölü alan yok', () => {
    const onPinBas = kur('android', PINLER.filter((p) => p !== HAP));
    bas('android', kuyrukIsaretcisi(1600));
    expect(onPinBas).toHaveBeenCalledTimes(1);
    expect(onPinBas).toHaveBeenCalledWith(SAHIP);
  });
});
