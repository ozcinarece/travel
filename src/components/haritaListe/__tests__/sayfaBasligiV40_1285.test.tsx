// #1285 KK5 · KK9 (kanvas r52 `Harita_v40_Genel` · `_Kategori` · `_Uzak`): v40 alt sayfasının başlık satırı.
// Genel: "Merkezde 4 öneri" · "2 yer listende" (#1410 KK1) + açıklama satırı · Kategori: "Yemek · 1 öneri" · "+ yakındaki 3 yer", açıklama satırı
// yok · Uzak: "Bolu'da 12 öneri" · "2 bölge" + açıklama cümlesi. Sihirbaz (v40 üst alanı yok) bugünkü başlıkla kalır.
// Google'a ek istek yok: "+ yakındaki N yer" #1020'nin tembel bölümünün zaten çektiği satırlardan. Ad ve kimlikler uydurmadır.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState, type ReactNode } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import { HaritaListe, type HaritaListeYeri, type V40UstAlan } from '@/components/haritaListe/HaritaListe';
import type { IlSekmesi } from '@/features/icerik/ilOnerileri';
import type { DigerYer } from '@/features/yerler/api';
import type { ListedekiYer } from '@/features/yerler/haritaV32';
import { v40BolgeSayisi, v40ListedeSayisi, v40SayfaBasligi, v40SayfaBilgisi } from '@/features/yerler/haritaV40Baslik';
import { t } from '@/i18n';

type Govde = { diger?: string };
const mockInvoke = jest.fn(async (_ad: string, _o: { body: Govde }): Promise<{ data: unknown; error: unknown }> => ({ data: { yerler: [] }, error: null }));
jest.mock('@/lib/supabase', () => ({ supabase: { functions: { invoke: (ad: string, o: { body: Govde }) => mockInvoke(ad, o) } } }));
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: () => ({ data: undefined }) }));
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));

const yer = (no: number, lat: number, lng: number, ilce: string, kategori: string): HaritaListeYeri =>
  ({ place_id: `p${no}`, ad: `Yer ${no}`, no, lat, lng, ilce, kategori, kategoriAdi: kategori }) as HaritaListeYeri;
// Merkez'de 6 (p1–p3 yemek, p4–p6 doğa), Mudurnu'da 6 (p7–p12 doğa): iki bölge.
const YERLER: HaritaListeYeri[] = [
  ...Array.from({ length: 6 }, (_, i) => yer(i + 1, 40.735 + i * 0.001, 31.607, 'Merkez', i < 3 ? 'yemek' : 'doga')),
  ...Array.from({ length: 6 }, (_, i) => yer(i + 7, 40.47 + i * 0.001, 31.21, 'Mudurnu', 'doga')),
];
const G = (id: string, primary_type: string): DigerYer => ({ place_id: id, ad: `Deneme ${id}`, lat: 40.737, lng: 31.606, primary_type });
const CEVAP: DigerYer[] = [G('g1', 'restaurant'), G('g2', 'restaurant'), G('g3', 'restaurant'), G('g4', 'museum')];
const MERKEZ = { lat: 40.735, lng: 31.607 };

let qc: QueryClient;

function Ekran({
  listede = () => false,
  v40 = true,
  haritadan = true,
  listedeGorunur,
  listedekiler,
}: {
  listedekiler?: readonly ListedekiYer[];
  listede?: (id: string) => boolean;
  v40?: boolean;
  haritadan?: boolean;
  listedeGorunur?: (id: string) => boolean;
}) {
  const [kategori, setKategori] = useState<IlSekmesi>(null);
  return (
    <QueryClientProvider client={qc}>
      <HaritaListe
        testID="kap"
        yerler={YERLER}
        kategoriler={['doga', 'yemek']}
        ipucuAnahtari="test1285baslik"
        kategori={kategori}
        onKategori={setKategori}
        ilAdi="Bolu"
        otel={null}
        merkez={MERKEZ}
        ilkMerkez={MERKEZ}
        ilkZoom={9}
        tz="Europe/Istanbul"
        listede={listede}
        listedeGorunur={listedeGorunur}
        listedekiler={listedekiler}
        onDegistir={() => undefined}
        onAc={() => undefined}
        haritadan={haritadan ? { onEkle: jest.fn(), onCikar: jest.fn(), onAc: jest.fn(), onHata: jest.fn() } : undefined}
        ust={
          v40
            ? (u: V40UstAlan): ReactNode => (
                <View>
                  {u.bolgeHapi}
                  {u.cipler}
                </View>
              )
            : undefined
        }
      />
    </QueryClientProvider>
  );
}

