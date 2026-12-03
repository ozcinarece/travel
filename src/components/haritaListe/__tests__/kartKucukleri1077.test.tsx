// #1077 (#1074 incelemesinin küçükleri; UX önerileri kanvası r50 `Harita_v39_Kart`, yeni görsel yok): KK1 kart açılırken
// yükseklik bu kartın tahmininden başlar (fotoğraflı / fotoğrafsız, `tam-yer` önbelleğinden; yeni istek yok), KK2 fotoğraf
// sorgusu duraklar / durur / hata verirse 72 pt gri iskelet kalmaz. Gerçek `HaritaListe`; harita taklit (alt dolguyu kaydeder).
// Yer adları ve konumlar uydurmadır (Google verisi yok).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { KART_NEDEN_PAYI, KART_TAHMINI, kartTahmini } from '@/components/haritaListe/UcYukseklikliSayfa';
import { baglantiyiIzle, baglantiyiSifirla, cevrimdisiMi } from '@/lib/baglanti';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
type Sorgu = { data?: unknown; isError?: boolean; fetchStatus?: string; failureCount?: number };
const mockTamYer = jest.fn((..._a: unknown[]): Sorgu => ({ data: undefined }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: (...a: unknown[]) => mockTamYer(...a) }));
type HaritaP = { altBosluk?: number; onPinBas?: (id: string) => void };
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

function kur(istemci?: QueryClient) {
  const ekran = (
    <HaritaListe
      testID="kap"
      yerler={YERLER}
      kategoriler={null}
      ipucuAnahtari="test1077"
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
    />
  );
  const r = render(istemci ? <QueryClientProvider client={istemci}>{ekran}</QueryClientProvider> : ekran);
  act(() => {
    r.getByTestId('kap').props.onLayout({ nativeEvent: { layout: { width: 390, height: 760, x: 0, y: 0 } } });
  });
  return r;
}
/** Alt sayfanın görünen yüksekliği (alan 760 − üst kenarı). */
const sayfaBoyu = () => 760 - (StyleSheet.flatten(screen.getByTestId('v33-sayfa').props.style) as { transform: { translateY: number }[] }).transform[0].translateY;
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
  act(() => baglantiyiSifirla());
});

/**
 * Uygulamadaki gibi çevrimdışı ol: `onlineManager` bağlı değil (RN'de hep çevrimiçi), bağlantı `baglanti.ts`'te bir sorgunun ağ
 * hatasından çıkarılır. Dönen fonksiyon izlemeyi bırakır.
 */
async function cevrimdisiOl(istemci: QueryClient) {
  const birak = baglantiyiIzle(istemci);
  await istemci.prefetchQuery({ queryKey: ['profil'], queryFn: () => Promise.reject(new TypeError('Network request failed')) });
  expect(cevrimdisiMi()).toBe(true);
  return birak;
}

