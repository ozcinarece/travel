// #908 × #909 ortak test (Ürün birleştirme notu, #952 / #953): seçili pin (#908, iki satırlı lacivert hap) ile dokunulan Google
// yerinin işareti (#909) ikisi de z 4000'de çizilir; aynı anda ikisi birden haritada olmaz, çapaları kendi uçlarındadır.
// Test kimlikleri uydurmadır.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';

import { GOOGLE_PIN, IKI_SATIR_PAY, ikiSatirHapOlcusu, pinZ, v18Capasi } from '@/components/harita/geo';
import type { HaritaPini } from '@/components/harita/tipler';
import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';

// #975: bu dosyanın küçük il listesi bölge haplarını sınar; 6 yer eşiği (`EN_AZ_BOLGE_YERI`) `haritaV24.test.ts`'de.
jest.mock('@/features/yerler/haritaV24', () => {
  const g = jest.requireActual<typeof import('@/features/yerler/haritaV24')>('@/features/yerler/haritaV24');
  return { ...g, bolgeleriTuret: (y: Parameters<typeof g.bolgeleriTuret>[0], m: Parameters<typeof g.bolgeleriTuret>[1]) => g.bolgeleriTuret(y, m, 1) };
});
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
type Sorgu = { data?: unknown };
const mockTamYer = jest.fn((..._a: unknown[]): Sorgu => ({ data: undefined }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: (...a: unknown[]) => mockTamYer(...a) }));
type HaritaP = { onYerBas?: (id: string) => void; onPinBas?: (id: string) => void; onElle?: () => void; pinler?: HaritaPini[]; seciliId?: string | null };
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

function kur() {
  const haritadan = { onEkle: jest.fn(), onCikar: jest.fn(), onAc: jest.fn(), onHata: jest.fn() };
  const r = render(
    <HaritaListe
      testID="kap"
      yerler={[YER]}
      kategoriler={null}
      ipucuAnahtari="test908909"
      kategori={null as never}
      onKategori={() => undefined}
      ilAdi="Bolu"
      otel={OTEL}
      merkez={OTEL}
      ilkMerkez={OTEL}
      ilkZoom={15}
      tz="Europe/Istanbul"
      listede={() => false}
      onDegistir={() => undefined}
      onAc={() => undefined}
      haritadan={haritadan}
    />,
  );
  act(() => {
    r.getByTestId('kap').props.onLayout({ nativeEvent: { layout: { width: 390, height: 760, x: 0, y: 0 } } });
  });
  return r;
}

/** Haritada en önde (z 4000) çizilen işaretler; konum noktası (5000) bu ekranda yok. */
const ondekiler = () => (mockHarita.son.pinler ?? []).filter((p) => pinZ({ ...p, secili: p.secili || p.id === mockHarita.son.seciliId }) === 4000);

