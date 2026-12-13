// #1056 (Ece canlı, 3 Aralık 11:55): sihirbazın "Neleri görmek istersin?" haritası Yer ekle haritasıyla aynı bileşen ve kurallar.
// KK1: `haritadan` stili + Google yerine dokunma (küçük kart); KK2: "Tüm Bolu"da ilçeler dahil bütün öneriler haritada ve listede,
// açılış kadrajı hepsini kapsar, bölge hapı o bölgeye yakınlaştırır, hap sayısı = liste sayısı (#1049); KK3: listedeki yerler
// haritada turuncu tikli, otel en üstte; KK4: gerçek Bolu il listesiyle (`icerik/iller/bolu.json`) ≥ 20 yer, ≥ 4 ilçe.
// Dosyada konum yok (konum OSM'den ya da Google'dan, yalnız veritabanında): her satıra ilçesinin bilinen yerleşimine göre
// YAKLAŞIK, elle yazılmış bir nokta verilir (Google verisi değil; tohum gruplaması gerçek ilçe dağılımına yakın kalsın diye).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';

import type { HaritaPini, HaritaSigdirma } from '@/components/harita/tipler';
import { pinZ } from '@/components/harita/geo';
import { AdimIlOnerileri } from '@/components/sihirbaz/AdimIlOnerileri';
import { AdimOnerilenler } from '@/components/sihirbaz/AdimOnerilenler';
import type { IlYeri } from '@/features/icerik/ilOnerileri';
import type { IlKategori } from '@/features/yonetim/ilOneri';
import { hafifOnbellek, useOnbellekAdlari } from '@/features/yerler/api';
import { bolgeKadrajNoktalari } from '@/features/yerler/haritaV40';
import { t } from '@/i18n';
import { BOLU_NOKTA, BOLU_SATIRLARI } from '@/testYardim/ilFiksturu';


jest.mock('@/lib/supabase', () => ({ supabase: {} }));
type Sorgu = { data?: unknown };
const mockTamYer = jest.fn((..._a: unknown[]): Sorgu => ({ data: undefined }));
// #1285 KK6a: bölge ya da kategori seçiliyken "Yakındaki diğer yerler" sorgusu hemen kurulur; burada QueryClient yok, sonuç boş.
jest.mock('@/features/yerler/api', () => ({
  ...jest.requireActual<object>('@/features/yerler/api'),
  useTamYer: (...a: unknown[]) => mockTamYer(...a),
  useDigerYerler: () => ({ data: undefined, isError: false, isFetching: false }),
}));
type HaritaP = { stil?: string; onYerBas?: (id: string) => void; onPinBas?: (id: string) => void; onBolgeDegisti?: (b: { merkez: { lat: number; lng: number }; latDelta: number; lngDelta: number; zoom: number }) => void; pinler?: HaritaPini[]; sigdir?: HaritaSigdirma };
const mockHarita: { son: HaritaP } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaP) => {
    mockHarita.son = p;
    return null;
  },
}));
let mockOteller: unknown[] = [];
jest.mock('@/features/konaklama/sorgular', () => ({ useKonaklamalar: () => ({ data: mockOteller }) }));
jest.mock('@/features/mekanlar/sorgular', () => ({
  useMekanEkle: () => ({ mutateAsync: jest.fn(async () => undefined) }),
  useMekanSil: () => ({ mutateAsync: jest.fn(async () => undefined) }),
}));
jest.mock('@/features/sihirbaz/onerilenler', () => ({
  ...jest.requireActual<object>('@/features/sihirbaz/onerilenler'),
  useOnerilenler: () => ({ liste: [], yukleniyor: false, hata: false, tamami: true, merkezsizBos: false }),
}));

// Yaklaşık noktalar ve gerçek satırlar: tek fikstür (`testYardim/ilFiksturu`).
const NOKTA = BOLU_NOKTA;
const SATIRLAR = BOLU_SATIRLARI;
/** `konumsuzOsmsuz`: OSM'siz satır konumsuz (Google konumu henüz dolmamış yayındaki liste, #974/#984). */
function boluListesi(konumsuzOsmsuz = false): IlYeri[] {
  return SATIRLAR.map((y) => {
    const n = NOKTA[y.sira];
    const konumlu = !!n && (!konumsuzOsmsuz || !!y.osm);
    // Test kimliği: `bolu-<sira>` (dosyadaki place_id kullanılmaz; yalnız varlığı: kimliksiz satır düzene girmez).
    return { id: `y${y.sira}`, sira: y.sira, ad: y.ad, kategori: y.kategori as IlKategori, ilce: y.ilce, merkeze_km: y.merkeze_km, neden: null, place_id: y.place_id ? `bolu-${y.sira}` : null, primary_type: null, lat: konumlu ? n[0] : null, lng: konumlu ? n[1] : null };
  });
}
const ILCE = new Map<string, string>(SATIRLAR.map((y) => [`bolu-${y.sira}`, y.ilce ?? '']));
const SEYAHAT = { id: 't1', name: 'Bolu', city_label: 'Bolu', lat: 40.735, lng: 31.607, tz: 'Europe/Istanbul' } as never;

