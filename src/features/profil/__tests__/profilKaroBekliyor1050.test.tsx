// #1050 KK3: Profil › Geziler çizelgesinde şehir kapakları listesi (`useSehirKapaklari`) yüklenirken kapağın gireceği karo gün
// tonu yerine nötr zeminde (İskelet v49 iskelet rengi, `iskelet.zemin` #EEF2FF) bekler; liste gelince bir kez kapağa geçer.
// Liste boşsa ya da gezinin şehrinde kapak yoksa ton yer tutucu kalır. Google isteği yok.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, waitFor } from '@testing-library/react-native';
import { AppState, StyleSheet, type AppStateStatus } from 'react-native';

import { GezilerSekmesi } from '@/components/profil/GezilerSekmesi';
import type { SehirKapagi } from '@/features/icerik/sehirKapaklari';
import { karolar } from '@/features/profil/geziCizelgesi';
import type { ProfilGezisi } from '@/features/profil/profilV12';
import { gunRengi, iskelet } from '@/theme';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const BOLU: SehirKapagi = { id: 's-bolu', ad: 'Bolu', slug: 'bolu', lat: 40.735, lng: 31.607, kapak_url: 'https://ornek.test/bolu.jpg', kapak_atif: { yazar: 'Tripmate' } };
const mockRpc: string[] = [];
const mockFonksiyonlar: string[] = [];
// `sehir_kapaklari()` cevabı bir kapıyla bekletilir (liste yükleniyor ara durumu).
let mockKapi: Promise<void> | null = null;
let mockListe: SehirKapagi[] = [BOLU];
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: jest.fn(async (ad: string) => {
      mockRpc.push(ad);
      if (mockKapi) await mockKapi;
      return { data: ad === 'sehir_kapaklari' ? mockListe : null, error: null };
    }),
    functions: {
      invoke: jest.fn(async (ad: string) => {
        mockFonksiyonlar.push(ad);
        return { data: null, error: null };
      }),
    },
    storage: { from: () => ({ createSignedUrls: async () => ({ data: [], error: null }) }) },
  },
}));
jest.mock('@/features/icerik/mekanBilgileri', () => ({ useIcerikMekanDb: () => ({ isPending: false, data: new Map() }) }));
jest.mock('@/features/yerler/api', () => ({ hafifOnbellek: { oku: () => undefined } }));

const gezi = (p: Partial<ProfilGezisi>): ProfilGezisi => ({
  id: 'g1',
  sehir: 'Bolu',
  ad: null,
  start_date: '2026-10-16',
  end_date: '2026-10-18',
  tz: 'Europe/Istanbul',
  gun_sayisi: 3,
  durak_sayisi: 5,
  kisi_sayisi: 1,
  bitti: true,
  uyesiyim: true,
  kisiler: [],
  duraklar: [],
  fotolar: [],
  kapak: null,
  ...p,
});

let istemci: QueryClient | undefined;
afterEach(() => {
  istemci?.clear();
  mockRpc.length = 0;
  mockFonksiyonlar.length = 0;
  mockKapi = null;
  mockListe = [BOLU];
  jest.clearAllMocks();
});

const ciz = (geziler: ProfilGezisi[]) => {
  istemci = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={istemci}>
      <GezilerSekmesi geziler={geziler} kendi={false} sahip={{ ad: 'Ece', foto: null }} cevrimdisi={false} altBosluk={0} onAc={jest.fn()} onYeniGezi={jest.fn()} />
    </QueryClientProvider>,
  );
};

/** Kapı: `ac()` çağrılana kadar şehir kapakları cevabı bekler. */
const kapiKur = () => {
  let ac: () => void = () => undefined;
  mockKapi = new Promise<void>((r) => {
    ac = r;
  });
  return () => ac();
};

const sira = (e: ReturnType<typeof render>, id: string) => e.getAllByTestId(new RegExp(`^gezi-karo-${id}-`)).map((k) => k.props.testID as string);

