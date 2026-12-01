// #873 (#871 takibi): Konumum yükleniyor hali (KK1), mekan paneli üstünde Konumum (KK2), kalan yol (KK3), kartı ekran okuyucuyla
// kapatma (KK4), sürükleme yakalayıcısı her çizimde yeniden kurulmaz (KK7).
import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render } from '@testing-library/react-native';
import { ActivityIndicator, StyleSheet } from 'react-native';

import type { DurakKarti } from '@/features/program/durakKarti';
import { panelYukseklikleri } from '@/features/mekan/panel';
import { t } from '@/i18n';
import { renk } from '@/theme';

import { GeziKarti, KONUMUM_BOYUT, KonumumDugmesi, konumumPanelUstuAlt, PanelUstuKonumum } from '../GeziKarti';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);

const kart = (ek: Partial<DurakKarti> = {}): DurakKarti => ({
  durakId: 'd1',
  mekanId: 'm1',
  placeId: 'p1',
  konum: { lat: 39.776, lng: 30.5194 },
  sira: 1,
  numara: 3,
  ad: 'Japon Bahçesi',
  kategori: 'Park',
  dakika: 50,
  varisDk: 14 * 60 + 10,
  ayrilisDk: 15 * 60,
  puan: null,
  yorum: null,
  durum: 'siradaki',
  tamamlandi: false,
  gelis: { metin: '', mod: 'yuruyus', dk: 12, m: 850 },
  varildi: null,
  acik: true,
  ...ek,
});

const kartCiz = (ek: Partial<Parameters<typeof GeziKarti>[0]> = {}) => {
  const k = kart();
  const onKapat = jest.fn();
  const props = { kart: k, kartlar: [k], konum: null, onYolTarifi: jest.fn(), onRehber: jest.fn(), onMenu: jest.fn(), onKapat, konumum: null, ...ek };
  const r = render(<GeziKarti {...props} />);
  return { r, onKapat, props };
};

describe('#873 KK1: Konumum yükleniyor hali', () => {
  it('konum beklenirken aynı 52 pt düğmede ikon yerine Gece dönen gösterge; meşgul; dokunuş çağırana gider', () => {
    const onPress = jest.fn();
    const r = render(<KonumumDugmesi onPress={onPress} izinYok={false} yukleniyor />);
    const d = r.getByLabelText(t('geziKarti.konumum'));
    const st = StyleSheet.flatten(typeof d.props.style === 'function' ? d.props.style({ pressed: false }) : d.props.style);
    expect(st.width).toBe(KONUMUM_BOYUT);
    expect(st.height).toBe(KONUMUM_BOYUT);
    expect(d.props.accessibilityState).toMatchObject({ busy: true });
    const gosterge = r.UNSAFE_getByType(ActivityIndicator);
    expect(gosterge.props.color).toBe(renk.metin);
    fireEvent.press(d);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('konum gelince gösterge yok (ikon), meşgul değil', () => {
    const r = render(<KonumumDugmesi onPress={() => undefined} izinYok={false} />);
    expect(r.UNSAFE_queryByType(ActivityIndicator)).toBeNull();
    expect(r.getByLabelText(t('geziKarti.konumum')).props.accessibilityState).toMatchObject({ busy: false });
  });
});

describe('#873 KK2: mekan paneli açıkken Konumum panelin üstünde', () => {
  it('alttan uzaklık = panelin yarım hal yüksekliği + 12', () => {
    expect(konumumPanelUstuAlt(800, 44)).toBe(panelYukseklikleri(800, 44).yari + 12);
    expect(konumumPanelUstuAlt(800, 44)).toBe(452);
  });

  it('alan ölçülünce sağdan 16, panelin üstünde Konumum çizilir', () => {
    const onPress = jest.fn();
    const r = render(<PanelUstuKonumum konumum={{ onPress, izinYok: false }} />);
    expect(r.queryByTestId('panel-ustu-konumum')).toBeNull();
    fireEvent(r.getByTestId('panel-ustu-alan'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 760 } } });
    const st = StyleSheet.flatten(r.getByTestId('panel-ustu-konumum').props.style);
    expect(st.right).toBe(16);
    expect(st.bottom).toBe(konumumPanelUstuAlt(760, 0));
    fireEvent.press(r.getByLabelText(t('geziKarti.konumum')));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('sığdırma payı için ölçülen alt uzaklığı bildirir; panel tam halde ekran okuyucudan gizli', () => {
    const onAlt = jest.fn();
    const r = render(<PanelUstuKonumum konumum={{ onPress: () => undefined, izinYok: false }} onAlt={onAlt} />);
    const alan = r.getByTestId('panel-ustu-alan');
    expect(alan.props.accessibilityElementsHidden).toBe(false);
    expect(alan.props.importantForAccessibility).toBe('auto');
    fireEvent(alan, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 760 } } });
    expect(onAlt).toHaveBeenLastCalledWith(konumumPanelUstuAlt(760, 0));
    r.rerender(<PanelUstuKonumum konumum={{ onPress: () => undefined, izinYok: false }} onAlt={onAlt} gizli />);
    const gizli = r.getByTestId('panel-ustu-alan', { includeHiddenElements: true });
    expect(gizli.props.accessibilityElementsHidden).toBe(true);
    expect(gizli.props.importantForAccessibility).toBe('no-hide-descendants');
  });
});

