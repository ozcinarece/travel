// #681 (kanvas `HazirGezi_v7_Plan` · `HazirGezi_v7_Yazi`): KK1 ilk "+" hangi seyahate eklediğini söyler ("Değiştir" → taşıma),
// KK2 kapak atfı başlık bloğunun son satırı, KK3 Yazı sekmesindeki mekan Plan satırı. Veri kancaları taklit; ekran gerçek.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { GeziKarti } from '@/components/icerik/GeziKarti';
import { Logo } from '@/components/ui/Logo';
import { InceEkle } from '@/components/ortak/YerSatiri';
import { hazirGeziKapagi, type SehirKapagi } from '@/features/icerik/sehirKapaklari';
import type { Gezi } from '@/lib/tipler';
import { t } from '@/i18n';
import { anaV5 } from '@/theme';

import GeziEkrani from '../../../app/gezi/[slug]';

const mockGezinme = { getState: jest.fn((): unknown => undefined), dispatch: jest.fn() };
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({
  // #809 KK+2: hazır gezi ekranı yığını okur ("Hazır gezilere bak").
  useNavigation: () => mockGezinme,
  useRoute: () => ({ key: 'gezi', name: 'gezi/[slug]' }),
  router: { navigate: jest.fn(), push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => ({ slug: 'eskisehirde-bir-gun' }),
}));
// #1050: şehir kapakları (kartların da okuduğu liste); testte değiştirilebilir.
let mockSehirKapaklari: { data?: unknown[] } = { data: [] };
jest.mock('@/features/icerik/sehirKapaklari', () => ({
  ...jest.requireActual<object>('@/features/icerik/sehirKapaklari'),
  useSehirKapaklari: () => mockSehirKapaklari,
}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } }, hazir: true, hesapli: true }) }));

