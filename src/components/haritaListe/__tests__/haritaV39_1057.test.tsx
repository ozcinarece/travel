// #1057 Harita v39 (UX önerileri kanvası r50 `Harita_v39_Kart`, not `nKur39`; Ece canlı, 3 Aralık 11:55): Yer ekle / sihirbaz
// haritası uçtan uca — gerçek `HaritaListe` + `HaritaCekirdegi` + `Harita.native`; yalnız yerel harita (react-native-maps)
// taklittir: işaretçilerin koordinatını ve çizim sayısını, kamera isteklerini kaydeder.
// KK1: çakışan iki pin yana ayrılır (kuyruk), kalabalık bölge hapı (dokununca yakınlaşır), kaydırmada yeniden hesap ve titreme
// yok, yakınlaşınca ayrışma kalkar. KK2: seçili görünüm. KK3: dolu küçük kart. KK4: pine, Google yerine ve satıra ilk dokunuşta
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

describe('#1057 KK1: çakışan pinler yana ayrışır', () => {
  it('çakışan iki pin gerçek konumlarından 26 pt sola ve sağa; gerçek konumda iki kuyruk; çakışmayan yerinde', () => {
    // (Ölçek oktavın 1/16'sına yuvarlı: 26 pt ± 0,5.)
    kur();
    const olcek = 750 / DELTA;
    const kokez = koordinat('Kökez Çarşısı');
    const mengen = koordinat('Mengen Aşçısı');
    expect((kokez.longitude - KOKEZ.lng!) * olcek).toBeCloseTo(-26, 0);
    expect((mengen.longitude - MENGEN.lng!) * olcek).toBeCloseTo(26, 0);
    expect(kokez.latitude).toBeCloseTo(KOKEZ.lat!, 9);
    expect(koordinat('Kubbealtı')).toEqual({ latitude: UZAK.lat, longitude: UZAK.lng });
    // İki kuyruk: gerçek konumlarda (ekran okuyucuda okunmaz, dokunulmaz).
    expect(kuyruklar()).toHaveLength(2);
  });

  it('D1: kuyruğa (gerçek konumdaki noktaya) dokunuş sahibi pinin kartını açar; çevresi ölü alan değil', () => {
    kur();
    const kuyrukIsaretcisi = (sahip: string) =>
      screen.getAllByTestId('isaretci').find((i) => {
        const k = (i.props as { koordinat: Koordinat }).koordinat;
        const y = sahip === 'Kökez Çarşısı' ? KOKEZ : MENGEN;
        return i.findAll((n) => n.props.testID === 'pin-kuyruk').length > 0 && k.latitude === y.lat && k.longitude === y.lng;
      })!;
    markerBas((kuyrukIsaretcisi('Mengen Aşçısı').props as { koordinat: Koordinat }).koordinat);
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Mengen Aşçısı');
    markerBas((kuyrukIsaretcisi('Kökez Çarşısı').props as { koordinat: Koordinat }).koordinat);
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Kökez Çarşısı');
  });

  it('dörtten kalabalık grup "· 6" bölge hapı; dokununca grubun ortasına iki zoom basamağı yakınlaşılır, kart açılmaz', () => {
    kur();
    expect(screen.queryByLabelText('Çarşı Yeri 1')).toBeNull();
    const hap = isaretci(/6 yer, yakınlaştırmak için dokun$/);
    expect(hap).toBeTruthy();
    markerBas((hap.props as { koordinat: Koordinat }).koordinat);
    const istek = mockNative.kamera.find((k) => k.tur === 'bolge')!.arg as { latitude: number; longitude: number; longitudeDelta: number };
    expect(istek.latitude).toBeCloseTo(KALABALIK[0].lat!, 9);
    // Zoom iki basamak: açıklık dörtte bir civarı.
    expect(istek.longitudeDelta).toBeLessThan(DELTA / 2);
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
  });

  it('kaydırmada (aynı zoom) ayrışma yeniden hesaplanmaz: işaretçi çizilmez, konumlar aynı (titreme yok)', () => {
    kur();
    const once = koordinat('Mengen Aşçısı');
    for (let i = 0; i < 6; i += 1) bolge(DELTA, { lat: MERKEZ.lat + (i % 2) * 0.004, lng: MERKEZ.lng + (i % 3) * 0.003 });
    kaydet('kaydırma ×6');
    expect(mockNative.isaretci).toBe(0);
    expect(koordinat('Mengen Aşçısı')).toEqual(once);
  });

  it('yakınlaşınca (daireler ayrık) pinler gerçek konumuna döner, kuyruk kalkar; uzaklaşınca yine ayrılır', () => {
    kur();
    bolge(DELTA / 4);
    expect(koordinat('Mengen Aşçısı')).toEqual({ latitude: MENGEN.lat, longitude: MENGEN.lng });
    expect(kuyruklar()).toHaveLength(0);
    bolge(DELTA);
    expect(kuyruklar()).toHaveLength(2);
  });
});