function ciz(p: Partial<Parameters<typeof AdimIlOnerileri>[0]> = {}) {
  return render(<AdimIlOnerileri seyahat={SEYAHAT} yerler={boluListesi()} havuz={[] as never} ilAdi="Bolu" onHata={jest.fn()} onAc={jest.fn()} listeHazir {...p} />);
}
// HaritaListe kabının ölçüsü (alt sayfa ve kadraj payları için).
function olc() {
  // HaritaListe'nin kökü: ağaçtaki ilk `onLayout`lu yerel görünüm.
  const kap = screen.UNSAFE_root.findAll((n) => typeof n.type === 'string' && typeof n.props.onLayout === 'function')[0];
  act(() => {
    kap.props.onLayout({ nativeEvent: { layout: { width: 390, height: 760, x: 0, y: 0 } } });
  });
}
/** Alt sayfa listesinin verisi (FlatList sanallaştırdığı için satırlar yerine veri). */
function listeVerisi(): { place_id: string }[] {
  const l = screen.UNSAFE_root.findAll((n) => Array.isArray(n.props.data) && typeof n.props.renderItem === 'function');
  return (l[0]?.props.data ?? []) as { place_id: string }[];
}
const pinler = () => mockHarita.son.pinler ?? [];
const yerPinleri = () => pinler().filter((p) => p.id.startsWith('o:') || p.id.startsWith('m:'));
const ilceleri = (ids: readonly string[]) => new Set(ids.map((id) => ILCE.get(id)).filter(Boolean));
/** Bolu ilinin tamamı (~110 km): uzak seviye. */
const IL_BOLGESI = { merkez: { lat: 40.67, lng: 31.43 }, latDelta: 0.75, lngDelta: 1.6, zoom: 8.5 };

