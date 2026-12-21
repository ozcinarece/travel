// #1083 Nereye takip (#1081 incelemesinden kalanlar; kanvas `Kur_v39_Nereye`, UX önerileri kanvası r50): üst kısım tek satır ve
// büyüteç (KK1), Google beklenirken çark (KK2), çözülme zaman aşımı ve ✕ iptali (KK3), rehberli şehirler yüklenmeden satır
// pasif (KK4), ekran okuyucu ipuçları (KK5), il satırında 4 ad (KK8), hazır gezi kartında ilk 3 durak (KK9). KK7: geziAl.test.tsx.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { GeziKurEkrani } from '@/components/geziKur/GeziKurEkrani';
import { COZUM_SURESI_MS, durakAdlari, ONERI_ADI_EN_COK, zamanAsimiyla } from '@/features/geziKur/nereye';
import type { IlYeri } from '@/features/icerik/ilOnerileri';
import type { AkisGezisi } from '@/features/icerik/kesfetAkisi';
import { t } from '@/i18n';
import tr from '@/i18n/tr.json';

// #1572: il tanıtımı yok (B1 öncesi gibi); il seçimi bugünkü yoldan sihirbazı açar.
jest.mock('@/features/geziKur/ilTanitimi', () => ({ ...jest.requireActual<object>('@/features/geziKur/ilTanitimi'), useIlTanitimi: () => ({ isPending: false, data: null }) }));
jest.mock('@/features/icerik/sehirKapaklari', () => ({
  ...jest.requireActual<object>('@/features/icerik/sehirKapaklari'),
  useSehirKapaklari: () => ({ data: [] }),
}));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
// #1504: yayındaki il kimliği yok (bugünkü yol; il kimliği nereye1504.test.tsx'te).
jest.mock('@/features/geziKur/ilKimligi', () => ({
  ...jest.requireActual<object>('@/features/geziKur/ilKimligi'),
  useIlKimlikleri: () => ({ data: {}, isError: false }),
}));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } }, hazir: true, hesapli: true }) }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), navigate: jest.fn(), canGoBack: () => true },
}));

const gezi = (id: string, sehirId: string, baslik: string, ilkDuraklar?: string[]): AkisGezisi => ({
  id,
  sehir_id: sehirId,
  baslik,
  slug: `${id}-slug`,
  kapak_url: null,
  ozet: null,
  yazi_md: null,
  yazar_ad: null,
  gun_sayisi: 2,
  mekan_sayisi: 5,
  sira: null,
  created_at: '2026-11-01',
  amaclar: [],
  sehirler: { ad: 'Bolu', slug: 'bolu' },
  gunDuraklari: [5, 4],
  ilkDuraklar,
});
const mockGeziler: AkisGezisi[] = [gezi('bolu2', 's-bolu', "Bolu'da 2 gün", ['Abant Gölü', 'Gölcük Tabiat Parkı', 'Kökez Çarşısı']), gezi('bolu-eski', 's-bolu', 'Eski kayıt')];
jest.mock('@/features/icerik/kesfetAkisi', () => ({
  ...jest.requireActual<object>('@/features/icerik/kesfetAkisi'),
  useKesfetAkisi: () => ({ data: mockGeziler, isLoading: false, isError: false }),
}));
jest.mock('@/features/arkadaslar/sorgular', () => ({ useArkadasPaylasimlari: () => ({ data: [] }), useArkadaslarim: () => ({ data: [] }) }));
const mockSehirler = [{ id: 's-bolu', ad: 'Bolu', slug: 'bolu' }];
let mockSehirlerYukleniyor = false;
jest.mock('@/features/icerik/sorgular', () => ({
  useSehirler: () => (mockSehirlerYukleniyor ? { data: undefined, isLoading: true } : { data: mockSehirler, isLoading: false }),
}));

const mockSecim = { place_id: 'p-x', ad: 'Kars', ikincil: 'Türkiye', lat: 40.6, lng: 43.1, tz: 'Europe/Istanbul', country_code: 'TR' };
const mockAdla = jest.fn(async (_ad: string, _girdi?: string): Promise<typeof mockSecim> => mockSecim);
jest.mock('@/features/sihirbaz/girisler', () => ({
  adlaSehirSecimi: (ad: string, girdi?: string) => mockAdla(ad, girdi),
  sehirSecimi: jest.fn(),
  icerikSehirSecimi: jest.fn(),
  useIcerikSehirSecimi: () => ({ data: undefined }),
}));
let mockIlYerleri: IlYeri[] | undefined;
// #1546: il satırı `ilListesiYerleri`'nden sayar; kimlikli, `sira`lı satırlar.
const ilSatirlari = (adlar: string[]): IlYeri[] =>
  adlar.map((ad, i) => ({ id: `y${i + 1}`, sira: i + 1, ad, kategori: 'doga', ilce: null, merkeze_km: null, neden: null, place_id: `p-${i + 1}`, primary_type: null, lat: null, lng: null }));
