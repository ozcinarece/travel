// #854 (#848 takip). KK1: seyahatin merkez koordinatı yoksa (#318, 30 günde boşalır) sihirbazın öneri adımında Google sorguları
// kapalı kalır; bu "sonuçlandı, öneri yok" sayılır — sonsuz yükleme yok, rehbersiz şehirde "Haritaya geç"li eski çubuk çıkar,
// rehberli şehirde harita açılışta rehber noktalarına sığar. KK2: HaritaListe ilk çizimde gelen `sigdir`'i de uygular (Keşfet
// önerileri önbellekten gelince açılış sığdırmasını ilk çizimde verir).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { HaritaSigdirma } from '@/components/harita/tipler';
import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { AdimOnerilenler } from '@/components/sihirbaz/AdimOnerilenler';
import { useOnerilenler } from '@/features/sihirbaz/onerilenler';
import type { Sehir } from '@/lib/tipler';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
const mockHarita: { son: { sigdir?: HaritaSigdirma } } = { son: {} };
jest.mock('@/components/harita/Harita', () => ({
  Harita: (p: { sigdir?: HaritaSigdirma }) => {
    mockHarita.son = p;
    return null;
  },
}));
jest.mock('@/features/konaklama/sorgular', () => ({ useKonaklamalar: () => ({ data: [] }) }));
jest.mock('@/features/mekanlar/sorgular', () => ({ useMekanEkle: () => ({ mutateAsync: jest.fn() }), useMekanSil: () => ({ mutateAsync: jest.fn() }) }));
// Rehber yerleri (rehberli şehir): iki konumlu yer; Google kimliği yerden.
const mockRehberYerleri = [
  { id: 'r1', ad: 'Odunpazarı', kategori: 'tarihi', lat: 39.764, lng: 30.525, place_id: 'pid-r1', kapak_url: 'https://ornek/k.jpg' },
  { id: 'r2', ad: 'Sazova', kategori: 'park', lat: 39.79, lng: 30.46, place_id: 'pid-r2', kapak_url: 'https://ornek/k.jpg' },
];
jest.mock('@/features/icerik/sorgular', () => ({
  useSehirYerleri: (id?: string) => (id ? { data: mockRehberYerleri, isPending: false, isSuccess: true, isError: false } : { data: undefined, isPending: true, isSuccess: false, isError: false }),
  yerPlaceId: async (y: { place_id: string }) => y.place_id,
}));
const mockYakin = jest.fn(async () => []);
jest.mock('@/features/yerler/api', () => ({
  ...jest.requireActual<object>('@/features/yerler/api'),
  yakinYerler: () => mockYakin(),
  hafifOnbellek: { getirHepsi: async () => ({}) },
}));

const MERKEZSIZ = { id: 's854', name: 'Eskişehir', city_label: 'Eskişehir', lat: null, lng: null } as never;
const REHBER = { id: 'sehir-esk', ad: 'Eskişehir' } as unknown as Sehir;

const istemci = () => new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
const sarmalla = (q: QueryClient) =>
  function Sarmal({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={q}>{children}</QueryClientProvider>;
  };

beforeEach(() => {
  mockYakin.mockClear();
  mockHarita.son = {};
});

describe('#854 KK1 merkezsiz seyahatte öneri adımı', () => {
  it.each<[string, 'gormen' | 'yemek']>([
    ['Görmen gerekenler', 'gormen'],
    ['Yemek', 'yemek'],
  ])('rehbersiz şehir, %s: yükleniyor değil, sonuçlandı, öneri yok; Google isteği atılmaz', (_ad, cip) => {
    const q = istemci();
    const { result } = renderHook(() => useOnerilenler(MERKEZSIZ, undefined, cip), { wrapper: sarmalla(q) });
    expect(result.current.yukleniyor).toBe(false);
    expect(result.current.tamami).toBe(true);
    expect(result.current.hata).toBe(false);
    expect(result.current.merkezsizBos).toBe(true);
    expect(result.current.liste).toEqual([]);
    expect(mockYakin).not.toHaveBeenCalled();
    q.clear();
  });

  it('rehbersiz şehir: adım "Haritaya geç" yolunu açar (onOneriHata true)', async () => {
    const q = istemci();
    const onOneriHata = jest.fn();
    render(<AdimOnerilenler seyahat={MERKEZSIZ} rehberSehir={undefined} havuz={[]} onHata={jest.fn()} onAc={jest.fn()} onOneriHata={onOneriHata} />, { wrapper: sarmalla(q) });
    await waitFor(() => expect(onOneriHata).toHaveBeenLastCalledWith(true));
    q.clear();
  });

  it('rehberli şehir: rehber gelince sonuçlanır, çıkış çubuğu yok ve harita rehber noktalarına bir kez sığar', async () => {
    const q = istemci();
    const onOneriHata = jest.fn();
    render(<AdimOnerilenler seyahat={MERKEZSIZ} rehberSehir={REHBER} havuz={[]} onHata={jest.fn()} onAc={jest.fn()} onOneriHata={onOneriHata} />, { wrapper: sarmalla(q) });
    await waitFor(() => expect(mockHarita.son.sigdir?.noktalar).toEqual(expect.arrayContaining([{ lat: 39.764, lng: 30.525 }, { lat: 39.79, lng: 30.46 }])));
    expect(mockHarita.son.sigdir?.noktalar).toHaveLength(2);
    expect(onOneriHata).not.toHaveBeenCalledWith(true);
    expect(mockYakin).not.toHaveBeenCalled();
    q.clear();
  });

  it('rehberli şehir, boş Google çipi (Yemek): adım geneline bakılır — çıkış çubuğuna dönülmez (alt çubuk gidip gelmez)', async () => {
    const q = istemci();
    const { result } = renderHook(() => useOnerilenler(MERKEZSIZ, REHBER, 'yemek'), { wrapper: sarmalla(q) });
    await waitFor(() => expect(q.getQueryData(['sihirbaz-rehber', 'sehir-esk', 'r1,r2'])).toHaveLength(2));
    expect(result.current.liste).toEqual([]);
    expect(result.current.yukleniyor).toBe(false);
    expect(result.current.merkezsizBos).toBe(false);
    q.clear();
  });
});

describe('#854 KK2 HaritaListe ilk çizimdeki sığdırma', () => {
  const YERLER: HaritaListeYeri[] = [
    { place_id: 'p1', ad: 'A', no: 1, lat: 39.76, lng: 30.52, ilce: null, kategori: 'doga', kategoriAdi: 'Doğa' },
    { place_id: 'p2', ad: 'B', no: 2, lat: 39.79, lng: 30.46, ilce: null, kategori: 'doga', kategoriAdi: 'Doğa' },
  ];
  const SIGDIR: HaritaSigdirma = { noktalar: [{ lat: 39.76, lng: 30.52 }, { lat: 39.79, lng: 30.46 }], ust: 40, alt: 16 };
  it('il adı yokken (Keşfet önerileri önbellekten) ilk çizimde verilen sığdırma haritaya gider', () => {
    render(
      <HaritaListe
        yerler={YERLER}
        kategoriler={null}
        ipucuAnahtari="test854"
        kategori={null as never}
        onKategori={() => undefined}
        ilAdi={null}
        otel={null}
        merkez={null}
        ilkMerkez={{ lat: 39.77, lng: 30.5 }}
        ilkZoom={11}
        sigdir={SIGDIR}
        listede={() => false}
        onDegistir={() => undefined}
        onAc={() => undefined}
      />,
    );
    expect(mockHarita.son.sigdir).toBe(SIGDIR);
  });
});
