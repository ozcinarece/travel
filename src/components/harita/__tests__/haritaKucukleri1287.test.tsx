// #1287 (#1286 incelemesinin küçükleri): web gün haritasında birkaç metre arayla neredeyse aynı yerdeki noktalar tek nokta yolunu
// (zoom 15) kullanır (KK2); alt sayfa ölçülmeden kullanıcı haritayı elle kaydırırsa ölçüm kamerayı geri sığdırmaz (KK3). Taklit
// harita #1269 testleriyle aynı; `Map` taklidi sürükleme ve `idle` olaylarını tetiklemek için prop'larını saklar. Koordinatlar
// uydurmadır (Bolu çevresi, Google verisi değil).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';
import type { ComponentType } from 'react';

import { TEK_NOKTA_ZOOM } from '../geo';
import type { HaritaProps, HaritaSigdirma, Konum } from '../tipler';

jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/ui/hareketTemel', () => ({ ...jest.requireActual<object>('@/ui/hareketTemel'), hareketiAzaltMi: jest.fn(() => false) }));
const azaltMi = jest.requireMock<{ hareketiAzaltMi: jest.Mock }>('@/ui/hareketTemel').hareketiAzaltMi;

// Taklit harita: kamera `moveCamera` / `panTo` / `setZoom` ile değişir; `idle` dinleyicisi elle tetiklenir (kamera oturdu).
const mockKamera = { lat: 0, lng: 0, zoom: 13 };
const mockMapProps: { son: { onDragstart?: () => void; onIdle?: (e: unknown) => void } | null } = { son: null };
const mockIdle: (() => void)[] = [];
const mockHarita = {
  fitBounds: jest.fn(),
  moveCamera: jest.fn((k: { center: Konum; zoom: number }) => {
    mockKamera.lat = k.center.lat;
    mockKamera.lng = k.center.lng;
    mockKamera.zoom = k.zoom;
  }),
  panTo: jest.fn((k: Konum) => {
    mockKamera.lat = k.lat;
    mockKamera.lng = k.lng;
  }),
  setZoom: jest.fn((z: number) => {
    mockKamera.zoom = z;
  }),
  setCenter: jest.fn(),
  getDiv: () => ({ clientWidth: 390, clientHeight: 844 }),
  getCenter: () => ({ lat: () => mockKamera.lat, lng: () => mockKamera.lng }),
  getZoom: () => mockKamera.zoom,
  addListener: jest.fn((ad: string, f: () => void) => {
    if (ad === 'idle') mockIdle.push(f);
    return {
      remove: () => {
        const i = mockIdle.indexOf(f);
        if (i >= 0) mockIdle.splice(i, 1);
      },
    };
  }),
};
jest.mock('@vis.gl/react-google-maps', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Map = (p: { children?: unknown; onDragstart?: () => void; onIdle?: (e: unknown) => void }) => {
    mockMapProps.son = p;
    return <View>{p.children as never}</View>;
  };
  const Gecir = (p: { children?: unknown }) => <>{p.children as never}</>;
  const Bos = () => null;
  return { __esModule: true, APIProvider: Gecir, Map, AdvancedMarker: Bos, Marker: Bos, Circle: Bos, useMap: () => mockHarita, useMapsLibrary: () => null, useApiLoadingStatus: () => 'LOADED' };
});
process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY = 'test';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Harita } = require('../Harita.web') as { Harita: ComponentType<HaritaProps> };

/** Plan gün haritası: üstte başlık + 16; altta 24 (program.tsx `sigdirma`). */
const UST = 76;
const ALT = 24;
/** Yarım açık durak listesi: ekranın %45'i (HaritaEkrani `YARI_ORAN`). */
const SAYFA = Math.round(844 * 0.45);
const OTEL = { lat: 40.728, lng: 31.6 };
const DURAKLAR = [
  { lat: 40.712, lng: 31.588 },
  { lat: 40.731, lng: 31.607 },
  { lat: 40.752, lng: 31.622 },
];
const GUN: HaritaSigdirma = { noktalar: [OTEL, ...DURAKLAR], ust: UST, alt: ALT };