jest.mock('@/features/icerik/ilOnerileri', () => ({
  ...jest.requireActual<object>('@/features/icerik/ilOnerileri'),
  useIlYerleri: (e: { slug: string } | null) => ({ data: e ? mockIlYerleri : undefined }),
}));
// Google Autocomplete: `undefined` = yanıt bekleniyor; `hata` = istek düştü.
let mockGoogle: { place_id: string; ana: string; ikincil: string; tipler: string[] }[] | undefined | 'hata';
const mockGoogleIstegi = jest.fn((_g: string) => undefined);
jest.mock('@/features/yerler/api', () => ({
  ...jest.requireActual<object>('@/features/yerler/api'),
  useSehirOnerileri: (g: string) => {
    mockGoogleIstegi(g);
    if (mockGoogle === 'hata') return { data: undefined, isError: true, error: new Error('ağ'), isFetching: false };
    return { data: g ? mockGoogle : undefined, isError: false, isFetching: !!g && mockGoogle === undefined };
  },
}));

beforeEach(() => {
  mockIlYerleri = ilSatirlari(['Abant Gölü', 'Gölcük Tabiat Parkı', 'Yedigöller Milli Parkı', 'Mudurnu Arasta Çarşısı', 'Bolu Kalesi']);
  mockGoogle = undefined;
  mockSehirlerYukleniyor = false;
  jest.clearAllMocks();
});
afterEach(() => {
  jest.useRealTimers();
});

const yaz = (metin: string) => fireEvent.changeText(screen.getByLabelText(t('geziKur.sehirEtiket')), metin);
const temizle = () => fireEvent.press(screen.getByLabelText(t('geziKur.sehirTemizle')));
const ertelenmis = <T,>() => {
  let coz!: (x: T) => void;
  const soz = new Promise<T>((c) => {
    coz = c;
  });
  return { soz, coz };
};

describe('#1083 KK1 üst kısım (kanvas Kur_v39_Nereye)', () => {
  it('geri oku başlıkla aynı satırda; başlığın üstünde ayrı satır yok', () => {
    render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    const ust = screen.getByTestId('kur-ust');
    expect(StyleSheet.flatten(ust.props.style)).toMatchObject({ flexDirection: 'row', alignItems: 'center' });
    expect(within(ust).getByLabelText(t('genel.geri'))).toBeTruthy();
    expect(within(ust).getByText(t('geziKur.baslik'))).toBeTruthy();
    // Başlık eski ayrı satırdaki üst boşluğu taşımaz.
    expect(StyleSheet.flatten(within(ust).getByText(t('geziKur.baslik')).props.style).paddingTop).toBeUndefined();
  });

  it('kutuda konum ikonu yerine büyüteç (20 pt, r 7 daire + sap)', () => {
    render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    const kutu = within(screen.getByTestId('kur-sehir-kutu'));
    expect(kutu.UNSAFE_getByType(Svg).props).toMatchObject({ width: 22, height: 22, strokeWidth: 2.4 });
    expect(kutu.UNSAFE_getByType(Circle).props).toMatchObject({ cx: 11, cy: 11, r: 7 });
    expect(kutu.UNSAFE_getAllByType(Path).map((p) => p.props.d)).toEqual(['M20 20l-3.5-3.5']);
  });
});

