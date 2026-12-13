// #1285 KK6 (Test kullanıcısı koşu 29, Yer ekle › Mudurnu; kanvas `Harita_v40_Uzak` · `Harita_v40_Kategori`, yeni görsel yok):
// KK6a gri kipte (bir bölge ya da kategori seçili) "Yakındaki diğer yerler" sorgusu liste bölümünün görünmesini beklemeden kurulur,
// gri kip kapalıyken ("Tüm {il}" + "Hepsi", elle gezinme) bugünkü gibi tembel. KK6b bölge + sekme başına en çok bir çağrı (anahtar
// ve `staleTime: Infinity` aynı). KK6c uzakta bölge adı noktaların üstünde çizilir (zIndex) ve dokunuşu alttaki noktaya bırakır.
// Bütün yer adları ve kimlikleri uydurmadır (Google cevabı değil).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { BackHandler } from 'react-native';

import { bolgeHesapla, pinZ } from '@/components/harita/geo';
import { dokunusuIletir } from '@/components/harita/isaretciler';
import type { HaritaPini, HaritaProps } from '@/components/harita/tipler';
import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import type { DigerYer } from '@/features/yerler/api';
import { v40GoogleIsaretleri, v40OneriIsaretleri } from '@/features/yerler/haritaV40';

type Govde = { merkez: { lat: number; lng: number }; yaricapM: number; diger?: string };
const mockInvoke = jest.fn(async (_ad: string, _o: { body: Govde }): Promise<{ data: unknown; error: unknown }> => ({ data: { yerler: [] }, error: null }));
jest.mock('@/lib/supabase', () => ({ supabase: { functions: { invoke: (ad: string, o: { body: Govde }) => mockInvoke(ad, o) } } }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: () => ({ data: undefined }) }));
type HaritaP = Pick<HaritaProps, 'stil' | 'onPinBas' | 'onBolgeDegisti'> & { pinler?: HaritaPini[] };
const mockHarita: { son: HaritaP } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaP) => {
    mockHarita.son = p;
    return null;
  },
}));

const MERKEZ = { lat: 40.735, lng: 31.607 };
const MUDURNU = { lat: 40.47, lng: 31.21 };
const yer = (no: number, ad: string, k: { lat: number; lng: number }, ilce: string, kategori: string): HaritaListeYeri =>
  ({ place_id: `p${no}`, ad, no, lat: k.lat, lng: k.lng, ilce, kategori, kategoriAdi: kategori }) as HaritaListeYeri;
// Merkez'de 6, Mudurnu'da 6 öneri: iki bölge (bölge en az 6 yer).
const YERLER: HaritaListeYeri[] = [
  ...Array.from({ length: 6 }, (_, i) => yer(i + 1, `Merkez Örnek ${i + 1}`, { lat: MERKEZ.lat + i * 0.002, lng: MERKEZ.lng }, 'Merkez', 'yemek')),
  ...Array.from({ length: 6 }, (_, i) => yer(i + 7, `Mudurnu Örnek ${i + 1}`, { lat: MUDURNU.lat + i * 0.002, lng: MUDURNU.lng + (i % 2) * 0.003 }, 'Mudurnu', 'yemek')),
];
const G = (id: string, ad: string, primary_type: string, lat: number, lng: number): DigerYer => ({ place_id: id, ad, lat, lng, primary_type });
const MUDURNU_DIGER: DigerYer[] = [
  G('g-konak', 'Deneme Konağı', 'historical_landmark', 40.4745, 31.2155),
  G('g-kaplica', 'Deneme Kaplıcası', 'museum', 40.481, 31.2),
  G('g-carsi', 'Deneme Çarşısı', 'tourist_attraction', 40.4705, 31.2085),
];

let qc: QueryClient;
const sar = (el: ReactElement) => <QueryClientProvider client={qc}>{el}</QueryClientProvider>;

