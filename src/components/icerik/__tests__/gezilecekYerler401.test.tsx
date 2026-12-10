// #401 KK6 (`Ekran07cIlOnerileri` D): Şehir rehberi il listesiyle — gri satır "{il}'de gezilecek N yer · Listeyi gör",
// bölüm içindeki mekan satırı il listesindeyse "Kategori · İlçe · N km" + neden; Gezilecek yerler sayfası: başlık, "N yer",
// Hepsi + dolu kategori sekmeleri, sıra `sira`, + listeye ekler, "Yakındaki diğer yerler" kapalıyken Google'a istek yok.
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { GezilecekYerler } from '@/components/icerik/GezilecekYerler';
import { SehirRehberi } from '@/components/icerik/SehirRehberi';
import type { IlYeri } from '@/features/icerik/ilOnerileri';
import { t } from '@/i18n';

// #895: şehir kapakları (RPC) testte boş; kapak kuralı gerçek.
// #1267: Plan kartı süreleri ayrı veri kancasından (kendi sorguları); burada boş.
jest.mock('@/features/plan/useGunSureleri', () => ({ useGunSureleri: () => new Map() }));
jest.mock('@/features/icerik/sehirKapaklari', () => ({ ...jest.requireActual<object>('@/features/icerik/sehirKapaklari'), useSehirKapaklari: () => ({ data: [] }) }));
jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ session: { user: { id: 'ben' } }, hazir: true, hesapli: true }) }));
// #1322: "Güne yerleştir" günün otellerini okur (en ucuz ekleme); burada otel yok.
jest.mock('@/features/konaklama/sorgular', () => ({ ...jest.requireActual<object>('@/features/konaklama/sorgular'), useKonaklamaSatirlari: () => ({ data: [] }) }));
jest.mock('@/features/seyahatler/sorgular', () => ({ ...jest.requireActual<object>('@/features/seyahatler/sorgular'), useSeyahat: () => ({ data: undefined }) }));
jest.mock('@/features/gunler/sorgular', () => ({ useGunler: () => ({ data: [] }), useDuraklar: () => ({ data: [] }), useDuragaAta: () => ({ mutateAsync: jest.fn() }) }));
const mockEkle = jest.fn(async (_: unknown) => undefined);
jest.mock('@/features/mekanlar/sorgular', () => ({
  useMekanlar: (id?: string) => ({ data: id ? [{ id: 'm1', place_id: 'p1', primary_type: null, lat: 40.7, lng: 31.6, default_minutes: 60 }] : undefined }),
  useMekanSil: () => ({ mutate: jest.fn(), mutateAsync: jest.fn() }),
  useMekanEkle: () => ({ mutateAsync: mockEkle }),
  useMekanGuncelle: () => ({ mutate: jest.fn() }),
}));
jest.mock('@/features/icerik/sorgular', () => ({
  useSehirRehberi: () => ({ data: [{ id: 'b1', bolum: 'yemek', baslik: 'Ne yenir', yazi_md: '# Ne yenir\n\nKebap ye.\n\n::mekan[ChIJ-hanzade-04]', sira: 1 }], isPending: false, isError: false }),
  useGeziler: () => ({ data: [] }),
  useSehirYerleri: () => ({ data: new Array(18).fill(0).map((_, i) => ({ id: `y${i}` })) }),
}));
jest.mock('@/features/icerik/mekanBilgileri', () => ({
  useIcerikMekanlari: () => ({ mekan: (id: string) => (id === 'ChIJ-hanzade-04' ? { ad: 'Hanzade', kategori: 'restaurant', lat: 40.7, lng: 31.6 } : undefined), foto: () => null }),
}));
jest.mock('@/components/mekan/MekanPaneli', () => ({ MekanPaneli: () => null }));
const mockGoogle = jest.fn((..._a: unknown[]) => ({ data: [] as unknown[], isPending: false, isError: false, isFetching: false, refetch: jest.fn() }));
jest.mock('@/features/sihirbaz/onerilenler', () => ({
  ...jest.requireActual<object>('@/features/sihirbaz/onerilenler'),
  useGoogleListesi: (...a: unknown[]) => mockGoogle(...a),
}));
jest.mock('@/features/icerik/ilOnerileri', () => ({
  ...jest.requireActual<object>('@/features/icerik/ilOnerileri'),
  useIlFotolari: () => ({ data: {} }),
}));

