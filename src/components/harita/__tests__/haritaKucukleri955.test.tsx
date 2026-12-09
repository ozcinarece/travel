// #955 harita küçükleri: KK1 bölge kümesi hapı 36 pt (kanvas `Harita_v32_Zoom`: 32 pt içerik + 2 pt beyaz kenar); KK4 web'de
// "Hareketi azalt" açıkken kümeye dokununca sığdırma animasyonsuz (`moveCamera`, `fitBounds` değil). Test kimlikleri uydurmadır.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import type { ComponentType } from 'react';
import { StyleSheet } from 'react-native';

import { BOLGE_KUME_YUKSEKLIK, bolgeKumeGenisligi, pinKutusu, sigdirmaKamerasi, v18Capasi } from '../geo';
import { PinIcerigi } from '../PinIcerigi';
import type { HaritaPini, HaritaProps } from '../tipler';

jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/ui/hareketTemel', () => ({ ...jest.requireActual<object>('@/ui/hareketTemel'), hareketiAzaltMi: jest.fn(() => false) }));
const azaltMi = jest.requireMock<{ hareketiAzaltMi: jest.Mock }>('@/ui/hareketTemel').hareketiAzaltMi;

const mockHaritaNesnesi = {
  fitBounds: jest.fn(),
  moveCamera: jest.fn(),
  panTo: jest.fn(),
  setZoom: jest.fn(),
  setCenter: jest.fn(),
  getDiv: () => ({ clientWidth: 390, clientHeight: 600 }),
  // #1255: sığdırma kameranın oturmasını (`idle`) dinler.
  addListener: jest.fn(() => ({ remove: () => undefined })),
  getCenter: () => null,
  getZoom: () => undefined,
};
const mockHaritaSecenekleri: { son: Record<string, unknown> | null } = { son: null };
jest.mock('@vis.gl/react-google-maps', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Map = (p: { children?: unknown }) => {
    mockHaritaSecenekleri.son = p as Record<string, unknown>;
    return <View>{p.children as never}</View>;
  };
  const Gecir = (p: { children?: unknown }) => <>{p.children as never}</>;
  const Bos = () => null;
  return { __esModule: true, APIProvider: Gecir, Map, AdvancedMarker: Bos, Marker: Bos, Circle: Bos, useMap: () => mockHaritaNesnesi, useMapsLibrary: () => null, useApiLoadingStatus: () => 'LOADED' };
});
process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY = 'test';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Harita } = require('../Harita.web') as { Harita: ComponentType<HaritaProps> };

const KUME: HaritaPini = { id: 'b:test-1', konum: { lat: 40.7, lng: 31.6 }, renk: '#000', tur: 'bolge', etiket: '12', hapMetin: 'Merkez' };

describe('#955 KK1 bölge kümesi hapı 36 pt', () => {
  it('hap kenar dahil 36 pt, köşe 16 (kanvas); çapa ortada, kutu 36 pt', () => {
    render(<PinIcerigi pin={KUME} />);
    const st = StyleSheet.flatten(screen.getByTestId('bolge-kume').props.style);
    expect(st.height).toBe(36);
    expect(st.borderWidth).toBe(2);
    expect(st.borderRadius).toBe(16);
    expect(BOLGE_KUME_YUKSEKLIK).toBe(36);
    expect(v18Capasi(KUME)).toEqual({ x: 0.5, y: 0.5 });
    const k = pinKutusu(KUME, 100, 100);
    expect(k.y2 - k.y1).toBe(36);
    expect(k.x2 - k.x1).toBeCloseTo(bolgeKumeGenisligi(KUME), 6);
  });
});

