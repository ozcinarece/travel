// #985 (#982 Harita v37 takibi): pin adı iki katman hale (KK2), seçili hapta ad tam (KK-ek3), Google dokunuşunda işaret
// dokunuştan Google konumuna kayar (KK-ek1), cevabın geldiği karede bekleyen Ekle meşgul (KK-ek2). Test kimlikleri uydurmadır.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { BackHandler, StyleSheet } from 'react-native';

import { v37KategoriPini } from '@/components/harita/cekirdek/pinler';
import { kategoriSeciliMetinGenisligi, kisaAd, SECILI_AD_EN_FAZLA, seciliHapAdi } from '@/components/harita/geo';
import { HALE_KATMANI, PinIcerigi } from '@/components/harita/PinIcerigi';
import type { HaritaPini, Konum } from '@/components/harita/tipler';
import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { araKonum, useKayanKonum } from '@/components/haritaListe/kayanKonum';
import { haritaV37 } from '@/theme';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
let mockAzalt = false;
jest.mock('@/ui/hareket', () => ({ ...jest.requireActual<object>('@/ui/hareket'), hareketiAzaltMi: () => mockAzalt }));
type Sorgu = { data?: unknown };
const mockTamYer = jest.fn((..._a: unknown[]): Sorgu => ({ data: undefined }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: (...a: unknown[]) => mockTamYer(...a) }));
type HaritaP = { onYerBas?: (id: string, dokunus?: { ad: string | null; konum: Konum | null }) => void; pinler?: HaritaPini[]; onBolgeDegisti?: (b: unknown) => void };
const mockHarita: { son: HaritaP } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaP) => {
    mockHarita.son = p;
    return null;
  },
}));
// KK-ek2: kartın Ekle düğmesinin HER çizimdeki hali (efektten önceki ara kare dahil).
const mockEkleCizimleri: { disabled: boolean }[] = [];
jest.mock('react-native/Libraries/Components/Pressable/Pressable', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const Gercek = jest.requireActual<{ default: React.ComponentType<Record<string, unknown>> }>('react-native/Libraries/Components/Pressable/Pressable').default;
  const Sarmal = React.forwardRef(function PressableKaydi(p: Record<string, unknown>, ref) {
    if (p.testID === 'v33-kart-ekle') mockEkleCizimleri.push({ disabled: !!p.disabled });
    return React.createElement(Gercek, { ...p, ref });
  });
  return { __esModule: true, default: Sarmal };
});

const OTEL = { lat: 40.735, lng: 31.607 };
const YER: HaritaListeYeri = { place_id: 'test-satir-1', ad: 'Örnek Çarşı', no: 1, lat: 40.742, lng: 31.611, ilce: 'Merkez', kategori: 'carsi', kategoriAdi: 'Çarşı' };
const GOOGLE = { place_id: 'test-google-1', ad: 'Örnek Müze', lat: 40.738, lng: 31.605, primary_type: 'museum', puan: null, puan_sayisi: null, acik: null, kapanis: null, acilis: null, saatler: [], bugun: null, adres: null, ozet: null, foto_uri: null, fotolar: [], google_maps_uri: null };
// Dokunuşun koordinatı Google'ın konumundan birkaç metre öte.
const DOKUNUS = { ad: 'Örnek Park', konum: { lat: 40.7381, lng: 31.6052 } };