describe('#873 KK3: kart kalan yolu verilen yol uzunluğundan yazar', () => {
  it('konum ve kalan yol varsa "N dk yürüme · M"', () => {
    const { r } = kartCiz({ konum: { lat: 39.7773, lng: 30.5146 }, kalanYolM: 900 });
    expect(r.getByText('12 dk yürüme · 900 m')).toBeTruthy();
  });
});

describe('#873 KK4: kart ekran okuyucuyla kapanır', () => {
  it('"Kartı kapat" eylemi kartta ve başlıkta; escape ve eylem onKapat çağırır', () => {
    const { r, onKapat } = kartCiz();
    const kap = r.getByTestId('gezi-karti');
    const eylem = [{ name: 'kapat', label: t('geziKarti.kartiKapat') }];
    expect(t('geziKarti.kartiKapat')).toBe('Kartı kapat');
    expect(kap.props.accessibilityActions).toEqual(eylem);
    // Kartın sürükleme yakalayıcısı fireEvent'i engeller (geziModuUst871 ile aynı); işleyiciler doğrudan çağrılır.
    act(() => kap.props.onAccessibilityEscape());
    expect(onKapat).toHaveBeenCalledTimes(1);
    act(() => kap.props.onAccessibilityAction({ nativeEvent: { actionName: 'kapat' } }));
    expect(onKapat).toHaveBeenCalledTimes(2);
    act(() => kap.props.onAccessibilityAction({ nativeEvent: { actionName: 'activate' } }));
    expect(onKapat).toHaveBeenCalledTimes(2);
    const baslik = r.getByRole('header');
    expect(baslik.props.accessibilityActions).toEqual(eylem);
    fireEvent(baslik, 'accessibilityAction', { nativeEvent: { actionName: 'kapat' } });
    expect(onKapat).toHaveBeenCalledTimes(3);
  });
});

describe('#873 KK7: sürükleme yakalayıcısı', () => {
  it('onKapat aynı kaldıkça yeniden çizimde aynı PanResponder; onKapat değişince yenisi', () => {
    const { r, props } = kartCiz();
    const ilk = r.getByTestId('gezi-karti').props.onResponderRelease;
    r.rerender(<GeziKarti {...props} kartlar={[...props.kartlar]} />);
    expect(r.getByTestId('gezi-karti').props.onResponderRelease).toBe(ilk);
    r.rerender(<GeziKarti {...props} onKapat={jest.fn()} />);
    expect(r.getByTestId('gezi-karti').props.onResponderRelease).not.toBe(ilk);
  });
});
