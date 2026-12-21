// #1058 Kur v39 (UX önerileri kanvası r50 `Kur_v39_Nereye`, not `nKur39`): "Nereye" kutusuna yazarken tek liste — eşleşen şehir
// ve bölgeler (ilk satır vurgulu, "Seç ›"), altında "{İL} İÇİN HAZIR GEZİLER" (KK1); ara satır ve ikinci liste yok, şehre dokunmak
// sihirbazı tarih adımında açar (KK2); seçili şehirde başka şehir çipi yok (KK3); hazır gezi kartı gezi sayfasını açar (KK4);
// metinler tr.json'da, eski anahtarlar silindi (KK5).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import { GeziKurEkrani } from '@/components/geziKur/GeziKurEkrani';
import { AdimNereye } from '@/components/sihirbaz/AdimNereye';
import { adParcalari, kisaAd, nereyeEslesmeleri, oneriAdlari, SATIR_EN_COK, satirSehirleri, sehrinIli } from '@/features/geziKur/nereye';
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
const { router: mockRouter } = jest.requireMock<{ router: { push: jest.Mock } }>('expo-router');

const gezi = (id: string, sehirId: string, baslik: string, gun: number): AkisGezisi => ({
  id,
  sehir_id: sehirId,
  baslik,
  slug: `${id}-slug`,
  kapak_url: null,
  ozet: null,
  yazi_md: null,
  yazar_ad: null,
  gun_sayisi: gun,
  mekan_sayisi: 5,
  sira: null,
  created_at: '2026-11-01',
  amaclar: [],
  sehirler: { ad: 'x', slug: 'x' },
  gunDuraklari: Array.from({ length: gun }, () => 4),
});
const mockGeziler: AkisGezisi[] = [gezi('bolu2', 's-bolu', "Bolu'da iki gün", 2), gezi('kap1', 's-kap', "Kapadokya'da bir gün", 1), gezi('esk3', 's-esk', "Eskişehir'de üç gün", 3)];
const mockSehirler = [
  { id: 's-bolu', ad: 'Bolu', slug: 'bolu' },
  { id: 's-esk', ad: 'Eskişehir', slug: 'eskisehir' },
  { id: 's-kap', ad: 'Kapadokya', slug: 'kapadokya' },
];
jest.mock('@/features/icerik/kesfetAkisi', () => ({ useKesfetAkisi: () => ({ data: mockGeziler, isLoading: false, isError: false }) }));
// Birlikte gezilen arkadaşlar ("Kimlerle?" seçimi; `arkadas` girişi bunlardan biriyse seçili kalır).
let mockArkadaslar: { user_id: string; ad: string; foto: null; misafir: boolean }[] = [];
jest.mock('@/features/arkadaslar/sorgular', () => ({ useArkadasPaylasimlari: () => ({ data: [] }), useArkadaslarim: () => ({ data: mockArkadaslar }) }));
jest.mock('@/features/icerik/sorgular', () => ({ useSehirler: () => ({ data: mockSehirler, isLoading: false }) }));

const mockSecim = { place_id: 'p-x', ad: 'Kars', ikincil: 'Türkiye', lat: 40.6, lng: 43.1, tz: 'Europe/Istanbul', country_code: 'TR' };
const mockAdla = jest.fn(async (_ad: string, _girdi?: string) => mockSecim);
const mockSehirSecimi = jest.fn(async (_p: string, _a: string, _i: string, _o?: string) => ({ ...mockSecim, place_id: 'p-paris', ad: 'Paris' }));
jest.mock('@/features/sihirbaz/girisler', () => ({
  adlaSehirSecimi: (ad: string, girdi?: string) => mockAdla(ad, girdi),
  sehirSecimi: (p: string, a: string, i: string, o?: string) => mockSehirSecimi(p, a, i, o),
  icerikSehirSecimi: jest.fn(),
  useIcerikSehirSecimi: () => ({ data: undefined }),
}));
// Vurgulu il satırının il listesi (yayındaki il önerileri).
let mockIlYerleri: IlYeri[] | undefined;
// #1546: il satırı `ilListesiYerleri`'nden sayar; kimlikli, `sira`lı satırlar.
const ilSatirlari = (adlar: string[]): IlYeri[] =>
  adlar.map((ad, i) => ({ id: `y${i + 1}`, sira: i + 1, ad, kategori: 'doga', ilce: null, merkeze_km: null, neden: null, place_id: `p-${i + 1}`, primary_type: null, lat: null, lng: null }));
