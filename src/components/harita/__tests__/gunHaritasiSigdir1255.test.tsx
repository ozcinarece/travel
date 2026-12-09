// #1255 (test kullanıcısı koşu 14, web 390×844): Plan › 1. günün haritası (yarım açık durak listesiyle) açılınca 3 duraktan
// yalnız 3. görünüyordu; 1 ve 2 listenin altında kalıyordu. Kök neden: web haritası `altBosluk`'u (alt sayfanın yüksekliği) yok
// sayıyordu. Native'de bu pay harita dolgusudur ve `fitToCoordinates` onun üstüne sığdırır; web'de `fitBounds` noktaları haritanın
// tamamına (844 px) sığdırıyor, alt yarı sayfanın altında kalıyordu. Şimdi pay web'de sığdırmanın alt kenarına eklenir.
// Koordinatlar uydurmadır (Bolu çevresi, Google verisi değil).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentType } from 'react';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { sigdirmaKamerasi, TEK_NOKTA_ZOOM } from '../geo';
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

/** Web Mercator: noktanın, `merkez`/`zoom` kamerasıyla 390×844 haritadaki ekran konumu (px). */
function ekranda(n: Konum, merkez: Konum, zoom: number) {
  const px = (k: Konum) => {
    const s = Math.sin((k.lat * Math.PI) / 180);
    return { x: ((k.lng + 180) / 360) * 256 * 2 ** zoom, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 * 2 ** zoom };
  };
  const a = px(n);
  const m = px(merkez);
  return { x: a.x - m.x + EKRAN.genislik / 2, y: a.y - m.y + EKRAN.yukseklik / 2 };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockIdle.length = 0;
  Object.assign(mockKamera, { lat: 0, lng: 0, zoom: 13 });
  azaltMi.mockReturnValue(false);
});

