// #1006 (#1004 incelemesinin küçükleri): seçili hap ekrana sığar — kamera hapın ortasını ortalar (KK1); Google cevabındaki
// `place_id` dokunuştakinden farklıysa da işaret dokunuş noktasından kayar (KK3). Test kimlikleri ve adlar uydurmadır.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler } from 'react-native';

import { kategoriSeciliKutusu, zoomDelta, SECILI_AD_EN_FAZLA, seciliHapAdi, seciliHapMerkezi, seciliHapOrtaKaymasi } from '@/components/harita/geo';
import type { HaritaBolgesi, HaritaOdagi, HaritaPini, Konum } from '@/components/harita/tipler';
import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
let mockAzalt = false;
jest.mock('@/ui/hareket', () => ({ ...jest.requireActual<object>('@/ui/hareket'), hareketiAzaltMi: () => mockAzalt }));
type Sorgu = { data?: unknown };
const mockTamYer = jest.fn((..._a: unknown[]): Sorgu => ({ data: undefined }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: (...a: unknown[]) => mockTamYer(...a) }));
type HaritaP = {
  onYerBas?: (id: string, dokunus?: { ad: string | null; konum: Konum | null }) => void;
  onPinBas?: (id: string) => void;
  pinler?: HaritaPini[];
  odak?: HaritaOdagi;
  seciliId?: string | null;
  onBolgeDegisti?: (b: HaritaBolgesi) => void;
};
const mockHarita: { son: HaritaP } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaP) => {
    mockHarita.son = p;
    return null;
  },
}));

const OTEL = { lat: 40.735, lng: 31.607 };
// 32 harf: seçili hapta kısaltılmadan yazılan en uzun ad.
const UZUN_AD = 'Gölcük Tabiat Parkı Seyir Tepesi';
const YER: HaritaListeYeri = { place_id: 'test-satir-1', ad: UZUN_AD, no: 1, lat: 40.742, lng: 31.611, ilce: 'Merkez', kategori: 'carsi', kategoriAdi: 'Çarşı' };
const DOKUNUS_ID = 'test-dokunus-1';
const GOOGLE = { place_id: 'test-google-1', ad: 'Örnek Müze', lat: 40.738, lng: 31.605, primary_type: 'museum', puan: null, puan_sayisi: null, acik: null, kapanis: null, acilis: null, saatler: [], bugun: null, adres: null, ozet: null, foto_uri: null, fotolar: [], google_maps_uri: null };
const DOKUNUS = { ad: 'Örnek Park', konum: { lat: 40.7381, lng: 31.6052 } };
const KENAR = 16;