const mockIlIstegi = jest.fn((_e: unknown) => undefined);
jest.mock('@/features/icerik/ilOnerileri', () => ({
  ...jest.requireActual<object>('@/features/icerik/ilOnerileri'),
  useIlYerleri: (e: { slug: string } | null) => {
    mockIlIstegi(e);
    return { data: e ? mockIlYerleri : undefined };
  },
}));
// Google Autocomplete: yalnız kendi verimizde eşleşme yoksa istenir.
let mockGoogle: { place_id: string; ana: string; ikincil: string; tipler: string[] }[] | undefined;
const mockGoogleIstegi = jest.fn((_g: string) => undefined);
jest.mock('@/features/yerler/api', () => ({
  ...jest.requireActual<object>('@/features/yerler/api'),
  useSehirOnerileri: (g: string) => {
    mockGoogleIstegi(g);
    return { data: g ? mockGoogle : undefined, isError: false, isFetching: false };
  },
}));

beforeEach(() => {
  mockIlYerleri = ilSatirlari(['Abant Gölü', 'Gölcük Tabiat Parkı', 'Yedigöller Milli Parkı', 'Mudurnu Arasta Çarşısı']);
  mockArkadaslar = [];
  mockGoogle = undefined;
  jest.clearAllMocks();
});

const yaz = (metin: string) => fireEvent.changeText(screen.getByLabelText(t('geziKur.sehirEtiket')), metin);
const satirAdlari = () => screen.queryAllByTestId(/^nereye-satir-/).map((x) => within(x).getAllByText(/./)[0]);