const yer = (sira: number, ad: string, kategori: IlYeri['kategori'], ilce: string, km: number | null, neden: string | null): IlYeri => ({
  id: `y${sira}`,
  sira,
  ad,
  kategori,
  ilce,
  merkeze_km: km,
  neden,
  place_id: `p${sira}`,
  primary_type: null,
  lat: 40.7,
  lng: 31.6,
});
const YERLER = [
  yer(2, 'Yedigöller Milli Parkı', 'doga', 'Mengen', 26, 'Orman içinde birbirine akan yedi göl'),
  yer(1, 'Abant Gölü', 'doga', 'Mudurnu', 31, 'Göl kıyısını dolaşan yol'),
  { ...yer(4, 'Hanzade', 'yemek', 'Merkez', 2, 'Abant kebabı ve ovmaç çorbası'), place_id: 'ChIJ-hanzade-04' },
  yer(3, 'Mudurnu Arasta Çarşısı', 'carsi', 'Mudurnu', 45, null),
];
const SEHIR = { id: 's1', ad: 'Bolu', slug: 'bolu', kapak_url: null, ozet: null, lat: 40.7, lng: 31.6 } as never;
const SEYAHAT_KISA = { id: 't1', ad: 'Bolu', tz: 'Europe/Istanbul' };
const SEYAHAT = { id: 't1', name: 'Bolu', city_label: 'Bolu', lat: 40.73, lng: 31.6, tz: 'Europe/Istanbul' } as never;

describe('#401 KK6 şehir rehberi il listesiyle', () => {
  it('gri satır "Bolu\'da gezilecek 4 yer · Listeyi gör" ve Gezilecek yerleri açar', () => {
    const onGezilecek = jest.fn();
    render(<SehirRehberi sehir={SEHIR} sehirlerYukleniyor={false} onGeri={() => undefined} seyahat={SEYAHAT_KISA} onRehberMekanlari={jest.fn()} ilYerleri={YERLER} onGezilecekYerler={onGezilecek} />);
    expect(screen.getByText("Bolu'da gezilecek 4 yer")).toBeTruthy();
    expect(screen.queryByText('18 rehber mekânı')).toBeNull();
    fireEvent.press(screen.getByText(t('ilOneri.listeyiGor')));
    expect(onGezilecek).toHaveBeenCalled();
  });

  it('#777 KK3: rehber bölgesi (Kapadokya) il listesinin başlığında ilin adı', () => {
    const kapadokya = { id: 's2', ad: 'Kapadokya', slug: 'kapadokya', kapak_url: null, ozet: null, lat: 38.64, lng: 34.83 } as never;
    render(<SehirRehberi sehir={kapadokya} sehirlerYukleniyor={false} onGeri={() => undefined} seyahat={SEYAHAT_KISA} onRehberMekanlari={jest.fn()} ilYerleri={YERLER} ilAdi="Nevşehir" onGezilecekYerler={jest.fn()} />);
    expect(screen.getByText("Nevşehir'de gezilecek 4 yer")).toBeTruthy();
  });

  it('il listesi yoksa bugünkü satır kalır', () => {
    render(<SehirRehberi sehir={SEHIR} sehirlerYukleniyor={false} onGeri={() => undefined} seyahat={SEYAHAT_KISA} onRehberMekanlari={jest.fn()} ilYerleri={[]} onGezilecekYerler={jest.fn()} />);
    expect(screen.getByText('18 rehber mekânı')).toBeTruthy();
    expect(screen.queryByText(t('ilOneri.listeyiGor'))).toBeNull();
  });

  it('#700 inceleme: il listesi yüklenirken gri satır yok (eski "N rehber mekânı" bir an görünmez)', () => {
    render(<SehirRehberi sehir={SEHIR} sehirlerYukleniyor={false} onGeri={() => undefined} seyahat={SEYAHAT_KISA} onRehberMekanlari={jest.fn()} ilYukleniyor onGezilecekYerler={jest.fn()} />);
    expect(screen.queryByText('18 rehber mekânı')).toBeNull();
    expect(screen.queryByText(t('ilOneri.listeyiGor'))).toBeNull();
  });

  it('bölümdeki mekan il listesindeyse satır "Kategori · İlçe" (5 km ve altında km yok) ve neden', () => {
    render(<SehirRehberi sehir={SEHIR} sehirlerYukleniyor={false} onGeri={() => undefined} seyahat={SEYAHAT_KISA} ilYerleri={YERLER} onGezilecekYerler={jest.fn()} />);
    expect(screen.getByText('Hanzade')).toBeTruthy();
    expect(screen.getByText('Yemek · Merkez')).toBeTruthy();
    expect(screen.getByText('Abant kebabı ve ovmaç çorbası')).toBeTruthy();
    expect(screen.getByLabelText(t('ilOneri.ekle', { ad: 'Hanzade' }))).toBeTruthy();
  });
});

