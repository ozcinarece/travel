// #895 KK2 · KK5: Profil › Geziler zaman çizelgesinde kapak karosu tek kapak kuralından (`kapakSec`): sohbet fotoğrafı varsa o;
// yoksa gezinin kendi (hazır gezi) kapağı, o da yoksa şehrin BO kapağı (taslak şehir dahil, `sehir_kapaklari()`), o da yoksa gün
// renkli boş karo (bugünkü ton yer tutucu). Google fotoğrafı ve Google isteği yok.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';

import { GezilerSekmesi } from '@/components/profil/GezilerSekmesi';
import type { SehirKapagi } from '@/features/icerik/sehirKapaklari';
import { cizelgeKapagi, fotoBekleniyor } from '@/features/profil/geziCizelgesi';
import type { ProfilGezisi } from '@/features/profil/profilV12';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

// Bolu gibi: rehberi taslakta, kapağı BO'da (RPC'den gelir). Kapaksız şehir (Van) RPC'de hiç yok.
const BOLU: SehirKapagi = { id: 's-bolu', ad: 'Bolu', slug: 'bolu', lat: 40.735, lng: 31.607, kapak_url: 'https://ornek.test/bolu.jpg', kapak_atif: { yazar: 'Tripmate' } };
const mockRpc: string[] = [];
const mockFonksiyonlar: string[] = [];
// İmzalı adres cevabı bir kapıyla bekletilebilir (ara durum: fotoğraf adresleri henüz gelmedi).
let mockKapi: Promise<void> | null = null;
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: jest.fn(async (ad: string) => {
      mockRpc.push(ad);
      return { data: ad === 'sehir_kapaklari' ? [BOLU] : null, error: null };
    }),
    functions: {
      invoke: jest.fn(async (ad: string) => {
        mockFonksiyonlar.push(ad);
        return { data: null, error: null };
      }),
    },
    storage: {
      from: () => ({
        createSignedUrls: async (yollar: string[]) => {
          if (mockKapi) await mockKapi;
          return { data: yollar.map((path) => ({ path, signedUrl: `https://depo.test/${path}`, error: null })), error: null };
        },
      }),
    },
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

/** Karodaki fotoğrafın adresi (Foto → expo-image `source`). */
const karoAdresi = (karo: ReactTestInstance): string | undefined =>
  (karo.findAll((n) => !!(n.props as { source?: { uri?: string } }).source?.uri)[0]?.props as { source: { uri: string } } | undefined)?.source.uri;

describe('#895 KK1 · KK2 çizelge kapağı (saf)', () => {
  it('gezinin kendi kapağı önce; yoksa taslak şehrin BO kapağı; o da yoksa null', () => {
    expect(cizelgeKapagi({ sehir: 'Bolu', kapak: 'https://ornek.test/gezi.jpg' }, [BOLU])).toBe('https://ornek.test/gezi.jpg');
    expect(cizelgeKapagi({ sehir: 'Bolu', kapak: null }, [BOLU])).toBe(BOLU.kapak_url);
    expect(cizelgeKapagi({ sehir: 'bolu ', kapak: undefined }, [BOLU])).toBe(BOLU.kapak_url);
    expect(cizelgeKapagi({ sehir: 'Van', kapak: null }, [BOLU])).toBeNull();
    expect(cizelgeKapagi({ sehir: 'Bolu', kapak: null }, undefined)).toBeNull();
    // #895 KK1: adı şehirle eşleşmeyen gezi (ör. "Abant Gölü") sunucunun 25 km eşleşmesiyle şehrin kapağını alır.
    expect(cizelgeKapagi({ sehir: 'Abant Gölü', kapak: null, kapak_sehir: BOLU.id }, [BOLU])).toBe(BOLU.kapak_url);
    expect(cizelgeKapagi({ sehir: 'Abant Gölü', kapak: null, kapak_sehir: null }, [BOLU])).toBeNull();
  });

  it('fotoğraf adresi beklenirken kapak beklenir; alınamayan adres beklenmez', () => {
    expect(fotoBekleniyor(['a'], () => undefined)).toBe(true);
    expect(fotoBekleniyor(['a', 'b'], (y) => (y === 'a' ? 'https://depo.test/a' : undefined))).toBe(true);
    expect(fotoBekleniyor(['a'], () => null)).toBe(false);
    expect(fotoBekleniyor([], () => undefined)).toBe(false);
    expect(fotoBekleniyor(undefined, () => undefined)).toBe(false);
  });
});

