// #1511 KK2: bacak seçicisi 360 pt web'de kesilmez. Önce: panel 360 pt'de liste 2 × 16 ve sol girinti 56 düşünce segment
// 360 − 32 − 56 − 2 × 10 = 252 pt, parça başına ~71 pt kalıyordu ve web'de `adjustsFontSizeToFit` yok. Şimdi: girinti panel
// genişliğine göre daralır (360'ta 24) ve kanvastaki tek satır korunur: yazı native'deki `adjustsFontSizeToFit` gibi parçaya
// sığacak kadar küçülür. Genişlik ölçülmüş harf tablosundan (Figtree 800 `hmtx`); yalnız sığmayan parça küçülür.
import { afterEach, describe, expect, it } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { Platform, StyleSheet, Text } from 'react-native';

import { t } from '@/i18n';
import { ekstraGenislik } from '@/lib/figtreeEkstraGenislik';
import type { SeciciSecenegi } from '@/features/program/bacakSecimi';

import { BacakSegmenti, parcaMetinGenisligi, sigacakBoyut } from '../BacakSecici';
import { seciciGirintisi, SiralaListesi } from '../SiralaListesi';

const ESKI_SEGMENT_360 = 360 - 2 * 16 - 56 - 2 * 10;
const SEGMENT_360 = 360 - 2 * 16 - seciciGirintisi(360) - 2 * 10;
const segment = (panel: number) => panel - 2 * 16 - seciciGirintisi(panel) - 2 * 10;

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
    expect(ekstraGenislik(`${t('program.bacak.yurume')} · 12 dk`, 13)).toBeGreaterThan(parcaMetinGenisligi(SEGMENT_360));
  });

  it('pasif "Toplu taşıma" (11 pt) 360 pt\'de satırına sığar', () => {
    expect(ekstraGenislik(t('program.bacak.toplu'), 11)).toBeLessThanOrEqual(parcaMetinGenisligi(SEGMENT_360));
  });

  it('web 360 pt: yürüme ve araba tek satır, yalnız sığmayan küçülür (taşma yok)', () => {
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
      expect(pt).toBe(sigacakBoyut(metin, SEGMENT_360));
      expect(ekstraGenislik(metin, pt)).toBeLessThanOrEqual(sinir);
      // Ürün: 0,62 katsayısı 360'ta da ~9 pt veriyordu; ölçülmüş genişlikle ≥ 11 pt.
      expect(pt).toBeGreaterThanOrEqual(11);
    }
    // Pasif parça değişmez.
    expect(r.getByText(`${t('program.bacak.toplu')}\n${t('program.bacak.yakinda')}`)).toBeTruthy();
  });

  it('web 390 pt: "Araba · 5 dk" 13 pt kalır, "Yürüme · 12 dk" ≥ 11,5 pt; en uzun etiket ≥ 10 pt', () => {
    expect(sigacakBoyut(`${t('program.bacak.araba')} · 5 dk`, segment(390))).toBe(13);
    expect(sigacakBoyut(`${t('program.bacak.yurume')} · 12 dk`, segment(390))).toBeGreaterThanOrEqual(11.5);
    expect(sigacakBoyut(`${t('program.bacak.yurume')} · ~125 dk`, segment(360))).toBeGreaterThanOrEqual(10);
    for (const panel of [360, 375, 390, 393]) {
      const metin = `${t('program.bacak.yurume')} · 12 dk`;
      expect(ekstraGenislik(metin, sigacakBoyut(metin, segment(panel)))).toBeLessThanOrEqual(parcaMetinGenisligi(segment(panel)));
    }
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
