// #332 KK1 · KK2 · KK3: merkezi boşalmış seyahatte Keşfet (il listesi olmayan şehir, v24 öneri düzeni). Merkez beklenirken
// öneri alanında çark (yanlış "yer yok" metni değil); şehir konumu alınamazsa "Öneriler alınamadı." ve sekmeye dokunmak düşen
// isteği yeniden dener; rehber şehrinde Google'a (places-light) hiç gidilmez.
// Ekran gerçek kancalarıyla çizilir; harita (yerel modül), mekan paneli ve öneri yükleyicisi taklit edilir.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ActivityIndicator } from 'react-native';
import type { ReactNode } from 'react';

import { SeyahatIdSaglayici } from '@/features/seyahatler/baglam';
import { MERKEZ_YENIDEN_DENEME_MS } from '@/features/seyahatler/merkez';
import { kesfetDurumunuSifirla } from '@/features/yerler/kesfetDurumu';
import { hafifOnbellek, type HafifYer } from '@/features/yerler/api';
import { t } from '@/i18n';

import KesfetEkrani from '../../../app/seyahat/[id]/(sekmeler)/kesfet';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/hataRaporu', () => ({ izBirak: () => undefined }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben', is_anonymous: false } }, hazir: true, hesapli: true }) }));
jest.mock('@/lib/baglanti', () => ({
  useCevrimdisi: () => false,
  agHatasi: (e: unknown) => (e as { message?: string } | null)?.message === 'TypeError: Network request failed',
}));
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => ({}),
  useGlobalSearchParams: () => ({}),
  useFocusEffect: () => undefined,
}));
// Harita: kamera odağa gidince (merkez sonradan geldi) görünen bölgeyi bildirir — gerçek haritanın bölge olayı gibi.
jest.mock('@/components/harita/Harita', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    Harita: ({ odak, onBolgeDegisti }: { odak?: { konum: { lat: number; lng: number }; zoom: number; sayac: number }; onBolgeDegisti?: (b: unknown) => void }) => {
      useEffect(() => {
        if (odak) onBolgeDegisti?.({ merkez: odak.konum, yaricapM: 5000, latDelta: 0.1, lngDelta: 0.1, zoom: odak.zoom });
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [odak?.sayac]);
      return <View />;
    },
  };
});
jest.mock('@/components/mekan/MekanPaneli', () => ({ MekanPaneli: () => null }));
jest.mock('@/features/yerler/api', () => {
  const gercek = jest.requireActual<typeof import('@/features/yerler/api')>('@/features/yerler/api');
  return { ...gercek, useOneriler: () => ({ data: [], isFetching: false, isError: false, error: null }) };
});

// Öneri yükleyicisi: merkez yokken istek atmaz (gerçeği gibi boş, yükleniyor değil); merkezle bir öneri döner. Merkez kaydedilir.
const ONERI: HafifYer = { place_id: 'ChIJ-oneri-1', ad: 'Arkeoloji Müzesi', lat: 38.43, lng: 27.13, primary_type: 'museum', tz: null, puan: 4.6, puan_sayisi: 900, acik: null, ulke_kodu: 'TR' };
const mockOneriMerkezleri: ({ lat: number; lng: number } | null)[] = [];
const mockBos: never[] = [];
// Öneri merkezin yanında (görünen alanda); liste kimliği merkez başına sabit.
const mockDolu = new Map<string, HafifYer[]>();
const mockYakinda = (m: { lat: number; lng: number }) => {
  const k = `${m.lat},${m.lng}`;
  if (!mockDolu.has(k)) mockDolu.set(k, [{ ...ONERI, lat: m.lat + 0.005, lng: m.lng + 0.005 }]);
  return mockDolu.get(k)!;
};
jest.mock('@/features/yerler/kesfetYukleme', () => ({
  useKesfetOnerileri: (_id: string, merkez: { lat: number; lng: number } | null) => {
    mockOneriMerkezleri.push(merkez);
    return {
      yerler: merkez ? mockYakinda(merkez) : mockBos,
      yukleniyor: false,
      hata: false,
      sinir: false,
      sehirAlani: null,
      arananlar: mockBos,
      genisAlan: null,
      alanAraniyor: false,
      alandaAra: () => undefined,
      yenidenDene: () => undefined,
    };
  },
  kesfetSayaci: { istek: 0, hata: 0 },
}));