function kur(ek: Partial<Parameters<typeof HaritaListe>[0]> = {}) {
  const haritadan = { onEkle: jest.fn(), onCikar: jest.fn(), onAc: jest.fn(), onHata: jest.fn() };
  const ogeler = (e: Partial<Parameters<typeof HaritaListe>[0]>) => (
    <HaritaListe
      testID="kap"
      yerler={YERLER}
      kategoriler={['yemek']}
      ipucuAnahtari="test1285kk6"
      kategori={null}
      onKategori={() => undefined}
      ilAdi="Bolu"
      otel={null}
      merkez={MERKEZ}
      ilkMerkez={MERKEZ}
      ilkZoom={9}
      tz="Europe/Istanbul"
      listede={() => false}
      onDegistir={() => undefined}
      onAc={() => undefined}
      haritadan={haritadan}
      {...e}
    />
  );
  const r = render(sar(ogeler(ek)));
  act(() => {
    r.getByTestId('kap').props.onLayout({ nativeEvent: { layout: { width: 390, height: 760, x: 0, y: 0 } } });
  });
  return { ...r, yeniden: (e: Partial<Parameters<typeof HaritaListe>[0]>) => r.rerender(sar(ogeler({ ...ek, ...e }))) };
}

const bekle = async (ms = 50) => {
  await act(async () => {
    await Promise.resolve();
  });
  await act(async () => {
    jest.advanceTimersByTime(ms);
    await Promise.resolve();
  });
};
const pinler = () => mockHarita.son.pinler ?? [];
const gri = () => v40GoogleIsaretleri(pinler());
const digerCagrilari = () => mockInvoke.mock.calls.filter(([ad, o]) => ad === 'places-nearby' && o.body.diger !== undefined);
const mudurnuyaSigdi = () => act(() => mockHarita.son.onBolgeDegisti?.(bolgeHesapla({ lat: 40.476, lng: 31.208 }, 0.06, 0.06)));
function hapBul(ad: string) {
  const h = screen.getAllByTestId(/^bolge-/).find((x) => x.props.testID !== 'bolge-alan' && within(x).queryByText(new RegExp(ad)) !== null);
  if (!h) throw new Error(`hap yok: ${ad}`);
  return h;
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation(() => ({ remove: () => undefined }));
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  mockInvoke.mockReset();
  mockInvoke.mockImplementation(async (_ad, o) => ({ data: { yerler: o.body.merkez.lat < 40.6 ? MUDURNU_DIGER : [] }, error: null }));
});
afterEach(() => {
  qc.clear();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('#1285 KK6a · KK6b: gri kipte "Yakındaki diğer yerler" hemen kurulur', () => {
  it('gri kip kapalı ("Tüm Bolu" + "Hepsi"): bölüm görünmeden sorgu kurulmaz (tembel, #1020 KK7)', async () => {
    kur();
    await bekle();
    expect(digerCagrilari()).toHaveLength(0);
    expect(gri()).toHaveLength(0);
  });

  it('bölge seçilince (alt sayfa sürüklenmeden, bölüm hiç görünmeden) sorgu bir kez kurulur ve gri pinler gelir', async () => {
    kur();
    fireEvent.press(hapBul('Mudurnu'));
    mudurnuyaSigdi();
    await bekle();
    // Bölüm hiç ölçülmedi / görünmedi (alt sayfa kısa): sorgu yine de kuruldu.
    expect(digerCagrilari()).toHaveLength(1);
    expect(digerCagrilari()[0][1].body.diger).toBe('hepsi');
    expect(digerCagrilari()[0][1].body.merkez.lat).toBeLessThan(40.6);
    expect(gri().map((p) => p.id.slice(2)).sort()).toEqual(['g-carsi', 'g-kaplica', 'g-konak']);
  });

  it('bölge seçiliyken kategori seçilince o sekmenin anahtarıyla hemen bir çağrı; "Hepsi"ye dönüp yeniden seçince yeni istek yok', async () => {
    const r = kur();
    fireEvent.press(hapBul('Mudurnu'));
    await bekle();
    r.yeniden({ kategori: 'yemek' });
    await bekle();
    expect(digerCagrilari().map(([, o]) => o.body.diger)).toEqual(['hepsi', 'yemek']);
    r.yeniden({ kategori: null });
    await bekle();
    r.yeniden({ kategori: 'yemek' });
    await bekle();
    // KK6b: bölge + sekme başına en çok bir çağrı (önbellek `staleTime: Infinity`).
    expect(digerCagrilari().map(([, o]) => o.body.diger)).toEqual(['hepsi', 'yemek']);
  });

  it('aynı bölgeye dönünce yeni istek gitmez; "Tüm Bolu" (gri kip kapalı) istek yapmaz', async () => {
    kur();
    fireEvent.press(hapBul('Mudurnu'));
    mudurnuyaSigdi();
    await bekle();
    expect(digerCagrilari()).toHaveLength(1);
    fireEvent.press(hapBul('Tüm'));
    for (let i = 0; i < 20; i++) await bekle();
    expect(digerCagrilari()).toHaveLength(1);
    fireEvent.press(hapBul('Mudurnu'));
    mudurnuyaSigdi();
    for (let i = 0; i < 20; i++) await bekle();
    expect(digerCagrilari()).toHaveLength(1);
    expect(gri()).toHaveLength(3);
  });
});

describe('#1285 KK6c: uzakta bölge adı noktaların üstünde', () => {
  it('bölge adı işaretinin zIndex\'i (native ve web `pinZ`) öneri noktalarından büyük, pinlerinden küçük (kanvas); nokta gizlenmez', async () => {
    kur();
    // Uzak (il) görünümü: her öneri nokta, bölge adları büyük gri harf.
    act(() => mockHarita.son.onBolgeDegisti?.(bolgeHesapla({ lat: 40.6, lng: 31.4 }, 1.2, 1.2)));
    await bekle();
    const adlar = pinler().filter((p) => p.v40Bicim === 'bolgeAdi');
    const oneriler = v40OneriIsaretleri(pinler());
    expect(adlar.length).toBeGreaterThan(0);
    expect(oneriler.some((p) => p.v40Bicim === 'nokta')).toBe(true);
    // KK3: hiçbir öneri gizlenmez.
    expect(oneriler).toHaveLength(YERLER.length);
    const enAz = Math.min(...adlar.map(pinZ));
    const enCok = Math.max(...adlar.map(pinZ));
    for (const p of oneriler.filter((o) => o.v40Bicim === 'nokta')) expect(pinZ(p)).toBeLessThan(enAz);
    for (const p of oneriler.filter((o) => o.v40Bicim !== 'nokta')) expect(pinZ(p)).toBeGreaterThan(enCok);
    const z = (ek: Partial<HaritaPini>) => pinZ({ id: 'x', tur: 'v40', konum: MERKEZ, renk: '#000', ...ek });
    // Kanvas `Harita_v40_Uzak`: adlar pinlerin altında, noktaların (ve gri Google yerlerinin) üstünde.
    expect(enAz).toBeGreaterThan(z({ v40Bicim: 'nokta' }));
    expect(enAz).toBeGreaterThan(z({ v40Bicim: 'google' }));
    expect(enCok).toBeLessThan(z({ v40Bicim: 'pin' }));
    expect(enCok).toBeLessThan(z({ v40Bicim: 'pin', enSevilen: true }));
    expect(enCok).toBeLessThan(z({ v40Bicim: 'listende' }));
    // Üstteki ad dokunuşu alttaki noktaya bırakır (web `clickable`, iOS `tappable` kapalı).
    for (const a of adlar) expect(dokunusuIletir(a)).toBe(false);
    for (const p of oneriler) expect(dokunusuIletir(p)).toBe(true);
  });
});