describe('#895 KK5 profil › Geziler çizelgesi satırı', () => {
  it('taslak şehrin kapağını alır; kapaksız şehirde ton yer tutucu; sohbet fotoğrafı varsa o', async () => {
    const e = ciz([
      gezi({ id: 'bolu', sehir: 'Bolu' }),
      gezi({ id: 'van', sehir: 'Van', start_date: '2026-09-01', end_date: '2026-09-02' }),
      gezi({ id: 'foto', sehir: 'Bolu', start_date: '2026-08-01', end_date: '2026-08-02', fotolar: ['foto/1.jpg', 'foto/2.jpg', 'foto/3.jpg'] }),
      gezi({ id: 'karma', sehir: 'Bolu', start_date: '2026-07-01', end_date: '2026-07-02', fotolar: ['karma/1.jpg'] }),
    ]);

    // Bolu (taslak şehir): fotoğrafsız gezide ilk karo şehrin BO kapağı, kalanlar gün renkli boş karo.
    const bolu = await e.findByTestId('gezi-karo-bolu-kapak');
    expect(karoAdresi(bolu)).toBe(BOLU.kapak_url);
    expect(e.getAllByTestId('gezi-karo-bolu-bos')).toHaveLength(2);

    // Kapaksız şehir: üç karo da ton yer tutucu (gün renkli boş karo); fotoğraf yok.
    expect(e.queryByTestId('gezi-karo-van-kapak')).toBeNull();
    expect(e.getAllByTestId('gezi-karo-van-bos')).toHaveLength(3);

    // Sohbet fotoğrafı varsa o: üç fotoğraf üç karoyu doldurur, şehir kapağı gösterilmez.
    expect((await e.findAllByTestId('gezi-karo-foto-foto')).map(karoAdresi)).toEqual(['https://depo.test/foto/1.jpg', 'https://depo.test/foto/2.jpg', 'https://depo.test/foto/3.jpg']);
    expect(e.queryByTestId('gezi-karo-foto-kapak')).toBeNull();

    // Tek fotoğraf: önce fotoğraf, boş kalan ilk karoya şehrin kapağı (hazır gezi kapağıyla aynı yer).
    expect(karoAdresi((await e.findAllByTestId('gezi-karo-karma-foto'))[0])).toBe('https://depo.test/karma/1.jpg');
    expect(karoAdresi(e.getByTestId('gezi-karo-karma-kapak'))).toBe(BOLU.kapak_url);

    // Kapaklar tek RPC'den (kendi tablomuz); Google'a (Edge Function) istek yok.
    expect(mockRpc).toEqual(['sehir_kapaklari']);
    expect(mockFonksiyonlar).toEqual([]);
  });

  it('ara durum: fotoğraf adresleri gelene kadar kapak 1. karoya oturmaz; gelince fotoğraf, sonra kapak (kayma yok)', async () => {
    let ac: () => void = () => undefined;
    mockKapi = new Promise<void>((r) => {
      ac = r;
    });
    const e = ciz([gezi({ id: 'karma', sehir: 'Bolu', fotolar: ['karma/1.jpg'] }), gezi({ id: 'yalin', sehir: 'Bolu', start_date: '2026-07-01', end_date: '2026-07-02' })]);

    // Şehir kapakları geldi (fotoğrafsız gezide kapak görünür), fotoğraf adresi henüz gelmedi.
    expect(karoAdresi(await e.findByTestId('gezi-karo-yalin-kapak'))).toBe(BOLU.kapak_url);
    expect(e.queryByTestId('gezi-karo-karma-kapak')).toBeNull();
    expect(e.queryByTestId('gezi-karo-karma-foto')).toBeNull();
    expect(e.getAllByTestId('gezi-karo-karma-bos')).toHaveLength(3);

    await act(async () => {
      ac();
    });
    await e.findByTestId('gezi-karo-karma-foto');
    const karolar = e.getAllByTestId(/^gezi-karo-karma-/).map((k) => k.props.testID as string);
    expect(karolar).toEqual(['gezi-karo-karma-foto', 'gezi-karo-karma-kapak', 'gezi-karo-karma-bos']);
    expect(karoAdresi(e.getByTestId('gezi-karo-karma-foto'))).toBe('https://depo.test/karma/1.jpg');
    expect(karoAdresi(e.getByTestId('gezi-karo-karma-kapak'))).toBe(BOLU.kapak_url);
  });
});
