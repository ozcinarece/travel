// #1332 (#1323'ün ikinci yarısı; KK9b kuralı bölge seçimine): bölge seçiliyken (bölge seçici satırı, bölge hapı ya da bölge kümesi)
// zeminin Google yer etiketleri (`poi`) kapanır (KK1); bölgenin Google yerleri listede zaten çekilmiş "Yakındaki diğer yerler"den
// gri pin olur, önerilerimizle aynı `place_id` çizilmez, Places'e ek istek yok (KK2). "Tüm {il}" ya da elle gezinme eski hale döner
// (KK3: kısa solma, hareketi azaltta anında). Liste = nokta + pin + gri pin (KK4). Web'de KK9b'nin mapId yolu (KK5).
// Bütün yer adları ve kimlikleri uydurmadır (Google cevabı değil).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { BackHandler } from 'react-native';

import { bolgeHesapla } from '@/components/harita/geo';
import { GEZI_ACIK, googleYerleriAcik, webMapId } from '@/components/harita/haritaStili';
import type { HaritaPini, HaritaProps } from '@/components/harita/tipler';
import { GRI_SOLMA_ADIM, GRI_SOLMA_MS, griSolmaOpakligi, useGriGecisi } from '@/components/haritaListe/griGecisi';
import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import type { DigerYer } from '@/features/yerler/api';
import { v40DigerPinleri, v40GoogleIsaretleri, v40GriKip, v40HaritaStili, v40OneriIsaretleri, v40Yerlesim } from '@/features/yerler/haritaV40';

const mockAzalt = { deger: false };
jest.mock('@/ui/hareketTemel', () => ({ ...jest.requireActual<object>('@/ui/hareketTemel'), hareketiAzaltMi: () => mockAzalt.deger }));
type Govde = { merkez: { lat: number; lng: number }; yaricapM: number; diger?: string };
const mockInvoke = jest.fn(async (_ad: string, _o: { body: Govde }): Promise<{ data: unknown; error: unknown }> => ({ data: { yerler: [] }, error: null }));
jest.mock('@/lib/supabase', () => ({ supabase: { functions: { invoke: (ad: string, o: { body: Govde }) => mockInvoke(ad, o) } } }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: () => ({ data: undefined }) }));
type HaritaP = Pick<HaritaProps, 'stil' | 'onPinBas' | 'onBolgeDegisti' | 'onElle' | 'onYerBas'> & { pinler?: HaritaPini[] };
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
// Mudurnu'nun "Yakındaki diğer yerler" cevabı ("Hepsi" sekmesi): biri önerimizle aynı yer (p8) — ne satırda ne gri pinde.
const MUDURNU_DIGER: DigerYer[] = [
  G('g-konak', 'Deneme Konağı', 'historical_landmark', 40.4745, 31.2155),
  G('p8', 'Mudurnu Örnek 2', 'restaurant', 40.472, 31.213),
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
      ipucuAnahtari="test1332"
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
  return r;
}

const BOLUM_H = 300;
const ayracOlc = (y = 120) =>
  act(() => {
    screen.queryByTestId('diger-bolum')?.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: BOLUM_H } } });
    fireEvent(screen.getByTestId('v33-liste'), 'contentSizeChange', 390, y + BOLUM_H + 16);
  });
const bekle = async (ms = 50) => {
  await act(async () => {
    await Promise.resolve();
  });
  await act(async () => {
    jest.advanceTimersByTime(ms);
    await Promise.resolve();
  });
};
/** Solmanın bütün adımları (her adım bir çizim sonra kurulur). */
const solmaBitsin = async () => {
  for (let i = 0; i <= GRI_SOLMA_ADIM; i++) await bekle(GRI_SOLMA_MS / GRI_SOLMA_ADIM + 1);
};
/** Mudurnu'nun sığdığı kadraj (programlı; elle değil). */
const mudurnuyaSigdi = () => act(() => mockHarita.son.onBolgeDegisti?.(bolgeHesapla({ lat: 40.476, lng: 31.208 }, 0.06, 0.06)));
const pinler = () => mockHarita.son.pinler ?? [];
const gri = () => v40GoogleIsaretleri(pinler());
const placesCagrilari = () => mockInvoke.mock.calls.filter(([ad]) => ad.startsWith('places-'));
const oneriSatirlari = () => screen.queryAllByTestId(/^satir-/).map((s) => String(s.props.testID).slice('satir-'.length));
const digerSatirlari = () => screen.queryAllByTestId(/^diger-ad-/).map((s) => String(s.props.testID).slice('diger-ad-'.length));

