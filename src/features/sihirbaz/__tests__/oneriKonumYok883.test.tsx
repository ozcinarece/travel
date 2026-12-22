// #883 (#880 takip): merkezi olmayan seyahatte sihirbazın öneri adımı. KK1 boş liste sebebi konumun olmaması ("Bu kategoride öneri
// bulunamadı" yalnız merkez varken); KK2 boş kalacak Google çipleri (Yemek · Kafe · Manzara) çizilmez, rehberli şehirde rehber
// çipleri kalır; KK3 yükleme göstergesi adıyla, boş metin canlı bölge. Yer adları ve konumlar uydurmadır (Google verisi yok).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { HaritaListe } from '@/components/haritaListe/HaritaListe';
import { AdimOnerilenler } from '@/components/sihirbaz/AdimOnerilenler';
import { t } from '@/i18n';
import type { Sehir } from '@/lib/tipler';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
jest.mock('@/features/konaklama/sorgular', () => ({ useKonaklamalar: () => ({ data: [] }) }));
jest.mock('@/features/mekanlar/sorgular', () => ({ useMekanEkle: () => ({ mutateAsync: jest.fn() }), useMekanSil: () => ({ mutateAsync: jest.fn() }) }));
jest.mock('@/features/icerik/sorgular', () => ({
  useSehirYerleri: (id?: string) => (id ? { data: [], isPending: false, isSuccess: true, isError: false } : { data: undefined, isPending: true, isSuccess: false, isError: false }),
  yerPlaceId: async (y: { place_id: string }) => y.place_id,
}));
const mockYakin = jest.fn(async () => []);
jest.mock('@/features/yerler/api', () => ({
  ...jest.requireActual<object>('@/features/yerler/api'),
  yakinYerler: () => mockYakin(),
  hafifOnbellek: { getirHepsi: async () => ({}) },
}));

const MERKEZSIZ = { id: 's883', name: 'Kasaba', city_label: 'Kasaba', lat: null, lng: null, tz: 'Europe/Istanbul' } as never;
const MERKEZLI = { id: 's883b', name: 'Kasaba', city_label: 'Kasaba', lat: 39.7, lng: 30.5, tz: 'Europe/Istanbul' } as never;
const REHBER = { id: 'sehir-k', ad: 'Kasaba' } as unknown as Sehir;

let qc: QueryClient;
beforeEach(() => {
  mockYakin.mockClear();
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
});
const Sarmal = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
const ciz = (seyahat: never, rehberSehir?: Sehir) =>
  render(<AdimOnerilenler seyahat={seyahat} rehberSehir={rehberSehir} havuz={[]} onHata={jest.fn()} onAc={jest.fn()} />, { wrapper: Sarmal });
const sekmeler = () => screen.queryAllByRole('tab').map((x) => x.props.accessibilityLabel as string);
const cip = (c: string) => t(`sihirbaz.onerilenler.cip.${c}`);

describe('#883 merkezsiz seyahatte öneri adımı', () => {
  it('KK1 · KK2 · KK3: rehbersiz şehir — konumsuz metin (canlı bölge), Google çipleri yok, Google isteği yok', async () => {
    ciz(MERKEZSIZ);
    const bos = await screen.findByText(t('sihirbaz.onerilenler.konumYok'));
    expect(bos.props.accessibilityLiveRegion).toBe('polite');
    expect(screen.queryByText(t('sihirbaz.onerilenler.bos'))).toBeNull();
    expect(sekmeler()).not.toEqual(expect.arrayContaining([cip('yemek')]));
    expect(sekmeler()).not.toEqual(expect.arrayContaining([cip('kafe')]));
    expect(sekmeler()).not.toEqual(expect.arrayContaining([cip('manzara')]));
    expect(mockYakin).not.toHaveBeenCalled();
  });

  it('KK2: rehberli şehir — yalnız rehber çipleri (Görmen gerekenler · Rehberden); boşsa konumsuz metin', async () => {
    ciz(MERKEZSIZ, REHBER);
    expect(await screen.findByText(t('sihirbaz.onerilenler.konumYok'))).toBeTruthy();
    expect(sekmeler()).toEqual([cip('gormen'), cip('rehber')]);
    expect(mockYakin).not.toHaveBeenCalled();
  });

  it('KK1: merkez varken boş çip "Bu kategoride öneri bulunamadı" der; Google çipleri çizilir', async () => {
    ciz(MERKEZLI);
    expect(await screen.findByText(t('sihirbaz.onerilenler.bos'))).toBeTruthy();
    expect(screen.queryByText(t('sihirbaz.onerilenler.konumYok'))).toBeNull();
    expect(sekmeler()).toEqual([cip('gormen'), cip('yemek'), cip('kafe'), cip('manzara')]);
  });
});

describe('#883 KK3 HaritaListe yükleme göstergesi', () => {
  it('liste yüklenirken gösterge ekran okuyucuda "Yükleniyor…" adıyla', () => {
    render(
      <HaritaListe
        yerler={[]}
        kategoriler={null}
        ipucuAnahtari="test883"
        kategori={null as never}
        onKategori={() => undefined}
        ilAdi={null}
        otel={null}
        merkez={null}
        ilkMerkez={{ lat: 39.77, lng: 30.5 }}
        ilkZoom={11}
        yukleniyor
        listede={() => false}
        onDegistir={() => undefined}
        onAc={() => undefined}
      />,
      { wrapper: Sarmal },
    );
    expect(screen.getByTestId('v24-liste-yukleniyor').props.accessibilityLabel).toBe(t('genel.yukleniyor'));
  });
});
