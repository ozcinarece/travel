// #578 Profil v12 (kanvas `Profil_v12_Arkadas` · `Profil_v12_Kendi`): harita verisi (KK2), gitmek istenen iller (KK4),
// rozetler (KK5), gizlilik (KK6), "{Ad} ile gezi planla" (KK7) ve Google'a istek olmaması.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { geziOlusturParametreleri, ProfilV12 } from '@/components/profil/ProfilV12';
import { ILLER, istekSirasi, ozetRozetleri, rozetListesi, type ProfilGezisi, type ProfilOzeti } from '@/features/profil/profilV12';
import { sonSekmeSifirla } from '@/features/profil/sonSekme';
import type { Sehir } from '@/lib/tipler';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));
let mockOzet: ProfilOzeti | null = null;
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: jest.fn(async () => (mockHata ? { data: null, error: new Error('ağ') } : { data: mockOzet, error: null })),
    from: jest.fn(),
    functions: { invoke: jest.fn() },
  },
}));
jest.mock('@/features/icerik/sorgular', () => ({ useSehirler: () => ({ data: [{ id: 'sehir-mugla', ad: 'Muğla' }] }) }));
jest.mock('@/features/profil/sorgular', () => ({ useProfilGuncelle: () => ({ mutate: jest.fn() }) }));
jest.mock('@/lib/baglanti', () => ({ useCevrimdisi: () => false }));
// #614 madde 11: profil sahibinin misafir olup olmadığı ortak seyahat listesinden (`arkadaslarim`).
let mockArkadaslar: { user_id: string; ad: string; foto: null; misafir: boolean }[] = [];
// #714 KK3: liste yüklenirken `data` yok.
let mockArkadaslarYukleniyor = false;
jest.mock('@/features/arkadaslar/sorgular', () => ({ useArkadaslarim: () => ({ data: mockArkadaslarYukleniyor ? undefined : mockArkadaslar, isError: false }) }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ece' } } }) }));
let mockHata = false;
jest.mock('@/components/paylasim/PaylasimCekmecesi', () => ({ PaylasimCekmecesi: () => null }));

const { router: mockRouter } = jest.requireMock<{ router: Record<'push' | 'navigate', jest.Mock> }>('expo-router');
const { supabase: mockSupabase } = jest.requireMock<{ supabase: { rpc: jest.Mock; from: jest.Mock; functions: { invoke: jest.Mock } } }>('@/lib/supabase');

const gezi = (p: Partial<ProfilGezisi>): ProfilGezisi => ({
  id: 'g1',
  sehir: 'Bolu',
  ad: null,
  start_date: '2026-11-07',
  end_date: '2026-11-08',
  tz: 'Europe/Istanbul',
  gun_sayisi: 2,
  durak_sayisi: 5,
  kisi_sayisi: 3,
  bitti: true,
  uyesiyim: false,
  kisiler: [
    { harf: 'E', foto: null, renk: 0 },
    { harf: 'M', foto: null, renk: 1 },
  ],
  ...p,
});

const arkadas: ProfilOzeti = {
  id: 'deniz',
  ad: 'Deniz Kaya',
  foto: null,
  kendi: false,
  gizlilik: null,
  harita_acik: true,
  gidilen: [6, 14, 34, 35, 41, 48, 61],
  istek: [61, 36, 48],
  benim_istek: [36, 48, 31],
  yol_arkadasi: 6,
  rozetler: { lezzet: 12, doga: 5, ekip: 3, planci: 4 },
  geziler: [gezi({}), gezi({ id: 'g2', sehir: 'Datça', gun_sayisi: 4, start_date: '2026-10-03', end_date: '2026-10-06', uyesiyim: true, kisiler: [{ harf: 'A', foto: null, renk: 2 }] })],
};

const kendi: ProfilOzeti = {
  ...arkadas,
  id: 'ece',
  ad: 'Ece Özçınar',
  kendi: true,
  gizlilik: 'friends',
  istek: [36, 48, 31],
  benim_istek: null,
  rozetler: { lezzet: 12, doga: 5, kultur: 1, ekip: 3, planci: 4 },
  geziler: [gezi({ id: 'g3', sehir: 'Kapadokya', bitti: false, start_date: '2099-01-10', end_date: '2099-01-11' }), gezi({ id: 'g4', sehir: 'Eskişehir', gun_sayisi: 6 })],
};

let istemci: QueryClient | undefined;
afterEach(() => {
  istemci?.clear();
  mockOzet = null;
  mockHata = false;
  jest.clearAllMocks();
  sonSekmeSifirla();
});

const ciz = (o: ProfilOzeti, sunucu: ProfilOzeti | null = o) => {
  mockOzet = sunucu;
  istemci = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={istemci}>
      <ProfilV12 kisi={o.id} />
    </QueryClientProvider>,
  );
};

describe('#578 KK2 harita verisi', () => {
  it('81 il, plaka 1–81, her biri bir SVG yolu', () => {
    expect(ILLER).toHaveLength(81);
    expect(ILLER.map((i) => i.plaka)).toEqual(Array.from({ length: 81 }, (_, i) => i + 1));
    expect(ILLER.every((i) => /^M /.test(i.d) && i.ad.length > 0)).toBe(true);
    expect(ILLER.find((i) => i.plaka === 34)?.ad).toBe('İstanbul');
  });
});

describe('#578 KK4 · KK5 yardımcılar', () => {
  it('arkadaşın profilinde ortak iller önce gelir', () => {
    expect(istekSirasi([61, 36, 48], [48, 36])).toEqual([
      { plaka: 36, ortak: true },
      { plaka: 48, ortak: true },
      { plaka: 61, ortak: false },
    ]);
    expect(istekSirasi([61, 36], null).every((i) => !i.ortak)).toBe(true);
  });

  it('kazanılan rozetler gerçek sayıyla; kazanılmamışlar yalnız kendi profilinde ve en sonda', () => {
    const sayilar = { lezzet: 12, doga: 5, kultur: 1, ekip: 3, planci: 4 };
    expect(rozetListesi(sayilar, true).map((r) => [r.ad, r.kazanildi, r.alt])).toEqual([
      ['lezzet', true, '12 yöresel durak'],
      ['doga', true, '5 doğa rotası'],
      ['ekip', true, 'Aynı ekiple 3 gezi'],
      ['planci', true, '4 geziyi kurdu'],
      ['kultur', false, 'Henüz yok'],
    ]);
    expect(rozetListesi({ lezzet: 12, ekip: 2 }, false).map((r) => r.ad)).toEqual(['lezzet']);
  });

  it('#876 Özet: 2×2 ızgarada ilk 4 rozet, kazanılanlar önce; "N kazanıldı" 5 rozetin tümünden', () => {
    const tumKazanildi = ozetRozetleri({ lezzet: 3, doga: 3, kultur: 3, ekip: 3, planci: 3 }, true);
    expect(tumKazanildi.gorunen.map((r) => r.ad)).toEqual(['lezzet', 'doga', 'kultur', 'ekip']);
    expect(tumKazanildi.kazanilan).toBe(5);

    const karisik = ozetRozetleri({ lezzet: 1, doga: 0, kultur: 4, ekip: 2, planci: 7 }, true);
    expect(karisik.gorunen.map((r) => [r.ad, r.kazanildi])).toEqual([
      ['kultur', true],
      ['planci', true],
      ['lezzet', false],
      ['doga', false],
    ]);
    expect(karisik.kazanilan).toBe(2);

    const arkadas = ozetRozetleri({ lezzet: 5, ekip: 1 }, false);
    expect(arkadas.gorunen.map((r) => r.ad)).toEqual(['lezzet']);
    expect(arkadas.kazanilan).toBe(1);
  });

  it('gezi oluşturma: rehberli şehir seçili, değilse aranmış; il ve arkadaş parametresi geçer', () => {
    const sehirler = [{ id: 'sehir-mugla', ad: 'Muğla' }] as Sehir[];
    expect(geziOlusturParametreleri(sehirler, { plaka: 48, arkadas: 'deniz' })).toMatchObject({ sehir: 'sehir-mugla', il: '48', arkadas: 'deniz' });
    const p = geziOlusturParametreleri(sehirler, { plaka: 36 });
    expect(p).toMatchObject({ metin: 'Kars', il: '36' });
    expect(p).not.toHaveProperty('arkadas');
    expect(geziOlusturParametreleri(sehirler, { arkadas: 'deniz' })).toEqual({ n: expect.any(String), arkadas: 'deniz' });
  });
});

describe('#578 arkadaşın profili (`Profil_v12_Arkadas`)', () => {
  it('ad, harita, ortak çipler önde, yalnız kazanılan rozetler, altta "{Ad} ile gezi planla"; Google\'a istek yok', async () => {
    const e = ciz(arkadas);
    await waitFor(() => expect(e.getByText('Deniz Kaya')).toBeTruthy());
    // #869 KK1: başlıkta "N yol arkadaşı"; il sayısı harita kartında.
    expect(e.getByText('6 yol arkadaşı')).toBeTruthy();
    expect(e.getByText('/ 81 il')).toBeTruthy();
    expect(e.getByTestId('il-34-gidilen')).toBeTruthy();
    expect(e.getByTestId('il-36-istek')).toBeTruthy();
    // Muğla ve Trabzon hem gittiği hem istediği: turuncu.
    expect(e.getByTestId('il-48-gidilen')).toBeTruthy();
    expect(e.getByTestId('il-1-bos')).toBeTruthy();
    expect(e.getByText('Gittiği (7)')).toBeTruthy();
    expect(e.getByText('Gitmek istediği yerler')).toBeTruthy();
    expect(e.getAllByText('İKİNİZ DE')).toHaveLength(2);
    const cipler = e.getAllByTestId(/^istek-/).map((c) => c.props.testID);
    expect(cipler).toEqual(['istek-36', 'istek-48', 'istek-61']);
    expect(e.queryByText('Ekle')).toBeNull();
    expect(e.queryByText('Düzenle')).toBeNull();
    expect(e.getByText('Rozetler')).toBeTruthy();
    expect(e.queryByText('Henüz yok')).toBeNull();

    fireEvent.press(e.getByTestId('istek-48'));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/(tabs)/yeni', params: expect.objectContaining({ sehir: 'sehir-mugla', il: '48', arkadas: 'deniz' }) });
    fireEvent.press(e.getByText('Deniz ile gezi planla'));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/(tabs)/yeni', params: { n: expect.any(String), arkadas: 'deniz' } });

    // #869 KK3 → KK7: geziler Geziler sekmesinde (zaman çizelgesi); yalnız izleyenin de üyesi olduğu gezi açılır.
    fireEvent.press(e.getByText('Geziler (2)'));
    expect(e.getByText('Bolu')).toBeTruthy();
    expect(e.getByText('Datça')).toBeTruthy();
    expect(e.queryByRole('button', { name: /^Bolu/ })).toBeNull();
    fireEvent.press(e.getByRole('button', { name: /^Datça, 4 gün/ }));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/seyahat/[id]', params: { id: 'g2' } });

    expect(mockSupabase.rpc).toHaveBeenCalledWith('profil_ozeti', { p_kisi: 'deniz' });
    expect(mockSupabase.functions.invoke).not.toHaveBeenCalled();
  });

  it('KK6: harita kapalıysa harita ve geziler yok', async () => {
    // #600: sunucu "yalnız ben"de istekleri, yol arkadaşı sayısını ve rozetleri de boş döner.
    const e = ciz({ ...arkadas, harita_acik: false, gidilen: null, geziler: [], istek: [], yol_arkadasi: null, rozetler: {} });
    await waitFor(() => expect(e.getByText('Deniz Kaya')).toBeTruthy());
    expect(e.queryByText(/yol arkadaşı/)).toBeNull();
    expect(e.queryByText('Gitmek istediği yerler')).toBeNull();
    expect(e.queryByText('Rozetler')).toBeNull();
    expect(e.queryByTestId('profil-harita')).toBeNull();
    expect(e.getByText('Deniz ile gezi planla')).toBeTruthy();
    // #869: v12 gibi yalnız başlık; sekme satırı ve gezi yok.
    expect(e.queryByText(/^Geziler/)).toBeNull();
    expect(e.queryByTestId(/^gezi-/)).toBeNull();
  });

  it('#614 madde 11: profil sahibi misafirse "{Ad} ile gezi planla" yok; profilin geri kalanı aynı. Normal kişide düğme var', async () => {
    mockArkadaslar = [{ user_id: 'deniz', ad: 'Deniz Kaya', foto: null, misafir: true }];
    const e = ciz(arkadas);
    await waitFor(() => expect(e.getByText('Deniz Kaya')).toBeTruthy());
    expect(e.getByText('6 yol arkadaşı')).toBeTruthy();
    expect(e.getByText('Geziler (2)')).toBeTruthy();
    expect(e.queryByTestId('profil-planla')).toBeNull();
    e.unmount();
    mockArkadaslar = [{ user_id: 'deniz', ad: 'Deniz Kaya', foto: null, misafir: false }];
    const n = ciz(arkadas);
    await waitFor(() => expect(n.getByText('Deniz ile gezi planla')).toBeTruthy());
    mockArkadaslar = [];
  });

  it('#714 KK3: liste gelene kadar düğmenin yeri tutulur; düğme sonradan belirince alt boşluk (içerik boyu) değişmez', async () => {
    const altBosluk = (e: ReturnType<typeof ciz>) => StyleSheet.flatten(e.getByTestId('profil-ozet').props.contentContainerStyle).paddingBottom;
    mockArkadaslarYukleniyor = true;
    const y = ciz(arkadas);
    await waitFor(() => expect(y.getByText('Deniz Kaya')).toBeTruthy());
    expect(y.queryByTestId('profil-planla')).toBeNull();
    const yuklenirken = altBosluk(y);
    y.unmount();
    mockArkadaslarYukleniyor = false;
    mockArkadaslar = [{ user_id: 'deniz', ad: 'Deniz Kaya', foto: null, misafir: false }];
    const n = ciz(arkadas);
    await waitFor(() => expect(n.getByTestId('profil-planla')).toBeTruthy());
    expect(altBosluk(n)).toBe(yuklenirken);
    n.unmount();
    // Misafir kesinleşince yer bırakılır (kendi profilindeki boşluk).
    mockArkadaslar = [{ user_id: 'deniz', ad: 'Deniz Kaya', foto: null, misafir: true }];
    const m = ciz(arkadas);
    await waitFor(() => expect(m.getByText('Deniz Kaya')).toBeTruthy());
    expect(altBosluk(m)).toBeLessThan(yuklenirken as number);
    mockArkadaslar = [];
  });

  it('birlikte gezmediğin kişi: profil yok', async () => {
    const e = ciz(arkadas, null);
    await waitFor(() => expect(e.getByText('Bu profili göremiyorsun.')).toBeTruthy());
  });
});

describe('#578 kendi profilin (`Profil_v12_Kendi`)', () => {
  it('Düzenle, görünürlük seçici, + Ekle, kazanılmamış rozet en sonda soluk; sabit düğme yok', async () => {
    const e = ciz(kendi);
    await waitFor(() => expect(e.getByText('Ece Özçınar')).toBeTruthy());
    expect(e.getByText('Düzenle')).toBeTruthy();
    expect(e.getByText('Gittiğin (7)')).toBeTruthy();
    expect(e.getByText('Hedef (3)')).toBeTruthy();
    expect(e.getByText('Arkadaşlar')).toBeTruthy();
    expect(e.queryByText(/Değiştir/)).toBeNull();
    expect(e.getByText('Gitmek istediğin yerler')).toBeTruthy();
    expect(e.getByText('Ekle')).toBeTruthy();
    expect(e.queryByText('İKİNİZ DE')).toBeNull();
    expect(e.getByText('Rozetlerin')).toBeTruthy();
    const rozetler = e.getAllByTestId(/^rozet-/).map((r) => r.props.testID);
    // #876: 2×2 ızgarada ilk 4 rozet (kazanılanlar önce); 5. rozet (kazanılmamış Kültür) Özet'te yok.
    expect(rozetler).toEqual(['rozet-lezzet', 'rozet-doga', 'rozet-ekip', 'rozet-planci']);
    expect(e.getByText('4 kazanıldı')).toBeTruthy();
    // #869 KK3: "Gezilerin" Özet'te yok.
    expect(e.queryByText('Gezilerin')).toBeNull();
    expect(e.queryByTestId(/^gezi-/)).toBeNull();
    expect(e.queryByTestId('profil-planla')).toBeNull();

    fireEvent.press(e.getByText('Düzenle'));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/ayarlar');
    fireEvent.press(e.getByTestId('istek-36'));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/(tabs)/yeni', params: expect.objectContaining({ metin: 'Kars', il: '36' }) });
    expect(mockRouter.push.mock.calls.at(-1)?.[0]).not.toHaveProperty('params.arkadas');

    // #869 KK7: kendi profilinde her gezi açılır; sağ altta "+ Yeni gezi".
    fireEvent.press(e.getByText('Geziler (2)'));
    fireEvent.press(e.getByRole('button', { name: /Kapadokya/ }));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/seyahat/[id]', params: { id: 'g3' } });
    fireEvent.press(e.getByTestId('profil-yeni-gezi'));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/(tabs)/yeni', params: { n: expect.any(String) } });
  });
});

describe('#578 inceleme', () => {
  it('kendi profilin yüklenemezse de "Düzenle" görünür', async () => {
    mockHata = true;
    const e = ciz(kendi);
    await waitFor(() => expect(e.getByText('Profil yüklenemedi.')).toBeTruthy());
    fireEvent.press(e.getByText('Düzenle'));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/ayarlar');
  });

  it('arkadaşın profili yüklenemezse "Düzenle" yok', async () => {
    mockHata = true;
    const e = ciz(arkadas);
    await waitFor(() => expect(e.getByText('Profil yüklenemedi.')).toBeTruthy());
    expect(e.queryByText('Düzenle')).toBeNull();
  });

  it('#869 KK3: Geziler sekmesi bütün gezileri gösterir (2 satır sınırı yok)', async () => {
    const uc = [gezi({ id: 'a' }), gezi({ id: 'b', sehir: 'Datça' }), gezi({ id: 'c', sehir: 'Kars' })];
    const e = ciz({ ...arkadas, geziler: uc });
    fireEvent.press(await e.findByText('Geziler (3)'));
    expect(e.getByText('Bolu')).toBeTruthy();
    expect(e.getByText('Kars')).toBeTruthy();
    expect(e.getByText('3 gezi')).toBeTruthy();
  });
});