let hazir = false;
function kur(en: number) {
  const r = render(
    <HaritaListe
      testID="kap"
      yerler={[YER]}
      kategoriler={null}
      ipucuAnahtari="test1006"
      kategori={null as never}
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
      haritadan={{ onEkle: jest.fn(), onCikar: jest.fn(), onAc: jest.fn(), onHata: jest.fn() }}
    />,
  );
  act(() => {
    r.getByTestId('kap').props.onLayout({ nativeEvent: { layout: { width: en, height: 760, x: 0, y: 0 } } });
  });
  return r;
}
// Bölge: ekranın boylam açıklığı `lngDelta` (yaklaşık zoom 16).
const LNG_DELTA = 0.0084;
const bolgeVer = (merkez: Konum = OTEL) => act(() => mockHarita.son.onBolgeDegisti?.({ merkez, yaricapM: 300, latDelta: 0.006, lngDelta: LNG_DELTA, zoom: 16 }));
// Seçili görünüm platform haritasında `seciliId` ile kurulur; pinin verisi (ad, alt satır) aynı.
const seciliPin = () => mockHarita.son.pinler?.find((p) => p.id === mockHarita.son.seciliId);
const googlePini = () => mockHarita.son.pinler?.find((p) => p.tur === 'google');
const ilerlet = (ms: number) => act(() => jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers();
  mockAzalt = false;
  hazir = false;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation(() => ({ remove: () => undefined }));
  // KK3: dokunuştaki kimlikle sorulur, Google başka bir `place_id` döndürür.
  mockTamYer.mockImplementation((id) => ({ data: id === DOKUNUS_ID && hazir ? GOOGLE : undefined }));
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

/** Kamera `merkez`deyken hapın ekrandaki sol ve sağ kenarı (px). */
function hapKenarlari(pin: HaritaPini, merkez: Konum, en: number) {
  const derecePx = LNG_DELTA / en;
  const x = en / 2 + (pin.konum.lng - merkez.lng) / derecePx;
  const { sol, sag } = kategoriSeciliKutusu(pin);
  return { sol: x - sol, sag: x + sag };
}

describe('#1006 KK1: seçili hap ekrana sığar', () => {
  it('geometri: hapın ortası dairenin sağında; ortalanınca 32 harflik ad 360 ve 390 pt\'de iki yanda 16 pt içinde', () => {
    // #1057 KK2: v39 seçili pin (34 pt daire + 6 + ad hapı, büyüme yok) 35 harfe kadar tam yazar.
    expect(SECILI_AD_EN_FAZLA).toBe(35);
    expect(seciliHapAdi(UZUN_AD)).toBe(UZUN_AD);
    const p = { hapMetin: UZUN_AD, hapAlt: 'Çarşı · ~4 dk' };
    const { sol, sag } = kategoriSeciliKutusu(p);
    expect(seciliHapOrtaKaymasi(p)).toBeCloseTo((sag - sol) / 2);
    for (const en of [360, 390]) {
      // Pin ortalansaydı (eski) hap sağdan taşardı; hap ortalanınca sığar.
      expect(en / 2 + sag).toBeGreaterThan(en - KENAR);
      const kayma = seciliHapOrtaKaymasi(p);
      expect(en / 2 - kayma + sag).toBeLessThanOrEqual(en - KENAR);
      expect(en / 2 - kayma - sol).toBeGreaterThanOrEqual(KENAR);
    }
    // Boylam pikselden: yalnız doğuya kayar.
    const m = seciliHapMerkezi(OTEL, p, 1e-5);
    expect(m.lat).toBe(OTEL.lat);
    expect(m.lng).toBeCloseTo(OTEL.lng + seciliHapOrtaKaymasi(p) * 1e-5, 10);
  });

  it.each([360, 390])('Yer ekle %i pt: pine dokununca kamera hapın ortasını ortalar, hap sağ kenardan taşmaz', (en) => {
    kur(en);
    bolgeVer();
    act(() => mockHarita.son.onPinBas?.(`o:${YER.place_id}`));
    const odak = mockHarita.son.odak!;
    const pin = seciliPin()!;
    expect(pin.id).toBe(`o:${YER.place_id}`);
    expect(odak.yalnizKaydir).toBe(true);
    // Kuzey-güney pin kadar; doğu-batı hapın ortası kadar.
    expect(odak.konum.lat).toBe(YER.lat);
    expect(odak.konum.lng).toBeCloseTo(YER.lng! + seciliHapOrtaKaymasi(pin) * (LNG_DELTA / en), 10);
    const k = hapKenarlari(pin, odak.konum, en);
    expect(k.sag).toBeLessThanOrEqual(en - KENAR);
    expect(k.sol).toBeGreaterThanOrEqual(KENAR);
    // Ekranın ortası hapın ortası.
    expect((k.sol + k.sag) / 2).toBeCloseTo(en / 2, 6);
  });
});

describe('#1006 KK1: satırdan seçim ve bölge gelmeden', () => {
  it('listede satıra dokununca da kamera hapın ortasını ortalar', () => {
    kur(360);
    bolgeVer();
    fireEvent.press(screen.getByTestId(`satir-${YER.place_id}`));
    const odak = mockHarita.son.odak!;
    const pin = seciliPin()!;
    expect(pin.id).toBe(`o:${YER.place_id}`);
    expect(odak.konum.lat).toBe(YER.lat);
    expect(odak.konum.lng).toBeCloseTo(YER.lng! + seciliHapOrtaKaymasi(pin) * (LNG_DELTA / 360), 10);
    const k = hapKenarlari(pin, odak.konum, 360);
    expect(k.sag).toBeLessThanOrEqual(360 - KENAR);
    expect(k.sol).toBeGreaterThanOrEqual(KENAR);
  });

  it('native, bölge olayı gelmeden: ölçek açılış zoom\'unun ekran açıklığından (zoomDelta / kap eni)', () => {
    kur(360);
    act(() => mockHarita.son.onPinBas?.(`o:${YER.place_id}`));
    const odak = mockHarita.son.odak!;
    const pin = seciliPin()!;
    expect(odak.konum.lng).toBeCloseTo(YER.lng! + seciliHapOrtaKaymasi(pin) * (zoomDelta(14) / 360), 10);
    // Kayma hapın yarısından az: ölçek 256'ya bölünseydi native'de ~1,4 kat fazla kayardı.
    const kaymaPx = (odak.konum.lng - YER.lng!) / (zoomDelta(14) / 360);
    expect(kaymaPx).toBeCloseTo(seciliHapOrtaKaymasi(pin), 6);
  });
});

describe('#1006 KK3: Google kimliği dokunuştakinden farklıysa da işaret kayar', () => {
  it('cevap başka `place_id` ile gelince işaret dokunuş noktasından başlar, kamera süresinde Google konumuna varır', () => {
    kur(390);
    act(() => mockHarita.son.onYerBas?.(DOKUNUS_ID, DOKUNUS));
    expect(googlePini()?.konum).toEqual(DOKUNUS.konum);
    hazir = true;
    bolgeVer();
    // Cevabın karesinde ikon kategoriye döner (yeni kimlik), konum sıçramaz.
    expect(googlePini()).toEqual(expect.objectContaining({ id: 'gy:test-google-1', konum: DOKUNUS.konum, ikon: 'muze' }));
    ilerlet(150);
    const ara = googlePini()!.konum;
    expect(ara).not.toEqual(DOKUNUS.konum);
    expect(ara).not.toEqual({ lat: GOOGLE.lat, lng: GOOGLE.lng });
    ilerlet(200);
    expect(googlePini()?.konum).toEqual({ lat: GOOGLE.lat, lng: GOOGLE.lng });
  });

  it('hareketi azalt açıkken cevapla birlikte Google konumunda', () => {
    mockAzalt = true;
    kur(390);
    act(() => mockHarita.son.onYerBas?.(DOKUNUS_ID, DOKUNUS));
    hazir = true;
    bolgeVer();
    expect(googlePini()?.konum).toEqual({ lat: GOOGLE.lat, lng: GOOGLE.lng });
  });
});
