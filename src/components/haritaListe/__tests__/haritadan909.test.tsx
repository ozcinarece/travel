// #909 haritadan ekle (kanvas `Harita_v32_Haritadan`; Ece'nin v33 kararı: kart = `Harita_v33_Secili` yer kartı): HaritaListe akışı.
// KK1 stil + dokunuş yalnız `haritadan` verilince; KK2 lacivert işaret; KK3 kart (ad, alt metin) + kamera; KK4 listede "Eklendi",
// bizim pinimizse o satırın kartı; KK5 Ekle → kart kapanır; KK6 yalnız place_id; KK8 kapat / boş harita / Android geri; KK9 odak.
// Test kimlikleri uydurmadır.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, BackHandler } from 'react-native';

import type { HaritaPini } from '@/components/harita/tipler';
import { PinIcerigi } from '@/components/harita/PinIcerigi';
import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { V37_GLIFLER } from '@/features/yerler/haritaV37';
import { t } from '@/i18n';
import { SURE } from '@/ui/hareket';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
type Sorgu = { data?: unknown; isError?: boolean; error?: unknown; refetch?: () => Promise<unknown> };
const mockTamYer = jest.fn((..._a: unknown[]): Sorgu => ({ data: undefined }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: (...a: unknown[]) => mockTamYer(...a) }));
type HaritaP = { stil?: string; onYerBas?: (id: string, dokunus?: { ad: string | null; konum: { lat: number; lng: number } | null }) => void; onPinBas?: (id: string) => void; onHaritaBas?: () => void; pinler?: HaritaPini[]; seciliId?: string | null; odak?: { konum: { lat: number; lng: number }; yalnizKaydir?: boolean } };
const mockHarita: { son: HaritaP } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaP) => {
    mockHarita.son = p;
    return null;
  },
}));

const YER: HaritaListeYeri = { place_id: 'test-satir-1', ad: 'Örnek Çarşı', no: 1, lat: 40.742, lng: 31.611, ilce: 'Merkez', kategori: 'carsi', kategoriAdi: 'Çarşı' };
const OTEL = { lat: 40.735, lng: 31.607 };
const GOOGLE = { place_id: 'test-google-1', ad: 'Örnek Müze', lat: 40.738, lng: 31.605, primary_type: 'museum', puan: null, puan_sayisi: null, acik: null, kapanis: null, acilis: null, saatler: [], bugun: null, adres: null, ozet: null, foto_uri: null, fotolar: [], google_maps_uri: null };

function kur(ek: Partial<Parameters<typeof HaritaListe>[0]> = {}, listedeler: string[] = []) {
  const haritadan = { onEkle: jest.fn(), onCikar: jest.fn(), onAc: jest.fn(), onHata: jest.fn() };
  const r = render(
    <HaritaListe
      testID="kap"
      yerler={[YER]}
      kategoriler={null}
      ipucuAnahtari="test909"
      kategori={null as never}
      onKategori={() => undefined}
      ilAdi="Bolu"
      otel={OTEL}
      merkez={OTEL}
      ilkMerkez={OTEL}
      ilkZoom={14}
      tz="Europe/Istanbul"
      listede={(id) => listedeler.includes(id)}
      onDegistir={() => undefined}
      onAc={() => undefined}
      haritadan={haritadan}
      {...ek}
    />,
  );
  act(() => {
    r.getByTestId('kap').props.onLayout({ nativeEvent: { layout: { width: 390, height: 760, x: 0, y: 0 } } });
  });
  return { ...r, haritadan };
}

const yerBas = (id: string) => act(() => mockHarita.son.onYerBas?.(id));
const googlePini = () => mockHarita.son.pinler?.find((p) => p.tur === 'google');

