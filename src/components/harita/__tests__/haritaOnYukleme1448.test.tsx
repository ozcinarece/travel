// #1448 KK3 · KK4: sihirbazın Maps JS ön yüklemesi web haritasıyla aynı yükleme ayarını kullanır (kütüphane Maps JS'i sayfa
// başına ilk ayarla bir kez yükler; ayar farklı olsaydı ikinci yükleme uyarısı / yok sayılan ayar olurdu). Görünür bir şey
// çizmez.
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import type { ComponentType } from 'react';

import type { HaritaProps } from '../tipler';

const mockYukleyiciler: Record<string, unknown>[] = [];
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@vis.gl/react-google-maps', () => {
  const APIProvider = ({ children, ...ayar }: { children?: unknown }) => {
    mockYukleyiciler.push(ayar);
    return <>{children as never}</>;
  };
  const Bos = () => null;
  return { __esModule: true, APIProvider, Map: Bos, AdvancedMarker: Bos, Marker: Bos, Circle: Bos, useMap: () => null, useMapsLibrary: () => null, useApiLoadingStatus: () => 'LOADED' };
});

// Anahtar modül yüklenirken okunur; ortam ayarından sonra require ile.
process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY = 'test-anahtari';
/* eslint-disable @typescript-eslint/no-require-imports */
const { HaritaOnYukleme } = require('../haritaOnYukleme.web') as { HaritaOnYukleme: ComponentType };
const { Harita } = require('../Harita.web') as { Harita: ComponentType<HaritaProps> };
/* eslint-enable @typescript-eslint/no-require-imports */

describe('#1448 web Maps JS ön yüklemesi', () => {
  it('haritayla aynı yükleme ayarı (anahtar, dil): ikinci yükleme yok', () => {
    const on = render(<HaritaOnYukleme />);
    // Görünür bir şey çizmez.
    expect(on.toJSON()).toBeNull();
    render(<Harita merkez={{ lat: 40.7, lng: 31.6 }} zoom={13} stil="haritadan" />);
    expect(mockYukleyiciler).toHaveLength(2);
    expect(mockYukleyiciler[0]).toEqual({ apiKey: 'test-anahtari', language: 'tr' });
    expect(mockYukleyiciler[0]).toEqual(mockYukleyiciler[1]);
  });
});