describe('#1057 KK2 · KK4: ilk dokunuşta seçili görünüm ve kart (aynı commit)', () => {
  it('ayrılan iki pin (gerçek konumları 7 pt arada): her biri ilk dokunuşta kendi kartını açar; seçili görünüm 34 pt daire + ad hapı', () => {
    kur();
    markerBas(koordinat('Kökez Çarşısı'));
    kaydet('pine dokunuş (ayrılan pin)');
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Kökez Çarşısı');
    expect(screen.getByTestId('pin-secili')).toBeTruthy();
    expect(screen.getByTestId('pin-secili-hap')).toHaveTextContent('Kökez Çarşısı');
    // Seçimde ayrışma aynı: seçili pin de yana ayrılmış konumunda kalır; yalnız seçilen pinin işaretçisi yeniden kurulur.
    expect((koordinat(/^Kökez Çarşısı.*seçili$/).longitude - KOKEZ.lng!) * (750 / DELTA)).toBeCloseTo(-26, 0);
    expect(mockNative.isaretci).toBeLessThanOrEqual(2);
    sifirla();
    markerBas(koordinat('Mengen Aşçısı'));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Mengen Aşçısı');
    expect(screen.getByTestId('pin-secili-hap')).toHaveTextContent('Mengen Aşçısı');
  });

  it('kamera seçilen pinin ayrılmış konumunu ortalar (zoom aynı)', () => {
    kur();
    markerBas(koordinat('Mengen Aşçısı'));
    const istek = mockNative.kamera.find((k) => k.tur === 'kamera')!.arg as { center: Koordinat };
    expect(istek.center.latitude).toBeCloseTo(MENGEN.lat!, 9);
    // Ayrılmış konum (26 pt doğu) + hapın ortası kadar doğu: gerçek konumun doğusunda.
    expect((istek.center.longitude - MENGEN.lng!) * (750 / DELTA)).toBeGreaterThan(26);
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
    expect(screen.getByTestId('pin-secili')).toBeTruthy();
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

  it('fotoğraf (72 pt, yazar ekran okuyucuda), altında "Foto: {yazar} · Google Maps" (11/14 #5B6178, tek satır), ad, "kategori · otele km · süre", "Açık · 18.00\'e kadar · ~1 sa gezilir", neden, Ekle, Ayrıntı, kapat', () => {
    mockTamYer.mockImplementation((id) => ({ data: id === 'p1' ? TAM : undefined }));
    kur();
    markerBas(koordinat('Kökez Çarşısı'));
    const foto = screen.getByTestId('v39-kart-foto');
    expect(StyleSheet.flatten(foto.props.style)).toEqual(expect.objectContaining({ width: 72, height: 72, borderRadius: 12 }));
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
    expect(StyleSheet.flatten(ad.props.style)).toEqual(expect.objectContaining({ fontSize: 18 }));
    expect(screen.getByTestId('v39-kart-alt')).toHaveTextContent(/^Çarşı · otele .+ · ~\d+ dk$/);
    expect(screen.getByTestId('v33-kart-acik')).toHaveTextContent("Açık · 18.00'e kadar · ~1 sa gezilir");
    expect(screen.getByTestId('v39-kart-neden')).toHaveTextContent(KOKEZ.neden!);
    expect(StyleSheet.flatten(screen.getByTestId('v39-kart-neden').props.style)).toEqual(expect.objectContaining({ fontSize: 14, lineHeight: 19 }));
    expect(StyleSheet.flatten(screen.getByTestId('v33-kart-kapat').props.style)).toEqual(expect.objectContaining({ width: 28, height: 28 }));
    expect(screen.getByTestId('v33-kart-ekle')).toHaveTextContent(t('kesfet.v33.ekle'));
    // Büyük sayfa yalnız Ayrıntı ile (pine dokunuş açmaz).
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
    expect(screen.getByTestId('v33-kart-acik')).toHaveTextContent('Kapalı · bugün 09.00 · ~1 sa gezilir');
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
    expect(screen.getByTestId('v33-kart-acik')).toHaveTextContent('~1 sa gezilir');
    markerBas(koordinat('Mengen Aşçısı'));
    expect(screen.queryByTestId('v39-kart-foto')).toBeNull();
    expect(screen.queryByTestId('v39-kart-foto-iskelet')).toBeNull();
    expect(screen.queryByTestId('v39-kart-foto-atif')).toBeNull();
    expect(screen.queryByTestId('v39-kart-neden')).toBeNull();
    // Mengen: restoran, 75 dk.
    expect(screen.getByTestId('v33-kart-acik')).toHaveTextContent('~1 sa 15 dk gezilir');
  });
});