describe('#1083 KK2 Google beklenirken boş ekran yok', () => {
  it('eşleşmesiz yazımda yanıt beklenirken çark; sonuç gelmezse "Sonuç bulunamadı"', async () => {
    const { rerender } = render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    yaz('Paris');
    expect(mockGoogleIstegi).toHaveBeenLastCalledWith('Paris');
    expect(screen.getByTestId('nereye-bekliyor')).toBeTruthy();
    expect(screen.queryByText(t('geziKur.nereye.sonucBulunamadi'))).toBeNull();
    mockGoogle = [];
    rerender(<GeziKurEkrani onKendiRota={jest.fn()} />);
    expect(await screen.findByText(t('geziKur.nereye.sonucBulunamadi'))).toBeTruthy();
    expect(screen.queryByTestId('nereye-bekliyor')).toBeNull();
  });

  it('sonuç gelince çark kalkar; hata olursa çark yerine hata metni', async () => {
    mockGoogle = [{ place_id: 'p-paris', ana: 'Paris', ikincil: 'Fransa', tipler: [] }];
    const { rerender } = render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    yaz('Paris');
    expect(screen.queryByTestId('nereye-bekliyor')).toBeNull();
    expect(screen.getByTestId('nereye-satir-0')).toBeTruthy();
    mockGoogle = 'hata';
    rerender(<GeziKurEkrani onKendiRota={jest.fn()} />);
    expect(await screen.findByText(t('sihirbaz.nereye.araHata'))).toBeTruthy();
    expect(screen.queryByTestId('nereye-bekliyor')).toBeNull();
  });

  it('rehberli şehirler yüklenirken eşleşmesiz yazımda çark; 2 harften kısa yazımda Google yok, "Sonuç bulunamadı"', () => {
    mockSehirlerYukleniyor = true;
    const { unmount } = render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    yaz('Paris');
    expect(screen.getByTestId('nereye-bekliyor')).toBeTruthy();
    unmount();
    mockSehirlerYukleniyor = false;
    render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    yaz('Q');
    expect(screen.queryByTestId('nereye-bekliyor')).toBeNull();
    expect(screen.getByText(t('geziKur.nereye.sonucBulunamadi'))).toBeTruthy();
  });

  it('kendi verimizde eşleşme varken çark yok, Google\'a istek yok', () => {
    render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    yaz('Bolu');
    expect(screen.queryByTestId('nereye-bekliyor')).toBeNull();
    expect(mockGoogleIstegi).not.toHaveBeenCalledWith(expect.stringMatching(/./));
  });
});

describe('#1083 KK3 çözülme zaman aşımı', () => {
  it('zamanAsimiyla: süre dolunca düşer, önce gelen sonuç geçer', async () => {
    jest.useFakeTimers();
    const gec = zamanAsimiyla(new Promise<string>(() => undefined), 1000);
    jest.advanceTimersByTime(1000);
    await expect(gec).rejects.toThrow('zaman-asimi');
    await expect(zamanAsimiyla(Promise.resolve('ok'), 1000)).resolves.toBe('ok');
    await expect(zamanAsimiyla(Promise.reject(new Error('kota')), 1000)).rejects.toThrow('kota');
    expect(COZUM_SURESI_MS).toBe(10_000);
  });

  it('10 sn dolunca çark durur, ad Nereye\'de aranmış olarak açılır', async () => {
    jest.useFakeTimers();
    mockAdla.mockImplementationOnce(() => new Promise(() => undefined));
    const onKendi = jest.fn();
    render(<GeziKurEkrani onKendiRota={onKendi} />);
    yaz('Kars');
    fireEvent.press(screen.getByTestId('nereye-satir-0'));
    expect(screen.getByTestId('nereye-satir-0').props.accessibilityState).toMatchObject({ busy: true });
    await act(async () => {
      jest.advanceTimersByTime(COZUM_SURESI_MS - 1);
    });
    expect(onKendi).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(onKendi).toHaveBeenLastCalledWith({ metin: 'Kars' }, undefined);
    expect(screen.getByTestId('nereye-satir-0').props.accessibilityState).toMatchObject({ busy: false });
  });

  it('çözülürken ekran kapanırsa ya da geri basılırsa sihirbaz açılmaz', async () => {
    const bekle = ertelenmis<typeof mockSecim>();
    mockAdla.mockImplementationOnce(() => bekle.soz);
    const onKendi = jest.fn();
    const ekran = render(<GeziKurEkrani onKendiRota={onKendi} />);
    yaz('Kars');
    fireEvent.press(screen.getByTestId('nereye-satir-0'));
    ekran.unmount();
    await act(async () => {
      bekle.coz(mockSecim);
      await bekle.soz;
    });
    expect(onKendi).not.toHaveBeenCalled();
  });

  it('çözülürken ✕ ile kutu boşaltılırsa sihirbaz açılmaz; satırlar yeniden dokunulabilir', async () => {
    const bekle = ertelenmis<typeof mockSecim>();
    mockAdla.mockImplementationOnce(() => bekle.soz);
    const onKendi = jest.fn();
    render(<GeziKurEkrani onKendiRota={onKendi} />);
    yaz('Kars');
    fireEvent.press(screen.getByTestId('nereye-satir-0'));
    temizle();
    await act(async () => {
      bekle.coz(mockSecim);
      await bekle.soz;
    });
    expect(onKendi).not.toHaveBeenCalled();
    yaz('Kars');
    expect(screen.getByTestId('nereye-satir-0').props.accessibilityState).toMatchObject({ busy: false, disabled: false });
    fireEvent.press(screen.getByTestId('nereye-satir-0'));
    await waitFor(() => expect(onKendi).toHaveBeenLastCalledWith({ secim: mockSecim }, undefined));
  });
});