function kur(p: Parameters<typeof Ekran>[0] = {}) {
  const r = render(<Ekran {...p} />);
  act(() => {
    r.getByTestId('kap').props.onLayout({ nativeEvent: { layout: { width: 390, height: 760, x: 0, y: 0 } } });
  });
  return r;
}

const tutamak = () => screen.getByTestId('v33-tutamak');
const bilgi = () => screen.queryByTestId('v37-gizli')?.props.children ?? null;
const baslikVar = (metin: string) => expect(screen.getAllByText(metin, { includeHiddenElements: true }).length).toBeGreaterThan(0);
const bolgeSec = (ad: string) => {
  fireEvent.press(screen.getByTestId('v40-bolge-hapi'));
  fireEvent.press(screen.getByText(ad));
};
const bekle = async () => {
  await act(async () => {
    await Promise.resolve();
  });
  await act(async () => {
    jest.advanceTimersByTime(50);
    await Promise.resolve();
  });
};
const digerCagrilari = () => mockInvoke.mock.calls.filter(([ad, o]) => ad === 'places-nearby' && o.body.diger !== undefined);

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation(() => ({ remove: () => undefined }));
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  mockInvoke.mockReset();
  mockInvoke.mockImplementation(async () => ({ data: { yerler: CEVAP }, error: null }));
});
afterEach(() => {
  qc.clear();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('#1285 v40 başlık satırı · işlevler', () => {
  it('başlık: çip seçiliyken "{çip} · N öneri"; Hepsi ve çipi olmayan kategoride bölge başlığı', () => {
    expect(v40SayfaBasligi({ bolgeBasligi: 'Merkezde 5 öneri', kategori: 'yemek', sayi: 5 })).toBe('Yemek · 5 öneri');
    expect(v40SayfaBasligi({ bolgeBasligi: 'Merkezde 5 öneri', kategori: 'tatli_kahve', sayi: 2 })).toBe('Kahve · 2 öneri');
    expect(v40SayfaBasligi({ bolgeBasligi: 'Merkezde 18 öneri', kategori: null, sayi: 18 })).toBe('Merkezde 18 öneri');
    // Ürün kararı 3: çipi olmayan kategori başlıkta adlanmaz.
    expect(v40SayfaBasligi({ bolgeBasligi: 'Merkezde 3 öneri', kategori: 'manzara', sayi: 3 })).toBe('Merkezde 3 öneri');
  });

  it('bilgi: Kategori panosu "+ yakındaki 12 yer" (sayı yoksa "her yer", bölüm yoksa listende); Uzak "5 bölge"; Genel "2 yer listende" (#1410 KK1)', () => {
    const b = (o: Partial<Parameters<typeof v40SayfaBilgisi>[0]>) =>
      v40SayfaBilgisi({ kategoriSecili: false, diger: 'yok', tumIl: false, bolgeSayisi: 5, listedeSayisi: 0, ...o })?.metin ?? null;
    expect(b({ kategoriSecili: true, diger: 12, listedeSayisi: 2 })).toBe('+ yakındaki 12 yer');
    expect(b({ kategoriSecili: true, diger: 'bekliyor' })).toBe(t('kesfet.v38.yakindakiHerYer'));
    expect(b({ kategoriSecili: true, listedeSayisi: 2 })).toBe('2 yer listende');
    expect(b({ kategoriSecili: true })).toBeNull();
    expect(b({ tumIl: true, diger: 'bekliyor', listedeSayisi: 3 })).toBe('5 bölge');
    expect(b({ tumIl: true, bolgeSayisi: 0, diger: 'bekliyor' })).toBe(t('kesfet.v38.yakindakiHerYer'));
    expect(b({ listedeSayisi: 2, diger: 7 })).toBe('2 yer listende');
    expect(b({ listedeSayisi: 6 })).toBe('6 yer listende');
    expect(b({ listedeSayisi: 1 })).toBe('1 yer listende');
    // Ekran okuyucu görünen metni okur.
    expect(v40SayfaBilgisi({ kategoriSecili: false, diger: 'yok', tumIl: false, bolgeSayisi: 5, listedeSayisi: 2 })?.etiket).toBe('2 yer listende');
    expect(b({ diger: 7 })).toBe('+ yakındaki 7 yer');
    expect(b({})).toBeNull();
    expect(v40SayfaBilgisi({ kategoriSecili: true, diger: 3, tumIl: false, bolgeSayisi: 0, listedeSayisi: 0 })?.etiket).toBe('aşağıda yakındaki 3 yer daha var');
  });

  it('sayımlar: bölge sayısı yalnız hapı olan bölgeler; listende sayısı seçili bölgede, kategori seçiliyse o kategoriden', () => {
    expect(v40BolgeSayisi([{ id: 'tum' }, { id: 'a' }, { id: 'b' }, { id: 'alan' }], [{ id: 'a' }, { id: 'b' }, { id: 'c' }])).toBe(2);
    const listede = (id: string) => ['p1', 'p4', 'p7'].includes(id);
    const bolge = { yerler: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'] };
    expect(v40ListedeSayisi({ yerler: YERLER, bolge, kategori: null, listede })).toBe(2);
    expect(v40ListedeSayisi({ yerler: YERLER, bolge, kategori: 'yemek', listede })).toBe(1);
    expect(v40ListedeSayisi({ yerler: YERLER, bolge: undefined, kategori: null, listede })).toBe(0);
  });
});

describe('#1285 v40 başlık satırı · HaritaListe', () => {
  it('Uzak panosu: "Tüm Bolu"da "Bolu\'da 11 öneri" · "2 bölge" ve açıklama cümlesi; açıklama satırı yok', () => {
    kur({ listede: (id) => id === 'p1' });
    baslikVar("Bolu'da 11 öneri");
    expect(bilgi()).toBe('2 bölge');
    expect(screen.getByTestId('v40-uzak-aciklama')).toHaveTextContent(t('kesfet.v40.baslik.uzakAciklama'));
    // #1410 KK2 (pano: başlık dolgusu 10 16 6, cümlenin üst dolgusu 0): cümle başlık satırının 6 pt altında başlar.
    expect(screen.getByTestId('v33-baslik-satir')).toHaveStyle({ paddingTop: 10, paddingHorizontal: 16, paddingBottom: 6 });
    const cumle = StyleSheet.flatten(screen.getByTestId('v40-uzak-aciklama').props.style);
    expect(cumle.paddingTop ?? 0).toBe(0);
    expect(cumle.paddingVertical ?? 0).toBe(0);
    expect(cumle.padding ?? 0).toBe(0);
    expect(cumle.marginTop ?? 0).toBe(0);
    expect(screen.queryByTestId('v40-aciklama')).toBeNull();
    expect(tutamak().props.accessibilityLabel).toContain("Bolu'da 11 öneri, 2 bölge");
  });

  it('Genel panosu: bölge seçiliyken "Merkezde 4 öneri" · "2 yer listende" ve açıklama satırı; açıklama cümlesi yok', () => {
    kur({ listede: (id) => id === 'p1' || id === 'p4' });
    bolgeSec('Bolu Merkez');
    baslikVar('Merkezde 4 öneri');
    expect(bilgi()).toBe('2 yer listende');
    expect(screen.getByTestId('v40-aciklama')).toBeTruthy();
    expect(screen.queryByTestId('v40-uzak-aciklama')).toBeNull();
    // #1410 KK1: ekran okuyucu görünen metni okur.
    expect(tutamak().props.accessibilityLabel).toContain('Merkezde 4 öneri, 2 yer listende');
    // #1416 KK1 (pano `Harita_v40_Genel`: başlık 10 16 6, açıklama 0 16): açıklama satırı başlığın 6 pt altında başlar.
    expect(screen.getByTestId('v33-baslik-satir')).toHaveStyle({ paddingTop: 10, paddingHorizontal: 16, paddingBottom: 6 });
    const aciklama = StyleSheet.flatten(screen.getByTestId('v40-aciklama').props.style);
    expect(aciklama.paddingHorizontal).toBe(16);
    expect(aciklama.paddingTop ?? 0).toBe(0);
    expect(aciklama.paddingVertical ?? 0).toBe(0);
    expect(aciklama.padding ?? 0).toBe(0);
    expect(aciklama.marginTop ?? 0).toBe(0);
  });

  it('#1410 KK3 · gün bağlamı: listedekiler satır olarak görünürken de "2 yer listende" yazar ("Listendekiler haritada ✓ ile" değil)', () => {
    kur({ listede: (id) => id === 'p1' || id === 'p4', listedeGorunur: () => true });
    bolgeSec('Bolu Merkez');
    // Listedekiler listede görünür ("Eklendi" satırı) ve başlık sayısına girmez (#964 KK8).
    expect(screen.getByTestId('satir-p1')).toBeTruthy();
    expect(screen.getByTestId('satir-p4')).toBeTruthy();
    baslikVar('Merkezde 4 öneri');
    expect(bilgi()).toBe('2 yer listende');
    expect(tutamak().props.accessibilityLabel).toContain('Merkezde 4 öneri, 2 yer listende');
    expect(screen.queryByText(t('kesfet.v37.listendekilerHaritada'))).toBeNull();
  });

  it('Kategori panosu: "Yemek · 2 öneri" · "+ yakındaki 3 yer" (sürüklemeden); açıklama satırı yok; bölge + sekme başına tek istek', async () => {
    kur({ listede: (id) => id === 'p1' });
    bolgeSec('Bolu Merkez');
    fireEvent.press(screen.getByTestId('v40-cip-yemek'));
    baslikVar('Yemek · 2 öneri');
    expect(screen.queryByTestId('v40-aciklama')).toBeNull();
    expect(screen.queryByTestId('v40-uzak-aciklama')).toBeNull();
    // #1285 KK6a: gri kipte (bölge ya da kategori seçili) sorgu bölüm görünmeden kurulur; sayı sürüklemeden gelir.
    await bekle();
    expect(digerCagrilari().map(([, o]) => o.body.diger)).toEqual(['hepsi', 'yemek']);
    expect(bilgi()).toBe('+ yakındaki 3 yer');
    fireEvent.press(tutamak());
    act(() => {
      screen.queryByTestId('diger-bolum')?.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 300 } } });
      fireEvent(screen.getByTestId('v33-liste'), 'contentSizeChange', 390, 120 + 300 + 16);
    });
    await bekle();
    expect(bilgi()).toBe('+ yakındaki 3 yer');
    expect(tutamak().props.accessibilityLabel).toContain('Yemek, 2 öneri, aşağıda yakındaki 3 yer daha var');
    // Başlık sayısı satır sayısı kadar (Yemek: p2, p3), bilgi sayısı "Yakındaki diğer yerler" satırları kadar.
    expect(screen.getAllByTestId(/^diger-g\d$/).filter((n) => !/-(ad|ekle)-/.test(n.props.testID as string))).toHaveLength(3);
    // KK6b: bölümün görünmesi ikinci bir istek yapmaz (bölge + sekme başına bir).
    expect(digerCagrilari().map(([, o]) => o.body.diger)).toEqual(['hepsi', 'yemek']);
  });

  it('sihirbaz (v40 üst alanı yok): bugünkü başlık ve "Listendekiler haritada ✓ ile"; açıklama cümlesi yok', () => {
    // #1125 KK2: listedeki p1 haritada tikli pinle çizili.
    kur({ v40: false, haritadan: false, listede: (id) => id === 'p1', listedekiler: [{ place_id: 'p1', ad: 'Yer 1', lat: 40.735, lng: 31.607, primary_type: null }] });
    baslikVar("Bolu'da 11 öneri");
    expect(bilgi()).toBe(t('kesfet.v37.listendekilerHaritada'));
    expect(screen.queryByTestId('v40-uzak-aciklama')).toBeNull();
    expect(screen.getByTestId('v40-aciklama')).toBeTruthy();
  });
});
