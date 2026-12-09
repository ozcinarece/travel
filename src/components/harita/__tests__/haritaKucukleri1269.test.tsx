// #1269 (#1266 incelemesinin küçükleri): web gün haritası sığdırmasında NaN pay koruması (KK1), alt sayfa ölçülmeden gelen ilk
// `idle`'ın ölçüm sonrası yeniden sığdırmayı kapatmaması (KK2) ve bütün noktalar aynı yerdeyken zoom 15 (KK4). Taklit harita
// #1255 testleriyle aynı. Koordinatlar uydurmadır (Bolu çevresi, Google verisi değil).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentType } from 'react';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { TEK_NOKTA_ZOOM } from '../geo';
import type { HaritaProps, HaritaSigdirma, Konum } from '../tipler';

jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/ui/hareketTemel', () => ({ ...jest.requireActual<object>('@/ui/hareketTemel'), hareketiAzaltMi: jest.fn(() => false) }));
const azaltMi = jest.requireMock<{ hareketiAzaltMi: jest.Mock }>('@/ui/hareketTemel').hareketiAzaltMi;

// Taklit harita: kamera `moveCamera` / `panTo` / `setZoom` ile değişir; `idle` dinleyicisi elle tetiklenir (kamera oturdu).
const mockKamera = { lat: 0, lng: 0, zoom: 13 };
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
  const Map = (p: { children?: unknown }) => <View>{p.children as never}</View>;
  const Gecir = (p: { children?: unknown }) => <>{p.children as never}</>;
  const Bos = () => null;
  return { __esModule: true, APIProvider: Gecir, Map, AdvancedMarker: Bos, Marker: Bos, Circle: Bos, useMap: () => mockHarita, useMapsLibrary: () => null, useApiLoadingStatus: () => 'LOADED' };
});
// Harita kabuğu (HaritaEkrani → HaritaCekirdegi → './Harita') web haritasını çizsin.
jest.mock('../Harita', () => jest.requireActual('../Harita.web'));
process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY = 'test';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Harita } = require('../Harita.web') as { Harita: ComponentType<HaritaProps> };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { HaritaEkrani } = require('../HaritaEkrani') as typeof import('../HaritaEkrani');

const EKRAN = { genislik: 390, yukseklik: 844 };
/** Plan gün haritası: üstte başlık (ölçülen ~60) + 16; altta 24 (program.tsx `sigdirma`). */
const UST = 76;
const ALT = 24;
/** Yarım açık durak listesi: ekranın %45'i (HaritaEkrani `YARI_ORAN`). */
const SAYFA = Math.round(844 * 0.45);
// 1. gün: otel + üç durak, kuzey–güney dizili (1 güneyde, 3 kuzeyde: koşu 14'teki gibi 3 üstte, 1 ve 2 aşağıda).
const OTEL = { lat: 40.728, lng: 31.6 };
const DURAKLAR = [
  { lat: 40.712, lng: 31.588 },
  { lat: 40.731, lng: 31.607 },
  { lat: 40.752, lng: 31.622 },
];
const GUN: HaritaSigdirma = { noktalar: [OTEL, ...DURAKLAR], ust: UST, alt: ALT };

beforeEach(() => {
  jest.clearAllMocks();
  mockIdle.length = 0;
  Object.assign(mockKamera, { lat: 0, lng: 0, zoom: 13 });
  azaltMi.mockReturnValue(false);
});

describe('#1269 KK1 · NaN pay', () => {
  it('altBosluk NaN ise fitBounds alt payı yalnız kadrajın alt payı (NaN değil)', () => {
    render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={Number.NaN} />);
    expect((mockHarita.fitBounds.mock.calls[0] as unknown[])[1]).toEqual({ top: UST, bottom: ALT, left: 48, right: 48 });
  });

  it('"Hareketi azalt"ta da kamera sonlu (NaN değil)', () => {
    azaltMi.mockReturnValue(true);
    render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={Number.NaN} />);
    const { center, zoom } = mockHarita.moveCamera.mock.calls[0][0] as { center: Konum; zoom: number };
    expect([center.lat, center.lng, zoom].every(Number.isFinite)).toBe(true);
  });

  it('aynı yerdeki noktalar ("Hareketi azalt"): NaN payda kamera sonlu, nokta merkezde', () => {
    azaltMi.mockReturnValue(true);
    render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={{ noktalar: [DURAKLAR[1], { ...DURAKLAR[1] }], ust: UST, alt: ALT }} altBosluk={Number.NaN} />);
    expect(mockHarita.moveCamera).toHaveBeenLastCalledWith({ center: DURAKLAR[1], zoom: TEK_NOKTA_ZOOM });
  });
});

