// #1285 KK9b (UX önerileri kanvası r52 `Harita_v40_Kategori` · `_PinDili` "Google'ın yeri"): kategori seçiliyken zeminin Google
// yer etiketleri (`poi`) kapanır; o kategorinin "Yakındaki diğer yerler" satırları (#1020, listede zaten çekilen) haritada gri
// Google pini. "Hepsi"de zemin bugünkü gibi, gri pin yok. Liste = harita: liste satırı = nokta + pin + gri pin. Yeni Google isteği
// yok. Bütün yer adları ve kimlikleri uydurmadır (Google cevabı değil).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { BackHandler } from 'react-native';

import { bolgeHesapla, v40Z } from '@/components/harita/geo';
import { haritaStili, HARITADAN_HARITA_STILI, HARITADAN_KATEGORI_STILI, googleYerleriAcik, webMapId, GEZI_ACIK } from '@/components/harita/haritaStili';
import { e2eIsareti } from '@/components/harita/Harita.web';
import { PinIcerigi } from '@/components/harita/PinIcerigi';
import type { HaritaPini, HaritaProps } from '@/components/harita/tipler';
import { GRI_SOLMA_ADIM } from '@/components/haritaListe/griGecisi';
import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import type { DigerYer } from '@/features/yerler/api';
import { v40DigerPinleri, v40GoogleIsaretleri, v40GriKip, v40HaritaStili, v40OneriIsaretleri, v40OneriPini, v40Yerlesim } from '@/features/yerler/haritaV40';
import { t } from '@/i18n';
import { haritaV40 } from '@/theme';

type Govde = { merkez: { lat: number; lng: number }; yaricapM: number; diger?: string };
const mockInvoke = jest.fn(async (_ad: string, _o: { body: Govde }): Promise<{ data: unknown; error: unknown }> => ({ data: { yerler: [] }, error: null }));
jest.mock('@/lib/supabase', () => ({ supabase: { functions: { invoke: (ad: string, o: { body: Govde }) => mockInvoke(ad, o) } } }));
const mockTamYer = jest.fn((..._a: unknown[]) => ({ data: undefined }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: (...a: unknown[]) => mockTamYer(...a) }));
type HaritaP = Pick<HaritaProps, 'stil' | 'onPinBas' | 'onBolgeDegisti'> & { pinler?: HaritaPini[] };
const mockHarita: { son: HaritaP } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaP) => {
    mockHarita.son = p;
    return null;
  },
}));

const OTEL = { lat: 40.735, lng: 31.607 };
const YERLER: HaritaListeYeri[] = [
  { place_id: 'oneri-1', ad: 'Örnek Çarşı', no: 1, lat: 40.742, lng: 31.611, ilce: 'Merkez', kategori: 'carsi', kategoriAdi: 'Çarşı' },
  { place_id: 'oneri-2', ad: 'Örnek Lokanta', no: 2, lat: 40.731, lng: 31.6, ilce: 'Merkez', kategori: 'yemek', kategoriAdi: 'Yemek' },
  { place_id: 'oneri-3', ad: 'Örnek Kebapçı', no: 3, lat: 40.7335, lng: 31.6045, ilce: 'Merkez', kategori: 'yemek', kategoriAdi: 'Yemek' },
];
const G = (id: string, ad: string, primary_type: string, lat: number, lng: number): DigerYer => ({ place_id: id, ad, lat, lng, primary_type });
const SEKME_CEVABI: Record<string, DigerYer[]> = {
  hepsi: [G('g-muze', 'Deneme Müzesi', 'museum', 40.738, 31.605), G('g-lokanta', 'Deneme Pideci', 'restaurant', 40.733, 31.603)],
  yemek: [
    G('g-lokanta', 'Deneme Pideci', 'restaurant', 40.733, 31.603),
    G('g-lokanta-2', 'Deneme Köfteci', 'restaurant', 40.7365, 31.609),
    // Önerilerimizde olan yer "diğer yerler"de (ve haritada gri pin olarak) çıkmaz.
    G('oneri-2', 'Örnek Lokanta', 'restaurant', 40.731, 31.6),
    G('g-lokanta-3', 'Deneme Dönerci', 'restaurant', 40.7332, 31.6031),
  ],
};

