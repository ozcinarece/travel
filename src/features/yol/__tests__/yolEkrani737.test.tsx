// #737 Parça 2 (Ürün değişiklik istekleri): "Nasıl gidelim?" ekranı.
// 1) Kalkış yokken ekran boş kalmaz: çip "Nereden? → {şehir}" der ve seçiciyi açar; gezinin kendi şehri seçilirse seçici kapanmaz,
//    içinde uyarı çıkar. 3) KK9: kart çerçevesi yalnız tek lider varken; turuncu düğme değişmez. 4) KK8: "Oy ver" ayrı erişilebilir
//    düğme. Küçük: "…gidiyoruz" çift gönderilmez.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import YolEkrani from '@/app/seyahat/[id]/yol';
import type { YolCifti } from '@/features/yonetim/yolFiyat';
import { t } from '@/i18n';

import type { Kalkis, YolOyu } from '../hesap';

const ESKISEHIR_ID = 'ChIJ-eskisehir-737';
const istanbul: Kalkis = { place_id: 'ChIJ-istanbul-737', ad: 'İstanbul' };

const mockD = {
  ev: { evSehri: null as Kalkis | null, yuklendi: true, kaydet: jest.fn() },
  oylar: [] as YolOyu[],
  mesajMutate: jest.fn(),
  oyMutate: jest.fn(),
};

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({ router: { back: jest.fn(), navigate: jest.fn(), push: jest.fn(), canGoBack: () => true } }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } } }) }));
jest.mock('@/lib/baglanti', () => ({ useCevrimdisi: () => false }));
jest.mock('@/features/seyahatler/baglam', () => ({ useSeyahatId: () => 'T1' }));
jest.mock('@/features/seyahatler/sorgular', () => ({
  useSeyahat: () => ({
    isPending: false,
    isError: false,
    data: { id: 'T1', city_label: 'Eskişehir, Türkiye', city_place_id: 'ChIJ-eskisehir-737', tz: 'Europe/Istanbul' },
  }),
}));
jest.mock('@/features/mekanlar/sorgular', () => ({
  useUyeler: () => ({
    isPending: false,
    isError: false,
    data: [
      { trip_id: 'T1', user_id: 'ben', display_name: 'Ece', guest: false, role: 'owner', joined_at: '2026-11-01' },
      { trip_id: 'T1', user_id: 'u2', display_name: 'Umut', guest: false, role: 'member', joined_at: '2026-11-01' },
      { trip_id: 'T1', user_id: 'u3', display_name: 'Deniz', guest: false, role: 'member', joined_at: '2026-11-01' },
    ],
  }),
}));
jest.mock('@/components/ui/AltPencere', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    AltPencere: ({ acik, onKapat, kapatEtiketi, children }: { acik: boolean; onKapat: () => void; kapatEtiketi: string; children: ReactNode }) =>
      acik ? (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel={kapatEtiketi} onPress={onKapat}>
            <Text>x</Text>
          </Pressable>
          {children}
        </>
      ) : null,
  };
});
jest.mock('@/components/yerler/GoogleAtfi', () => ({ GoogleAtfi: () => null }));
jest.mock('@/features/yerler/api', () => ({
  yeniOturumJetonu: () => 'jeton',
  placesHatasi: (_e: unknown, v: string) => v,
  useSehirOnerileri: (girdi: string) => ({
    isFetching: false,
    isError: false,
    error: null,
    data: girdi
      ? [
          { place_id: 'ChIJ-eskisehir-737', ana: 'Eskişehir', ikincil: 'Türkiye' },
          { place_id: 'ChIJ-istanbul-737', ana: 'İstanbul', ikincil: 'Türkiye' },
        ]
      : undefined,
  }),
}));

