// #1039 KK5 (#1036): web'de harita anahtarı yoksa kutu teknik "anahtar tanımlı değil" yerine kullanıcı metnini gösterir.
import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import type { ComponentType } from 'react';

import type { HaritaProps } from '../tipler';

jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@vis.gl/react-google-maps', () => {
  const Gecir = (p: { children?: unknown }) => <>{p.children as never}</>;
  const Bos = () => null;
  return { __esModule: true, APIProvider: Gecir, Map: Gecir, AdvancedMarker: Bos, Marker: Bos, Circle: Bos, useMap: () => null, useMapsLibrary: () => null, useApiLoadingStatus: () => 'NOT_LOADED' };
});

// Anahtar modül yüklenirken okunur; ortam ayarından sonra require ile.
delete process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Harita } = require('../Harita.web') as { Harita: ComponentType<HaritaProps> };

describe('#1039 KK5: anahtarsız web haritası', () => {
  it('"Harita şu an yüklenemedi" der; anahtardan söz etmez', () => {
    render(<Harita merkez={{ lat: 40.7, lng: 31.6 }} zoom={13} haritaYuksekligi={300} />);
    expect(screen.getByText('Harita şu an yüklenemedi')).toBeTruthy();
    expect(screen.queryByText(/anahtar/i)).toBeNull();
  });
});
