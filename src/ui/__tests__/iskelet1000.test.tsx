// #1000 yükleme iskeleti (UX önerileri kanvası r49 `Iskelet_v49_Kesfet` · `Iskelet_v49_Gezilerim`, not "İskelet v49 kuralları").
// KK7: 300 ms eşiği, tek seferde kalkma ve "Hareketi azalt" için birim testleri; KK1 blok kuralı, KK5 nabız, KK6 erişilebilirlik.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';
import * as Reanimated from 'react-native-reanimated';

import { GezilerimIskeleti } from '@/components/seyahatler/GezilerimIskeleti';
import { KesfetKartIskeleti, KesfetProfilIskeleti, KesfetRafIskeleti } from '@/components/anasayfa/KesfetIskeleti';
import { t } from '@/i18n';
import { iskelet, renk } from '@/theme';
import { ISKELET, nabizAnimasyonu } from '@/ui/hareket';
import { IskeletBlok, IskeletIcerik, IskeletKapsayici, IskeletNabzi, nabizAtar, sorgularBekleniyor, useIskelet, yaziKosesi, type IskeletEvresi } from '@/ui/Iskelet';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
let mockAzalt = false;
jest.mock('@/ui/hareketTemel', () => ({
  ...jest.requireActual<object>('@/ui/hareketTemel'),
  useHareketiAzalt: () => mockAzalt,
}));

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
    expect(result.current).toEqual({ evre: 'icerik', solarak: false });
    // Eşik sonradan dolsa da iskelet gelmez.
    act(() => jest.advanceTimersByTime(ISKELET.esik * 2));
    expect(result.current.evre).toBe('icerik');
  });

  it('veri 300 ms\'de gelmezse iskelet görünür; veri gelince içerik solarak gelir', () => {
    const { result, rerender } = renderHook(({ y }: { y: boolean }) => useIskelet(y), { initialProps: { y: true } });
    act(() => jest.advanceTimersByTime(ISKELET.esik));
    expect(result.current.evre).toBe('iskelet');
    rerender({ y: false });
    expect(result.current).toEqual({ evre: 'icerik', solarak: true });
  });

  it('veri baştan hazırsa (önbellek) doğrudan içerik', () => {
    const { result } = renderHook(() => useIskelet(false));
    expect(result.current).toEqual({ evre: 'icerik', solarak: false });
  });
});

describe('KK2 · KK7: ekranın bütün sorguları bitince tek seferde kalkar', () => {
  it('sorgulardan biri bile ilk yüklemedeyse beklenir; kapalı sorgu (isLoading false) beklenmez', () => {
    expect(sorgularBekleniyor({ isLoading: false }, { isLoading: true })).toBe(true);
    expect(sorgularBekleniyor({ isLoading: false }, false, { isLoading: false })).toBe(false);
    expect(sorgularBekleniyor(true)).toBe(true);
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

  it('bloklar ekran okuyucuya görünmez', () => {
    const { getByTestId } = render(<GezilerimIskeleti />);
    const grup = getByTestId('gezilerim-iskelet', { includeHiddenElements: true });
    expect(grup.props['aria-hidden']).toBe(true);
    expect(grup.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(grup.props.accessibilityElementsHidden).toBe(true);
  });
});