let geriDinleyiciler: (() => boolean)[] = [];
beforeEach(() => {
  jest.useFakeTimers();
  geriDinleyiciler = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_olay, f) => {
    geriDinleyiciler.push(f as () => boolean);
    return { remove: () => (geriDinleyiciler = geriDinleyiciler.filter((x) => x !== f)) };
  });
  mockTamYer.mockImplementation((id) => ({ data: id === GOOGLE.place_id ? GOOGLE : undefined }));
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('#909 haritadan ekle', () => {
  it('KK1: `haritadan` verilince harita soluk POI stilinde ve dokunuşu dinler; verilmezse ikisi de yok', () => {
    kur();
    expect(mockHarita.son.stil).toBe('haritadan');
    expect(typeof mockHarita.son.onYerBas).toBe('function');
    kur({ haritadan: null });
    expect(mockHarita.son.stil).toBeUndefined();
    expect(mockHarita.son.onYerBas).toBeUndefined();
  });

  it('KK2 · KK3 · KK6 · KK9: dokununca yalnız place_id ile kart sorgusu; kart (ad, "Müze · otele … ~N dk"), lacivert işaret, kamera kayar, odak ada', () => {
    kur();
    expect(googlePini()).toBeUndefined();
    yerBas(GOOGLE.place_id);
    expect(mockTamYer).toHaveBeenCalledWith(GOOGLE.place_id, 'Europe/Istanbul');
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Müze');
    expect(screen.getByTestId('v39-kart-alt')).toHaveTextContent(/^Müze$/);
    expect(screen.getByTestId('v33-kart-acik')).toHaveTextContent(/otele .+ · ~\d+ dk$/);
    expect(screen.getByText(t('kesfet.v33.ekle'))).toBeTruthy();
    expect(googlePini()).toEqual(expect.objectContaining({ id: 'gy:test-google-1', konum: { lat: GOOGLE.lat, lng: GOOGLE.lng }, ikon: 'muze' }));
    expect(mockHarita.son.odak).toEqual(expect.objectContaining({ konum: { lat: GOOGLE.lat, lng: GOOGLE.lng }, yalnizKaydir: true }));
    // İşaretin kendisine dokunmak kartı kapatmaz.
    act(() => mockHarita.son.onPinBas?.('gy:test-google-1'));
    expect(screen.getByTestId('v33-kart-ad')).toBeTruthy();
  });

  it('KK5: "+ Ekle" ekleme yolunu yerle çağırır, kart kapanır ve işaret kalkar', () => {
    const { haritadan } = kur();
    yerBas(GOOGLE.place_id);
    fireEvent.press(screen.getByTestId('v33-kart-ekle'));
    expect(haritadan.onEkle).toHaveBeenCalledWith(GOOGLE);
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
    expect(googlePini()).toBeUndefined();
  });

  it('KK4: yer zaten listedeyse "Eklendi"; dokunmak listeden çıkarır, kart açık kalır', () => {
    const { haritadan } = kur({}, [GOOGLE.place_id]);
    yerBas(GOOGLE.place_id);
    expect(screen.getByText(t('kesfet.v33.eklendi'))).toBeTruthy();
    fireEvent.press(screen.getByTestId('v33-kart-ekle'));
    expect(haritadan.onCikar).toHaveBeenCalledWith(GOOGLE);
    expect(haritadan.onEkle).not.toHaveBeenCalled();
    expect(screen.getByTestId('v33-kart-ad')).toBeTruthy();
  });

  it('KK4: dokunulan yer listedeki bir satırsa Google kartı açılmaz, o satırın kartı (mevcut seçim yolu)', () => {
    kur();
    yerBas(YER.place_id);
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Çarşı');
    expect(mockHarita.son.seciliId).toBe('o:test-satir-1');
    expect(googlePini()).toBeUndefined();
  });

  it('KK4: listemizdeki ek pin (m:) ise ekranın pin yolu çağrılır', () => {
    const onEkPinBas = jest.fn();
    kur({ ekPinler: () => [{ id: 'm:test-liste-1', konum: { lat: 40.7, lng: 31.6 }, renk: '#152a6b', tur: 'hap', hapRozet: 'tik' }], onEkPinBas });
    yerBas('test-liste-1');
    expect(onEkPinBas).toHaveBeenCalledWith('m:test-liste-1');
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
  });

  it('KK4: ek pinin yolu yoksa (sihirbaz) listemizdeki yer kartı "Eklendi" ile açılır', () => {
    kur({ ekPinler: () => [{ id: `m:${GOOGLE.place_id}`, konum: { lat: GOOGLE.lat, lng: GOOGLE.lng }, renk: '#152a6b', tur: 'hap', hapRozet: 'tik' }] }, [GOOGLE.place_id]);
    yerBas(GOOGLE.place_id);
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Müze');
    expect(screen.getByText(t('kesfet.v33.eklendi'))).toBeTruthy();
  });

  it('KK4: ekranın eşlemesi (gün dairesi g:) önce gelir — "Eklendi" kartı açılmaz, gün pininin yolu çağrılır', () => {
    const onEkPinBas = jest.fn();
    const pinBul = jest.fn((id: string) => (id === GOOGLE.place_id ? 'g:test-gun-1' : null));
    kur({ onEkPinBas, haritadan: { onEkle: jest.fn(), onCikar: jest.fn(), onAc: jest.fn(), pinBul } }, [GOOGLE.place_id]);
    yerBas(GOOGLE.place_id);
    expect(onEkPinBas).toHaveBeenCalledWith('g:test-gun-1');
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
  });

  it('dokunuş → veri arası: açık kart veri gelene kadar kalır, ekran okuyucuya duyurulur; veri gelince Google kartı', () => {
    const duyuru = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    let hazir = false;
    mockTamYer.mockImplementation((id) => ({ data: id === GOOGLE.place_id && hazir ? GOOGLE : undefined }));
    kur();
    act(() => mockHarita.son.onPinBas?.('o:test-satir-1'));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Çarşı');
    yerBas(GOOGLE.place_id);
    expect(duyuru).toHaveBeenCalledWith(t('kesfet.haritadan.yukleniyor'));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Çarşı');
    // Sorgu sonucu gelir (react-query yeniden çizer; burada harita bölge olayıyla yeniden çizim).
    hazir = true;
    act(() => (mockHarita.son as { onBolgeDegisti?: (b: unknown) => void }).onBolgeDegisti?.({ merkez: OTEL, yaricapM: 1000, latDelta: 0.01, lngDelta: 0.01, zoom: 14 }));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Müze');
  });

  it('"Ayrıntı" mekan panelini yerle açar', () => {
    const { haritadan } = kur();
    yerBas(GOOGLE.place_id);
    fireEvent.press(screen.getByTestId('v33-kart-ayrinti'));
    expect(haritadan.onAc).toHaveBeenCalledWith(GOOGLE);
  });

  it('KK8: kapat, boş haritaya dokunma ve Android geri kartı kapatır', () => {
    kur();
    yerBas(GOOGLE.place_id);
    fireEvent.press(screen.getByTestId('v33-kart-kapat'));
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();

    yerBas(GOOGLE.place_id);
    act(() => mockHarita.son.onHaritaBas?.());
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();

    yerBas(GOOGLE.place_id);
    let tuketildi = false;
    act(() => {
      tuketildi = geriDinleyiciler.at(-1)?.() ?? false;
    });
    expect(tuketildi).toBe(true);
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
    expect(googlePini()).toBeUndefined();
  });

  it('yer açılamazsa kart açılmaz, hata ekranın yoluyla söylenir; aynı yere yeniden dokunmak yeniden dener', () => {
    const hata = new Error('x');
    mockTamYer.mockImplementation((id) => (id ? { data: undefined, isError: true, error: hata } : { data: undefined }));
    const { haritadan } = kur();
    yerBas('test-google-2');
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
    expect(haritadan.onHata).toHaveBeenCalledWith(t('kesfet.haritadan.acilamadi'));
    const once = mockTamYer.mock.calls.length;
    const GOOGLE2 = { ...GOOGLE, place_id: 'test-google-2' };
    mockTamYer.mockImplementation((id) => ({ data: id === 'test-google-2' ? GOOGLE2 : undefined }));
    yerBas('test-google-2');
    // Sorgu yeniden kurulur (hatalı sorgu kurulumda yeniden denenir) ve kart açılır.
    expect(mockTamYer.mock.calls.length).toBeGreaterThan(once);
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Müze');
  });
});

