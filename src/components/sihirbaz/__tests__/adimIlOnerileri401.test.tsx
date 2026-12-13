// #401 KK5 → #835 KK8–KK9 (UX önerileri kanvası `Sihirbaz_v24_AltCubuk`, not `nHarita24`): sihirbazda il listesi Yer ekle ile
// aynı bölünmüş harita–liste — bölge hapları, sabit harita, Hepsi + dolu kategori sekmeleri, numaralı satır ("kategori · merkeze
// X km"), + / ✓; fotoğraf ve "Yakındaki diğer yerler" yok (Google isteği yok). Alt çubuk v24: boş / seçili.
// #964 (kanvas r47 `Harita_v37_Isimli` · `Harita_v37_Liste`): numarasız kategori pini; listedeki yer önerilerde yok, bu adımda
// eklenen "Eklendi" + turuncu tikle kalır; pine ya da satıra ilk dokunuş her yükseklikte yer kartı.
import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler } from 'react-native';

import { AdimIlOnerileri } from '@/components/sihirbaz/AdimIlOnerileri';
import { PlanCubugu } from '@/components/sihirbaz/PlanCubugu';
import type { IlYeri } from '@/features/icerik/ilOnerileri';
import { gunDolulugu } from '@/features/sihirbaz/planKur';
import { t } from '@/i18n';