// Supabase: tablolar fikstürden; places-light (şehir konumu, Google) sayılır ve cevabı testte ayarlanır.
const mockTablolar: Record<string, unknown[]> = {};
const mockGoogle = { sayi: 0, cevap: null as null | (() => Promise<{ data: unknown; error: unknown }>) };
jest.mock('@/lib/supabase', () => {
  const zincir = (tablo: string): unknown =>
    new Proxy(
      {},
      {
        get(_h, ad) {
          if (ad === 'then') return (coz: (v: unknown) => unknown) => Promise.resolve({ data: mockTablolar[tablo] ?? [], error: null }).then(coz);
          if (ad === 'single' || ad === 'maybeSingle')
            return () => ({ then: (coz: (v: unknown) => unknown) => Promise.resolve({ data: (mockTablolar[tablo] ?? [])[0] ?? null, error: null }).then(coz) });
          if (ad === 'insert') return async () => ({ error: null });
          return () => zincir(tablo);
        },
      },
    );
  return {
    supabase: {
      from: (tablo: string) => zincir(tablo),
      rpc: async () => ({ data: [], error: null }),
      functions: {
        invoke: async (ad: string) => {
          if (ad !== 'places-light') return { data: null, error: { message: `${ad} beklenmiyordu` } };
          mockGoogle.sayi++;
          return mockGoogle.cevap ? mockGoogle.cevap() : { data: { yerler: [] }, error: null };
        },
      },
      channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
      removeChannel: () => undefined,
    },
  };
});

const IZMIR = { place_id: 'ChIJ-izmir', ad: 'İzmir', lat: 38.42, lng: 27.14, primary_type: 'locality', tz: 'Europe/Istanbul', ulke_kodu: 'TR' };
function fikstur(sehir: { city_label: string; city_place_id: string | null }) {
  Object.assign(mockTablolar, {
    trips: [{ id: 't1', name: 'Gezi', ...sehir, country_code: 'TR', lat: null, lng: null, tz: 'Europe/Istanbul', start_date: null, end_date: null, invite_token: 'd' }],
    stays: [],
    places: [],
    members: [{ trip_id: 't1', user_id: 'ben', guest: false, display_name: 'Ece', role: 'owner', joined_at: '2026-10-01T00:00:00Z' }],
    profiles: [],
    sehirler: [],
  });
}

const eskiFetch = globalThis.fetch;
const acik: { unmount: () => void; qc: QueryClient }[] = [];
beforeEach(() => {
  globalThis.fetch = (async () => {
    throw new Error('ağ isteği beklenmiyordu');
  }) as unknown as typeof fetch;
  hafifOnbellek.temizle();
  for (const k of Object.keys(mockTablolar)) delete mockTablolar[k];
  mockGoogle.sayi = 0;
  mockGoogle.cevap = null;
  mockOneriMerkezleri.length = 0;
  kesfetDurumunuSifirla();
});
afterEach(async () => {
  while (acik.length) {
    const r = acik.pop()!;
    r.unmount();
    await r.qc.cancelQueries();
    r.qc.clear();
  }
  globalThis.fetch = eskiFetch;
});

function ciz() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: 0 } } });
  const sarmal = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <SeyahatIdSaglayici id="t1">{children}</SeyahatIdSaglayici>
    </QueryClientProvider>
  );
  const r = render(<KesfetEkrani />, { wrapper: sarmal });
  acik.push({ unmount: r.unmount, qc });
  return r;
}

// #897 KK2: şehir kimliği olan seyahatte konumsuz metin de yanlış (merkez bekleniyor ya da alınamadı).
const yanlisMetinler = () => [t('kesfet.v24.bosListe'), t('kesfet.v24.bosAlanEksiz'), t('sihirbaz.onerilenler.konumYok')].filter((m) => screen.queryByText(m));