describe('#1083 KK4 rehberli şehirler yüklenmeden dokunuş', () => {
  it('yüklenene kadar satır pasif (il tipine düşüp Google\'da çözülmez); yüklenince rehberli şehirle açılır', () => {
    mockSehirlerYukleniyor = true;
    const onKendi = jest.fn();
    const { rerender } = render(<GeziKurEkrani onKendiRota={onKendi} />);
    yaz('Bolu');
    const satir = screen.getByTestId('nereye-satir-0');
    expect(satir.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(satir);
    fireEvent(screen.getByLabelText(t('geziKur.sehirEtiket')), 'submitEditing');
    expect(onKendi).not.toHaveBeenCalled();
    expect(mockAdla).not.toHaveBeenCalled();
    mockSehirlerYukleniyor = false;
    rerender(<GeziKurEkrani onKendiRota={onKendi} />);
    expect(screen.getByTestId('nereye-satir-0').props.accessibilityState).toMatchObject({ disabled: false });
    fireEvent.press(screen.getByTestId('nereye-satir-0'));
    expect(onKendi).toHaveBeenLastCalledWith({ sehirId: 's-bolu' }, undefined);
  });
});

describe('#1083 KK5 erişilebilirlik', () => {
  it('satırlarda "Gezi kurmaya başlar", hazır gezide "Gezi sayfasını açar"; metinler tr.json\'da', () => {
    expect(tr.geziKur.nereye).toMatchObject({ satirIpucu: 'Gezi kurmaya başlar', geziIpucu: 'Gezi sayfasını açar' });
    render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    yaz('Bolu');
    expect(screen.getByTestId('nereye-satir-0').props.accessibilityHint).toBe('Gezi kurmaya başlar');
    expect(screen.getByTestId('nereye-gezi-bolu2').props.accessibilityHint).toBe('Gezi sayfasını açar');
  });
});

describe('#1083 KK8 vurgulu il satırında 4 ad', () => {
  it('"İl · N öneri · Abant, Gölcük, Yedigöller, Mudurnu"; fazlası için "…" eklenmez, satır tek satırda kesilir', () => {
    expect(ONERI_ADI_EN_COK).toBe(4);
    render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    yaz('Bolu');
    const alt = within(screen.getByTestId('nereye-satir-0')).getByText('İl · 5 öneri · Abant, Gölcük, Yedigöller, Mudurnu');
    expect(alt.props.numberOfLines).toBe(1);
  });
});

describe('#1083 KK9 hazır gezi kartı alt satırı', () => {
  it('durakAdlari: ilk 3 durak, kısa adlarla', () => {
    expect(durakAdlari(['Abant Gölü', 'Gölcük Tabiat Parkı', 'Kökez Çarşısı', 'Mudurnu'], 'Bolu')).toBe('Abant, Gölcük, Kökez Çarşısı');
    expect(durakAdlari(undefined)).toBe('');
  });

  it('akış ilk durak adlarını gün ve durak sırasıyla taşır (en çok 3)', () => {
    const { akisGezisi } = jest.requireActual<typeof import('@/features/icerik/kesfetAkisi')>('@/features/icerik/kesfetAkisi');
    const ham = {
      ...gezi('g', 's', 'G'),
      gezi_gunleri: [
        { sira: 2, gezi_duraklari: [{ count: 2 }], duraklar: [{ sira: 1, ad: 'D' }, { sira: 0, ad: 'C' }] },
        { sira: 1, gezi_duraklari: [{ count: 2 }], duraklar: [{ sira: 1, ad: 'B' }, { sira: 0, ad: 'A' }] },
      ],
    };
    const k = akisGezisi(ham);
    expect(k.ilkDuraklar).toEqual(['A', 'B', 'C']);
    expect(k.gunDuraklari).toEqual([2, 2]);
  });

  it('"Abant, Gölcük, Kökez Çarşısı · 9 durak"; durak adı yoksa "N gün · M durak"', () => {
    render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    yaz('Bolu');
    expect(within(screen.getByTestId('nereye-gezi-bolu2')).getByText('Abant, Gölcük, Kökez Çarşısı · 9 durak')).toBeTruthy();
    expect(within(screen.getByTestId('nereye-gezi-bolu-eski')).getByText('2 gün · 9 durak')).toBeTruthy();
  });
});

// #1571: popüler şehirlerin tema isteği bu testlerde yok (QueryClient yok).
jest.mock('@/features/geziKur/populer', () => ({ ...jest.requireActual<object>('@/features/geziKur/populer'), useIlTemalari: () => ({ data: undefined }) }));
