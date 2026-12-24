// #614 (Gezi oluşturma v11 takibi, #612 / #574 küçükleri): kişi + "+" seçiliyken link paylaşımı kendiliğinden açılır (madde 1),
// "Linki de paylaş" veri gelene kadar meşgul (madde 2), kişinin rengi kimliğinden (madde 4), kilitli çekmecede çekme jesti ve
// arka plandaki "Kapat" (madde 7–8).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert, StyleSheet } from 'react-native';

import { KimlerleSatiri } from '@/components/geziKur/BunuSecCekmecesi';
import { GeziKurEkrani } from '@/components/geziKur/GeziKurEkrani';
import { ArkadasRotaKarti, kisiYuzu, YUZLER } from '@/components/geziKur/RotaKarti';
import { Avatar } from '@/components/ui/Avatar';
import { CekilenSayfa } from '@/components/ui/sayfaCekme';
import type { ArkadasPaylasimi } from '@/features/arkadaslar/sorgular';
import type { AkisGezisi } from '@/features/icerik/kesfetAkisi';
import { t } from '@/i18n';

// #895: şehir kapakları (RPC) testte `useSehirler` verisinden; kapak kuralı gerçek.
// #1572: il tanıtımı yok (B1 öncesi gibi); il seçimi bugünkü yoldan sihirbazı açar.
jest.mock('@/features/geziKur/ilTanitimi', () => ({ ...jest.requireActual<object>('@/features/geziKur/ilTanitimi'), useIlTanitimi: () => ({ isPending: false, data: null }) }));
jest.mock('@/features/icerik/sehirKapaklari', () => ({
  ...jest.requireActual<object>('@/features/icerik/sehirKapaklari'),
  useSehirKapaklari: () => ({ data: jest.requireMock<{ useSehirler: () => { data?: unknown } }>('@/features/icerik/sorgular').useSehirler().data }),
}));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
// #1504: yayındaki il kimliği yok (bugünkü yol; il kimliği nereye1504.test.tsx'te).
jest.mock('@/features/geziKur/ilKimligi', () => ({
  ...jest.requireActual<object>('@/features/geziKur/ilKimligi'),
  useIlKimlikleri: () => ({ data: {}, isError: false }),
}));
// #1058: Nereye listesinin verisi (il listesi, Google Autocomplete) testte istek atmaz.
jest.mock('@/features/icerik/ilOnerileri', () => ({ ...jest.requireActual<object>('@/features/icerik/ilOnerileri'), useIlYerleri: () => ({ data: undefined }) }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useSehirOnerileri: () => ({ data: undefined, isError: false }) }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } }, hazir: true, hesapli: true }) }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), navigate: jest.fn(), canGoBack: () => true },
}));
const { router: mockRouter } = jest.requireMock<{ router: { replace: jest.Mock; navigate: jest.Mock } }>('expo-router');

