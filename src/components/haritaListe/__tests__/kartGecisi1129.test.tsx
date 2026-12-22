// #1129 KK5–KK6 (#1124 KK4, #1126; yeni görsel yok): kart açıkken başka bir pine geçince sayfa yüksekliği ve haritanın alt
// dolgusu (pine kaydırmanın görünür alanı) yeni kartın tahmininden başlar; önceki kartın ölçüsünde kalmaz. Ölçü gelince o.
// Gerçek `HaritaListe` ve `UcYukseklikliSayfa`; harita taklit (alt dolguyu kaydeder).
// Yer adları ve konumlar uydurmadır (Google verisi yok).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { kartTahmini } from '@/components/haritaListe/UcYukseklikliSayfa';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
type Sorgu = { data?: unknown; isError?: boolean; fetchStatus?: string; failureCount?: number };
const mockTamYer = jest.fn((..._a: unknown[]): Sorgu => ({ data: undefined }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: (...a: unknown[]) => mockTamYer(...a) }));
type HaritaP = { altBosluk?: number; onPinBas?: (id: string) => void; odak?: { sayac?: number } | null; onBolgeDegisti?: (b: { merkez: { lat: number; lng: number }; yaricapM: number; latDelta: number; lngDelta: number; zoom: number }) => void; onYerBas?: (id: string, dokunus?: { ad: string | null; konum: { lat: number; lng: number } | null }) => void };
const mockHarita: { son: HaritaP } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaP) => {
    mockHarita.son = p;
    return null;
  },
}));

const TZ = 'Europe/Istanbul';
const OTEL = { lat: 40.735, lng: 31.607 };
const yer = (no: number, ad: string, lat: number, lng: number, neden: string | null): HaritaListeYeri => ({
  place_id: `p${no}`,
  ad,
  no,
  lat,
  lng,
  ilce: 'Merkez',
  kategori: 'carsi',
  kategoriAdi: 'Çarşı',
  neden,
});
const YERLER = [yer(1, 'Kökez Çarşısı', 40.742, 31.611, null), yer(2, 'Saat Kulesi', 40.733, 31.605, 'Şehrin ortasında, akşam ışıklı.')];

function kur(istemci?: QueryClient, o: { google?: boolean; en?: number; boy?: number } = {}) {
  const { en = 390, boy = 760 } = o;
  ALAN = boy;
  const ekran = (
    <HaritaListe
      testID="kap"
      yerler={YERLER}
      kategoriler={null}
      ipucuAnahtari="test1129"
      kategori={null as never}
      onKategori={() => undefined}
      ilAdi="Bolu"
      otel={OTEL}
      merkez={OTEL}
      ilkMerkez={OTEL}
      ilkZoom={11}
      tz={TZ}
      listede={() => false}
      onDegistir={() => undefined}
      onAc={() => undefined}
      haritadan={o.google ? { onEkle: jest.fn(), onCikar: jest.fn(), onAc: jest.fn(), onHata: jest.fn() } : undefined}
    />
  );
  const r = render(istemci ? <QueryClientProvider client={istemci}>{ekran}</QueryClientProvider> : ekran);
  act(() => {
    r.getByTestId('kap').props.onLayout({ nativeEvent: { layout: { width: en, height: boy, x: 0, y: 0 } } });
  });
  return r;
}
let ALAN = 760;
/** Alt sayfanın görünen yüksekliği (alan − üst kenarı). */
const sayfaBoyu = () => ALAN - (StyleSheet.flatten(screen.getByTestId('v33-sayfa').props.style) as { transform: { translateY: number }[] }).transform[0].translateY;
const pinBas = (id: string) => act(() => mockHarita.son.onPinBas?.(id));
const olc = (h: number) =>
  act(() => {
    screen.getByTestId('v33-kart').props.onLayout({ nativeEvent: { layout: { width: 390, height: h, x: 0, y: 0 } } });
  });