// #964 KK6–KK7 (UX önerileri kanvası r48 `Harita_v37_GoogleDokunus`, not `nHarita37b`): dokunduğun an, `tam-yer` cevabını
// beklemeden işaret (konum ikonu + ad) ve kart (dokunuştaki ad + iki gri çizgi); Ekle / Ayrıntı hemen basılır.
describe('#964 KK6–KK7: Google yerine dokunuş — cevap beklenmeden işaret ve kart', () => {
  const DOKUNUS = { ad: 'Örnek Park', konum: { lat: 40.7381, lng: 31.6052 } };
  let hazir = false;
  const yeniden = () => act(() => (mockHarita.son as { onBolgeDegisti?: (b: unknown) => void }).onBolgeDegisti?.({ merkez: OTEL, yaricapM: 1000, latDelta: 0.01, lngDelta: 0.01, zoom: 14 }));
  beforeEach(() => {
    hazir = false;
    mockTamYer.mockImplementation((id) => ({ data: id === GOOGLE.place_id && hazir ? GOOGLE : undefined }));
  });

  it('yerBas sonrası ilk render: dokunuş koordinatında konum ikonlu işaret + ad, kart başlığı ve iki gri çizgi — tam-yer çözülmeden', () => {
    kur();
    act(() => mockHarita.son.onYerBas?.(GOOGLE.place_id, DOKUNUS));
    expect(googlePini()).toEqual(expect.objectContaining({ id: 'gy:test-google-1', konum: DOKUNUS.konum, hapMetin: 'Örnek Park' }));
    expect(googlePini()?.ikon).toBeUndefined();
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Park');
    expect(screen.getByTestId('v33-kart-iskelet')).toBeTruthy();
    expect(screen.getByTestId('v33-kart-ekle')).toBeEnabled();
    expect(screen.getByTestId('v33-kart-ayrinti')).toBeEnabled();
    // Cevap gelince çizgiler metne, ikon kategoriye, konum yerin kendi konumuna döner.
    hazir = true;
    yeniden();
    expect(screen.queryByTestId('v33-kart-iskelet')).toBeNull();
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Müze');
    expect(screen.getByTestId('v39-kart-alt')).toHaveTextContent(/^Müze$/);
    expect(screen.getByTestId('v33-kart-acik')).toHaveTextContent(/otele .+ · ~\d+ dk$/);
    // #985 KK-ek1: konum sıçramaz, kamera süresinde (300 ms) kayar.
    act(() => jest.advanceTimersByTime(SURE.kamera + 50));
    expect(googlePini()).toEqual(expect.objectContaining({ konum: { lat: GOOGLE.lat, lng: GOOGLE.lng }, ikon: 'muze' }));
  });

  it('açık satır kartı dokunuşta hemen Google kartına döner', () => {
    kur();
    act(() => mockHarita.son.onPinBas?.('o:test-satir-1'));
    act(() => mockHarita.son.onYerBas?.(GOOGLE.place_id, DOKUNUS));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Park');
    expect(mockHarita.son.seciliId).toBeNull();
  });

  it('cevap gelmeden basılan Ekle ve Ayrıntı cevap gelince yapılır', () => {
    const { haritadan } = kur();
    act(() => mockHarita.son.onYerBas?.(GOOGLE.place_id, DOKUNUS));
    fireEvent.press(screen.getByTestId('v33-kart-ekle'));
    expect(haritadan.onEkle).not.toHaveBeenCalled();
    hazir = true;
    yeniden();
    expect(haritadan.onEkle).toHaveBeenCalledWith(GOOGLE);
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();

    hazir = false;
    act(() => mockHarita.son.onYerBas?.(GOOGLE.place_id, DOKUNUS));
    fireEvent.press(screen.getByTestId('v33-kart-ayrinti'));
    expect(haritadan.onAc).not.toHaveBeenCalled();
    hazir = true;
    yeniden();
    expect(haritadan.onAc).toHaveBeenCalledWith(GOOGLE);
  });

  it('cevap gelmezse mevcut hata metni çizgilerin yerine geçer; kart ve işaret kalır', () => {
    const hata = new Error('x');
    mockTamYer.mockImplementation((id) => (id ? { data: undefined, isError: true, error: hata } : { data: undefined }));
    const { haritadan } = kur();
    act(() => mockHarita.son.onYerBas?.('test-google-2', DOKUNUS));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Park');
    expect(screen.queryByTestId('v33-kart-iskelet')).toBeNull();
    expect(screen.getByTestId('v33-kart-hata')).toHaveTextContent(t('kesfet.haritadan.acilamadi'));
    expect(haritadan.onHata).not.toHaveBeenCalled();
    expect(googlePini()).toEqual(expect.objectContaining({ konum: DOKUNUS.konum }));
  });

  it('hata sonrası Ekle eylemi korur ve yeniden dener; cevap gelince eklenir', () => {
    const hata = new Error('x');
    let hatali = true;
    mockTamYer.mockImplementation((id) => (id === GOOGLE.place_id ? (hatali ? { data: undefined, isError: true, error: hata } : { data: GOOGLE }) : { data: undefined }));
    const { haritadan } = kur();
    act(() => mockHarita.son.onYerBas?.(GOOGLE.place_id, DOKUNUS));
    expect(screen.getByTestId('v33-kart-hata')).toBeTruthy();
    const once = mockTamYer.mock.calls.length;
    hatali = false;
    fireEvent.press(screen.getByTestId('v33-kart-ekle'));
    // Yeni istek (sorgu yeniden kurulur) ve cevapla eylem yapılır.
    expect(mockTamYer.mock.calls.length).toBeGreaterThan(once);
    expect(haritadan.onEkle).toHaveBeenCalledWith(GOOGLE);
  });

  it('bekleyen eylem istenen yere bağlı: Google başka place_id döndürse de yapılır', () => {
    const DONEN = { ...GOOGLE, place_id: 'test-google-yeni' };
    mockTamYer.mockImplementation((id) => ({ data: id === GOOGLE.place_id && hazir ? DONEN : undefined }));
    const { haritadan } = kur();
    act(() => mockHarita.son.onYerBas?.(GOOGLE.place_id, DOKUNUS));
    fireEvent.press(screen.getByTestId('v33-kart-ayrinti'));
    hazir = true;
    yeniden();
    expect(haritadan.onAc).toHaveBeenCalledWith(DONEN);
  });

  it('aynı yere ikinci dokunuş bekleyen eylemi silmez; bekleyen Ayrıntı ekran okuyucuda meşgul', () => {
    const { haritadan } = kur();
    act(() => mockHarita.son.onYerBas?.(GOOGLE.place_id, DOKUNUS));
    fireEvent.press(screen.getByTestId('v33-kart-ayrinti'));
    expect(screen.getByTestId('v33-kart-ayrinti').props.accessibilityState).toEqual(expect.objectContaining({ busy: true }));
    act(() => mockHarita.son.onYerBas?.(GOOGLE.place_id, DOKUNUS));
    hazir = true;
    yeniden();
    expect(haritadan.onAc).toHaveBeenCalledWith(GOOGLE);
  });

  it('kart kapanınca eski sonuç da silinir: aynı yere yeniden dokunuşta eski hata metni görünmez', () => {
    const hata = new Error('x');
    let hatali = true;
    mockTamYer.mockImplementation((id) => (id === GOOGLE.place_id && hatali ? { data: undefined, isError: true, error: hata } : { data: undefined }));
    kur();
    act(() => mockHarita.son.onYerBas?.(GOOGLE.place_id, DOKUNUS));
    expect(screen.getByTestId('v33-kart-hata')).toBeTruthy();
    fireEvent.press(screen.getByTestId('v33-kart-kapat'));
    hatali = false;
    act(() => mockHarita.son.onYerBas?.(GOOGLE.place_id, DOKUNUS));
    expect(screen.queryByTestId('v33-kart-hata')).toBeNull();
    expect(screen.getByTestId('v33-kart-iskelet')).toBeTruthy();
  });

  it('işaret görünümü: 34 pt Lacivert daire içinde konum ikonu, yanında ad 12/800', () => {
    const r = render(<PinIcerigi pin={{ id: 'gy:x', konum: DOKUNUS.konum, renk: '#152a6b', tur: 'google', hapMetin: 'Örnek Park', erisim: 'Örnek Park' }} />);
    expect(r.getByTestId('google-yeri-konum')).toBeTruthy();
    expect(r.UNSAFE_root.findAll((n) => n.props.d === V37_GLIFLER.diger[1]).length).toBeGreaterThan(0);
    expect(r.getByTestId('google-yeri-ad')).toHaveTextContent('Örnek Park');
  });
});
