// #1330 KK2: kısa web haritasında (ör. 390 × 450, yatay ya da küçük pencere) gün sığdırmasının sayfa payı kırpılırken
// işaretçinin alt payı (`GUN_SIGDIRMA_ALT`) korunur: yalnız alt sayfanın payı kırpılır, başlığın altında en az 59 + 80 px kalana
// kadar sayfa payı tam verilir. Yarım açık sayfayla en alttaki durağın işaretçisi (ad + puan dahil) sayfanın üstünde kalır.
// Koordinatlar uydurmadır (Bolu çevresi, Google verisi değil).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import type { ComponentType } from 'react';

import { GUN_SIGDIRMA_ALT, gunSigdirmasi } from '@/features/program/haritaVerisi';

import { altSigdirmaPayi, EN_AZ_SIGDIRMA_ALANI } from '../cekirdek/kamera';
import { DURAK_PIN_ALT_TASMA, DURAK_PIN_UST_TASMA } from '../geo';
import type { HaritaProps, Konum } from '../tipler';

jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({}) }));
jest.mock('@/ui/hareketTemel', () => ({ ...jest.requireActual<object>('@/ui/hareketTemel'), hareketiAzaltMi: jest.fn(() => false) }));
const azaltMi = jest.requireMock<{ hareketiAzaltMi: jest.Mock }>('@/ui/hareketTemel').hareketiAzaltMi;

const EKRAN = { genislik: 390, yukseklik: 450 };
const mockKap = { clientWidth: EKRAN.genislik, clientHeight: EKRAN.yukseklik };
const mockHarita = {
  fitBounds: jest.fn(),
  moveCamera: jest.fn(),
  panTo: jest.fn(),
  setZoom: jest.fn(),
  setCenter: jest.fn(),
  getDiv: () => mockKap,
  getCenter: () => ({ lat: () => 0, lng: () => 0 }),
  getZoom: () => 13,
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

/** Başlık alanı (ölçülen ~60, #1321 koşu 21). */
const BASLIK = 60;
/** Yarım açık sayfa (HaritaEkrani): max(üst dolgu 10 + şerit 52 + 160, kabın %45'i) — 450 px'te 222. */
const YARIM_SAYFA = Math.max(10 + 52 + 160, Math.round(EKRAN.yukseklik * 0.45));
const SAYFA_UST = EKRAN.yukseklik - YARIM_SAYFA;

const OTEL = { lat: 40.735, lng: 31.6 };
// Kuzey–güney dizili duraklar: en güneydeki sayfaya en yakın işaretçi.
const DURAKLAR = [
  { lat: 40.752, lng: 31.62 },
  { lat: 40.71, lng: 31.65 },
];
const GUN = gunSigdirmasi([OTEL, ...DURAKLAR], BASLIK)!;

/** Web Mercator: noktanın, `merkez`/`zoom` kamerasıyla 390 × 450 haritadaki ekran konumu (px). */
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
  mockKap.clientHeight = EKRAN.yukseklik;
  azaltMi.mockReturnValue(false);
});

describe('#1330 KK2 kısa web haritası: sayfa payı kırpılırken işaretçinin alt payı korunur', () => {
  it('390 × 450, yarım sayfa: fitBounds alt payı = 59 + sayfa (kırpma yok)', () => {
    expect(EKRAN.yukseklik - GUN.ust - YARIM_SAYFA).toBeGreaterThanOrEqual(GUN_SIGDIRMA_ALT + EN_AZ_SIGDIRMA_ALANI);
    render(<Harita merkez={OTEL} zoom={13} sigdir={GUN} altBosluk={YARIM_SAYFA} />);
    const [, pay] = mockHarita.fitBounds.mock.calls[0] as [unknown, Record<string, number>];
    expect(pay.bottom).toBe(GUN_SIGDIRMA_ALT + YARIM_SAYFA);
    expect(pay.top).toBe(GUN.ust);
  });

  it('390 × 450, yarım sayfa ("Hareketi azalt"): en alttaki işaretçi (ad + puan) sayfanın üstünde, üstteki başlığın altında', () => {
    azaltMi.mockReturnValue(true);
    render(<Harita merkez={OTEL} zoom={13} sigdir={GUN} altBosluk={YARIM_SAYFA} />);
    const { center, zoom } = mockHarita.moveCamera.mock.calls[0][0] as { center: Konum; zoom: number };
    const ys = GUN.noktalar.map((n) => ekranda(n, center, zoom).y);
    expect(Math.max(...ys) + DURAK_PIN_ALT_TASMA).toBeLessThanOrEqual(SAYFA_UST + 0.5);
    expect(Math.min(...ys) - DURAK_PIN_UST_TASMA).toBeGreaterThanOrEqual(BASLIK - 0.5);
  });

  it('kırpma yalnız sayfa payından: alt pay (59) hiç kırpılmaz; yer varken noktalara en az 80 px kalır', () => {
    const ust = GUN.ust;
    // Yer var: sayfa payı tam.
    expect(altSigdirmaPayi(450, ust, GUN_SIGDIRMA_ALT, YARIM_SAYFA)).toBe(GUN_SIGDIRMA_ALT + YARIM_SAYFA);
    // Sayfa payı yeri aşıyor: başlığın altında 59 + 80 kalana kadar kırpılır; noktalara tam 80 px.
    const kisa = 380;
    const pay = altSigdirmaPayi(kisa, ust, GUN_SIGDIRMA_ALT, YARIM_SAYFA);
    expect(pay).toBeLessThan(GUN_SIGDIRMA_ALT + YARIM_SAYFA);
    expect(kisa - ust - pay).toBe(EN_AZ_SIGDIRMA_ALANI);
    // Çok kısa harita: sayfa payı sıfırlanır ama işaretçinin alt payı kalır.
    expect(altSigdirmaPayi(150, ust, GUN_SIGDIRMA_ALT, YARIM_SAYFA)).toBe(GUN_SIGDIRMA_ALT);
    // Ölçü yoksa kırpma yok; NaN / sonsuz sayfa payı 0.
    expect(altSigdirmaPayi(0, ust, GUN_SIGDIRMA_ALT, YARIM_SAYFA)).toBe(GUN_SIGDIRMA_ALT + YARIM_SAYFA);
    expect(altSigdirmaPayi(450, ust, GUN_SIGDIRMA_ALT, Number.NaN)).toBe(GUN_SIGDIRMA_ALT);
    expect(altSigdirmaPayi(450, ust, GUN_SIGDIRMA_ALT, Infinity)).toBe(GUN_SIGDIRMA_ALT);
  });

  it('kısa harita (380) web bileşeninde de: fitBounds alt payı 59\'un altına inmez, noktalara 80 px', () => {
    mockKap.clientHeight = 380;
    render(<Harita merkez={OTEL} zoom={13} sigdir={GUN} altBosluk={YARIM_SAYFA} />);
    const [, pay] = mockHarita.fitBounds.mock.calls[0] as [unknown, Record<string, number>];
    expect(pay.bottom).toBeGreaterThanOrEqual(GUN_SIGDIRMA_ALT);
    expect(380 - pay.top - pay.bottom).toBe(EN_AZ_SIGDIRMA_ALANI);
  });
});