type M = { id: string; place_id: string; default_minutes: number };
let mockListe: Record<string, M[]> = {};
let mockSayac = 0;
const mockEkle = jest.fn(async (y: { seyahatId: string; place_id: string }) => {
  const l = (mockListe[y.seyahatId] ??= []);
  if (l.some((m) => m.place_id === y.place_id)) return { yeni: false };
  l.push({ id: `m${++mockSayac}`, place_id: y.place_id, default_minutes: 45 });
  return { yeni: true };
});
const mockSil = jest.fn(async (id: string) => {
  for (const k of Object.keys(mockListe)) mockListe[k] = mockListe[k].filter((m) => m.id !== id);
});
// Liste önbelleği ekleme sonrası henüz yenilenmemiş gibi (`bayat`): taşıma eski satırı taze okumalı.
const mockOnbellek = { bayat: false };
const mockYenile = jest.fn(async (_seyahatId: string) => undefined);
const mockIdBul = jest.fn(async (seyahatId: string, placeId: string) => mockListe[seyahatId]?.find((m) => m.place_id === placeId)?.id ?? null);
jest.mock('@/features/mekanlar/sorgular', () => ({
  mekanIdBul: (a: string, b: string) => mockIdBul(a, b),
  useMekanlar: (id?: string) => ({ data: id ? (mockOnbellek.bayat ? [] : [...(mockListe[id] ?? [])]) : undefined }),
  useMekanlariYenile: () => mockYenile,
  useMekanSil: () => ({ mutate: (id: string) => void mockSil(id), mutateAsync: mockSil, isPending: false }),
  useMekanGuncelle: () => ({ mutate: jest.fn() }),
}));
jest.mock('@/features/gunler/sorgular', () => ({ useGunler: () => ({ data: [] }), useDuraklar: () => ({ data: [] }) }));
const SEYAHATLER = [
  { id: 't1', name: 'Eskişehir Gezisi', city_label: 'Eskişehir', start_date: null, end_date: null, tz: 'Europe/Istanbul', members: [], places: [] },
  { id: 't2', name: 'Hafta sonu', city_label: 'Eskişehir', start_date: null, end_date: null, tz: 'Europe/Istanbul', members: [], places: [] },
];
// #759 KK7: liste yüklenmemiş ya da tek seyahat durumları için değiştirilebilir.
const mockSeyahatler: { data: typeof SEYAHATLER | undefined } = { data: SEYAHATLER };
jest.mock('@/features/seyahatler/sorgular', () => ({ useSeyahatler: () => mockSeyahatler }));
jest.mock('@/features/icerik/yerEkle', () => ({
  hedefSeyahatler: (l: unknown[] | undefined) => l ?? [],
  useYereEkle: () => ({ mutateAsync: mockEkle }),
  varsayilanHedef: (l: unknown[]) => l[0] ?? null,
}));
let mockGezi: Record<string, unknown> = {};
const geziKur = (ek: Record<string, unknown> = {}) => ({
  id: 'gz1',
  slug: 'eskisehirde-bir-gun',
  baslik: 'Eskişehir’de bir gün',
  ozet: null,
  yazi_md: 'Atlıhan.\n\n::mekan[p1]',
  yazar_ad: 'Editör',
  kapak_url: null,
  gun_sayisi: 1,
  mekan_sayisi: 2,
  amaclar: [],
  created_at: '2026-10-14T17:00:00Z',
  sehirler: { ad: 'Eskişehir', slug: 'eskisehir', kapak_url: null },
  gezi_gunleri: [
    {
      id: 'G1',
      sira: 1,
      baslik: 'Odunpazarı',
      gezi_duraklari: [
        { id: 'd1', sira: 1, place_id: 'p1', ad: 'Atlıhan', kategori: 'museum', sure_dk: 45, lat: 39.7, lng: 30.5 },
        { id: 'd2', sira: 2, place_id: 'p2', ad: 'Kurşunlu', kategori: 'museum', sure_dk: 30, lat: 39.71, lng: 30.51 },
      ],
    },
  ],
  ...ek,
});
type MockDurak = { id: string; ad: string };
jest.mock('@/components/icerik/GeziPlani', () => {
  const { Pressable, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    GeziPlani: ({ gezi, listede, onDurakEkle }: { gezi: { gezi_gunleri: { gezi_duraklari: MockDurak[] }[] }; listede: (d: MockDurak) => boolean; onDurakEkle: (d: MockDurak) => void }) => (
      <View>
        {gezi.gezi_gunleri[0].gezi_duraklari.map((d) => (
          <Pressable key={d.id} accessibilityLabel={`plan-${d.ad}`} accessibilityState={{ selected: listede(d) }} onPress={() => onDurakEkle(d)} />
        ))}
      </View>
    ),
  };
});
// Seyahatime al çekmecesi: yalnız aldığı bağlam ve seçicideki seçim (çekmecenin kendisi geziAl.test.tsx'te).
const mockAlProps: { son: { seciciAcik?: boolean; ilkHedefId?: string | null; onSeyahatSec?: (id: string) => void } | null } = { son: null };
jest.mock('@/components/icerik/GeziAl', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    GeziAl: (p: { acik?: boolean; seciciAcik?: boolean; ilkHedefId?: string | null; onSeyahatSec?: (id: string) => void }) => {
      mockAlProps.son = p;
      // #921: kapanış hareketi için kapanırken çizili kalır (`acik` false); gerçek Modal o zaman görünmez.
      return p.acik === false ? null : <View testID="gezi-al" />;
    },
  };
});
jest.mock('@/components/icerik/HazirGeziHaritasi', () => ({ HazirGeziHaritasi: () => null, KalpDugmesi: () => null }));
jest.mock('@/features/icerik/sorgular', () => ({
  useGezi: () => ({ data: mockGezi, isPending: false, isError: false }),
  useGeziAlinma: () => ({ data: 0 }),
  cozumSebebi: () => null,
  olayYaz: () => undefined,
}));
jest.mock('@/features/icerik/fotolar', () => ({
  ...jest.requireActual<object>('@/features/icerik/fotolar'),
  useIcerikCanli: () => ({ data: new Map([['d1', { place_id: 'p1', foto_uri: null }], ['d2', { place_id: 'p2', foto_uri: null }]]) }),
}));
jest.mock('@/features/icerik/mekanBilgileri', () => ({
  useIcerikMekanlari: () => ({ mekan: (id: string) => (id === 'p1' ? { ad: 'Atlıhan', kategori: 'museum', lat: 39.7, lng: 30.5 } : id === 'p2' ? { ad: 'Kurşunlu', kategori: 'museum', lat: 39.71, lng: 30.51 } : undefined), foto: () => null }),
}));
jest.mock('@/components/icerik/MdYazi', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    MdYazi: ({ mekanKarti }: { mekanKarti: (id: string) => unknown }) => (
      <View>
        {mekanKarti('p1') as never}
        {mekanKarti('p2') as never}
      </View>
    ),
  };
});
jest.mock('@/components/mekan/MekanPaneli', () => ({ MekanPaneli: () => null }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));