describe('#955 KK4 web sığdırma, "Hareketi azalt"', () => {
  const NOKTALAR = [
    { lat: 40.70, lng: 31.55 },
    { lat: 40.76, lng: 31.66 },
  ];
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('#1057 ek Karar 3: web haritası kesirli zoomlu (isFractionalZoomEnabled) — fitBounds native ölçeğinde, 7\'ye yuvarlanmaz', () => {
    azaltMi.mockReturnValue(false);
    render(<Harita merkez={{ lat: 40.7, lng: 31.6 }} zoom={13} sigdir={{ noktalar: NOKTALAR, ust: 40, alt: 200 }} />);
    expect(mockHaritaSecenekleri.son?.isFractionalZoomEnabled).toBe(true);
  });

  it('kapalıyken fitBounds (animasyonlu) kullanılır', () => {
    azaltMi.mockReturnValue(false);
    render(<Harita merkez={{ lat: 40.7, lng: 31.6 }} zoom={13} sigdir={{ noktalar: NOKTALAR, ust: 40, alt: 200 }} />);
    expect(mockHaritaNesnesi.fitBounds).toHaveBeenCalledTimes(1);
    expect(mockHaritaNesnesi.moveCamera).not.toHaveBeenCalled();
  });

  it('açıkken fitBounds yerine moveCamera: animasyonsuz, aynı alan sığar', () => {
    azaltMi.mockReturnValue(true);
    render(<Harita merkez={{ lat: 40.7, lng: 31.6 }} zoom={13} sigdir={{ noktalar: NOKTALAR, ust: 40, alt: 200 }} />);
    expect(mockHaritaNesnesi.fitBounds).not.toHaveBeenCalled();
    expect(mockHaritaNesnesi.panTo).not.toHaveBeenCalled();
    // #1057 ek Karar 3: web haritası kesirli zoomlu; animasyonsuz sığdırma da zoomu yuvarlamaz (fitBounds ile aynı ölçek).
    const k = sigdirmaKamerasi(NOKTALAR, { genislik: 390, yukseklik: 600 }, { top: 40, bottom: 200, left: 48, right: 48 }, { kesirli: true });
    expect(mockHaritaNesnesi.moveCamera).toHaveBeenCalledWith({ center: k.merkez, zoom: k.zoom });
    expect(Number.isInteger(k.zoom)).toBe(false);
  });

  it('aynı konumdaki noktalar tek nokta gibi zoom 15', () => {
    expect(sigdirmaKamerasi([NOKTALAR[0], { ...NOKTALAR[0] }], { genislik: 390, yukseklik: 600 }, { top: 40, bottom: 200, left: 48, right: 48 }).zoom).toBe(15);
  });

  it('açıkken tek nokta da animasyonsuz (panTo yok)', () => {
    azaltMi.mockReturnValue(true);
    render(<Harita merkez={{ lat: 40.7, lng: 31.6 }} zoom={13} sigdir={{ noktalar: [NOKTALAR[0]], ust: 40, alt: 200 }} />);
    expect(mockHaritaNesnesi.panTo).not.toHaveBeenCalled();
    expect(mockHaritaNesnesi.moveCamera).toHaveBeenCalledWith({ center: NOKTALAR[0], zoom: 15 });
  });

  it('sigdirmaKamerasi: noktalar kenar boşluklu alana sığar, bir üst zoom sığmaz; üst/alt farkı merkezi kaydırır', () => {
    const olcu = { genislik: 390, yukseklik: 600 };
    const kenar = { top: 40, bottom: 200, left: 48, right: 48 };
    const { merkez, zoom } = sigdirmaKamerasi(NOKTALAR, olcu, kenar);
    const px = (z: number, n: { lat: number; lng: number }) => {
      const s = Math.sin((n.lat * Math.PI) / 180);
      return { x: ((n.lng + 180) / 360) * 256 * 2 ** z, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 * 2 ** z };
    };
    const ekranda = (z: number, n: { lat: number; lng: number }) => {
      const m = px(z, merkez);
      const p = px(z, n);
      return { x: olcu.genislik / 2 + p.x - m.x, y: olcu.yukseklik / 2 + p.y - m.y };
    };
    for (const n of NOKTALAR) {
      const e = ekranda(zoom, n);
      expect(e.x).toBeGreaterThanOrEqual(kenar.left - 0.5);
      expect(e.x).toBeLessThanOrEqual(olcu.genislik - kenar.right + 0.5);
      expect(e.y).toBeGreaterThanOrEqual(kenar.top - 0.5);
      expect(e.y).toBeLessThanOrEqual(olcu.yukseklik - kenar.bottom + 0.5);
    }
    // Bir üst zoomda sığmaz.
    const a = px(zoom + 1, NOKTALAR[0]);
    const b = px(zoom + 1, NOKTALAR[1]);
    expect(Math.abs(a.x - b.x) > olcu.genislik - 96 || Math.abs(a.y - b.y) > olcu.yukseklik - 240).toBe(true);
    // Noktaların ortası, kenarsız alanın ortasında (üst 40, alt 200 → ekran ortasının 80 px üstü).
    const orta = ekranda(zoom, { lat: (NOKTALAR[0].lat + NOKTALAR[1].lat) / 2, lng: (NOKTALAR[0].lng + NOKTALAR[1].lng) / 2 });
    expect(Math.abs(orta.y - (40 + (600 - 240) / 2))).toBeLessThan(3);
    expect(Math.abs(orta.x - 195)).toBeLessThan(0.5);
  });
});