describe('#1050 KK3 karolar (saf)', () => {
  it('kapak yokken liste bekleniyorsa kapağın yeri `bekliyor`; kalanlar gün tonu; kapak ya da dolu karolar değişmez', () => {
    expect(karolar([], null, true)).toEqual([{ tur: 'bekliyor' }, { tur: 'bos', renk: gunRengi(2) }, { tur: 'bos', renk: gunRengi(3) }]);
    expect(karolar(['a'], null, true)).toEqual([{ tur: 'foto', uri: 'a' }, { tur: 'bekliyor' }, { tur: 'bos', renk: gunRengi(3) }]);
    expect(karolar(['a', 'b', 'c'], null, true)).toEqual(['a', 'b', 'c'].map((uri) => ({ tur: 'foto', uri })));
    // Gezinin kendi kapağı listeyi beklemez.
    expect(karolar([], 'k', true)).toEqual([{ tur: 'kapak', uri: 'k' }, { tur: 'bos', renk: gunRengi(2) }, { tur: 'bos', renk: gunRengi(3) }]);
    // Liste geldi, kapak yok: ton yer tutucu (bugünkü).
    expect(karolar([], null, false)).toEqual([1, 2, 3].map((g) => ({ tur: 'bos', renk: gunRengi(g) })));
  });
});

describe('#1050 KK3 çizelge karosu liste yüklenirken', () => {
  it('yüklenirken nötr zemin (ton yok), liste gelince bir kez kapağa geçer; kapaksız şehirde tona döner', async () => {
    const ac = kapiKur();
    const e = ciz([gezi({ id: 'bolu', sehir: 'Bolu' }), gezi({ id: 'van', sehir: 'Van', start_date: '2026-09-01', end_date: '2026-09-02' })]);

    // Liste yükleniyor: ilk karo nötr zeminde (tonun rengi ve saydamlığı yok), kalan iki karo gün tonu.
    expect(sira(e, 'bolu')).toEqual(['gezi-karo-bolu-bekliyor', 'gezi-karo-bolu-bos', 'gezi-karo-bolu-bos']);
    const bekleyen = StyleSheet.flatten(e.getByTestId('gezi-karo-bolu-bekliyor').props.style);
    expect(bekleyen.backgroundColor).toBe(iskelet.zemin);
    expect(bekleyen.opacity).toBeUndefined();
    expect(sira(e, 'van')).toEqual(['gezi-karo-van-bekliyor', 'gezi-karo-van-bos', 'gezi-karo-van-bos']);

    await act(async () => {
      ac();
    });
    await e.findByTestId('gezi-karo-bolu-kapak');
    expect(sira(e, 'bolu')).toEqual(['gezi-karo-bolu-kapak', 'gezi-karo-bolu-bos', 'gezi-karo-bolu-bos']);
    // Kapaksız şehir (Van): ton yer tutucu kalır.
    expect(sira(e, 'van')).toEqual(['gezi-karo-van-bos', 'gezi-karo-van-bos', 'gezi-karo-van-bos']);
    expect(e.queryByTestId(/-bekliyor$/)).toBeNull();
    expect(mockRpc).toEqual(['sehir_kapaklari']);
    expect(mockFonksiyonlar).toEqual([]);
  });

  it('liste boş gelirse ton yer tutucu kalır', async () => {
    mockListe = [];
    const ac = kapiKur();
    const e = ciz([gezi({ id: 'bolu', sehir: 'Bolu' })]);
    expect(e.getByTestId('gezi-karo-bolu-bekliyor')).toBeTruthy();
    await act(async () => {
      ac();
    });
    await waitFor(() => expect(sira(e, 'bolu')).toEqual(['gezi-karo-bolu-bos', 'gezi-karo-bolu-bos', 'gezi-karo-bolu-bos']));
    expect(mockRpc).toEqual(['sehir_kapaklari']);
  });

  it('gezinin kendi kapağı varsa liste beklenmez: ilk çizimde kapak, liste gelince de aynı', async () => {
    const ac = kapiKur();
    const e = ciz([gezi({ id: 'hazir', sehir: 'Bolu', kapak: 'https://ornek.test/gezi.jpg' })]);
    expect(sira(e, 'hazir')).toEqual(['gezi-karo-hazir-kapak', 'gezi-karo-hazir-bos', 'gezi-karo-hazir-bos']);
    await act(async () => {
      ac();
    });
    await waitFor(() => expect(istemci?.getQueryState(['icerik', 'sehir-kapaklari'])?.status).toBe('success'));
    expect(sira(e, 'hazir')).toEqual(['gezi-karo-hazir-kapak', 'gezi-karo-hazir-bos', 'gezi-karo-hazir-bos']);
  });
});

