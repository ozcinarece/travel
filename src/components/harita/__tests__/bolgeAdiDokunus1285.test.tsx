// #1285 KK6c (öz-inceleme): uzakta bölge adı noktaların üstünde (z 400). Android `Marker`'da `tappable` yok: adın altındaki
// noktaya dokunuş adın işaretçisine (`identifier` = adın kimliği) ve adın konumuyla gelir. `bolgeAdiDokunusu` hedefi adın
// kutusuna değen işaretlerden seçer: gerçek dokunuş koordinatı varsa ona en yakın; yoksa yalnız tek aday varsa o; değilse seçim
// yok. Yerel harita (react-native-maps) taklittir; konumlar uydurmadır.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';
import type { ComponentType } from 'react';
import { Platform } from 'react-native';

import { v40BolgeAdiPini } from '../cekirdek/pinler';
import { bolgeAdiAdayBolgesi, bolgeAdiDokunusu, bolgeHesapla } from '../geo';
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
type Bolge = Koordinat & { latitudeDelta: number; longitudeDelta: number };
const mockNative: { son: NativeP; kamera: [Bolge, number | undefined][] } = { son: {}, kamera: [] };
jest.mock('react-native-maps', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const react = jest.requireActual<typeof import('react')>('react');
  const MapView = react.forwardRef((p: NativeP & { children?: unknown }, ref) => {
    react.useImperativeHandle(ref, () => ({ animateToRegion: (b: Bolge, sure?: number) => mockNative.kamera.push([b, sure]), animateCamera: () => undefined, fitToCoordinates: () => undefined, pointForCoordinate: async () => ({ x: 0, y: 0 }) }));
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

const MERKEZ = { lat: 40.47, lng: 31.21 };
const DELTA = 0.04;
const AD = v40BolgeAdiPini('ba:mudurnu', MERKEZ, 'MUDURNU');
const nokta = (id: string, dLng: number, dLat = 0): HaritaPini => ({ id, tur: 'v40', v40Bicim: 'nokta', konum: { lat: MERKEZ.lat + dLat, lng: MERKEZ.lng + dLng }, renk: '#E8833A' });
/** Adın üstünde çizilen adlı öneri pini (z 500). */
const oneriPini = (id: string, dLng: number): HaritaPini => ({ id, tur: 'v40', v40Bicim: 'pin', konum: { lat: MERKEZ.lat, lng: MERKEZ.lng + dLng }, renk: '#E8833A', etiket: 'Öneri' });

describe('#1285 KK6c bolgeAdiDokunusu (saf)', () => {
  // 400 pt ekranda 0,04° → 1° = 10 000 pt. MUDURNU kutusu ~±35 pt yatay, ±8 pt dikey.
  const bolge = bolgeHesapla(MERKEZ, DELTA, DELTA);
  const ekran = { genislik: 400, yukseklik: 400 };
  const SOL = nokta('o:sol', -20 / 10000);
  const SAG = nokta('o:sag', 20 / 10000);
  const UZAK = nokta('o:uzak', 200 / 10000);

  it('gerçek dokunuş koordinatı: adın kutusuna değen noktalardan ona en yakını', () => {
    const pinler = [AD, SOL, SAG, UZAK];
    expect(bolgeAdiDokunusu(pinler, AD.id, bolge, ekran, { lat: MERKEZ.lat, lng: MERKEZ.lng + 18 / 10000 })).toBe('o:sag');
    expect(bolgeAdiDokunusu(pinler, AD.id, bolge, ekran, { lat: MERKEZ.lat, lng: MERKEZ.lng - 18 / 10000 })).toBe('o:sol');
  });

  it('koordinat adın konumu (Android onMarkerClick): tek aday varsa o, birden çoksa seçim yok', () => {
    expect(bolgeAdiDokunusu([AD, SAG, UZAK], AD.id, bolge, ekran, MERKEZ)).toBe('o:sag');
    expect(bolgeAdiDokunusu([AD, SOL, SAG], AD.id, bolge, ekran, MERKEZ)).toBeNull();
    expect(bolgeAdiDokunusu([AD, SOL, SAG], AD.id, bolge, ekran, null)).toBeNull();
  });

  it('ada değen işaret yoksa (uzaktaki nokta 22 pt eşiğinin dışında da olsa) seçim yok; bölge bilinmiyorsa yok', () => {
    expect(bolgeAdiDokunusu([AD, UZAK], AD.id, bolge, ekran, { lat: MERKEZ.lat, lng: MERKEZ.lng + 5 / 10000 })).toBeNull();
    expect(bolgeAdiDokunusu([AD, SAG], AD.id, null, ekran, MERKEZ)).toBeNull();
    // Kimlik bölge adı değilse yok.
    expect(bolgeAdiDokunusu([AD, SAG], SAG.id, bolge, ekran, MERKEZ)).toBeNull();
  });

  it('#1506 madde 2: adın üstündeki adlı öneri pini aday sayılmaz; altındaki tek nokta seçilir', () => {
    const pin = oneriPini('o:pin', -20 / 10000);
    expect(bolgeAdiDokunusu([AD, pin, SAG], AD.id, bolge, ekran, MERKEZ)).toBe('o:sag');
  });

  it('#1506 madde 1: iki adayın bölgesi ikisini de kapsar ve şimdikinden yakındır; tek adayda bölge yok', () => {
    const b = bolgeAdiAdayBolgesi([SOL.konum, SAG.konum], bolge!);
    expect(b).not.toBeNull();
    for (const k of [SOL.konum, SAG.konum]) {
      expect(Math.abs(k.lat - b!.merkez.lat)).toBeLessThanOrEqual(b!.latDelta / 2);
      expect(Math.abs(k.lng - b!.merkez.lng)).toBeLessThanOrEqual(b!.lngDelta / 2);
    }
    expect(b!.lngDelta).toBeLessThan(DELTA);
    expect(bolgeAdiAdayBolgesi([SAG.konum], bolge!)).toBeNull();
  });

  it('ada dikeyde değmeyen nokta aday değil', () => {
    const ust = nokta('o:ust', 0, 30 / 10000);
    expect(bolgeAdiDokunusu([AD, ust], AD.id, bolge, ekran, MERKEZ)).toBeNull();
  });
});

describe('#1285 KK6c Harita.native: bölge adı işaretçisine dokunuş', () => {
  const ilkOS = Platform.OS;
  beforeEach(() => {
    mockNative.kamera = [];
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });
  afterEach(() => {
    Platform.OS = ilkOS;
    jest.restoreAllMocks();
  });
  // Ekran eninden bağımsız: ±0,0005° (DELTA'nın %1,25'i) adın kutusunun içinde, 0,01° dışında.
  const SOL = nokta('o:sol', -0.0005);
  const SAG = nokta('o:sag', 0.0005);
  const UZAK = nokta('o:uzak', 0.01);

  function kur(pinler: HaritaPini[]) {
    Platform.OS = 'android';
    const onPinBas = jest.fn();
    render(<Harita merkez={MERKEZ} zoom={10} pinler={pinler} onPinBas={onPinBas} />);
    act(() => {
      mockNative.son.onMapReady?.();
      mockNative.son.onRegionChangeComplete?.({ latitude: MERKEZ.lat, longitude: MERKEZ.lng, latitudeDelta: DELTA, longitudeDelta: DELTA });
    });
    return onPinBas;
  }
  const adIsaretcisi = () => {
    const i = screen.getAllByTestId('isaretci').map((n) => (n.props as { isaretci: MarkerP }).isaretci).find((m) => m.identifier === AD.id);
    expect(i).toBeDefined();
    return i!;
  };
  /** Android: koordinat = işaretçinin konumu, `id` = identifier. */
  const bas = (m: MarkerP, coordinate = m.coordinate) => act(() => mockNative.son.onMarkerPress?.({ nativeEvent: { action: 'marker-press', coordinate, id: m.identifier ?? null } }));

  it('ad noktaların üstünde çizilir (zIndex) ve iOS / web için dokunulmaz işaretli', () => {
    kur([AD, SAG]);
    const ad = adIsaretcisi();
    const n = screen.getAllByTestId('isaretci').map((x) => (x.props as { isaretci: MarkerP }).isaretci).find((m) => m.identifier === SAG.id)!;
    expect(ad.zIndex).toBeGreaterThan(n.zIndex ?? 0);
    expect(ad.tappable).toBe(false);
  });

  it('Android: adın altındaki tek noktaya dokunuş o noktayı seçer', () => {
    const onPinBas = kur([AD, SAG, UZAK]);
    bas(adIsaretcisi());
    expect(onPinBas).toHaveBeenCalledTimes(1);
    expect(onPinBas).toHaveBeenCalledWith(SAG.id);
    expect(mockNative.kamera).toHaveLength(0);
  });

  it('#1506 madde 2 · Android: adın üstündeki adlı öneri pini ve altında tek nokta varken nokta seçilir', () => {
    const onPinBas = kur([AD, oneriPini('o:pin', -0.0005), SAG]);
    bas(adIsaretcisi());
    expect(onPinBas).toHaveBeenCalledTimes(1);
    expect(onPinBas).toHaveBeenCalledWith(SAG.id);
  });

  it('Android: adın altında iki nokta varken (dokunuş noktası bilinmiyor) seçim yok, kamera ikisini kapsayan bölgeye yakınlaşır; gerçek koordinat gelirse ona en yakını', () => {
    const onPinBas = kur([AD, SOL, SAG]);
    mockNative.kamera = [];
    bas(adIsaretcisi());
    expect(onPinBas).not.toHaveBeenCalled();
    // #1506 madde 1: tek kamera hareketi, #921 süresiyle (≤ 350 ms); bölge iki adayı kapsar ve şimdikinden dar.
    expect(mockNative.kamera).toHaveLength(1);
    const [b, sure] = mockNative.kamera[0];
    expect(sure).toBeLessThanOrEqual(350);
    for (const n of [SOL, SAG]) {
      expect(Math.abs(n.konum.lat - b.latitude)).toBeLessThanOrEqual(b.latitudeDelta / 2);
      expect(Math.abs(n.konum.lng - b.longitude)).toBeLessThanOrEqual(b.longitudeDelta / 2);
    }
    expect(b.longitudeDelta).toBeLessThan(DELTA);
    mockNative.kamera = [];
    bas(adIsaretcisi(), { latitude: MERKEZ.lat, longitude: MERKEZ.lng - 0.0004 });
    expect(onPinBas).toHaveBeenCalledTimes(1);
    expect(onPinBas).toHaveBeenCalledWith(SOL.id);
  });

  it('Android: ada değen nokta yoksa seçim yok (uzaktaki nokta seçilmez)', () => {
    const onPinBas = kur([AD, UZAK]);
    bas(adIsaretcisi());
    expect(onPinBas).not.toHaveBeenCalled();
  });
});
