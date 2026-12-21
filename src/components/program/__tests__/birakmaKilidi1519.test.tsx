// #1519 KK1: sıranın değişmeyeceği bilinen durumda (aynı yere bırakma, ebeveynin erken dönüşü, bırakılan satırın listeden
// gitmesi) bırakılan satırın dönüşümü hemen kalkar; yeni sürükleme beklemeden başlar, kaydırma açılır. 1 sn kilit yalnız
// sonucu bilinmeyen kayıtta kalır (birakmaOturma1511.test.tsx son test).
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render } from '@testing-library/react-native';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { SURE } from '@/ui/hareketTemel';

import { ARA_YUKSEKLIK, SiralaListesi, type SiralaSatiri, TUTMA_MS } from '../SiralaListesi';

jest.mock('@/ui/hareketTemel', () => ({ ...jest.requireActual<object>('@/ui/hareketTemel'), hareketiAzaltMi: () => false }));

/** #1577 KK4: ≡ sürüklemesi kısa tutuşla başlar (dokunma + `TUTMA_MS`). */
const tut = (h: { [k: string]: any }, e: unknown) => {
  h.onResponderGrant(e);
  jest.advanceTimersByTime(TUTMA_MS);
};

function dokunus(pageY: number, baslangicY: number, zaman: number) {
  const touch = { touchActive: true, startPageX: 0, startPageY: baslangicY, startTimeStamp: 0, currentPageX: 0, currentPageY: pageY, currentTimeStamp: zaman, previousPageX: 0, previousPageY: baslangicY, previousTimeStamp: zaman - 1 };
  return {
    nativeEvent: { pageX: 0, pageY, touches: [{ pageX: 0, pageY }], changedTouches: [{ pageX: 0, pageY }], timestamp: zaman, identifier: 0 },
    touchHistory: { numberActiveTouches: 1, indexOfSingleActiveTouch: 0, mostRecentTimeStamp: zaman, touchBank: [touch] },
  };
}

const satirlar: SiralaSatiri[] = [
  { id: 'a', ad: 'Müze', saat: '09:30', alt: 'Müze · 1 sa', numara: 1 },
  { id: 'b', ad: 'Park', saat: '10:42', alt: 'Park · 1 sa', numara: 2, bacak: { metin: '12 dk · 900 m', ikon: 'yurume' } },
  { id: 'c', ad: 'Kafe', saat: '11:54', alt: 'Kafe · 1 sa', numara: 3, bacak: { metin: '6 dk · 450 m', ikon: 'yurume' } },
];
const baskaGun: SiralaSatiri[] = [
  { id: 'x', ad: 'Han', saat: '09:30', alt: 'Han · 1 sa', numara: 1 },
  { id: 'y', ad: 'Köprü', saat: '10:42', alt: 'Köprü · 1 sa', numara: 2, bacak: { metin: '8 dk · 600 m', ikon: 'yurume' } },
  { id: 'z', ad: 'Çarşı', saat: '11:54', alt: 'Çarşı · 1 sa', numara: 3, bacak: { metin: '5 dk · 400 m', ikon: 'yurume' } },
];

const liste = (onTasi: (a: number, b: number) => boolean | void, s = satirlar) => (
  <SiralaListesi satirlar={s} bas={<Text>Başlangıç</Text>} yukseklik={600} onTasi={onTasi} onSatirBas={() => undefined} />
);

/** Başlangıç 40; her satır 50 (ilk durağın önünde aralık yok, sonrakilerde 38). */
function ciz(onTasi: (a: number, b: number) => boolean | void) {
  const r = render(liste(onTasi));
  let y = 40;
  satirlar.forEach((x, i) => {
    const h = (i > 0 ? ARA_YUKSEKLIK : 0) + 50;
    fireEvent(r.getByTestId(`siraYuva:${x.id}`), 'layout', { nativeEvent: { layout: { x: 0, y, width: 358, height: h } } });
    y += h;
  });
  return r;
}
const tutamac = (r: ReturnType<typeof render>, i: number) => r.getAllByLabelText(/sürükle/i)[i].props;