// Sahte zamanlayıcıyla da çalışsın: yalnız bekleyen sözler (mutasyon) çözülür.
const bekle = async () => {
  for (let i = 0; i < 5; i++) await act(async () => {});
};

beforeEach(() => {
  mockListe = { t1: [], t2: [] };
  mockSayac = 0;
  mockEkle.mockClear();
  mockSil.mockClear();
  mockIdBul.mockClear();
  mockYenile.mockClear();
  mockOnbellek.bayat = false;
  mockAlProps.son = null;
  mockSeyahatler.data = SEYAHATLER;
  mockGezi = geziKur();
  mockSehirKapaklari = { data: [] };
});
afterEach(() => {
  jest.useRealTimers();
});

describe('#681 KK1: ilk "+" nereye ekledi', () => {
  it('ilk "+"da "{seyahat} gezine eklendi" bandı ve "Değiştir"; 5 sn sonra kalkar; sonraki "+"larda çıkmaz', async () => {
    jest.useFakeTimers();
    render(<GeziEkrani />);
    fireEvent.press(screen.getByLabelText('plan-Atlıhan'));
    await bekle();
    expect(mockEkle).toHaveBeenCalledWith(expect.objectContaining({ seyahatId: 't1', place_id: 'p1' }));
    const bant = within(screen.getByTestId('geri-al-bandi'));
    // Önerilen ad "Eskişehir Gezisi": "gezisi" tekrar etmez.
    expect(bant.getByText('Eskişehir gezine eklendi')).toBeTruthy();
    expect(bant.getByRole('button', { name: t('gezi.v7.degistir') })).toBeTruthy();
    act(() => jest.advanceTimersByTime(4999));
    expect(screen.getByTestId('geri-al-bandi')).toBeTruthy();
    act(() => jest.advanceTimersByTime(1));
    expect(screen.queryByTestId('geri-al-bandi')).toBeNull();
    fireEvent.press(screen.getByLabelText('plan-Kurşunlu'));
    await bekle();
    expect(mockEkle).toHaveBeenCalledTimes(2);
    expect(screen.queryByTestId('geri-al-bandi')).toBeNull();
  });

  it('"Değiştir" çekmeceyi seçici açık açar; başka seyahat seçilince yer oraya eklenir, eskisinden silinir', async () => {
    render(<GeziEkrani />);
    fireEvent.press(screen.getByLabelText('plan-Atlıhan'));
    await bekle();
    const eskiId = mockListe.t1[0].id;
    fireEvent.press(within(screen.getByTestId('geri-al-bandi')).getByRole('button', { name: t('gezi.v7.degistir') }));
    expect(screen.getByTestId('gezi-al')).toBeTruthy();
    expect(mockAlProps.son).toEqual(expect.objectContaining({ seciciAcik: true, ilkHedefId: 't1' }));
    await act(async () => mockAlProps.son!.onSeyahatSec!('t2'));
    await bekle();
    expect(mockEkle).toHaveBeenLastCalledWith(expect.objectContaining({ seyahatId: 't2', place_id: 'p1' }));
    expect(mockSil).toHaveBeenCalledWith(eskiId);
    // İnceleme 4: silme kancası sayfanın o anki seyahatine bağlı; eski seyahatin listesi ayrıca, açıkça yenilenir.
    expect(mockYenile).toHaveBeenCalledWith('t1');
    expect(mockListe.t1).toHaveLength(0);
    expect(mockListe.t2.map((m) => m.place_id)).toEqual(['p1']);
    expect(screen.queryByTestId('gezi-al')).toBeNull();
    // Taşınınca yeni seyahatle bir kez daha söylenir; sayfadaki "+ / ✓" artık o seyahate göre.
    expect(within(screen.getByTestId('geri-al-bandi')).getByText('Hafta sonu gezine eklendi')).toBeTruthy();
    expect(screen.getByLabelText('plan-Atlıhan').props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
  });

  it('liste önbelleği daha yenilenmediyse eski satır taze okunur ve silinir (yer iki seyahatte kalmaz)', async () => {
    mockOnbellek.bayat = true;
    render(<GeziEkrani />);
    fireEvent.press(screen.getByLabelText('plan-Atlıhan'));
    await bekle();
    const eskiId = mockListe.t1[0].id;
    fireEvent.press(within(screen.getByTestId('geri-al-bandi')).getByRole('button', { name: t('gezi.v7.degistir') }));
    await act(async () => mockAlProps.son!.onSeyahatSec!('t2'));
    await bekle();
    expect(mockIdBul).toHaveBeenCalledWith('t1', 'p1');
    expect(mockSil).toHaveBeenCalledWith(eskiId);
    expect(mockListe.t1).toHaveLength(0);
  });

  it('silme düşerse "eskisinden çıkarılamadı" ve Tekrar dene; tekrar eklemeyi yinelemez, yalnız siler', async () => {
    render(<GeziEkrani />);
    fireEvent.press(screen.getByLabelText('plan-Atlıhan'));
    await bekle();
    fireEvent.press(within(screen.getByTestId('geri-al-bandi')).getByRole('button', { name: t('gezi.v7.degistir') }));
    mockSil.mockRejectedValueOnce(new Error('silinemedi'));
    await act(async () => mockAlProps.son!.onSeyahatSec!('t2'));
    await bekle();
    expect(screen.getByText('Atlıhan Hafta sonu gezine eklendi ama eskisinden çıkarılamadı.')).toBeTruthy();
    expect(screen.queryByTestId('geri-al-bandi')).toBeNull();
    fireEvent.press(screen.getByText(t('ekleme.tekrarDene')));
    await bekle();
    expect(mockListe.t1).toHaveLength(0);
    expect(mockListe.t2.map((m) => m.place_id)).toEqual(['p1']);
    expect(screen.queryByText(/eskisinden çıkarılamadı/)).toBeNull();
  });

  it('aynı seyahat seçilirse hiçbir şey yazılmaz; "Seyahatime al" düğmesi seçici kapalı açar', async () => {
    render(<GeziEkrani />);
    fireEvent.press(screen.getByLabelText('plan-Atlıhan'));
    await bekle();
    fireEvent.press(within(screen.getByTestId('geri-al-bandi')).getByRole('button', { name: t('gezi.v7.degistir') }));
    await act(async () => mockAlProps.son!.onSeyahatSec!('t1'));
    expect(mockEkle).toHaveBeenCalledTimes(1);
    expect(mockSil).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText(t('gezi.al')));
    expect(mockAlProps.son).toEqual(expect.objectContaining({ seciciAcik: false, onSeyahatSec: undefined }));
  });
});