describe('#401 KK6 Gezilecek yerler (D)', () => {
  it('başlık, yer sayısı, Hepsi + dolu kategoriler; sıra sira; satırda alt satır ve neden; listede ✓', () => {
    render(<GezilecekYerler seyahat={SEYAHAT} il="Bolu" yerler={YERLER} onGeri={jest.fn()} />);
    expect(screen.getByRole('header', { name: "Bolu'da gezilecek yerler" })).toBeTruthy();
    expect(screen.getByText('4 yer')).toBeTruthy();
    expect(screen.getAllByRole('tab').map((s) => s.props.accessibilityLabel)).toEqual(['Hepsi', 'Doğa', 'Yemek', 'Çarşı']);
    const adlar = screen.getAllByText(/Abant Gölü|Yedigöller|Hanzade|Arasta/).map((n) => n.props.children);
    expect(adlar).toEqual(['Abant Gölü', 'Yedigöller Milli Parkı', 'Mudurnu Arasta Çarşısı', 'Hanzade']);
    expect(screen.getByText('Doğa · Mudurnu · 31 km')).toBeTruthy();
    expect(screen.getByText('Orman içinde birbirine akan yedi göl')).toBeTruthy();
    expect(screen.getByLabelText(t('ilOneri.listende', { ad: 'Abant Gölü' }))).toBeTruthy();
    expect(screen.queryByText(/★/)).toBeNull();
  });

  it('sekme listeyi süzer; sayı listenin tamamı kalır', () => {
    render(<GezilecekYerler seyahat={SEYAHAT} il="Bolu" yerler={YERLER} onGeri={jest.fn()} />);
    fireEvent.press(screen.getByRole('tab', { name: 'Yemek' }));
    expect(screen.getByText('Hanzade')).toBeTruthy();
    expect(screen.queryByText('Abant Gölü')).toBeNull();
    expect(screen.getByText('4 yer')).toBeTruthy();
  });

  it('+ seyahatin listesine ekler (kaynak rehber)', async () => {
    render(<GezilecekYerler seyahat={SEYAHAT} il="Bolu" yerler={YERLER} onGeri={jest.fn()} />);
    fireEvent.press(screen.getByLabelText(t('ilOneri.ekle', { ad: 'Yedigöller Milli Parkı' })));
    await waitFor(() => expect(mockEkle).toHaveBeenCalledWith(expect.objectContaining({ place_id: 'p2', kaynak: 'rehber' })));
  });

  it('"Yakındaki diğer yerler" kapalıyken Google isteği yok; açınca o sekmenin kümesiyle istenir', () => {
    mockGoogle.mockClear();
    render(<GezilecekYerler seyahat={SEYAHAT} il="Bolu" yerler={YERLER} onGeri={jest.fn()} />);
    expect(mockGoogle.mock.calls.every((c) => c[3] === false)).toBe(true);
    fireEvent.press(screen.getByText(t('ilOneri.yakindaki')));
    expect(mockGoogle.mock.calls.at(-1)?.[3]).toBe(true);
    expect(screen.getByText(t('ilOneri.googleAtif'))).toBeTruthy();
  });

  it('#700 inceleme: "Yakındaki diğer yerler" kapalıyken C düğmesi (#F6F7FA, köşe 14, en az 48, üstte 6, aşağı ok); açınca B (6 px ayraç, saydam, yukarı ok)', () => {
    render(<GezilecekYerler seyahat={SEYAHAT} il="Bolu" yerler={YERLER} onGeri={jest.fn()} />);
    const kutu = () => StyleSheet.flatten(screen.getByTestId('yakin-kutu').props.style);
    const baslik = () => StyleSheet.flatten(screen.getByTestId('yakin-baslik').props.style);
    expect(baslik()).toEqual(expect.objectContaining({ backgroundColor: '#F6F7FA', borderRadius: 14, minHeight: 48 }));
    expect(kutu().marginTop).toBe(6);
    expect(kutu().borderTopWidth).toBeUndefined();
    expect(screen.getByTestId('yakin-ok-asagi')).toBeTruthy();
    expect(screen.queryByTestId('yakin-ok-yukari')).toBeNull();

    fireEvent.press(screen.getByTestId('yakin-baslik'));
    expect(kutu()).toEqual(expect.objectContaining({ marginTop: 14, paddingTop: 12, borderTopWidth: 6, borderTopColor: '#F6F7FA' }));
    expect(baslik().backgroundColor).toBeUndefined();
    expect(baslik().borderRadius).toBeUndefined();
    expect(screen.getByTestId('yakin-ok-yukari')).toBeTruthy();
    expect(screen.queryByTestId('yakin-ok-asagi')).toBeNull();
  });

  it('geri: "Şehir rehberine dön"', () => {
    const onGeri = jest.fn();
    render(<GezilecekYerler seyahat={SEYAHAT} il="Bolu" yerler={YERLER} onGeri={onGeri} />);
    fireEvent.press(screen.getByLabelText(t('ilOneri.rehbereDon')));
    expect(onGeri).toHaveBeenCalled();
  });
});