/** `onIdle` olayı: kameranın o anki merkezi ve zoomu, 390×844'lük görünür alanla. */
function idleOlayi() {
  const { lat, lng, zoom } = mockKamera;
  const yarim = 0.01 * 2 ** (13 - zoom);
  return {
    map: {
      getBounds: () => ({ getNorthEast: () => ({ lat: () => lat + yarim, lng: () => lng + yarim }), getSouthWest: () => ({ lat: () => lat - yarim, lng: () => lng - yarim }) }),
      getCenter: () => ({ lat: () => lat, lng: () => lng }),
      getZoom: () => zoom,
    },
  };
}
/** Kullanıcı haritayı parmakla sürükler: başlangıçta bir idle (bölge), sürükleme, kamera kayar, sürükleme biter (idle). */
function elleKaydir(dLat: number) {
  act(() => mockMapProps.son?.onIdle?.(idleOlayi()));
  act(() => mockMapProps.son?.onDragstart?.());
  mockKamera.lat += dLat;
  act(() => mockMapProps.son?.onIdle?.(idleOlayi()));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockIdle.length = 0;
  mockMapProps.son = null;
  Object.assign(mockKamera, { lat: 40.73, lng: 31.6, zoom: 13 });
  azaltMi.mockReturnValue(false);
});

describe('#1287 KK2 · neredeyse aynı konum', () => {
  // Otel ile durak aynı binada: ~5 m arayla (lat 4,5e-5 ≈ 5 m).
  const YAKIN: HaritaSigdirma = { noktalar: [OTEL, { lat: OTEL.lat + 0.000045, lng: OTEL.lng }], ust: UST, alt: ALT };

  it('5 m arayla iki nokta → zoom 15, fitBounds yok; merkez ikisinin ortası', () => {
    render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={YAKIN} />);
    expect(mockHarita.fitBounds).not.toHaveBeenCalled();
    expect(mockHarita.setZoom).toHaveBeenLastCalledWith(TEK_NOKTA_ZOOM);
    const merkez = mockHarita.panTo.mock.calls.at(-1)?.[0] as Konum;
    expect(merkez.lat).toBeCloseTo(OTEL.lat + 0.0000225, 7);
    expect(merkez.lng).toBeCloseTo(OTEL.lng, 7);
  });

  it('"Hareketi azalt"ta da zoom 15 (21 değil)', () => {
    azaltMi.mockReturnValue(true);
    render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={{ ...YAKIN, noktalar: [OTEL, { lat: OTEL.lat + 0.00003, lng: OTEL.lng + 0.00003 }] }} altBosluk={SAYFA} />);
    expect((mockHarita.moveCamera.mock.calls.at(-1)?.[0] as { zoom: number }).zoom).toBe(TEK_NOKTA_ZOOM);
  });

  it('sınır kutusu bir eksende 1e-4 ya da daha genişse fitBounds (yakındaki ayrı yerler)', () => {
    render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={{ noktalar: [OTEL, { lat: OTEL.lat, lng: OTEL.lng + 0.0002 }], ust: UST, alt: ALT }} />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(1);
    expect(mockHarita.setZoom).not.toHaveBeenCalled();
  });
});

describe('#1287 KK3 · ölçümden önce elle kaydırma', () => {
  it('ölçüm gelmeden kullanıcı haritayı kaydırırsa ölçüm kamerayı geri sığdırmaz', () => {
    const { rerender } = render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={222} altOlculdu={false} />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(1);
    elleKaydir(0.01);
    const kamera = { ...mockKamera };
    rerender(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={SAYFA} altOlculdu />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(1);
    expect(mockHarita.moveCamera).not.toHaveBeenCalled();
    expect(mockKamera).toEqual(kamera);
  });

  it('eşiğin altındaki kıpırdama elle sayılmaz: ölçüm yine bir kez yeniden sığdırır', () => {
    const { rerender } = render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={222} altOlculdu={false} />);
    elleKaydir(0.00001);
    rerender(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={SAYFA} altOlculdu />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(2);
    expect((mockHarita.fitBounds.mock.calls[1] as unknown[])[1]).toEqual({ top: UST, bottom: ALT + SAYFA, left: 48, right: 48 });
  });

  it('elle kaydırmadan sonra yeni sığdırma isteği (gün değişti) yine sığdırır; onElle de çağrılır', () => {
    const onElle = jest.fn();
    const { rerender } = render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={222} altOlculdu={false} onElle={onElle} />);
    elleKaydir(0.01);
    expect(onElle).toHaveBeenCalledTimes(1);
    rerender(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={{ ...GUN, noktalar: DURAKLAR }} altBosluk={SAYFA} altOlculdu onElle={onElle} />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(2);
  });
});