// #403 (#399 KK-ek2): `hedefeEkle` kilidi — istek sürerken art arda ikinci dokunuş ikinci ekleme isteği göndermez.
describe('#403 hedefeEkle kilidi', () => {
  it('art arda iki dokunuşta tek ekleme isteği gider; istek bitince yeni dokunuş yine gider', async () => {
    let coz: (v: { yeni: boolean }) => void = () => undefined;
    mockEkle.mockImplementationOnce(() => new Promise((r) => (coz = r)));
    render(<GeziEkrani />);
    const arti = screen.getByLabelText('plan-Atlıhan');
    fireEvent.press(arti);
    fireEvent.press(arti);
    expect(mockEkle).toHaveBeenCalledTimes(1);
    await act(async () => coz({ yeni: false }));
    fireEvent.press(screen.getByLabelText('plan-Kurşunlu'));
    await bekle();
    expect(mockEkle).toHaveBeenCalledTimes(2);
  });
});

describe('#681 KK2: kapak atfı satırı', () => {
  it('kaynak yoksa ("Foto: Tripmate") dokunulmaz ve alt çizgi yok', () => {
    mockGezi = geziKur({ kapak_url: 'https://foto.test/k.jpg', kapak_atif: { yazar: 'Tripmate' } });
    render(<GeziEkrani />);
    const satir = screen.getByTestId('kapak-atif-satiri');
    expect(within(satir).getByText(t('kapak.atifTripmate'))).toBeTruthy();
    expect(StyleSheet.flatten(within(satir).getByTestId('kapak-atif-satir-kap').props.style).borderBottomWidth).toBeUndefined();
  });

  it('kapak fotoğrafı yoksa satır yok', () => {
    render(<GeziEkrani />);
    expect(screen.queryByTestId('kapak-atif-satiri')).toBeNull();
    expect(screen.queryByTestId('kapak-atfi')).toBeNull();
  });

  it('kapak varsa başlık bloğunun son satırı: "Foto: {yazar} · {lisans}", kutu yok; dokununca "Fotoğraf hakkında"', () => {
    mockGezi = geziKur({ kapak_url: 'https://foto.test/k.jpg', kapak_atif: { yazar: 'Ali Veli', lisans: 'CC BY-SA 4.0', kaynak_url: 'https://commons.wikimedia.org/wiki/File:K.jpg' } });
    render(<GeziEkrani />);
    const satir = screen.getByTestId('kapak-atif-satiri');
    expect(within(satir).getByText('Foto: Ali Veli')).toBeTruthy();
    expect(within(satir).getByText(' · CC BY-SA')).toBeTruthy();
    // Eski koyu kutu (`kapak-atfi`) yok.
    expect(screen.queryByTestId('kapak-atfi')).toBeNull();
    // İnceleme 1: alt çizgi kabın alt kenarı (#C3C9D6, iki platformda aynı); metin süsü yok.
    const yazi = within(satir).getByText('Foto: Ali Veli');
    expect(StyleSheet.flatten(within(satir).getByTestId('kapak-atif-satir-kap').props.style)).toEqual(expect.objectContaining({ borderBottomWidth: 1, borderBottomColor: anaV5.inceKenar, paddingBottom: 2 }));
    expect(StyleSheet.flatten(yazi.props.style).textDecorationLine).toBeUndefined();
    fireEvent.press(satir);
    expect(screen.getByText(t('kapak.pencereBaslik'))).toBeTruthy();
  });
});