beforeEach(() => {
  mockTamYer.mockImplementation((id) => ({ data: id === GOOGLE.place_id ? GOOGLE : undefined }));
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('#908 seçili pin × #909 Google yeri', () => {
  it('kendi pinimiz seçiliyken Google yerine dokununca seçim kalkar; en önde yalnız Google işareti', () => {
    kur();
    act(() => mockHarita.son.onPinBas?.(`o:${YER.place_id}`));
    expect(mockHarita.son.seciliId).toBe(`o:${YER.place_id}`);
    expect(ondekiler().map((p) => p.id)).toEqual([`o:${YER.place_id}`]);

    act(() => mockHarita.son.onYerBas?.(GOOGLE.place_id));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Müze');
    expect(mockHarita.son.seciliId).toBeNull();
    expect(ondekiler().map((p) => p.id)).toEqual([`gy:${GOOGLE.place_id}`]);
  });

  it('Google kartı açıkken kendi pinimize dokununca Google işareti kalkar; en önde yalnız seçili pin', () => {
    kur();
    act(() => mockHarita.son.onYerBas?.(GOOGLE.place_id));
    expect(ondekiler().map((p) => p.id)).toEqual([`gy:${GOOGLE.place_id}`]);

    act(() => mockHarita.son.onPinBas?.(`o:${YER.place_id}`));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Çarşı');
    expect(mockHarita.son.pinler?.some((p) => p.tur === 'google')).toBe(false);
    expect(ondekiler().map((p) => p.id)).toEqual([`o:${YER.place_id}`]);
  });

  it('çapalar: Google işareti sapın ucunda, seçili iki satırlı hap alt ortasında (gölge payları hariç)', () => {
    const g = v18Capasi({ tur: 'google' })!;
    const gBoy = 2 * GOOGLE_PIN.pay + GOOGLE_PIN.cap + GOOGLE_PIN.sap;
    expect(g.x).toBe(0.5);
    // Uç, görünümün altından tam gölge payı kadar yukarıda.
    expect(gBoy * (1 - g.y)).toBeCloseTo(GOOGLE_PIN.pay);

    const hap = { tur: 'hap' as const, ad: 'Örnek Çarşı', hapAlt: 'Çarşı · ~4 dk', secili: true };
    const h = v18Capasi(hap)!;
    const { boy } = ikiSatirHapOlcusu(hap);
    expect(h.x).toBe(0.5);
    expect((boy + 2 * IKI_SATIR_PAY) * (1 - h.y)).toBeCloseTo(IKI_SATIR_PAY);
  });
});

describe('#908 uzak seviye × #909 KK4', () => {
  it('uzakta (satır bölge kümesinde) listedeki satırın Google yerine dokununca Google kartı değil o satırın kartı açılır', () => {
    mockTamYer.mockImplementation((id) => ({ data: id === YER.place_id ? { ...GOOGLE, place_id: YER.place_id, ad: 'Google Adı' } : id === GOOGLE.place_id ? GOOGLE : undefined }));
    render(
      <HaritaListe
        testID="kap"
        yerler={[YER, { ...YER, place_id: 'test-satir-2', ad: 'Uzak Göl', no: 2, lat: 40.61, lng: 31.28, ilce: 'Mudurnu' }]}
        kategoriler={null}
        ipucuAnahtari="test908909u"
        kategori={null as never}
        onKategori={() => undefined}
        ilAdi="Bolu"
        otel={OTEL}
        merkez={OTEL}
        ilkMerkez={OTEL}
        ilkZoom={8}
        ilkBolge={{ merkez: OTEL, yaricapM: 60000, latDelta: 1, lngDelta: 1, zoom: 8 }}
        tz="Europe/Istanbul"
        listede={() => false}
        onDegistir={() => undefined}
        onAc={() => undefined}
        haritadan={{ onEkle: jest.fn(), onCikar: jest.fn(), onAc: jest.fn(), onHata: jest.fn() }}
      />,
    );
    // Uzak seviye (#1057 ek (b): kümeler yalnız elle uzaklaşınca): satırlar bölge kümelerinde, kendi `o:` pinleri yok.
    act(() => mockHarita.son.onElle?.());
    expect(mockHarita.son.pinler?.some((p) => p.tur === 'bolge')).toBe(true);
    expect(mockHarita.son.pinler?.some((p) => p.id === `o:${YER.place_id}`)).toBe(false);
    act(() => mockHarita.son.onYerBas?.(YER.place_id));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Çarşı');
    expect(mockHarita.son.pinler?.some((p) => p.tur === 'google')).toBe(false);
    expect(mockHarita.son.seciliId).toBe(`o:${YER.place_id}`);
    // Satır olmayan Google yeri uzakta da Google kartıyla açılır.
    act(() => mockHarita.son.onYerBas?.(GOOGLE.place_id));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Müze');
    expect(mockHarita.son.pinler?.some((p) => p.tur === 'google')).toBe(true);
  });
});