describe('#1058 saf yardımcılar', () => {
  it('KK1: şehir ve bölgeler yazılanla başlar (aksansız); adı aynen yazılan önce, rehberli şehir ilini ve ilçesini tekrar etmez', () => {
    const bolu = nereyeEslesmeleri('Bolu', mockSehirler);
    expect(bolu[0]).toMatchObject({ ad: 'Bolu', tur: 'il', il: 'bolu', sehir: { id: 's-bolu' } });
    expect(bolu.filter((x) => x.ad === 'Bolu')).toHaveLength(1);
    const kap = nereyeEslesmeleri('Kap', mockSehirler);
    expect(kap[0]).toMatchObject({ ad: 'Kapadokya', tur: 'bolge', il: 'nevsehir', sehir: { id: 's-kap' } });
    // Rehberli olmayan il: Google'da adıyla çözülür.
    expect(nereyeEslesmeleri('kars', mockSehirler)[0]).toMatchObject({ ad: 'Kars', tur: 'il', il: 'kars', sehir: null, arama: 'Kars' });
    // İl listesindeki ilçe: bölge, aramada il adıyla.
    expect(nereyeEslesmeleri('Mudurnu', mockSehirler)[0]).toMatchObject({ ad: 'Mudurnu', tur: 'bolge', il: 'bolu', sehir: null, arama: 'Mudurnu, Bolu' });
    expect(nereyeEslesmeleri('eskis', mockSehirler)[0]).toMatchObject({ ad: 'Eskişehir', sehir: { id: 's-esk' } });
    expect(nereyeEslesmeleri('B', mockSehirler)).toHaveLength(SATIR_EN_COK);
    expect(nereyeEslesmeleri('  ', mockSehirler)).toEqual([]);
    expect(nereyeEslesmeleri('Paris', mockSehirler)).toEqual([]);
  });

  it('KK1: hazır geziler ilk satırın şehirlerinden; il satırı o ilin rehberli şehirlerini (Nevşehir → Kapadokya) alır', () => {
    expect(sehrinIli({ slug: 'kapadokya' })).toBe('nevsehir');
    expect(satirSehirleri(nereyeEslesmeleri('Nevşehir', mockSehirler)[0], mockSehirler)).toEqual(['s-kap']);
    expect(satirSehirleri(nereyeEslesmeleri('Bolu', mockSehirler)[0], mockSehirler)).toEqual(['s-bolu']);
    expect(satirSehirleri(nereyeEslesmeleri('Kap', mockSehirler)[0], mockSehirler)).toEqual(['s-kap']);
    expect(satirSehirleri(nereyeEslesmeleri('Mudurnu', mockSehirler)[0], mockSehirler)).toEqual([]);
    expect(satirSehirleri(undefined, mockSehirler)).toEqual([]);
  });

  it('ad parçaları (eşleşen kalın) ve alt satırdaki öneri adları', () => {
    expect(adParcalari('Bolu Dağları', 'bolu')).toEqual(['Bolu', ' Dağları']);
    expect(adParcalari('Eskişehir', 'eskis')).toEqual(['Eskiş', 'ehir']);
    expect(adParcalari('Paris', 'x')).toEqual(['', 'Paris']);
    // #1083 KK8: 4 ad, sonda "…" yok (satıra sığmazsa satır kesilir).
    expect(oneriAdlari([{ ad: 'A' }, { ad: 'B' }, { ad: 'C' }, { ad: 'D' }, { ad: 'E' }])).toBe('A, B, C, D');
    expect(oneriAdlari([{ ad: 'A' }, { ad: 'B' }])).toBe('A, B');
    expect(oneriAdlari([{ ad: 'Abant Gölü' }, { ad: 'Gölcük Tabiat Parkı' }, { ad: 'Yedigöller Milli Parkı' }, { ad: 'Mudurnu' }], 'Bolu')).toBe('Abant, Gölcük, Yedigöller, Mudurnu');
  });

  it('kısa adlar (kanvas "Abant, Gölcük, Yedigöller"): genel ekler ve ayraç atılır; il adına ya da tek kısa sözcüğe düşmez', () => {
    expect(kisaAd('Abant Gölü', 'Bolu')).toBe('Abant');
    expect(kisaAd('Yedigöller Milli Parkı', 'Bolu')).toBe('Yedigöller');
    expect(kisaAd('Mudurnu Arasta Çarşısı', 'Bolu')).toBe('Mudurnu');
    expect(kisaAd('Güzeldere Şelalesi Tabiat Parkı', 'Düzce')).toBe('Güzeldere');
    expect(kisaAd('Hierapolis Antik Kenti', 'Denizli')).toBe('Hierapolis');
    expect(kisaAd('Efes Antik Kenti', 'İzmir')).toBe('Efes Antik Kenti');
    expect(kisaAd('Van Kalesi (Tuşpa)', 'Van')).toBe('Van Kalesi');
    expect(kisaAd('Kral Yolu ve Frig Vadisi', 'Eskişehir')).toBe('Kral Yolu ve Frig Vadisi');
    // İl adına düşen ya da anlamını yitiren adlar kalır.
    expect(kisaAd('Van Gölü', 'Van')).toBe('Van Gölü');
    expect(kisaAd('Tuz Gölü', 'Aksaray')).toBe('Tuz Gölü');
    expect(kisaAd('Cennet ve Cehennem Obrukları', 'Mersin')).toBe('Cennet ve Cehennem Obrukları');
    expect(kisaAd('Afyonkarahisar Ulu Camii', 'Afyonkarahisar')).toBe('Afyonkarahisar Ulu Camii');
    expect(kisaAd('Anıtkabir')).toBe('Anıtkabir');
  });
});