const gezi = (id: string, sehirId: string, sehir: string, gun: number, amaclar: string[], baslik = `${sehir} rotası ${id}`): AkisGezisi => ({
  id,
  sehir_id: sehirId,
  baslik,
  slug: id,
  kapak_url: null,
  ozet: null,
  yazi_md: null,
  yazar_ad: null,
  gun_sayisi: gun,
  mekan_sayisi: 5,
  sira: null,
  created_at: '2026-11-01',
  amaclar,
  sehirler: { ad: sehir, slug: sehir.toLowerCase() },
  gunDuraklari: Array.from({ length: gun }, () => 4),
});
// Keşfet akışının sırası (sıra, sonra yeni): ekran bu sırayı korur.
const mockGeziler: AkisGezisi[] = [
  gezi('urla', 's-izm', 'İzmir', 2, ['lezzet'], 'Urla bağ rotası'),
  gezi('esk3', 's-esk', 'Eskişehir', 3, ['kultur_tarih']),
  gezi('bolu', 's-bolu', 'Bolu', 4, ['doga']),
  gezi('esk2', 's-esk', 'Eskişehir', 2, ['lezzet', 'kultur_tarih']),
];
const mockSehirListesi = [
  { id: 's-bolu', ad: 'Bolu', slug: 'bolu', kapak_url: null, lat: 40.7, lng: 31.6 },
  { id: 's-esk', ad: 'Eskişehir', slug: 'eskisehir', kapak_url: null, lat: 39.8, lng: 30.5 },
  { id: 's-izm', ad: 'İzmir', slug: 'izmir', kapak_url: null, lat: 38.4, lng: 27.1 },
];
const paylasim = (id: string, paylasan: string, ad: string, sehir: string, isim: string | null, gun = 2): ArkadasPaylasimi => ({
  id,
  paylasan,
  paylasan_ad: ad,
  foto: null,
  sehir,
  ad: isim,
  olusturuldu: '2026-11-20',
  gun_sayisi: gun,
  durak_sayisi: 7,
  kisi_sayisi: 2,
  kisi_kip: 'gezdi',
  begendim: false,
});
let mockPaylasimlar: ArkadasPaylasimi[] = [];
let mockGeziYukleniyor = false;
// #687 öz-inceleme 2: arkadaslarim() henüz gelmedi.
let mockArkadaslarBekliyor = false;
jest.mock('@/features/icerik/kesfetAkisi', () => ({ useKesfetAkisi: () => ({ data: mockGeziler, isLoading: false, isError: false }) }));
jest.mock('@/features/arkadaslar/sorgular', () => ({
  useArkadasPaylasimlari: () => ({ data: mockPaylasimlar }),
  // arkadaslarim(): en son birlikte gezilen önde.
  useArkadaslarim: () => ({
    data: mockArkadaslarBekliyor ? undefined : [
      // Misafir (anonim) yol arkadaşı: davet alamaz, "Kimlerle?"de görünmez (PR #612 inceleme 1).
      { user_id: 'u-misafir', ad: 'Misafir', foto: null, misafir: true },
      { user_id: 'u-ayse', ad: 'Ayşe', foto: null, misafir: false },
      { user_id: 'u-mert', ad: 'Mert', foto: null, misafir: false },
      { user_id: 'u-deniz', ad: 'Deniz', foto: null, misafir: false },
      { user_id: 'u-can', ad: 'Can', foto: null, misafir: false },
      { user_id: 'u-zeynep', ad: 'Zeynep', foto: null, misafir: false },
    ],
  }),
}));
const mockGeziDetay = { ...mockGeziler[0], gezi_gunleri: [] };
const mockSehirSecimi = { place_id: 'p-izm', ad: 'İzmir', ikincil: '', lat: 38.4, lng: 27.1, tz: 'Europe/Istanbul', country_code: 'TR' };
jest.mock('@/features/icerik/sorgular', () => ({
  useSehirler: () => ({ data: mockSehirListesi }),
  useGezi: (slug?: string) => ({ data: slug && !mockGeziYukleniyor ? { ...mockGeziDetay, slug } : undefined, isError: false }),
}));
jest.mock('@/features/sihirbaz/girisler', () => ({ useIcerikSehirSecimi: (k?: unknown) => ({ data: k ? mockSehirSecimi : undefined, isError: false }) }));
const mockYeni = jest.fn(async (_: unknown) => ({ seyahatId: 'yeni-gezi' as string | null, gun: 2, eklenenDurak: 8, eklenenMekan: 8, cozumsuz: 0, cozumsuzler: [] }));
jest.mock('@/features/icerik/aktarSorgu', () => ({ useGezidenSeyahatAc: () => ({ mutateAsync: mockYeni }) }));
const mockAl = jest.fn(async (_: string) => 'arkadastan');
jest.mock('@/features/paylasim/alici', () => ({ usePaylasimdanAl: () => ({ mutateAsync: mockAl }) }));
const mockTarih = jest.fn(async (_: unknown) => undefined);
jest.mock('@/features/sihirbaz/taslak', () => ({ useTaslakTarihi: () => ({ mutateAsync: mockTarih }) }));
// #573: uygulama içi davet (gönderim ve gönderilenlerin durumu).
const mockGonder = jest.fn(async (_: { tripId: string; kisiler: string[] }) => 1);
jest.mock('@/features/davet/uygulamaIci', () => ({
  ...jest.requireActual<object>('@/features/davet/uygulamaIci'),
  useDavetGonder: () => ({ mutateAsync: mockGonder }),
  useGonderilenDavetler: () => ({ data: new Map([['u-mert', 'katildi']]) }),
}));
// #614: yeni seyahatin verisi (davet linki için) testte sonradan gelebilir.
let mockSeyahatVar = true;
let mockSeyahatHata = false;
const mockRefetch = jest.fn(async () => undefined);
jest.mock('@/features/seyahatler/sorgular', () => ({
  useSeyahat: (id?: string) => ({
    data: id && mockSeyahatVar && !mockSeyahatHata ? { id, invite_token: 'tok', city_label: 'İzmir' } : undefined,
    isError: !!id && mockSeyahatHata,
    refetch: mockRefetch,
  }),
}));
const mockPaylas = jest.fn(async () => undefined);
jest.mock('@/features/davet/paylas', () => ({ useDavetPaylas: () => ({ paylas: mockPaylas, onayAcik: false, onayKapat: jest.fn(), onayla: jest.fn() }) }));
// Takvim: sihirbazın bileşeni olduğu gibi kullanılır; burada dokunuşlar ve özet satırı gözlenir.
jest.mock('@/components/sihirbaz/AdimNeZaman', () => {
  const { Pressable: P, Text: T } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    AdimNeZaman: (p: {
      aralik: { gidis: string; donus: string | null } | null;
      onAralik: (a: { gidis: string; donus: string | null } | null) => void;
      dokun?: (a: { gidis: string; donus: string | null } | null, gun: string) => { gidis: string; donus: string | null } | null;
      donusBekleniyor?: boolean;
      tarihsizGun: number | null;
      ozetSatiri?: string | null;
      enCokGun?: number;
      sinirAraligi?: { gidis: string; donus: string | null } | null;
      tz?: string | null;
    }) => (
      <>
        <P onPress={() => p.onAralik(p.dokun!(p.aralik, '2026-12-07'))}>
          <T>donus-dokun</T>
        </P>
        <T testID="takvim-aralik">{p.aralik ? `${p.aralik.gidis}/${p.aralik.donus ?? '-'}/${p.donusBekleniyor ? 'ipucu' : 'ipucusuz'}` : '-'}</T>
        <P onPress={() => p.onAralik({ gidis: '2026-12-05', donus: null })}>
          <T>gidis-sec</T>
        </P>
        <P onPress={() => p.onAralik({ gidis: '2026-12-05', donus: '2026-12-08' })}>
          <T>aralik-sec</T>
        </P>
        <T testID="takvim-sinir">{`${p.enCokGun ?? '-'}/${p.sinirAraligi ? `${p.sinirAraligi.gidis}/${p.sinirAraligi.donus ?? '-'}` : '-'}`}</T>
        <T testID="takvim-tz">{p.tz ?? '-'}</T>
        <T testID="takvim-durum">{p.tarihsizGun === null ? `tarihli:${p.ozetSatiri ?? '-'}` : `tarihsiz:${p.tarihsizGun}`}</T>
      </>
    ),
  };
});