beforeEach(() => {
  mockTamYer.mockImplementation(() => ({ data: undefined, fetchStatus: 'fetching', failureCount: 0 }));
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('#1129 KK5–KK6: açık karttan başka pine geçiş', () => {
  it('kısa (fotoğrafsız, nedensiz) karttan fotoğraflı nedenli karta: dolgu ve sayfa ilk karede yeni kartın tahmini, ölçü gelince ölçü', () => {
    const istemci = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    istemci.setQueryData(['tam-yer', 'p1', TZ], { place_id: 'p1', foto_uri: null });
    kur(istemci);
    pinBas('o:p1');
    const kisa = kartTahmini({ foto: false, neden: false });
    expect(mockHarita.son.altBosluk).toBe(kisa);
    olc(150);
    expect(mockHarita.son.altBosluk).toBe(150);
    expect(sayfaBoyu()).toBe(150);
    // Kart kapanmadan ikinci pine: önceki ölçü (150) değil, yeni kartın tahmini (iPhone SE'de pin kartın altında kalmasın).
    pinBas('o:p2');
    expect(screen.getByTestId('v33-kart')).toBeTruthy();
    const uzun = kartTahmini({ foto: true, neden: true });
    expect(mockHarita.son.altBosluk).toBe(uzun);
    expect(sayfaBoyu()).toBe(uzun);
    olc(240);
    expect(mockHarita.son.altBosluk).toBe(240);
    expect(sayfaBoyu()).toBe(240);
    istemci.clear();
  });

  it('KK5 iPhone SE (375 × 667): pine kaydırma isteği yeni dolguyla aynı çizimde gelir', () => {
    const istemci = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    istemci.setQueryData(['tam-yer', 'p1', TZ], { place_id: 'p1', foto_uri: null });
    kur(istemci, { en: 375, boy: 667 });
    pinBas('o:p1');
    olc(150);
    const onceki = mockHarita.son.odak?.sayac;
    pinBas('o:p2');
    // Kamera isteği yeni (sayaç arttı) ve harita aynı çizimde yeni kartın tahminini alt dolgu olarak görür.
    expect(mockHarita.son.odak?.sayac).not.toBe(onceki);
    expect(mockHarita.son.altBosluk).toBe(kartTahmini({ foto: true, neden: true }));
    istemci.clear();
  });

  it('aynı boydaki kartlar arasında geçişte kart görünümü yeniden kurulur (ölçü yeniden gelir, sayfa tahminde takılmaz)', () => {
    kur();
    pinBas('o:p1');
    const ilk = screen.getByTestId('v33-kart');
    pinBas('o:p2');
    expect(screen.getByTestId('v33-kart')).not.toBe(ilk);
    // Aynı pine yeniden dokunmak görünümü yeniden kurmaz.
    const ikinci = screen.getByTestId('v33-kart');
    pinBas('o:p2');
    expect(screen.getByTestId('v33-kart')).toBe(ikinci);
  });
});

describe('#1129 KK6: Google yerinin bekleyen kartından cevaba', () => {
  const DOKUNUS_ID = 'test-dokunus-1';
  const GOOGLE = { place_id: 'test-google-1', ad: 'Örnek Müze', lat: 40.738, lng: 31.605, primary_type: 'museum', puan: null, puan_sayisi: null, acik: null, kapanis: null, acilis: null, saatler: [], bugun: null, adres: null, ozet: null, foto_uri: null, fotolar: [], google_maps_uri: null };
  const DOKUNUS = { ad: 'Örnek Park', konum: { lat: 40.7381, lng: 31.6052 } };

  it('cevap başka `place_id` ile gelse de aynı kart: ölçü korunur, görünüm yeniden kurulmaz', () => {
    let hazir = false;
    mockTamYer.mockImplementation((id) => ({ data: id === DOKUNUS_ID && hazir ? GOOGLE : undefined, fetchStatus: hazir ? 'idle' : 'fetching', failureCount: 0 }));
    kur(undefined, { google: true });
    act(() => mockHarita.son.onYerBas?.(DOKUNUS_ID, DOKUNUS));
    const bekleyen = screen.getByTestId('v33-kart');
    olc(190);
    expect(mockHarita.son.altBosluk).toBe(190);
    hazir = true;
    // Yeniden çizim: harita bölgesi bildirilir (cevap sorgudan gelir).
    act(() => mockHarita.son.onBolgeDegisti?.({ merkez: OTEL, yaricapM: 300, latDelta: 0.006, lngDelta: 0.0084, zoom: 16 }));
    expect(screen.getByText('Örnek Müze')).toBeTruthy();
    expect(screen.getByTestId('v33-kart')).toBe(bekleyen);
    expect(mockHarita.son.altBosluk).toBe(190);
    expect(sayfaBoyu()).toBe(190);
  });
});

describe('#1129 KK6: aynı pin ve uzundan kısaya', () => {
  it('aynı pine yeniden dokunmak ölçüyü bozmaz (tahmine geri dönmez)', () => {
    kur();
    pinBas('o:p2');
    olc(228);
    pinBas('o:p2');
    expect(mockHarita.son.altBosluk).toBe(228);
    expect(sayfaBoyu()).toBe(228);
  });

  it('uzun karttan kısa karta geçişte de yeni tahmin (önceki büyük ölçüde kalmaz)', () => {
    const istemci = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    istemci.setQueryData(['tam-yer', 'p1', TZ], { place_id: 'p1', foto_uri: null });
    kur(istemci);
    pinBas('o:p2');
    olc(240);
    pinBas('o:p1');
    expect(mockHarita.son.altBosluk).toBe(kartTahmini({ foto: false, neden: false }));
    expect(sayfaBoyu()).toBe(kartTahmini({ foto: false, neden: false }));
    istemci.clear();
  });
});