/** Ağaçtaki fotoğrafların adresleri (Foto → expo-image `source`). */
const fotoAdresleri = (kok: { root: { findAll: (f: (n: { props: object }) => boolean) => { props: object }[] } }): string[] => [
  ...new Set(kok.root.findAll((n) => typeof (n.props as { source?: { uri?: unknown } }).source?.uri === 'string').map((n) => (n.props as { source: { uri: string } }).source.uri)),
];

describe('#1050 KK1 · KK2: sayfa kapağı kartla aynı yardımcıdan', () => {
  // Bolu gibi: rehberi taslakta, gömülü şehir satırı gelmez (yalnız yayındaki şehir gömülür); kapağı `sehir_kapaklari()`nden.
  const BOLU: SehirKapagi = {
    id: 's-bolu',
    ad: 'Bolu',
    slug: 'bolu',
    lat: 40.735,
    lng: 31.607,
    kapak_url: 'https://ornek.test/bolu.jpg',
    kapak_atif: { yazar: 'Ayşe Yılmaz', lisans: 'CC BY-SA 4.0', kaynak_url: 'https://commons.wikimedia.org/wiki/File:Bolu.jpg' },
  };
  const boluGezisi = () => geziKur({ sehir_id: 's-bolu', kapak_url: null, kapak_atif: null, sehirler: null });

  it('taslak şehirdeki kapaksız gezide kart ve sayfa aynı fotoğrafı gösterir (şehir kapağı)', () => {
    mockGezi = boluGezisi();
    mockSehirKapaklari = { data: [BOLU] };
    const sayfa = render(<GeziEkrani />);
    const sayfaAdresleri = fotoAdresleri(sayfa);
    sayfa.unmount();
    const kart = render(<GeziKarti gezi={mockGezi as unknown as Gezi} onPress={() => undefined} sehirKapaklari={[BOLU]} />);
    const kartAdresleri = fotoAdresleri(kart);
    expect(kartAdresleri).toEqual([BOLU.kapak_url]);
    // Sayfadaki tek fotoğraf kapak (64 px kare): kartınkiyle aynı.
    expect(sayfaAdresleri).toEqual(kartAdresleri);
    expect(hazirGeziKapagi(mockGezi as unknown as Gezi, [BOLU])?.url).toBe(BOLU.kapak_url);
  });

  it('şehir kapağı gösterilince atıf satırı o kapağın yazarını ve lisansını yazar', () => {
    mockGezi = boluGezisi();
    mockSehirKapaklari = { data: [BOLU] };
    render(<GeziEkrani />);
    const satir = screen.getByTestId('kapak-atif-satiri');
    expect(within(satir).getByText('Foto: Ayşe Yılmaz')).toBeTruthy();
    expect(within(satir).getByText(' · CC BY-SA')).toBeTruthy();
  });

  it('gezinin kendi kapağı şehirden önce (atıf da onun); liste yokken ve şehir kapaksızken amaç kapağı, atıf yok', () => {
    mockGezi = geziKur({ sehir_id: 's-bolu', kapak_url: 'https://ornek.test/gezi.jpg', kapak_atif: { yazar: 'Tripmate' }, sehirler: null });
    mockSehirKapaklari = { data: [BOLU] };
    const kendi = render(<GeziEkrani />);
    expect(fotoAdresleri(kendi)).toContain('https://ornek.test/gezi.jpg');
    expect(fotoAdresleri(kendi)).not.toContain(BOLU.kapak_url);
    expect(within(screen.getByTestId('kapak-atif-satiri')).getByText(t('kapak.atifTripmate'))).toBeTruthy();
    kendi.unmount();

    mockGezi = boluGezisi();
    mockSehirKapaklari = { data: undefined };
    const bos = render(<GeziEkrani />);
    expect(fotoAdresleri(bos)).not.toContain(BOLU.kapak_url);
    expect(screen.queryByTestId('kapak-atif-satiri')).toBeNull();
  });
});