jest.mock('@/features/yol/sorgular', () => {
  const gercek = jest.requireActual<typeof import('@/features/yol/sorgular')>('@/features/yol/sorgular');
  const sorgu = <T,>(data: T) => ({ data, isPending: false, isError: false, error: null, dataUpdatedAt: 1, refetch: jest.fn() });
  const cift: YolCifti = {
    id: 'c1',
    ad_a: 'Eskişehir',
    ad_b: 'İstanbul',
    kopru_otoyol_kurus: 90000,
    tren_min_kurus: 50000,
    tren_max_kurus: 60000,
    tren_dakika: 205,
    tren_alt: null,
    otobus_min_kurus: 40000,
    otobus_max_kurus: 50000,
    otobus_dakika: 300,
    otobus_alt: null,
    ucak_min_kurus: null,
    ucak_max_kurus: null,
    ucak_dakika: null,
    ucak_alt: null,
    guncellendi: '2026-11-20',
  } as YolCifti;
  return {
    yolHazirMi: gercek.yolHazirMi,
    useEvSehri: () => mockD.ev,
    useYolAyarlari: () => sorgu({ benzin_kurus: 5500, tuketim_l_100km: 7, guncellendi: '2026-11-29' }),
    useYolCiftleri: () => sorgu([cift]),
    useYolMesafesi: (seyahatId: string | undefined, kalkis: string | undefined) =>
      seyahatId && kalkis ? sorgu({ yol: { metre: 330000, saniye: 12600 } }) : { ...sorgu(undefined), isPending: true },
    useYolOylari: () => sorgu(mockD.oylar),
    useYolCanli: () => undefined,
    useYolOyVer: () => ({ mutate: mockD.oyMutate, isPending: false }),
    useYolMesaji: () => ({ mutate: mockD.mesajMutate, isPending: false }),
    useTaslakEkle: () => ({ mutate: jest.fn(), isPending: false }),
  };
});

const oy = (user_id: string, secenek: YolOyu['secenek'], dk = 0): YolOyu => ({ user_id, secenek, updated_at: `2026-11-30T10:0${dk}:00Z` });
const seciciBasligi = () => screen.queryByText(t('yol.kalkis.baslik'));
const cerceveli = (tur: string) => StyleSheet.flatten(screen.getByTestId(`yol-kart-${tur}`).props.style).borderWidth === 2;
const nereden = () => t('yol.rota', { kalkis: t('yol.nereden'), varis: 'Eskişehir' });
const kartlar = ['araba', 'tren', 'otobus'];

beforeEach(() => {
  mockD.ev = { evSehri: null, yuklendi: true, kaydet: jest.fn() };
  mockD.oylar = [];
  mockD.mesajMutate.mockReset();
  mockD.oyMutate.mockReset();
});

describe('1) kalkış yokken', () => {
  it('seçici seçimsiz kapanınca çip "Nereden?" der ve dokununca seçiciyi yeniden açar', () => {
    render(<YolEkrani />);
    expect(seciciBasligi()).not.toBeNull();
    fireEvent.press(screen.getByLabelText(t('yol.kalkis.kapat')));
    expect(seciciBasligi()).toBeNull();
    fireEvent.press(screen.getByText(nereden()));
    expect(seciciBasligi()).not.toBeNull();
  });

  it('gezinin şehri seçilirse seçici açık kalır, içinde uyarı çıkar; başka şehirle kartlar gelir', () => {
    render(<YolEkrani />);
    fireEvent.changeText(screen.getByLabelText(t('yol.kalkis.ara')), 'şe');
    fireEvent.press(screen.getByText('Eskişehir'));
    expect(seciciBasligi()).not.toBeNull();
    expect(screen.getByText(t('yol.kalkis.ayniSehir'))).toBeTruthy();
    expect(mockD.ev.kaydet).not.toHaveBeenCalled();
    expect(screen.queryByTestId('yol-kart-araba')).toBeNull();

    fireEvent.changeText(screen.getByLabelText(t('yol.kalkis.ara')), 'ist');
    fireEvent.press(screen.getByText('İstanbul'));
    expect(seciciBasligi()).toBeNull();
    expect(mockD.ev.kaydet).toHaveBeenCalledWith(istanbul);
    expect(screen.getByText(t('yol.rota', { kalkis: 'İstanbul', varis: 'Eskişehir' }))).toBeTruthy();
    expect(screen.getByTestId('yol-kart-araba')).toBeTruthy();
  });

  it('kapatınca uyarı silinir', () => {
    render(<YolEkrani />);
    fireEvent.changeText(screen.getByLabelText(t('yol.kalkis.ara')), 'şe');
    fireEvent.press(screen.getByText('Eskişehir'));
    fireEvent.press(screen.getByLabelText(t('yol.kalkis.kapat')));
    fireEvent.press(screen.getByText(nereden()));
    expect(screen.queryByText(t('yol.kalkis.ayniSehir'))).toBeNull();
  });

  it('ev şehri gezinin şehriyse geçerli kalkış sayılmaz: seçici açılır, çip "Nereden?"', () => {
    mockD.ev.evSehri = { place_id: ESKISEHIR_ID, ad: 'Eskişehir' };
    render(<YolEkrani />);
    expect(seciciBasligi()).not.toBeNull();
    expect(screen.getByText(nereden())).toBeTruthy();
  });
});

