// #1000 yükleme iskeleti (UX önerileri kanvası r49 `Iskelet_v49_Kesfet` · `Iskelet_v49_Gezilerim`, not "İskelet v49 kuralları").
// KK7: 300 ms eşiği, tek seferde kalkma ve "Hareketi azalt" için birim testleri; KK1 blok kuralı, KK5 nabız, KK6 erişilebilirlik.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, renderHook, within } from '@testing-library/react-native';
import { AccessibilityInfo, Platform, StyleSheet, Text } from 'react-native';
import * as Reanimated from 'react-native-reanimated';

import { GezilerimIskeleti } from '@/components/seyahatler/GezilerimIskeleti';
import { KesfetKartIskeleti, KesfetProfilIskeleti, KesfetRafIskeleti } from '@/components/anasayfa/KesfetIskeleti';
import { t } from '@/i18n';
import { iskelet, renk } from '@/theme';
import { ISKELET, nabizAnimasyonu } from '@/ui/hareket';
import { FotoSolmaSuresi } from '@/ui/hareketTemel';
import { IskeletBlok, IskeletIcerik, IskeletKapsayici, IskeletNabzi, nabizAtar, sorgularBekleniyor, useBolumIskelette, useIskelet, veriBekleniyor, yaziKosesi, type IskeletEvresi } from '@/ui/Iskelet';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
// "Hareketi azalt" canlı: ayar değişince abone bileşenler yeniden çizilir (gerçek `useHareketiAzalt` gibi bir dış depo).
let mockAzalt = false;
const mockAzaltDinleyiciler = new Set<() => void>();
const azaltAyarla = (v: boolean) => {
  mockAzalt = v;
  mockAzaltDinleyiciler.forEach((d) => d());
};
jest.mock('@/ui/hareketTemel', () => {
  const { useSyncExternalStore } = jest.requireActual<typeof import('react')>('react');
  const abone = (d: () => void) => {
    mockAzaltDinleyiciler.add(d);
    return () => void mockAzaltDinleyiciler.delete(d);
  };
  return {
    ...jest.requireActual<object>('@/ui/hareketTemel'),
    useHareketiAzalt: () => useSyncExternalStore(abone, () => mockAzalt),
  };
});

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  mockAzalt = false;
});

describe('KK2 · KK7: 300 ms eşiği', () => {
  it('veri 300 ms içinde gelirse iskelet hiç görünmez, içerik solmadan gelir', () => {
    const { result, rerender } = renderHook(({ y }: { y: boolean }) => useIskelet(y), { initialProps: { y: true } });
    expect(result.current.evre).toBe('bekle');
    act(() => jest.advanceTimersByTime(ISKELET.esik - 1));
    expect(result.current.evre).toBe('bekle');
    rerender({ y: false });
    expect(result.current).toEqual({ evre: 'icerik', solarak: false, sinirla: false });
    // Eşik sonradan dolsa da iskelet gelmez.
    act(() => jest.advanceTimersByTime(ISKELET.esik * 2));
    expect(result.current.evre).toBe('icerik');
  });

  it('veri 300 ms\'de gelmezse iskelet görünür; veri gelince içerik solarak gelir', () => {
    const { result, rerender } = renderHook(({ y }: { y: boolean }) => useIskelet(y), { initialProps: { y: true } });
    act(() => jest.advanceTimersByTime(ISKELET.esik));
    expect(result.current.evre).toBe('iskelet');
    rerender({ y: false });
    expect(result.current).toEqual({ evre: 'icerik', solarak: true, sinirla: false });
  });

  it('veri baştan hazırsa (önbellek) doğrudan içerik', () => {
    const { result } = renderHook(() => useIskelet(false));
    expect(result.current).toEqual({ evre: 'icerik', solarak: false, sinirla: false });
  });
});

