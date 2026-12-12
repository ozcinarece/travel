// #1486 KK4 (#1484 incelemesi): `Harita.native` sistem yazı büyütmesini (`useWindowDimensions().fontScale`) etiket çakışma
// hesabına (`gizliEtiketler`) verir. Ekran düzeyi: aynı pinler ve bölge, yalnız `fontScale` değişir; 1,0'da sığan rota hapı
// 1,3'te büyüyen bölge adına biner ve çizilmez. Bağlantı (`ekran.fontScale`) silinirse bu test düşer. Konumlar uydurmadır
// (#1479 KK3 testindeki geometri: 1 derece = 10 000 px, doğrusal).
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';

import { HAP_GLIF_MERKEZ_PX, v40BolgeAdGenisligi } from '../geo';
import { Harita } from '../Harita.native';
import type { HaritaBolgesi, HaritaPini } from '../tipler';

jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('../pinOnYukleme', () => ({ usePinGorselleri: () => true }));
/** Ekranın sistem yazı büyütmesi; her test kendi değerini yazar. */
const mockYazi = { fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockYazi.fontScale }) }));
// MapView çocuklarını çizer; her işaretçi boylamıyla (`isaretci-<lng>`) bulunur (bölge adı ve hap aynı enlemde).
jest.mock('react-native-maps', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const MapView = ({ children }: { children?: unknown }) => <View>{children as never}</View>;
  const Marker = ({ children, coordinate }: { children?: unknown; coordinate: { longitude: number } }) => <View testID={`isaretci-${coordinate.longitude}`}>{children as never}</View>;
  const Bos = () => null;
  return { __esModule: true, default: MapView, Marker, Circle: Bos, Polyline: Bos, PROVIDER_GOOGLE: 'google' };
});

const OLCEK = 10_000;
const EKRAN = { width: 390, height: 844 };
const BOLGE: HaritaBolgesi = { merkez: { lat: 0, lng: 0 }, yaricapM: 0, latDelta: EKRAN.height / OLCEK, lngDelta: EKRAN.width / OLCEK, zoom: 14 };
const AD = 'YEDİGÖLLER';
// Hap, adın 1,0 kutusunun sağ kenarından 2 px sonra başlar; 1,3 kutusunun içinde kalır.
const HAP_X1 = v40BolgeAdGenisligi(AD, 1) / 2 + 2;
const HAP_LNG = (HAP_X1 + HAP_GLIF_MERKEZ_PX) / OLCEK;
const PINLER: HaritaPini[] = [
  { id: 'ba', tur: 'v40', v40Bicim: 'bolgeAdi', konum: { lat: 0, lng: 0 }, renk: '#5F6368', hapMetin: AD },
  { id: 'rota', tur: 'etiket', etiket: '12 dk', konum: { lat: 0, lng: HAP_LNG }, renk: '#191F2E' },
];

function ciz(fontScale: number) {
  mockYazi.fontScale = fontScale;
  return render(<Harita merkez={BOLGE.merkez} zoom={14} ilkBolge={BOLGE} pinler={PINLER} />);
}

describe('#1486 KK4: ekranın fontScale\'i etiket çakışmasına girer (Harita.native)', () => {
  it('geometri: hap 1,0 kutusunun dışında, 1,3 kutusunun içinde başlar', () => {
    expect(HAP_X1).toBeLessThan(v40BolgeAdGenisligi(AD, 1.3) / 2);
  });

  it('fontScale 1,0: bölge adı ve rota hapı çizilir', () => {
    const e = ciz(1);
    expect(e.queryAllByTestId('isaretci-0').length).toBeGreaterThan(0);
    expect(e.queryAllByTestId(`isaretci-${HAP_LNG}`).length).toBeGreaterThan(0);
  });

  it('fontScale 1,3: büyüyen bölge adına binen rota hapı çizilmez, bölge adı kalır', () => {
    const e = ciz(1.3);
    expect(e.queryAllByTestId('isaretci-0').length).toBeGreaterThan(0);
    expect(e.queryAllByTestId(`isaretci-${HAP_LNG}`)).toHaveLength(0);
  });
});