describe('#1269 KK2 · ölçümden önce gelen idle', () => {
  it('ölçümden önce idle, sonra ölçüm → tek yeniden sığdırma; sonra oturunca pay değişimi sığdırmaz', () => {
    const { rerender } = render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={222} altOlculdu={false} />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(1);
    // İlk karo yüklemesi: kamera "oturdu" ama pay tahmini.
    act(() => mockIdle.slice().forEach((f) => f()));
    rerender(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={SAYFA} altOlculdu />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(2);
    expect((mockHarita.fitBounds.mock.calls[1] as unknown[])[1]).toEqual({ top: UST, bottom: ALT + SAYFA, left: 48, right: 48 });
    // Ölçülmüş sığdırma oturdu: sonraki pay değişimleri (sayfa hali, kart) kamerayı oynatmaz.
    act(() => mockIdle.slice().forEach((f) => f()));
    rerender(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={110} altOlculdu />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(2);
  });

  it('ölçüm beklenirken pine dokunulursa (odak) ölçüm sığdırmayı geri getirmez', () => {
    const { rerender } = render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={222} altOlculdu={false} />);
    act(() => mockIdle.slice().forEach((f) => f()));
    const odak = { konum: DURAKLAR[1], zoom: 15, sayac: 1 };
    rerender(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} odak={odak} altBosluk={SAYFA} altOlculdu />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(1);
    expect(mockHarita.panTo).toHaveBeenLastCalledWith(DURAKLAR[1]);
  });

  it('Plan gün haritası kabuğu: ekran ölçülmeden gelen idle sonrası ölçüm listenin üstüne yeniden sığdırır', () => {
    render(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <HaritaEkrani
          baslik="Bolu"
          geri={() => undefined}
          harita={{ merkez: DURAKLAR[0], zoom: 13, katmanlar: [], sigdir: GUN }}
          altSayfa={{ hal: 'yari', onHal: () => undefined, ust: <Text>liste</Text>, govde: () => <Text>duraklar</Text> }}
        />
      </SafeAreaProvider>,
    );
    const ilk = mockHarita.fitBounds.mock.calls.length;
    expect(ilk).toBeGreaterThan(0);
    act(() => mockIdle.slice().forEach((f) => f()));
    act(() => {
      fireEvent(screen.UNSAFE_root.findAll((n) => typeof n.props.onLayout === 'function' && !!n.props.style && (n.props.style as { flex?: number }).flex === 1)[0], 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } },
      });
    });
    expect(mockHarita.fitBounds.mock.calls.length).toBe(ilk + 1);
    const son = mockHarita.fitBounds.mock.calls.at(-1) as [unknown, Record<string, number>];
    expect(son[1].bottom).toBe(ALT + SAYFA);
    // Ölçülmüş sığdırma oturdu: ekran yeniden ölçülse (pay değişse) de kamera yerinde kalır.
    act(() => mockIdle.slice().forEach((f) => f()));
    act(() => {
      fireEvent(screen.UNSAFE_root.findAll((n) => typeof n.props.onLayout === 'function' && !!n.props.style && (n.props.style as { flex?: number }).flex === 1)[0], 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 700 } },
      });
    });
    expect(mockHarita.fitBounds.mock.calls.length).toBe(ilk + 1);
  });
});

describe('#1269 KK4 · bütün noktalar aynı yerde', () => {
  const AYNI: HaritaSigdirma = { noktalar: [OTEL, { ...OTEL }, { ...OTEL }], ust: UST, alt: ALT };

  it('"Hareketi azalt" kapalıyken de zoom 15, fitBounds yok (tek nokta yolu)', () => {
    render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={AYNI} />);
    expect(mockHarita.fitBounds).not.toHaveBeenCalled();
    expect(mockHarita.panTo).toHaveBeenLastCalledWith(OTEL);
    expect(mockHarita.setZoom).toHaveBeenLastCalledWith(TEK_NOKTA_ZOOM);
  });

  it('alt sayfa varken kamera tek nokta yoluyla aynı', () => {
    render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={AYNI} altBosluk={SAYFA} />);
    const aynida = mockHarita.panTo.mock.calls.at(-1);
    jest.clearAllMocks();
    render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={{ noktalar: [OTEL], ust: UST, alt: ALT }} altBosluk={SAYFA} />);
    expect(mockHarita.panTo.mock.calls.at(-1)).toEqual(aynida);
    expect(mockHarita.setZoom).toHaveBeenLastCalledWith(TEK_NOKTA_ZOOM);
  });
});
