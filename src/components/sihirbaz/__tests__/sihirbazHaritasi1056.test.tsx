// #1056 (Ece canlı, 3 Aralık 11:55): sihirbazın Google önerili adımı (`AdimOnerilenler`, il listesi olmayan şehir) haritası Yer
// ekle haritasıyla aynı kurallar: `haritadan` stili + Google yerine dokunma (KK1); listedekiler (#1065 KK5 · KK8).
// #1575 sonrası il listesi olan şehrin adımı haritasız `AdimTripmateOnerileri` (kurV52_1571.test.tsx); eski `AdimIlOnerileri`
// vakaları bileşenle birlikte kaldırıldı.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';

import type { HaritaPini } from '@/components/harita/tipler';
import { AdimOnerilenler } from '@/components/sihirbaz/AdimOnerilenler';
import { hafifOnbellek, useOnbellekAdlari } from '@/features/yerler/api';
import { t } from '@/i18n';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
type Sorgu = { data?: unknown };
const mockTamYer = jest.fn((..._a: unknown[]): Sorgu => ({ data: undefined }));
// #1285 KK6a: bölge ya da kategori seçiliyken "Yakındaki diğer yerler" sorgusu hemen kurulur; burada QueryClient yok, sonuç boş.
jest.mock('@/features/yerler/api', () => ({
  ...jest.requireActual<object>('@/features/yerler/api'),
  useTamYer: (...a: unknown[]) => mockTamYer(...a),
  useDigerYerler: () => ({ data: undefined, isError: false, isFetching: false }),
}));
type HaritaP = { stil?: string; onYerBas?: (id: string) => void; onPinBas?: (id: string) => void; onBolgeDegisti?: (b: { merkez: { lat: number; lng: number }; latDelta: number; lngDelta: number; zoom: number }) => void; pinler?: HaritaPini[] };
const mockHarita: { son: HaritaP } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: HaritaP) => {
    mockHarita.son = p;
    return null;
  },
}));
jest.mock('@/features/konaklama/sorgular', () => ({ useKonaklamalar: () => ({ data: [] }) }));
jest.mock('@/features/mekanlar/sorgular', () => ({
  useMekanEkle: () => ({ mutateAsync: jest.fn(async () => undefined) }),
  useMekanSil: () => ({ mutateAsync: jest.fn(async () => undefined) }),
}));
jest.mock('@/features/sihirbaz/onerilenler', () => ({
  ...jest.requireActual<object>('@/features/sihirbaz/onerilenler'),
  useOnerilenler: () => ({ liste: [], yukleniyor: false, hata: false, tamami: true, merkezsizBos: false }),
}));

const SEYAHAT = { id: 't1', name: 'Bolu', city_label: 'Bolu', lat: 40.735, lng: 31.607, tz: 'Europe/Istanbul' } as never;
const pinler = () => mockHarita.son.pinler ?? [];

beforeEach(() => {
  jest.useFakeTimers();
  mockTamYer.mockImplementation(() => ({ data: undefined }));
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('#1056 KK1: sihirbaz haritası = Yer ekle haritası', () => {
  it('il listesi olmayan yerde `haritadan` stili, Google yerine dokunma açık', () => {
    render(<AdimOnerilenler seyahat={SEYAHAT} rehberSehir={undefined} havuz={[] as never} onHata={jest.fn()} onAc={jest.fn()} />);
    expect(mockHarita.son.stil).toBe('haritadan');
    expect(typeof mockHarita.son.onYerBas).toBe('function');
  });
});

describe('#1065: sihirbaz haritasında listedekiler (KK5 · KK8)', () => {
  afterEach(() => {
    hafifOnbellek.temizle();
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

  it('KK5: Google önerili adımda (il listesi yok) Yemek çipinde müze tiki yok, Görmen gerekenler\'de var', () => {
    const havuz = [{ id: 'm2', place_id: 'test-google-2', primary_type: 'museum', lat: 40.74, lng: 31.61, default_minutes: 60 }] as never;
    render(<AdimOnerilenler seyahat={SEYAHAT} rehberSehir={undefined} havuz={havuz} onHata={jest.fn()} onAc={jest.fn()} />);
    expect(pinler().some((p) => p.id === 'm:test-google-2')).toBe(true);
    fireEvent.press(screen.getByRole('tab', { name: t('sihirbaz.onerilenler.cip.yemek') }));
    expect(pinler().some((p) => p.id === 'm:test-google-2')).toBe(false);
  });
});