describe('3) KK9 çerçeve yalnız tek liderde', () => {
  beforeEach(() => {
    mockD.ev.evSehri = istanbul;
  });

  it('oy yokken hiçbir kart çerçeveli değil; düğme ilk kartı söyler', () => {
    render(<YolEkrani />);
    for (const k of kartlar) expect(cerceveli(k)).toBe(false);
    expect(screen.getByText(t('yol.devam.araba'))).toBeTruthy();
  });

  it('eşitlikte çerçeve yok; düğme benim oyumu söyler', () => {
    mockD.oylar = [oy('u2', 'araba', 1), oy('ben', 'tren', 2)];
    render(<YolEkrani />);
    for (const k of kartlar) expect(cerceveli(k)).toBe(false);
    expect(screen.getByText(t('yol.devam.tren'))).toBeTruthy();
  });

  it('eşitlikte dokunulan (seçili) kart düğmeye geçer, çerçeve yine yok', () => {
    mockD.oylar = [oy('u2', 'araba', 1), oy('ben', 'tren', 2)];
    render(<YolEkrani />);
    fireEvent.press(screen.getByTestId('yol-kart-otobus'));
    for (const k of kartlar) expect(cerceveli(k)).toBe(false);
    expect(screen.getByText(t('yol.devam.otobus'))).toBeTruthy();
  });

  it('tek lider varsa yalnız o kart çerçeveli ve düğme onu söyler', () => {
    mockD.oylar = [oy('u2', 'tren', 1), oy('u3', 'tren', 2), oy('ben', 'araba', 3)];
    render(<YolEkrani />);
    expect(cerceveli('tren')).toBe(true);
    expect(cerceveli('araba')).toBe(false);
    expect(cerceveli('otobus')).toBe(false);
    expect(screen.getByText(t('yol.devam.tren'))).toBeTruthy();
  });
});

describe('4) KK8 erişilebilirlik', () => {
  it('kart sarmalayıcısı tek düğme değil; bilgi kısmı ve "Oy ver" ayrı düğmeler, seçim korunur', () => {
    mockD.ev.evSehri = istanbul;
    render(<YolEkrani />);
    const kart = screen.getByTestId('yol-kart-tren');
    expect(kart.props.accessible).toBe(false);
    const dugmeler = within(kart).getAllByRole('button');
    expect(dugmeler).toHaveLength(2);
    const oyVer = within(kart).getByLabelText(`${t('yol.oyVer')}: ${t('yol.ad.tren')}`);
    // Ekran okuyucunun "etkinleştir" eylemi kartı seçer (dokunmayla aynı).
    fireEvent(dugmeler[0], 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
    expect(screen.getByText(t('yol.devam.tren'))).toBeTruthy();
    fireEvent.press(oyVer);
    expect(mockD.oyMutate).toHaveBeenCalledTimes(1);
  });
});

describe('çift gönderim', () => {
  it('"…gidiyoruz" istek sürerken ikinci kez gönderilmez', () => {
    mockD.ev.evSehri = istanbul;
    mockD.oylar = [oy('u2', 'tren', 1), oy('u3', 'tren', 2)];
    render(<YolEkrani />);
    const dugme = screen.getByText(t('yol.devam.tren'));
    fireEvent.press(dugme);
    fireEvent.press(dugme);
    expect(mockD.mesajMutate).toHaveBeenCalledTimes(1);
  });
});