describe('KK2 · KK7: ekranın bütün sorguları bitince tek seferde kalkar', () => {
  it('sorgulardan biri bile ilk yüklemedeyse beklenir; kapalı sorgu (isLoading false) beklenmez', () => {
    expect(sorgularBekleniyor({ isLoading: false }, { isLoading: true })).toBe(true);
    expect(sorgularBekleniyor({ isLoading: false }, false, { isLoading: false })).toBe(false);
    expect(sorgularBekleniyor(true)).toBe(true);
  });

  it('ekranın onsuz çizilemeyeceği sorgu: veri yoksa ve hata yoksa beklenir (kapalı ya da çevrimdışı bekletilen sorgu dahil)', () => {
    expect(veriBekleniyor({ data: undefined, isError: false })).toBe(true);
    expect(veriBekleniyor({ data: [], isError: false })).toBe(false);
    expect(veriBekleniyor({ data: undefined, isError: true })).toBe(false);
  });

  it('Gezilerim: geziler gelir, davetler beklenirken iskelet kalır; ikisi bitince tek seferde içerik, geri dönmez', () => {
    const { result, rerender } = renderHook(({ geziler, davetler }: { geziler: boolean; davetler: boolean }) => useIskelet(sorgularBekleniyor({ isLoading: geziler }, davetler)), {
      initialProps: { geziler: true, davetler: true },
    });
    act(() => jest.advanceTimersByTime(ISKELET.esik));
    expect(result.current.evre).toBe('iskelet');
    rerender({ geziler: false, davetler: true });
    act(() => jest.advanceTimersByTime(1000));
    expect(result.current.evre).toBe('iskelet');
    rerender({ geziler: false, davetler: false });
    expect(result.current.evre).toBe('icerik');
    // Yenilemede (ya da yeni bir sorgu başlayınca) iskelet geri gelmez.
    rerender({ geziler: true, davetler: false });
    act(() => jest.advanceTimersByTime(1000));
    expect(result.current.evre).toBe('icerik');
  });

  it('içerik ekranda yalnız `icerik` evresinde; iskelet ve içerik aynı anda çizilmez', () => {
    const Ekran = ({ evre }: { evre: IskeletEvresi }) => (
      <IskeletKapsayici evre={evre} etiket={t('iskelet.gezilerim')} testID="kap">
        {evre === 'iskelet' ? <GezilerimIskeleti /> : null}
        {evre === 'icerik' ? (
          <IskeletIcerik solarak>
            <Text testID="davet">davet</Text>
            <Text testID="gezi">gezi</Text>
          </IskeletIcerik>
        ) : null}
      </IskeletKapsayici>
    );
    const ekran = render(<Ekran evre="iskelet" />);
    expect(ekran.queryByTestId('gezilerim-iskelet', { includeHiddenElements: true })).not.toBeNull();
    expect(ekran.queryByTestId('davet')).toBeNull();
    ekran.rerender(<Ekran evre="icerik" />);
    expect(ekran.queryByTestId('gezilerim-iskelet', { includeHiddenElements: true })).toBeNull();
    expect(ekran.queryByTestId('davet')).not.toBeNull();
    expect(ekran.queryByTestId('gezi')).not.toBeNull();
  });
});

