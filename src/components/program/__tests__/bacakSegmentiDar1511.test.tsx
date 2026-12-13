// #1511 KK2: bacak seçicisi 360 pt web'de kesilmez. Önce: panel 360 pt'de liste 2 × 16 ve sol girinti 56 düşünce segment
// 360 − 32 − 56 − 2 × 10 = 252 pt, parça başına ~71 pt kalıyordu ve web'de `adjustsFontSizeToFit` yok. Şimdi: girinti panel
// genişliğine göre daralır (360'ta 24) ve sığmayan parça iki satır olur (ad, altında süre); her satır parçaya sığar.
import { afterEach, describe, expect, it } from '@jest/globals';
import { fireEvent, render, within } from '@testing-library/react-native';
import { Platform, StyleSheet, Text } from 'react-native';

import { t } from '@/i18n';
import type { SeciciSecenegi } from '@/features/program/bacakSecimi';

import { BacakSegmenti, ikiSatirMi, parcaMetinGenisligi } from '../BacakSecici';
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

const metinler = (el: ReturnType<ReturnType<typeof ciz>['getByTestId']>) =>
  within(el)
    .UNSAFE_queryAllByType(Text)
    .map((x) => x.props.children as string);

describe('#1511 KK2: 360 pt web', () => {
  it('eski girintiyle parça başına ~71 pt kalıyordu; girinti 360 pt\'de 24\'e daralır, parçaya ~82 pt kalır', () => {
    expect(Math.round(parcaMetinGenisligi(ESKI_SEGMENT_360))).toBe(71);
    expect(seciciGirintisi(360)).toBe(24);
    expect(Math.round(parcaMetinGenisligi(SEGMENT_360))).toBe(82);
    // Genişlik bilinmiyorsa ya da yetiyorsa kanvastaki 56.
    expect(seciciGirintisi(null)).toBe(56);
    expect(seciciGirintisi(430)).toBe(56);
    expect(ikiSatirMi(`${t('program.bacak.yurume')} · 12 dk`, SEGMENT_360)).toBe(true);
  });

  it('pasif "Toplu taşıma" (11 pt) 360 pt\'de satırına sığar', () => {
    expect(t('program.bacak.toplu').length * 11 * 0.62).toBeLessThanOrEqual(parcaMetinGenisligi(SEGMENT_360));
  });

  it('web 360 pt: yürüme ve araba iki satır; her satır parçaya sığar (taşma yok)', () => {
    platform('web');
    const r = ciz(SEGMENT_360);
    const sinir = parcaMetinGenisligi(SEGMENT_360);
    for (const [mod, beklenen] of [
      ['yurume', [t('program.bacak.yurume'), '12 dk']],
      ['araba', [t('program.bacak.araba'), '~5 dk']],
    ] as const) {
      const parca = r.getByTestId(`bacakParca:${mod}`);
      const satirlar = metinler(parca);
      expect(satirlar).toEqual(beklenen);
      for (const satir of satirlar) expect(satir.length * KARAKTER_PT).toBeLessThanOrEqual(sinir);
      for (const x of within(parca).UNSAFE_queryAllByType(Text)) expect(x.props.numberOfLines).toBe(1);
    }
    // İki satır 40 pt parçaya sığar.
    const sure = within(r.getByTestId('bacakParca:yurume')).getByText('12 dk');
    expect(StyleSheet.flatten(sure.props.style).lineHeight).toBe(15);
    // Pasif parça değişmez.
    expect(r.getByText(`${t('program.bacak.toplu')}\n${t('program.bacak.yakinda')}`)).toBeTruthy();
  });

  it('web geniş panel: sığıyorsa tek satır (kanvas: "Yürüme · 12 dk")', () => {
    platform('web');
    const r = ciz(600);
    expect(r.getByText(`${t('program.bacak.yurume')} · 12 dk`)).toBeTruthy();
  });

  it('native: parça tek satır, adjustsFontSizeToFit (iki satıra geçmez)', () => {
    platform('ios');
    const r = ciz(SEGMENT_360);
    const el = r.getByText(`${t('program.bacak.yurume')} · 12 dk`);
    expect(el.props.adjustsFontSizeToFit).toBe(true);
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
