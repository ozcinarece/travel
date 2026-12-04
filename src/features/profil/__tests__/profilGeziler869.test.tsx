// #869 KK7 (UX önerileri kanvası r39 `Profil_v28_Geziler`, not `nProf28`): Profil › Geziler zaman çizelgesi — yıl süzgeci ve
// "N gezi", tarih rozetleri (AY / YY), "Yaklaşan · N gün", açıklama = ilk 3 durak adı (bizim içeriğimiz → oturum önbelleği;
// #893: places-light isteği yok), 3 karo (sohbet fotoğrafı → hazır gezi kapağı → gün renkli boş karo; Google fotoğrafı yok),
// "N durak · tarih aralığı", yüzler, karta dokununca gezi, kendi profilinde "+ Yeni gezi".
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor, within } from '@testing-library/react-native';

import { ProfilV12 } from '@/components/profil/ProfilV12';
import {
  cizelgeSirasi,
  durakSatiri,
  geziEtiketi,
  karolar,
  kisaTarihAraligi,
  surenGun,
  tarihRozeti,
  yaklasanGun,
  yilaGore,
  yillar,
} from '@/features/profil/geziCizelgesi';
import type { ProfilGezisi, ProfilOzeti } from '@/features/profil/profilV12';
import { sonSekmeSifirla } from '@/features/profil/sonSekme';
import { yerelTarih } from '@/lib/zaman';
import { gunRengi } from '@/theme';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));
let mockOzet: ProfilOzeti | null = null;
const mockFonksiyonlar: string[] = [];
const mockImzalanan: string[][] = [];
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: jest.fn(async () => ({ data: mockOzet, error: null })),
    from: jest.fn(),
    // #893: Edge Function çağrıları (places-light dahil) kaydedilir.
    functions: {
      invoke: jest.fn(async (ad: string) => {
        mockFonksiyonlar.push(ad);
        return { data: null, error: null };
      }),
    },
    storage: {
      from: (kova: string) => ({
        createSignedUrls: async (yollar: string[]) => {
          if (kova !== 'sohbet') return { data: null, error: { message: kova } };
          mockImzalanan.push(yollar);
          // "bozuk" yollu fotoğrafın adresi alınamaz (silinmiş dosya gibi).
          return { data: yollar.map((path) => (path.includes('bozuk') ? { path, signedUrl: '', error: 'Not found' } : { path, signedUrl: `https://depo.test/${path}`, error: null })), error: null };
        },
      }),
    },
  },
}));
jest.mock('@/features/icerik/sorgular', () => ({ useSehirler: () => ({ data: [] }) }));
jest.mock('@/features/profil/sorgular', () => ({ useProfilGuncelle: () => ({ mutate: jest.fn() }) }));
let mockCevrimdisi = false;
jest.mock('@/lib/baglanti', () => ({ useCevrimdisi: () => mockCevrimdisi }));
jest.mock('@/features/arkadaslar/sorgular', () => ({ useArkadaslarim: () => ({ data: [] }) }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ece' } } }) }));
jest.mock('@/features/canta/sorgular', () => ({ useEsyalar: () => ({ data: [] }) }));
jest.mock('@/components/canta/EsyaListem', () => ({ EsyaListem: () => null }));
// Bizim içeriğimizdeki adlar (DB) ve oturumdaki places-light önbelleği (başka ekranın aldığı; uydurma adlar). `useHafifYerler`
// çağrılırsa kaydedilir (#893: çağrılmamalı).
const ICERIK: Record<string, string> = { 'ChIJ-golcuk': 'Gölcük' };
const mockOnbellek: Record<string, string> = {};
jest.mock('@/features/icerik/mekanBilgileri', () => ({
  useIcerikMekanDb: (ids: string[]) => ({ isPending: false, data: new Map(ids.filter((id) => ICERIK[id]).map((id) => [id, { ad: ICERIK[id] }])) }),
}));
const mockHafifIstekleri: string[][] = [];
jest.mock('@/features/yerler/api', () => ({
  hafifOnbellek: {
    oku: (id: string) => (mockOnbellek[id] ? { ad: mockOnbellek[id] } : undefined),
    // #893: önbelleğin Google'a giden getirme işlevi çağrılmamalı.
    getirHepsi: (ids: string[]) => {
      mockHafifIstekleri.push(['getirHepsi', ...ids]);
      return Promise.resolve({});
    },
  },
  useHafifYerler: (ids: string[]) => {
    mockHafifIstekleri.push(ids);
    return { data: undefined };
  },
}));

const { router: mockRouter } = jest.requireMock<{ router: Record<'push', jest.Mock> }>('expo-router');

const gezi = (p: Partial<ProfilGezisi>): ProfilGezisi => ({
  id: 'g1',
  sehir: 'Bolu',
  ad: null,
  start_date: '2026-10-16',
  end_date: '2026-10-18',
  tz: 'Europe/Istanbul',
  gun_sayisi: 3,
  durak_sayisi: 11,
  kisi_sayisi: 2,
  bitti: true,
  uyesiyim: true,
  kisiler: [{ harf: 'H', foto: null, renk: 1 }],
  ...p,
});

const GELECEK = gezi({ id: 'gel', sehir: 'Bolu', ad: 'Bolu & Abant', start_date: '2099-12-18', end_date: '2099-12-20', bitti: false, durak_sayisi: 7, duraklar: ['ChIJ-golcuk', 'ChIJ-abant', 'ChIJ-kokez'], fotolar: [], kapak: null });
const DATCA = gezi({ id: 'dat', sehir: 'Muğla', ad: 'Datça & Marmaris', fotolar: ['dat/1.jpg', 'dat/bozuk.jpg', 'dat/2.jpg'], kapak: 'https://depo.test/kapak-datca.jpg', duraklar: ['ChIJ-bilinmeyen'] });
const ESKI = gezi({ id: 'esk', sehir: 'Gaziantep', start_date: '2025-04-03', end_date: '2025-04-03', gun_sayisi: 1, durak_sayisi: 4, kapak: 'https://depo.test/kapak.jpg' });

const kendi: ProfilOzeti = {
  id: 'ece',
  ad: 'Ece Özçınar',
  foto: null,
  kendi: true,
  gizlilik: 'friends',
  harita_acik: true,
  gidilen: [],
  istek: [],
  benim_istek: null,
  yol_arkadasi: 3,
  rozetler: {},
  geziler: [DATCA, ESKI, GELECEK],
};

let istemci: QueryClient | undefined;
afterEach(async () => {
  istemci?.clear();
  mockOzet = null;
  mockCevrimdisi = false;
  mockImzalanan.length = 0;
  mockHafifIstekleri.length = 0;
  mockFonksiyonlar.length = 0;
  for (const k of Object.keys(mockOnbellek)) delete mockOnbellek[k];
  jest.clearAllMocks();
  sonSekmeSifirla();
  await AsyncStorage.clear();
});

const ciz = async (o: ProfilOzeti) => {
  mockOzet = o;
  istemci = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  // #895: şehir kapakları bu dosyada boş (kapak yedeği `profilGeziKapagi895`te); RPC sorulmaz.
  istemci.setQueryData(['icerik', 'sehir-kapaklari'], []);
  const e = render(
    <QueryClientProvider client={istemci}>
      <ProfilV12 kisi={o.id} />
    </QueryClientProvider>,
  );
  fireEvent.press(await e.findByTestId('profil-sekme-geziler'));
  return e;
};

describe('#869 KK7 saf hesaplar', () => {
  it('tarih rozeti Türkçe büyük harfle kısa ay ve iki haneli yıl', () => {
    expect(tarihRozeti('2026-12-18')).toEqual({ ay: 'ARA', yil: '26' });
    expect(tarihRozeti('2026-10-16')).toEqual({ ay: 'EKİ', yil: '26' });
    expect(tarihRozeti('2025-04-03')).toEqual({ ay: 'NİS', yil: '25' });
    expect(tarihRozeti('2027-02-01')).toEqual({ ay: 'ŞUB', yil: '27' });
  });

  it('yaklaşan gün seyahatin saat diliminden; başlamış ya da bitmiş gezide yok', () => {
    const an = new Date('2026-12-01T22:30:00Z'); // İstanbul'da 2 Aralık 01:30, Londra'da 1 Aralık
    expect(yaklasanGun({ start_date: '2026-12-19', tz: 'Europe/Istanbul' }, an)).toBe(17);
    expect(yaklasanGun({ start_date: '2026-12-19', tz: 'Europe/London' }, an)).toBe(18);
    expect(yaklasanGun({ start_date: '2026-12-02', tz: 'Europe/Istanbul' }, an)).toBeNull();
    expect(yaklasanGun({ start_date: '2026-11-02', tz: 'Europe/Istanbul' }, an)).toBeNull();
  });

  it('kısa tarih aralığı', () => {
    expect(kisaTarihAraligi('2026-12-18', '2026-12-20')).toBe('18–20 Ara');
    expect(kisaTarihAraligi('2026-10-28', '2026-11-02')).toBe('28 Eki – 2 Kas');
    expect(kisaTarihAraligi('2026-12-30', '2027-01-02')).toBe('30 Ara 2026 – 2 Oca 2027');
    expect(kisaTarihAraligi('2025-04-03', '2025-04-03')).toBe('3 Nis');
  });

  it('çizelge yeniden eskiye; yıllar tekil, yeniden eskiye; yıl süzgeci', () => {
    expect(cizelgeSirasi([DATCA, ESKI, GELECEK]).map((g) => g.id)).toEqual(['gel', 'dat', 'esk']);
    expect(yillar([DATCA, ESKI, GELECEK, gezi({ id: 'x' })])).toEqual([2099, 2026, 2025]);
    expect(yilaGore([DATCA, ESKI, GELECEK], 2026).map((g) => g.id)).toEqual(['dat']);
    expect(yilaGore([DATCA, ESKI], 'tumu')).toHaveLength(2);
  });

  it('karolar: önce fotoğraflar, sonra kapak, kalanlar gün renkli boş karo; en çok 3', () => {
    expect(karolar(['a', 'b', 'c', 'd'], 'k')).toEqual([
      { tur: 'foto', uri: 'a' },
      { tur: 'foto', uri: 'b' },
      { tur: 'foto', uri: 'c' },
    ]);
    expect(karolar(['a'], 'k')).toEqual([{ tur: 'foto', uri: 'a' }, { tur: 'kapak', uri: 'k' }, { tur: 'bos', renk: gunRengi(3) }]);
    expect(karolar([], null)).toEqual([1, 2, 3].map((g) => ({ tur: 'bos', renk: gunRengi(g) })));
  });

  it('açıklama: ilk 3 durağın bilinen adları; adı bilinmeyen atlanır, hiçbiri yoksa null', () => {
    const ad = (id: string) => ({ a: 'Gölcük', c: 'Kökez', d: 'Dördüncü' })[id] ?? null;
    expect(durakSatiri(['a', 'b', 'c', 'd'], ad)).toBe('Gölcük · Kökez');
    expect(durakSatiri(['b'], ad)).toBeNull();
    expect(durakSatiri(undefined, ad)).toBeNull();
  });
});

describe('#869 KK7 Geziler zaman çizelgesi', () => {
  it('yıl süzgeci (Tümü, yıllar) ve "N gezi"; seçilen yılın gezileri', async () => {
    const e = await ciz(kendi);
    const sec = (k: string) => e.getByTestId(`gezi-yil-${k}`);
    expect(['tumu', '2099', '2026', '2025'].map((k) => sec(k).props.accessibilityRole)).toEqual(['radio', 'radio', 'radio', 'radio']);
    expect(sec('tumu').props.accessibilityState).toEqual({ checked: true });
    expect(e.getByText('3 gezi')).toBeTruthy();
    expect(e.getAllByTestId(/^gezi-(gel|dat|esk)$/).map((g) => g.props.testID)).toEqual(['gezi-gel', 'gezi-dat', 'gezi-esk']);
    fireEvent.press(sec('2025'));
    expect(e.getByText('1 gezi')).toBeTruthy();
    expect(e.queryByTestId('gezi-dat')).toBeNull();
    expect(e.getByTestId('gezi-esk')).toBeTruthy();
  });

  it('kart: tarih rozeti, "Yaklaşan · N gün" yalnız gelecek gezide (kesik kenarlı rozet), ad ve gün, "N durak · tarih"', async () => {
    const e = await ciz(kendi);
    const gel = within(e.getByTestId('gezi-gel'));
    expect(gel.getByText('ARA')).toBeTruthy();
    expect(gel.getByText('99')).toBeTruthy();
    expect(gel.getByText(/^Yaklaşan · \d+ gün$/)).toBeTruthy();
    expect(gel.getByText('Bolu & Abant')).toBeTruthy();
    expect(gel.getByText('3 gün')).toBeTruthy();
    expect(gel.getByText('7 durak · 18–20 Ara')).toBeTruthy();
    expect(e.getByTestId('gezi-rozet-gel')).toHaveStyle({ borderStyle: 'dashed' });
    const dat = within(e.getByTestId('gezi-dat'));
    expect(dat.getByText('EKİ')).toBeTruthy();
    expect(dat.queryByText(/Yaklaşan/)).toBeNull();
    expect(e.getByTestId('gezi-rozet-dat')).not.toHaveStyle({ borderStyle: 'dashed' });
    // Adı olmayan gezide şehir.
    expect(within(e.getByTestId('gezi-esk')).getByText('Gaziantep')).toBeTruthy();
    expect(within(e.getByTestId('gezi-esk')).getByText('4 durak · 3 Nis')).toBeTruthy();
  });

  it('#893: önbellek boşken places-light çağrılmıyor; ad yalnız bizim içeriğimizden, bilinmeyen durak atlanır', async () => {
    const e = await ciz(kendi);
    await waitFor(() => expect(e.getByTestId('gezi-aciklama-gel')).toHaveTextContent('Gölcük'));
    expect(e.getByTestId('gezi-aciklama-gel')).not.toHaveTextContent('·');
    // Hiç adı bilinmeyen gezide satır yok; "N durak · tarih" kalır.
    expect(e.queryByTestId('gezi-aciklama-dat')).toBeNull();
    expect(e.queryByTestId('gezi-aciklama-esk')).toBeNull();
    expect(within(e.getByTestId('gezi-dat')).getByText(/^11 durak · /)).toBeTruthy();
    expect(mockHafifIstekleri.filter((x) => x.length)).toHaveLength(0);
    expect(mockFonksiyonlar).not.toContain('places-light');
  });

  it('#893: oturumdaki places-light önbelleğindeki adlar kullanılır, yine istek yok', async () => {
    mockOnbellek['ChIJ-abant'] = 'Abant Gölü';
    mockOnbellek['ChIJ-kokez'] = 'Kökez';
    const e = await ciz(kendi);
    await waitFor(() => expect(e.getByTestId('gezi-aciklama-gel')).toHaveTextContent('Gölcük · Abant Gölü · Kökez'));
    expect(mockHafifIstekleri.filter((x) => x.length)).toHaveLength(0);
    expect(mockFonksiyonlar).not.toContain('places-light');
  });

  it('çevrimdışıyken yalnız bizim içeriğimizdeki adlar (oturum önbelleği de kullanılmaz)', async () => {
    mockCevrimdisi = true;
    mockOnbellek['ChIJ-kokez'] = 'Kökez';
    const e = await ciz(kendi);
    await waitFor(() => expect(e.getByTestId('gezi-aciklama-gel')).toHaveTextContent('Gölcük'));
    expect(e.getByTestId('gezi-aciklama-gel')).not.toHaveTextContent('Kökez');
    expect(mockHafifIstekleri).toHaveLength(0);
  });

  it('karolar: sohbet fotoğrafları (tek imza isteği; adresi alınamayan atlanır), sonra hazır gezi kapağı, sonra gün renkli boş karo', async () => {
    const e = await ciz(kendi);
    await waitFor(() => expect(e.getAllByTestId('gezi-karo-dat-foto')).toHaveLength(2));
    expect(mockImzalanan.at(-1)).toEqual(['dat/1.jpg', 'dat/2.jpg', 'dat/bozuk.jpg']);
    expect(e.getAllByTestId('gezi-karo-dat-kapak')).toHaveLength(1);
    expect(e.getAllByTestId('gezi-karo-esk-kapak')).toHaveLength(1);
    expect(e.getAllByTestId('gezi-karo-esk-bos')).toHaveLength(2);
    const bos = e.getAllByTestId('gezi-karo-gel-bos');
    expect(bos).toHaveLength(3);
    expect(bos[0]).toHaveStyle({ backgroundColor: gunRengi(1) });
    expect(bos[2]).toHaveStyle({ backgroundColor: gunRengi(3) });
  });

  it('yüzler: önce profil sahibi, sonra gezideki kişiler; karta dokununca gezi açılır; "+ Yeni gezi" Kur v11\'i açar', async () => {
    const e = await ciz(kendi);
    const dat = within(e.getByTestId('gezi-dat'));
    expect(dat.getByLabelText('Ece Özçınar')).toBeTruthy();
    expect(dat.getByLabelText('H')).toBeTruthy();
    fireEvent.press(e.getByRole('button', { name: /^Datça & Marmaris, 3 gün/ }));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/seyahat/[id]', params: { id: 'dat' } });
    fireEvent.press(e.getByRole('button', { name: 'Yeni gezi' }));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/(tabs)/yeni', params: { n: expect.any(String) } });
  });

  it('arkadaşın profilinde "+ Yeni gezi" yok; katılmadığı gezi açılmaz', async () => {
    const e = await ciz({ ...kendi, id: 'deniz', ad: 'Deniz Kaya', kendi: false, gizlilik: null, benim_istek: [], geziler: [DATCA, { ...ESKI, uyesiyim: false }] });
    expect(e.queryByTestId('profil-yeni-gezi')).toBeNull();
    expect(e.getByRole('button', { name: /^Datça & Marmaris/ })).toBeTruthy();
    expect(e.queryByRole('button', { name: /^Gaziantep/ })).toBeNull();
  });
});

describe('#869 madde 2 Geziler boş hali (kanvas `Profil_v41_BosHaller` B · B2)', () => {
  it('kendi profilinde başlık, açıklama ve tam genişlik "Yeni gezi" Kur v11\'i açar; FAB ve yıl süzgeci yok', async () => {
    const e = await ciz({ ...kendi, geziler: [] });
    expect(e.getByText('Geziler (0)')).toBeTruthy();
    const baslik = e.getByText('Henüz gezin yok');
    expect(baslik.props.accessibilityRole).toBe('header');
    expect(baslik).toHaveStyle({ fontSize: 20, fontFamily: 'Figtree_800ExtraBold' });
    expect(e.getByText('Kurduğun ve katıldığın geziler burada görünür.')).toHaveStyle({ fontSize: 15, color: '#4a5274' });
    const dugme = e.getByTestId('profil-yeni-gezi-bos');
    expect(dugme).toHaveStyle({ height: 52, borderRadius: 26, backgroundColor: '#ff7a1a' });
    expect(within(dugme).getByText('Yeni gezi')).toBeTruthy();
    expect(e.queryByTestId('profil-yeni-gezi')).toBeNull();
    expect(e.queryByTestId('gezi-yil-tumu')).toBeNull();
    expect(e.queryByText('0 gezi')).toBeNull();
    fireEvent.press(e.getByRole('button', { name: 'Yeni gezi' }));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/(tabs)/yeni', params: { n: expect.any(String) } });
  });

  it('arkadaşın profilinde yalnız "Henüz gezi yok"; düğme yok', async () => {
    const e = await ciz({ ...kendi, id: 'deniz', ad: 'Deniz Kaya', kendi: false, gizlilik: null, benim_istek: [], geziler: [] });
    expect(e.getByText('Henüz gezi yok')).toBeTruthy();
    expect(e.queryByText('Henüz gezin yok')).toBeNull();
    expect(e.queryByTestId('profil-yeni-gezi-bos')).toBeNull();
    expect(e.queryByTestId('profil-yeni-gezi')).toBeNull();
    expect(e.queryByRole('button', { name: 'Yeni gezi' })).toBeNull();
  });
});

describe('#898 KK2 süren gezide "Bugün · N. gün"', () => {
  const SUREN = { start_date: '2026-12-01', end_date: '2026-12-03', tz: 'Europe/Istanbul' };
  // İstanbul saatiyle o günün 10:00'u (UTC+3).
  const gun = (tarih: string) => new Date(`${tarih}T07:00:00Z`);

  it('başlangıç günü 1., ortası 2., son günü 3. gün; öncesinde "Yaklaşan", sonrasında etiket yok', () => {
    expect(geziEtiketi(SUREN, gun('2026-11-30'))).toBe('Yaklaşan · 1 gün');
    expect(surenGun(SUREN, gun('2026-12-01'))).toBe(1);
    expect(geziEtiketi(SUREN, gun('2026-12-01'))).toBe('Bugün · 1. gün');
    expect(geziEtiketi(SUREN, gun('2026-12-02'))).toBe('Bugün · 2. gün');
    expect(geziEtiketi(SUREN, gun('2026-12-03'))).toBe('Bugün · 3. gün');
    expect(geziEtiketi(SUREN, gun('2026-12-04'))).toBeNull();
    expect(surenGun(SUREN, gun('2026-12-04'))).toBeNull();
  });

  it('gün cihaz saatiyle değil seyahatin saat dilimiyle (trips.tz)', () => {
    const an = new Date('2026-11-30T22:30:00Z'); // İstanbul'da 1 Aralık 01:30, Londra'da 30 Kasım 22:30
    expect(geziEtiketi(SUREN, an)).toBe('Bugün · 1. gün');
    expect(geziEtiketi({ ...SUREN, tz: 'Europe/London' }, an)).toBe('Yaklaşan · 1 gün');
    const sonGece = new Date('2026-12-03T22:30:00Z'); // İstanbul'da 4 Aralık: bitti; Londra'da hâlâ son gün
    expect(geziEtiketi(SUREN, sonGece)).toBeNull();
    expect(geziEtiketi({ ...SUREN, tz: 'Europe/London' }, sonGece)).toBe('Bugün · 3. gün');
  });

  it('kartta "Yaklaşan" etiketinin yerinde ve aynı hapta; ekran okuyucu etiketinde de', async () => {
    const tarih = (fark: number) => new Date(Date.parse(`${yerelTarih(new Date(), 'Europe/Istanbul')}T00:00:00Z`) + fark * 86_400_000).toISOString().slice(0, 10);
    const suren = gezi({ id: 'sur', ad: 'Kapadokya', start_date: tarih(-1), end_date: tarih(1), bitti: false });
    const e = await ciz({ ...kendi, geziler: [suren, GELECEK, DATCA] });
    const hap = within(e.getByTestId('gezi-sur')).getByText('Bugün · 2. gün');
    const yaklasanHap = within(e.getByTestId('gezi-gel')).getByText(/^Yaklaşan · \d+ gün$/);
    expect(hap.props.style).toEqual(yaklasanHap.props.style);
    expect(hap.parent?.parent?.props.style).toEqual(yaklasanHap.parent?.parent?.props.style);
    expect(within(e.getByTestId('gezi-dat')).queryByText(/Bugün|Yaklaşan/)).toBeNull();
    expect(e.getByRole('button', { name: /^Bugün · 2\. gün, Kapadokya,/ })).toBeTruthy();
  });
});
