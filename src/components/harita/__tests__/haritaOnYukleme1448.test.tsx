// #1448 KK3 · KK4: sihirbazın Maps JS ön yüklemesi web haritasıyla aynı yükleme ayarını kullanır (kütüphane Maps JS'i sayfa
// başına ilk ayarla bir kez yükler; ayar farklı olsaydı ikinci yükleme uyarısı / yok sayılan ayar olurdu). Görünür bir şey
// çizmez.
import { describe, expect, it, jest } from '@jest/globals';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render } from '@testing-library/react-native';
import type { ComponentType } from 'react';

import type { HaritaProps } from '../tipler';

const mockYukleyiciler: Record<string, unknown>[] = [];
const mockHaritalar: { onTilesLoaded?: () => void }[] = [];
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@vis.gl/react-google-maps', () => {
  const APIProvider = ({ children, ...ayar }: { children?: unknown }) => {
    mockYukleyiciler.push(ayar);
    return <>{children as never}</>;
  };
  const Bos = () => null;
  const Map = (p: { onTilesLoaded?: () => void }) => {
    mockHaritalar.push(p);
    return null;
  };
  return { __esModule: true, APIProvider, Map, AdvancedMarker: Bos, Marker: Bos, Circle: Bos, useMap: () => null, useMapsLibrary: () => null, useApiLoadingStatus: () => 'LOADED' };
});

// Anahtar modül yüklenirken okunur; ortam ayarından sonra require ile.
process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY = 'test-anahtari';
/* eslint-disable @typescript-eslint/no-require-imports */
const { HaritaOnYukleme } = require('../haritaOnYukleme.web') as { HaritaOnYukleme: ComponentType };
const { Harita, ZEMIN_ISARETI } = require('../Harita.web') as { Harita: ComponentType<HaritaProps>; ZEMIN_ISARETI: string };
/* eslint-enable @typescript-eslint/no-require-imports */

describe('#1448 web Maps JS ön yüklemesi', () => {
  it('haritayla aynı yükleme ayarı (anahtar, dil): ikinci yükleme yok', () => {
    const on = render(<HaritaOnYukleme />);
    // Görünür bir şey çizmez.
    expect(on.toJSON()).toBeNull();
    render(<Harita merkez={{ lat: 40.7, lng: 31.6 }} zoom={13} stil="haritadan" />);
    expect(mockYukleyiciler).toHaveLength(2);
    // #1466 KK1: ön yükleme ek olarak hatasını bildirir (`onError`, yükleme ayarı değil).
    // #1478 KK1: ikisinde de aynı sabit kütüphane listesi (aynı dizi); #1478 KK3: harita sonradan gelen yüklemeyi dinler (`onLoad`);
    // #1486 KK1: harita yeniden açılışın isteği düşünce de haber alır (`onError`).
    expect(mockYukleyiciler[0]).toEqual({ apiKey: 'test-anahtari', language: 'tr', libraries: [], onError: expect.any(Function) });
    expect(mockYukleyiciler[1]).toEqual({ apiKey: 'test-anahtari', language: 'tr', libraries: [], onLoad: expect.any(Function), onError: expect.any(Function) });
    expect(mockYukleyiciler[1].libraries).toBe(mockYukleyiciler[0].libraries);
  });
});

// #1448 KK1 · KK4: test kullanıcısının "Kur" adımı zemin karolarının yüklendiği anı (`tilesloaded`) bu işaretten okur.
describe('#1448 web haritasının zemin işareti', () => {
  it('tilesloaded sayıyı artırır ve anı yazar; ad e2e yardımcısıyla aynı', () => {
    const w = window as unknown as Record<string, { sayi: number; ilk: number | null; son: number } | undefined>;
    delete w[ZEMIN_ISARETI];
    render(<Harita merkez={{ lat: 40.7, lng: 31.6 }} zoom={13} stil="haritadan" />);
    const p = mockHaritalar[mockHaritalar.length - 1];
    p.onTilesLoaded?.();
    expect(w[ZEMIN_ISARETI]?.sayi).toBe(1);
    p.onTilesLoaded?.();
    expect(w[ZEMIN_ISARETI]).toEqual({ sayi: 2, ilk: expect.any(Number), son: expect.any(Number) });
    // e2e/test-kullanicisi/yardimcilar.mjs aynı adı okur (Jest .mjs yüklemez; metinden).
    const yardimci = readFileSync(path.join(__dirname, '../../../../e2e/test-kullanicisi/yardimcilar.mjs'), 'utf8');
    expect(yardimci).toContain(`export const ZEMIN_ISARETI = '${ZEMIN_ISARETI}';`);
  });
});
