// #1285 KK9b (öz-inceleme): web'de kategori çipi mapId'yi değiştirince kütüphane yeni (ya da önbellekteki) harita örneğini verir.
// `OdakGit` yalnız yeni bir `odak` isteğiyle hareket eder; harita örneğinin değişmesi tek başına eski odağa geri götürmez
// (pine dokun → elle kaydır → çipe bas: kamera eski pine zıplamaz). `reuseMaps` yalnız Yer ekle / sihirbaz stillerinde açık.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';
import type { ComponentType } from 'react';

import type { HaritaOdagi, HaritaProps } from '../tipler';

jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

type SahteHarita = { panTo: jest.Mock; setZoom: jest.Mock; setCenter: jest.Mock; moveCamera: jest.Mock; fitBounds: jest.Mock; addListener: jest.Mock; getDiv: () => unknown };
const sahte = (): SahteHarita => ({
  panTo: jest.fn(),
  setZoom: jest.fn(),
  setCenter: jest.fn(),
  moveCamera: jest.fn(),
  fitBounds: jest.fn(),
  addListener: jest.fn(() => ({ remove: () => undefined })),
  getDiv: () => ({ clientHeight: 600, clientWidth: 390, addEventListener: () => undefined, removeEventListener: () => undefined }),
});
const mockDurum: { harita: SahteHarita | null; mapProps: { reuseMaps?: boolean; mapId?: string } } = { harita: null, mapProps: {} };
jest.mock('@vis.gl/react-google-maps', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Map = (p: { children?: unknown; reuseMaps?: boolean; mapId?: string }) => {
    mockDurum.mapProps = p;
    return <View>{p.children as never}</View>;
  };
  const Gecir = (p: { children?: unknown }) => <>{p.children as never}</>;
  const Bos = () => null;
  return { __esModule: true, APIProvider: Gecir, Map, AdvancedMarker: Bos, Marker: Bos, Circle: Bos, useMap: () => mockDurum.harita, useMapsLibrary: () => null, useApiLoadingStatus: () => 'LOADED' };
});

process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY = 'test';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Harita } = require('../Harita.web') as { Harita: ComponentType<HaritaProps> };

const MERKEZ = { lat: 40.7, lng: 31.6 };
const ODAK: HaritaOdagi = { konum: { lat: 40.71, lng: 31.61 }, zoom: 15, sayac: 1 };

beforeEach(() => {
  mockDurum.harita = sahte();
});

describe('#1285 KK9b web OdakGit: harita örneği değişince eski odak yeniden uygulanmaz', () => {
  it('aynı odakla yeni harita örneği (mapId değişti): panTo / setZoom yok; yeni odak gelince var', () => {
    const ilk = mockDurum.harita!;
    const r = render(<Harita merkez={MERKEZ} zoom={13} haritaYuksekligi={300} odak={ODAK} stil="haritadan" />);
    expect(ilk.panTo).toHaveBeenCalledTimes(1);
    expect(ilk.setZoom).toHaveBeenCalledTimes(1);
    // Çipe basıldı: mapId değişir, kütüphane başka bir harita örneği verir; odak aynı istek nesnesi.
    const ikinci = sahte();
    mockDurum.harita = ikinci;
    act(() => r.rerender(<Harita merkez={MERKEZ} zoom={13} haritaYuksekligi={300} odak={ODAK} stil="haritadan:yemek" />));
    expect(ikinci.panTo).not.toHaveBeenCalled();
    expect(ikinci.setZoom).not.toHaveBeenCalled();
    expect(ikinci.setCenter).not.toHaveBeenCalled();
    // Yeni kamera isteği (pine dokunuş) uygulanır.
    const yeni: HaritaOdagi = { konum: { lat: 40.72, lng: 31.62 }, zoom: 15, sayac: 2, yalnizKaydir: true };
    act(() => r.rerender(<Harita merkez={MERKEZ} zoom={13} haritaYuksekligi={300} odak={yeni} stil="haritadan:yemek" />));
    expect(ikinci.panTo).toHaveBeenCalledWith(yeni.konum);
  });

  it('harita örneği ilk kez gelince (önce null) bekleyen odak uygulanır', () => {
    mockDurum.harita = null;
    const r = render(<Harita merkez={MERKEZ} zoom={13} haritaYuksekligi={300} odak={ODAK} />);
    const h = sahte();
    mockDurum.harita = h;
    act(() => r.rerender(<Harita merkez={MERKEZ} zoom={13} haritaYuksekligi={300} odak={ODAK} />));
    expect(h.panTo).toHaveBeenCalledWith(ODAK.konum);
  });

  it('reuseMaps yalnız Yer ekle / sihirbaz stillerinde (haritadan, #1565 haritadan:<kategori>)', () => {
    const r = render(<Harita merkez={MERKEZ} zoom={13} haritaYuksekligi={300} stil="haritadan" />);
    expect(mockDurum.mapProps.reuseMaps).toBe(true);
    r.rerender(<Harita merkez={MERKEZ} zoom={13} haritaYuksekligi={300} stil="haritadan:yemek" />);
    expect(mockDurum.mapProps.reuseMaps).toBe(true);
    r.rerender(<Harita merkez={MERKEZ} zoom={13} haritaYuksekligi={300} stil="gezi" />);
    expect(mockDurum.mapProps.reuseMaps).toBe(false);
    r.rerender(<Harita merkez={MERKEZ} zoom={13} haritaYuksekligi={300} />);
    expect(mockDurum.mapProps.reuseMaps).toBe(false);
  });
});