describe('#1058 KK1–KK2 tek liste', () => {
  it('"Bolu": vurgulu Bolu satırı ("İl · N öneri · …", "Seç ›"), altında BOLU İÇİN HAZIR GEZİLER; ara satır yok', () => {
    render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    yaz('Bolu');
    const ilk = screen.getByTestId('nereye-satir-0');
    expect(within(ilk).getByText('İl · 4 öneri · Abant, Gölcük, Yedigöller, Mudurnu')).toBeTruthy();
    expect(within(ilk).getByText('Seç ›')).toBeTruthy();
    expect(screen.getAllByText('Seç ›')).toHaveLength(1);
    expect(mockIlIstegi).toHaveBeenLastCalledWith(expect.objectContaining({ slug: 'bolu' }));
    const hazir = screen.getByTestId('nereye-hazirlar');
    expect(within(hazir).getByText('BOLU İÇİN HAZIR GEZİLER')).toBeTruthy();
    expect(within(hazir).getByText("Bolu'da iki gün")).toBeTruthy();
    expect(within(hazir).getByText('2 gün · 8 durak')).toBeTruthy();
    expect(within(hazir).getByText('Gör ›')).toBeTruthy();
    expect(within(hazir).queryByText("Eskişehir'de üç gün")).toBeNull();
    // KK2: ara satır yok; Google'a istek yok (kendi verimizde eşleşme var).
    expect(screen.queryByTestId('kendi-rota')).toBeNull();
    expect(screen.queryByText(/için kendi rotanı kur/)).toBeNull();
    expect(mockGoogleIstegi).not.toHaveBeenCalledWith(expect.stringMatching(/./));
  });

  it('"Kap": Kapadokya satırı "Nevşehir · bölge", KAPADOKYA İÇİN HAZIR GEZİLER', () => {
    render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    yaz('Kap');
    const ilk = screen.getByTestId('nereye-satir-0');
    expect(within(ilk).getByText('Nevşehir · bölge')).toBeTruthy();
    expect(within(screen.getByTestId('nereye-hazirlar')).getByText('KAPADOKYA İÇİN HAZIR GEZİLER')).toBeTruthy();
    expect(screen.getByTestId('nereye-gezi-kap1')).toBeTruthy();
  });

  it('hazır gezisi olmayan il: satır var, hazır geziler bölümü yok', () => {
    mockIlYerleri = [];
    render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    yaz('Kars');
    expect(within(screen.getByTestId('nereye-satir-0')).getByText('İl')).toBeTruthy();
    expect(screen.queryByTestId('nereye-hazirlar')).toBeNull();
    expect(screen.queryByText(/HAZIR GEZİLER/)).toBeNull();
  });

  it('KK2: rehberli şehre dokunmak sihirbazı şehirle (tarih adımı) açar; Enter ilk satırı seçer', () => {
    const onKendi = jest.fn();
    render(<GeziKurEkrani onKendiRota={onKendi} />);
    yaz('Bolu');
    fireEvent.press(screen.getByTestId('nereye-satir-0'));
    expect(onKendi).toHaveBeenLastCalledWith({ sehirId: 's-bolu' }, undefined);
    yaz('eskis');
    fireEvent(screen.getByLabelText(t('geziKur.sehirEtiket')), 'submitEditing');
    expect(onKendi).toHaveBeenLastCalledWith({ sehirId: 's-esk' }, undefined);
  });

  it('KK2: rehberli olmayan il Google\'da adıyla çözülüp tarih adımına gider; çözülemezse ad Nereye\'de aranmış (yedek)', async () => {
    const onKendi = jest.fn();
    render(<GeziKurEkrani onKendiRota={onKendi} />);
    yaz('Kars');
    fireEvent.press(screen.getByTestId('nereye-satir-0'));
    await waitFor(() => expect(onKendi).toHaveBeenLastCalledWith({ secim: mockSecim }, undefined));
    expect(mockAdla).toHaveBeenCalledWith('Kars', 'Kars');
    mockAdla.mockRejectedValueOnce(new Error('kota'));
    fireEvent.press(screen.getByTestId('nereye-satir-0'));
    await waitFor(() => expect(onKendi).toHaveBeenLastCalledWith({ metin: 'Kars' }, undefined));
  });

  it('kendi verimizde eşleşme yoksa (yurt dışı) Google önerileri aynı satırlarla, "Google Maps" atfıyla', async () => {
    mockGoogle = [{ place_id: 'p-paris', ana: 'Paris', ikincil: 'Fransa', tipler: [] }];
    const onKendi = jest.fn();
    render(<GeziKurEkrani onKendiRota={onKendi} />);
    yaz('Paris');
    expect(mockGoogleIstegi).toHaveBeenLastCalledWith('Paris');
    const ilk = screen.getByTestId('nereye-satir-0');
    expect(within(ilk).getByText('Fransa')).toBeTruthy();
    expect(screen.getByText(t('yerler.atif'))).toBeTruthy();
    expect(screen.queryByTestId('nereye-hazirlar')).toBeNull();
    fireEvent.press(ilk);
    await waitFor(() => expect(onKendi).toHaveBeenLastCalledWith({ secim: expect.objectContaining({ place_id: 'p-paris' }) }, undefined));
    // Google sonuç vermezse bilgi satırı.
    mockGoogle = [];
    yaz('Qwxyz');
    // #1107 KK2: boş sonuç, Autocomplete'in 300 ms gecikmesi dolunca gösterilir.
    expect(await screen.findByText(t('geziKur.nereye.sonucBulunamadi'))).toBeTruthy();
  });

  it('KK4: hazır gezi satırı hazır gezi sayfasını açar', () => {
    render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    yaz('Bolu');
    fireEvent.press(screen.getByTestId('nereye-gezi-bolu2'));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/gezi/[slug]', params: { slug: 'bolu2-slug' } });
  });

  it('#574 arkadaşla geliş: hazır gezi kartında "Bunu seç" yok; seçili yol arkadaşı gezi sayfasına (`arkadas`) taşınır', () => {
    mockArkadaslar = [{ user_id: 'u1', ad: 'Ayşe', foto: null, misafir: false }];
    render(<GeziKurEkrani sehirId="s-bolu" arkadas="u1" onKendiRota={jest.fn()} />);
    const kart = screen.getByTestId('nereye-gezi-bolu2');
    expect(within(kart).queryByText(t('geziKur.bunuSec'))).toBeNull();
    fireEvent.press(kart);
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/gezi/[slug]', params: { slug: 'bolu2-slug', arkadas: 'u1' } });
  });

  it('✕ kutuyu boşaltır; açılış (#1571: popüler şehirler, hazır geziler) geri gelir', () => {
    render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    yaz('Bolu');
    expect(satirAdlari().length).toBeGreaterThan(0);
    fireEvent.press(screen.getByLabelText(t('geziKur.sehirTemizle')));
    expect(screen.queryByTestId('nereye-listesi')).toBeNull();
    expect(screen.getByTestId('hazir-geziler')).toBeTruthy();
  });
});

