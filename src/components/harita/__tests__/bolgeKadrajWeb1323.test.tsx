// #1323: web sığdırması kadraj isteğinin yan paylarını (`sol` / `sag`) kullanır; verilmezse 48 (bütün öbür haritalar eskisi gibi).
// Yer ekle'de bölge kadrajı iki yanda sabit pay verir (`bolgeKadrajYanPayi`); buradaki paylar kuralı sınamak için.
// Koordinatlar uydurmadır (Google verisi değil).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import type { ComponentType } from 'react';

import { yanPaylari } from '../cekirdek/kamera';
import { sigdirmaKamerasi, zoomTavaniNoktalari } from '../geo';
import type { HaritaProps, HaritaSigdirma, Konum } from '../tipler';

jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/ui/hareketTemel', () => ({ ...jest.requireActual<object>('@/ui/hareketTemel'), hareketiAzaltMi: jest.fn(() => false) }));
const azaltMi = jest.requireMock<{ hareketiAzaltMi: jest.Mock }>('@/ui/hareketTemel').hareketiAzaltMi;

const mockGenislik = { deger: 390 };
const mockHarita = {
  fitBounds: jest.fn(),
  moveCamera: jest.fn(),
  panTo: jest.fn(),
  setZoom: jest.fn(),
  setCenter: jest.fn(),
  getDiv: () => ({ clientWidth: mockGenislik.deger, clientHeight: 844 }),
  addListener: jest.fn(() => ({ remove: () => undefined })),
};
jest.mock('@vis.gl/react-google-maps', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Map = (p: { children?: unknown }) => <View>{p.children as never}</View>;
  const Gecir = (p: { children?: unknown }) => <>{p.children as never}</>;
  const Bos = () => null;
  return { __esModule: true, APIProvider: Gecir, Map, AdvancedMarker: Bos, Marker: Bos, Circle: Bos, useMap: () => mockHarita, useMapsLibrary: () => null, useApiLoadingStatus: () => 'LOADED' };
});
process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY = 'test';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Harita } = require('../Harita.web') as { Harita: ComponentType<HaritaProps> };

const NOKTALAR: Konum[] = [
  { lat: 40.4636, lng: 31.2072 },
  { lat: 40.4855, lng: 31.2405 },
];
const ISTEK: HaritaSigdirma = { noktalar: NOKTALAR, ust: 144, alt: 16, sag: 162 };

beforeEach(() => {
  jest.clearAllMocks();
  mockGenislik.deger = 390;
  azaltMi.mockReturnValue(false);
});

