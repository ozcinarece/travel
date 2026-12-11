// #1057 Harita v39 (UX önerileri kanvası r50 `Harita_v39_Kart`, not `nKur39`; Ece canlı, 3 Aralık 11:55): Yer ekle / sihirbaz
// haritası uçtan uca — gerçek `HaritaListe` + `HaritaCekirdegi` + `Harita.native`; yalnız yerel harita (react-native-maps)
// taklittir: işaretçilerin koordinatını ve çizim sayısını, kamera isteklerini kaydeder.
// KK1 (#1285 v40 ile değişti): çakışan yerler yerinde, adı sığmayan nokta; kaydırmada yeniden hesap ve titreme yok, yakınlaşınca
// adlar çıkar. KK2: seçili görünüm (#1285: kırmızı damla). KK3: dolu küçük kart. KK4: pine, Google yerine ve satıra ilk dokunuşta
// seçili görünüm ve kart AYNI commit'te; iOS'taki çift olay (`onPress` 'marker-press' + `onMarkerPress`) tek seçim; ayrılan
// pinlere gerçek konumları aynıyken bile ilk dokunuşta doğru pin. #965 yöntemi: `OLCUM=1 npx jest haritaV39_1057` dokunuş →
// seçili görünüm / kart commit süresini (React Profiler, jest; cihaz ölçümü değil) tablo olarak yazar.
// Yer adları, konumlar ve fotoğraf adresi uydurmadır (Google verisi yok).
import { afterAll, afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Profiler, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import * as WebBrowser from 'expo-web-browser';

import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { V40 } from '@/components/harita/geo';
import { NOKTA_KAYMA_SINIRI } from '@/features/yerler/haritaV40';
import { t } from '@/i18n';

jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(() => Promise.resolve({ type: 'opened' })) }));
jest.mock('@/lib/supabase', () => ({ supabase: { functions: { invoke: async () => ({ data: null, error: null }) } } }));
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/erisimOdagi', () => ({ erisimOdagi: () => undefined }));
jest.mock('@/components/harita/pinOnYukleme', () => ({ usePinGorselleri: () => true }));
type Sorgu = { data?: unknown; isError?: boolean; isFetching?: boolean; fetchStatus?: string };
const mockTamYer = jest.fn((..._a: unknown[]): Sorgu => ({ data: undefined }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: (...a: unknown[]) => mockTamYer(...a) }));

type Koordinat = { latitude: number; longitude: number };
type Olay = { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number };
type NativeP = {
  onRegionChangeComplete?: (b: Olay) => void;
  onMarkerPress?: (e: { nativeEvent: { coordinate: Koordinat } }) => void;
  onPress?: (e: { nativeEvent: { coordinate: Koordinat; action?: string } }) => void;
  onPoiClick?: (e: { nativeEvent: { placeId: string; name: string; coordinate: Koordinat } }) => void;
  onMapReady?: () => void;
};
const mockNative: { son: NativeP; kamera: { tur: string; arg: unknown }[]; isaretci: number } = { son: {}, kamera: [], isaretci: 0 };
function mockHaritaYaz(p: NativeP) {
  mockNative.son = p;
}
function mockKameraYaz(tur: string, arg: unknown) {
  mockNative.kamera.push({ tur, arg });
}
function mockIsaretciSay() {
  mockNative.isaretci += 1;
}
jest.mock('react-native-maps', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const react = jest.requireActual<typeof import('react')>('react');
  const MapView = react.forwardRef((p: NativeP & { children?: unknown }, ref) => {
    react.useImperativeHandle(ref, () => ({
      animateToRegion: (r: unknown) => mockKameraYaz('bolge', r),
      animateCamera: (c: unknown) => mockKameraYaz('kamera', c),
      fitToCoordinates: (c: unknown) => mockKameraYaz('sigdir', c),
      pointForCoordinate: async () => ({ x: 0, y: 0 }),
    }));
    mockHaritaYaz(p);
    return <View>{p.children as never}</View>;
  });
  const Marker = (p: { children?: unknown; accessibilityLabel?: string; coordinate: Koordinat; zIndex?: number }) => {
    mockIsaretciSay();
    return (
      <View testID="isaretci" accessibilityLabel={p.accessibilityLabel} {...({ koordinat: p.coordinate, z: p.zIndex } as object)}>
        {p.children as never}
      </View>
    );
  };
  const Bos = () => null;
  return { __esModule: true, default: MapView, Marker, Circle: Bos, Polyline: Bos, PROVIDER_GOOGLE: 'google' };
});

