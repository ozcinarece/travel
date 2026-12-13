// #1511 KK2: bacak seçicisi 360 pt web'de kesilmez. Önce: panel 360 pt'de liste 2 × 16 ve sol girinti 56 düşünce segment
// 360 − 32 − 56 − 2 × 10 = 252 pt, parça başına ~71 pt kalıyordu ve web'de `adjustsFontSizeToFit` yok. Şimdi: girinti panel
// genişliğine göre daralır (360'ta 24) ve kanvastaki tek satır korunur: yazı native'deki `adjustsFontSizeToFit` gibi parçaya
// sığacak kadar küçülür.
import { afterEach, describe, expect, it } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { Platform, StyleSheet, Text } from 'react-native';

import { t } from '@/i18n';
import type { SeciciSecenegi } from '@/features/program/bacakSecimi';

import { BacakSegmenti, parcaMetinGenisligi, sigacakBoyut } from '../BacakSecici';
import { seciciGirintisi, SiralaListesi } from '../SiralaListesi';

const ESKI_SEGMENT_360 = 360 - 2 * 16 - 56 - 2 * 10;
const SEGMENT_360 = 360 - 2 * 16 - seciciGirintisi(360) - 2 * 10;
const KARAKTER_PT = 13 * 0.62;

const secenekler: SeciciSecenegi[] = [
  { mod: 'yurume', dk: 12, kestirim: false, secili: true, pasif: false },
  { mod: 'araba', dk: 5, kestirim: true, secili: false, pasif: false },
  { mod: 'toplu', dk: null, kestirim: false, secili: false, pasif: true },
];

const onceki = Platform.OS;
const platform = (os: typeof Platform.OS) => Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
afterEach(() => {
  platform(onceki);
});

function ciz(genislik: number) {
  const r = render(<BacakSegmenti mesafe="900 m" secenekler={secenekler} onSec={() => undefined} />);
  fireEvent(r.getByTestId('bacakSegmenti'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: genislik, height: 46 } } });
  return r;
}

const boyut = (el: { props: Record<string, unknown> }) => (StyleSheet.flatten(el.props.style as never) as { fontSize: number }).fontSize;

describe('#1511 KK2: 360 pt web', () => {
  it('eski girintiyle parça başına ~71 pt kalıyordu; girinti 360 pt\'de 24\'e daralır, parçaya ~82 pt kalır', () => {
    expect(Math.round(parcaMetinGenisligi(ESKI_SEGMENT_360))).toBe(71);
    expect(seciciGirintisi(360)).toBe(24);
    expect(Math.round(parcaMetinGenisligi(SEGMENT_360))).toBe(82);
    // Genişlik bilinmiyorsa ya da yetiyorsa kanvastaki 56.
    expect(seciciGirintisi(null)).toBe(56);
    expect(seciciGirintisi(430)).toBe(56);
    // 13 pt'de "Yürüme · 12 dk" sığmaz.
    expect(`${t('program.bacak.yurume')} · 12 dk`.length * KARAKTER_PT).toBeGreaterThan(parcaMetinGenisligi(SEGMENT_360));
  });

  it('pasif "Toplu taşıma" (11 pt) 360 pt\'de satırına sığar', () => {
    expect(t('program.bacak.toplu').length * 11 * 0.62).toBeLessThanOrEqual(parcaMetinGenisligi(SEGMENT_360));
  });

  it('web 360 pt: yürüme ve araba tek satır, yazı parçaya sığacak kadar küçülür (taşma yok)', () => {
    platform('web');
    const r = ciz(SEGMENT_360);
    const sinir = parcaMetinGenisligi(SEGMENT_360);
    for (const [mod, metin] of [
      ['yurume', `${t('program.bacak.yurume')} · 12 dk`],
      ['araba', `${t('program.bacak.araba')} · ~5 dk`],
    ] as const) {
      const el = r.getByTestId(`bacakParca:${mod}`);
      expect(el.props.children).toBe(metin);
      expect(el.props.numberOfLines).toBe(1);
      const pt = boyut(el);
      expect(pt).toBeLessThan(13);
      expect(pt).toBe(sigacakBoyut(metin, SEGMENT_360));
      expect(metin.length * KARAKTER_PT * (pt / 13)).toBeLessThanOrEqual(sinir);
    }
    // Pasif parça değişmez.
    expect(r.getByText(`${t('program.bacak.toplu')}\n${t('program.bacak.yakinda')}`)).toBeTruthy();
  });

  it('web geniş panel: sığıyorsa kanvastaki 13 pt', () => {
    platform('web');
    const r = ciz(600);
    expect(boyut(r.getByText(`${t('program.bacak.yurume')} · 12 dk`))).toBe(13);
  });

  it('native: ölçmez, adjustsFontSizeToFit küçültür (13 pt stil değişmez)', () => {
    platform('ios');
    const r = ciz(SEGMENT_360);
    const el = r.getByText(`${t('program.bacak.yurume')} · 12 dk`);
    expect(el.props.adjustsFontSizeToFit).toBe(true);
    expect(boyut(el)).toBe(13);
  });
});

describe('#1511 KK2: açık bacağın seçici kabı panel genişliğine göre girer', () => {
  const satirlar = [
    { id: 'a', ad: 'Müze', saat: '09:30', alt: 'Müze · 1 sa', numara: 1 },
    { id: 'b', ad: 'Park', saat: '10:42', alt: 'Park · 1 sa', numara: 2, bacak: { metin: '12 dk · 900 m', ikon: 'yurume' as const, id: 'a>b' } },
  ];
  const kap = (genislik: number) => {
    const r = render(
      <SiralaListesi satirlar={satirlar} bas={<Text>Başlangıç</Text>} yukseklik={600} onTasi={() => undefined} onSatirBas={() => undefined} acikBacakId="a>b" bacakSecici={<Text>seçici</Text>} />,
    );
    // Dış kap panelin genişliğini ölçer.
    fireEvent(r.UNSAFE_root.findAll((x) => typeof x.props.onLayout === 'function' && x.props.collapsable === false)[0], 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: genislik, height: 600 } },
    });
    return StyleSheet.flatten(r.getByTestId('bacakSeciciKap').props.style).paddingLeft;
  };
  it('360 pt: 24; 430 pt: kanvastaki 56', () => {
    expect(kap(360)).toBe(24);
    expect(kap(430)).toBe(56);
  });
});
