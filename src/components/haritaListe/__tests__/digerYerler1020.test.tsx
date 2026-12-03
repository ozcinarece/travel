// #1020 Harita v38 (kanvas r48 `Harita_v38_TumYerler` · `Harita_v38_Liste`, not `nHarita38`): HaritaListe'de "Yakındaki diğer
// yerler" bölümü. KK5 ayraç + satırlar, KK4 satıra dokunuş küçük kart, KK6 sekme isteği süzer, KK7 tembel (bölüm görününce bir
// kez), KK8 tekrar yok, KK9 aynı bölge + sekme tek çağrı / günlük sınırda "Şu an gösterilemiyor", KK10 Google atfı ayraçta.
// Bütün yer adları ve kimlikleri uydurmadır (Google cevabı değil).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { BackHandler } from 'react-native';

import type { HaritaPini } from '@/components/harita/tipler';
import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import type { DigerYer } from '@/features/yerler/api';
import { t } from '@/i18n';

type Govde = { merkez: { lat: number; lng: number }; yaricapM: number; diger?: string };
const mockInvoke = jest.fn(async (_ad: string, _o: { body: Govde }): Promise<{ data: unknown; error: unknown }> => ({ data: { yerler: [] }, error: null }));
jest.mock('@/lib/supabase', () => ({ supabase: { functions: { invoke: (ad: string, o: { body: Govde }) => mockInvoke(ad, o) } } }));
const mockTamYer = jest.fn((..._a: unknown[]) => ({ data: undefined }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: (...a: unknown[]) => mockTamYer(...a) }));
type HaritaP = { onYerBas?: (id: string) => void; pinler?: HaritaPini[] };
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
];
const G = (id: string, ad: string, primary_type: string, lat = 40.738, lng = 31.605): DigerYer => ({ place_id: id, ad, lat, lng, primary_type });
const CEVAP: DigerYer[] = [
  G('g-muze', 'Deneme Müzesi', 'museum'),
  // KK8: önerilerimizde olan yer ve listedeki yer "diğer yerler"de çıkmaz.
  G('oneri-1', 'Örnek Çarşı', 'market'),
  G('g-liste', 'Listedeki Yer', 'cafe'),
  G('g-kafe', 'Deneme Kafe', 'cafe', 40.745, 31.62),
  G('g-lokanta', 'Deneme Pideci', 'restaurant', 40.733, 31.603),
];

let qc: QueryClient;
const sar = (el: ReactElement) => <QueryClientProvider client={qc}>{el}</QueryClientProvider>;