// #975: bu dosyanın küçük il listesi bölge haplarını sınar; 6 yer eşiği (`EN_AZ_BOLGE_YERI`) `haritaV24.test.ts`'de.
jest.mock('@/features/yerler/haritaV24', () => {
  const g = jest.requireActual<typeof import('@/features/yerler/haritaV24')>('@/features/yerler/haritaV24');
  return { ...g, bolgeleriTuret: (y: Parameters<typeof g.bolgeleriTuret>[0], m: Parameters<typeof g.bolgeleriTuret>[1]) => g.bolgeleriTuret(y, m, 1) };
});
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
// #920: pine dokununca açılan yer kartının açık / kapalı sorgusu (Google) testte istek atmaz.
// #1285 KK6a: bölge ya da kategori seçiliyken "Yakındaki diğer yerler" sorgusu hemen kurulur; burada QueryClient yok, sonuç boş.
jest.mock('@/features/yerler/api', () => ({
  ...jest.requireActual<object>('@/features/yerler/api'),
  useTamYer: () => ({ data: undefined }),
  useDigerYerler: () => ({ data: undefined, isError: false, isFetching: false }),
}));
// Harita: pinler kimlik + tür + rozet + numara; dokunulabilir.
jest.mock('@/components/harita/Harita', () => {
  const { Pressable, Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Harita: ({ pinler, onPinBas, seciliId }: { pinler: { id: string; tur: string; hapRozet?: string; v40Bicim?: string; etiket?: string }[]; onPinBas: (id: string) => void; seciliId?: string | null }) => (
      <View>
        {pinler.map((p) => (
          <Pressable key={p.id} testID={`pin-${p.id}`} onPress={() => onPinBas(p.id)}>
            <Text>{`${p.tur}:${p.v40Bicim ?? p.hapRozet ?? ''}:${p.etiket ?? ''}`}</Text>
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
    render(<AdimIlOnerileri seyahat={SEYAHAT} yerler={YERLER} havuz={[] as never} ilAdi="Bolu" onHata={jest.fn()} onAc={jest.fn()} {...p} />);

  it('KK8: bölge hapları + harita + Hepsi ve dolu kategoriler; numaralı satırlar (sira), "kategori · merkeze X km"; fotoğraf yok', () => {
    ciz();
    expect(screen.getByText('Tüm Bolu · 4')).toBeTruthy();
    expect(screen.getByText('Mengen · 1')).toBeTruthy();
    expect(screen.getAllByRole('tab').map((s) => s.props.accessibilityLabel)).toEqual(['Hepsi', 'Doğa', 'Çarşı']);
    const adlar = screen.getAllByText(/^(Abant Gölü|Yedigöller Milli Parkı|Gölcük Tabiat Parkı|Mudurnu Arasta Çarşısı)$/).map((n) => n.props.children);
    expect(adlar).toEqual(['Abant Gölü', 'Yedigöller Milli Parkı', 'Gölcük Tabiat Parkı', 'Mudurnu Arasta Çarşısı']);
    expect(screen.getAllByText(/^Doğa · merkeze \d+ km$/)).toHaveLength(3);
    expect(screen.getByLabelText(t('ilOneri.ekle', { ad: 'Yedigöller Milli Parkı' }))).toBeTruthy();
    expect(screen.queryByText('Orman içinde birbirine akan yedi göl')).toBeNull();
    expect(screen.queryByText(t('ilOneri.yakindaki'))).toBeNull();
    expect(mockGoogle).not.toHaveBeenCalled();
  });

  it('KK4 → #964 KK1 → #1285: tüm il görünümünde numarasız v40 pini (ad + pin ya da nokta; numara yok); kümeleme yok', () => {
    ciz();
    expect(screen.getByTestId('pin-o:p1')).toHaveTextContent(/^v40:(pin|nokta):$/);
    expect(screen.getByTestId('pin-o:p2')).toHaveTextContent(/^v40:(pin|nokta):$/);
    expect(screen.queryAllByText(/^kume:/)).toHaveLength(0);
  });

  it('#964 KK4: listedeki yer satırda yok (#1056 KK3: haritada tikli pinle); bu adımda eklenen "Eklendi" satırı ve turuncu tikli pinle kalır; adıma dönüşte satırı düşer', () => {
    const r = ciz({ havuz: HAVUZ });
    expect(screen.queryByTestId('satir-p1')).toBeNull();
    expect(screen.getByTestId('pin-o:p1')).toHaveTextContent(/^v40:listende:$/);
    // #1020 (kanvas r48 `Harita_v38_TumYerler`): bölge seçiliyken sağdaki bilgi "+ yakındaki her yer".
    expect(screen.getByText(t('kesfet.v38.yakindakiHerYer'))).toBeTruthy();
    expect(screen.getByText("Bolu'da 3 öneri")).toBeTruthy();
    // p2 bu adımda eklendi (liste kaydı geldi): satır "Eklendi", pin turuncu tikli; satır listede kalır.
    const yeni = [...(HAVUZ as unknown as object[]), { id: 'm2', place_id: 'p2', primary_type: null, lat: 40.94, lng: 31.75, default_minutes: 90 }] as never;
    r.rerender(<AdimIlOnerileri seyahat={SEYAHAT} yerler={YERLER} havuz={yeni} ilAdi="Bolu" onHata={jest.fn()} onAc={jest.fn()} />);
    expect(screen.getByLabelText(t('ilOneri.listende', { ad: 'Yedigöller Milli Parkı' }))).toBeTruthy();
    expect(screen.getByTestId('eklendi-dairesi-p2')).toBeTruthy();
    expect(screen.getByTestId('pin-o:p2')).toHaveTextContent(/^v40:listende:$/);
    // Adıma yeniden girince (bileşen yeniden kurulur) p2 de düşer.
    r.unmount();
    render(<AdimIlOnerileri seyahat={SEYAHAT} yerler={YERLER} havuz={yeni} ilAdi="Bolu" onHata={jest.fn()} onAc={jest.fn()} />);
    expect(screen.queryByTestId('satir-p2')).toBeNull();
    expect(screen.getByTestId('pin-o:p2')).toHaveTextContent(/^v40:listende:$/);
  });

  it('#1038 KK2: hap sayısı = listedeki öneri sayısı; eklenen yer düşünce ikisi birlikte azalır, konumsuz yer de sayılır', () => {
    const konumsuz = { ...yer(5, 'Bolu Müzesi', 'muze', 'Merkez', null, null), lat: null, lng: null } as unknown as IlYeri;
    const yerler = [...YERLER, konumsuz];
    const r = ciz({ yerler });
    expect(screen.getByText('Tüm Bolu · 5')).toBeTruthy();
    expect(screen.getByText("Bolu'da 5 öneri")).toBeTruthy();
    // p2 bu adımda eklendi: "Eklendi" satırı kalır ama öneri sayılmaz; hap ve başlık birlikte 4.
    const yeni = [{ id: 'm2', place_id: 'p2', primary_type: null, lat: 40.94, lng: 31.75, default_minutes: 90 }] as never;
    r.rerender(<AdimIlOnerileri seyahat={SEYAHAT} yerler={yerler} havuz={yeni} ilAdi="Bolu" onHata={jest.fn()} onAc={jest.fn()} />);
    expect(screen.getByText('Tüm Bolu · 4')).toBeTruthy();
    expect(screen.getByText("Bolu'da 4 öneri")).toBeTruthy();
    // #1051 KK1: bölge hapının (Mengen: yalnız p2) önerisi 0'a düştü: hap gizlenir ("Mengen · 0" yok).
    expect(screen.queryByText(/^Mengen · /)).toBeNull();
  });

  it('#964 KK4: mekanlar sorgusu yüklenene kadar (listeHazir false) gelen liste kaydı "bu adımda eklendi" sayılmaz — yüklenince listedeki yer düşer', () => {
    const r = ciz({ listeHazir: false });
    // Yüklenmeden hepsi görünür (gizlenecek kayıt henüz bilinmiyor).
    expect(screen.getByTestId('satir-p1')).toBeTruthy();
    r.rerender(<AdimIlOnerileri seyahat={SEYAHAT} yerler={YERLER} havuz={HAVUZ} ilAdi="Bolu" onHata={jest.fn()} onAc={jest.fn()} listeHazir />);
    expect(screen.queryByTestId('satir-p1')).toBeNull();
    // #1056 KK3: haritada tikli pinle kalır (önerilerin üstünde).
    expect(screen.getByTestId('pin-o:p1')).toHaveTextContent(/^v40:listende:$/);
  });

  it('#964 KK4 karşı sınama: listeHazir verilmeseydi (yarış) ilk çizimdeki boş havuz yer "Eklendi" diye kalırdı', () => {
    const r = ciz();
    r.rerender(<AdimIlOnerileri seyahat={SEYAHAT} yerler={YERLER} havuz={HAVUZ} ilAdi="Bolu" onHata={jest.fn()} onAc={jest.fn()} />);
    expect(screen.getByTestId('eklendi-dairesi-p1')).toBeTruthy();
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

  it('KK6 → #964 KK5: bölge seçiliyken komşu bölgenin pinine basınca "Tüm"e geçer, satır seçili; yarım sayfada da yer kartı açılır', () => {
    ciz();
    fireEvent.press(screen.getByText('Mengen · 1'));
    fireEvent.press(screen.getByTestId('v33-tutamak'));
    expect(screen.queryByTestId('satir-p4')).toBeNull();
    fireEvent.press(screen.getByTestId('pin-o:p4'));
    expect(screen.getByTestId('bolge-tum').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Mudurnu Arasta Çarşısı');
    // Kart açıkken liste kurulu ama gizli.
    expect(screen.getByTestId('satir-p4', { includeHiddenElements: true }).props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
  });

  it('KK6 → #964 KK5: satıra dokununca pin seçili ve yer kartı; pine dokununca kart; yarım sayfada da kart (ara hal yok)', () => {
    ciz();
    fireEvent.press(screen.getByTestId('satir-p3'));
    expect(screen.getByTestId('secili')).toHaveTextContent('o:p3');
    expect(screen.getByTestId('satir-p3', { includeHiddenElements: true }).props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Gölcük Tabiat Parkı');
    fireEvent.press(screen.getByTestId('pin-o:p2'));
    // #920 KK5: kısa sayfada pin → yer kartı (pin seçili); #908: kart kapanınca seçim de kalkar.
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Yedigöller Milli Parkı');
    expect(screen.getByTestId('secili')).toHaveTextContent('o:p2');
    fireEvent.press(screen.getByTestId('v33-kart-kapat'));
    expect(screen.getByTestId('satir-p2').props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
    // #964 KK5: yarım sayfada da pin → yer kartı; seçili pine yeniden dokunmak kartı açık tutar.
    fireEvent.press(screen.getByTestId('v33-tutamak'));
    fireEvent.press(screen.getByTestId('pin-o:p2'));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Yedigöller Milli Parkı');
    fireEvent.press(screen.getByTestId('pin-o:p2'));
    expect(screen.getByTestId('v33-kart-ad')).toHaveTextContent('Yedigöller Milli Parkı');
    expect(screen.getByTestId('satir-p2', { includeHiddenElements: true }).props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    expect(screen.getByTestId('satir-p3', { includeHiddenElements: true }).props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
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
    fireEvent(screen.getByTestId('satir-p2'), 'accessibilityAction', { nativeEvent: { actionName: 'ac' } });
    expect(onAc).toHaveBeenCalledWith(expect.objectContaining({ place_id: 'p2' }));
    fireEvent.press(screen.getByLabelText(t('ilOneri.ekle', { ad: 'Yedigöller Milli Parkı' })));
    await screen.findByText('Yedigöller Milli Parkı');
    expect(mockEkle).toHaveBeenCalledWith(expect.objectContaining({ place_id: 'p2', lat: 40.94, lng: 31.75 }));
  });

  it('KK11 → #964 KK8: satırda ekle/çıkar ve aç erişilebilirlik eylemleri; etiket adla (sıra numarası yok)', async () => {
    mockEkle.mockClear();
    const r = ciz();
    const satir = screen.getByTestId('satir-p2');
    expect(satir.props.accessibilityLabel).toBe('Yedigöller Milli Parkı, Doğa · merkeze 27 km');
    expect(satir.props.accessibilityActions).toEqual([
      { name: 'ac', label: t('kesfet.v24.adAc', { ad: 'Yedigöller Milli Parkı' }) },
      { name: 'ekle', label: t('ilOneri.eylemEkle') },
    ]);
    fireEvent(satir, 'accessibilityAction', { nativeEvent: { actionName: 'ekle' } });
    await screen.findByText('Yedigöller Milli Parkı');
    expect(mockEkle).toHaveBeenCalledWith(expect.objectContaining({ place_id: 'p2' }));
    // Liste kaydı gelince bu adımda eklenen satır kalır, eylemi "çıkar".
    r.rerender(<AdimIlOnerileri seyahat={SEYAHAT} yerler={YERLER} havuz={[{ id: 'm2', place_id: 'p2', primary_type: null, lat: 40.94, lng: 31.75, default_minutes: 90 }] as never} ilAdi="Bolu" onHata={jest.fn()} onAc={jest.fn()} />);
    expect(screen.getByTestId('satir-p2').props.accessibilityActions).toEqual(expect.arrayContaining([{ name: 'ekle', label: t('ilOneri.eylemCikar') }]));
  });

  it('place_id olmayan yer satırda yok (eklenemez)', () => {
    const kimliksiz = { ...yer(5, 'Kimliksiz Yer', 'carsi', 'Merkez', null, null), place_id: null } as unknown as IlYeri;
    ciz({ yerler: [...YERLER, kimliksiz] });
    expect(screen.queryByText('Kimliksiz Yer')).toBeNull();
  });

  it('KK8–KK9: v24 alt çubuğu — boşken "Beğendiğin yerleri + ile ekle", gri Planı kur, Haritaya geç yok', () => {
    const r = render(<PlanCubugu ozet={{ mekan: 0, bolge: 0, saat: 0 }} doluluk={{ gun: 2, dolu: 0, saat: 0, cubuklar: [0, 0] }} v24={{ secilenler: [] }} onPlaniKur={jest.fn()} onHaritayaGec={jest.fn()} />);
    expect(r.getByText(t('sihirbaz.onerilenler.ozetBosV24'))).toBeTruthy();
    expect(r.queryByText(t('sihirbaz.onerilenler.haritayaGec'))).toBeNull();
    expect(r.getByRole('button', { name: t('sihirbaz.onerilenler.planiKur') }).props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
  });

  it('KK8–KK9: seçilince küçük fotoğraflar (yoksa kategori karosu) + "N yer" + doluluk + Planı kur', () => {
    const onPlaniKur = jest.fn();
    const r = render(
      <PlanCubugu
        ozet={{ mekan: 3, bolge: 1, saat: 5 }}
        doluluk={{ gun: 2, dolu: 1, saat: 9, cubuklar: [1, 0] }}
        v24={{ secilenler: [{ id: 'a', tip: 'park' }, { id: 'b', tip: 'park' }, { id: 'c', tip: 'restaurant' }] }}
        onPlaniKur={onPlaniKur}
        onHaritayaGec={jest.fn()}
      />,
    );
    expect(r.getByText(t('sihirbaz.onerilenler.ozetYer', { n: 3 }))).toBeTruthy();
    // #1038 KK1: ondalık oran yok; "{dolu} / {toplam} sa" (2 gün × 8 sa). Ekran okuyucu görünen metni okur: öğe erişilebilirlik
    // ağacında (gizli değil; getByText gizlileri bulmaz) ve görünen metni ezen ayrı bir etiket yok.
    const saatMetni = r.getByText('9 / 16 sa');
    expect(saatMetni.props.accessibilityLabel).toBeUndefined();
    expect(saatMetni.props.accessibilityElementsHidden).toBeFalsy();
    expect(saatMetni.props.importantForAccessibility).not.toBe('no-hide-descendants');
    expect(r.queryByText(/günün/)).toBeNull();
    expect(r.getAllByTestId('kategori-ikonu', { includeHiddenElements: true })).toHaveLength(2);
    fireEvent.press(r.getByRole('button', { name: t('sihirbaz.onerilenler.planiKur') }));
    expect(onPlaniKur).toHaveBeenCalled();
  });

  it('#1038 KK1: 1 yer, 2 gün → "1 yer" · "1 / 16 sa" (gün × 8 sa); tam dolu metni değişmez', () => {
    const cubuk = (doluluk: { gun: number; dolu: number; saat: number; cubuklar: number[] }, mekan = 1) => (
      <PlanCubugu ozet={{ mekan, bolge: 1, saat: 1 }} doluluk={doluluk} v24={{ secilenler: [{ id: 'a', tip: 'park' }] }} onPlaniKur={jest.fn()} onHaritayaGec={jest.fn()} />
    );
    const r = render(cubuk({ gun: 2, dolu: 0.1, saat: 1, cubuklar: [0.1, 0] }));
    expect(r.getByText(t('sihirbaz.onerilenler.ozetYer', { n: 1 }))).toBeTruthy();
    expect(r.getByText(t('sihirbaz.onerilenler.ozetSaat', { dolu: 1, toplam: 16 }))).toBeTruthy();
    expect(r.getByText('1 / 16 sa')).toBeTruthy();
    expect(r.queryByText(/0,1/)).toBeNull();
    r.rerender(cubuk({ gun: 3, dolu: 0.9, saat: 8, cubuklar: [0.9, 0, 0] }, 3));
    expect(r.getByText('8 / 24 sa')).toBeTruthy();
    r.rerender(cubuk({ gun: 2, dolu: 2, saat: 18, cubuklar: [1, 1] }, 6));
    expect(r.getByText(t('sihirbaz.onerilenler.ozetDolulukTam', { gun: 2 }))).toBeTruthy();
    expect(r.queryByText(/ sa$/)).toBeNull();
  });

  // Uçtan uca: gunDolulugu → PlanCubugu (#1049 Ürün kararı): gösterim tek ölçüyle, gün = 8 sa. Metin "{toplam} / {toplam} sa"ya
  // ulaşınca "2 gün dolu"; "16 / 16 sa" ve "17 / 16 sa" hiç görünmez.
  it.each([
    [840, '14 / 16 sa'],
    [924, '15 / 16 sa'],
    [929, '15 / 16 sa'],
    [930, '2 gün dolu'],
    [936, '2 gün dolu'],
    [960, '2 gün dolu'],
    [1020, '2 gün dolu'],
    [1053, '2 gün dolu'],
  ])('#1038 KK1 sınır: 2 gün, seçim %i dk → "%s"', (dk, beklenen) => {
    const secim = [{ id: 'a', lat: 40.7, lng: 31.6, dakika: dk }];
    const d = gunDolulugu(secim, 2);
    render(<PlanCubugu ozet={{ mekan: 1, bolge: 1, saat: 0 }} doluluk={{ gun: 2, ...d }} v24={{ secilenler: [{ id: 'a', tip: 'park' }] }} onPlaniKur={jest.fn()} onHaritayaGec={jest.fn()} />);
    expect(screen.getByText(beklenen)).toBeTruthy();
    expect(screen.queryByText(/^1[6-9] \/ 16 sa$/)).toBeNull();
  });

  it('#1049: taşma metni Plan kur dağıtımından gelir, tam dolu ölçüsünden bağımsız', () => {
    const d = gunDolulugu([{ id: 'a', lat: 40.7, lng: 31.6, dakika: 1020 }], 2);
    render(<PlanCubugu ozet={{ mekan: 4, bolge: 1, saat: 0 }} doluluk={{ gun: 2, ...d, sigmayan: 3 }} v24={{ secilenler: [{ id: 'a', tip: 'park' }] }} onPlaniKur={jest.fn()} onHaritayaGec={jest.fn()} />);
    expect(screen.getByText(new RegExp(t('sihirbaz.onerilenler.ozetSigmiyor', { k: 3 }).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeTruthy();
    expect(screen.queryByText(t('sihirbaz.onerilenler.ozetDolulukTam', { gun: 2 }))).toBeNull();
  });

  it('3: 360 px ya da büyük yazıda doluluk ikinci satıra iner, 390 px tek satır', () => {
    const cubuk = () => <PlanCubugu ozet={{ mekan: 5, bolge: 2, saat: 9 }} doluluk={{ gun: 2, dolu: 1.2, saat: 9, cubuklar: [1, 0.2] }} onPlaniKur={jest.fn()} onHaritayaGec={jest.fn()} />;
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
