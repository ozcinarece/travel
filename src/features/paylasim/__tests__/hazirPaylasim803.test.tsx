// #803: hazır gezi paylaş linki `/r/h/{slug}`. KK1 link biçimi; KK2 girişli kişi hazır gezi ekranına (yığın boşsa ana sayfa
// üzerinden); KK3 girişsiz kişi alıcı ekranını görür (paylaşan adı ve "N kişi gezdi" yok); KK4 veri yalnız içerik
// tablolarından (Places isteği yok), adı boş gelen durak "Durak N" + tür; KK5 girişsiz "Seyahatime al" → giriş → aynı hazır
// gezi, çekmece açık, bir kez (bekleyen kayıt gerçek depolamayla; ana sayfa ile bu ekranın yarışı); KK6 bulunmayan slug
// "Bu link açılmıyor"; KK9 girişsizde ve eski `/gezi/` linkinden (`eski=1`) olay bayrağı yok. Veriler uydurmadır.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { t } from '@/i18n';
import { kategoriEtiketi } from '@/lib/kategori';

import HazirPaylasimEkrani from '@/app/r/h/[slug]';

import { durakSatiri, type AcikPaylasimOzeti } from '../alici';
import type * as HazirModulu from '../hazir';

const gercek = jest.requireActual<typeof HazirModulu>('../hazir');

const mockOturum = { hesapli: false, hazir: true };
const mockSorgu = { data: null as AcikPaylasimOzeti | null, isPending: false, isError: false, isFetching: false, refetch: jest.fn() };
const mockSorguEtkin = jest.fn((_s: string | undefined, _e: boolean) => undefined);
const mockIzin = jest.fn(async (_s: string) => true);
const mockOlay = jest.fn();
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), geriVar: false };
const mockParam: { slug: string | string[]; eski?: string } = { slug: 'eskisehirde-bir-gun' };
const mockOdak = { var: true };
// #809 KK3: gerçek StackRouter ile kök yığın taklidi. Bu ekranın route key'i `rh`; `dispatch` eylemi yalnız hedef bu yığınsa uygular.
type YiginDurumu = { key: string; index: number; routes: { key: string; name: string }[]; routeNames: string[]; type: 'stack'; stale: false };
const mockYigin: { durum: YiginDurumu } = { durum: null as unknown as YiginDurumu };
const yigin = (...adlar: string[]): YiginDurumu => ({
  key: 'kok',
  index: adlar.length - 1,
  routes: adlar.map((a) => ({ key: a === 'r/h/[slug]' ? 'rh' : `${a}-k`, name: a })),
  routeNames: ['(tabs)', 'r/h/[slug]', 'gezi/[slug]'],
  type: 'stack',
  stale: false,
});
// Gerçek kural (useOnAction): hedefsiz eylem de bu yığına uygulanır; StackRouter POP hedefsizse yığının üstünü kapatır.
const mockYiginaUygula = (e: { type: string; payload?: object; source?: string; target?: string }) => {
  const { StackRouter } = jest.requireActual<typeof import('expo-router')>('expo-router');
  const r = StackRouter({});
  if (e.target !== undefined && e.target !== mockYigin.durum.key) return;
  const yeni = r.getStateForAction(mockYigin.durum as never, e as never, { routeNames: mockYigin.durum.routeNames, routeParamList: {}, routeGetIdList: {} });
  if (yeni) mockYigin.durum = yeni as unknown as YiginDurumu;
};
const mockGezinme = { getState: () => mockYigin.durum, dispatch: jest.fn(mockYiginaUygula) };