describe('#1077 KK1: kart ilk karede sıçramaz', () => {
  it('iki tahmin (kanvas `Harita_v39_Kart` ölçülerinden): fotoğraflı 233 (öğeler 221 + 12 alt dolgu), fotoğrafsız 201; neden yoksa 48 pt kısa', () => {
    expect(KART_TAHMINI).toEqual({ fotolu: 233, fotosuz: 201 });
    // 8 + 5 + 12 + 72 + (10 + 14 − 4) + (10 + 2 × 19) + 10 + 46 + 12
    expect(8 + 5 + 12 + 72 + (10 + 14 - 4) + (10 + 2 * 19) + 10 + 46 + 12).toBe(KART_TAHMINI.fotolu);
    // Fotoğrafsız: bilgi sütunu ~60 (ad 22 + 2 + 16 + 2 + 16), atıf satırı yok.
    expect(8 + 5 + 12 + 60 + (10 + 2 * 19) + 10 + 46 + 12).toBe(KART_TAHMINI.fotosuz);
    expect(Math.abs(KART_TAHMINI.fotosuz - 200)).toBeLessThanOrEqual(5);
    expect(KART_NEDEN_PAYI).toBe(10 + 2 * 19);
    expect(kartTahmini({ foto: true, neden: true })).toBe(233);
    expect(kartTahmini({ foto: true, neden: false })).toBe(185);
    expect(kartTahmini({ foto: false, neden: true })).toBe(201);
    expect(kartTahmini({ foto: false, neden: false })).toBe(153);
  });

  it('kart açılınca yükseklik bu kartın tahmininden başlar (önceki kartın ölçüsünden değil), ölçü gelince bir kez ölçüye oturur', () => {
    kur();
    pinBas('o:p1');
    // Önbellek yok: fotoğraf yükleniyor (72 pt iskelet) → fotoğraflı; neden yok.
    expect(mockHarita.son.altBosluk).toBe(kartTahmini({ foto: true, neden: false }));
    expect(sayfaBoyu()).toBe(kartTahmini({ foto: true, neden: false }));
    olc(186);
    expect(mockHarita.son.altBosluk).toBe(186);
    expect(sayfaBoyu()).toBe(186);
    fireEvent.press(screen.getByTestId('v33-kart-kapat'));
    expect(screen.queryByTestId('v33-kart')).toBeNull();
    // İkinci kart (nedenli): önceki ölçü (186) değil, kendi tahmini — kart açılırken büyüme yok.
    pinBas('o:p2');
    expect(mockHarita.son.altBosluk).toBe(kartTahmini({ foto: true, neden: true }));
    expect(sayfaBoyu()).toBe(kartTahmini({ foto: true, neden: true }));
  });

  it('`tam-yer` önbelleğinde fotoğrafı olmayan yer fotoğrafsız tahminle açılır (yeni istek yok, yalnız önbellek)', () => {
    const istemci = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    istemci.setQueryData(['tam-yer', 'p2', TZ], { place_id: 'p2', foto_uri: null });
    istemci.setQueryData(['tam-yer', 'p1', TZ], { place_id: 'p1', foto_uri: 'https://ornek.invalid/foto.jpg' });
    const getir = jest.spyOn(istemci, 'fetchQuery');
    kur(istemci);
    pinBas('o:p2');
    expect(mockHarita.son.altBosluk).toBe(kartTahmini({ foto: false, neden: true }));
    fireEvent.press(screen.getByTestId('v33-kart-kapat'));
    pinBas('o:p1');
    expect(mockHarita.son.altBosluk).toBe(kartTahmini({ foto: true, neden: false }));
    expect(getir).not.toHaveBeenCalled();
    istemci.clear();
  });

  it('`tam-yer` sorgusu hatadaysa fotoğrafsız tahmin (KK2 iskeleti o karede kapatır; 233 → 201 küçülme yok)', async () => {
    const istemci = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await istemci.prefetchQuery({ queryKey: ['tam-yer', 'p2', TZ], queryFn: () => Promise.reject(new Error('ağ')) });
    expect(istemci.getQueryState(['tam-yer', 'p2', TZ])?.status).toBe('error');
    mockTamYer.mockImplementation(() => ({ data: undefined, isError: true, fetchStatus: 'idle', failureCount: 1 }));
    kur(istemci);
    pinBas('o:p2');
    expect(mockHarita.son.altBosluk).toBe(kartTahmini({ foto: false, neden: true }));
    expect(sayfaBoyu()).toBe(kartTahmini({ foto: false, neden: true }));
    expect(screen.queryByTestId('v39-kart-foto-iskelet')).toBeNull();
    istemci.clear();
  });

  it('`baglanti` çevrimdışıyken (önbellekte veri yok) kart ilk karede fotoğrafsız (201) açılır, gri kutu hiç yok; çevrimiçi olunca yine fotoğraflı', async () => {
    const istemci = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const birak = await cevrimdisiOl(istemci);
    try {
      // RN'de `onlineManager` hep çevrimiçi: sorgu duraklamaz, ağa gider (`fetching`) ve düşer — kart o sırada açılır.
      mockTamYer.mockImplementation(() => ({ data: undefined, isError: false, fetchStatus: 'fetching', failureCount: 0 }));
      kur(istemci);
      pinBas('o:p2');
      expect(mockHarita.son.altBosluk).toBe(201);
      expect(sayfaBoyu()).toBe(201);
      expect(screen.queryByTestId('v39-kart-foto-iskelet')).toBeNull();
      expect(screen.queryByTestId('v39-kart-foto')).toBeNull();
      fireEvent.press(screen.getByTestId('v33-kart-kapat'));
    } finally {
      birak();
    }
    act(() => baglantiyiSifirla());
    pinBas('o:p2');
    expect(mockHarita.son.altBosluk).toBe(kartTahmini({ foto: true, neden: true }));
    expect(screen.getByTestId('v39-kart-foto-iskelet')).toBeTruthy();
    istemci.clear();
  });
});

describe('#1077 KK2: fotoğraf sorgusu duraklar ya da hata verirse gri iskelet kalmaz', () => {
  const iskelet = () => screen.queryByTestId('v39-kart-foto-iskelet');
  const fotoYeri = () => screen.queryByTestId('v39-kart-foto');

  it('sorgu sürerken (ilk deneme) 72 pt gri kutu', () => {
    kur();
    pinBas('o:p1');
    expect(iskelet()).toBeTruthy();
  });

  it('ilk deneme düştü, yeniden deneniyor: kutu kalır (ikinci deneme fotoğrafı getirirse kart büyümez)', () => {
    mockTamYer.mockImplementation(() => ({ data: undefined, isError: false, fetchStatus: 'fetching', failureCount: 1 }));
    kur();
    pinBas('o:p1');
    expect(iskelet()).toBeTruthy();
  });

  it.each([
    ['hata verdi', { data: undefined, isError: true, fetchStatus: 'idle', failureCount: 1 }],
    ['duraklatıldı (çevrimdışı)', { data: undefined, isError: false, fetchStatus: 'paused', failureCount: 0 }],
    ['durdu (istek iptal, sonuç yok)', { data: undefined, isError: false, fetchStatus: 'idle', failureCount: 0 }],
  ])('%s: fotoğraf yeri kapanır (fotoğraf yokken nasılsa öyle)', (_ad, sorgu) => {
    mockTamYer.mockImplementation(() => sorgu);
    kur();
    pinBas('o:p1');
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Kökez Çarşısı');
    expect(iskelet()).toBeNull();
    expect(fotoYeri()).toBeNull();
    expect(screen.queryByTestId('v39-kart-foto-atif')).toBeNull();
  });
});
