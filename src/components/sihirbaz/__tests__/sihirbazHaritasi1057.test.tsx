// #1057 KK5: Harita v39 sihirbazın "Neleri görmek istersin?" haritasında da aynı (tek harita çekirdeği, #1056): çakışan pinler
// yana ayrılır, seçili pin v39 görünümünde, küçük kart il listesinin "neden" cümlesiyle dolu. Yer adları, konumlar ve neden
// cümleleri uydurmadır (Google verisi değil).
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';

import type { HaritaBolgesi, HaritaPini } from '@/components/harita/tipler';
import { AdimIlOnerileri } from '@/components/sihirbaz/AdimIlOnerileri';
import type { IlYeri } from '@/features/icerik/ilOnerileri';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
const mockTamYer = jest.fn((..._a: unknown[]) => ({ data: undefined as unknown }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: (...a: unknown[]) => mockTamYer(...a) }));
type HaritaP = { onPinBas?: (id: string) => void; onBolgeDegisti?: (b: HaritaBolgesi) => void; pinler?: HaritaPini[] };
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

const MERKEZ = { lat: 40.735, lng: 31.607 };
const ilYeri = (sira: number, ad: string, lat: number, lng: number, neden: string | null): IlYeri => ({ id: `y${sira}`, sira, ad, kategori: 'carsi', ilce: 'Merkez', merkeze_km: 1, neden, place_id: `bolu-${sira}`, primary_type: null, lat, lng });
const LISTE = [
  ilYeri(1, 'Kökez Çarşısı', MERKEZ.lat, MERKEZ.lng, 'Yöresel ürünler tek sokakta.'),
  ilYeri(2, 'Mengen Aşçısı', MERKEZ.lat, MERKEZ.lng + 0.0002, null),
  ilYeri(3, 'Kubbealtı', MERKEZ.lat + 0.003, MERKEZ.lng + 0.004, null),
];
const SEYAHAT = { id: 't1', name: 'Bolu', city_label: 'Bolu', lat: MERKEZ.lat, lng: MERKEZ.lng, tz: 'Europe/Istanbul' } as never;
const pinler = () => mockHarita.son.pinler ?? [];

beforeEach(() => {
  jest.useFakeTimers();
  mockTamYer.mockImplementation(() => ({ data: undefined }));
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('#1057 KK5 → #1285 KK11: sihirbaz haritasında da Yer ekle\'nin pin dili (v40)', () => {
  it('çakışan iki yer yerinde (kuyruk yok), adı sığmayan nokta; seçili pin ve kart (neden cümlesi) Yer ekle ile aynı', () => {
    render(<AdimIlOnerileri seyahat={SEYAHAT} yerler={LISTE} havuz={[] as never} ilAdi="Bolu" onHata={jest.fn()} onAc={jest.fn()} listeHazir />);
    const kap = screen.UNSAFE_root.findAll((n) => typeof n.type === 'string' && typeof n.props.onLayout === 'function')[0];
    act(() => kap.props.onLayout({ nativeEvent: { layout: { width: 390, height: 760, x: 0, y: 0 } } }));
    act(() => mockHarita.son.onBolgeDegisti?.({ merkez: MERKEZ, yaricapM: 800, latDelta: 0.02, lngDelta: 0.02, zoom: 14 }));
    expect(pinler().filter((p) => p.tur === 'kuyruk')).toHaveLength(0);
    const kokez = pinler().find((p) => p.id === 'o:bolu-1')!;
    expect(kokez.tur).toBe('v40');
    expect(pinler().every((p) => p.tur !== 'bolge' && p.tur !== 'kategori')).toBe(true);
    act(() => mockHarita.son.onPinBas?.('o:bolu-1'));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Kökez Çarşısı');
    expect(screen.getByTestId('v39-kart-neden')).toHaveTextContent('Yöresel ürünler tek sokakta.');
    expect(screen.getByTestId('v33-kart-acik')).toHaveTextContent('~45 dk gezilir');
  });
});