/** Supabase sahte: tablo okumaları kaydedilir; Edge Function (Places) çağrısı testi düşürür. */
const mockTablolar: string[] = [];
const mockVeri: { gezi: unknown } = { gezi: null };
const mockInvoke = jest.fn();
jest.mock('@/lib/supabase', () => {
  const sorgu = (tablo: string) => {
    mockTablolar.push(tablo);
    const z: Record<string, unknown> = {};
    for (const k of ['select', 'eq', 'or', 'in', 'order']) z[k] = () => z;
    z.maybeSingle = async () => ({ data: mockVeri.gezi, error: null });
    return z;
  };
  return { supabase: { from: sorgu, rpc: jest.fn(), functions: { invoke: (...a: unknown[]) => mockInvoke(...a) } } };
});
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/oturum', () => ({ useOturum: () => mockOturum }));
jest.mock('@/lib/acilis', () => ({ acilisKarariniKapat: jest.fn() }));
jest.mock('@/components/seyahatler/SeyahatKapagi', () => ({ SeyahatKapagi: () => null }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
jest.mock('@/features/icerik/sorgular', () => ({ olayYaz: (...a: unknown[]) => mockOlay(...a) }));
// #1378: davet ve paylaşım yolu olayı `icerik/olay`'dan yazar.
jest.mock('@/features/icerik/olay', () => ({ olayYaz: (...a: unknown[]) => mockOlay(...a) }));
jest.mock('expo-router', () => ({
  router: {
    push: (...a: unknown[]) => mockRouter.push(...a),
    replace: (...a: unknown[]) => mockRouter.replace(...a),
    // `router.back()` yığına hedefsiz POP olarak uygulanır (üstteki ekranı kapatır).
    back: () => {
      mockRouter.back();
      if (mockYigin.durum) mockYiginaUygula({ type: 'POP', payload: { count: 1 } });
    },
    canGoBack: () => mockRouter.geriVar,
  },
  useLocalSearchParams: () => mockParam,
  useNavigation: () => mockGezinme,
  useRoute: () => ({ key: 'rh', name: 'r/h/[slug]' }),
  // Odaktaysa (mockOdak.var) geri çağrı etkin; #809 KK3 için odak dışı / odağa dönüş taklit edilir.
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => (mockOdak.var ? cb() : undefined), [cb, mockOdak.var]);
  },
}));
// Yalnız veri sorgusu ve harita izni taklit; bekleyen kayıt (bekleyenHaziri*) gerçek, depolama bellek içi AsyncStorage taklidi.
jest.mock('@/features/paylasim/hazir', () => {
  const asil = jest.requireActual<typeof HazirModulu>('../hazir');
  return {
    ...asil,
    useHazirOzeti: (s: string | undefined, e: boolean) => {
      mockSorguEtkin(s, e);
      return mockSorgu;
    },
    hazirHaritaIzniAl: (s: string) => mockIzin(s),
  };
});

const ham = {
  id: 'gz1',
  baslik: 'Eskişehir’de bir gün',
  sehirler: { ad: 'Eskişehir' },
  gezi_gunleri: [
    { sira: 2, gezi_duraklari: [{ sira: 1, ad: 'Atlıhan', kategori: 'market', sure_dk: 30, lat: null, lng: null }] },
    {
      sira: 1,
      gezi_duraklari: [
        { sira: 2, ad: '  ', kategori: 'cafe', sure_dk: 60, lat: 39.78, lng: 30.51 },
        { sira: 1, ad: 'Kurşunlu Külliyesi', kategori: 'museum', sure_dk: 45, lat: 39.77, lng: 30.52 },
      ],
    },
  ],
};
const ozet = gercek.hazirOzeti(ham);
const SLUG = 'eskisehirde-bir-gun';
const kayit = async () => {
  const ham = await AsyncStorage.getItem('hazir:bekleyen');
  return ham ? JSON.parse(ham) : null;
};
const geziAcilislari = () =>
  [...mockRouter.replace.mock.calls, ...mockRouter.push.mock.calls].filter((c) => (c[0] as { pathname?: string })?.pathname === '/gezi/[slug]');

beforeEach(async () => {
  jest.clearAllMocks();
  mockOturum.hesapli = false;
  mockOturum.hazir = true;
  mockRouter.geriVar = false;
  mockOdak.var = true;
  mockYigin.durum = yigin('(tabs)', 'r/h/[slug]');
  for (const k of Object.keys(mockParam)) delete (mockParam as Record<string, unknown>)[k];
  mockParam.slug = SLUG;
  mockSorgu.data = ozet;
  mockSorgu.isPending = false;
  mockSorgu.isError = false;
  mockTablolar.length = 0;
  mockVeri.gezi = null;
  mockInvoke.mockImplementation(() => {
    throw new Error('Places isteği gitmemeli');
  });
  await AsyncStorage.clear();
});