describe('#1323 web sığdırması: yan paylar istekten', () => {
  it('fitBounds sağ payı istekteki `sag`, sol 48', () => {
    render(<Harita merkez={NOKTALAR[0]} zoom={13} sigdir={ISTEK} altBosluk={96} />);
    expect((mockHarita.fitBounds.mock.calls[0] as unknown[])[1]).toEqual({ top: 144, bottom: 16 + 96, left: 48, right: 162 });
  });

  it('"Hareketi azalt"ta (moveCamera) aynı paylarla hesaplanan kamera', () => {
    azaltMi.mockReturnValue(true);
    render(<Harita merkez={NOKTALAR[0]} zoom={13} sigdir={ISTEK} altBosluk={96} />);
    const beklenen = sigdirmaKamerasi(NOKTALAR, { genislik: 390, yukseklik: 844 }, { top: 144, bottom: 112, left: 48, right: 162 }, { kesirli: true });
    expect(mockHarita.moveCamera).toHaveBeenCalledWith({ center: beklenen.merkez, zoom: beklenen.zoom });
  });

  it('yan pay verilmezse 48 / 48 (öbür haritalar değişmedi)', () => {
    render(<Harita merkez={NOKTALAR[0]} zoom={13} sigdir={{ noktalar: NOKTALAR, ust: 144, alt: 16 }} />);
    expect((mockHarita.fitBounds.mock.calls[0] as unknown[])[1]).toEqual({ top: 144, bottom: 16, left: 48, right: 48 });
  });

  it('dar kapta yan paylar kısılır (yanPaylari): ikisi birlikte enden 80 px\'i yemez, her biri en az 48', () => {
    mockGenislik.deger = 260;
    render(<Harita merkez={NOKTALAR[0]} zoom={13} sigdir={{ ...ISTEK, sol: 162 }} />);
    expect((mockHarita.fitBounds.mock.calls[0] as unknown[])[1]).toEqual({ top: 144, bottom: 16, left: 90, right: 90 });
    jest.clearAllMocks();
    mockGenislik.deger = 150;
    render(<Harita merkez={NOKTALAR[0]} zoom={13} sigdir={{ ...ISTEK }} />);
    expect((mockHarita.fitBounds.mock.calls[0] as unknown[])[1]).toEqual({ top: 144, bottom: 16, left: 48, right: 48 });
  });

  it('yanPaylari: sığıyorsa aynen; en bilinmiyorsa aynen', () => {
    expect(yanPaylari({ sol: 100, sag: 120 }, 390)).toEqual({ sol: 100, sag: 120 });
    expect(yanPaylari({}, 390)).toEqual({ sol: 48, sag: 48 });
    expect(yanPaylari({ sol: 162, sag: 162 }, 0)).toEqual({ sol: 162, sag: 162 });
    expect(yanPaylari({ sol: 162, sag: 162 }, 390)).toEqual({ sol: 155, sag: 155 });
  });
});

describe('#1374 web sığdırması: zoom tavanı (`enCokZoom`)', () => {
  const YAKIN: Konum[] = [
    { lat: 40.4636, lng: 31.2072 },
    { lat: 40.4638, lng: 31.2075 },
  ];
  const kenar = { top: 144, bottom: 112, left: 48, right: 48 };

  it('fitBounds kutusu tavandaki alana büyür: o kutuya sığan zoom en çok 15', () => {
    render(<Harita merkez={YAKIN[0]} zoom={13} sigdir={{ noktalar: YAKIN, ust: 144, alt: 16, enCokZoom: 15 }} altBosluk={96} />);
    const [kutu, pay] = mockHarita.fitBounds.mock.calls[0] as [{ south: number; north: number; west: number; east: number }, typeof kenar];
    expect(pay).toEqual(kenar);
    const z = sigdirmaKamerasi([{ lat: kutu.south, lng: kutu.west }, { lat: kutu.north, lng: kutu.east }], { genislik: 390, yukseklik: 844 }, kenar, { kesirli: true }).zoom;
    expect(z).toBeLessThanOrEqual(15 + 1e-9);
  });

  it('"Hareketi azalt"ta moveCamera zoomu en çok 15; tavan verilmezse eskisi gibi (sokak seviyesi)', () => {
    azaltMi.mockReturnValue(true);
    render(<Harita merkez={YAKIN[0]} zoom={13} sigdir={{ noktalar: YAKIN, ust: 144, alt: 16, enCokZoom: 15 }} altBosluk={96} />);
    const beklenen = sigdirmaKamerasi(zoomTavaniNoktalari(YAKIN, { genislik: 390, yukseklik: 844 }, kenar, 15), { genislik: 390, yukseklik: 844 }, kenar, { kesirli: true });
    expect(mockHarita.moveCamera).toHaveBeenCalledWith({ center: beklenen.merkez, zoom: beklenen.zoom });
    expect(beklenen.zoom).toBeCloseTo(15, 6);
    jest.clearAllMocks();
    render(<Harita merkez={YAKIN[0]} zoom={13} sigdir={{ noktalar: YAKIN, ust: 144, alt: 16 }} altBosluk={96} />);
    expect((mockHarita.moveCamera.mock.calls[0] as [{ zoom: number }])[0].zoom).toBeGreaterThan(18);
  });
});