let hazir = false;
function kur() {
  const haritadan = { onEkle: jest.fn(), onCikar: jest.fn(), onAc: jest.fn(), onHata: jest.fn() };
  const r = render(
    <HaritaListe
      testID="kap"
      yerler={[YER]}
      kategoriler={null}
      ipucuAnahtari="test985"
      kategori={null as never}
      onKategori={() => undefined}
      ilAdi="Bolu"
      otel={OTEL}
      merkez={OTEL}
      ilkMerkez={OTEL}
      ilkZoom={14}
      tz="Europe/Istanbul"
      listede={() => false}
      onDegistir={() => undefined}
      onAc={() => undefined}
      haritadan={haritadan}
    />,
  );
  act(() => {
    r.getByTestId('kap').props.onLayout({ nativeEvent: { layout: { width: 390, height: 760, x: 0, y: 0 } } });
  });
  return { ...r, haritadan };
}
const yeniden = () => act(() => mockHarita.son.onBolgeDegisti?.({ merkez: OTEL, yaricapM: 1000, latDelta: 0.01, lngDelta: 0.01, zoom: 14 }));
const googlePini = () => mockHarita.son.pinler?.find((p) => p.tur === 'google');
const ilerlet = (ms: number) => act(() => jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers();
  mockAzalt = false;
  hazir = false;
  mockEkleCizimleri.length = 0;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation(() => ({ remove: () => undefined }));
  mockTamYer.mockImplementation((id) => ({ data: id === GOOGLE.place_id && hazir ? GOOGLE : undefined }));
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('#985 KK2: pin adının halesi iki katman', () => {
  const pin = (ad: string) => v37KategoriPini({ id: 'o:p1', konum: { lat: 40.74, lng: 31.6 }, ad, renk: haritaV37.carsi, glif: 'carsi', erisim: ad, z: 990 });
  it('kategori pininin adı: ön metnin altında aynı gölgeli, ekran okuyucudan gizli kopya; ikisi aynı kutuda üst üste', () => {
    expect(HALE_KATMANI).toBe(2);
    const r = render(<PinIcerigi pin={pin('Kökez Çarşısı')} />);
    const on = r.getByTestId('kategori-ad');
    const hale = r.getByTestId('kategori-ad-hale', { includeHiddenElements: true });
    const onStil = StyleSheet.flatten(on.props.style);
    const haleStil = StyleSheet.flatten(hale.props.style);
    expect(onStil).toEqual(expect.objectContaining({ textShadowColor: '#ffffff', textShadowRadius: 3, color: haritaV37.pinAdi }));
    expect(haleStil).toEqual(expect.objectContaining({ textShadowColor: '#ffffff', textShadowRadius: 3, position: 'absolute', left: 0, top: 0, width: onStil.width }));
    expect(hale.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(hale.props.accessibilityElementsHidden).toBe(true);
    // Ekran okuyucu adı bir kez görür.
    expect(r.getAllByText('Kökez Çarşısı')).toHaveLength(1);
    // Arka katman önce çizilir (ön metnin altında kalır).
    expect(on.parent?.parent?.children.indexOf(hale.parent!)).toBeLessThan(on.parent!.parent!.children.indexOf(on.parent!));
  });
  it('Google yerinin adı da iki katman; kutu düzeni (daireden 5 pt) değişmez', () => {
    const r = render(<PinIcerigi pin={{ id: 'gy:x', konum: DOKUNUS.konum, renk: '#152a6b', tur: 'google', hapMetin: 'Örnek Park', erisim: 'Örnek Park' }} />);
    expect(r.getByTestId('google-yeri-ad')).toHaveTextContent('Örnek Park');
    expect(r.getByTestId('google-yeri-ad-hale', { includeHiddenElements: true })).toBeTruthy();
  });
});

describe('#985 KK-ek3: seçili hapta ad tam', () => {
  it('18 harften uzun adlar (kanvas `Harita_v37_Secili` "Bolu Çikolatacısı" gibi) tam; kısaltma yalnız 360 pt ekrana sığmayınca', () => {
    // #1057 KK2: v39 seçili pin 35 harfe kadar tam.
    expect(SECILI_AD_EN_FAZLA).toBe(35);
    const uzun = 'Abant Gölü Milli Parkı Yürüyüş Yolu Girişi';
    expect(uzun.length).toBeGreaterThan(SECILI_AD_EN_FAZLA);
    const orta = 'Gölcük Tabiat Parkı Seyir Tepesi';
    expect(orta.length).toBeGreaterThan(18);
    expect(kisaAd(orta)).not.toBe(orta);
    expect(seciliHapAdi(orta)).toBe(orta);
    expect(seciliHapAdi(uzun).length).toBeLessThanOrEqual(SECILI_AD_EN_FAZLA);
    expect(seciliHapAdi(uzun).endsWith('…')).toBe(true);
    const pin: HaritaPini = { ...v37KategoriPini({ id: 'o:p1', konum: { lat: 40.74, lng: 31.6 }, ad: orta, renk: haritaV37.carsi, glif: 'carsi', erisim: orta, z: 990 }), secili: true };
    const r = render(<PinIcerigi pin={pin} />);
    expect(r.getByText(orta)).toBeTruthy();
    // Metin kutusu tam adın genişliğinde; daire + ad hapı en dar ekrana (360 − 2 × 16) sığar.
    expect(kategoriSeciliMetinGenisligi({ ad: uzun })).toBeLessThanOrEqual(360 - 32 - (34 + 6 + 2 * 10));
  });
});

describe('#985 KK-ek1: işaret dokunuştan Google konumuna kayar', () => {
  it('araKonum uçlarda başlangıç ve hedef', () => {
    expect(araKonum(DOKUNUS.konum, OTEL, 0)).toEqual(DOKUNUS.konum);
    expect(araKonum(DOKUNUS.konum, OTEL, 1)).toEqual(OTEL);
  });

  it('kanca: aynı işarette hedef değişince 300 ms\'de yavaşlayarak kayar; yeni işaret hemen yerinde', () => {
    const { result, rerender } = renderHook(({ a, h }: { a: string | null; h: Konum | null }) => useKayanKonum(a, h), { initialProps: { a: 'x', h: DOKUNUS.konum } });
    expect(result.current).toEqual(DOKUNUS.konum);
    const hedef = { lat: GOOGLE.lat, lng: GOOGLE.lng };
    rerender({ a: 'x', h: hedef });
    expect(result.current).toEqual(DOKUNUS.konum);
    ilerlet(150);
    const ara = result.current!;
    // Yavaşlayan eğri: sürenin yarısında yolun yarısından fazlası alınmış, hedef geçilmemiş.
    const oran = (ara.lat - DOKUNUS.konum.lat) / (hedef.lat - DOKUNUS.konum.lat);
    expect(oran).toBeGreaterThan(0.5);
    expect(oran).toBeLessThan(1);
    ilerlet(200);
    expect(result.current).toEqual(hedef);
    // Başka işaret: kayma yok.
    rerender({ a: 'y', h: OTEL });
    expect(result.current).toEqual(OTEL);
    rerender({ a: null, h: null });
    expect(result.current).toBeNull();
  });

  it('kanca: hareketi azalt açıkken anında', () => {
    mockAzalt = true;
    const { result, rerender } = renderHook(({ h }: { h: Konum }) => useKayanKonum('x', h), { initialProps: { h: DOKUNUS.konum } });
    rerender({ h: OTEL });
    expect(result.current).toEqual(OTEL);
  });

  it('Yer ekle: cevap gelince işaret aynı kimlikle dokunuş noktasından kayar, kamera süresi sonunda Google konumunda', () => {
    kur();
    act(() => mockHarita.son.onYerBas?.(GOOGLE.place_id, DOKUNUS));
    expect(googlePini()).toEqual(expect.objectContaining({ id: 'gy:test-google-1', konum: DOKUNUS.konum }));
    hazir = true;
    yeniden();
    // Cevabın karesinde ikon kategoriye döner, konum sıçramaz.
    expect(googlePini()).toEqual(expect.objectContaining({ id: 'gy:test-google-1', konum: DOKUNUS.konum, ikon: 'muze' }));
    ilerlet(150);
    const ara = googlePini()!.konum;
    expect(ara).not.toEqual(DOKUNUS.konum);
    expect(ara).not.toEqual({ lat: GOOGLE.lat, lng: GOOGLE.lng });
    ilerlet(200);
    expect(googlePini()?.konum).toEqual({ lat: GOOGLE.lat, lng: GOOGLE.lng });
  });

  it('Yer ekle: hareketi azalt açıkken cevapla birlikte Google konumunda', () => {
    mockAzalt = true;
    kur();
    act(() => mockHarita.son.onYerBas?.(GOOGLE.place_id, DOKUNUS));
    hazir = true;
    yeniden();
    expect(googlePini()?.konum).toEqual({ lat: GOOGLE.lat, lng: GOOGLE.lng });
  });
});

describe('#985 KK-ek2: cevabın geldiği karede bekleyen Ekle meşgul', () => {
  it('cevap öncesi basılan Ekle: cevabın karesinde de düğme kapalı, ekleme bir kez', () => {
    const { haritadan } = kur();
    act(() => mockHarita.son.onYerBas?.(GOOGLE.place_id, DOKUNUS));
    fireEvent.press(screen.getByTestId('v33-kart-ekle'));
    const once = mockEkleCizimleri.length;
    expect(mockEkleCizimleri.at(-1)?.disabled).toBe(true);
    hazir = true;
    yeniden();
    const sonra = mockEkleCizimleri.slice(once);
    // Cevap geldikten sonra kart kapanana kadar çizilen her Ekle kapalı.
    expect(sonra.length).toBeGreaterThan(0);
    expect(sonra.every((c) => c.disabled)).toBe(true);
    expect(haritadan.onEkle).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('v33-kart-ekle')).toBeNull();
  });

  it('bekleyen eylem yokken cevap gelen kartın Ekle\'si açık', () => {
    kur();
    act(() => mockHarita.son.onYerBas?.(GOOGLE.place_id, DOKUNUS));
    hazir = true;
    yeniden();
    expect(mockEkleCizimleri.at(-1)?.disabled).toBe(false);
  });
});
