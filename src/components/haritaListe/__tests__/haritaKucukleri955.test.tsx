// #955 KK2 (#909 KK8): Google yeri yüklenirken Android geri önce bekleyen açılışı iptal eder; KK3: boş placeId hiçbir şey yapmaz.
// Test kimlikleri uydurmadır.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, BackHandler } from 'react-native';

import type { HaritaPini } from '@/components/harita/tipler';
import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';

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
  const ui = (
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
    />
  );
  const r = render(ui);
  act(() => {
    r.getByTestId('kap').props.onLayout({ nativeEvent: { layout: { width: 390, height: 760, x: 0, y: 0 } } });
  });
  return { ...r, ui, haritadan };
}

const yerBas = (id: string) => act(() => mockHarita.son.onYerBas?.(id));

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


const geri = () => {
  let tuketildi = false;
  act(() => {
    tuketildi = geriDinleyiciler.at(-1)?.() ?? false;
  });
  return tuketildi;
};

describe('#955 KK2: Google yeri yüklenirken Android geri', () => {
  it('kart yokken veri beklenirken geri ekrandan çıkmaz, bekleyen açılışı iptal eder; veri sonra gelse de kart açılmaz', () => {
    mockTamYer.mockImplementation(() => ({ data: undefined }));
    const r = kur();
    // Kart açık değil: geri ekranın (dinleyici yok ya da tüketmez).
    expect(geri()).toBe(false);
    // Dokunuşta ad yok (web gibi): kart da yok, yalnız sorgu bekliyor.
    yerBas(GOOGLE.place_id);
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
    expect(geri()).toBe(true);
    // İptal edildi: veri gelse de kart açılmaz, geri artık ekranın.
    const cagri = mockTamYer.mock.calls.length;
    mockTamYer.mockImplementation((id) => ({ data: id === GOOGLE.place_id ? GOOGLE : undefined }));
    r.rerender(r.ui);
    act(() => jest.runOnlyPendingTimers());
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
    // Sorgu bileşeni kalktı: aynı yer için yeni sorgu kurulmaz.
    expect(mockTamYer.mock.calls.length).toBe(cagri);
    expect(geri()).toBe(false);
  });
});

describe('#1029 KK1: yüklenirken geriyle iptal duyurulur', () => {
  it('veri beklenirken geri: "iptal edildi" duyurusu; veri geldikten sonra kart kapanınca duyuru yok', () => {
    const duyuru = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    mockTamYer.mockImplementation(() => ({ data: undefined }));
    const r = kur();
    yerBas(GOOGLE.place_id);
    expect(duyuru).toHaveBeenLastCalledWith('Yer bilgisi yükleniyor.');
    expect(geri()).toBe(true);
    expect(duyuru).toHaveBeenLastCalledWith('Yer açılışı iptal edildi.');
    // Veri gelmiş kartı kapatmak iptal değildir.
    duyuru.mockClear();
    mockTamYer.mockImplementation((id) => ({ data: id === GOOGLE.place_id ? GOOGLE : undefined }));
    r.rerender(r.ui);
    yerBas(GOOGLE.place_id);
    duyuru.mockClear();
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Müze');
    expect(geri()).toBe(true);
    expect(duyuru).not.toHaveBeenCalledWith('Yer açılışı iptal edildi.');
    duyuru.mockRestore();
  });
});

describe('#955 KK3: boş placeId', () => {
  it.each([[''], ['  '], [undefined as unknown as string]])('placeId %p: açık kart kalır, sorgu ve duyuru yok', (bos) => {
    const duyuru = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    kur();
    yerBas(GOOGLE.place_id);
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Müze');
    duyuru.mockClear();
    const cagri = mockTamYer.mock.calls.length;
    yerBas(bos);
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Örnek Müze');
    expect(duyuru).not.toHaveBeenCalled();
    expect(mockTamYer.mock.calls.slice(cagri).every(([id]) => id === GOOGLE.place_id)).toBe(true);
  });
});
