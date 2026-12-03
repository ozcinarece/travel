// #1061 KK4: anahtar tanımlıyken Maps JS yüklenemezse (ağ ya da yetki hatası) de "Harita şu an yüklenemedi" kutusu çıkar.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';
import type { ComponentType } from 'react';

import type { HaritaProps } from '../tipler';

let mockDurum = 'LOADED';
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@vis.gl/react-google-maps', () => {
  const Gecir = (p: { children?: unknown }) => <>{p.children as never}</>;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: MetinRN } = require('react-native') as typeof import('react-native');
  const Map = () => <MetinRN>google-harita</MetinRN>;
  const Bos = () => null;
  return { __esModule: true, APIProvider: Gecir, Map, AdvancedMarker: Bos, Marker: Bos, Circle: Bos, useMap: () => null, useMapsLibrary: () => null, useApiLoadingStatus: () => mockDurum };
});

// Anahtar modül yüklenirken okunur; ortam ayarından sonra require ile.
process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY = 'test-anahtari';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Harita } = require('../Harita.web') as { Harita: ComponentType<HaritaProps> };

const ciz = () => render(<Harita merkez={{ lat: 40.7, lng: 31.6 }} zoom={13} haritaYuksekligi={300} />);

describe('#1061 KK4: anahtarlı web haritasında yükleme hatası', () => {
  beforeEach(() => {
    mockDurum = 'LOADED';
  });

  it.each(['FAILED', 'AUTH_FAILURE'])('%s → "Harita şu an yüklenemedi" kutusu, harita yok', (durum) => {
    mockDurum = durum;
    ciz();
    expect(screen.getByText('Harita şu an yüklenemedi')).toBeTruthy();
    expect(screen.queryByText('google-harita')).toBeNull();
    expect(screen.queryByTestId('harita-kap')).toBeNull();
  });

  it.each(['LOADING', 'LOADED'])('%s → harita çizilir, kutu yok', (durum) => {
    mockDurum = durum;
    ciz();
    expect(screen.getByText('google-harita')).toBeTruthy();
    expect(screen.queryByText('Harita şu an yüklenemedi')).toBeNull();
  });

  // Son test: modül düzeyindeki yetki hatası kalıcıdır (sayfa yenilenene kadar).
  it('anahtar reddedilirse (Google `gm_authFailure` çağırır, durum LOADED kalır) açık harita kutuya döner', () => {
    ciz();
    expect(screen.getByText('google-harita')).toBeTruthy();
    act(() => {
      (window as unknown as { gm_authFailure: () => void }).gm_authFailure();
    });
    expect(screen.getByText('Harita şu an yüklenemedi')).toBeTruthy();
    expect(screen.queryByText('google-harita')).toBeNull();
  });
});