describe('#1000 Ürün cevabı 3: üst sınır 3 sn (KK2\'nin tek istisnası)', () => {
  type P = { y: boolean; zorunlu: boolean };
  const kur = (ilk: P) => renderHook(({ y, zorunlu }: P) => useIskelet(y, { zorunlu }), { initialProps: ilk });

  it('3 sn dolunca bir bölüm hâlâ bekliyorsa da içerik çizilir (`sinirla`); hemen öncesinde iskelet', () => {
    expect(ISKELET.ustSinir).toBe(3000);
    const { result } = kur({ y: true, zorunlu: false });
    act(() => jest.advanceTimersByTime(ISKELET.ustSinir - 1));
    expect(result.current.evre).toBe('iskelet');
    act(() => jest.advanceTimersByTime(1));
    expect(result.current).toEqual({ evre: 'icerik', solarak: true, sinirla: true });
  });

  it('zorunlu bekleme (açılış kararı) sürerken üst sınır içeriği açmaz; zorunlu bitince açar', () => {
    const { result, rerender } = kur({ y: true, zorunlu: true });
    act(() => jest.advanceTimersByTime(ISKELET.ustSinir * 2));
    expect(result.current.evre).toBe('iskelet');
    rerender({ y: true, zorunlu: false });
    expect(result.current).toEqual({ evre: 'icerik', solarak: true, sinirla: true });
  });

  it('her şey 3 sn\'den önce biterse tek seferde kalkar (`sinirla` yok), üst sınır zamanlayıcısı temizlenir', () => {
    const { result, rerender } = kur({ y: true, zorunlu: false });
    expect(jest.getTimerCount()).toBe(2);
    act(() => jest.advanceTimersByTime(1000));
    rerender({ y: false, zorunlu: false });
    expect(result.current).toEqual({ evre: 'icerik', solarak: true, sinirla: false });
    expect(jest.getTimerCount()).toBe(0);
  });

  it('üst sınır verilmezse (Gezilerim) 3 sn\'den sonra da iskelet kalır', () => {
    const { result } = renderHook(() => useIskelet(true));
    act(() => jest.advanceTimersByTime(ISKELET.ustSinir * 3));
    expect(result.current.evre).toBe('iskelet');
  });

  it('bölüm: ekran iskeletteyken iskelette; üst sınırdan sonra bekleyen bölüm iskelette kalır, gelince bir daha dönmez', () => {
    type B = { evre: IskeletEvresi; sinirla: boolean; bekliyor: boolean };
    const { result, rerender } = renderHook(({ evre, sinirla, bekliyor }: B) => useBolumIskelette({ evre, sinirla }, bekliyor), {
      initialProps: { evre: 'bekle', sinirla: false, bekliyor: true },
    });
    expect(result.current).toBe(false);
    rerender({ evre: 'iskelet', sinirla: false, bekliyor: true });
    expect(result.current).toBe(true);
    rerender({ evre: 'icerik', sinirla: true, bekliyor: true });
    expect(result.current).toBe(true);
    // Hata ya da boş da "bitti" sayılır: bölüm kendi haline geçer.
    rerender({ evre: 'icerik', sinirla: true, bekliyor: false });
    expect(result.current).toBe(false);
    rerender({ evre: 'icerik', sinirla: true, bekliyor: true });
    expect(result.current).toBe(false);
  });

  it('bölüm: tek seferde kalkan ekranda (üst sınırsız) sonradan başlayan yükleme iskelet getirmez', () => {
    const { result } = renderHook(() => useBolumIskelette({ evre: 'icerik', sinirla: false }, true));
    expect(result.current).toBe(false);
  });

  it('kendi yerinde iskelet kalan bölüm varken nabız sürer, kapsayıcı meşgul', () => {
    expect(nabizAtar('icerik', false, true)).toBe(true);
    expect(nabizAtar('icerik', true, true)).toBe(false);
    const { getByTestId } = render(
      <IskeletKapsayici evre="icerik" bolumBekliyor etiket={t('iskelet.kesfet')} testID="kap">
        <KesfetRafIskeleti />
      </IskeletKapsayici>,
    );
    expect(getByTestId('kap').props['aria-busy']).toBe(true);
  });
});

describe('KK7: zamanlayıcılar temizlenir', () => {
  it('veri eşikten önce gelince (evre değişince) 300 ms zamanlayıcısı temizlenir', () => {
    const { result, rerender } = renderHook(({ y }: { y: boolean }) => useIskelet(y), { initialProps: { y: true } });
    expect(jest.getTimerCount()).toBe(1);
    rerender({ y: false });
    expect(result.current.evre).toBe('icerik');
    expect(jest.getTimerCount()).toBe(0);
  });

  it('ekran eşikten önce kapanınca (unmount) zamanlayıcı temizlenir, evre sonradan değişmez', () => {
    const { result, unmount } = renderHook(() => useIskelet(true));
    expect(jest.getTimerCount()).toBe(1);
    unmount();
    expect(jest.getTimerCount()).toBe(0);
    expect(result.current.evre).toBe('bekle');
  });

  it('iskelet evresinden içeriğe geçince ve iskelet ekrandan kalkınca nabız durdurulur', () => {
    const durdur = jest.spyOn(Reanimated, 'cancelAnimation');
    const ciz = (evre: IskeletEvresi) => (
      <IskeletKapsayici evre={evre} etiket={t('iskelet.kesfet')}>
        <KesfetProfilIskeleti />
      </IskeletKapsayici>
    );
    const ekran = render(ciz('iskelet'));
    durdur.mockClear();
    ekran.rerender(ciz('icerik'));
    expect(durdur).toHaveBeenCalled();
    ekran.rerender(ciz('iskelet'));
    durdur.mockClear();
    ekran.unmount();
    expect(durdur).toHaveBeenCalled();
  });
});