// #1433 KK1: bekleme yalnız ilk yükleme (`isLoading`). Uygulama öne gelince liste yeniden çekilir (`isFetching`); veri
// elindeyken kapaksız şehrin karosu ton yer tutucuda kalır, iskelete dönüp yanıp sönmez.
describe('#1433 KK1 çizelge karosu yeniden çekmede', () => {
  it('liste elindeyken öne gelip yeniden çekilirken kapaksız şehrin karosu tonda kalır, iskelete dönmez', async () => {
    let dinleyici: ((d: AppStateStatus) => void)[] = [];
    const ekle = jest.spyOn(AppState, 'addEventListener').mockImplementation((_t, f) => {
      dinleyici.push(f as (d: AppStateStatus) => void);
      return { remove: () => (dinleyici = dinleyici.filter((x) => x !== f)) } as ReturnType<typeof AppState.addEventListener>;
    });
    try {
      const e = ciz([gezi({ id: 'bolu', sehir: 'Bolu' }), gezi({ id: 'van', sehir: 'Van', start_date: '2026-09-01', end_date: '2026-09-02' })]);
      await e.findByTestId('gezi-karo-bolu-kapak');
      const ton = ['gezi-karo-van-bos', 'gezi-karo-van-bos', 'gezi-karo-van-bos'];
      expect(sira(e, 'van')).toEqual(ton);
      expect(mockRpc).toEqual(['sehir_kapaklari']);

      // Arka plandan dönüş: yeniden çekme başlar ve kapıda bekler (veri var, isFetching=true, isLoading=false).
      const ac = kapiKur();
      act(() => dinleyici.forEach((f) => f('background')));
      act(() => dinleyici.forEach((f) => f('active')));
      await waitFor(() => expect(mockRpc).toEqual(['sehir_kapaklari', 'sehir_kapaklari']));
      const durum = istemci?.getQueryState(['icerik', 'sehir-kapaklari']);
      expect(durum?.fetchStatus).toBe('fetching');
      expect(durum?.status).toBe('success');
      // React Query bileşene bildirimi bir sonraki tikte yollar; yeniden çizim bitsin ki karo yeni durumu yansıtsın.
      await act(async () => {
        await new Promise((r) => setTimeout(r, 0));
      });

      expect(sira(e, 'van')).toEqual(ton);
      expect(sira(e, 'bolu')).toEqual(['gezi-karo-bolu-kapak', 'gezi-karo-bolu-bos', 'gezi-karo-bolu-bos']);
      expect(e.queryByTestId(/-bekliyor$/)).toBeNull();
      const karo = StyleSheet.flatten(e.getAllByTestId('gezi-karo-van-bos')[0].props.style);
      expect(karo.backgroundColor).not.toBe(iskelet.zemin);

      await act(async () => {
        ac();
      });
      await waitFor(() => expect(istemci?.getQueryState(['icerik', 'sehir-kapaklari'])?.fetchStatus).toBe('idle'));
      expect(sira(e, 'van')).toEqual(ton);
      expect(e.queryByTestId(/-bekliyor$/)).toBeNull();
    } finally {
      ekle.mockRestore();
    }
  });
});