let qc: QueryClient;
const sar = (el: ReactElement) => <QueryClientProvider client={qc}>{el}</QueryClientProvider>;

function kur(ek: Partial<Parameters<typeof HaritaListe>[0]> = {}) {
  const haritadan = { onEkle: jest.fn(), onCikar: jest.fn(), onAc: jest.fn(), onHata: jest.fn() };
  const ogeler = (e: Partial<Parameters<typeof HaritaListe>[0]>) => (
    <HaritaListe
      testID="kap"
      yerler={YERLER}
      kategoriler={['carsi', 'yemek']}
      ipucuAnahtari="test1285kk9b"
      kategori={null}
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
      {...e}
    />
  );
  const r = render(sar(ogeler(ek)));
  act(() => {
    r.getByTestId('kap').props.onLayout({ nativeEvent: { layout: { width: 390, height: 760, x: 0, y: 0 } } });
  });
  return { ...r, haritadan, yeniden: (e: Partial<Parameters<typeof HaritaListe>[0]>) => r.rerender(sar(ogeler({ ...ek, ...e }))) };
}

const BOLUM_H = 300;
const ayracOlc = (y = 120) =>
  act(() => {
    screen.queryByTestId('diger-bolum')?.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: BOLUM_H } } });
    fireEvent(screen.getByTestId('v33-liste'), 'contentSizeChange', 390, y + BOLUM_H + 16);
  });
const bekle = async () => {
  await act(async () => {
    await Promise.resolve();
  });
  await act(async () => {
    jest.advanceTimersByTime(50);
    await Promise.resolve();
  });
};
const bolgeye = (km: number) => act(() => mockHarita.son.onBolgeDegisti?.(bolgeHesapla(OTEL, km / 111.32, km / 111.32 / 2)));
const pinler = () => mockHarita.son.pinler ?? [];
const placesCagrilari = () => mockInvoke.mock.calls.filter(([ad]) => ad.startsWith('places-'));
/** Listede görünen satırlar: önerilerimiz (`satir-`) ve "Yakındaki diğer yerler" (`diger-ad-`). */
const oneriSatirlari = () => screen.queryAllByTestId(/^satir-/).map((s) => String(s.props.testID).slice('satir-'.length));
const digerSatirlari = () => screen.queryAllByTestId(/^diger-ad-/).map((s) => String(s.props.testID).slice('diger-ad-'.length));