describe('KK1: ortak blok', () => {
  it('zemin Buz, kart içindeki yer Çizgi (tema dosyasından)', () => {
    expect(iskelet).toEqual({ zemin: renk.yuzey, ic: renk.ayrac, kenar: renk.zemin });
    expect(renk.yuzey.toUpperCase()).toBe('#EEF2FF');
    expect(renk.ayrac.toUpperCase()).toBe('#DDE3F6');
    const { getAllByTestId } = render(
      <>
        <IskeletBlok genislik={60} yukseklik={60} kose={14} />
        <IskeletBlok ic tur="yazi" genislik={90} yukseklik={14} />
        <IskeletBlok ic kenar tur="daire" yukseklik={24} />
      </>,
    );
    const [blok, yazi, daire] = getAllByTestId('iskelet-blok', { includeHiddenElements: true }).map((b) => StyleSheet.flatten(b.props.style));
    expect(blok).toMatchObject({ width: 60, height: 60, borderRadius: 14, backgroundColor: iskelet.zemin });
    expect(yazi).toMatchObject({ width: 90, height: 14, borderRadius: 6, backgroundColor: iskelet.ic });
    expect(daire).toMatchObject({ width: 24, height: 24, borderRadius: 12, backgroundColor: iskelet.ic, borderWidth: 2, borderColor: renk.zemin });
  });

  it('yazı satırında köşe yüksekliğin yarısı, en çok 6', () => {
    expect([10, 12, 14, 16, 18, 20].map(yaziKosesi)).toEqual([5, 6, 6, 6, 6, 6]);
  });
});

describe('KK3 · KK4: kanvas ölçüleri', () => {
  const olculer = (agac: ReturnType<typeof render>) =>
    agac.getAllByTestId('iskelet-blok', { includeHiddenElements: true }).map((b) => {
      const st = StyleSheet.flatten(b.props.style);
      return [st.width, st.height, st.borderRadius];
    });

  it('Keşfet: profil 36 daire; kart 318×214/20 + 60×214/20 (390 pt), içinde 170×20, 104×12, iki 32 avatar', () => {
    expect(olculer(render(<KesfetProfilIskeleti />))).toEqual([[36, 36, 18]]);
    expect(olculer(render(<KesfetKartIskeleti ekran={390} />))).toEqual([
      [318, 214, 20],
      [170, 20, 6],
      [104, 12, 6],
      [32, 32, 16],
      [32, 32, 16],
      [60, 214, 20],
    ]);
  });

  it('Keşfet rafları: başlık 190×16, 200 kartta 130/14 + 26 avatar + 88×12 · 64×10; BO rafında 210×18 ve üç 150×186/16 + 100×16', () => {
    const o = olculer(render(<KesfetRafIskeleti />));
    const arkadasKarti = [
      ['100%', 130, 14],
      [26, 26, 13],
      [88, 12, 6],
      [64, 10, 5],
    ];
    const boKarti = [
      [150, 186, 16],
      [100, 16, 6],
    ];
    expect(o).toEqual([[190, 16, 6], ...arkadasKarti, ...arkadasKarti, [210, 18, 6], ...boKarti, ...boKarti, ...boKarti]);
  });

  it('Gezilerim: Şimdi 168/20 + 150×18 + üç 28; Yaklaşan iki 176/18 (90×14, 70×10, iki 24); Geçmiş iki satır 60/14 + ad + iki 22 + 80×10', () => {
    const o = olculer(render(<GezilerimIskeleti />));
    const yaklasan = [
      ['auto', 176, 18],
      [90, 14, 6],
      [70, 10, 5],
      [24, 24, 12],
      [24, 24, 12],
    ];
    const gecmis = (ad: number) => [
      [60, 60, 14],
      [ad, 14, 6],
      [22, 22, 11],
      [22, 22, 11],
      [80, 10, 5],
    ];
    expect(o).toEqual([['auto', 168, 20], [150, 18, 6], [28, 28, 14], [28, 28, 14], [28, 28, 14], [92, 16, 6], ...yaklasan, ...yaklasan, [92, 16, 6], ...gecmis(96), ...gecmis(72)]);
  });
});

