// #997 KK2: Plan haritasının gün hapı (native). Hap bitmap'inin imzası ekrandaki x'i içermez: kaydırma (bölge olayı)
// `tracksViewChanges`'i yeniden açmaz; x yalnız hap çapasını (yerel özellik) değiştirir. Üçgen ayrı işaretçi, çapası nokta.
// Hap konumu doğru kalır: ortada hap noktanın üstünde ortalı, kenarda 8 px içeride; üçgen hep noktanın üstünde.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';
import { Dimensions } from 'react-native';
import type { ReactTestInstance } from 'react-test-renderer';

import { bolgeHesapla } from '../geo';
import { GunHapiUcgeni } from '../GunHapi';
import { HAP_KENAR_PX, gunHapiImzasi, hapYerlesimi, noktaEkranX } from '../hap';
import { Harita } from '../Harita.native';
import type { GunHapi } from '../tipler';

jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('../pinOnYukleme', () => ({ usePinGorselleri: () => true }));
type Bolge = { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number };
type IsaretciP = { zIndex?: number; tracksViewChanges?: boolean; anchor?: { x: number; y: number }; children?: unknown };
const mockHarita: { son: { onRegionChangeComplete?: (b: Bolge) => void } } = { son: {} };
/** Her işaretçi çiziminin prop'ları (zIndex 60 = hap, 61 = üçgen). */
const mockCizimler: IsaretciP[] = [];
jest.mock('react-native-maps', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const MapView = (p: { children?: unknown }) => {
    mockHarita.son = p as never;
    return <View>{p.children as never}</View>;
  };
  const Marker = (p: IsaretciP) => {
    mockCizimler.push(p);
    return <View>{p.children as never}</View>;
  };
  const Bos = () => null;
  return { __esModule: true, default: MapView, Marker, Circle: Bos, Polyline: Bos, PROVIDER_GOOGLE: 'google' };
});

const NOKTA = { lat: 40.7, lng: 31.6 };
const HAP: GunHapi = { pinId: 'g2:1', konum: NOKTA, renk: '#2f6fd6', metin: 'Cum 16 · Odunpazarı Evleri', dugme: 'Güne git' };
const HAP_GENISLIGI = 180;
const DELTA = 0.05;
const W = Dimensions.get('window').width;

const hapCizimleri = () => mockCizimler.filter((p) => p.zIndex === 60);
const ucgenCizimleri = () => mockCizimler.filter((p) => p.zIndex === 61);
const sonHap = () => hapCizimleri().at(-1)!;
const sonUcgen = () => ucgenCizimleri().at(-1)!;

/** Noktayı ekranda `x`'e getiren bölge (merkez boylamı kaydırılır; zoom aynı). */
function noktaXte(x: number): Bolge {
  return { latitude: NOKTA.lat, longitude: NOKTA.lng - ((x - W / 2) * DELTA) / W, latitudeDelta: DELTA, longitudeDelta: DELTA };
}
function kaydir(b: Bolge) {
  act(() => mockHarita.son.onRegionChangeComplete?.(b));
}
/** Hap görünümünü ölçer (GunHapiIcerigi'nin onLayout'u). */
function olc(genislik: number) {
  let n: ReactTestInstance | null = screen.getByText(HAP.metin);
  while (n && typeof n.props.onLayout !== 'function') n = n.parent;
  act(() => n!.props.onLayout({ nativeEvent: { layout: { width: genislik, height: 30, x: 0, y: 0 } } }));
}
/** Hapın ekrandaki sol kenarı: çapa (px) noktanın x'inde. */
const hapSolu = (x: number) => x - sonHap().anchor!.x * HAP_GENISLIGI;

function kur(hap: GunHapi = HAP) {
  const r = render(<Harita merkez={NOKTA} zoom={13} hap={hap} />);
  kaydir(noktaXte(W / 2));
  olc(HAP_GENISLIGI);
  act(() => {
    jest.advanceTimersByTime(400);
  });
  return r;
}