describe('#1058 KK3 seçili şehirde başka şehir çipi yok', () => {
  const ortak = { onSehir: jest.fn(), ad: null, onerilenAd: 'Bolu Gezisi', onAd: jest.fn(), sehirler: mockSehirler.map((s) => ({ ...s, kapak_url: null, lat: null, lng: null })) };
  it('şehir seçiliyken "ÖNERİLER" ve Eskişehir çipi gösterilmez; ✕ kutuda', () => {
    render(<AdimNereye {...ortak} sehir={{ ...mockSecim, ad: 'Bolu' }} />);
    expect(screen.queryByText(t('sihirbaz.nereye.oneriler'))).toBeNull();
    expect(screen.queryByText('Eskişehir')).toBeNull();
    expect(screen.getByLabelText(t('sihirbaz.nereye.kaldir'))).toBeTruthy();
  });
  it('şehir seçilmemişken çipler yerinde', () => {
    render(<AdimNereye {...ortak} sehir={null} />);
    expect(screen.getByText(t('sihirbaz.nereye.oneriler'))).toBeTruthy();
    expect(screen.getByText('Eskişehir')).toBeTruthy();
  });
});

describe('#1058 KK5 metinler', () => {
  it('yeni metinler tr.json\'da; sehirleKur ve hazirYok silindi', () => {
    expect(tr.geziKur.nereye).toMatchObject({ sec: 'Seç ›', gor: 'Gör ›', hazirlar: '{yer} için hazır geziler', bolge: '{il} · bölge' });
    expect(tr.geziKur).not.toHaveProperty('sehirleKur');
    expect(tr.geziKur).not.toHaveProperty('hazirYok');
  });
});

// #1571: popüler şehirlerin tema isteği bu testlerde yok (QueryClient yok).
jest.mock('@/features/geziKur/populer', () => ({ ...jest.requireActual<object>('@/features/geziKur/populer'), useIlTemalari: () => ({ data: undefined }) }));