describe('KK5 · KK7: nabız ve "Hareketi azalt"', () => {
  it('nabız 1 → 0,55 → 1, 1200 ms (yarısı iniş, yarısı çıkış), sonsuz; kayan parıltı yok (yalnız opaklık)', () => {
    expect(ISKELET).toMatchObject({ esik: 300, nabiz: 1200, nabizEnAz: 0.55, solma: 200, foto: 200 });
    const zaman = jest.spyOn(Reanimated, 'withTiming');
    const tekrar = jest.spyOn(Reanimated, 'withRepeat');
    nabizAnimasyonu();
    expect(zaman.mock.calls.map(([deger, ayar]) => [deger, ayar?.duration])).toEqual([
      [0.55, 600],
      [1, 600],
    ]);
    expect(tekrar.mock.calls[0][1]).toBe(-1);
  });

  it('yalnız iskelet görünürken ve hareketi azalt kapalıyken atar', () => {
    expect(nabizAtar('iskelet', false)).toBe(true);
    expect(nabizAtar('iskelet', true)).toBe(false);
    expect(nabizAtar('bekle', false)).toBe(false);
    expect(nabizAtar('icerik', false)).toBe(false);
  });

  // Reanimated taklidinde `useSharedValue` her çizimde yeni değer verir; opaklık çizimler arası okunabilsin diye kalıcı yapılır.
  const kaliciPaylasilan = () => {
    const { useRef } = jest.requireActual<typeof import('react')>('react');
    jest.spyOn(Reanimated, 'useSharedValue').mockImplementation(((ilk: unknown) => useRef({ value: ilk }).current) as never);
  };
  const nabizOpakligi = (e: ReturnType<typeof render>) => StyleSheet.flatten(e.getByTestId('nabiz', { includeHiddenElements: true }).props.style).opacity;
  const nabizli = () => (
    <IskeletKapsayici evre="iskelet" etiket={t('iskelet.kesfet')}>
      <IskeletNabzi testID="nabiz">
        <IskeletBlok genislik={10} yukseklik={10} />
      </IskeletNabzi>
    </IskeletKapsayici>
  );

  it('hareketi azalt açıkken blok opaklığı 1\'de kalır', () => {
    kaliciPaylasilan();
    mockAzalt = true;
    const e = render(nabizli());
    e.rerender(nabizli());
    act(() => jest.advanceTimersByTime(ISKELET.nabiz * 3));
    e.rerender(nabizli());
    expect(nabizOpakligi(e)).toBe(1);
  });

  it('ayar canlı değişince (iskelet ekrandayken açılınca) nabız durur, opaklık 1\'e döner; kapanınca yeniden başlar', () => {
    kaliciPaylasilan();
    const tekrar = jest.spyOn(Reanimated, 'withRepeat');
    const durdur = jest.spyOn(Reanimated, 'cancelAnimation');
    const e = render(nabizli());
    expect(tekrar).toHaveBeenCalledTimes(1);
    // Taklitte nabız animasyonu 1 değildir (withSequence → 0): atıyor.
    e.rerender(nabizli());
    expect(nabizOpakligi(e)).not.toBe(1);
    durdur.mockClear();
    act(() => azaltAyarla(true));
    expect(durdur).toHaveBeenCalled();
    e.rerender(nabizli());
    expect(nabizOpakligi(e)).toBe(1);
    expect(tekrar).toHaveBeenCalledTimes(1);
    act(() => azaltAyarla(false));
    expect(tekrar).toHaveBeenCalledTimes(2);
  });

  it('hareketi azalt açıkken bloklar sabit: nabız kurulmaz', () => {
    mockAzalt = true;
    const tekrar = jest.spyOn(Reanimated, 'withRepeat');
    render(
      <IskeletKapsayici evre="iskelet" etiket={t('iskelet.kesfet')}>
        <IskeletNabzi>
          <IskeletBlok genislik={10} yukseklik={10} />
        </IskeletNabzi>
      </IskeletKapsayici>,
    );
    expect(tekrar).not.toHaveBeenCalled();
  });

  it('hareketi azalt kapalıyken tek nabız kurulur; bütün gruplar aynı değeri paylaşır', () => {
    const tekrar = jest.spyOn(Reanimated, 'withRepeat');
    render(
      <IskeletKapsayici evre="iskelet" etiket={t('iskelet.kesfet')}>
        <KesfetProfilIskeleti />
        <KesfetKartIskeleti ekran={390} />
        <KesfetRafIskeleti />
      </IskeletKapsayici>,
    );
    expect(tekrar).toHaveBeenCalledTimes(1);
  });
});