const tutulanKayma = (r: ReturnType<typeof render>) => {
  for (const x of r.UNSAFE_root.findAll((n) => !!n.props.style)) {
    const st = StyleSheet.flatten(x.props.style) as { transform?: { translateY?: unknown }[] } | undefined;
    const ty = st?.transform?.[0]?.translateY;
    if (ty !== undefined) return typeof ty === 'number' ? ty : (ty as { __getValue: () => number }).__getValue();
  }
  return undefined;
};
const kaydirmaAcik = (r: ReturnType<typeof render>) => r.UNSAFE_getByType(ScrollView).props.scrollEnabled;

/** Üçüncü satırı (c) ilk sıraya sürükleyip bırakır; kayma animasyonu biter. */
function ilkSirayaBirak(r: ReturnType<typeof render>) {
  const h = tutamac(r, 2);
  act(() => tut(h, dokunus(300, 300, 1)));
  act(() => h.onResponderMove(dokunus(150, 300, 2)));
  act(() => h.onResponderRelease(dokunus(150, 300, 3)));
  act(() => {
    jest.advanceTimersByTime(SURE.liste + 16);
  });
}

afterEach(() => {
  jest.useRealTimers();
});

describe('#1519 KK1: sıra değişmeyecekse bırakma kilidi yok', () => {
  it('aynı yere bırakınca dönüşüm hemen kalkar, kaydırma açılır, yeni sürükleme hemen başlar', () => {
    jest.useFakeTimers();
    const onTasi = jest.fn<(a: number, b: number) => void>();
    const r = ciz(onTasi);
    const h = tutamac(r, 1);
    act(() => tut(h, dokunus(300, 300, 1)));
    act(() => h.onResponderMove(dokunus(310, 300, 2)));
    expect(kaydirmaAcik(r)).toBe(false);
    act(() => h.onResponderRelease(dokunus(310, 300, 3)));
    expect(onTasi).not.toHaveBeenCalled();
    expect(tutulanKayma(r)).toBeUndefined();
    expect(kaydirmaAcik(r)).toBe(true);
    // Zaman ilerlemeden başka bir satır tutulabilir.
    act(() => tut(tutamac(r, 0), dokunus(100, 100, 4)));
    expect(tutulanKayma(r)).toBe(0);
  });

  it('ebeveyn erken döner (`false`): kayma biter bitmez dönüşüm kalkar, 1 sn beklemeden yeni sürükleme başlar', () => {
    jest.useFakeTimers();
    const onTasi = jest.fn<(a: number, b: number) => boolean>(() => false);
    const r = ciz(onTasi);
    ilkSirayaBirak(r);
    expect(onTasi).toHaveBeenCalledWith(2, 0);
    expect(tutulanKayma(r)).toBeUndefined();
    expect(kaydirmaAcik(r)).toBe(true);
    act(() => tut(tutamac(r, 2), dokunus(300, 300, 4)));
    expect(tutulanKayma(r)).toBe(0);
  });

  it('bırakılan satır listeden gider (bu sırada gün değişti): dönüşüm ve kilit hemen kalkar', () => {
    jest.useFakeTimers();
    const r = ciz(() => undefined);
    ilkSirayaBirak(r);
    // Sonucu bilinmeyen kayıt: satır hedefte bekliyor.
    expect(tutulanKayma(r)).toBeDefined();
    r.rerender(liste(() => undefined, baskaGun));
    act(() => {
      jest.advanceTimersByTime(0);
    });
    expect(tutulanKayma(r)).toBeUndefined();
    expect(kaydirmaAcik(r)).toBe(true);
    act(() => tut(tutamac(r, 0), dokunus(100, 100, 4)));
    expect(tutulanKayma(r)).toBe(0);
  });
});
