// #864 KK2: web haritada "elle gezinme" yatay eşiği pencere genişliğiyle değil, haritanın kendi kap genişliğiyle (onLayout)
// ölçülür. Boylam aralığı (0,05) kap genişliğine yayılır: 0,004 kayma 200 px kapta 16 px (eşik 24 altı), pencereyle (jest 750)
// ölçülseydi 60 px — yanlışlıkla elle sayılırdı.
import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentType } from 'react';

import type { HaritaProps } from '../tipler';

jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

type Olay = { map: { getBounds: () => unknown; getCenter: () => unknown; getZoom: () => number } };
const mockMap: { son: { onDragstart?: () => void; onIdle?: (e: Olay) => void } } = { son: {} };
jest.mock('@vis.gl/react-google-maps', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Map = (p: { children?: unknown }) => {
    mockMap.son = p as never;
    return <View>{p.children as never}</View>;
  };
  const Gecir = (p: { children?: unknown }) => <>{p.children as never}</>;
  const Bos = () => null;
  return { __esModule: true, APIProvider: Gecir, Map, AdvancedMarker: Bos, Marker: Bos, Circle: Bos, useMap: () => null, useMapsLibrary: () => null, useApiLoadingStatus: () => 'LOADED' };
});

// Anahtar modül yüklenirken okunur; import'lar yukarı taşındığı için require ile ve ortam ayarından sonra.
process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY = 'test';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Harita } = require('../Harita.web') as { Harita: ComponentType<HaritaProps> };

const DELTA = 0.05;
function olay(lat: number, lng: number): Olay {
  const nokta = (a: number, b: number) => ({ lat: () => a, lng: () => b });
  return { map: { getBounds: () => ({ getNorthEast: () => nokta(lat + DELTA / 2, lng + DELTA / 2), getSouthWest: () => nokta(lat - DELTA / 2, lng - DELTA / 2) }), getCenter: () => nokta(lat, lng), getZoom: () => 13 } };
}

function kur(kapGenisligi?: number) {
  const olaylar: string[] = [];
  render(<Harita merkez={{ lat: 40.7, lng: 31.6 }} zoom={13} haritaYuksekligi={300} onElle={() => olaylar.push('elle')} />);
  if (kapGenisligi !== undefined) fireEvent(screen.getByTestId('harita-kap'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: kapGenisligi, height: 300 } } });
  // İlk idle: başlangıç bölgesi.
  act(() => mockMap.son.onIdle?.(olay(40.7, 31.6)));
  const kaydir = (lng: number) =>
    act(() => {
      mockMap.son.onDragstart?.();
      mockMap.son.onIdle?.(olay(40.7, lng));
    });
  return { olaylar, kaydir };
}

describe('#864 KK2 web elle eşiği kap genişliğiyle', () => {
  it('200 px kapta eşik altı yatay kayma elle sayılmaz', () => {
    const { olaylar, kaydir } = kur(200);
    kaydir(31.604);
    expect(olaylar).toEqual([]);
  });

  it('200 px kapta eşik üstü yatay kayma elle sayılır', () => {
    const { olaylar, kaydir } = kur(200);
    kaydir(31.608);
    expect(olaylar).toEqual(['elle']);
  });

  it('kap ölçülmeden önce pencere genişliği kullanılır', () => {
    const { olaylar, kaydir } = kur();
    kaydir(31.604);
    expect(olaylar).toEqual(['elle']);
  });
});