describe('KK6: erişilebilirlik', () => {
  it('kapsayıcı beklerken aria-busy; içerik gelince değil', () => {
    const { getByTestId, rerender } = render(<IskeletKapsayici evre="iskelet" etiket={t('iskelet.kesfet')} testID="kap"><Text>x</Text></IskeletKapsayici>);
    expect(getByTestId('kap').props['aria-busy']).toBe(true);
    rerender(<IskeletKapsayici evre="icerik" etiket={t('iskelet.kesfet')} testID="kap"><Text>x</Text></IskeletKapsayici>);
    expect(getByTestId('kap').props['aria-busy']).toBe(false);
  });

  it('"Keşfet yükleniyor" tr.json\'dan, iskelet görününce bir kez okunur', () => {
    expect(t('iskelet.kesfet')).toBe('Keşfet yükleniyor');
    expect(t('iskelet.gezilerim')).toBe('Gezilerim yükleniyor');
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    duyur.mockClear();
    const ciz = (evre: IskeletEvresi) => (
      <IskeletKapsayici evre={evre} etiket={t('iskelet.kesfet')}>
        {evre === 'iskelet' ? <KesfetRafIskeleti /> : null}
      </IskeletKapsayici>
    );
    const ekran = render(ciz('bekle'));
    expect(duyur).not.toHaveBeenCalled();
    ekran.rerender(ciz('iskelet'));
    ekran.rerender(ciz('iskelet'));
    ekran.rerender(ciz('icerik'));
    expect(duyur).toHaveBeenCalledTimes(1);
    expect(duyur).toHaveBeenCalledWith('Keşfet yükleniyor');
  });

  it('web: kapsayıcıda aria-label yok; görünmez role="status" · aria-live="polite" alana metin iskelet görününce bir kez yazılır', () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    duyur.mockClear();
    const ciz = (evre: IskeletEvresi) => (
      <IskeletKapsayici evre={evre} etiket={t('iskelet.gezilerim')} testID="kap">
        {evre === 'iskelet' ? <GezilerimIskeleti /> : null}
      </IskeletKapsayici>
    );
    const ekran = render(ciz('bekle'));
    const alan = () => ekran.getByTestId('iskelet-duyuru');
    // Canlı alan baştan yerinde (sonradan eklenen canlı alan okunmaz), boş; meşgul kapsayıcının dışında.
    expect(alan().props).toMatchObject({ role: 'status', 'aria-live': 'polite' });
    expect(StyleSheet.flatten(alan().props.style)).toMatchObject({ position: 'absolute', width: 1, height: 1, overflow: 'hidden' });
    expect(within(alan()).queryByText(/./)).toBeNull();
    expect(within(ekran.getByTestId('kap')).queryByTestId('iskelet-duyuru')).toBeNull();
    expect(ekran.getByTestId('kap').props['aria-busy']).toBe(true);
    expect(ekran.getByTestId('kap').props['aria-label']).toBeUndefined();
    ekran.rerender(ciz('iskelet'));
    expect(within(alan()).getByText('Gezilerim yükleniyor')).toBeTruthy();
    ekran.rerender(ciz('iskelet'));
    expect(within(alan()).getAllByText('Gezilerim yükleniyor')).toHaveLength(1);
    expect(ekran.getByTestId('kap').props['aria-label']).toBeUndefined();
    ekran.rerender(ciz('icerik'));
    expect(within(alan()).queryByText(/./)).toBeNull();
    expect(ekran.getByTestId('kap').props['aria-busy']).toBe(false);
    // Web'de yerel duyuru çağrılmaz (canlı alan okur).
    expect(duyur).not.toHaveBeenCalled();
  });

  it('iOS/Android\'de canlı alan çizilmez (duyuru `announceForAccessibility` ile)', () => {
    const { queryByTestId } = render(<IskeletKapsayici evre="iskelet" etiket={t('iskelet.kesfet')}><KesfetProfilIskeleti /></IskeletKapsayici>);
    expect(queryByTestId('iskelet-duyuru')).toBeNull();
  });

  it('bloklar ekran okuyucuya görünmez', () => {
    const { getByTestId } = render(<GezilerimIskeleti />);
    const grup = getByTestId('gezilerim-iskelet', { includeHiddenElements: true });
    expect(grup.props['aria-hidden']).toBe(true);
    expect(grup.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(grup.props.accessibilityElementsHidden).toBe(true);
  });
});

describe('Katman: fotoğraf solma süresi', () => {
  it('bağlam `src/ui`\'da: varsayılan #921 süresi, `IskeletIcerik` içinde 200 ms', () => {
    const Oku = () => {
      const { useContext } = jest.requireActual<typeof import('react')>('react');
      return <Text testID="sure">{String(useContext(FotoSolmaSuresi))}</Text>;
    };
    const disarida = render(<Oku />);
    expect(disarida.getByTestId('sure').props.children).toBe('150');
    const icerde = render(
      <IskeletIcerik solarak={false}>
        <Oku />
      </IskeletIcerik>,
    );
    expect(icerde.getByTestId('sure').props.children).toBe(String(ISKELET.foto));
  });
});