const MERKEZ = { lat: 40.735, lng: 31.607 };
/** Görünen bölge: 0,02° boylam (750 pt ekranda 1° ≈ 37 500 pt) — iki pin 0,0002° (≈ 7,5 pt) arayla çakışır. */
const DELTA = 0.02;
const yer = (n: number, ad: string, lat: number, lng: number, ek: Partial<HaritaListeYeri> = {}): HaritaListeYeri => ({
  place_id: `p${n}`,
  ad,
  no: n,
  lat,
  lng,
  ilce: 'Merkez',
  kategori: 'carsi',
  kategoriAdi: 'Çarşı',
  primary_type: 'tourist_attraction',
  neden: null,
  ...ek,
});
const KOKEZ = yer(1, 'Kökez Çarşısı', MERKEZ.lat, MERKEZ.lng, { neden: 'Bolu işi bakır ve yöresel ürünler tek sokakta.' });
const MENGEN = yer(2, 'Mengen Aşçısı', MERKEZ.lat, MERKEZ.lng + 0.0002, { kategori: 'yemek', kategoriAdi: 'Yemek', primary_type: 'restaurant' });
const UZAK = yer(3, 'Kubbealtı', MERKEZ.lat + 0.003, MERKEZ.lng + 0.004, { kategori: 'tarih', kategoriAdi: 'Tarih' });
/** Kalabalık: 6 yer ~2 pt arayla (yelpazeye sığmaz → bölge hapı). */
const KALABALIK = Array.from({ length: 6 }, (_, i) => yer(10 + i, `Çarşı Yeri ${i + 1}`, MERKEZ.lat - 0.004, MERKEZ.lng - 0.004 + i * 0.00005));
const YERLER = [KOKEZ, MENGEN, UZAK, ...KALABALIK];

const commitler = { n: 0, ms: 0 };
const olcum = (_id: string, _faz: string, ms: number) => {
  commitler.n += 1;
  commitler.ms += ms;
};
const tablo: Record<string, { commit: number; ms: number; isaretci: number }> = {};
afterAll(() => {
  if (process.env.OLCUM) process.stdout.write(`#1057 KK4 vekil ölçüm (jest, React Profiler; cihaz değil)\n${JSON.stringify(tablo, null, 1)}\n`);
});

function Sarmal({ yerler = YERLER, haritadan = null, children }: { yerler?: HaritaListeYeri[]; haritadan?: Parameters<typeof HaritaListe>[0]['haritadan']; children?: ReactNode }) {
  return (
    <Profiler id="hl" onRender={olcum}>
      <HaritaListe
        testID="kap"
        yerler={yerler}
        kategoriler={null}
        ipucuAnahtari="test1057"
        kategori={null}
        onKategori={() => undefined}
        ilAdi="Bolu"
        otel={MERKEZ}
        merkez={MERKEZ}
        ilkMerkez={MERKEZ}
        ilkZoom={14}
        tz="Europe/Istanbul"
        listede={LISTEDE}
        listeHazir
        onDegistir={ON_DEGISTIR}
        onAc={ON_AC}
        haritadan={haritadan}
      />
      {children}
    </Profiler>
  );
}
const LISTEDE = () => false;
const ON_DEGISTIR = jest.fn();
const ON_AC = jest.fn();