describe('#332 Keşfet: merkezi boş seyahat', () => {
  it('KK1: şehir konumu beklenirken öneri alanında çark, "yer yok" metni yok; gelince öneriler', async () => {
    fikstur({ city_label: 'İzmir', city_place_id: 'ChIJ-izmir' });
    let birak!: () => void;
    const bekle = new Promise<void>((c) => (birak = c));
    mockGoogle.cevap = async () => {
      await bekle;
      return { data: { yerler: [IZMIR] }, error: null };
    };
    ciz();
    await waitFor(() => expect(mockGoogle.sayi).toBe(1));
    // Sekmeler çizildi (il listesi yok), liste yerinde çark; yanlış boş metin ve hata yok.
    expect(await screen.findByText(t('ilOneri.hepsi'))).toBeTruthy();
    expect(screen.UNSAFE_queryAllByType(ActivityIndicator).length).toBeGreaterThan(0);
    expect(yanlisMetinler()).toEqual([]);
    expect(screen.queryByText(t('kesfet.oneriHata'))).toBeNull();
    await act(async () => birak());
    expect(await screen.findByTestId(`ad-${ONERI.place_id}`)).toBeTruthy();
    expect(mockOneriMerkezleri.at(-1)).toEqual({ lat: 38.42, lng: 27.14 });
    expect(mockGoogle.sayi).toBe(1);
  });

  it('KK2: şehir konumu alınamazsa "Öneriler alınamadı."; sekmeye dokunmak isteği yeniden dener', async () => {
    fikstur({ city_label: 'İzmir', city_place_id: 'ChIJ-izmir' });
    mockGoogle.cevap = async () => ({ data: null, error: new Error('TypeError: Network request failed') });
    ciz();
    // `birKezDene`: bir otomatik yeniden deneme, sonra hata.
    expect(await screen.findByText(t('kesfet.oneriHata'), undefined, { timeout: 5000 })).toBeTruthy();
    expect(yanlisMetinler()).toEqual([]);
    const once = mockGoogle.sayi;
    mockGoogle.cevap = async () => ({ data: { yerler: [IZMIR] }, error: null });
    // #897 KK1: son denemeden sonraki 30 sn içindeki dokunuş istek atmaz, hata kalır.
    fireEvent.press(screen.getByText(t('ilOneri.hepsi')));
    await act(async () => undefined);
    expect(mockGoogle.sayi).toBe(once);
    expect(screen.getByText(t('kesfet.oneriHata'))).toBeTruthy();
    // 30 sn sonra dokunuş tek istekle yeniden dener.
    const simdi = Date.now();
    const saat = jest.spyOn(Date, 'now').mockReturnValue(simdi + MERKEZ_YENIDEN_DENEME_MS + 1);
    fireEvent.press(screen.getByText(t('ilOneri.hepsi')));
    saat.mockRestore();
    expect(await screen.findByTestId(`ad-${ONERI.place_id}`)).toBeTruthy();
    expect(mockGoogle.sayi).toBe(once + 1);
    expect(screen.queryByText(t('kesfet.oneriHata'))).toBeNull();
  });

  it('KK3: rehber şehrinde Google isteği gitmez; öneriler rehber şehrinin koordinatıyla', async () => {
    fikstur({ city_label: 'Bolu', city_place_id: 'ChIJ-bolu' });
    mockTablolar.sehirler = [{ id: 's1', ad: 'Bolu', slug: 'bolu', kapak_url: null, lat: 40.73, lng: 31.6, place_id: 'ChIJ-bolu', tz: 'Europe/Istanbul', geziler: [{ count: 0 }] }];
    ciz();
    expect(await screen.findByTestId(`ad-${ONERI.place_id}`)).toBeTruthy();
    expect(mockOneriMerkezleri.at(-1)).toEqual({ lat: 40.73, lng: 31.6 });
    expect(mockGoogle.sayi).toBe(0);
  });

  it('#897 KK2: merkezi ve şehir kimliği olmayan seyahatte "Bu alanda yer yok" değil, #883\'ün konumsuz metni; Google isteği yok', async () => {
    fikstur({ city_label: 'Kasaba', city_place_id: null });
    ciz();
    expect(await screen.findByText(t('sihirbaz.onerilenler.konumYok'))).toBeTruthy();
    expect(yanlisMetinler()).toEqual([t('sihirbaz.onerilenler.konumYok')]);
    expect(screen.queryByText(t('kesfet.oneriHata'))).toBeNull();
    expect(screen.getByTestId('v24-liste-bos').props.accessibilityLiveRegion).toBe('polite');
    expect(mockGoogle.sayi).toBe(0);
  });
});