describe('#681 KK3: Yazı sekmesinde mekan Plan satırı', () => {
  it('satırda Plan\'daki ince "+" ya da ✓; "+" seyahate ekler, satırın eylemi de var', async () => {
    mockListe.t1 = [{ id: 'mx', place_id: 'p1', default_minutes: 45 }];
    render(<GeziEkrani />);
    fireEvent.press(screen.getByText(t('gezi.sekmeYazi')));
    const satirlar = screen.getAllByTestId('gezi-yazi-mekan');
    expect(satirlar).toHaveLength(2);
    const dugmeler = screen.UNSAFE_getAllByType(InceEkle);
    expect(dugmeler.map((d) => d.props.listede)).toEqual([true, false]);
    expect(within(satirlar[0]).getByText('Atlıhan')).toBeTruthy();
    expect(within(satirlar[1]).getByText('Kurşunlu')).toBeTruthy();
    expect(satirlar[1].props.accessibilityActions).toEqual([{ name: 'ekle', label: t('ilOneri.eylemEkle') }]);
    expect(satirlar[0].props.accessibilityActions).toEqual([{ name: 'ekle', label: t('ilOneri.eylemCikar') }]);
    fireEvent.press(within(satirlar[1]).getByLabelText(t('ui.ekle.ekle')));
    await bekle();
    expect(mockEkle).toHaveBeenCalledWith(expect.objectContaining({ seyahatId: 't1', place_id: 'p2' }));
  });
});

describe('#759 KK7: "Değiştir" yalnız taşınacak başka seyahat varken', () => {
  it('tek seyahatli kullanıcıda bant yalnız "{seyahat} gezine eklendi" der, düğme yok', async () => {
    mockSeyahatler.data = [SEYAHATLER[0]];
    render(<GeziEkrani />);
    fireEvent.press(screen.getByLabelText('plan-Atlıhan'));
    await bekle();
    const bant = within(screen.getByTestId('geri-al-bandi'));
    expect(bant.getByText('Eskişehir gezine eklendi')).toBeTruthy();
    expect(bant.queryByRole('button')).toBeNull();
  });
});

describe('#325 KK4: yazar satırındaki logo süs', () => {
  it('logo ekran okuyucudan gizli, satır tek öğe ve "Tripmate" ayrıca okunmaz', () => {
    render(<GeziEkrani />);
    fireEvent.press(screen.getByText(t('gezi.sekmeYazi')));
    const satir = screen.getByTestId('gezi-yazar-satiri');
    expect(satir.props.accessible).toBe(true);
    expect(within(satir).queryByLabelText(t('marka.ad'))).toBeNull();
    expect(within(satir).UNSAFE_getByType(Logo).props.gizli).toBe(true);
  });
});