/** Harita bölgesi (Google `onRegionChangeComplete`); `delta` boylam ve enlem açıklığı. */
function bolge(delta = DELTA, merkez = MERKEZ) {
  act(() => mockNative.son.onRegionChangeComplete?.({ latitude: merkez.lat, longitude: merkez.lng, latitudeDelta: delta, longitudeDelta: delta }));
}
function kur(p: Parameters<typeof Sarmal>[0] = {}) {
  const r = render(<Sarmal {...p} />);
  act(() => {
    r.getByTestId('kap').props.onLayout({ nativeEvent: { layout: { width: 390, height: 760, x: 0, y: 0 } } });
    mockNative.son.onMapReady?.();
  });
  bolge();
  act(() => {
    jest.advanceTimersByTime(1000);
  });
  sifirla();
  return r;
}
function sifirla() {
  commitler.n = 0;
  commitler.ms = 0;
  mockNative.isaretci = 0;
  mockNative.kamera = [];
}
/** Ekran okuyucu adıyla işaretçi ve koordinatı. */
const isaretci = (ad: string | RegExp) => screen.getByLabelText(ad);
const koordinat = (ad: string | RegExp) => (isaretci(ad).props as { koordinat: Koordinat }).koordinat;
const kuyruklar = () => screen.queryAllByTestId('pin-kuyruk');
/** #1285: işaretçinin v40 biçimi (adlı pin ya da nokta). */
const bicimi = (ad: string) => (isaretci(ad).findAll((n) => n.props.testID === 'v40-nokta').length > 0 ? 'nokta' : isaretci(ad).findAll((n) => n.props.testID === 'v40-pin').length > 0 ? 'pin' : null);
const markerBas = (k: Koordinat) => act(() => mockNative.son.onMarkerPress?.({ nativeEvent: { coordinate: k } }));
const kaydet = (ad: string) => {
  tablo[ad] = { commit: commitler.n, ms: Math.round(commitler.ms * 10) / 10, isaretci: mockNative.isaretci };
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  mockTamYer.mockImplementation(() => ({ data: undefined }));
  ON_AC.mockClear();
  ON_DEGISTIR.mockClear();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// #1285 Harita v40: v39'un yana ayrışması, kuyrukları ve yığın hapı kalktı (kanvas r52 `Harita_v40_Genel`): çakışan yerler gerçek
// konumunun yakınında kalır (#1391: üst üste binen nokta #1291 sınırı içinde, ≤ 20 pt yana kayar); adı sığmayan 12 pt noktaya iner, hiçbir öneri gizlenmez. Kural testleri `haritaV40_1285`.
describe('#1057 KK1 → #1285 KK3 · KK4: çakışan pinler yerinin yakınında (kuyruk yok, nokta ≤ 20 pt kayar), adı sığmayan noktaya iner', () => {
  it('çakışan iki yer gerçek konumunun yakınında (kuyruk, yığın hapı yok); çakışmayan adlı pin', () => {
    kur();
    expect(koordinat('Kökez Çarşısı')).toEqual({ latitude: KOKEZ.lat, longitude: KOKEZ.lng });
    // #1391: ikinci nokta 7,5 pt ötedeki noktanın üstüne binmez; #1291 sınırı içinde (≤ 20 pt) yana kayar (kuyruk yok).
    const mengen = koordinat('Mengen Aşçısı');
    const PT = 750 / DELTA;
    expect(mengen.latitude).toBe(MENGEN.lat);
    expect(Math.abs(mengen.longitude - MENGEN.lng!) * PT).toBeLessThanOrEqual(NOKTA_KAYMA_SINIRI * 1.05);
    expect(Math.abs(mengen.longitude - KOKEZ.lng!) * PT).toBeGreaterThanOrEqual(V40.nokta - 2);
    expect(bicimi('Kökez Çarşısı')).toBe('nokta');
    expect(bicimi('Mengen Aşçısı')).toBe('nokta');
    expect(bicimi('Kubbealtı')).toBe('pin');
    expect(kuyruklar()).toHaveLength(0);
    // Kalabalıktaki 6 yerin her biri haritada (nokta), sayı balonu yok.
    for (const y of KALABALIK) expect(isaretci(y.ad)).toBeTruthy();
    expect(screen.queryByLabelText(/yakınlaştırmak için dokun$/)).toBeNull();
  });

  it('kaydırmada (aynı zoom) yerleşim yeniden hesaplanmaz: işaretçi çizilmez, konumlar aynı (titreme yok)', () => {
    kur();
    const once = koordinat('Mengen Aşçısı');
    for (let i = 0; i < 6; i += 1) bolge(DELTA, { lat: MERKEZ.lat + (i % 2) * 0.004, lng: MERKEZ.lng + (i % 3) * 0.003 });
    kaydet('kaydırma ×6');
    expect(mockNative.isaretci).toBe(0);
    expect(koordinat('Mengen Aşçısı')).toEqual(once);
  });

  it('yakınlaşınca noktalar adlı pine döner; uzaklaşınca yine noktaya iner', () => {
    kur();
    bolge(DELTA / 8);
    expect(bicimi('Mengen Aşçısı')).toBe('pin');
    expect(bicimi('Kökez Çarşısı')).toBe('pin');
    bolge(DELTA);
    expect(bicimi('Mengen Aşçısı')).toBe('nokta');
  });
});

describe('#1057 KK2 · KK4: ilk dokunuşta seçili görünüm ve kart (aynı commit)', () => {
  it('yan yana iki nokta (gerçek konumları 7 pt arada): her biri ilk dokunuşta kendi kartını açar; #1285 KK7 seçili kırmızı damla + ad', () => {
    kur();
    markerBas(koordinat('Kökez Çarşısı'));
    kaydet('pine dokunuş (nokta)');
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Kökez Çarşısı');
    expect(screen.getByTestId('v40-damla')).toBeTruthy();
    expect(screen.getByTestId('v40-damla-ad')).toHaveTextContent('Kökez Çarşısı');
    expect(koordinat(/^Kökez Çarşısı.*seçili$/)).toEqual({ latitude: KOKEZ.lat, longitude: KOKEZ.lng });
    sifirla();
    markerBas(koordinat('Mengen Aşçısı'));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Mengen Aşçısı');
    expect(screen.getByTestId('v40-damla-ad')).toHaveTextContent('Mengen Aşçısı');
  });

  it('kamera seçili damla + adının ortasını ortalar (zoom aynı): konumun kuzeyinde ve doğusunda', () => {
    kur();
    markerBas(koordinat('Mengen Aşçısı'));
    const istek = mockNative.kamera.find((k) => k.tur === 'kamera')!.arg as { center: Koordinat };
    expect(istek.center.latitude).toBeGreaterThan(MENGEN.lat!);
    expect(istek.center.longitude).toBeGreaterThan(MENGEN.lng!);
  });

  it('iOS çift olayı: haritanın `onPress`i "marker-press" ile gelirse yok sayılır; `onMarkerPress` bir kez seçer', () => {
    kur();
    const k = koordinat('Kubbealtı');
    act(() => mockNative.son.onPress?.({ nativeEvent: { coordinate: k, action: 'marker-press' } }));
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
    markerBas(k);
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Kubbealtı');
  });

  it('pinin yanına (≤ 22 pt) haritaya dokunuş da ilk dokunuşta o pini seçer; boş yere dokunuş kartı kapatır', () => {
    kur();
    const k = koordinat('Kubbealtı');
    const pt = 1 / (750 / DELTA);
    act(() => mockNative.son.onPress?.({ nativeEvent: { coordinate: { latitude: k.latitude, longitude: k.longitude + 15 * pt } } }));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Kubbealtı');
    act(() => mockNative.son.onPress?.({ nativeEvent: { coordinate: { latitude: k.latitude + 0.002, longitude: k.longitude + 0.002 } } }));
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
  });

  it('satıra ilk dokunuşta kart ve seçili pin', () => {
    const r = kur();
    fireEvent.press(r.getByTestId('v33-tutamak'));
    sifirla();
    fireEvent.press(screen.getByTestId('satir-p3'));
    kaydet('satıra dokunuş');
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Kubbealtı');
    expect(screen.getByTestId('v40-damla')).toBeTruthy();
  });

  it('Google yerine ilk dokunuşta (cevap beklenmeden) işaret ve kart', () => {
    kur({ haritadan: { onEkle: jest.fn(), onCikar: jest.fn(), onAc: jest.fn() } });
    act(() => mockNative.son.onPoiClick?.({ nativeEvent: { placeId: 'test-google-1', name: 'Örnek Müze', coordinate: { latitude: MERKEZ.lat + 0.002, longitude: MERKEZ.lng - 0.002 } } }));
    kaydet('Google yerine dokunuş');
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Müze');
    expect(screen.getByTestId('google-yeri-pini')).toBeTruthy();
    expect(mockTamYer).toHaveBeenCalledWith('test-google-1', 'Europe/Istanbul');
  });
});

describe('#1057 KK3: dolu küçük kart', () => {
  /** Bağlantısız atıf satırı ekran okuyucudan gizli (atıf fotoğrafın etiketinde); sorgu gizlileri de görsün. */
  const GIZLI = { includeHiddenElements: true } as const;
  const TAM = {
    place_id: 'p1',
    ad: 'Kökez Çarşısı',
    lat: KOKEZ.lat,
    lng: KOKEZ.lng,
    primary_type: 'tourist_attraction',
    puan: null,
    puan_sayisi: null,
    acik: true,
    kapanis: '18:00',
    acilis: null,
    saatler: [],
    bugun: null,
    adres: null,
    ozet: null,
    foto_uri: 'https://ornek.test/foto-1.jpg',
    fotolar: [{ ad: 'places/x/photos/y', yazar: 'Örnek Yazar' }],
    google_maps_uri: null,
  };

  it('#1285 KK10: foto şeridi (110 × 72, yazar ekran okuyucuda), altında "Foto: {yazar} · Google Maps" (11/14 #5B6178, tek satır), ad 21, "kategori · ● En sevilen", "Açık · 18.00\'e kadar · otele km · süre", çipler, neden + "~1 sa gezilir", kapat', () => {
    mockTamYer.mockImplementation((id) => ({ data: id === 'p1' ? TAM : undefined }));
    kur();
    markerBas(koordinat('Kökez Çarşısı'));
    const foto = screen.getByTestId('v39-kart-foto');
    expect(StyleSheet.flatten(foto.props.style)).toEqual(expect.objectContaining({ width: 110, height: 72, borderRadius: 12 }));
    expect(foto.props.accessibilityLabel).toBe(t('kapak.erisimGoogle', { yazar: 'Örnek Yazar' }));
    const atif = screen.getByTestId('v39-kart-foto-atif', GIZLI);
    // #1093 KK5: kapak kalıbı ("Foto: {yazar}" + "· Google Maps"); yalnız yazar kısalır.
    expect(atif).toHaveTextContent('Foto: Örnek Yazar · Google Maps');
    expect(StyleSheet.flatten(atif.props.style).position).toBeUndefined();
    const atifYazar = screen.getByTestId('v39-kart-foto-atif-yazar', GIZLI);
    expect(atifYazar).toHaveTextContent(t('kapak.atif', { yazar: 'Örnek Yazar' }));
    expect(atifYazar.props.numberOfLines).toBe(1);
    expect(StyleSheet.flatten(atifYazar.props.style)).toEqual(expect.objectContaining({ fontSize: 11, lineHeight: 14, color: '#5B6178', flexShrink: 1 }));
    const atifGoogle = screen.getByTestId('v39-kart-foto-atif-google', GIZLI);
    expect(atifGoogle).toHaveTextContent(t('kapak.atifGoogle'));
    expect(StyleSheet.flatten(atifGoogle.props.style)).toEqual(expect.objectContaining({ fontSize: 11, lineHeight: 14, color: '#5B6178' }));
    expect(StyleSheet.flatten(atifGoogle.props.style).flexShrink).toBeUndefined();
    const ad = screen.getByTestId('v33-kart-ad');
    expect(StyleSheet.flatten(ad.props.style)).toEqual(expect.objectContaining({ fontSize: 21 }));
    // Kökez il listesinin ilk sırasında: en sevilen.
    expect(screen.getByTestId('v39-kart-alt')).toHaveTextContent(`Çarşı · ${t('kesfet.v40.enSevilen')}`);
    expect(screen.getByTestId('v33-kart-acik')).toHaveTextContent(/^Açık · 18\.00'e kadar · otele .+ · ~\d+ dk$/);
    expect(screen.getByTestId('v39-kart-neden')).toHaveTextContent(`${KOKEZ.neden!} · ~1 sa gezilir`);
    // Eylem çipleri: Ekle, Yol tarifi, Paylaş (Gruba sor yalnız seyahatte, `onGrubaSor` verilince).
    expect(screen.getByTestId('v40-kart-yol')).toHaveTextContent(t('kesfet.v40.yolTarifi'));
    expect(screen.getByTestId('v40-kart-paylas')).toHaveTextContent(t('kesfet.v40.paylas'));
    expect(screen.queryByTestId('v40-kart-gruba-sor')).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId('v39-kart-neden').props.style)).toEqual(expect.objectContaining({ fontSize: 14, lineHeight: 19 }));
    expect(StyleSheet.flatten(screen.getByTestId('v33-kart-kapat').props.style)).toEqual(expect.objectContaining({ width: 32, height: 32 }));
    expect(screen.getByTestId('v33-kart-ekle')).toHaveTextContent(t('kesfet.v33.ekle'));
    // Büyük sayfa yalnız ada dokununca (kanvasta Ayrıntı düğmesi yok; pine dokunuş açmaz).
    expect(ON_AC).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('v33-kart-ayrinti'));
    expect(ON_AC).toHaveBeenCalledWith(expect.objectContaining({ place_id: 'p1' }));
  });

  it('yazarın Google sayfası geldiyse atıf satırı bağlantı (görünüm aynı, 44 pt dokunma): tarayıcıda açılır; https değilse dokunulmaz', () => {
    const uri = 'https://ornek.test/yazar-1';
    mockTamYer.mockImplementation((id) => ({ data: id === 'p1' ? { ...TAM, fotolar: [{ ad: 'places/x/photos/y', yazar: 'Örnek Yazar', yazar_uri: uri }] } : undefined }));
    kur();
    markerBas(koordinat('Kökez Çarşısı'));
    const baglanti = screen.getByTestId('v39-kart-foto-atif-baglanti');
    expect(baglanti.props.accessibilityRole).toBe('link');
    expect(baglanti.props.accessibilityLabel).toBe(t('kapak.erisimGoogleBaglanti', { atif: t('kapak.erisimGoogle', { yazar: 'Örnek Yazar' }) }));
    expect(14 + baglanti.props.hitSlop.top + baglanti.props.hitSlop.bottom).toBeGreaterThanOrEqual(44);
    expect(screen.getByTestId('v39-kart-foto-atif', GIZLI)).toHaveTextContent('Foto: Örnek Yazar · Google Maps');
    expect(baglanti.props.accessibilityLabel).toContain('Google Maps');
    const atifYazar = screen.getByTestId('v39-kart-foto-atif-yazar', GIZLI);
    expect(atifYazar.props.numberOfLines).toBe(1);
    expect(StyleSheet.flatten(atifYazar.props.style)).toEqual(expect.objectContaining({ fontSize: 11, lineHeight: 14, color: '#5B6178' }));
    fireEvent.press(baglanti);
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(uri);
  });

  it('yazar bağlantısı https değilse ya da yoksa atıf düz metin (dokunulmaz)', () => {
    mockTamYer.mockImplementation((id) => ({ data: id === 'p1' ? { ...TAM, fotolar: [{ ad: 'places/x/photos/y', yazar: 'Örnek Yazar', yazar_uri: 'javascript:alert(1)' }] } : undefined }));
    kur();
    markerBas(koordinat('Kökez Çarşısı'));
    expect(screen.queryByTestId('v39-kart-foto-atif-baglanti')).toBeNull();
    expect(screen.getByTestId('v39-kart-foto-atif', GIZLI)).toHaveTextContent('Foto: Örnek Yazar · Google Maps');
  });

  it('fotoğrafın yazarı yoksa atıf "Foto: Google Maps" (görünen ve okunan metin aynı); yüklenirken (gri kutu) atıf satırı yok', () => {
    mockTamYer.mockImplementation((id) => ({ data: id === 'p1' ? { ...TAM, fotolar: [{ ad: 'places/x/photos/y', yazar: ' ' }] } : undefined }));
    kur();
    markerBas(koordinat('Kökez Çarşısı'));
    const atif = screen.getByTestId('v39-kart-foto-atif', GIZLI);
    expect(atif).toHaveTextContent(/^Foto: Google Maps$/);
    expect(atif).toHaveTextContent(t('kapak.atifGoogleYazarsiz'));
    expect(atif.props.numberOfLines).toBe(1);
    expect(screen.getByTestId('v39-kart-foto').props.accessibilityLabel).toBe(t('kapak.atifGoogleYazarsiz'));
    markerBas(koordinat('Mengen Aşçısı'));
    expect(screen.getByTestId('v39-kart-foto-iskelet')).toBeTruthy();
    expect(screen.queryByTestId('v39-kart-foto-atif')).toBeNull();
  });

  it('#1093 KK6: kapalıyken açılış saati de noktalı ("Kapalı · bugün 09.00", "yarın 08.30"); kapanışla aynı biçim', () => {
    mockTamYer.mockImplementation((id) => ({ data: id === 'p1' ? { ...TAM, acik: false, kapanis: null, acilis: { gun: 'bugun', saat: '09:00' } } : id === 'p2' ? { ...TAM, place_id: 'p2', acik: false, kapanis: null, acilis: { gun: 'yarin', saat: '08:30' } } : undefined }));
    kur();
    markerBas(koordinat('Kökez Çarşısı'));
    expect(screen.getByTestId('v33-kart-acik')).toHaveTextContent(/^Kapalı · bugün 09\.00 · otele /);
    markerBas(koordinat('Mengen Aşçısı'));
    expect(screen.getByTestId('v33-kart-acik')).toHaveTextContent(/^Kapalı · yarın 08\.30 · /);
    expect(screen.getByTestId('v33-kart-acik')).not.toHaveTextContent(/\d:\d/);
  });

  it('kart içeriği kadar yüksek: sabit yükseklik yok; sayfa kartın ölçüsünü alır (boş alan kalmaz)', () => {
    mockTamYer.mockImplementation((id) => ({ data: id === 'p1' ? TAM : undefined }));
    kur();
    markerBas(koordinat('Kökez Çarşısı'));
    const kart = screen.getByTestId('v33-kart');
    expect(StyleSheet.flatten(kart.props.style).height).toBeUndefined();
    act(() => kart.props.onLayout({ nativeEvent: { layout: { width: 390, height: 268, x: 0, y: 0 } } }));
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    // Harita alt dolgusu (Google logosu kartın üstünde) kart kadar.
    expect((mockNative.son as { mapPadding?: { bottom: number } }).mapPadding?.bottom).toBe(268);
  });

  it('K1: çevrimdışıyken (sorgu duraklatıldı) gri fotoğraf kutusu gösterilmez', () => {
    mockTamYer.mockImplementation(() => ({ data: undefined, fetchStatus: 'paused' }));
    kur();
    markerBas(koordinat('Kökez Çarşısı'));
    expect(screen.queryByTestId('v39-kart-foto-iskelet')).toBeNull();
    expect(screen.queryByTestId('v39-kart-foto')).toBeNull();
  });

  it('fotoğraf yoksa fotoğraf yeri hiç açılmaz; yüklenirken gri kutu; neden yalnız il listesinde (Mengen\'de yok)', () => {
    mockTamYer.mockImplementation((id) => (id === 'p2' ? { data: { ...TAM, place_id: 'p2', primary_type: 'restaurant', foto_uri: null, fotolar: [], acik: null } } : { data: undefined }));
    kur();
    markerBas(koordinat('Kökez Çarşısı'));
    expect(screen.getByTestId('v39-kart-foto-iskelet')).toBeTruthy();
    // Açık bilgisi gelmeden de gezilme süresi.
    expect(screen.getByTestId('v40-kart-gezilir')).toHaveTextContent(/~1 sa gezilir$/);
    markerBas(koordinat('Mengen Aşçısı'));
    expect(screen.queryByTestId('v39-kart-foto')).toBeNull();
    expect(screen.queryByTestId('v39-kart-foto-iskelet')).toBeNull();
    expect(screen.queryByTestId('v39-kart-foto-atif')).toBeNull();
    expect(screen.queryByTestId('v39-kart-neden')).toBeNull();
    // Mengen: restoran, 75 dk.
    expect(screen.getByTestId('v40-kart-gezilir')).toHaveTextContent('~1 sa 15 dk gezilir');
  });
  // #1285 KK14 Ürün maddeleri 1–2 (kanvas `Harita_v40_FotoAtif`): listedeki onaylı fotoğraf şeridin ilk karesi; atfı şeridin altında.
  const ONAYLI = 'https://ornekproje.supabase.co/storage/v1/object/public/icerik/kapak/oneri/yer/bolu/0123456789abcdef01234567.webp';
  const ATIF = { yazar: 'Örnek Fotoğrafçı', lisans: 'CC BY-SA 4.0', kaynak_url: 'https://commons.wikimedia.org/wiki/File:Ornek.jpg' };
  const KOKEZ_FOTO = { ...KOKEZ, foto_url: ONAYLI, foto_atif: ATIF };
  const seritKareleri = () => (screen.getByTestId('v40-kart-serit').props.children as unknown[]).flat().filter(Boolean).map((c) => (c as { props: { testID: string } }).props.testID);

  it('#1285 KK14: yalnız onaylı fotoğraf — şeridin ilk (tek) karesi 110 × 72; altında "Foto: {yazar} · CC BY-SA" 12 px #5B6178, #C3C9D6 alt çizgi, 44 pt; dokununca "Fotoğraf hakkında"', () => {
    mockTamYer.mockImplementation((id) => (id === 'p1' ? { data: { ...TAM, foto_uri: null, fotolar: [] } } : { data: undefined }));
    kur({ yerler: [KOKEZ_FOTO, MENGEN, UZAK] });
    markerBas(koordinat('Kökez Çarşısı'));
    expect(seritKareleri()).toEqual(['v40-kart-onayli-foto']);
    const kare = screen.getByTestId('v40-kart-onayli-foto', GIZLI);
    expect(StyleSheet.flatten(kare.props.style)).toEqual(expect.objectContaining({ width: 110, height: 72, borderRadius: 12 }));
    expect(kare.findAll((n) => (n.props as { source?: { uri?: string } }).source?.uri === ONAYLI).length).toBeGreaterThan(0);
    expect(screen.queryByTestId('v39-kart-foto')).toBeNull();
    expect(screen.queryByTestId('v39-kart-foto-atif', GIZLI)).toBeNull();
    const satir = screen.getByTestId('kapak-atif-satiri');
    expect(satir).toHaveTextContent('Foto: Örnek Fotoğrafçı · CC BY-SA');
    expect(satir.props.accessibilityRole).toBe('button');
    // Tek satırda varsayılan pay (14 + 14): 2 + 16 + 2 + 1 + 28 ≥ 44.
    expect(satir.props.hitSlop).toEqual({ top: 14, bottom: 14 });
    const kap = screen.getByTestId('kapak-atif-satir-kap');
    expect(StyleSheet.flatten(kap.props.style)).toEqual(expect.objectContaining({ borderBottomWidth: 1, borderBottomColor: '#C3C9D6' }));
    const yazarMetni = kap.findAll((n) => (n.props as { numberOfLines?: number }).numberOfLines === 1)[0];
    expect(StyleSheet.flatten(yazarMetni.props.style)).toEqual(expect.objectContaining({ fontSize: 12, color: '#5B6178', flexShrink: 1 }));
    expect(yazarMetni.props.ellipsizeMode).toBe('tail');
    fireEvent.press(satir);
    expect(screen.getByText(t('kapak.pencereBaslik'))).toBeTruthy();
  });

  it('#1285 KK14: onaylı + Google — önce onaylı kare, sonra Google karesi (kare sayısı aynı: 1 Google); iki satır, önce onaylı atıf; dokunma payları çakışmaz', () => {
    const uri = 'https://ornek.test/yazar-1';
    mockTamYer.mockImplementation((id) => ({ data: id === 'p1' ? { ...TAM, fotolar: [{ ad: 'places/x/photos/y', yazar: 'Örnek Yazar', yazar_uri: uri }] } : undefined }));
    kur({ yerler: [KOKEZ_FOTO, MENGEN, UZAK] });
    markerBas(koordinat('Kökez Çarşısı'));
    expect(seritKareleri()).toEqual(['v40-kart-onayli-foto', 'v39-kart-foto']);
    const atiflar = screen.getByTestId('v40-kart-atiflar');
    expect(StyleSheet.flatten(atiflar.props.style)).toEqual(expect.objectContaining({ gap: 2 }));
    const sira = atiflar.findAll((n) => ['kapak-atif-satiri', 'v39-kart-foto-atif-baglanti'].includes(n.props.testID as string) && typeof n.type !== 'string').map((n) => n.props.testID);
    expect([...new Set(sira)]).toEqual(['kapak-atif-satiri', 'v39-kart-foto-atif-baglanti']);
    // Google satırı bugünkü gibi (metin, bağlantı).
    expect(screen.getByTestId('v39-kart-foto-atif', GIZLI)).toHaveTextContent('Foto: Örnek Yazar · Google Maps');
    const onayliSatir = screen.getByTestId('kapak-atif-satiri');
    const google = screen.getByTestId('v39-kart-foto-atif-baglanti');
    // #1360 KK4 (kanvas `Harita_v40_FotoAtif`): onaylı atfın altındaki Google satırı 12/16 (yazar ve "· Google Maps" parçası).
    for (const id of ['v39-kart-foto-atif-yazar', 'v39-kart-foto-atif-google']) {
      expect(StyleSheet.flatten(screen.getByTestId(id, GIZLI).props.style)).toEqual(expect.objectContaining({ fontSize: 12, lineHeight: 16, color: '#5B6178' }));
    }
    // 44 pt: onaylı 23 + 21 (payı yukarıda); Google 1 + 16 + 27 (payı aşağıda). Aradaki 2 pt'yi ikiye bölerler.
    expect(onayliSatir.props.hitSlop.top + 21).toBeGreaterThanOrEqual(44);
    expect(google.props.hitSlop.top + 16 + google.props.hitSlop.bottom).toBeGreaterThanOrEqual(44);
    expect(onayliSatir.props.hitSlop.bottom + google.props.hitSlop.top).toBeLessThanOrEqual(2);
    fireEvent.press(google);
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(uri);
  });

  it('#1285 KK14: onaylı foto yoksa şerit ve tek Google satırı bugünkü gibi (−4); atıfsız onaylı foto hiçbir yerde görünmez', () => {
    mockTamYer.mockImplementation((id) => ({ data: id === 'p1' ? TAM : undefined }));
    kur({ yerler: [{ ...KOKEZ, foto_url: ONAYLI, foto_atif: null }, MENGEN, UZAK] });
    markerBas(koordinat('Kökez Çarşısı'));
    expect(seritKareleri()).toEqual(['v39-kart-foto']);
    expect(screen.queryByTestId('v40-kart-onayli-foto', GIZLI)).toBeNull();
    expect(screen.queryByTestId('kapak-atif-satiri')).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId('v40-kart-atiflar', GIZLI).props.style)).toEqual({ marginTop: -4 });
  });
});
