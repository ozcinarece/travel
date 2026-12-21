// #1511 KK3: ilk sıraya (ve her sıraya) bırakınca liste zıplamaz. Tutulan satır önce bırakılacağı yere kayar, sonra sıra değişir;
// satır yeni yerinde, kaymanın bittiği noktada çizilir. Bacaksız ilk durağın önünde aralık yoktur (#1447 KK2): eskiden satır
// bırakılınca bu fark kadar (~38 pt'nin yarısı ile tamamı arası) sıçrıyordu.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render } from '@testing-library/react-native';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { SURE } from '@/ui/hareketTemel';

import { ARA_YUKSEKLIK, birakmaKaymasi, SiralaListesi, type SiralaSatiri, type Yuva, TUTMA_MS } from '../SiralaListesi';

let mockAzalt = false;
jest.mock('@/ui/hareketTemel', () => ({ ...jest.requireActual<object>('@/ui/hareketTemel'), hareketiAzaltMi: () => mockAzalt }));

const BAS = 40;

/** Liste düzeni: başlangıç satırı, sonra her durak = (aralık 38: ilk durakta yalnız `ilkAra` ise) + satır. */
function yerlesim(satirH: number[], ilkAra: boolean): Yuva[] {
  let y = BAS;
  return satirH.map((h, i) => {
    const yuva = { y, h: (i > 0 || ilkAra ? ARA_YUKSEKLIK : 0) + h };
    y += yuva.h;
    return yuva;
  });
}
/** Satırın görünen üst kenarı (aralığın altı). */
const gorunenUst = (yuvalar: Yuva[], i: number, ilkAra: boolean) => yuvalar[i].y + (i > 0 || ilkAra ? ARA_YUKSEKLIK : 0);

describe('#1511 KK3: birakmaKaymasi — satır kaymanın bittiği yerde çizilir', () => {
  const yukseklikler = [50, 69, 50, 88];
  for (const ilkAra of [false, true]) {
    it(`${ilkAra ? 'otelli gün (ilk durağın bacağı var)' : 'otelsiz gün (ilk durağın önünde aralık yok)'}: her başlangıç → hedef`, () => {
      const once = yerlesim(yukseklikler, ilkAra);
      for (let b = 0; b < yukseklikler.length; b++) {
        for (let h = 0; h < yukseklikler.length; h++) {
          if (b === h) continue;
          const sira = yukseklikler.slice();
          const [x] = sira.splice(b, 1);
          sira.splice(h, 0, x);
          const sonra = yerlesim(sira, ilkAra);
          const kayma = birakmaKaymasi(b, h, once, ilkAra)!;
          expect([b, h, gorunenUst(once, b, ilkAra) + kayma]).toEqual([b, h, gorunenUst(sonra, h, ilkAra)]);
        }
      }
    });
  }
  it('ölçüm yoksa ya da yer değişmiyorsa null', () => {
    expect(birakmaKaymasi(1, 1, yerlesim([50, 50], false))).toBeNull();
    expect(birakmaKaymasi(1, 0, [])).toBeNull();
  });
});

// Sürükleme jesti (PanResponder) için dokunuş geçmişi.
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

/**
 * Ebeveyn gibi: `onTasi` yeni sırayı sonraki bir görevde yazar (TanStack Query gözlemcilere `setTimeout(0)` ile haber verir;
 * testte arayı görmek için 50 ms).
 */
function Ebeveyn({ onTasi }: { onTasi: (a: number, b: number) => void }) {
  const [liste, setListe] = useState(satirlar);
  return (
    <SiralaListesi
      satirlar={liste}
      bas={<Text>Başlangıç</Text>}
      yukseklik={600}
      onTasi={(a, b) => {
        onTasi(a, b);
        setTimeout(() =>
          setListe((l) => {
            const y = l.slice();
            const [x] = y.splice(a, 1);
            y.splice(b, 0, x);
            return y;
          }),
          50,
        );
      }}
      onSatirBas={() => undefined}
    />
  );
}

function ciz(onTasi: (a: number, b: number) => void) {
  const r = render(<Ebeveyn onTasi={onTasi} />);
  // Otelsiz gün: a'nın önünde aralık yok.
  const yuvalar = yerlesim([50, 50, 50], false);
  satirlar.forEach((x, i) =>
    fireEvent(r.getByTestId(`siraYuva:${x.id}`), 'layout', { nativeEvent: { layout: { x: 0, y: yuvalar[i].y, width: 358, height: yuvalar[i].h } } }),
  );
  const tutamac = r.getAllByLabelText(/sürükle/i)[2];
  return { r, tutamac, yuvalar };
}

