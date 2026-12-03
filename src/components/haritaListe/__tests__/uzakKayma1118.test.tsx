// #1118 KK3 · KK4: seçili pin uzağa (> 52 pt) kaymışsa gerçek konum noktası yığın hapının üstünde çizilir ve kamera yerin gerçek
// konumuna ortalanır. Ayrışma (`seciliyiAyir`) burada sarılır: seçili pine 104 / 91 pt'lik kayma verilir (ayrışmanın kendisi
// `haritaV39_1118.test.tsx`'te). Test kimlikleri ve adlar uydurmadır; Google isteği yok.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';
import { BackHandler } from 'react-native';

import { KUYRUK_NOKTA_Z } from '@/components/harita/cekirdek/pinler';
import { kategoriSeciliKutusu, pinZ, seciliHapOrtaKaymasi } from '@/components/harita/geo';
import type { HaritaBolgesi, HaritaOdagi, HaritaPini } from '@/components/harita/tipler';
import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { KAMERA_KENAR_PAYI, uzakKaymaKameraFarki, type Ayrisma } from '@/features/yerler/haritaV39';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: () => ({ data: undefined }) }));
type HaritaP = { onPinBas?: (id: string) => void; pinler?: HaritaPini[]; odak?: HaritaOdagi; seciliId?: string | null; onBolgeDegisti?: (b: HaritaBolgesi) => void };
const mockHarita: { son: HaritaP } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaP) => {
    mockHarita.son = p;
    return null;
  },
}));
/** Seçili pinin ekrandaki kayması (pt); null: ayrışma olduğu gibi. */
const mockKayma: { k: { dx: number; dy: number } | null; derecePx: number } = { k: null, derecePx: 0 };
jest.mock('@/features/yerler/haritaV39', () => {
  const gercek = jest.requireActual<typeof import('@/features/yerler/haritaV39')>('@/features/yerler/haritaV39');
  const { kuyrukPini } = jest.requireActual<typeof import('@/components/harita/cekirdek/pinler')>('@/components/harita/cekirdek/pinler');
  return {
    ...gercek,
    seciliyiAyir: (a: Ayrisma, id: string | null | undefined): Ayrisma => {
      const r = gercek.seciliyiAyir(a, id);
      const k = mockKayma.k;
      const p = r.pinler.find((x) => x.id === id && x.tur === 'kategori');
      if (!k || !p) return r;
      const kaymis = { lat: p.konum.lat - k.dy * mockKayma.derecePx, lng: p.konum.lng + k.dx * mockKayma.derecePx };
      return { ...r, pinler: [kuyrukPini(p.id, p.konum, k), ...r.pinler.map((x) => (x === p ? { ...x, konum: kaymis } : x))] };
    },
  };
});

const OTEL = { lat: 40.735, lng: 31.607 };
const UZUN_AD = 'Gölcük Tabiat Parkı Seyir Tepesi';
const YER: HaritaListeYeri = { place_id: 'test-satir-1', ad: UZUN_AD, no: 1, lat: 40.742, lng: 31.611, ilce: 'Merkez', kategori: 'carsi', kategoriAdi: 'Çarşı' };
const KISA: HaritaListeYeri = { ...YER, place_id: 'test-satir-2', ad: 'Kale', lat: 40.741, lng: 31.612 };
const LNG_DELTA = 0.0084;

