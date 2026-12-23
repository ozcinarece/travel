// #569 ana sayfa v9 (UX önerileri kanvası, "Ana sayfa v9 · ONAYLI": `Ana_v9_GeziOncesi` · `_GeziSirasi` · `_GeziYok`): üst
// kısım (KK1), seyahat kartı ve kaydırma (KK2), gezi öncesi (KK3) ve sırası (KK4) kartları, gezisi olmayan kart (KK5), "+ Yeni
// gezi oluştur" bağlantısı (KK6), arama (KK7), raflar (KK8). #361 · #406'dan kalan davranışlar (arama ölçümü, raf ölçümü,
// yenileme, silindi bildirimi) burada da sınanır.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import { ActivityIndicator, ScrollView, StyleSheet, TextInput } from 'react-native';

import { KESFET_KART_YERI } from '@/components/anasayfa/KesfetIskeleti';
import { acilisKarariniKapat } from '@/lib/acilis';
import { dikeyKaydirmaIcerigi, duzStil, hostCocuklar, stilY, stilYuksekligi } from '@/testYardim/yerlesim';
import { iskelet } from '@/theme';
import { ISKELET } from '@/ui/hareketTemel';
import type { SeyahatOzet } from '@/lib/tipler';
import { yerelTarih } from '@/lib/zaman';

import AnaSayfa from '../../../app/(tabs)/(menu)/index';

// #921: hareketi azalt kararı hareket dosyasından (tek kural); testte elle verilir.
jest.mock('@/ui/hareketTemel', () => ({
  ...jest.requireActual<object>('@/ui/hareketTemel'),
  hareketiAzaltMi: jest.fn(() => false),
  useHareketiAzalt: jest.fn(() => false),
}));
// #895: şehir kapakları (RPC) testte `useSehirler` verisinden; kapak kuralı gerçek.
jest.mock('@/features/icerik/sehirKapaklari', () => ({
  ...jest.requireActual<object>('@/features/icerik/sehirKapaklari'),
  useSehirKapaklari: () => ({ data: jest.requireMock<{ useSehirler: () => { data?: unknown } }>('@/features/icerik/sorgular').useSehirler().data }),
}));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } }, hazir: true, hesapli: true }) }));
jest.mock('@/features/profil/sorgular', () => ({ useProfil: () => ({ data: { name: 'Ece Ö', photo_url: null } }) }));
let mockSeyahatler: SeyahatOzet[] | undefined = [];
let mockSeyahatHata = false;
let mockSeyahatYukleniyor = false;
const mockSeyahatRefetch = jest.fn();
jest.mock('@/features/seyahatler/sorgular', () => ({
  useSeyahatler: () => ({
    data: mockSeyahatler,
    isPending: mockSeyahatler === undefined && !mockSeyahatHata,
    isLoading: mockSeyahatYukleniyor,
    isError: mockSeyahatHata,
    isFetching: false,
    isRefetching: false,
    refetch: mockSeyahatRefetch,
  }),
}));
type G = { id: string; slug: string; baslik: string; ozet: string | null; kapak_url: string | null; gun_sayisi: number; mekan_sayisi: number; amaclar: string[]; sehirler: { ad: string; slug: string }; gunDuraklari: number[] };
const gezi = (id: string, amaclar: string[], sehir = 'Eskişehir', kapak: string | null = null): G => ({
  id,
  slug: id,
  baslik: `${sehir} gezisi ${id}`,
  ozet: `${id} özeti`,
  kapak_url: kapak,
  gun_sayisi: 2,
  mekan_sayisi: 9,
  amaclar,
  sehirler: { ad: sehir, slug: sehir.toLocaleLowerCase('tr') },
  gunDuraklari: [4, 3],
});
const mockAkis = { data: [] as G[] | undefined, isPending: false, isLoading: false, isError: false, isFetching: false, refetch: jest.fn(async () => ({ isError: false, data: [] as unknown[] })) };
jest.mock('@/features/icerik/kesfetAkisi', () => ({
  ...jest.requireActual<object>('@/features/icerik/kesfetAkisi'),
  useKesfetAkisi: () => mockAkis,
}));
let mockBolumler: unknown[] | undefined = undefined;
let mockBolumlerBekliyor = false;
jest.mock('@/lib/anaSayfa', () => ({ useAnaSayfaBolumleri: () => ({ data: mockBolumler, isPending: mockBolumlerBekliyor, refetch: jest.fn(async () => ({})) }) }));
const mockOlayYaz = jest.fn();
const ESK_KAPAK = 'https://upload.wikimedia.org/esk.jpg';
const mockSehirler = [
  { id: 's-esk', ad: 'Eskişehir', slug: 'eskisehir', gezi_sayisi: 3, kapak_url: ESK_KAPAK, kapak_atif: { yazar: 'Ali Veli', lisans: 'CC BY-SA 4.0', kaynak_url: 'https://commons.wikimedia.org/wiki/File:E.jpg' } },
  { id: 's-van', ad: 'Van', slug: 'van', gezi_sayisi: 0, kapak_url: null, kapak_atif: null },
];
jest.mock('@/features/icerik/sorgular', () => ({
  sehirEslestir: jest.requireActual<{ sehirEslestir: unknown }>('@/features/icerik/sorgular').sehirEslestir,
  useSehirler: () => ({ data: mockSehirler }),
  useKaydedilenler: () => ({ data: [] }),
  useKaydet: () => ({ mutate: jest.fn() }),
  olayYaz: (...a: unknown[]) => mockOlayYaz(...a),
}));
// #573: uygulama içi davet kutusu bu testte boş. #607 KK5: bekleyen ret ve ekranın bildirim işlevi testten.
let mockDavetBekleyen: { id: string } | null = null;
let mockDavetBildir: (m: string) => void = () => {};
jest.mock('@/features/davet/uygulamaIci', () => ({
  useDavetEylemleri: (onBildirim: (m: string) => void) => {
    mockDavetBildir = onBildirim;
    return { davetler: [], yenile: async () => undefined, katil: async () => undefined, katilan: null, reddet: () => undefined, geriAl: () => undefined, bekleyen: mockDavetBekleyen };
  },
}));
jest.mock('@/features/davet/sorgular', () => ({
  bekleyenDavetiOku: async () => null,
  bekleyenDavetiSil: async () => undefined,
  useDavetKarsilama: () => ({ data: null, isError: false }),
  useDavetKarsilandi: () => async () => undefined,
}));
let mockPaylasimlar: unknown[] = [];
jest.mock('@/features/arkadaslar/sorgular', () => ({ useArkadasPaylasimlari: () => ({ data: mockPaylasimlar, refetch: jest.fn(async () => ({})) }) }));
let mockOkunmamis = 0;
jest.mock('@/features/sohbet/sorgular', () => ({ useOkunmamis: () => ({ data: mockOkunmamis }) }));
// KK4: "Sıradaki" satırı Gezi sayfasının hesabıyla kendi bileşeninde (`siradakiSatiri.test.tsx`); burada yalnız yerleşim.
jest.mock('@/components/anasayfa/SiradakiSatiri', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    SiradakiSatiri: ({ seyahatId, onMetin }: { seyahatId: string; onMetin?: (m: string | null) => void }) => {
      const metin = `Sıradaki: ${seyahatId} durağı · 14:30`;
      useEffect(() => onMetin?.(metin), [metin, onMetin]);
      return <Text testID="kart-siradaki">{metin}</Text>;
    },
  };
});
let mockParametre: { bildirim?: string } = {};
// #403: Keşfet odakta kurulur; açılış kararı beklenirken alt menüyü `setOptions` ile gizler.
const mockGezinme = { isFocused: () => true, setOptions: jest.fn() };
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => mockParametre,
  // #633: Keşfet odakta kurulur (çapayla arkada kurulduğu hal `profilYigin633`'te).
  useNavigation: () => mockGezinme,
  useFocusEffect: () => undefined,
}));
const { router } = jest.requireMock<{ router: Record<'push' | 'navigate', jest.Mock> }>('expo-router');