const sira = (r: ReturnType<typeof render>) => r.getAllByTestId(/^siraYuva:/).map((x) => String(x.props.testID).slice(9));

/** Tutulan satırın (Animated.View) translateY'si; tutulan yoksa undefined. */
const tutulanKayma = (r: ReturnType<typeof render>) => {
  for (const x of r.UNSAFE_root.findAll((n) => !!n.props.style)) {
    const st = StyleSheet.flatten(x.props.style) as { transform?: { translateY?: unknown }[] } | undefined;
    const ty = st?.transform?.[0]?.translateY;
    if (ty !== undefined) return typeof ty === 'number' ? ty : (ty as { __getValue: () => number }).__getValue();
  }
  return undefined;
};

afterEach(() => {
  mockAzalt = false;
  jest.useRealTimers();
});

describe('#1511 KK3: bırakma — önce yerine oturur, sonra sıra değişir', () => {
  it('üçüncü durak ilk sıraya: sıra değişikliği kayma bittikten sonra; kayma tam ilk satırın yeri', () => {
    jest.useFakeTimers();
    const onTasi = jest.fn();
    const { r, tutamac, yuvalar } = ciz(onTasi);
    const h = tutamac.props;
    act(() => {
      tut(h, dokunus(300, 300, 1));
    });
    act(() => {
      h.onResponderMove(dokunus(150, 300, 2));
    });
    expect(tutulanKayma(r)).toBe(-150);
    act(() => {
      h.onResponderRelease(dokunus(150, 300, 3));
    });
    // Bırakır bırakmaz sıra değişmez (satır yerine kayıyor, dönüşüm duruyor).
    expect(onTasi).not.toHaveBeenCalled();
    expect(tutulanKayma(r)).toBeDefined();
    // Kayma bitti: sıra değişikliği istendi ama ebeveyn henüz çizmedi. Satır eski sırada, dönüşümle tam a'nın yerinde durur
    // (eski yerine dönmez): c'nin görünen üstü (aralık altı) → a'nın yuvasının başı (aralıksız).
    const beklenen = yuvalar[0].y - (yuvalar[2].y + ARA_YUKSEKLIK);
    act(() => {
      jest.advanceTimersByTime(SURE.liste + 16);
    });
    expect(onTasi).toHaveBeenCalledWith(2, 0);
    expect(onTasi).toHaveBeenCalledTimes(1);
    expect(sira(r)).toEqual(['a', 'b', 'c']);
    expect(tutulanKayma(r)).toBe(beklenen);
    // Ebeveyn yeni sırayı çizdiği işlemede dönüşüm kalkar.
    act(() => {
      jest.advanceTimersByTime(50);
    });
    expect(sira(r)).toEqual(['c', 'a', 'b']);
    expect(tutulanKayma(r)).toBeUndefined();
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(onTasi).toHaveBeenCalledTimes(1);
  });

  it('hareketi azalt: anında yerine, sıra hemen değişir', () => {
    jest.useFakeTimers();
    mockAzalt = true;
    const onTasi = jest.fn();
    const { tutamac } = ciz(onTasi);
    const h = tutamac.props;
    act(() => {
      tut(h, dokunus(300, 300, 1));
    });
    act(() => {
      h.onResponderMove(dokunus(150, 300, 2));
    });
    act(() => {
      h.onResponderRelease(dokunus(150, 300, 3));
    });
    expect(onTasi).toHaveBeenCalledWith(2, 0);
  });

  it('sıra değişmezse (kayıt hatası) dönüşüm en geç 1 sn sonra kalkar, yeni sürükleme başlayabilir', () => {
    jest.useFakeTimers();
    const r = render(<SiralaListesi satirlar={satirlar} bas={<Text>Başlangıç</Text>} yukseklik={600} onTasi={() => undefined} onSatirBas={() => undefined} />);
    const yuvalar = yerlesim([50, 50, 50], false);
    satirlar.forEach((x, i) => fireEvent(r.getByTestId(`siraYuva:${x.id}`), 'layout', { nativeEvent: { layout: { x: 0, y: yuvalar[i].y, width: 358, height: yuvalar[i].h } } }));
    const h = r.getAllByLabelText(/sürükle/i)[2].props;
    act(() => tut(h, dokunus(300, 300, 1)));
    act(() => h.onResponderMove(dokunus(150, 300, 2)));
    act(() => h.onResponderRelease(dokunus(150, 300, 3)));
    act(() => {
      jest.advanceTimersByTime(SURE.liste + 16);
    });
    expect(tutulanKayma(r)).toBeDefined();
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(tutulanKayma(r)).toBeUndefined();
    act(() => tut(h, dokunus(300, 300, 4)));
    expect(tutulanKayma(r)).toBe(0);
  });
});
