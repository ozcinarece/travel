// #401 KK5 → #835 KK8–KK9 (UX önerileri kanvası `Sihirbaz_v24_AltCubuk`, not `nHarita24`): sihirbazda il listesi Yer ekle ile
// aynı bölünmüş harita–liste — bölge hapları, sabit harita, Hepsi + dolu kategori sekmeleri, numaralı satır ("kategori · merkeze
// X km"), + / ✓; fotoğraf ve "Yakındaki diğer yerler" yok (Google isteği yok). Alt çubuk v24: boş / seçili.
import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler, FlatList } from 'react-native';

import { AdimIlOnerileri } from '@/components/sihirbaz/AdimIlOnerileri';
import { PlanCubugu } from '@/components/sihirbaz/PlanCubugu';
import type { IlYeri } from '@/features/icerik/ilOnerileri';
import { t } from '@/i18n';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
// #920: pine dokununca açılan yer kartının açık / kapalı sorgusu (Google) testte istek atmaz.
jest.mock('@/features/yerler/api', () => ({ ...jest.requireActual<object>('@/features/yerler/api'), useTamYer: () => ({ data: undefined }) }));
// Harita: pinler kimlik + tür + rozet + numara; dokunulabilir.
jest.mock('@/components/harita/Harita', () => {
  const { Pressable, Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Harita: ({ pinler, onPinBas, seciliId }: { pinler: { id: string; tur: string; hapRozet?: string; etiket?: string }[]; onPinBas: (id: string) => void; seciliId?: string | null }) => (
      <View>
        {pinler.map((p) => (
          <Pressable key={p.id} testID={`pin-${p.id}`} onPress={() => onPinBas(p.id)}>
            <Text>{`${p.tur}:${p.hapRozet ?? ''}:${p.etiket ?? ''}`}</Text>
          </Pressable>
        ))}
        {seciliId ? <Text testID="secili">{seciliId}</Text> : null}
      </View>
    ),
  };
});
jest.mock('@/features/konaklama/sorgular', () => ({ useKonaklamalar: () => ({ data: [] }) }));
const mockEkle = jest.fn(async (_: unknown) => undefined);
jest.mock('@/features/mekanlar/sorgular', () => ({
  useMekanEkle: () => ({ mutateAsync: mockEkle }),
  useMekanSil: () => ({ mutateAsync: jest.fn(async () => undefined) }),
}));
const mockRefetch = jest.fn();
const mockGoogle = jest.fn((..._a: unknown[]) => ({ data: [] as unknown[], isPending: false, isError: false, isFetching: false, refetch: mockRefetch }));
let mockGenislik = 390;
let mockYazi = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockGenislik, height: 800, scale: 2, fontScale: mockYazi }),
}));
jest.mock('@/features/sihirbaz/onerilenler', () => ({
  ...jest.requireActual<object>('@/features/sihirbaz/onerilenler'),
  useGoogleListesi: (...a: unknown[]) => mockGoogle(...a),
}));
jest.mock('@/features/icerik/ilOnerileri', () => ({
  ...jest.requireActual<object>('@/features/icerik/ilOnerileri'),
  useIlFotolari: () => ({ data: { a: 'https://ornek/a.jpg' } }),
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
  { ...yer(2, 'Yedigöller Milli Parkı', 'doga', 'Mengen', 26, 'Orman içinde birbirine akan yedi göl'), lat: 40.94, lng: 31.75 },
  { ...yer(1, 'Abant Gölü', 'doga', 'Mudurnu', 31, 'Göl kıyısını dolaşan 7 km’lik yol'), lat: 40.61, lng: 31.28 },
  { ...yer(3, 'Gölcük Tabiat Parkı', 'doga', 'Merkez', 4, null), lat: 40.66, lng: 31.63 },
  { ...yer(4, 'Mudurnu Arasta Çarşısı', 'carsi', 'Mudurnu', 45, null), lat: 40.47, lng: 31.21 },
];
const SEYAHAT = { id: 't1', name: 'Bolu', city_label: 'Bolu', lat: 40.73, lng: 31.6 } as never;
const HAVUZ = [{ id: 'm1', place_id: 'p1', primary_type: null, lat: 40.7, lng: 31.6, default_minutes: 90 }] as never;

describe('#835 sihirbaz il listesi (v24)', () => {
  const ciz = (p: Partial<Parameters<typeof AdimIlOnerileri>[0]> = {}) =>
    render(<AdimIlOnerileri seyahat={SEYAHAT} yerler={YERLER} havuz={HAVUZ} ilAdi="Bolu" onHata={jest.fn()} onAc={jest.fn()} {...p} />);

  it('KK8: bölge hapları + harita + Hepsi ve dolu kategoriler; numaralı satırlar (sira), "kategori · merkeze X km"; fotoğraf yok', () => {
    ciz();
    expect(screen.getByText('Tüm Bolu · 4')).toBeTruthy();
    expect(screen.getByText('Mengen · 1')).toBeTruthy();
    expect(screen.getAllByRole('tab').map((s) => s.props.accessibilityLabel)).toEqual(['Hepsi', 'Doğa', 'Çarşı']);
    const adlar = screen.getAllByText(/^(Abant Gölü|Yedigöller Milli Parkı|Gölcük Tabiat Parkı|Mudurnu Arasta Çarşısı)$/).map((n) => n.props.children);
    expect(adlar).toEqual(['Abant Gölü', 'Yedigöller Milli Parkı', 'Gölcük Tabiat Parkı', 'Mudurnu Arasta Çarşısı']);
    expect(screen.getAllByText(/^Doğa · merkeze \d+ km$/)).toHaveLength(3);
    // Listede: turuncu tikli satır (numara yok) ve "Eklendi".
    expect(screen.getByLabelText(t('ilOneri.listende', { ad: 'Abant Gölü' }))).toBeTruthy();
    expect(screen.getByLabelText(t('ilOneri.ekle', { ad: 'Yedigöller Milli Parkı' }))).toBeTruthy();
    expect(screen.queryByText('Orman içinde birbirine akan yedi göl')).toBeNull();
    expect(screen.queryByText(t('ilOneri.yakindaki'))).toBeNull();
    expect(mockGoogle).not.toHaveBeenCalled();
  });

  it('KK4: tüm il görünümünde numaralı daire, listede tik; kümeleme yok', () => {
    ciz();
    expect(screen.getByTestId('pin-o:p1')).toHaveTextContent('daire:tik:1');
    expect(screen.getByTestId('pin-o:p2')).toHaveTextContent('daire:numara:2');
    expect(screen.queryAllByText(/^kume:/)).toHaveLength(0);
  });

  it('KK5: sekme listeyi, pinleri ve bölge sayılarını süzer', () => {
    ciz();
    fireEvent.press(screen.getByRole('tab', { name: 'Çarşı' }));
    expect(screen.getByText('Mudurnu Arasta Çarşısı')).toBeTruthy();
    expect(screen.queryByText('Abant Gölü')).toBeNull();
    expect(screen.queryByTestId('pin-o:p1')).toBeNull();
    expect(screen.getByText('Tüm Bolu · 1')).toBeTruthy();
    expect(screen.queryByText('Mengen · 1')).toBeNull();
  });

  it('KK2: bölge hapı listeyi o bölgeye indirir, "Tüm"e basınca geri döner', () => {
    ciz();
    fireEvent.press(screen.getByText('Mengen · 1'));
    expect(screen.getByText('Yedigöller Milli Parkı')).toBeTruthy();
    expect(screen.queryByText('Abant Gölü')).toBeNull();
    fireEvent.press(screen.getByText('Tüm Bolu · 4'));
    expect(screen.getByText('Abant Gölü')).toBeTruthy();
  });

  it('KK2 · KK5: bölge seçiliyken kategori o bölgeyi 0 yaparsa seçim "Tüm"e döner', () => {
    ciz();
    fireEvent.press(screen.getByText('Mengen · 1'));
    expect(screen.getByTestId('bolge-bolge:p2').props.accessibilityState).toEqual({ selected: true });
    fireEvent.press(screen.getByRole('tab', { name: 'Çarşı' }));
    expect(screen.queryByText('Mengen · 1')).toBeNull();
    expect(screen.getByTestId('bolge-tum').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByText('Mudurnu Arasta Çarşısı')).toBeTruthy();
  });

  it('KK6: bölge seçiliyken komşu bölgenin pinine basınca "Tüm"e geçer, satıra kayar ve vurgular', () => {
    const kaydir = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => undefined);
    ciz();
    fireEvent.press(screen.getByText('Mengen · 1'));
    // #908 KK2 (v33 kararı): liste eşleşmesi sayfa yarım ya da tamken — yarıma açılır.
    fireEvent.press(screen.getByTestId('v33-tutamak'));
    expect(screen.queryByTestId('satir-p4')).toBeNull();
    fireEvent.press(screen.getByTestId('pin-o:p4'));
    expect(screen.getByTestId('bolge-tum').props.accessibilityState).toEqual({ selected: true });
    // Yarım sayfada pine dokunmak yer kartı açmaz: satır seçili olur, liste o satıra kayar.
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
    expect(screen.getByTestId('satir-p4').props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    expect(kaydir).toHaveBeenLastCalledWith({ index: 3, animated: true, viewPosition: 0 });
    kaydir.mockRestore();
  });

  it('KK6: satır ↔ pin — satıra dokununca pin vurgulu, pine dokununca satır vurgulu', () => {
    ciz();
    fireEvent.press(screen.getByTestId('satir-p3'));
    expect(screen.getByTestId('secili')).toHaveTextContent('o:p3');
    expect(screen.getByTestId('satir-p3').props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    fireEvent.press(screen.getByTestId('pin-o:p2'));
    // #920 KK5: kısa sayfada pin → yer kartı (pin seçili); #908: kart kapanınca seçim de kalkar.
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Yedigöller Milli Parkı');
    expect(screen.getByTestId('secili')).toHaveTextContent('o:p2');
    fireEvent.press(screen.getByTestId('v33-kart-kapat'));
    expect(screen.getByTestId('satir-p2').props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
    // #908 KK2: yarım sayfada pin → satır seçili (kart yok).
    fireEvent.press(screen.getByTestId('v33-tutamak'));
    fireEvent.press(screen.getByTestId('pin-o:p2'));
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
    expect(screen.getByTestId('satir-p2').props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    expect(screen.getByTestId('satir-p3').props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
  });

  it('#920 KK5: sihirbazın geri dinleyicisi önce alt sayfaya sorar — kart açıkken geri kartı kapatır, adım değişmez', () => {
    const kaydol = jest.spyOn(BackHandler, 'addEventListener');
    const geriRef: { current: (() => boolean) | null } = { current: null };
    ciz({ geriRef });
    fireEvent.press(screen.getByTestId('pin-o:p2'));
    expect(screen.getByTestId('v33-kart-ad')).toBeTruthy();
    // Bileşen ayrı dinleyici kurmaz: sihirbazın tek dinleyicisi (yeni.tsx) yeniden kaydolsa da sıra bozulmaz.
    expect(kaydol).not.toHaveBeenCalled();
    let tuketti = false;
    act(() => {
      tuketti = geriRef.current!();
    });
    expect(tuketti).toBe(true);
    expect(screen.queryByTestId('v33-kart-ad')).toBeNull();
    // Kart yok, sayfa kısa: tüketilmez → sihirbaz bir önceki adıma döner.
    expect(geriRef.current!()).toBe(false);
    kaydol.mockRestore();
  });

  it('ada dokunma paneli açar; + listeye ekler', async () => {
    const onAc = jest.fn();
    mockEkle.mockClear();
    ciz({ onAc });
    fireEvent.press(screen.getByTestId('ad-p2'));
    expect(onAc).toHaveBeenCalledWith(expect.objectContaining({ place_id: 'p2' }));
    fireEvent.press(screen.getByLabelText(t('ilOneri.ekle', { ad: 'Yedigöller Milli Parkı' })));
    await screen.findByText('Yedigöller Milli Parkı');
    expect(mockEkle).toHaveBeenCalledWith(expect.objectContaining({ place_id: 'p2', lat: 40.94, lng: 31.75 }));
  });

  it('KK11: satırda ekle/çıkar ve aç erişilebilirlik eylemleri; etiket sıra ve adla', async () => {
    mockEkle.mockClear();
    ciz();
    const satir = screen.getByTestId('satir-p2');
    expect(satir.props.accessibilityLabel).toBe('2, Yedigöller Milli Parkı, Doğa · merkeze 27 km');
    expect(satir.props.accessibilityActions).toEqual([
      { name: 'ac', label: t('kesfet.v24.adAc', { ad: 'Yedigöller Milli Parkı' }) },
      { name: 'ekle', label: t('ilOneri.eylemEkle') },
    ]);
    fireEvent(satir, 'accessibilityAction', { nativeEvent: { actionName: 'ekle' } });
    await screen.findByText('Yedigöller Milli Parkı');
    expect(mockEkle).toHaveBeenCalledWith(expect.objectContaining({ place_id: 'p2' }));
    expect(screen.getByTestId('satir-p1').props.accessibilityActions).toEqual(expect.arrayContaining([{ name: 'ekle', label: t('ilOneri.eylemCikar') }]));
  });

  it('place_id olmayan yer satırda yok (eklenemez)', () => {
    const kimliksiz = { ...yer(5, 'Kimliksiz Yer', 'carsi', 'Merkez', null, null), place_id: null } as unknown as IlYeri;
    ciz({ yerler: [...YERLER, kimliksiz] });
    expect(screen.queryByText('Kimliksiz Yer')).toBeNull();
  });

  it('KK8–KK9: v24 alt çubuğu — boşken "Beğendiğin yerleri + ile ekle", gri Planı kur, Haritaya geç yok', () => {
    const r = render(<PlanCubugu ozet={{ mekan: 0, bolge: 0, saat: 0 }} doluluk={{ gun: 2, dolu: 0, cubuklar: [0, 0] }} v24={{ secilenler: [] }} onPlaniKur={jest.fn()} onHaritayaGec={jest.fn()} />);
    expect(r.getByText(t('sihirbaz.onerilenler.ozetBosV24'))).toBeTruthy();
    expect(r.queryByText(t('sihirbaz.onerilenler.haritayaGec'))).toBeNull();
    expect(r.getByRole('button', { name: t('sihirbaz.onerilenler.planiKur') }).props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
  });

  it('KK8–KK9: seçilince küçük fotoğraflar (yoksa kategori karosu) + "N yer" + doluluk + Planı kur', () => {
    const onPlaniKur = jest.fn();
    const r = render(
      <PlanCubugu
        ozet={{ mekan: 3, bolge: 1, saat: 5 }}
        doluluk={{ gun: 2, dolu: 1, cubuklar: [1, 0] }}
        v24={{ secilenler: [{ id: 'a', tip: 'park' }, { id: 'b', tip: 'park' }, { id: 'c', tip: 'restaurant' }] }}
        onPlaniKur={onPlaniKur}
        onHaritayaGec={jest.fn()}
      />,
    );
    expect(r.getByText(t('sihirbaz.onerilenler.ozetYer', { n: 3 }))).toBeTruthy();
    expect(r.getByText(t('sihirbaz.onerilenler.ozetDoluluk', { gun: 2, dolu: "1'i" }))).toBeTruthy();
    expect(r.getAllByTestId('kategori-ikonu', { includeHiddenElements: true })).toHaveLength(2);
    fireEvent.press(r.getByRole('button', { name: t('sihirbaz.onerilenler.planiKur') }));
    expect(onPlaniKur).toHaveBeenCalled();
  });

  it('3: 360 px ya da büyük yazıda doluluk ikinci satıra iner, 390 px tek satır', () => {
    const cubuk = () => <PlanCubugu ozet={{ mekan: 5, bolge: 2, saat: 9 }} doluluk={{ gun: 2, dolu: 1.2, cubuklar: [1, 0.2] }} onPlaniKur={jest.fn()} onHaritayaGec={jest.fn()} />;
    mockGenislik = 390;
    mockYazi = 1;
    const r = render(cubuk());
    expect(r.getByTestId('doluluk-tek')).toBeTruthy();
    r.unmount();
    mockGenislik = 360;
    const r2 = render(cubuk());
    expect(r2.getByTestId('doluluk-dar')).toBeTruthy();
    r2.unmount();
    mockGenislik = 390;
    mockYazi = 1.3;
    expect(render(cubuk()).getByTestId('doluluk-dar')).toBeTruthy();
    mockYazi = 1;
  });
});