const bugun = yerelTarih(new Date(), 'Europe/Istanbul');
const gun = (n: number) => new Date(Date.parse(`${bugun}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const sy = (id: string, start: string | null, end: string | null, sehir = id): SeyahatOzet => ({
  id,
  name: `${id} Gezisi`,
  city_label: sehir,
  start_date: start,
  end_date: end,
  tz: 'Europe/Istanbul',
  hotel_place_id: null,
  created_at: '2026-01-01T00:00:00Z',
  members: [
    { user_id: 'm', role: 'member', display_name: 'Mert', guest: false },
    { user_id: 'ben', role: 'owner', display_name: 'Ece Ö', guest: false },
    { user_id: 'a', role: 'member', display_name: 'Ayşe', guest: false },
  ],
  places: [{ count: 2 }],
});
const profil = async (e: ReturnType<typeof render>) => waitFor(() => e.getByRole('button', { name: 'Profil' }));
const duz = (st: unknown) => StyleSheet.flatten(st as never) as Record<string, unknown>;

beforeEach(async () => {
  acilisKarariniKapat();
  router.push.mockClear();
  router.navigate.mockClear();
  mockOlayYaz.mockClear();
  mockSeyahatler = [];
  mockSeyahatHata = false;
  mockSeyahatYukleniyor = false;
  mockAkis.isLoading = false;
  mockSeyahatRefetch.mockClear();
  mockParametre = {};
  mockAkis.data = [];
  mockBolumler = undefined;
  mockBolumlerBekliyor = false;
  mockAkis.isPending = false;
  mockAkis.isError = false;
  mockPaylasimlar = [];
  mockOkunmamis = 0;
  mockDavetBekleyen = null;
});

describe('#569 KK1 üst kısım', () => {
  it('logo solda, profil yuvarlağı sağda (36 pt, Mandalina, baş harf) Profil ekranını açar; ♥ ve "+ Seyahat" yok', async () => {
    const e = render(<AnaSayfa />);
    const dugme = await profil(e);
    expect(e.getByRole('image', { name: 'Tripmate' })).toBeTruthy();
    expect(within(dugme).getByText('E')).toBeTruthy();
    expect(duz(within(dugme).getByLabelText('Ece Ö').props.style)).toMatchObject({ width: 36, height: 36, borderRadius: 18, backgroundColor: '#ff7a1a' });
    fireEvent.press(dugme);
    expect(router.navigate).toHaveBeenLastCalledWith('/(tabs)/profil');
    expect(e.queryByText('Seyahat')).toBeNull();
  });

  it('#597 KK1–KK4: ♥ Kaydettiklerim kanvastaki gibi (24 px çizgi kalp, Gece, 2 px, içi boş, daire yok, 44×44, profile 4 pt); Kaydettiklerim açılır', async () => {
    const e = render(<AnaSayfa />);
    await profil(e);
    const kalp = e.getByRole('button', { name: 'Kaydettiklerim' });
    const st = duz(kalp.props.style);
    expect(st).toMatchObject({ width: 44, height: 44 });
    expect(st.backgroundColor).toBeUndefined();
    expect(st.borderRadius).toBeUndefined();
    expect(kalp.props.hitSlop).toBeUndefined();
    const bosluk = (n: { props: { style?: unknown } } | null) => (n && typeof n.props.style !== 'function' ? (duz(n.props.style) ?? {}).gap : undefined);
    let ust = kalp.parent;
    while (ust && bosluk(ust) === undefined) ust = ust.parent;
    expect(bosluk(ust)).toBe(4);
    const svg = e.UNSAFE_root.findAll((n) => n.props.viewBox === '0 0 24 24' && n.props.width === 24 && n.props.strokeWidth === 2).filter((n) => {
      let p = n.parent;
      while (p && p.props.testID !== 'ana-kaydettiklerim') p = p.parent;
      return !!p;
    });
    expect(svg.length).toBeGreaterThan(0);
    expect(svg[0].props).toMatchObject({ height: 24, fill: 'none', stroke: '#152a6b', strokeLinecap: 'round', strokeLinejoin: 'round' });
    expect(svg[0].findAll((n) => n.props.d === 'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z').length).toBeGreaterThan(0);
    // Rozet ya da sayı yok.
    expect(within(kalp).queryAllByText(/./)).toHaveLength(0);
    const sira = e.UNSAFE_root.findAll((n) => typeof n.type === 'string' && (n.props.accessibilityLabel === 'Kaydettiklerim' || n.props.testID === 'ana-profil')).map((n) => n.props.accessibilityLabel ?? n.props.testID);
    expect(sira).toEqual(['Kaydettiklerim', 'Profil']);
    fireEvent.press(kalp);
    expect(router.push).toHaveBeenLastCalledWith('/(tabs)/kaydettiklerim');
  });
});

describe('#569 KK2 · KK3 gezi öncesi kart', () => {
  it('214 pt, köşe 20; şehrin BO kapağı ve atfı sağ üstte; "N gün kaldı · K kişi"; yüzler (ben önce) ve "Aç"; dokununca Gezi', async () => {
    mockSeyahatler = [sy('Esk', gun(2), gun(4), 'Eskişehir')];
    const e = render(<AnaSayfa />);
    const kart = await waitFor(() => e.getByTestId('seyahat-karti-Esk'));
    expect(duz(kart.props.style)).toMatchObject({ height: 214, borderRadius: 20, overflow: 'hidden' });
    expect(within(kart).getByTestId('kart-kapak').props.source).toEqual([{ uri: ESK_KAPAK }]);
    expect(within(kart).getByText('Esk Gezisi')).toBeTruthy();
    expect(within(kart).getByText('2 gün kaldı · 3 kişi')).toBeTruthy();
    expect(within(kart).getByText('Aç')).toBeTruthy();
    expect(within(kart).getAllByText(/^[EMA]$/, { includeHiddenElements: true }).map((x) => x.props.children)).toEqual(['E', 'M', 'A']);
    expect(within(kart).getByText('Foto: Ali Veli')).toBeTruthy();
    expect(duz(within(kart).getByTestId('kapak-atfi').props.style)).toMatchObject({ right: 0, top: 0, paddingRight: 12, paddingTop: 10, minHeight: 44, minWidth: 44 });
    fireEvent.press(within(kart).getByRole('button', { name: 'Esk Gezisi, 2 gün kaldı · 3 kişi' }));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/seyahat/[id]/(sekmeler)/gezi', params: { id: 'Esk' } });
    // Tek kartta tam genişlik (750 − 32), sayfa noktası yok.
    expect(duz(kart.props.style).width).toBe(750 - 32);
    expect(e.queryByTestId('sayfa-noktalari')).toBeNull();
  });

  it('şehrin kapağı yoksa yer tutucu (Google fotoğrafı yok); tarihsiz seyahatte yalnız "K kişi"', async () => {
    mockSeyahatler = [sy('Van', null, null)];
    const e = render(<AnaSayfa />);
    const kart = await waitFor(() => e.getByTestId('seyahat-karti-Van'));
    expect(within(kart).queryByTestId('kart-kapak')).toBeNull();
    expect(within(kart).getByTestId('seyahat-kapagi')).toBeTruthy();
    expect(within(kart).getByText('3 kişi')).toBeTruthy();
  });

  it('birden çok seyahat yana kayar: sıradakinin ucu görünür, altında sayfa noktaları kaydırmayla değişir', async () => {
    mockSeyahatler = [sy('Bir', gun(3), gun(4)), sy('Iki', gun(20), gun(22)), sy('Eski', gun(-30), gun(-28))];
    const e = render(<AnaSayfa />);
    await waitFor(() => expect(e.getByTestId('seyahat-karti-Bir')).toBeTruthy());
    expect(e.getByTestId('seyahat-karti-Iki')).toBeTruthy();
    // Biten seyahat kartta yok.
    expect(e.queryByTestId('seyahat-karti-Eski')).toBeNull();
    const genislik = 750 - 32 - 40;
    expect(duz(e.getByTestId('seyahat-karti-Bir').props.style).width).toBe(genislik);
    const kaydirici = e.getByTestId('seyahat-kartlari');
    expect(kaydirici.props.snapToInterval).toBe(genislik + 10);
    const noktalar = () => e.getByTestId('sayfa-noktalari').props.accessibilityLabel;
    expect(noktalar()).toBe('1. seyahat, toplam 2');
    fireEvent.scroll(kaydirici, { nativeEvent: { contentOffset: { x: genislik + 10, y: 0 } } });
    expect(noktalar()).toBe('2. seyahat, toplam 2');
  });
});

describe('#753 KK1 "+ Yeni gezi oluştur" satırı kalktı', () => {
  it('gezi öncesinde de gezi sırasında da yok', async () => {
    mockSeyahatler = [sy('Bir', gun(3), gun(4))];
    const e = render(<AnaSayfa />);
    await waitFor(() => expect(e.getByTestId('seyahat-karti-Bir')).toBeTruthy());
    expect(e.queryByTestId('ana-yeni-gezi')).toBeNull();
    expect(e.queryByText('Yeni gezi oluştur')).toBeNull();
    e.unmount();
    mockSeyahatler = [sy('Bursa', gun(-1), gun(1)), sy('Bir', gun(3), gun(4))];
    const e2 = render(<AnaSayfa />);
    await waitFor(() => expect(e2.getByTestId('seyahat-karti-Bursa')).toBeTruthy());
    expect(e2.queryByTestId('ana-yeni-gezi')).toBeNull();
  });
});

describe('#569 KK4 gezi sırasındaki kart', () => {
  it('"Bugün N. gün", ad, Sıradaki satırı; Sohbet (okunmamış rozeti) ve Harcama hapları; karta dokununca Gezi', async () => {
    mockSeyahatler = [sy('Bursa', gun(-2), gun(1))];
    mockOkunmamis = 2;
    const e = render(<AnaSayfa />);
    const kart = await waitFor(() => e.getByTestId('seyahat-karti-Bursa'));
    expect(within(kart).getByText('Bugün 3. gün')).toBeTruthy();
    expect(within(kart).getByText('Sıradaki: Bursa durağı · 14:30')).toBeTruthy();
    const sohbet = within(kart).getByRole('button', { name: 'Sohbet, 2 okunmamış mesaj' });
    expect(within(sohbet).getByText('2')).toBeTruthy();
    fireEvent.press(sohbet);
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/seyahat/[id]/(sekmeler)/sohbet', params: { id: 'Bursa' } });
    fireEvent.press(within(kart).getByRole('button', { name: 'Harcama' }));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/seyahat/[id]/(sekmeler)/harcama', params: { id: 'Bursa' } });
    fireEvent.press(within(kart).getByRole('button', { name: 'Bursa Gezisi, Bugün 3. gün, Sıradaki: Bursa durağı · 14:30' }));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/seyahat/[id]/(sekmeler)/gezi', params: { id: 'Bursa' } });
    expect(within(kart).queryByText('Aç')).toBeNull();
  });

  it('#594 KK1: atıf (dokunma alanı dahil) yüzlerin 8 pt sağında biter; yazar tek satır, sonu "…"', async () => {
    mockSeyahatler = [sy('Bursa', gun(-2), gun(1), 'Eskişehir')];
    const e = render(<AnaSayfa />);
    const kart = await waitFor(() => e.getByTestId('seyahat-karti-Bursa'));
    // Tek kart 750 − 32 = 718; 3 yüz soldan 14 + 36 + 2 × 27 = 104'te biter; atıf en çok 718 − 104 − 8.
    expect(duz(within(kart).getByTestId('kapak-atfi').props.style)).toMatchObject({ right: 0, top: 0, maxWidth: 718 - 104 - 8 });
    const yazar = within(kart).getByText('Foto: Ali Veli');
    expect(yazar.props.numberOfLines).toBe(1);
    expect(yazar.props.ellipsizeMode).toBe('tail');
  });

  it('#594 KK1: birden çok kartta sınır dar karta göre (678 − 104 − 8)', async () => {
    mockSeyahatler = [sy('Bursa', gun(-2), gun(1), 'Eskişehir'), sy('Van', gun(5), gun(6), 'Eskişehir')];
    const e = render(<AnaSayfa />);
    const kart = await waitFor(() => e.getByTestId('seyahat-karti-Bursa'));
    expect(duz(kart.props.style).width).toBe(750 - 32 - 40);
    expect(duz(within(kart).getByTestId('kapak-atfi').props.style)).toMatchObject({ maxWidth: 678 - 104 - 8 });
  });

  it('okunmamış yoksa rozet yok', async () => {
    mockSeyahatler = [sy('Bursa', gun(0), gun(1))];
    const e = render(<AnaSayfa />);
    const sohbet = await waitFor(() => e.getByRole('button', { name: 'Sohbet' }));
    expect(within(sohbet).queryByText(/^\d+$/)).toBeNull();
  });
});

describe('#569 KK5 gezisi olmayan', () => {
  it('"Sıradaki rota neresi?", alt satır ve turuncu tam genişlik "+ Yeni gezi oluştur" sihirbazı açar; görsel Eskişehir kapağı', async () => {
    mockSeyahatler = [sy('Eski', gun(-30), gun(-28))];
    const e = render(<AnaSayfa />);
    const kart = await waitFor(() => e.getByTestId('seyahat-karti-yok'));
    expect(within(kart).getByText('Sıradaki rota neresi?')).toBeTruthy();
    expect(within(kart).getByText('Arkadaşlarını çağır, planı birlikte çıkar')).toBeTruthy();
    expect(within(kart).getByTestId('kart-kapak').props.source).toEqual([{ uri: ESK_KAPAK }]);
    const dugme = within(kart).getByRole('button', { name: 'Yeni gezi oluştur' });
    expect(duz(dugme.props.style)).toMatchObject({ height: 48, borderRadius: 24, backgroundColor: '#ff7a1a' });
    fireEvent.press(dugme);
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/(tabs)/yeni', params: { n: expect.any(String) } });
    // KK6: bağlantı yalnız gezi öncesinde.
    expect(e.queryByTestId('ana-yeni-gezi')).toBeNull();
  });

  it('seyahat listesi okunamazsa "Sıradaki rota neresi?" yok; hata satırı ve Tekrar dene', async () => {
    mockSeyahatHata = true;
    mockSeyahatler = undefined;
    const e = render(<AnaSayfa />);
    const hata = await waitFor(() => e.getByTestId('ana-seyahat-hata'));
    expect(within(hata).getByText('Seyahatler yüklenemedi.')).toBeTruthy();
    fireEvent.press(within(hata).getByRole('button', { name: 'Tekrar dene' }));
    expect(mockSeyahatRefetch).toHaveBeenCalled();
    expect(e.queryByTestId('seyahat-karti-yok')).toBeNull();
  });

  it('#586 bekler: BO karşılama görseli varsa o (Eskişehir yerine); bölümler gelene kadar yer tutucu', async () => {
    const KARSILAMA = 'https://x.supabase.co/storage/v1/object/public/icerik/anasayfa/k1.webp';
    mockBolumler = [{ id: 'k', tur: 'karsilama', baslik: '', sira: 0, kaynak: 'elle', icerik: { kapaklar: [{ url: KARSILAMA, atif: { yazar: 'Tripmate' } }] }, baslangic_at: null, bitis_at: null }];
    mockBolumlerBekliyor = true;
    const e = render(<AnaSayfa />);
    const kart = await waitFor(() => e.getByTestId('seyahat-karti-yok'));
    expect(within(kart).queryByTestId('kart-kapak')).toBeNull();
    mockBolumlerBekliyor = false;
    e.rerender(<AnaSayfa />);
    await waitFor(() => expect(within(e.getByTestId('seyahat-karti-yok')).getByTestId('kart-kapak').props.source).toEqual([{ uri: KARSILAMA }]));
    expect(within(e.getByTestId('seyahat-karti-yok')).getByText('Foto: Tripmate')).toBeTruthy();
  });

  it('#594 KK3: seyahat listesi gelene kadar kartın yerinde aynı boyda düz yer tutucu; liste boş gelince boş hal kartı', async () => {
    mockSeyahatler = undefined;
    const e = render(<AnaSayfa />);
    await profil(e);
    expect(e.queryByTestId('seyahat-karti-yok')).toBeNull();
    const yer = e.getByTestId('seyahat-karti-yer-tutucu');
    expect(duz(yer.props.style)).toMatchObject({ height: 214, borderRadius: 20, backgroundColor: '#EEF0F5', width: 750 - 32 });
    mockSeyahatler = [];
    e.rerender(<AnaSayfa />);
    await waitFor(() => e.getByTestId('seyahat-karti-yok'));
    expect(e.queryByTestId('seyahat-karti-yer-tutucu')).toBeNull();
  });

  it('#594 KK3: liste okunamazsa yer tutucu yok, hata satırı', async () => {
    mockSeyahatHata = true;
    mockSeyahatler = undefined;
    const e = render(<AnaSayfa />);
    await waitFor(() => e.getByTestId('ana-seyahat-hata'));
    expect(e.queryByTestId('seyahat-karti-yer-tutucu')).toBeNull();
  });
});

describe('#753 KK2 · KK3 "Nereye gitmek istersin?" Kur\'u açar', () => {
  beforeEach(() => {
    mockAkis.data = [gezi('g1', ['lezzet']), gezi('g2', ['doga'], 'İzmir')];
  });

  it('#901: yazı alanı değil düğme; dokununca Kur v11 her seferinde yeni n ile, ana_kur_ac', async () => {
    mockSeyahatler = [sy('Bir', gun(3), gun(4))];
    const e = render(<AnaSayfa />);
    const kutu = await waitFor(() => e.getByRole('button', { name: 'Nereye gitmek istersin?' }));
    expect(e.UNSAFE_queryAllByType(TextInput)).toHaveLength(0);
    expect(kutu.props.accessibilityHint).toBe('Yeni gezi oluşturmayı açar');
    // #870 KK1 · KK6: Kur geçişli açılır (`gecis=arama`); jest'te kutu ölçülemez, kısa beklemeden sonra ölçüsüz (`y` yok) gider.
    fireEvent.press(kutu);
    // Ölçü beklenirken ikinci dokunuş ikinci Kur açmaz.
    fireEvent.press(kutu);
    expect(mockOlayYaz).toHaveBeenCalledWith('ana_kur_ac', null);
    await waitFor(() => expect(router.push).toHaveBeenCalledTimes(1));
    await act(() => new Promise((r) => setTimeout(r, 700)));
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/(tabs)/yeni', params: { n: expect.any(String), gecis: 'arama' } });
    expect(mockOlayYaz.mock.calls.some(([tur]) => tur === 'ana_ara')).toBe(false);
    const ilk = (router.push as jest.Mock).mock.calls.at(-1)![0] as { params: { n: string } };
    fireEvent.press(kutu);
    await waitFor(() => expect(router.push).toHaveBeenCalledTimes(2));
    const ikinci = (router.push as jest.Mock).mock.calls.at(-1)![0] as { params: { n: string } };
    // #574 KK1: her girişte yeni `n` → Kur temiz açılır.
    expect(ikinci.params.n).not.toBe(ilk.params.n);
  });

  it('#901 KK1: kutu açık lacivert alanın içinde; üstte "Yeni bir gezi mi?" ve alt satır; kutu beyaz 54 pt, yazı 16/700 ana metin', async () => {
    mockSeyahatler = [sy('Bir', gun(3), gun(4))];
    const e = render(<AnaSayfa />);
    const alan = await waitFor(() => e.getByTestId('ana-arama-alani'));
    expect(duz(alan.props.style)).toMatchObject({ backgroundColor: '#EEF1FA', borderRadius: 22, padding: 16 });
    const baslik = within(alan).getByText('Yeni bir gezi mi?');
    expect(baslik.props.accessibilityRole).toBe('header');
    expect(duz(baslik.props.style)).toMatchObject({ fontSize: 20, fontFamily: 'Figtree_800ExtraBold' });
    expect(duz(within(alan).getByText('Şehri seç, gerisini birlikte kuralım').props.style)).toMatchObject({ fontSize: 14, color: '#5B6178' });
    const kutu = within(alan).getByTestId('ana-arama-kutu');
    expect(duz(kutu.props.style)).toMatchObject({ height: 54, borderRadius: 27, backgroundColor: '#ffffff', paddingHorizontal: 18, gap: 12 });
    expect(duz(within(kutu).getByText('Nereye gitmek istersin?').props.style)).toMatchObject({ fontSize: 16, fontFamily: 'Figtree_700Bold', color: '#0e1430' });
  });

  it('#948 KK4: basılı hal (0.85) bütün alanda: başlığa basınca da alan solar, iç kutuda ayrıca solma yok', async () => {
    mockSeyahatler = [sy('Bir', gun(3), gun(4))];
    const e = render(<AnaSayfa />);
    await waitFor(() => e.getByTestId('ana-arama-alani'));
    // Başlık ve kutu aynı düğmenin (alanın) içinde: basılı stil alanın kendi stilinden gelir.
    const [dugme] = e.UNSAFE_root.findAll((d) => d.props.testID === 'ana-arama-alani' && typeof d.props.style === 'function');
    const stil = dugme.props.style as (d: { pressed: boolean }) => unknown;
    expect(duz(stil({ pressed: true }))).toMatchObject({ opacity: 0.85, backgroundColor: '#EEF1FA' });
    expect(duz(stil({ pressed: false })).opacity).toBeUndefined();
    expect(within(e.getByTestId('ana-arama-alani')).getByText('Yeni bir gezi mi?')).toBeTruthy();
    expect(duz(e.getByTestId('ana-arama-kutu').props.style).opacity).toBeUndefined();
  });

  it('#901 KK2: gezi sırasında da başlıklı; gezisi olmayan halde yalnız alan ve kutu', async () => {
    mockSeyahatler = [sy('Bir', gun(-1), gun(1))];
    const e = render(<AnaSayfa />);
    await waitFor(() => e.getByTestId('ana-arama-alani'));
    expect(e.getByText('Yeni bir gezi mi?')).toBeTruthy();
    mockSeyahatler = [sy('Eski', gun(-30), gun(-28))];
    e.rerender(<AnaSayfa />);
    await waitFor(() => e.getByTestId('seyahat-karti-yok'));
    const alan = e.getByTestId('ana-arama-alani');
    expect(within(alan).getByRole('button', { name: 'Nereye gitmek istersin?' })).toBeTruthy();
    expect(e.queryByText('Yeni bir gezi mi?')).toBeNull();
    expect(e.queryByText('Şehri seç, gerisini birlikte kuralım')).toBeNull();
  });

  it('#870 KK5: hareketi azalt açıksa ölçü beklenmez, Kur geçişsiz açılır (gecis=dogrudan)', async () => {
    mockSeyahatler = [sy('Bir', gun(3), gun(4))];
    const azalt = jest.requireMock<{ hareketiAzaltMi: jest.Mock }>('@/ui/hareketTemel').hareketiAzaltMi;
    azalt.mockReturnValue(true);
    try {
      const e = render(<AnaSayfa />);
      const kutu = await waitFor(() => e.getByRole('button', { name: 'Nereye gitmek istersin?' }));
      fireEvent.press(kutu);
      expect(router.push).toHaveBeenLastCalledWith({ pathname: '/(tabs)/yeni', params: { n: expect.any(String), gecis: 'dogrudan' } });
    } finally {
      azalt.mockReturnValue(false);
    }
  });

  it('arama sonuçları yok: kutunun altında raf kartları durur, "Hazır geziler · N" listesi ve "… için gezi kur" satırı yok', async () => {
    const e = render(<AnaSayfa />);
    await waitFor(() => expect(e.getByText('Eskişehir gezisi g1')).toBeTruthy());
    expect(e.getByText('İzmir gezisi g2')).toBeTruthy();
    expect(e.queryByText(/^Hazır geziler · /)).toBeNull();
    expect(e.queryByText(/için gezi kur/)).toBeNull();
  });
});

const raf = (id: string, sira: number, baslik: string, icerik: object) => ({ id, tur: 'raf', baslik, sira, kaynak: 'elle', icerik, baslangic_at: null, bitis_at: null });
const paylasim = (id: string, paylasan: string, ad: string, sehir: string, gun_sayisi: number) => ({
  id,
  paylasan,
  paylasan_ad: ad,
  foto: null,
  sehir,
  ad: null,
  olusturuldu: '2026-11-20T10:00:00Z',
  gun_sayisi,
  durak_sayisi: 8,
  kisi_sayisi: 2,
  kisi_kip: 'gezdi',
  begendim: false,
});

describe('#925 arama alanı küçükleri', () => {
  it('KK1: seyahat listesi okunamazsa "Yeni bir gezi mi?" ve alt satır yok; yalnız kutu', async () => {
    mockSeyahatHata = true;
    mockSeyahatler = undefined;
    const e = render(<AnaSayfa />);
    await waitFor(() => e.getByTestId('ana-seyahat-hata'));
    const alan = e.getByTestId('ana-arama-alani');
    expect(within(alan).getByTestId('ana-arama-kutu')).toBeTruthy();
    expect(e.queryByText('Yeni bir gezi mi?')).toBeNull();
    expect(e.queryByText('Şehri seç, gerisini birlikte kuralım')).toBeNull();
  });

  it('KK2: liste gelene kadar başlık yok; gezisi olmayanda liste gelince de yok, kartı olanda solarak gelir', async () => {
    mockSeyahatler = undefined;
    const e = render(<AnaSayfa />);
    await profil(e);
    expect(e.getByTestId('seyahat-karti-yer-tutucu')).toBeTruthy();
    expect(e.queryByTestId('ana-arama-baslik')).toBeNull();
    // Gezisi olmayan: liste boş gelince başlık hiç çizilmez (önce görünüp sonra kalkmaz).
    mockSeyahatler = [];
    e.rerender(<AnaSayfa />);
    await waitFor(() => e.getByTestId('seyahat-karti-yok'));
    expect(e.queryByTestId('ana-arama-baslik')).toBeNull();
    // Kartı olan: başlık liste gelince solarak girer.
    mockSeyahatler = [sy('Bir', gun(3), gun(4))];
    e.rerender(<AnaSayfa />);
    const baslik = await waitFor(() => e.getByTestId('ana-arama-baslik'));
    expect(baslik.props.entering).toBeDefined();
    expect(within(baslik).getByText('Yeni bir gezi mi?')).toBeTruthy();
  });

  it('KK2: ekran liste hazırken açılırsa başlık doğrudan yerinde (giriş hareketi yok)', async () => {
    mockSeyahatler = [sy('Bir', gun(3), gun(4))];
    const e = render(<AnaSayfa />);
    const baslik = await waitFor(() => e.getByTestId('ana-arama-baslik'));
    expect(baslik.props.entering).toBeUndefined();
  });

  it('KK3: alanın tamamı tek düğme; başlığa dokunmak da Kur\'u açar, etiket ve ipucu aynı, kutu ayrıca düğme değil', async () => {
    mockSeyahatler = [sy('Bir', gun(3), gun(4))];
    const e = render(<AnaSayfa />);
    const alan = await waitFor(() => e.getByTestId('ana-arama-alani'));
    expect(e.getAllByRole('button', { name: 'Nereye gitmek istersin?' })).toEqual([alan]);
    expect(alan.props.accessibilityHint).toBe('Yeni gezi oluşturmayı açar');
    expect(within(alan).getByTestId('ana-arama-kutu').props.accessibilityRole).toBeUndefined();
    fireEvent.press(e.getByText('Yeni bir gezi mi?'));
    expect(mockOlayYaz).toHaveBeenCalledWith('ana_kur_ac', null);
    await waitFor(() => expect(router.push).toHaveBeenLastCalledWith({ pathname: '/(tabs)/yeni', params: { n: expect.any(String), gecis: 'arama' } }));
  });
});

describe('#569 KK8 raflar', () => {
  it('ilk raf "Arkadaşlarının rotaları": şehir ve "Ad · N gün"; kart paylaşımı, Tümü Arkadaşlar sekmesini açar', async () => {
    mockPaylasimlar = [paylasim('p1', 'u-a', 'Ayşe Kaya', 'Mardin', 3), paylasim('p2', 'u-m', 'Mert', 'Safranbolu', 2)];
    mockAkis.data = [gezi('g1', ['lezzet']), gezi('g2', ['lezzet']), gezi('g3', ['lezzet'])];
    const e = render(<AnaSayfa />);
    const rafArk = await waitFor(() => e.getByTestId('raf-arkadaslar'));
    expect(within(rafArk).getByText('Arkadaşlarının rotaları')).toBeTruthy();
    expect(within(rafArk).getByText('Mardin')).toBeTruthy();
    expect(within(rafArk).getByText('Ayşe · 3 gün')).toBeTruthy();
    fireEvent.press(within(rafArk).getByRole('button', { name: 'Mardin, Ayşe · 3 gün' }));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/r/g/[token]', params: { token: 'p1' } });
    fireEvent.press(within(rafArk).getByRole('button', { name: 'Arkadaşlarının rotaları, tümünü gör' }));
    expect(router.navigate).toHaveBeenLastCalledWith('/(tabs)/arkadaslar');
    // Sıra: arkadaş rafı, sonra BO rafı.
    const ids = e.UNSAFE_root.findAll((n) => typeof n.type === 'string' && typeof n.props.testID === 'string' && /^raf-(arkadaslar|amac:)/.test(n.props.testID)).map((n) => n.props.testID as string);
    expect(ids[0]).toBe('raf-arkadaslar');
    expect(ids).toContain('raf-amac:lezzet');
  });

  it('arkadaş paylaşımı yoksa raf gizli', async () => {
    mockAkis.data = [gezi('g1', ['lezzet']), gezi('g2', ['lezzet']), gezi('g3', ['lezzet'])];
    const e = render(<AnaSayfa />);
    await waitFor(() => expect(e.getByText('Lezzet için')).toBeTruthy());
    expect(e.queryByTestId('raf-arkadaslar')).toBeNull();
  });

  it('BO rafları kategori başlığıyla sırayla (21/800); 150×186 kart, başlık kapakta; dokununca gezi ve raf_kart_acildi; çip ve ♥ yok', async () => {
    mockAkis.data = [gezi('g1', ['lezzet']), gezi('g2', []), gezi('g3', [], 'Bursa'), gezi('g4', ['lezzet'])];
    mockBolumler = [
      raf('r1', 1, 'Hafta sonu kaçamakları', { raf_turu: 'elle', gezi_idler: ['g3', 'g1', 'yok', 'g2'] }),
      raf('r2', 2, 'Lezzet için', { raf_turu: 'amac', amac: 'lezzet' }),
    ];
    const e = render(<AnaSayfa />);
    const r1 = await waitFor(() => e.getByTestId('raf-r1'));
    expect(duz(within(r1).getByRole('header').props.style)).toMatchObject({ fontSize: 21, fontFamily: 'Figtree_800ExtraBold' });
    expect(within(r1).getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(['Bursa gezisi g3', 'Eskişehir gezisi g1', 'Eskişehir gezisi g2']);
    expect(duz(e.getByTestId('raf-kart-g3').props.style)).toMatchObject({ width: 150, height: 186, borderRadius: 16 });
    // 3'ten az gezili raf yok.
    expect(e.queryByText('Lezzet için')).toBeNull();
    fireEvent.press(e.getByRole('button', { name: 'Eskişehir gezisi g1' }));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/gezi/[slug]', params: { slug: 'g1' } });
    expect(mockOlayYaz).toHaveBeenCalledWith('raf_kart_acildi', 'g1', { raf: 'r1', raf_turu: 'elle' });
    expect(e.queryByRole('togglebutton')).toBeNull();
    expect(e.queryByRole('tab')).toBeNull();
  });

  it('#1018 KK2: içerik çizildikten sonra bölümler hâlâ bekleniyorsa (isPending) raf alanında eski gösterge değil raf iskeleti', async () => {
    mockAkis.data = [gezi('g1', ['lezzet']), gezi('g2', ['lezzet']), gezi('g3', ['lezzet'])];
    mockBolumlerBekliyor = true;
    const e = render(<AnaSayfa />);
    await waitFor(() => expect(e.getByTestId('kesfet-iskelet-raflar', { includeHiddenElements: true })).toBeTruthy());
    expect(e.UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(0);
    expect(e.queryByText('Lezzet için')).toBeNull();
    mockBolumlerBekliyor = false;
    e.rerender(<AnaSayfa />);
    await waitFor(() => expect(e.getByText('Lezzet için')).toBeTruthy());
    expect(e.queryByTestId('kesfet-iskelet-raflar', { includeHiddenElements: true })).toBeNull();
  });

  it('#1018 KK2: çevrimdışı bekletilen akış (fetchStatus paused, veri yok) raf iskeletinde beklemez; mevcut ağ satırı', async () => {
    mockAkis.data = undefined;
    mockAkis.isPending = true;
    (mockAkis as { fetchStatus?: string }).fetchStatus = 'paused';
    try {
      const e = render(<AnaSayfa />);
      await waitFor(() => expect(e.getByText('Bağlanamadık')).toBeTruthy());
      expect(e.queryByTestId('kesfet-iskelet-raflar', { includeHiddenElements: true })).toBeNull();
      expect(e.UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(0);
    } finally {
      delete (mockAkis as { fetchStatus?: string }).fetchStatus;
    }
  });
});

describe('Kalan davranışlar', () => {
  it('#291 KK6: aşağı çekip yenileme gezileri de çeker; veri varken hata verirse bir kez "Güncellenemedi"', async () => {
    const e = render(<AnaSayfa />);
    await profil(e);
    const yenile = () => e.UNSAFE_getAllByType(ScrollView)[0].props.refreshControl.props.onRefresh as () => Promise<unknown>;
    mockAkis.refetch.mockClear();
    await act(() => yenile()());
    expect(mockAkis.refetch).toHaveBeenCalledTimes(1);
    mockAkis.refetch.mockResolvedValueOnce({ isError: true, data: [{}] });
    await act(() => yenile()());
    expect(e.getAllByText('Güncellenemedi')).toHaveLength(1);
  });

  it('silindi parametresiyle gelince "Gezi silindi" bildirimi', async () => {
    mockParametre = { bildirim: 'silindi' };
    const e = render(<AnaSayfa />);
    await waitFor(() => expect(e.getByText('Gezi silindi')).toBeTruthy());
  });
});

describe('#1000 Keşfet yükleme iskeleti (ekran düzeyi)', () => {
  const gizli = { includeHiddenElements: true };
  const iskeletParcalari = ['kesfet-iskelet-profil', 'kesfet-iskelet-kartlar', 'kesfet-iskelet-raflar'];
  const iskeletVar = (e: ReturnType<typeof render>) => iskeletParcalari.map((id) => e.queryByTestId(id, gizli) !== null);

  it('KK2: seyahatler gelse de raflar beklenirken iskelet kalır; bütün sorgular bitince tek seferde kalkar, içerik birlikte gelir', async () => {
    mockSeyahatler = undefined;
    mockSeyahatYukleniyor = true;
    mockAkis.data = undefined;
    mockAkis.isLoading = true;
    mockAkis.isPending = true;
    const e = render(<AnaSayfa />);
    await waitFor(() => expect(iskeletVar(e)).toEqual([true, true, true]));
    expect(e.getByTestId('kesfet-kapsayici').props['aria-busy']).toBe(true);
    // Logo, ♥ ve arama alanı beklerken de gerçek.
    expect(e.getByRole('image', { name: 'Tripmate' })).toBeTruthy();
    expect(e.getByTestId('ana-arama-alani')).toBeTruthy();
    // Seyahatler geldi, raflar hâlâ bekleniyor: iskelet bütün parçalarıyla kalır, kart görünmez.
    mockSeyahatler = [sy('Esk', gun(2), gun(4), 'Eskişehir')];
    mockSeyahatYukleniyor = false;
    e.rerender(<AnaSayfa />);
    await act(async () => new Promise((r) => setTimeout(r, 400)));
    expect(iskeletVar(e)).toEqual([true, true, true]);
    expect(e.queryByTestId('seyahat-karti-Esk')).toBeNull();
    expect(e.queryByTestId('ana-profil')).toBeNull();
    // Son sorgu da bitti: aynı çizimde bütün iskelet kalkar, profil, kart ve raflar birlikte gelir.
    mockAkis.data = [gezi('g1', ['lezzet']), gezi('g2', ['lezzet']), gezi('g3', ['lezzet'])];
    mockAkis.isLoading = false;
    mockAkis.isPending = false;
    e.rerender(<AnaSayfa />);
    expect(iskeletVar(e)).toEqual([false, false, false]);
    expect(e.getByTestId('ana-profil')).toBeTruthy();
    expect(e.getByTestId('seyahat-karti-Esk')).toBeTruthy();
    expect(e.getByText('Lezzet için')).toBeTruthy();
    expect(e.getByTestId('kesfet-kapsayici').props['aria-busy']).toBe(false);
  });

  // KK5: jest'te yerleşim yok; yükseklikler render edilmiş stilden (`testYardim/yerlesim`).
  const kaydirmaIcerigi = (e: ReturnType<typeof render>) => {
    return dikeyKaydirmaIcerigi(e.UNSAFE_root);
  };
  const olc = (e: ReturnType<typeof render>, yer: string) => {
    const kok = kaydirmaIcerigi(e);
    const kartYeri = e.getByTestId(yer, gizli);
    const arama = e.getByTestId('ana-arama-alani');
    const aramaY = stilY(kok, arama);
    // Arama alanının altı: altındaki raflar buradan başlar.
    return { kartY: stilY(kok, kartYeri), kartYukseklik: stilYuksekligi(kartYeri), aramaY, aramaAlti: aramaY + stilYuksekligi(arama) };
  };

  it.each([
    ['tek kart (sayfa noktası yok)', () => [sy('Esk', gun(2), gun(4), 'Eskişehir')], 0],
    // Ürün cevabı 4: iskelette noktaların yeri tutulmaz; birden çok kartta içerik 16 pt uzun (yukarıdakiler oynamaz).
    ['birden çok kart (sayfa noktaları)', () => [sy('Bir', gun(3), gun(4)), sy('Iki', gun(20), gun(22))], 16],
  ])('KK5: %s — yukarıdaki öğeler sabit; başlık yeri tutulduğundan arama alanı ve altı yalnız noktalar kadar kayar', async (_ad, liste, noktalar) => {
    mockSeyahatler = undefined;
    mockSeyahatYukleniyor = true;
    const e = render(<AnaSayfa />);
    await waitFor(() => e.getByTestId('kesfet-iskelet-kartlar', gizli));
    const iskelet = olc(e, 'kesfet-iskelet-kartlar');
    // Ürün cevabı 4: kart yeri 214; kart ile arama arası 18 pt (arama alanının üst boşluğu).
    expect(iskelet.kartYukseklik).toBe(KESFET_KART_YERI);
    expect(KESFET_KART_YERI).toBe(214);
    expect(duz(e.getByTestId('ana-arama-alani').props.style).marginTop).toBe(18);
    // Ürün cevabı 1: liste gelmeden (açılış kararı yok) başlığın yerinde tek satırlık blok.
    expect(e.getByTestId('kesfet-iskelet-baslik', gizli)).toBeTruthy();
    mockSeyahatler = liste();
    mockSeyahatYukleniyor = false;
    e.rerender(<AnaSayfa />);
    await profil(e);
    expect(e.queryByTestId('kesfet-iskelet-kartlar', gizli)).toBeNull();
    expect(e.queryByTestId('kesfet-iskelet-baslik', gizli)).toBeNull();
    expect(e.getByTestId('ana-arama-baslik')).toBeTruthy();
    const icerik = olc(e, 'kesfet-kart-icerik');
    expect(icerik).toEqual({ kartY: iskelet.kartY, kartYukseklik: iskelet.kartYukseklik + noktalar, aramaY: iskelet.aramaY + noktalar, aramaAlti: iskelet.aramaAlti + noktalar });
    // İnceleme 2 · 4: sarmalayıcının `minHeight`'ı (214) eşitliği kendiliğinden sağlamasın; kart kaydırıcının kendi yüksekliği
    // de 214 (+ noktalar).
    const sarmalayici = e.getByTestId('kesfet-kart-icerik');
    expect(duz(sarmalayici.props.style).minHeight).toBe(KESFET_KART_YERI);
    const [kaydirici] = hostCocuklar(sarmalayici);
    expect(duzStil(kaydirici).minHeight).toBeUndefined();
    expect(stilYuksekligi(kaydirici)).toBe(KESFET_KART_YERI + noktalar);
  });

  // İnceleme 2 · 6 (Ürün'e soru): raf iskeleti panodaki gibi arkadaş rafını da çizer; arkadaş paylaşımı yoksa o rafın yeri kalkar.
  // Bugünkü davranış belgelenir: yukarıdakiler sabit, aşağıdakiler (kaçamak rafı) iskeletten içeriğe tek bir kez yukarı kayar.
  it('KK5: arkadaş rafı yok — kartlar, arama alanı ve raf başı sabit; kaçamak rafı bir kez (arkadaş rafı kadar) yukarı kayar', async () => {
    mockSeyahatler = [sy('Esk', gun(2), gun(4), 'Eskişehir')];
    mockAkis.data = undefined;
    mockAkis.isLoading = true;
    mockAkis.isPending = true;
    const e = render(<AnaSayfa />);
    await waitFor(() => e.getByTestId('kesfet-iskelet-raflar', gizli));
    const kok = dikeyKaydirmaIcerigi(e.UNSAFE_root);
    const rafIsk = e.getByTestId('kesfet-iskelet-raflar', gizli);
    const [arkadasIsk, kacamakIsk] = hostCocuklar(rafIsk);
    const once = { arama: olc(e, 'kesfet-iskelet-kartlar'), rafY: stilY(kok, rafIsk), kacamakY: stilY(kok, rafIsk) + stilY(rafIsk, kacamakIsk), arkadasBoyu: stilYuksekligi(arkadasIsk) };
    mockAkis.data = [gezi('g1', ['lezzet']), gezi('g2', ['lezzet']), gezi('g3', ['lezzet'])];
    mockAkis.isLoading = false;
    mockAkis.isPending = false;
    e.rerender(<AnaSayfa />);
    await profil(e);
    const kok2 = dikeyKaydirmaIcerigi(e.UNSAFE_root);
    const rafIcerik = e.getByTestId('kesfet-raf-icerik');
    const [kacamak] = hostCocuklar(rafIcerik);
    expect(within(kacamak).getByText('Lezzet için')).toBeTruthy();
    const sonra = { arama: olc(e, 'kesfet-kart-icerik'), rafY: stilY(kok2, rafIcerik), kacamakY: stilY(kok2, rafIcerik) + stilY(rafIcerik, kacamak) };
    expect(sonra.arama).toEqual(once.arama);
    expect(sonra.rafY).toBe(once.rafY);
    // Tek kayma: yaklaşık arkadaş rafı iskeletinin yeri kadar (~220 pt) yukarı.
    const kayma = once.kacamakY - sonra.kacamakY;
    expect(kayma).toBeGreaterThan(200);
    expect(kayma).toBeLessThanOrEqual(once.arkadasBoyu + 1);
  });

  it('KK5 · Ürün cevabı 1: gezisi olmayan — yukarıdaki öğeler sabit, aşağıdakiler en çok bir kez kayar (başlık bloğu kalkınca)', async () => {
    mockSeyahatler = undefined;
    mockSeyahatYukleniyor = true;
    mockAkis.data = undefined;
    mockAkis.isLoading = true;
    mockAkis.isPending = true;
    const e = render(<AnaSayfa />);
    await waitFor(() => e.getByTestId('kesfet-iskelet-kartlar', gizli));
    const olcumler = [olc(e, 'kesfet-iskelet-kartlar')];
    expect(e.getByTestId('kesfet-iskelet-baslik', gizli)).toBeTruthy();
    // Liste iskelet sürerken gezisiz geldi: gezisi olmadığı artık biliniyor, başlık yeri (blok) kalkar.
    mockSeyahatler = [];
    mockSeyahatYukleniyor = false;
    e.rerender(<AnaSayfa />);
    expect(e.queryByTestId('ana-arama-baslik-yeri', gizli)).toBeNull();
    olcumler.push(olc(e, 'kesfet-iskelet-kartlar'));
    // Son sorgu da bitti: içerik.
    mockAkis.data = [];
    mockAkis.isLoading = false;
    mockAkis.isPending = false;
    e.rerender(<AnaSayfa />);
    await profil(e);
    expect(e.queryByTestId('ana-arama-baslik')).toBeNull();
    olcumler.push(olc(e, 'kesfet-kart-icerik'));
    // Yukarıdakiler (kart yeri) hiç oynamaz.
    expect(new Set(olcumler.map((o) => `${o.kartY}/${o.kartYukseklik}/${o.aramaY}`)).size).toBe(1);
    // Aşağıdakiler en çok bir kez kayar (yukarı).
    const altlar = olcumler.map((o) => o.aramaAlti);
    const kaymalar = altlar.slice(1).filter((a, i) => a !== altlar[i]);
    expect(kaymalar.length).toBeLessThanOrEqual(1);
    expect(altlar[altlar.length - 1]).toBeLessThan(altlar[0]);
  });

  it('Ürün cevabı 1: başlık yeri gerçek başlıkla aynı boyda; tek satırlık blok başlık satırında, ekran okuyucuya kapalı', async () => {
    mockSeyahatler = undefined;
    mockSeyahatYukleniyor = true;
    const e = render(<AnaSayfa />);
    await waitFor(() => e.getByTestId('kesfet-iskelet-baslik', gizli));
    const yer = e.getByTestId('ana-arama-baslik-yeri', gizli);
    expect(yer.props['aria-hidden']).toBe(true);
    const bloklar = within(e.getByTestId('kesfet-iskelet-baslik', gizli)).getAllByTestId('iskelet-blok', gizli);
    expect(bloklar).toHaveLength(1);
    // Arama alanının içinde (kart içi yazı yeri rengi; zemin rengi alanın renginde görünmez).
    expect(duz(bloklar[0].props.style)).toMatchObject({ height: 20, borderRadius: 6, backgroundColor: iskelet.ic });
    const yerBoyu = stilYuksekligi(yer);
    mockSeyahatler = [sy('Esk', gun(2), gun(4), 'Eskişehir')];
    mockSeyahatYukleniyor = false;
    e.rerender(<AnaSayfa />);
    await profil(e);
    expect(stilYuksekligi(e.getByTestId('ana-arama-baslik'))).toBe(yerBoyu);
  });

  it('Ürün cevabı 3: bir sorgu 7 sn sürünce kartlar 3 sn\'de çizilir; raflar kendi yerinde iskelet kalır, sonra kendi hata haline geçer', async () => {
    jest.useFakeTimers();
    try {
      mockSeyahatler = [sy('Esk', gun(2), gun(4), 'Eskişehir')];
      mockAkis.data = undefined;
      mockAkis.isLoading = true;
      mockAkis.isPending = true;
      const e = render(<AnaSayfa />);
      // Bekleyen davet okuması (söz) çözülsün; üst sınır süresi ekran açılınca başladı.
      await act(async () => undefined);
      await act(async () => jest.advanceTimersByTime(ISKELET.ustSinir - 1));
      // 2999 ms: hâlâ tek parça iskelet.
      expect(iskeletVar(e)).toEqual([true, true, true]);
      expect(e.queryByTestId('seyahat-karti-Esk')).toBeNull();
      await act(async () => jest.advanceTimersByTime(1));
      // 3000 ms: profil ve kartlar çizildi, raflar (akış hâlâ deniyor) yerinde iskelet; nabız sürer, kapsayıcı meşgul.
      expect(e.getByTestId('seyahat-karti-Esk')).toBeTruthy();
      expect(e.getByTestId('ana-profil')).toBeTruthy();
      expect(e.getByTestId('ana-arama-baslik')).toBeTruthy();
      expect(iskeletVar(e)).toEqual([false, false, true]);
      expect(e.getByTestId('kesfet-kapsayici').props['aria-busy']).toBe(true);
      // Akış 7. sn'ye kadar deniyor: raflar yerinde iskelet.
      await act(async () => jest.advanceTimersByTime(4000));
      expect(iskeletVar(e)).toEqual([false, false, true]);
      // 7. sn: yeniden denemelerden sonra hata: raf iskeleti kalkar, kendi hata hali gelir.
      mockAkis.isLoading = false;
      mockAkis.isPending = false;
      mockAkis.isError = true;
      e.rerender(<AnaSayfa />);
      expect(iskeletVar(e)).toEqual([false, false, false]);
      expect(e.getByText('Bağlanamadık')).toBeTruthy();
      expect(e.getByTestId('kesfet-kapsayici').props['aria-busy']).toBe(false);
    } finally {
      mockAkis.isError = false;
      jest.useRealTimers();
    }
  });
});

describe('#607 KK5 bant varken bildirim', () => {
  it('"Geri al" bandı sürerken gelen bildirim kaybolmaz, bant kalkınca görünür', async () => {
    mockDavetBekleyen = { id: 'd1' };
    const e = render(<AnaSayfa />);
    await profil(e);
    expect(e.getByTestId('geri-al-bandi')).toBeTruthy();
    act(() => mockDavetBildir('Davet geri çevrilemedi, tekrar dene.'));
    expect(e.queryByText('Davet geri çevrilemedi, tekrar dene.')).toBeNull();
    mockDavetBekleyen = null;
    e.rerender(<AnaSayfa />);
    expect(e.queryByTestId('geri-al-bandi')).toBeNull();
    await waitFor(() => expect(e.getByText('Davet geri çevrilemedi, tekrar dene.')).toBeTruthy());
  });
});