describe('#1255 web sığdırması alt sayfanın üstüne', () => {
  it('fitBounds alt payı = kadrajın alt payı + alt sayfa (liste) yüksekliği; üst ve yanlar aynı', () => {
    render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={SAYFA} />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(1);
    const [sinir, pay] = mockHarita.fitBounds.mock.calls[0] as [Record<string, number>, Record<string, number>];
    expect(pay).toEqual({ top: UST, bottom: ALT + SAYFA, left: 48, right: 48 });
    // Sınırlar otel dahil bütün noktaları kapsar.
    expect(sinir).toEqual({ south: 40.712, north: 40.752, west: 31.588, east: 31.622 });
  });

  it('"Hareketi azalt"ta da (moveCamera) bütün duraklar ve otel listenin üstünde, başlığın altında görünür', () => {
    azaltMi.mockReturnValue(true);
    render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={SAYFA} />);
    const { center, zoom } = mockHarita.moveCamera.mock.calls[0][0] as { center: Konum; zoom: number };
    for (const n of GUN.noktalar) {
      const p = ekranda(n, center, zoom);
      expect(p.y).toBeGreaterThanOrEqual(UST - 0.5);
      expect(p.y).toBeLessThanOrEqual(EKRAN.yukseklik - SAYFA - ALT + 0.5);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(EKRAN.genislik);
    }
  });

  it('tek durak: nokta listenin üstündeki alanın ortasında (native dolgusu gibi), zoom 15', () => {
    azaltMi.mockReturnValue(true);
    render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={{ noktalar: [DURAKLAR[1]], ust: UST, alt: ALT }} altBosluk={SAYFA} />);
    const { center, zoom } = mockHarita.moveCamera.mock.calls[0][0] as { center: Konum; zoom: number };
    expect(zoom).toBe(TEK_NOKTA_ZOOM);
    const p = ekranda(DURAKLAR[1], center, zoom);
    expect(p.y).toBeCloseTo((EKRAN.yukseklik - SAYFA) / 2, 3);
    expect(p.x).toBeCloseTo(EKRAN.genislik / 2, 3);
  });

  it('alt sayfa yokken (altBosluk 0) sığdırma eskisi gibi', () => {
    render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} />);
    expect((mockHarita.fitBounds.mock.calls[0] as unknown[])[1]).toEqual({ top: UST, bottom: ALT, left: 48, right: 48 });
  });

  it('sayfa ilk ölçülünce (kamera oturmadan) aynı kadraj yeniden sığdırılır; yeni istek her zaman uygulanır', () => {
    azaltMi.mockReturnValue(true);
    const { rerender } = render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={222} />);
    expect(mockHarita.moveCamera).toHaveBeenCalledTimes(1);
    // Sayfa ölçüldü (tahmini 222 → 380), kamera henüz oturmadı → yeniden sığdırılır.
    rerender(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={SAYFA} />);
    expect(mockHarita.moveCamera).toHaveBeenCalledTimes(2);
    const k = sigdirmaKamerasi(GUN.noktalar, EKRAN, { top: UST, bottom: ALT + SAYFA, left: 48, right: 48 }, { kesirli: true });
    expect(mockHarita.moveCamera).toHaveBeenLastCalledWith({ center: k.merkez, zoom: k.zoom });
    // Yeni bir sığdırma isteği (gün ya da panel hali değişti) uygulanır.
    act(() => mockIdle.slice().forEach((f) => f()));
    rerender(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={{ ...GUN }} altBosluk={SAYFA} />);
    expect(mockHarita.moveCamera).toHaveBeenCalledTimes(3);
  });

  it('kamera oturduktan sonra pay değişimi (sayfa hali, kart açılıp kapanması) yeniden sığdırmaz — kamera yerinde olsa da', () => {
    const { rerender } = render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={SAYFA} />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(1);
    act(() => mockIdle.slice().forEach((f) => f()));
    rerender(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={110} />);
    rerender(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={SAYFA} />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(1);
  });

  it('pine dokununca: aynı kadrajla odak (kart kamerası) ve pay birlikte değişirse sığdırma odağı ezmez (kamera oturmadan da)', () => {
    const { rerender } = render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={SAYFA} />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(1);
    const odak = { konum: DURAKLAR[1], zoom: 15, sayac: 1 };
    // Kart açıldı: kamera pine gider, alt sayfa gizlenir (pay değişir). Sığdırmanın `idle`'ı henüz gelmedi.
    rerender(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} odak={odak} altBosluk={222} />);
    expect(mockHarita.panTo).toHaveBeenLastCalledWith(DURAKLAR[1]);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(1);
    // Kart kapandı: pay eski haline döner; kamera yine yerinde kalır.
    rerender(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} odak={odak} altBosluk={SAYFA} />);
    expect(mockHarita.fitBounds).toHaveBeenCalledTimes(1);
    expect(mockHarita.moveCamera).not.toHaveBeenCalled();
  });

  it('alt sayfa çok yüksekse alt pay kısılır: noktalar için en az 80 px kalır', () => {
    render(<Harita merkez={DURAKLAR[0]} zoom={13} sigdir={GUN} altBosluk={800} />);
    expect(((mockHarita.fitBounds.mock.calls[0] as unknown[])[1] as { bottom: number }).bottom).toBe(EKRAN.yukseklik - UST - 80);
  });
});

describe('#1255 Plan gün haritası kabuğu (HaritaEkrani, yarım açık durak listesi)', () => {
  it('kabuk listenin yüksekliğini web haritasına verir; sığdırma listenin üstüne', () => {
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
    // Ekran ölçülür (390×844): yarım sayfa %45.
    act(() => {
      fireEvent(screen.UNSAFE_root.findAll((n) => typeof n.props.onLayout === 'function' && !!n.props.style && (n.props.style as { flex?: number }).flex === 1)[0], 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } },
      });
    });
    const son = mockHarita.fitBounds.mock.calls.at(-1) as [unknown, Record<string, number>];
    expect(son[1].bottom).toBe(ALT + SAYFA);
  });
});