function kur(ek: Partial<Parameters<typeof HaritaListe>[0]> = {}) {
  const haritadan = { onEkle: jest.fn(), onCikar: jest.fn(), onAc: jest.fn(), onHata: jest.fn() };
  const ogeler = (e: Partial<Parameters<typeof HaritaListe>[0]>) => (
    <HaritaListe
      testID="kap"
      yerler={YERLER}
      kategoriler={['carsi', 'yemek', 'manzara']}
      ipucuAnahtari="test1020"
      kategori={null}
      onKategori={() => undefined}
      ilAdi="Bolu"
      otel={OTEL}
      merkez={OTEL}
      ilkMerkez={OTEL}
      ilkZoom={14}
      tz="Europe/Istanbul"
      listede={(id) => id === 'g-liste'}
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

const tutamak = () => screen.getByTestId('v33-tutamak');
/** Bölümün ayracı listenin içinde `y`'de ölçülür (liste kısa: kaymadan görünür). */
/**
 * Bölümün ayracı listenin içinde `y`'de: gerçek FlatList'teki gibi bölümün kendi `layout.y`'si 0 (altlık kendi sarmalayıcısında),
 * yeri listenin içerik boyundan (`onContentSizeChange`) çıkar — içerik = y + bölüm (300) + alt pay (16).
 */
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
const digerCagrilari = () => mockInvoke.mock.calls.filter(([ad, o]) => ad === 'places-nearby' && o.body.diger !== undefined);

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation(() => ({ remove: () => undefined }));
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  mockInvoke.mockReset();
  mockInvoke.mockImplementation(async () => ({ data: { yerler: CEVAP }, error: null }));
});
afterEach(() => {
  qc.clear();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('#1020 Yakındaki diğer yerler', () => {
  it('KK5 · KK10: önerilerin altında gri ayraç "YAKINDAKİ DİĞER YERLER · Google"; başlıkta "+ yakındaki her yer"', () => {
    kur();
    expect(screen.getByTestId('diger-ayrac')).toBeTruthy();
    expect(screen.getByText(t('kesfet.v38.digerBaslik'))).toBeTruthy();
    expect(screen.getByText(t('kesfet.v38.google'))).toBeTruthy();
    expect(screen.getByText(t('kesfet.v38.yakindakiHerYer'))).toBeTruthy();
    expect(tutamak().props.accessibilityLabel).toContain(t('kesfet.v38.yakindakiHerYerEtiket'));
  });

  it('KK7: sayfa kısa yükseklikteyken (yalnız başlık) istek yok; yarıma açılıp bölüm görününce bir kez istenir', async () => {
    kur();
    ayracOlc();
    await bekle();
    expect(digerCagrilari()).toHaveLength(0);
    fireEvent.press(tutamak());
    await bekle();
    expect(digerCagrilari()).toHaveLength(1);
    const g = digerCagrilari()[0][1].body;
    expect(g.diger).toBe('hepsi');
    // KK7: bölge merkezi (önerilerin ağırlık merkezi) ve yarıçapı (en uzak yer + pay, en az 1 km).
    expect(g.merkez.lat).toBeCloseTo((40.742 + 40.731) / 2, 5);
    expect(g.yaricapM).toBeGreaterThanOrEqual(1000);
  });

  it('KK7: bölüm listenin görünen alanının altındaysa kaydırılana kadar istenmez', async () => {
    kur();
    fireEvent.press(tutamak());
    ayracOlc(5000);
    await bekle();
    expect(digerCagrilari()).toHaveLength(0);
  });

  it('KK5 · KK8: satırlar gri ikon, ad, "tür · otele km", ince çerçeveli Ekle; önerilerde ve listede olan yer çıkmaz', async () => {
    kur();
    fireEvent.press(tutamak());
    ayracOlc();
    await bekle();
    expect(screen.getByTestId('diger-ad-g-muze')).toHaveTextContent('Deneme Müzesi');
    expect(screen.getByText(/^Müze · otele \d+ m$/)).toBeTruthy();
    expect(screen.getByText(/^Kafe · otele \d+ km$/)).toBeTruthy();
    expect(screen.queryByTestId('diger-oneri-1')).toBeNull();
    expect(screen.queryByTestId('diger-g-liste')).toBeNull();
    expect(screen.getByTestId('diger-ekle-g-muze')).toHaveTextContent(t('kesfet.v18.ekle'));
  });

  it('KK4: satıra dokunmak küçük yer kartını açar (ad dokunuştan, ayrıntı mevcut kart sorgusundan)', async () => {
    kur();
    fireEvent.press(tutamak());
    ayracOlc();
    await bekle();
    fireEvent.press(screen.getByTestId('diger-g-muze'));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Deneme Müzesi');
    expect(mockTamYer).toHaveBeenCalledWith('g-muze', 'Europe/Istanbul');
    expect(mockHarita.son.pinler?.find((p) => p.tur === 'google')).toEqual(expect.objectContaining({ konum: { lat: 40.738, lng: 31.605 } }));
  });

  it('KK5 · PRD §7: "+ Ekle" haritadan eklemenin yolunu yalnız kimlik, ad, konum ve birincil tiple çağırır (puan, saat, foto yok)', async () => {
    const { haritadan } = kur();
    fireEvent.press(tutamak());
    ayracOlc();
    await bekle();
    fireEvent.press(screen.getByTestId('diger-ekle-g-kafe'));
    expect(haritadan.onEkle).toHaveBeenCalledTimes(1);
    expect(haritadan.onEkle).toHaveBeenCalledWith(expect.objectContaining({ place_id: 'g-kafe', ad: 'Deneme Kafe', lat: 40.745, lng: 31.62, primary_type: 'cafe', puan: null, saatler: [], fotolar: [], foto_uri: null }));
  });

  it('KK7 (inceleme): bölümün kendi layout.y\'si 0 olsa da (gerçek FlatList) içerik uzunsa kaydırmadan istek yok; sekme ve hap değişimi de istemez', async () => {
    const r = kur();
    fireEvent.press(tutamak());
    act(() => screen.getByTestId('diger-bolum').props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: BOLUM_H } } }));
    await bekle();
    expect(digerCagrilari()).toHaveLength(0);
    act(() => fireEvent(screen.getByTestId('v33-liste'), 'contentSizeChange', 390, 5000));
    await bekle();
    r.yeniden({ kategori: 'yemek' });
    await bekle();
    expect(digerCagrilari()).toHaveLength(0);
    // Ayraç görünen alana girince (içerik kısalınca; kaydırma eşiği UI iş parçacığında, web görüntüsünde gerçek FlatList'le
    // denendi) bir kez istenir.
    act(() => fireEvent(screen.getByTestId('v33-liste'), 'contentSizeChange', 390, 200 + BOLUM_H + 16));
    await bekle();
    expect(digerCagrilari()).toHaveLength(1);
  });

  it('KK6 · KK9: bölge başına TEK çağrı (bütün türler); sekme istemcide süzer, sekme değişimi yeni çağrı yapmaz', async () => {
    const r = kur();
    fireEvent.press(tutamak());
    ayracOlc();
    await bekle();
    expect(screen.getByTestId('diger-g-muze')).toBeTruthy();
    r.yeniden({ kategori: 'yemek' });
    await bekle();
    expect(screen.getByTestId('diger-g-lokanta')).toBeTruthy();
    expect(screen.queryByTestId('diger-g-muze')).toBeNull();
    expect(screen.queryByTestId('diger-g-kafe')).toBeNull();
    r.yeniden({ kategori: 'tatli_kahve' });
    await bekle();
    expect(screen.getByTestId('diger-g-kafe')).toBeTruthy();
    r.yeniden({ kategori: null });
    await bekle();
    expect(digerCagrilari().map(([, o]) => o.body.diger)).toEqual(['hepsi']);
  });

  it('KK5: sekmede Google yeri yoksa bölüm çizilmez ve başlıkta "+ yakındaki her yer" yazmaz', async () => {
    const r = kur();
    fireEvent.press(tutamak());
    ayracOlc();
    await bekle();
    expect(screen.getByText(t('kesfet.v38.yakindakiHerYer'))).toBeTruthy();
    r.yeniden({ kategori: 'doga' });
    await bekle();
    expect(screen.queryByTestId('diger-ayrac')).toBeNull();
    expect(screen.queryByText(t('kesfet.v38.yakindakiHerYer'))).toBeNull();
  });

  it('KK6: Manzara sekmesinde (KK6 eşlemesinde yok) bölüm ve istek yok', async () => {
    kur({ kategori: 'manzara' });
    expect(screen.queryByTestId('diger-ayrac')).toBeNull();
    fireEvent.press(tutamak());
    await bekle();
    expect(digerCagrilari()).toHaveLength(0);
  });

  it('KK9: günlük Google sınırı (429) — bölüm "Şu an gösterilemiyor", yeniden denenmez', async () => {
    mockInvoke.mockImplementation(async () => ({ data: null, error: { context: { status: 429 } } }));
    kur();
    fireEvent.press(tutamak());
    ayracOlc();
    await bekle();
    await bekle();
    expect(screen.getByTestId('diger-gosterilemiyor')).toHaveTextContent(t('kesfet.v38.gosterilemiyor'));
    expect(digerCagrilari()).toHaveLength(1);
    expect(screen.queryByText(t('kesfet.v38.yakindakiHerYer'))).toBeNull();
  });

  it('KK7: elle gezinmede (bölge seçili değil) ve haritadan ekleme olmayan ekranda bölüm yok', () => {
    kur({ haritadan: null });
    expect(screen.queryByTestId('diger-ayrac')).toBeNull();
    kur({ ilAdi: null });
    expect(screen.queryByTestId('diger-ayrac')).toBeNull();
  });
});
