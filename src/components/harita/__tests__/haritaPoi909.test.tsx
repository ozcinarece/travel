// #909 KK1 · KK6: Google yerine (POI) dokunuş — native `onPoiClick` ve web `placeId`li tıklama yalnız `place_id`'yi iletir
// (olaydaki ad ve koordinat kullanılmaz); `onYerBas` verilmeyen haritalar dokunuşu dinlemez ve stilleri değişmez.
// Test kimlikleri uydurmadır.
import { describe, expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';
import type { ComponentType } from 'react';

import { ACIK_HARITA_STILI, HARITADAN_HARITA_STILI } from '../haritaStili';
import type { HaritaProps } from '../tipler';

jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('../pinOnYukleme', () => ({ usePinGorselleri: () => true }));

type NativeP = { customMapStyle?: unknown; showsPointsOfInterests?: boolean; onPoiClick?: (e: { nativeEvent: { placeId: string; name: string; coordinate: { latitude: number; longitude: number } } }) => void; onPress?: (e: unknown) => void };
const mockNative: { son: NativeP } = { son: {} };
jest.mock('react-native-maps', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const MapView = (p: { children?: unknown }) => {
    mockNative.son = p as never;
    return <View>{p.children as never}</View>;
  };
  const Bos = () => null;
  return { __esModule: true, default: MapView, Marker: Bos, Circle: Bos, Polyline: Bos, PROVIDER_GOOGLE: 'google' };
});

type WebOlay = { detail: { latLng: { lat: number; lng: number } | null; placeId: string | null }; stop: () => void };
const mockWeb: { son: { onClick?: (e: WebOlay) => void } } = { son: {} };
jest.mock('@vis.gl/react-google-maps', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Map = (p: { children?: unknown }) => {
    mockWeb.son = p as never;
    return <View>{p.children as never}</View>;
  };
  const Gecir = (p: { children?: unknown }) => <>{p.children as never}</>;
  const Bos = () => null;
  return { __esModule: true, APIProvider: Gecir, Map, AdvancedMarker: Bos, Marker: Bos, Circle: Bos, useMap: () => null, useMapsLibrary: () => null, useApiLoadingStatus: () => 'LOADED' };
});

process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY = 'test';
process.env.EXPO_PUBLIC_GOOGLE_MAP_ID_YERLER = 'test-yerler';
/* eslint-disable @typescript-eslint/no-require-imports */
const { Harita: NativeHarita } = require('../Harita.native') as { Harita: ComponentType<HaritaProps> };
const { Harita: WebHarita } = require('../Harita.web') as { Harita: ComponentType<HaritaProps> };
/* eslint-enable @typescript-eslint/no-require-imports */

const MERKEZ = { lat: 40.7, lng: 31.6 };

describe('#909 native POI dokunuşu', () => {
  it('place_id + (#964 KK6–KK7) yalnız ekran için dokunuştaki ad ve koordinat iletilir; stil haritadan', () => {
    const onYerBas = jest.fn();
    render(<NativeHarita merkez={MERKEZ} stil="haritadan" onYerBas={onYerBas} />);
    expect(mockNative.son.customMapStyle).toBe(HARITADAN_HARITA_STILI);
    // #1020 KK2: stil kuralıyla birlikte native POI de açık.
    expect(mockNative.son.showsPointsOfInterests).toBe(true);
    act(() => mockNative.son.onPoiClick?.({ nativeEvent: { placeId: 'test-poi-1', name: 'Örnek\nYer ', coordinate: { latitude: 1, longitude: 2 } } }));
    expect(onYerBas).toHaveBeenCalledTimes(1);
    expect(onYerBas).toHaveBeenCalledWith('test-poi-1', { ad: 'Örnek Yer', konum: { lat: 1, lng: 2 } });
  });

  it('onYerBas yoksa dinlenmez, stil açık', () => {
    render(<NativeHarita merkez={MERKEZ} />);
    expect(mockNative.son.onPoiClick).toBeUndefined();
    expect(mockNative.son.customMapStyle).toBe(ACIK_HARITA_STILI);
    // #1020 KK1: Plan / Gezi günü gibi diğer haritalarda Google yerleri kapalı.
    expect(mockNative.son.showsPointsOfInterests).toBe(false);
  });
});

describe('#909 web POI tıklaması', () => {
  it('placeId varsa Google bilgi penceresi durdurulur, place_id ve koordinat iletilir (webde ad yok); boş yere tıklama onHaritaBas', () => {
    const onYerBas = jest.fn();
    const onHaritaBas = jest.fn();
    render(<WebHarita merkez={MERKEZ} onYerBas={onYerBas} onHaritaBas={onHaritaBas} />);
    const stop = jest.fn();
    act(() => mockWeb.son.onClick?.({ detail: { latLng: { lat: 1, lng: 2 }, placeId: 'test-poi-2' }, stop }));
    expect(stop).toHaveBeenCalled();
    expect(onYerBas).toHaveBeenCalledWith('test-poi-2', { ad: null, konum: { lat: 1, lng: 2 } });
    expect(onHaritaBas).not.toHaveBeenCalled();
    act(() => mockWeb.son.onClick?.({ detail: { latLng: { lat: 1, lng: 2 }, placeId: null }, stop: jest.fn() }));
    expect(onHaritaBas).toHaveBeenCalledTimes(1);
  });

  it('#1565: Google yerleri açık haritalar (Yer ekle, Plan / Gezi günü) yerler mapId\'si; diğerleri GEZI_ACIK', () => {
    render(<WebHarita merkez={MERKEZ} stil="haritadan" onYerBas={jest.fn()} />);
    expect((mockWeb.son as { mapId?: string }).mapId).toBe('test-yerler');
    render(<WebHarita merkez={MERKEZ} stil="gezi" />);
    expect((mockWeb.son as { mapId?: string }).mapId).toBe('test-yerler');
    render(<WebHarita merkez={MERKEZ} />);
    expect((mockWeb.son as { mapId?: string }).mapId).toBe('GEZI_ACIK');
  });

  it('onYerBas yoksa POI tıklaması bugünkü gibi onHaritaBas', () => {
    const onHaritaBas = jest.fn();
    render(<WebHarita merkez={MERKEZ} onHaritaBas={onHaritaBas} />);
    const stop = jest.fn();
    act(() => mockWeb.son.onClick?.({ detail: { latLng: null, placeId: 'test-poi-3' }, stop }));
    expect(stop).not.toHaveBeenCalled();
    expect(onHaritaBas).toHaveBeenCalledTimes(1);
  });
});