beforeEach(() => {
  jest.useFakeTimers();
  mockCizimler.length = 0;
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('#997 KK2 gün hapı imzası ekrandaki x\'i içermez', () => {
  it('imza yalnız görünüm: metin, düğme, renk, genişlik', () => {
    expect(gunHapiImzasi(HAP, 180)).toBe(gunHapiImzasi({ ...HAP, konum: { lat: 41, lng: 29 } }, 180));
    expect(gunHapiImzasi(HAP, 180)).not.toBe(gunHapiImzasi(HAP, 181));
    expect(gunHapiImzasi(HAP, 180)).not.toBe(gunHapiImzasi({ ...HAP, metin: 'Cmt 17 · Sazova' }, 180));
    expect(gunHapiImzasi(HAP, 180)).not.toBe(gunHapiImzasi({ ...HAP, renk: '#000' }, 180));
  });

  it('ölçüm sonrası bitmap yakalanır; kaydırmada (ortadan kenarlara) hap ve üçgen izlemesi yeniden açılmaz', () => {
    kur();
    expect(sonHap().tracksViewChanges).toBe(false);
    expect(sonUcgen().tracksViewChanges).toBe(false);
    const once = mockCizimler.length;
    for (const x of [W / 2, 60, 20, W - 60, W - 20, W / 3, W / 2]) {
      kaydir(noktaXte(x));
      expect(sonHap().tracksViewChanges).toBe(false);
      expect(sonUcgen().tracksViewChanges).toBe(false);
    }
    // Kaydırma süresince hiç izleme açılmadı (zamanlayıcı ilerlemeden de).
    expect(mockCizimler.slice(once).some((p) => p.tracksViewChanges)).toBe(false);
  });

  it('hap konumu doğru: ortada noktanın üstünde ortalı, kenarda 8 px içeride; çapa hapYerlesimi\'nin üçgen yeri', () => {
    kur();
    for (const x of [W / 2, 60, W - 60, W / 3]) {
      const b = noktaXte(x);
      kaydir(b);
      const bolge = bolgeHesapla({ lat: b.latitude, lng: b.longitude }, b.latitudeDelta, b.longitudeDelta);
      const ekranX = noktaEkranX(NOKTA, bolge, W);
      expect(ekranX).toBeCloseTo(x, 6);
      const { sol, uc } = hapYerlesimi(ekranX, W, HAP_GENISLIGI);
      expect(sonHap().anchor).toEqual({ x: uc / HAP_GENISLIGI, y: 1 });
      expect(hapSolu(ekranX)).toBeCloseTo(sol, 6);
    }
    kaydir(noktaXte(W / 2));
    expect(sonHap().anchor!.x).toBeCloseTo(0.5, 6);
    kaydir(noktaXte(60));
    expect(hapSolu(60)).toBeCloseTo(HAP_KENAR_PX, 6);
    kaydir(noktaXte(W - 60));
    expect(hapSolu(W - 60) + HAP_GENISLIGI).toBeCloseTo(W - HAP_KENAR_PX, 6);
  });

  it('üçgen ayrı işaretçi: çapası nokta (alt orta), hapla aynı konumda; hap bitmap\'inde üçgen yok', () => {
    kur();
    for (const x of [W / 2, 60, W - 60]) {
      kaydir(noktaXte(x));
      expect(sonUcgen().anchor).toEqual({ x: 0.5, y: 1 });
    }
    // Hap ve üçgen aynı koordinatta (nokta).
    const hapK = (sonHap() as { coordinate?: unknown }).coordinate;
    expect((sonUcgen() as { coordinate?: unknown }).coordinate).toEqual(hapK);
    expect(hapK).toEqual({ latitude: NOKTA.lat, longitude: NOKTA.lng });
    // Üçgen ekran okuyucuda gizli (süs); işaretçi dokunulabilir kalır (tappable kapatılmaz).
    const { toJSON } = render(<GunHapiUcgeni />);
    expect(toJSON()).toMatchObject({ props: { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } });
    expect((sonUcgen() as { tappable?: boolean }).tappable).toBeUndefined();
    // Hap içeriğine üçgen yeri verilmez (GunHapiIcerigi `uc`suz → üçgensiz).
    expect((sonHap().children as { props: { uc?: number } }).props.uc).toBeUndefined();
  });

  it('görünüm değişince (metin) bitmap yine yeniden alınır: izleme açılır, 350 ms sonra kapanır', () => {
    const r = kur();
    const yeni = { ...HAP, metin: 'Cmt 17 · Sazova Parkı' };
    r.rerender(<Harita merkez={NOKTA} zoom={13} hap={yeni} />);
    expect(sonHap().tracksViewChanges).toBe(true);
    act(() => {
      jest.advanceTimersByTime(400);
    });
    expect(sonHap().tracksViewChanges).toBe(false);
    expect(sonUcgen().tracksViewChanges).toBe(false);
  });
});