beforeEach(() => {
  mockSeyahatVar = true;
  mockSeyahatHata = false;
  mockPaylasimlar = [];
  mockGeziYukleniyor = false;
  jest.clearAllMocks();
});


const olusturVeGonder = async (kisi: boolean, arti: boolean) => {
  const e = render(<GeziKurEkrani onKendiRota={jest.fn()} />);
  fireEvent.press(screen.getByTestId('hazir-kart-urla'));
  if (kisi) fireEvent.press(screen.getByTestId('kimlerle-u-mert'));
  if (arti) fireEvent.press(screen.getByTestId('davet-arti'));
  fireEvent.press(screen.getByText('gidis-sec'));
  fireEvent.press(screen.getByText('Geziyi oluştur'));
  await waitFor(() => expect(screen.getByText(t('davet.gonderildi.baslik', { gezi: 'Urla bağ rotası' }))).toBeTruthy());
  return e;
};

describe('#614 madde 1–2: davetten sonra link paylaşımı', () => {
  it('madde 1: kişi ve "+" birlikte seçiliyse "{Gezi} hazır" açıldıktan sonra link paylaşımı da bir kez açılır', async () => {
    await olusturVeGonder(true, true);
    expect(mockGonder).toHaveBeenCalledWith({ tripId: 'yeni-gezi', kisiler: ['u-mert'] });
    await waitFor(() => expect(mockPaylas).toHaveBeenCalledTimes(1));
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('madde 1: yalnız kişi seçiliyse paylaşım kendiliğinden açılmaz; "Linki de paylaş" doğrudan açar', async () => {
    await olusturVeGonder(true, false);
    expect(mockPaylas).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('davet-linki-paylas'));
    expect(mockPaylas).toHaveBeenCalledTimes(1);
  });

  it('madde 2: seyahat verisi gelmeden basılırsa düğme meşgul; veri gelince paylaşım açılır', async () => {
    mockSeyahatVar = false;
    const e = await olusturVeGonder(true, false);
    const dugme = () => screen.getByTestId('davet-linki-paylas');
    expect(dugme().props.accessibilityState).toMatchObject({ busy: false, disabled: false });
    fireEvent.press(dugme());
    expect(mockPaylas).not.toHaveBeenCalled();
    expect(dugme().props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    mockSeyahatVar = true;
    // Veri geldi (sorgu yeniden çizer): paylaşım bir kez açılır, düğme meşgul değil.
    e.rerender(<GeziKurEkrani onKendiRota={jest.fn()} />);
    await waitFor(() => expect(mockPaylas).toHaveBeenCalledTimes(1));
    expect(dugme().props.accessibilityState).toMatchObject({ busy: false, disabled: false });
    e.rerender(<GeziKurEkrani onKendiRota={jest.fn()} />);
    expect(mockPaylas).toHaveBeenCalledTimes(1);
  });
});

describe('#614 öz-inceleme', () => {
  it('kişi + "+" seçiliyken veri gecikirse düğme meşgul; veri gelince paylaşım bir kez açılır', async () => {
    mockSeyahatVar = false;
    const e = await olusturVeGonder(true, true);
    expect(screen.getByTestId('davet-linki-paylas').props.accessibilityState).toMatchObject({ busy: true });
    mockSeyahatVar = true;
    e.rerender(<GeziKurEkrani onKendiRota={jest.fn()} />);
    await waitFor(() => expect(mockPaylas).toHaveBeenCalledTimes(1));
    e.rerender(<GeziKurEkrani onKendiRota={jest.fn()} />);
    expect(mockPaylas).toHaveBeenCalledTimes(1);
  });

  it('seyahat okunamazsa düğme kilitli kalmaz; hata söylenir, yeniden basınca yeniden denenir', async () => {
    const uyari = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockSeyahatHata = true;
    await olusturVeGonder(true, true);
    // #714 KK2: kendiliğinden açılan paylaşımda Alert yok; hata düğmenin altında satır.
    await waitFor(() => expect(screen.getByTestId('davet-link-hatasi')).toBeTruthy());
    expect(uyari).not.toHaveBeenCalled();
    expect(screen.getByTestId('davet-linki-paylas').props.accessibilityState).toMatchObject({ busy: false, disabled: false });
    fireEvent.press(screen.getByTestId('davet-linki-paylas'));
    expect(mockRefetch).toHaveBeenCalled();
    expect(mockPaylas).not.toHaveBeenCalled();
    uyari.mockRestore();
  });
});

describe('#714 KK2: kendiliğinden link paylaşımı okunamazsa', () => {
  it('Alert çıkmaz; hata "Linki de paylaş"ın altında satır olarak yazılır (ekran okuyucu duyurur)', async () => {
    const uyari = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockSeyahatHata = true;
    await olusturVeGonder(true, true);
    const satir = await waitFor(() => screen.getByTestId('davet-link-hatasi'));
    expect(satir.props.children).toBe(t('davet.gonderildi.linkHatasi'));
    expect(satir.props.accessibilityLiveRegion).toBe('polite');
    expect(uyari).not.toHaveBeenCalled();
    uyari.mockRestore();
  });

  it('kullanıcı basınca satır kalkar ve bugünkü davranış kalır: okunamazsa Alert', async () => {
    const uyari = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockSeyahatHata = true;
    await olusturVeGonder(true, true);
    await waitFor(() => expect(screen.getByTestId('davet-link-hatasi')).toBeTruthy());
    fireEvent.press(screen.getByTestId('davet-linki-paylas'));
    await waitFor(() => expect(uyari).toHaveBeenCalledWith(t('genel.hataBaslik'), t('genel.hataMetin')));
    expect(screen.queryByTestId('davet-link-hatasi')).toBeNull();
    uyari.mockRestore();
  });

  it('yalnız kişi seçiliyken (kendiliğinden paylaşım yok) basınca okunamazsa Alert, satır yok', async () => {
    const uyari = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockSeyahatHata = true;
    await olusturVeGonder(true, false);
    expect(screen.queryByTestId('davet-link-hatasi')).toBeNull();
    fireEvent.press(screen.getByTestId('davet-linki-paylas'));
    await waitFor(() => expect(uyari).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('davet-link-hatasi')).toBeNull();
    uyari.mockRestore();
  });
});

describe('#714 KK1: "{Gezi} hazır"da yüz rengi kimlikten', () => {
  it('"Kimlerle?"de seçilen kişi "{Gezi} hazır"da aynı zemin ve harf rengiyle görünür', async () => {
    await olusturVeGonder(true, false);
    const [zemin, harf] = kisiYuzu('u-mert');
    const yuz = screen.getByTestId('gonderilen-yuz-u-mert');
    expect(StyleSheet.flatten(yuz.props.style).backgroundColor).toBe(zemin);
    const harfEl = yuz.props.children as { props: { style: unknown } };
    expect((StyleSheet.flatten(harfEl.props.style as never) as { color?: string }).color).toBe(harf);
  });
});

describe('#614 madde 4: kişinin rengi kimliğinden', () => {
  it('kisiYuzu aynı kimliğe hep aynı rengi, kanvastaki üçlüden verir; farklı kimlikler üç rengi de kullanır', () => {
    expect(kisiYuzu('u-ayse')).toBe(kisiYuzu('u-ayse'));
    const renkler = new Set(['u-ayse', 'u-mert', 'u-deniz', 'u-can', 'u-zeynep', 'a', 'b', 'c', 'd'].map((k) => kisiYuzu(k)));
    for (const r of renkler) expect(YUZLER).toContain(r);
    expect(renkler.size).toBe(3);
  });

  it('arkadaş rotası kartı ve "Kimlerle?" yuvarlağı aynı kişiye aynı rengi verir (sıradan bağımsız)', () => {
    const renk = (el: ReturnType<typeof render>, i = 0) => {
      const a = el.UNSAFE_getAllByType(Avatar)[i].props as { arkaPlan: string; harfRengi: string };
      return [a.arkaPlan, a.harfRengi];
    };
    const [zemin, harf] = kisiYuzu('u-deniz');
    const p = paylasim('p1', 'u-deniz', 'Deniz', 'Mardin', null, 3);
    const ark = render(<ArkadasRotaKarti p={p} onSec={jest.fn()} />);
    expect(renk(ark)).toEqual([zemin, harf]);
    ark.unmount();
    // "Kimlerle?"de Deniz üçüncü sırada da olsa aynı renk.
    const kim = render(
      <KimlerleSatiri
        kimlerle={{ kisiler: ['u-ayse', 'u-mert', 'u-deniz'].map((id) => ({ id, ad: id, foto: null })), secili: new Set<string>(), degistir: jest.fn() }}
      />,
    );
    expect(renk(kim, 2)).toEqual([zemin, harf]);
  });
});

describe('#614 madde 7–8: kilitli çekmece', () => {
  it('gönderim sürerken çekme jesti kilitli, arka plandaki "Kapat" ekran okuyucuya pasif; bitince kilit kalkar', async () => {
    let bitir: (v: Awaited<ReturnType<typeof mockYeni>>) => void = () => undefined;
    mockYeni.mockImplementationOnce(() => new Promise((r) => (bitir = r)));
    render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    fireEvent.press(screen.getByTestId('hazir-kart-urla'));
    const kapat = () => screen.getByLabelText(t('geziKur.kapat'));
    expect(screen.UNSAFE_getByType(CekilenSayfa).props.kilitli).toBe(false);
    expect(kapat().props.accessibilityState).toMatchObject({ disabled: false });
    fireEvent.press(screen.getByText('gidis-sec'));
    fireEvent.press(screen.getByText('Geziyi oluştur'));
    await waitFor(() => expect(screen.UNSAFE_getByType(CekilenSayfa).props.kilitli).toBe(true));
    expect(kapat().props.accessibilityState).toMatchObject({ disabled: true });
    // Bu çağrı mekan çözemedi: çekmece açık kalır, kilit kalkar.
    bitir({ seyahatId: null, gun: 2, eklenenDurak: 0, eklenenMekan: 0, cozumsuz: 0, cozumsuzler: [] });
    await waitFor(() => expect(screen.UNSAFE_getByType(CekilenSayfa).props.kilitli).toBe(false));
    expect(kapat().props.accessibilityState).toMatchObject({ disabled: false });
  });
});

describe('#710 KK2: arkadaş rotası çekmecesinde "bugün" kaynak seyahatin diliminde', () => {
  it('arkadaş rotası satırın `tz`sini takvime verir', () => {
    mockPaylasimlar = [{ ...paylasim('p1', 'u-ayse', 'Ayşe', 'Tokyo', null, 3), tz: 'Asia/Tokyo' }];
    render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    fireEvent.press(screen.getByTestId('arkadas-rotasi-p1'));
    expect(screen.getByTestId('takvim-tz').props.children).toBe('Asia/Tokyo');
  });

  it('sunucu dilimi döndürmezse (migration öncesi) takvime dilim gitmez; takvim varsayılanı (İstanbul) kullanır', () => {
    mockPaylasimlar = [paylasim('p1', 'u-ayse', 'Ayşe', 'Mardin', null, 3)];
    render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    fireEvent.press(screen.getByTestId('arkadas-rotasi-p1'));
    expect(screen.getByTestId('takvim-tz').props.children).toBe('-');
  });

  it('hazır gezide dilim şehrin seçiminden gelir (değişmedi)', () => {
    mockPaylasimlar = [{ ...paylasim('p1', 'u-ayse', 'Ayşe', 'Tokyo', null, 3), tz: 'Asia/Tokyo' }];
    render(<GeziKurEkrani onKendiRota={jest.fn()} />);
    fireEvent.press(screen.getByTestId('hazir-kart-urla'));
    expect(screen.getByTestId('takvim-tz').props.children).toBe('Europe/Istanbul');
  });
});

// #1571: popüler şehirlerin tema isteği bu testlerde yok (QueryClient yok).
jest.mock('@/features/geziKur/populer', () => ({ ...jest.requireActual<object>('@/features/geziKur/populer'), useIlTemalari: () => ({ data: undefined }) }));
