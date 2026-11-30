// #803: hazır gezi paylaş linki `/r/h/{slug}`. KK1 link biçimi; KK2 girişli kişi hazır gezi ekranına (yığın boşsa ana sayfa
// üzerinden); KK3 girişsiz kişi alıcı ekranını görür (paylaşan adı ve "N kişi gezdi" yok); KK4 veri yalnız içerik
// tablolarından (Places isteği yok), adsız durak "Durak N" + tür; KK5 girişsiz "Seyahatime al" bekleyen linki yazıp girişe
// gider (gidiş-dönüş); KK6 bulunmayan slug "Bu link açılmıyor"; KK9 girişsizde olay yazılmaz. Veriler uydurmadır.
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
const mockBekleyen = jest.fn(async (_b: { slug: string; al: boolean }) => undefined);
const mockOlay = jest.fn();
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), geriVar: false };
const mockSlug = { deger: 'eskisehirde-bir-gun' as string | string[] };

/** Supabase sahte: tablo okumaları kaydedilir; Edge Function (Places) çağrısı testi düşürür. */
const mockTablolar: string[] = [];
const mockVeri: { gezi: unknown; yerler: unknown[] } = { gezi: null, yerler: [] };
const mockInvoke = jest.fn();
jest.mock('@/lib/supabase', () => {
  const sorgu = (tablo: string) => {
    mockTablolar.push(tablo);
    const z: Record<string, unknown> = {};
    for (const k of ['select', 'eq', 'in', 'order']) z[k] = () => z;
    z.maybeSingle = async () => ({ data: mockVeri.gezi, error: null });
    z.then = (coz: (v: unknown) => unknown) => Promise.resolve({ data: tablo === 'yerler' ? mockVeri.yerler : [], error: null }).then(coz);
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
jest.mock('expo-router', () => ({
  router: {
    push: (...a: unknown[]) => mockRouter.push(...a),
    replace: (...a: unknown[]) => mockRouter.replace(...a),
    back: () => mockRouter.back(),
    canGoBack: () => mockRouter.geriVar,
  },
  useLocalSearchParams: () => ({ slug: mockSlug.deger }),
}));
jest.mock('@/features/paylasim/hazir', () => {
  const asil = jest.requireActual<typeof HazirModulu>('../hazir');
  return {
    ...asil,
    useHazirOzeti: (s: string | undefined, e: boolean) => {
      mockSorguEtkin(s, e);
      return mockSorgu;
    },
    hazirHaritaIzniAl: (s: string) => mockIzin(s),
    bekleyenHaziriYaz: (b: { slug: string; al: boolean }) => mockBekleyen(b),
  };
});

const ham = {
  id: 'gz1',
  baslik: 'Eskişehir’de bir gün',
  sehirler: { ad: 'Eskişehir' },
  gezi_gunleri: [
    {
      sira: 2,
      gezi_duraklari: [{ sira: 1, ad: 'Atlıhan', kategori: 'market', sure_dk: 30, lat: null, lng: null, place_id: 'p3' }],
    },
    {
      sira: 1,
      gezi_duraklari: [
        { sira: 2, ad: '  ', kategori: 'cafe', sure_dk: 60, lat: 39.78, lng: 30.51, place_id: 'p2' },
        { sira: 1, ad: 'Kurşunlu Külliyesi', kategori: 'museum', sure_dk: 45, lat: 39.77, lng: 30.52, place_id: 'p1' },
      ],
    },
  ],
};
const ozet = gercek.hazirOzeti(ham);

beforeEach(async () => {
  jest.clearAllMocks();
  mockOturum.hesapli = false;
  mockOturum.hazir = true;
  mockRouter.geriVar = false;
  mockSlug.deger = 'eskisehirde-bir-gun';
  mockSorgu.data = ozet;
  mockSorgu.isPending = false;
  mockSorgu.isError = false;
  mockTablolar.length = 0;
  mockVeri.gezi = null;
  mockVeri.yerler = [];
  mockInvoke.mockImplementation(() => {
    throw new Error('Places isteği gitmemeli');
  });
  await AsyncStorage.clear();
});

describe('#803 KK1: paylaş linki', () => {
  it('https://{alan}/r/h/{slug}; /gezi/ biçimi yok', () => {
    expect(gercek.hazirPaylasimLinki('eskisehirde-bir-gun', 'tripmate.app')).toBe('https://tripmate.app/r/h/eskisehirde-bir-gun');
    expect(gercek.hazirPaylasimLinki('eskisehirde-bir-gun', 'tripmate.app')).not.toMatch(/\/gezi\//);
    // Alan adı yoksa (yerel geliştirme) yalnız yol.
    expect(gercek.hazirPaylasimLinki('eskisehirde-bir-gun', '')).toBe('/r/h/eskisehirde-bir-gun');
  });
});

describe('#803 KK4: girişsiz veri (içerik tabloları)', () => {
  it('günler ve duraklar sırayla; paylaşan ve kişi sayısı yok; adsız durak "Durak N" + tür adı', () => {
    expect(ozet).toMatchObject({ kapali: false, id: 'gz1', paylasan: null, ad: 'Eskişehir’de bir gün', sehir: 'Eskişehir', gun_sayisi: 2, durak_sayisi: 3, kisi_sayisi: 0 });
    expect(ozet.gunler.map((g) => g.gun)).toEqual([1, 2]);
    expect(ozet.gunler[0].duraklar.map((d) => d.ad)).toEqual(['Kurşunlu Külliyesi', null]);
    expect(ozet.gunler[0].duraklar[1]).toEqual({ ad: null, tur: 'cafe', dakika: 60, lat: 39.78, lng: 30.51 });
    // Durak satırında place_id taşınmaz (girişli alıcıdaki ad çözümü burada yok).
    expect(ozet.gunler[0].duraklar[1]).not.toHaveProperty('place_id');
    expect(durakSatiri(ozet.gunler[0].duraklar[1], 2)).toEqual({ ust: t('paylasim.durakNo', { n: 2 }), alt: kategoriEtiketi('cafe') });
  });

  it('adı içerikte boş durağın adı aynı mekanın `yerler` satırından', () => {
    expect(gercek.adsizKimlikler(ham)).toEqual(['p2']);
    expect(gercek.hazirOzeti(ham, { p2: 'Kahve Durağı' }).gunler[0].duraklar[1].ad).toBe('Kahve Durağı');
  });

  it('yükleyici yalnız geziler ve yerler tablolarını okur; Places (Edge Function) isteği yok', async () => {
    mockVeri.gezi = ham;
    mockVeri.yerler = [{ place_id: 'p2', ad: 'Kahve Durağı' }];
    const o = await gercek.hazirOzetiGetir('eskisehirde-bir-gun');
    expect(o?.gunler[0].duraklar[1].ad).toBe('Kahve Durağı');
    expect(mockTablolar).toEqual(['geziler', 'yerler']);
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

describe('#803 KK5: bekleyen hazır gezi (gidiş-dönüş)', () => {
  it('yazılan okunur, silinince yok; bozuk kayıt yok sayılır', async () => {
    await gercek.bekleyenHaziriYaz({ slug: 'eskisehirde-bir-gun', al: true });
    expect(await gercek.bekleyenHaziriOku()).toEqual({ slug: 'eskisehirde-bir-gun', al: true });
    await gercek.bekleyenHaziriSil();
    expect(await gercek.bekleyenHaziriOku()).toBeNull();
    await AsyncStorage.setItem('hazir:bekleyen', '{bozuk');
    expect(await gercek.bekleyenHaziriOku()).toBeNull();
    await AsyncStorage.setItem('hazir:bekleyen', JSON.stringify({ slug: '../x', al: true }));
    expect(await gercek.bekleyenHaziriOku()).toBeNull();
    // Paylaşılan gezinin bekleyen linkine dokunmaz (ayrı anahtar).
    expect(await AsyncStorage.getItem('paylasim:bekleyen')).toBeNull();
  });

  it('ana sayfanın açacağı hedef: hazır gezi, linkten (`paylasim=1`), çekmece isteğe bağlı', () => {
    expect(gercek.hazirGeziHedefi('a-b', true)).toEqual({ pathname: '/gezi/[slug]', params: { slug: 'a-b', paylasim: '1', al: '1' } });
    expect(gercek.hazirGeziHedefi('a-b')).toEqual({ pathname: '/gezi/[slug]', params: { slug: 'a-b', paylasim: '1' } });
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
    expect(mockSorguEtkin).toHaveBeenCalledWith('eskisehirde-bir-gun', true);
  });

  it('KK4: harita yalnız "Haritada gör"e basınca, hazır gezinin günlük sınırıyla', async () => {
    render(<HazirPaylasimEkrani />);
    expect(screen.queryByTestId('paylasim-harita')).toBeNull();
    expect(mockIzin).not.toHaveBeenCalled();
    await act(async () => fireEvent.press(screen.getByText(t('paylasim.haritadaGor'))));
    expect(mockIzin).toHaveBeenCalledWith('eskisehirde-bir-gun');
    expect(screen.getByTestId('paylasim-harita')).toBeTruthy();
  });

  it('KK5: "Seyahatime al" bekleyen hazır geziyi (çekmece açık) yazar ve girişe gider; olay yazılmaz (KK9)', async () => {
    render(<HazirPaylasimEkrani />);
    await act(async () => fireEvent.press(screen.getByText(t('paylasim.seyahatimeAl'))));
    expect(mockBekleyen).toHaveBeenCalledWith({ slug: 'eskisehirde-bir-gun', al: true });
    expect(mockRouter.push).toHaveBeenCalledWith('/giris');
    expect(mockOlay).not.toHaveBeenCalled();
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

describe('#803 KK2: girişli kişi', () => {
  beforeEach(() => {
    mockOturum.hesapli = true;
  });

  it('yığında önceki ekran varsa hazır gezi ekranı onun yerine açılır; veri sorgusu ve olay yok', async () => {
    mockRouter.geriVar = true;
    render(<HazirPaylasimEkrani />);
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/gezi/[slug]', params: { slug: 'eskisehirde-bir-gun', paylasim: '1' } }));
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    expect(mockBekleyen).not.toHaveBeenCalled();
    expect(mockSorguEtkin).not.toHaveBeenCalled();
    expect(mockOlay).not.toHaveBeenCalled();
  });

  it('yığın boşsa (linkle açıldı) ana sayfaya gidilir, hazır gezi ana sayfanın üstünde açılır (geri ana sayfaya)', async () => {
    render(<HazirPaylasimEkrani />);
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)'));
    expect(mockBekleyen).toHaveBeenCalledWith({ slug: 'eskisehirde-bir-gun', al: false });
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
  });

  it('oturum okunmadan karar verilmez', () => {
    mockOturum.hazir = false;
    render(<HazirPaylasimEkrani />);
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(mockSorguEtkin).not.toHaveBeenCalled();
  });
});