describe('#803 KK1: paylaş linki', () => {
  it('https://{alan}/r/h/{slug}; /gezi/ biçimi yok', () => {
    expect(gercek.hazirPaylasimLinki(SLUG, 'tripmate.app')).toBe('https://tripmate.app/r/h/eskisehirde-bir-gun');
    expect(gercek.hazirPaylasimLinki(SLUG, 'tripmate.app')).not.toMatch(/\/gezi\//);
    // Alan adı yoksa (yerel geliştirme) yalnız yol.
    expect(gercek.hazirPaylasimLinki(SLUG, '')).toBe('/r/h/eskisehirde-bir-gun');
  });
});

describe('#803 KK4: girişsiz veri (içerik tabloları)', () => {
  it('günler ve duraklar sırayla; paylaşan ve kişi sayısı yok; adı boş gelen durak "Durak N" + tür adı (istemci savunması)', () => {
    expect(ozet).toMatchObject({ kapali: false, id: 'gz1', paylasan: null, ad: 'Eskişehir’de bir gün', sehir: 'Eskişehir', gun_sayisi: 2, durak_sayisi: 3, kisi_sayisi: 0 });
    expect(ozet.gunler.map((g) => g.gun)).toEqual([1, 2]);
    expect(ozet.gunler[0].duraklar.map((d) => d.ad)).toEqual(['Kurşunlu Külliyesi', null]);
    expect(ozet.gunler[0].duraklar[1]).toEqual({ ad: null, tur: 'cafe', dakika: 60, lat: 39.78, lng: 30.51 });
    expect(durakSatiri(ozet.gunler[0].duraklar[1], 2)).toEqual({ ust: t('paylasim.durakNo', { n: 2 }), alt: kategoriEtiketi('cafe') });
  });

  it('yükleyici yalnız geziler sorgusunu atar (günler ve duraklar gömülü); Places (Edge Function) isteği yok', async () => {
    mockVeri.gezi = ham;
    const o = await gercek.hazirOzetiGetir(SLUG);
    expect(o?.durak_sayisi).toBe(3);
    expect(mockTablolar).toEqual(['geziler']);
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it('KK6: bulunmayan / yayında olmayan slug null; biçim dışı slug sunucuya gitmez', async () => {
    expect(await gercek.hazirOzetiGetir('yok-boyle-gezi')).toBeNull();
    expect(mockTablolar).toEqual(['geziler']);
    mockTablolar.length = 0;
    for (const s of ['', 'A', 'x/../y', 'ŞEHİR', 'a'.repeat(81), undefined]) expect(await gercek.hazirOzetiGetir(s)).toBeNull();
    expect(mockTablolar).toEqual([]);
  });
});

describe('#803 KK5: bekleyen hazır gezi', () => {
  it('yazılan okunur, silinince yok; bozuk kayıt yok sayılır; paylaşılan gezinin kaydına dokunmaz', async () => {
    await gercek.bekleyenHaziriYaz({ slug: SLUG, al: true, paylasim: true });
    expect(await gercek.bekleyenHaziriOku()).toEqual({ slug: SLUG, al: true, paylasim: true });
    await gercek.bekleyenHaziriSil();
    expect(await gercek.bekleyenHaziriOku()).toBeNull();
    await AsyncStorage.setItem('hazir:bekleyen', '{bozuk');
    expect(await gercek.bekleyenHaziriOku()).toBeNull();
    await AsyncStorage.setItem('hazir:bekleyen', JSON.stringify({ slug: '../x', al: true }));
    expect(await gercek.bekleyenHaziriOku()).toBeNull();
    expect(await AsyncStorage.getItem('paylasim:bekleyen')).toBeNull();
  });

  it('aynı anda iki alıcı (ana sayfa ve r/h): kaydı yalnız biri alır; başka slug için kayıt yerinde kalır', async () => {
    await gercek.bekleyenHaziriYaz({ slug: SLUG, al: true, paylasim: true });
    expect(await gercek.bekleyenHaziriAl('baska-gezi')).toBeNull();
    const [a, b] = await Promise.all([gercek.bekleyenHaziriAl(), gercek.bekleyenHaziriAl(SLUG)]);
    expect([a, b].filter(Boolean)).toEqual([{ slug: SLUG, al: true, paylasim: true }]);
    expect(await kayit()).toBeNull();
  });

  it('ana sayfanın açacağı hedef: hazır gezi; `paylasim=1` yalnız yeni linkten, çekmece isteğe bağlı', () => {
    expect(gercek.hazirGeziHedefi('a-b', true)).toEqual({ pathname: '/gezi/[slug]', params: { slug: 'a-b', link: '1', paylasim: '1', al: '1' } });
    expect(gercek.hazirGeziHedefi('a-b')).toEqual({ pathname: '/gezi/[slug]', params: { slug: 'a-b', link: '1', paylasim: '1' } });
    expect(gercek.hazirGeziHedefi('a-b', false, false)).toEqual({ pathname: '/gezi/[slug]', params: { slug: 'a-b', link: '1' } });
  });

  it('#809 KK+2: "Hazır gezilere bak" bu ekranın altındaki en yakın `geziler`e döner; yoksa ya da ekran yığında değilse replace', () => {
    const e = (key: string, name: string) => ({ key, name });
    expect(gercek.hazirGezilereDonus([e('t', '(tabs)'), e('l', 'geziler'), e('g', 'gezi/[slug]')], 'g')).toEqual({ tur: 'pop', adim: 1 });
    expect(gercek.hazirGezilereDonus([e('l1', 'geziler'), e('l2', 'geziler'), e('a', 'ara'), e('g', 'gezi/[slug]')], 'g')).toEqual({ tur: 'pop', adim: 2 });
    // Üstteki `geziler` bu ekranın altında değil: sayılmaz.
    expect(gercek.hazirGezilereDonus([e('t', '(tabs)'), e('g', 'gezi/[slug]'), e('l', 'geziler')], 'g')).toEqual({ tur: 'replace' });
    expect(gercek.hazirGezilereDonus([e('l', 'geziler'), e('x', 'ara')], 'g')).toEqual({ tur: 'replace' });
    expect(gercek.hazirGezilereDonus(undefined, 'g')).toEqual({ tur: 'replace' });
  });
});

describe('#803 girişsiz alıcı ekranı (KK3–KK6, KK9)', () => {
  it('KK3: başlık, "N gün · N durak" (kişi yok), paylaşan satırı yok, gün çipleri ve durak listesi', () => {
    render(<HazirPaylasimEkrani />);
    expect(screen.getByText('Eskişehir’de bir gün')).toBeTruthy();
    expect(screen.getByText(`${t('paylasim.gun', { n: 2 })} · ${t('paylasim.durak', { n: 3 })}`)).toBeTruthy();
    expect(screen.queryByText(/paylaştı/)).toBeNull();
    expect(screen.queryByText(/kişi/)).toBeNull();
    expect(screen.getByText(t('paylasim.gunCip', { n: 1 }))).toBeTruthy();
    expect(screen.getByText('Kurşunlu Külliyesi')).toBeTruthy();
    expect(screen.getByText(t('paylasim.durakNo', { n: 2 }))).toBeTruthy();
    expect(screen.getByText(t('paylasim.haritadaGor'))).toBeTruthy();
    expect(screen.getByText(t('paylasim.seyahatimeAl'))).toBeTruthy();
    expect(mockSorguEtkin).toHaveBeenCalledWith(SLUG, true);
  });

  it('KK4: harita yalnız "Haritada gör"e basınca, hazır gezinin günlük sınırıyla', async () => {
    render(<HazirPaylasimEkrani />);
    expect(screen.queryByTestId('paylasim-harita')).toBeNull();
    expect(mockIzin).not.toHaveBeenCalled();
    await act(async () => fireEvent.press(screen.getByText(t('paylasim.haritadaGor'))));
    expect(mockIzin).toHaveBeenCalledWith(SLUG);
    expect(screen.getByTestId('paylasim-harita')).toBeTruthy();
  });

  it('KK5: "Seyahatime al" bekleyen hazır geziyi (çekmece açık) yazar ve girişe gider; olay yazılmaz (KK9)', async () => {
    render(<HazirPaylasimEkrani />);
    await act(async () => fireEvent.press(screen.getByText(t('paylasim.seyahatimeAl'))));
    expect(await kayit()).toEqual({ slug: SLUG, al: true, paylasim: true });
    expect(mockRouter.push).toHaveBeenCalledWith('/giris');
    expect(mockOlay).not.toHaveBeenCalled();
  });

  it('KK9: eski /gezi/ linkinden (`eski=1`) gelende bekleyen kayıtta olay bayrağı yok', async () => {
    mockParam.eski = '1';
    render(<HazirPaylasimEkrani />);
    await act(async () => fireEvent.press(screen.getByText(t('paylasim.seyahatimeAl'))));
    expect(await kayit()).toEqual({ slug: SLUG, al: true, paylasim: false });
  });

  it('KK6: bulunmayan ya da yayında olmayan slug "Bu link açılmıyor"', () => {
    mockSorgu.data = null;
    render(<HazirPaylasimEkrani />);
    expect(screen.getByText(t('paylasim.gecersizBaslik'))).toBeTruthy();
    expect(screen.getByText(t('paylasim.gecersizMetin'))).toBeTruthy();
    fireEvent.press(screen.getByText(t('paylasim.hazirGeziler')));
    expect(mockRouter.replace).toHaveBeenCalledWith('/giris');
  });

  it('ağ hatasında "Tekrar dene"', () => {
    mockSorgu.isError = true;
    render(<HazirPaylasimEkrani />);
    fireEvent.press(screen.getByText(t('paylasim.tekrarDene')));
    expect(mockSorgu.refetch).toHaveBeenCalled();
  });
});

describe('#803 KK2: girişli açılış', () => {
  beforeEach(() => {
    mockOturum.hesapli = true;
  });

  it('yığında önceki ekran varsa hazır gezi ekranı onun yerine açılır; kayıt yazılmaz, veri sorgusu ve olay yok', async () => {
    mockRouter.geriVar = true;
    render(<HazirPaylasimEkrani />);
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/gezi/[slug]', params: { slug: SLUG, link: '1', paylasim: '1' } }));
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    expect(await kayit()).toBeNull();
    expect(mockSorguEtkin).not.toHaveBeenCalled();
    expect(mockOlay).not.toHaveBeenCalled();
  });

  it('yığın boşsa (linkle açıldı) ana sayfaya gidilir; ana sayfa hazır geziyi (çekmece kapalı) üstüne açar', async () => {
    render(<HazirPaylasimEkrani />);
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)'));
    expect(await kayit()).toEqual({ slug: SLUG, al: false, paylasim: true });
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
  });

  it('KK9: eski linkten (`eski=1`) olay bayrağı olmadan açılır', async () => {
    mockParam.eski = '1';
    mockRouter.geriVar = true;
    render(<HazirPaylasimEkrani />);
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/gezi/[slug]', params: { slug: SLUG, link: '1' } }));
  });

  it('oturum okunmadan karar verilmez', () => {
    mockOturum.hazir = false;
    render(<HazirPaylasimEkrani />);
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(mockSorguEtkin).not.toHaveBeenCalled();
  });
});

describe('#803 KK5 gidiş-dönüş: girişsiz "Seyahatime al" → giriş → aynı hazır gezi, çekmece açık, bir kez', () => {
  /** Girişsiz açılış, "Seyahatime al", sonra giriş tamamlanır (ekran yığında kalır, oturum hesaplı olur). */
  async function girisYap() {
    const ekran = render(<HazirPaylasimEkrani />);
    await act(async () => fireEvent.press(screen.getByText(t('paylasim.seyahatimeAl'))));
    expect(mockRouter.push).toHaveBeenCalledWith('/giris');
    return ekran;
  }

  it('yığın boşsa bu ekran kaydı al:true korunarak ana sayfaya bırakır; ana sayfa çekmece açık bir kez açar', async () => {
    const ekran = await girisYap();
    mockOturum.hesapli = true;
    ekran.rerender(<HazirPaylasimEkrani />);
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)'));
    // Son kayıt al:true (al:false ile ezilmedi).
    expect(await kayit()).toEqual({ slug: SLUG, al: true, paylasim: true });
    // Ana sayfanın aldığı kayıt (index.tsx: bekleyenHaziriAl → push(hazirGeziHedefi(...))).
    const ana = await gercek.bekleyenHaziriAl();
    expect(ana).toEqual({ slug: SLUG, al: true, paylasim: true });
    expect(geziAcilislari()).toHaveLength(0);
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
  });

  it('yığında ekran varsa bu ekran hazır geziyi çekmece açık bir kez açar; ana sayfaya kayıt kalmaz', async () => {
    const ekran = await girisYap();
    mockOturum.hesapli = true;
    mockRouter.geriVar = true;
    ekran.rerender(<HazirPaylasimEkrani />);
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/gezi/[slug]', params: { slug: SLUG, link: '1', paylasim: '1', al: '1' } }));
    expect(await gercek.bekleyenHaziriAl()).toBeNull();
    expect(geziAcilislari()).toHaveLength(1);
  });

  it('ana sayfa kaydı önce aldıysa bu ekran ikinci kez açmaz', async () => {
    const ekran = await girisYap();
    // Giriş sonrası ana sayfa açıldı ve kaydı aldı (hazır geziyi o açar).
    expect(await gercek.bekleyenHaziriAl()).toEqual({ slug: SLUG, al: true, paylasim: true });
    mockOturum.hesapli = true;
    mockRouter.geriVar = true;
    ekran.rerender(<HazirPaylasimEkrani />);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(geziAcilislari()).toHaveLength(0);
  });

  it('#809 KK3: ana sayfa kaydı aldıysa odağa dönünce yalnız bu ekran yığından çıkar; çıkana kadar yükleme görünür', async () => {
    const ekran = await girisYap();
    expect(await gercek.bekleyenHaziriAl()).toEqual({ slug: SLUG, al: true, paylasim: true });
    // Hazır gezi bu ekranın üstünde açık: odak dışındayken çıkış yok.
    mockYigin.durum = yigin('(tabs)', 'r/h/[slug]', 'gezi/[slug]');
    mockOdak.var = false;
    mockOturum.hesapli = true;
    ekran.rerender(<HazirPaylasimEkrani />);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(mockGezinme.dispatch).not.toHaveBeenCalled();
    expect(screen.toJSON()).not.toBeNull();
    // Geri tuşuyla bu ekrana dönüldü (hazır gezi kapandı): ekran kendi key'iyle çıkar, ana sayfa kalır.
    mockYigin.durum = yigin('(tabs)', 'r/h/[slug]');
    mockOdak.var = true;
    ekran.rerender(<HazirPaylasimEkrani />);
    await waitFor(() => expect(mockGezinme.dispatch).toHaveBeenCalledTimes(1));
    expect(mockGezinme.dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'POP', source: 'rh', target: 'kok' }));
    expect(mockYigin.durum.routes.map((r) => r.name)).toEqual(['(tabs)']);
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(geziAcilislari()).toHaveLength(0);
  });

  it('#809 KK3: ekran odaktayken üstüne hazır gezi itilirse itilen ekran kapanmaz; yalnız bu ekran kalkar', async () => {
    const ekran = await girisYap();
    expect(await gercek.bekleyenHaziriAl()).toEqual({ slug: SLUG, al: true, paylasim: true });
    // Ana sayfa kaydı aldı ve hazır geziyi itti; bu ekranın odak geri çağrısı itmeyle aynı anda çalışıyor (en kötü sıra;
    // gerçekte itme sonrası odak düşer). Eski `router.back()` burada üstteki hazır geziyi kapatırdı.
    mockYigin.durum = yigin('(tabs)', 'r/h/[slug]', 'gezi/[slug]');
    mockRouter.geriVar = true;
    mockOdak.var = true;
    mockOturum.hesapli = true;
    ekran.rerender(<HazirPaylasimEkrani />);
    await waitFor(() => expect(mockGezinme.dispatch).toHaveBeenCalledTimes(1));
    expect(mockYigin.durum.routes.map((r) => r.name)).toEqual(['(tabs)', 'gezi/[slug]']);
    expect(mockYigin.durum.index).toBe(1);
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('#809 KK3: yığında altında ekran yoksa ana sayfaya geçer', async () => {
    const ekran = await girisYap();
    await gercek.bekleyenHaziriAl();
    mockYigin.durum = yigin('r/h/[slug]');
    mockOturum.hesapli = true;
    ekran.rerender(<HazirPaylasimEkrani />);
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)'));
    expect(mockGezinme.dispatch).not.toHaveBeenCalled();
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(geziAcilislari()).toHaveLength(0);
  });
});