function kur(en: number, yerler: HaritaListeYeri[]) {
  const r = render(
    <HaritaListe
      testID="kap"
      yerler={yerler}
      kategoriler={null}
      ipucuAnahtari="test1118"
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
  act(() => mockHarita.son.onBolgeDegisti?.({ merkez: OTEL, yaricapM: 300, latDelta: 0.006, lngDelta: LNG_DELTA, zoom: 16 }));
  return r;
}
const sec = (y: HaritaListeYeri) => act(() => mockHarita.son.onPinBas?.(`o:${y.place_id}`));
const pinler = () => mockHarita.son.pinler ?? [];

beforeEach(() => {
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation(() => ({ remove: () => undefined }));
  mockKayma.k = null;
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('#1118 KK3: uzak kaymada gerçek konum noktası haritaya ayrıca, yığın hapının üstünde', () => {
  it('104 pt kayan seçili pinin gerçek konumunda `kn:` nokta pini (z 1600, bölge / yığın hapı 1500)', () => {
    mockKayma.derecePx = LNG_DELTA / 390;
    mockKayma.k = { dx: 0, dy: -104 };
    kur(390, [YER, KISA]);
    sec(KISA);
    const nokta = pinler().find((p) => p.id === `kn:o:${KISA.place_id}`)!;
    expect(nokta).toEqual(expect.objectContaining({ tur: 'kuyruk', konum: { lat: KISA.lat, lng: KISA.lng }, kuyruk: { dx: 0, dy: 0 } }));
    expect(pinZ(nokta)).toBe(KUYRUK_NOKTA_Z);
    expect(pinZ(nokta)).toBeGreaterThan(pinZ({ id: 'y:x', tur: 'bolge', konum: OTEL, renk: '#000' }));
    // Kuyruğun çizgisi en altta kalır.
    expect(pinZ(pinler().find((p) => p.id === `k:o:${KISA.place_id}`)!)).toBe(0);
  });

  it('kayma 52 pt: nokta pini yok', () => {
    mockKayma.derecePx = LNG_DELTA / 390;
    mockKayma.k = { dx: 0, dy: -52 };
    kur(390, [YER, KISA]);
    sec(KISA);
    expect(pinler().some((p) => p.id.startsWith('kn:'))).toBe(false);
  });
});

describe('#1118 KK4: uzak kaymada kamera gerçek konuma ortalanır', () => {
  it.each([360, 390])('%i pt: kısa ad 104 pt yukarı kaymış — kamera tam gerçek konumda (kaymış pin değil)', (en) => {
    mockKayma.derecePx = LNG_DELTA / en;
    mockKayma.k = { dx: 0, dy: -104 };
    kur(en, [YER, KISA]);
    sec(KISA);
    expect(mockHarita.son.odak!.konum.lat).toBe(KISA.lat);
    expect(mockHarita.son.odak!.konum.lng).toBeCloseTo(KISA.lng!, 12);
  });

  it.each([360, 390])('%i pt: uzun ad 91 pt doğuya kaymış — merkez en az kadar doğuda; gerçek konum ve pinin dairesi ekranda', (en) => {
    const derecePx = LNG_DELTA / en;
    mockKayma.derecePx = derecePx;
    mockKayma.k = { dx: 91, dy: 0 };
    kur(en, [YER, KISA]);
    sec(YER);
    const odak = mockHarita.son.odak!;
    const kutu = kategoriSeciliKutusu({ hapMetin: YER.ad });
    const fark = uzakKaymaKameraFarki({ dx: 91, dy: 0 }, kutu, { genislik: en }).dx;
    expect(odak.konum.lat).toBe(YER.lat);
    expect(odak.konum.lng).toBeCloseTo(YER.lng! + fark * derecePx, 12);
    const gercekX = en / 2 + (YER.lng! - odak.konum.lng) / derecePx;
    expect(gercekX).toBeGreaterThanOrEqual(KAMERA_KENAR_PAYI - 1e-6);
    expect(gercekX + 91 + kutu.sol).toBeLessThanOrEqual(en - KAMERA_KENAR_PAYI + 1e-6);
  });

  it('kayma ≤ 52 pt: kamera eskisi gibi seçili hapın ortasını ortalar (#1006)', () => {
    const derecePx = LNG_DELTA / 390;
    mockKayma.derecePx = derecePx;
    mockKayma.k = { dx: 26, dy: 0 };
    kur(390, [YER, KISA]);
    sec(KISA);
    expect(mockHarita.son.odak!.konum.lng).toBeCloseTo(KISA.lng! + (26 + seciliHapOrtaKaymasi({ hapMetin: KISA.ad })) * derecePx, 12);
  });
});