/** Mudurnu bölge hapına bas, alt sayfayı aç, "Yakındaki diğer yerler" görünsün ve gelsin. */
async function mudurnudaHazir() {
  const r = kur();
  fireEvent.press(hapBul('Mudurnu'));
  mudurnuyaSigdi();
  fireEvent.press(screen.getByTestId('v33-tutamak'));
  ayracOlc();
  await bekle();
  mudurnuyaSigdi();
  await bekle();
  return r;
}
/** Bölge hapı (eski hap satırı: `ust` verilmeyen ekran) — metnine göre. */
function hapBul(ad: string) {
  const h = screen.getAllByTestId(/^bolge-/).find((x) => x.props.testID !== 'bolge-alan' && within(x).queryByText(new RegExp(ad)) !== null);
  if (!h) throw new Error(`hap yok: ${ad}`);
  return h;
}

beforeEach(() => {
  jest.useFakeTimers();
  mockAzalt.deger = false;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation(() => ({ remove: () => undefined }));
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  mockInvoke.mockReset();
  mockInvoke.mockImplementation(async (_ad, o) => ({ data: { yerler: o.body.diger === 'hepsi' && o.body.merkez.lat < 40.6 ? MUDURNU_DIGER : [] }, error: null }));
});
afterEach(() => {
  qc.clear();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('#1332 → #1565 KK1 bölge seçiliyken Google katmanı açık kalır', () => {
  it('"Tüm {il}"de ve bölge hapına basınca stil `haritadan` (native poi açık + showsPointsOfInterests açık)', () => {
    kur();
    expect(mockHarita.son.stil).toBe('haritadan');
    fireEvent.press(hapBul('Mudurnu'));
    expect(mockHarita.son.stil).toBe('haritadan');
    expect(googleYerleriAcik(mockHarita.son.stil)).toBe(true);
  });

  it('bölge kümesine dokunuş da bölge seçimi: zemin açık kalır', () => {
    kur();
    const hap = hapBul('Mudurnu');
    const id = String(hap.props.testID).slice('bolge-'.length);
    act(() => mockHarita.son.onPinBas?.(`b:${id}`));
    expect(mockHarita.son.stil).toBe('haritadan');
  });

  it('haritadan ekleme olmayan ekranda stil değişmez', () => {
    kur({ haritadan: null });
    fireEvent.press(hapBul('Mudurnu'));
    expect(mockHarita.son.stil).toBeUndefined();
  });
});

describe('#1332 KK2 · KK4 → #1565 KK4: bölgenin Google yerleri listede; haritada gri pin yok', () => {
  it('liste "Yakındaki diğer yerler"i gösterir; haritada yalnız önerilerimiz, gri pin yok', async () => {
    await mudurnudaHazir();
    expect(digerSatirlari().sort()).toEqual(['g-carsi', 'g-kaplica', 'g-konak']);
    expect(gri()).toHaveLength(0);
    expect(pinler().some((p) => p.id === 'o:p8')).toBe(true);
    const oneriler = oneriSatirlari();
    expect(v40OneriIsaretleri(pinler()).map((p) => p.id.slice(2)).sort()).toEqual(oneriler.sort());
  });

  it('Places\'e 0 ek istek; #1285 KK6a: bölge seçilince liste sorgusu hemen, sürüklemeden; bölümün görünmesi ikinci çağrı yapmaz', async () => {
    kur();
    fireEvent.press(hapBul('Mudurnu'));
    mudurnuyaSigdi();
    await bekle();
    expect(placesCagrilari()).toHaveLength(1);
    fireEvent.press(screen.getByTestId('v33-tutamak'));
    ayracOlc();
    await bekle();
    mudurnuyaSigdi();
    await bekle();
    expect(placesCagrilari()).toHaveLength(1);
    expect(gri()).toHaveLength(0);
  });

  it('gri pine dokunmak satıra dokunmakla aynı (KK9b yolu): küçük yer kartı', async () => {
    await mudurnudaHazir();
    act(() => mockHarita.son.onPinBas?.('d:g-konak'));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Deneme Konağı');
  });
});

describe('#1332 KK3 → #1565: "Tüm {il}" ya da elle gezinme; stil hep açık', () => {
  it('"Tüm Bolu": stil `haritadan`, gri pin yok; haritadan dokunup ekleme (#909) bağlı', async () => {
    await mudurnudaHazir();
    fireEvent.press(hapBul('Tüm'));
    await solmaBitsin();
    expect(gri()).toHaveLength(0);
    expect(mockHarita.son.stil).toBe('haritadan');
    expect(googleYerleriAcik(mockHarita.son.stil)).toBe(true);
    expect(mockHarita.son.onYerBas).toEqual(expect.any(Function));
  });

  it('kategori seçiliyken bölge ve "Tüm {il}" stili değiştirmez (`haritadan:yemek`)', async () => {
    kur({ kategori: 'yemek' });
    fireEvent.press(hapBul('Mudurnu'));
    expect(mockHarita.son.stil).toBe('haritadan:yemek');
    fireEvent.press(hapBul('Tüm'));
    await solmaBitsin();
    expect(mockHarita.son.stil).toBe('haritadan:yemek');
  });
});

describe('#1332 KK3 gri kip geçişi (useGriGecisi)', () => {
  const g = (id: string): HaritaPini => v40Yerlesim({ pinler: v40DigerPinleri([G(id, 'Deneme', 'museum', 40.47, 31.21)], true), olcek: null, uzak: false })[0];
  const oneri: HaritaPini = { id: 'o:p1', tur: 'v40', v40Bicim: 'nokta', konum: { lat: 40.4, lng: 31.2 }, renk: '#000' };

  it('giriş: zemin hemen kapalı, gri pin 0\'dan 1\'e solar (öneri pinine dokunulmaz); toplam #921 kısa solma süresi', () => {
    const { result, rerender } = renderHook(({ acik, y }: { acik: boolean; y: HaritaPini[] }) => useGriGecisi(acik, y), { initialProps: { acik: false, y: [oneri] } });
    expect(result.current.zeminKapali).toBe(false);
    rerender({ acik: true, y: [oneri, g('g1')] });
    expect(result.current.zeminKapali).toBe(true);
    const opak = () => result.current.pinler.find((p) => p.id === 'd:g1')?.opaklik;
    expect(opak()).toBe(0);
    expect(result.current.pinler.find((p) => p.id === 'o:p1')).toBe(oneri);
    const adimlar: (number | undefined)[] = [];
    for (let i = 1; i <= GRI_SOLMA_ADIM; i++) {
      act(() => jest.advanceTimersByTime(GRI_SOLMA_MS / GRI_SOLMA_ADIM));
      adimlar.push(opak());
    }
    expect(adimlar).toEqual([0.333, 0.667, undefined]);
    expect(GRI_SOLMA_MS).toBeLessThanOrEqual(150);
  });

  it('çıkış: son gri pinler solarak gider, zemin solma bitene kadar kapalı kalır', () => {
    const { result, rerender } = renderHook(({ acik, y }: { acik: boolean; y: HaritaPini[] }) => useGriGecisi(acik, y), { initialProps: { acik: true, y: [oneri, g('g1')] } });
    rerender({ acik: false, y: [oneri] });
    expect(result.current.zeminKapali).toBe(true);
    expect(result.current.pinler.find((p) => p.id === 'd:g1')?.opaklik).toBe(0.667);
    for (let i = 0; i < GRI_SOLMA_ADIM; i++) act(() => jest.advanceTimersByTime(GRI_SOLMA_MS / GRI_SOLMA_ADIM));
    expect(result.current.zeminKapali).toBe(false);
    expect(result.current.pinler).toEqual([oneri]);
  });

  it('hareketi azalt: giriş ve çıkış anında', () => {
    mockAzalt.deger = true;
    const { result, rerender } = renderHook(({ acik, y }: { acik: boolean; y: HaritaPini[] }) => useGriGecisi(acik, y), { initialProps: { acik: false, y: [oneri] } });
    rerender({ acik: true, y: [oneri, g('g1')] });
    expect(result.current.pinler.find((p) => p.id === 'd:g1')?.opaklik).toBeUndefined();
    rerender({ acik: false, y: [oneri] });
    expect(result.current.zeminKapali).toBe(false);
    expect(result.current.pinler).toEqual([oneri]);
  });

  it('griSolmaOpakligi: giriş 0 → 1, çıkış 1 → 0', () => {
    expect([0, 1, 2].map((a) => griSolmaOpakligi('giris', a))).toEqual([0, 0.333, 0.667]);
    expect([0, 1, 2].map((a) => griSolmaOpakligi('cikis', a))).toEqual([0.667, 0.333, 0]);
  });
});

describe('#1332 KK1 · KK5 saf hesap: kip, stil, mapId', () => {
  it('v40GriKip: kategori ya da bölge seçiliyken açık; "Hepsi" + "Tüm {il}" / elle kapalı', () => {
    expect(v40GriKip(null, false)).toBe(false);
    expect(v40GriKip(null, true)).toBe(true);
    expect(v40GriKip('yemek', false)).toBe(true);
    expect(v40GriKip('yemek', true)).toBe(true);
  });

  it('v40DigerPinleri: gri kip kapalıyken boş', () => {
    expect(v40DigerPinleri(MUDURNU_DIGER, false)).toEqual([]);
    expect(v40DigerPinleri(MUDURNU_DIGER, true)).toHaveLength(MUDURNU_DIGER.length);
  });

  it('#1565 KK5 web: bütün hallerde yerler mapId (poi açık); `reuseMaps` yalnız haritadan stillerinde', () => {
    const haller = [null, 'yemek'].map((k) => v40HaritaStili(true, k as null | 'yemek'));
    for (const st of haller) expect(webMapId(st, 'YERLER_ID')).toBe('YERLER_ID');
    expect(haller).toEqual(['haritadan', 'haritadan:yemek']);
    expect(GEZI_ACIK).toBe('GEZI_ACIK');
  });
});