beforeEach(() => {
  jest.useFakeTimers();
  mockOteller = [];
  mockTamYer.mockImplementation(() => ({ data: undefined }));
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('#1056 KK1: sihirbaz haritası = Yer ekle haritası', () => {
  it('il listesinde ve il listesi olmayan yerde `haritadan` stili, Google yerine dokunma açık', () => {
    ciz();
    expect(mockHarita.son.stil).toBe('haritadan');
    expect(typeof mockHarita.son.onYerBas).toBe('function');
    render(<AdimOnerilenler seyahat={SEYAHAT} rehberSehir={undefined} havuz={[] as never} onHata={jest.fn()} onAc={jest.fn()} />);
    expect(mockHarita.son.stil).toBe('haritadan');
    expect(typeof mockHarita.son.onYerBas).toBe('function');
  });

  it('Google yerine dokununca küçük yer kartı (Ekle + Ayrıntı); bölge seçiliyken "Yakındaki diğer yerler" (Yer ekle kuralı)', () => {
    const GOOGLE = { place_id: 'test-google-1', ad: 'Örnek Kafe', lat: 40.738, lng: 31.605, primary_type: 'cafe', puan: null, puan_sayisi: null, acik: null, kapanis: null, acilis: null, saatler: [], bugun: null, adres: null, ozet: null, foto_uri: null, fotolar: [], google_maps_uri: null };
    mockTamYer.mockImplementation((id) => ({ data: id === GOOGLE.place_id ? GOOGLE : undefined }));
    ciz();
    olc();
    act(() => mockHarita.son.onYerBas?.(GOOGLE.place_id));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Kafe');
    expect(pinler().some((p) => p.tur === 'google')).toBe(true);
    fireEvent.press(screen.getByTestId('v33-kart-kapat'));
    // Merkez hapı seçiliyken liste "+ yakındaki her yer" ile biter (#1020 KK7).
    fireEvent.press(screen.getByText(/^Merkez · \d+$/));
    expect(screen.getByText(t('kesfet.v38.yakindakiHerYer'))).toBeTruthy();
  });
});

describe('#1056 KK2 · KK4: Bolu ile "Tüm Bolu" (gerçek il listesi)', () => {
  it('KK4: ≥ 20 yer, ≥ 4 ilçe haritada ve listede; hap = liste = başlık sayısı; açılış kadrajı hepsini kapsar', () => {
    const yerler = boluListesi();
    const kimlikli = yerler.filter((y) => y.place_id);
    const konumlu = kimlikli.filter((y) => y.lat !== null);
    ciz();
    olc();
    // Liste: kimlikli her yer (konumsuz da) — hap ve başlık aynı sayı (#1049 `oneriSayisi`).
    const veri = listeVerisi().map((y) => y.place_id);
    expect(veri).toHaveLength(kimlikli.length);
    expect(veri.length).toBeGreaterThanOrEqual(20);
    expect(ilceleri(veri).size).toBeGreaterThanOrEqual(4);
    expect(screen.getByText(`Tüm Bolu · ${kimlikli.length}`)).toBeTruthy();
    expect(screen.getByText(`Bolu'da ${kimlikli.length} öneri`)).toBeTruthy();
    // Harita (orta seviye, açılış): konumlu her öneri kendi pininde; ilçe yerleri (Göynük, Abant, Mudurnu, Yedigöller) dahil.
    const haritada = yerPinleri().map((p) => p.id.slice(2));
    expect(haritada).toHaveLength(konumlu.length);
    expect(ilceleri(haritada).size).toBeGreaterThanOrEqual(4);
    for (const ad of ['Göynük', 'Abant Gölü', 'Mudurnu Arasta Çarşısı', 'Yedigöller Milli Parkı']) expect(pinler().some((p) => p.hapMetin === ad)).toBe(true);
    // Açılış kadrajı: bütün konumlu öneriler (#1057 ek (a): sınır kutusu + %10, köşeleri).
    const [gb, kd] = mockHarita.son.sigdir!.noktalar;
    for (const y of konumlu) expect(y.lat! > gb.lat && y.lat! < kd.lat && y.lng! > gb.lng && y.lng! < kd.lng).toBe(true);
  });

  it('KK2: il görünümünde (uzak) bütün konumlu yerler pin ya da hap sayısında; ≥ 4 ilçe (#1057 ek (b): bölge kümesi yok, kalabalık yığın hapı)', () => {
    const konumlu = boluListesi().filter((y) => y.place_id && y.lat !== null);
    ciz();
    olc();
    act(() => mockHarita.son.onBolgeDegisti?.(IL_BOLGESI));
    const kumeler = pinler().filter((p) => p.tur === 'bolge');
    // "Tüm Bolu"da bölge kümesi (`b:`) yok; haplar v39 yığın hapı (`y:`, 26 pt sınırına sığmayan kalabalık).
    for (const k of kumeler) expect(k.id.startsWith('y:')).toBe(true);
    const kumede = kumeler.reduce((n, p) => n + Number(p.etiket), 0);
    const tekil = yerPinleri().map((p) => p.id.slice(2));
    expect(kumede + tekil.length).toBe(konumlu.length);
    expect(kumede + tekil.length).toBeGreaterThanOrEqual(20);
    const ilceAdlari = new Set([...ilceleri(tekil), ...kumeler.map((p) => p.hapMetin)]);
    expect(ilceAdlari.size).toBeGreaterThanOrEqual(4);
  });

  it('KK2: bölge hapına dokununca harita o bölgeye sığar; hap sayısı = o bölgenin liste sayısı', () => {
    ciz();
    olc();
    const hap = screen.getByText(/^Göynük · \d+$/);
    const n = Number(/(\d+)$/.exec(String(hap.props.children))![1]);
    fireEvent.press(hap);
    const veri = listeVerisi().map((y) => y.place_id);
    expect(veri).toHaveLength(n);
    expect(new Set(veri.map((id) => ILCE.get(id)))).toEqual(new Set(['Göynük']));
    // #1323: kadraj bölgenin ortasında (yerlerin ortancası) iki köşe. #1374: Göynük'ün iki gölü bölgenin ortancasından 7 km'den
    // uzak (8 yerin 2'si: en çok 2 ve dörtte bir): kadrajı genişletmez, kasabadaki bütün yerler içeride. Göller listede kalır.
    const kose = mockHarita.son.sigdir!.noktalar;
    const satirlar = listeVerisi() as unknown as { ad: string; lat: number; lng: number }[];
    const yerler = satirlar.map((y) => ({ lat: y.lat, lng: y.lng }));
    expect(kose).toEqual(bolgeKadrajNoktalari(yerler));
    const [g, k, b, d] = [Math.min(...kose.map((x) => x.lat)), Math.max(...kose.map((x) => x.lat)), Math.min(...kose.map((x) => x.lng)), Math.max(...kose.map((x) => x.lng))];
    const icerde = (y: { lat: number; lng: number }) => y.lat >= g - 1e-9 && y.lat <= k + 1e-9 && y.lng >= b - 1e-9 && y.lng <= d + 1e-9;
    expect(satirlar.filter((y) => !icerde(y)).map((y) => y.ad).sort()).toEqual(['Sünnet Gölü Tabiat Parkı', 'Çubuk Gölü'].sort());
    expect(screen.getByText(`Göynük'te ${n} öneri`)).toBeTruthy();
  });

  it('KK2 · kök neden: OSM\'siz satırların konumu dolmamışsa (yayındaki liste) liste yine hepsini sayar, harita yalnız konumluları çizebilir — yine ≥ 20 yer, ≥ 4 ilçe', () => {
    const yerler = boluListesi(true);
    const kimlikli = yerler.filter((y) => y.place_id);
    const konumlu = kimlikli.filter((y) => y.lat !== null);
    ciz({ yerler });
    olc();
    expect(listeVerisi()).toHaveLength(kimlikli.length);
    expect(screen.getByText(`Tüm Bolu · ${kimlikli.length}`)).toBeTruthy();
    const haritada = yerPinleri().map((p) => p.id.slice(2));
    expect(haritada).toHaveLength(konumlu.length);
    expect(konumlu.length).toBeLessThan(kimlikli.length);
    expect(haritada.length).toBeGreaterThanOrEqual(20);
    expect(ilceleri(haritada).size).toBeGreaterThanOrEqual(4);
  });
});

describe('#1056 KK3: geziyle ilgili her yer haritada', () => {
  it('listedeki yer önerilerde (satır) gizli ama haritada turuncu tikli; önerilerin üstünde, otelin altında; önerilerde olmayan da (m:)', () => {
    mockOteller = [{ id: 'o1', lat: 40.73, lng: 31.6 }];
    const havuz = [
      { id: 'm1', place_id: 'bolu-1', primary_type: null, lat: 40.606, lng: 31.278, default_minutes: 90 },
      { id: 'm2', place_id: 'test-google-2', primary_type: 'museum', lat: 40.74, lng: 31.61, default_minutes: 60 },
      { id: 'm3', place_id: 'test-konumsuz', primary_type: null, lat: null, lng: null, default_minutes: 60 },
    ] as never;
    ciz({ havuz });
    olc();
    expect(listeVerisi().some((y) => y.place_id === 'bolu-1')).toBe(false);
    const abant = pinler().find((p) => p.id === 'o:bolu-1')!;
    expect(abant.v40Bicim).toBe('listende');
    expect(abant.hapMetin).toBe('Abant Gölü');
    const google = pinler().find((p) => p.id === 'm:test-google-2')!;
    expect(google.v40Bicim).toBe('listende');
    // Konumsuz listedeki yer çizilemez (pin yok), başka bir şey kırılmaz.
    expect(pinler().some((p) => p.id.endsWith('test-konumsuz'))).toBe(false);
    // Önem sırası: otel > listedekiler > öneriler.
    // #1285 KK4 · KK6: çizim sırası otel > listende > öneriler (`pinZ`); otel "Otelin" karesi.
    const otel = pinler().find((p) => p.v40Bicim === 'otel')!;
    const oneriZ = Math.max(...pinler().filter((p) => p.id.startsWith('o:') && p.v40Bicim !== 'listende').map((p) => pinZ(p)));
    expect(pinZ(abant)).toBeGreaterThan(oneriZ);
    expect(pinZ(otel)).toBeGreaterThan(pinZ(abant));
    // Uzak seviyede de listedekiler kendi pininde, adlı.
    act(() => mockHarita.son.onBolgeDegisti?.(IL_BOLGESI));
    expect(pinler().find((p) => p.id === 'o:bolu-1')).toEqual(expect.objectContaining({ v40Bicim: 'listende', ad: 'Abant Gölü' }));
    expect(pinler().find((p) => p.id === 'm:test-google-2')?.v40Bicim).toBe('listende');
  });

  it('önerideki listedeki yerin pini o satırın yer kartını "Eklendi" ile açar; önerilerde olmayanınki Google yer kartını', () => {
    const havuz = [
      { id: 'm1', place_id: 'bolu-1', primary_type: null, lat: 40.606, lng: 31.278, default_minutes: 90 },
      { id: 'm2', place_id: 'test-google-2', primary_type: 'museum', lat: 40.74, lng: 31.61, default_minutes: 60 },
    ] as never;
    const GOOGLE = { place_id: 'test-google-2', ad: 'Örnek Müze', lat: 40.74, lng: 31.61, primary_type: 'museum', puan: null, puan_sayisi: null, acik: null, kapanis: null, acilis: null, saatler: [], bugun: null, adres: null, ozet: null, foto_uri: null, fotolar: [], google_maps_uri: null };
    mockTamYer.mockImplementation((id) => ({ data: id === GOOGLE.place_id ? GOOGLE : undefined }));
    ciz({ havuz });
    olc();
    act(() => mockHarita.son.onPinBas?.('o:bolu-1'));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Abant Gölü');
    fireEvent.press(screen.getByTestId('v33-kart-kapat'));
    act(() => mockHarita.son.onPinBas?.('m:test-google-2'));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Müze');
  });
  it('inceleme O1: bölge seçiliyken listedeki (satırda gizli) yerin tikli pinine dokunmak bölgeyi "Tüm Bolu"ya sıfırlamaz, yalnız kartı açar', () => {
    const havuz = [{ id: 'm7', place_id: 'bolu-7', primary_type: null, lat: 40.399, lng: 30.783, default_minutes: 60 }] as never;
    ciz({ havuz });
    olc();
    fireEvent.press(screen.getByText(/^Göynük · \d+$/));
    const oncekiListe = listeVerisi().map((y) => y.place_id);
    expect(oncekiListe).not.toContain('bolu-7');
    expect(screen.getByTestId('bolge-tum').props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
    act(() => mockHarita.son.onPinBas?.('o:bolu-7'));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Göynük');
    // Bölge Göynük'te kalır: "Tüm Bolu" seçilmez, liste aynı (Göynük'ün satırları).
    expect(screen.getByTestId('bolge-tum').props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
    expect(listeVerisi().map((y) => y.place_id)).toEqual(oncekiListe);
  });

  it('inceleme K1: önerilerde olmayan listedeki yerin adı bellekteki yer önbelleğinden (yeni istek yok); yoksa adsız', () => {
    jest.spyOn(hafifOnbellek, 'oku').mockImplementation((id: string) => (id === 'test-google-2' ? ({ place_id: id, ad: 'Örnek Müze' } as never) : undefined));
    const havuz = [
      { id: 'm2', place_id: 'test-google-2', primary_type: 'museum', lat: 40.74, lng: 31.61, default_minutes: 60 },
      { id: 'm3', place_id: 'test-google-3', primary_type: 'cafe', lat: 40.741, lng: 31.611, default_minutes: 60 },
    ] as never;
    ciz({ havuz });
    expect(pinler().find((p) => p.id === 'm:test-google-2')?.hapMetin).toBe('Örnek Müze');
    expect(pinler().find((p) => p.id === 'm:test-google-3')?.hapMetin).toBe('');
    expect(pinler().find((p) => p.id === 'm:test-google-3')?.erisim).toBe(t('kesfet.v39.listedeAdsizKategori', { kategori: 'Kafe' }));
  });
});

describe('#1065: sihirbaz haritasında listedekiler (KK4 · KK5 · KK8)', () => {
  afterEach(() => {
    hafifOnbellek.temizle();
  });

  it('KK8: ad önbelleğe adım açıkken sonradan girerse pin güncellenir (yeni istek yok)', () => {
    const havuz = [{ id: 'm9', place_id: 'test-google-9', primary_type: 'museum', lat: 40.742, lng: 31.612, default_minutes: 60 }] as never;
    const istek = jest.spyOn(hafifOnbellek, 'getirHepsi');
    ciz({ havuz });
    expect(pinler().find((p) => p.id === 'm:test-google-9')).toEqual(expect.objectContaining({ hapMetin: '', v40Bicim: 'listende', glif: 'muze', erisim: t('kesfet.v39.listedeAdsizKategori', { kategori: 'Müze' }) }));
    // Başka bir ekranın (ör. mekan paneli) cevabı önbelleğe yazılır.
    act(() => hafifOnbellek.yaz([{ place_id: 'test-google-9', ad: 'Örnek Müze', lat: 40.742, lng: 31.612, primary_type: 'museum', tz: null, puan: null, puan_sayisi: null, acik: null, ulke_kodu: 'TR' } as never], 'pro'));
    expect(pinler().find((p) => p.id === 'm:test-google-9')).toEqual(expect.objectContaining({ hapMetin: 'Örnek Müze', v40Bicim: 'listende' }));
    // KK6: adı almak için istek yok (yalnız önbellekteki).
    expect(istek.mock.calls.some((c) => c[0].includes('test-google-9'))).toBe(false);
    expect(mockTamYer.mock.calls.some((c) => c[0] === 'test-google-9')).toBe(false);
  });

  it('KK8: Google önerili adımda (AdimOnerilenler) da ad sonradan gelince pin güncellenir', () => {
    const havuz = [{ id: 'm9', place_id: 'test-google-9', primary_type: 'museum', lat: 40.742, lng: 31.612, default_minutes: 60 }] as never;
    render(<AdimOnerilenler seyahat={SEYAHAT} rehberSehir={undefined} havuz={havuz} onHata={jest.fn()} onAc={jest.fn()} />);
    expect(pinler().find((p) => p.id === 'm:test-google-9')?.hapMetin).toBe('');
    const yerYaz = (place_id: string, ad: string) =>
      act(() => hafifOnbellek.yaz([{ place_id, ad, lat: 40.742, lng: 31.612, primary_type: 'museum', tz: null, puan: null, puan_sayisi: null, acik: null, ulke_kodu: 'TR' } as never], 'pro'));
    yerYaz('test-google-9', 'Örnek Müze');
    expect(pinler().find((p) => p.id === 'm:test-google-9')).toEqual(expect.objectContaining({ hapMetin: 'Örnek Müze', v40Bicim: 'listende' }));
  });

  it('inceleme 4: `useOnbellekAdlari` başka yerin adı önbelleğe girince aynı nesneyi döner; ilgili ad gelince yenisini', () => {
    const ids = ['test-google-9'];
    const h = renderHook(() => useOnbellekAdlari(ids));
    const once = h.result.current;
    expect(once.size).toBe(0);
    const yaz = (place_id: string, ad: string) =>
      act(() => hafifOnbellek.yaz([{ place_id, ad, lat: 40.7, lng: 31.6, primary_type: null, tz: null, puan: null, puan_sayisi: null, acik: null, ulke_kodu: 'TR' } as never], 'pro'));
    yaz('test-baska', 'Başka Yer');
    expect(h.result.current).toBe(once);
    yaz('test-google-9', 'Örnek Müze');
    expect(h.result.current).not.toBe(once);
    expect(h.result.current.get('test-google-9')).toBe('Örnek Müze');
  });

  it('KK5: kategori sekmesi seçilince yalnız o kategorideki listedekilerin tikli pini ("Yemek"te müze tiki yok)', () => {
    const havuz = [
      { id: 'm2', place_id: 'test-google-2', primary_type: 'museum', lat: 40.74, lng: 31.61, default_minutes: 60 },
      { id: 'm4', place_id: 'test-google-4', primary_type: 'restaurant', lat: 40.741, lng: 31.611, default_minutes: 60 },
    ] as never;
    ciz({ havuz });
    expect(pinler().some((p) => p.id === 'm:test-google-2')).toBe(true);
    fireEvent.press(screen.getByRole('tab', { name: 'Yemek' }));
    expect(pinler().some((p) => p.id === 'm:test-google-2')).toBe(false);
    expect(pinler().find((p) => p.id === 'm:test-google-4')?.v40Bicim).toBe('listende');
    fireEvent.press(screen.getByRole('tab', { name: t('ilOneri.hepsi') }));
    expect(pinler().some((p) => p.id === 'm:test-google-2')).toBe(true);
  });

  it('KK5: Google önerili adımda (il listesi yok) Yemek çipinde müze tiki yok, Görmen gerekenler\'de var', () => {
    const havuz = [{ id: 'm2', place_id: 'test-google-2', primary_type: 'museum', lat: 40.74, lng: 31.61, default_minutes: 60 }] as never;
    render(<AdimOnerilenler seyahat={SEYAHAT} rehberSehir={undefined} havuz={havuz} onHata={jest.fn()} onAc={jest.fn()} />);
    expect(pinler().some((p) => p.id === 'm:test-google-2')).toBe(true);
    fireEvent.press(screen.getByRole('tab', { name: t('sihirbaz.onerilenler.cip.yemek') }));
    expect(pinler().some((p) => p.id === 'm:test-google-2')).toBe(false);
  });
});