/** Yemek sekmesi seçili, bölüm görünmüş ve sonuçları gelmiş ekran. */
async function yemekteHazir(km = 2) {
  const r = kur({ kategori: 'yemek' });
  fireEvent.press(screen.getByTestId('v33-tutamak'));
  ayracOlc();
  await bekle();
  bolgeye(km);
  return r;
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation(() => ({ remove: () => undefined }));
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  mockInvoke.mockReset();
  mockInvoke.mockImplementation(async (_ad, o) => ({ data: { yerler: SEKME_CEVABI[o.body.diger ?? ''] ?? [] }, error: null }));
  mockTamYer.mockClear();
});
afterEach(() => {
  qc.clear();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('#1285 KK9b HaritaListe: kategori seçiliyken Google yerleri gri pin', () => {
  it('"Hepsi"de zemin bugünkü gibi (Google yer etiketleri açık), gri pin yok', async () => {
    kur();
    fireEvent.press(screen.getByTestId('v33-tutamak'));
    ayracOlc();
    await bekle();
    bolgeye(2);
    expect(digerSatirlari().length).toBeGreaterThan(0);
    expect(mockHarita.son.stil).toBe('haritadan');
    expect(v40GoogleIsaretleri(pinler())).toHaveLength(0);
  });

  it('kategori seçiliyken zeminin Google yer etiketleri kapalı (`haritadanKategori`)', async () => {
    await yemekteHazir();
    expect(mockHarita.son.stil).toBe('haritadanKategori');
  });

  it('haritadan ekleme olmayan ekranda stil değişmez (açık stil)', () => {
    kur({ haritadan: null, kategori: 'yemek' });
    expect(mockHarita.son.stil).toBeUndefined();
  });

  // Bütün yerler kadrajda (kadrajın dışındaki pinin çizilmemesi #1285 KK3 testinde, `haritaSecili908`).
  it.each([2, 6, 40])('liste = harita (%i km): liste satırı sayısı = nokta + pin (önerilerimiz) + gri pin (diğer yerler)', async (km) => {
    await yemekteHazir(km);
    const oneriler = oneriSatirlari();
    const digerler = digerSatirlari();
    expect(oneriler.sort()).toEqual(['oneri-2', 'oneri-3']);
    // Önerilerde olan yer diğer yerlerde (ve gri pinde) yok.
    expect(digerler.sort()).toEqual(['g-lokanta', 'g-lokanta-2', 'g-lokanta-3']);
    const oneriIsaretleri = v40OneriIsaretleri(pinler());
    const griIsaretler = v40GoogleIsaretleri(pinler());
    expect(oneriIsaretleri.length + griIsaretler.length).toBe(oneriler.length + digerler.length);
    expect(oneriIsaretleri.map((p) => p.id.slice(2)).sort()).toEqual(oneriler.sort());
    expect(griIsaretler.map((p) => p.id.slice(2)).sort()).toEqual(digerler.sort());
    // Gri pin ya ad + gri daire ya gri nokta; gizlenen yok.
    for (const p of griIsaretler) expect(['google', 'googleNokta']).toContain(p.v40Bicim);
  });

  it('adlı gri pin: gri daire + gri ad; adı sığmayan gri noktaya iner, öneri adını korur', async () => {
    await yemekteHazir(6);
    const g = v40GoogleIsaretleri(pinler());
    const adli = g.find((p) => p.id === 'd:g-lokanta-2');
    expect(adli).toEqual(expect.objectContaining({ v40Bicim: 'google', ad: 'Deneme Köfteci', renk: haritaV40.googlePin }));
    // "Deneme Pideci" ve "Deneme Dönerci" öneri "Örnek Kebapçı"nın dibinde: öneri adı önce yerleşir, Google yerinden biri noktaya iner.
    expect(pinler().find((p) => p.id === 'o:oneri-3')).toEqual(expect.objectContaining({ v40Bicim: 'pin', ad: 'Örnek Kebapçı' }));
    expect(g.filter((p) => p.v40Bicim === 'googleNokta').length).toBeGreaterThan(0);
  });

  it('Ek Google isteği yok: gri pinler listedekiyle aynı tek sorgudan; #1285 KK6a: kategori seçiliyken bölüm görünmeden gelir', async () => {
    kur({ kategori: 'yemek' });
    bolgeye(2);
    await bekle();
    // KK6a: gri kipte sorgu hemen (sürüklemeden gri pin); #1020'nin aynı çağrısı (bölge + sekme başına bir).
    expect(placesCagrilari()).toHaveLength(1);
    expect(v40GoogleIsaretleri(pinler()).length).toBe(3);
    // Bölüm görününce ikinci çağrı yok; haritaya çizmek de çağrı yapmaz.
    fireEvent.press(screen.getByTestId('v33-tutamak'));
    ayracOlc();
    await bekle();
    bolgeye(3);
    await bekle();
    expect(v40GoogleIsaretleri(pinler()).length).toBe(3);
    expect(placesCagrilari()).toHaveLength(1);
    expect(placesCagrilari()[0][1].body.diger).toBe('yemek');
  });

  it('gri pine dokunmak listedeki satıra dokunmakla aynı: küçük yer kartı, ad dokunuştan; gri pin kırmızı damlaya döner', async () => {
    await yemekteHazir(1);
    act(() => mockHarita.son.onPinBas?.('d:g-lokanta-2'));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Deneme Köfteci');
    expect(mockTamYer).toHaveBeenCalledWith('g-lokanta-2', 'Europe/Istanbul');
    expect(pinler().find((p) => p.tur === 'google')).toEqual(expect.objectContaining({ konum: { lat: 40.7365, lng: 31.609 } }));
    expect(pinler().some((p) => p.id === 'd:g-lokanta-2')).toBe(false);
  });

  it('"Hepsi"ye dönünce gri pinler kalkar, zemin yeniden açılır', async () => {
    const r = await yemekteHazir();
    expect(v40GoogleIsaretleri(pinler()).length).toBeGreaterThan(0);
    r.yeniden({ kategori: null });
    // #1332 KK3: gri pinler kısa solmayla gider; zemin solma bitince açılır.
    expect(mockHarita.son.stil).toBe('haritadanKategori');
    for (let i = 0; i <= GRI_SOLMA_ADIM; i++) await bekle();
    expect(v40GoogleIsaretleri(pinler())).toHaveLength(0);
    expect(mockHarita.son.stil).toBe('haritadan');
  });
});

describe('#1285 KK9b saf hesap', () => {
  const satirlar = SEKME_CEVABI.yemek.filter((y) => !y.place_id.startsWith('oneri'));

  it('v40HaritaStili: Hepsi `haritadan`, kategori `haritadanKategori`, haritadansız ekran açık', () => {
    expect(v40HaritaStili(true, v40GriKip(null, false))).toBe('haritadan');
    expect(v40HaritaStili(true, v40GriKip('yemek', false))).toBe('haritadanKategori');
    expect(v40HaritaStili(false, v40GriKip('yemek', false))).toBeUndefined();
  });

  it('native stil: kategori stilinde `poi` etiketleri (park adı dahil) kapalı, zemin `haritadan` ile aynı; Hepsi\'de açık', () => {
    const son = (stil: readonly { featureType?: string; elementType?: string; stylers: object[] }[], f: string, e: string) =>
      [...stil].reverse().find((k) => k.featureType === f && k.elementType === e)?.stylers;
    expect(son(haritaStili('haritadanKategori'), 'poi', 'labels')).toEqual([{ visibility: 'off' }]);
    expect(son(haritaStili('haritadanKategori'), 'poi.park', 'labels')).toEqual([{ visibility: 'off' }]);
    expect(son(haritaStili('haritadan'), 'poi', 'labels')).toEqual([{ visibility: 'on' }]);
    expect(son(haritaStili('haritadan'), 'poi.park', 'labels')).toEqual([{ visibility: 'on' }]);
    // Zemin (renkler, park yeşili) aynı: kategori stili `haritadan`ın üstüne yalnız iki kapatma.
    expect(HARITADAN_KATEGORI_STILI.slice(0, HARITADAN_HARITA_STILI.length)).toEqual(HARITADAN_HARITA_STILI);
    expect(HARITADAN_KATEGORI_STILI).toHaveLength(HARITADAN_HARITA_STILI.length + 2);
  });

  it('native `showsPointsOfInterests`: yalnız `haritadan`da açık', () => {
    expect(googleYerleriAcik('haritadan')).toBe(true);
    expect(googleYerleriAcik('haritadanKategori')).toBe(false);
    expect(googleYerleriAcik(undefined)).toBe(false);
  });

  it('web: kategori seçiliyken `poi`\'nin kapalı olduğu GEZI_ACIK mapId (stil JSON\'u mapId\'li haritada uygulanmaz)', () => {
    expect(webMapId('haritadan', 'YERLER_ID')).toBe('YERLER_ID');
    expect(webMapId('haritadanKategori', 'YERLER_ID')).toBe(GEZI_ACIK);
  });

  it('v40DigerPinleri: Hepsi\'de boş; kategoride satırların aynısı aynı sırada, gri; seçili Google yeri hariç', () => {
    expect(v40DigerPinleri(satirlar, v40GriKip(null, false))).toEqual([]);
    const p = v40DigerPinleri(satirlar, true);
    expect(p.map((x) => x.id)).toEqual(['d:g-lokanta', 'd:g-lokanta-2', 'd:g-lokanta-3']);
    expect(p[0]).toEqual(expect.objectContaining({ tur: 'v40', v40Bicim: 'google', renk: haritaV40.googlePin, ad: 'Deneme Pideci', erisim: t('kesfet.v40.googleYeriEtiket', { ad: 'Deneme Pideci' }) }));
    expect(v40DigerPinleri(satirlar, true, 'g-lokanta-2').map((x) => x.id)).toEqual(['d:g-lokanta', 'd:g-lokanta-3']);
  });

  it('yerleşim: gri pin öncelikte en sonda — önerinin adını ve noktasını hiç kapatmaz; gizlenmez (gri noktaya iner)', () => {
    const oneri = v40OneriPini({ place_id: 'o1', ad: 'Örnek Kebapçı', no: 1, lat: 40.7335, lng: 31.6045, ilce: null, kategori: 'yemek' }, { enSevilen: false });
    // Google yeri önerinin tam üstünde ve adının yolunda.
    const gri = v40DigerPinleri([G('g1', 'Deneme Pideci', 'restaurant', 40.7335, 31.6046)], true);
    const sonuc = v40Yerlesim({ pinler: [...gri, oneri], olcek: 20000, uzak: false });
    expect(sonuc.find((p) => p.id === 'o:o1')).toEqual(expect.objectContaining({ v40Bicim: 'pin', ad: 'Örnek Kebapçı' }));
    expect(sonuc.find((p) => p.id === 'd:g1')).toEqual(expect.objectContaining({ v40Bicim: 'googleNokta', renk: haritaV40.googleNokta }));
    expect(sonuc.find((p) => p.id === 'd:g1')?.ad).toBeUndefined();
    // Yalnızken adlı gri pin.
    expect(v40Yerlesim({ pinler: gri, olcek: 20000, uzak: false })[0]).toEqual(expect.objectContaining({ v40Bicim: 'google', ad: 'Deneme Pideci' }));
    // Ölçek yokken (bölge bilinmiyor) ve uzakta gri nokta.
    expect(v40Yerlesim({ pinler: gri, olcek: null, uzak: false })[0].v40Bicim).toBe('googleNokta');
    expect(v40Yerlesim({ pinler: gri, olcek: 20000, uzak: true })[0].v40Bicim).toBe('googleNokta');
  });

  it('web e2e işareti: gri pin ve gri nokta `harita-diger-{biçim}-{place_id}` (test kullanıcısı liste = harita sayar)', () => {
    const [gri] = v40DigerPinleri([G('g1', 'Deneme Pideci', 'restaurant', 40.7, 31.6)], true);
    expect(e2eIsareti(gri)).toBe('harita-diger-google-g1');
    expect(e2eIsareti(v40Yerlesim({ pinler: [gri], olcek: null, uzak: false })[0])).toBe('harita-diger-googleNokta-g1');
  });

  it('çizim sırası: gri pin ve gri nokta önerilerin (noktalar dahil) altında', () => {
    expect(v40Z({ v40Bicim: 'google' })).toBeLessThan(v40Z({ v40Bicim: 'nokta' }));
    expect(v40Z({ v40Bicim: 'googleNokta' })).toBeLessThan(v40Z({ v40Bicim: 'google' }));
  });

  it('görünüm (kanvas `Harita_v40_Kategori`): 16 pt gri daire %85 + gri ad 11/600; gri nokta 12 pt %80', () => {
    const [gri] = v40DigerPinleri([G('g1', 'Deneme Pideci', 'restaurant', 40.7, 31.6)], true);
    const r = render(<PinIcerigi pin={gri} />);
    const daire = r.getByTestId('v40-google');
    expect(daire).toHaveStyle({ width: 16, height: 16, borderRadius: 8, backgroundColor: '#5F6B7A', opacity: 0.85 });
    expect(r.getByTestId('v40-google-ad')).toHaveTextContent('Deneme Pideci');
    r.unmount();
    const [nokta] = v40Yerlesim({ pinler: [gri], olcek: null, uzak: false });
    const n = render(<PinIcerigi pin={nokta} />);
    expect(n.getByTestId('v40-google-nokta')).toHaveStyle({ width: 12, height: 12, backgroundColor: '#9AA0A6', opacity: 0.8, borderWidth: 2 });
    expect(n.queryByTestId('v40-google-ad')).toBeNull();
  });
});
