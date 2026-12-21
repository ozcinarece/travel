// #1577 KK4: Plan gün listesi parmakla rahat kaysın.
// Kök neden 1 (jest çakışması): ≡ dokunur dokunmaz sürüklemeyi başlatıp kaydırmayı kapatıyordu; sağ başparmakla kaydırırken ≡
// sütununa (40 pt) değmek satırı kaldırıyordu. Artık kısa tutuş (`TUTMA_MS`) gerekir; öncesinde parmak kayarsa liste kayar.
// Kök neden 2 (iç içe kaydırma): kaymış listede başlayan aşağı sürükleme, liste en üste varınca aynı hareketle paneli indiriyordu.
// Plan panelinde (`govdeYalnizUstten`) gövdeden çekiş yalnız dokunuş anında liste en üstteyse başlar.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';
import { ScrollView, Text } from 'react-native';

import { CekmeTakibi, cekmeKarari } from '@/components/ui/sayfaCekme';

import { SiralaListesi, TUTMA_MS, TUTMA_TOLERANS, type SiralaSatiri } from '../SiralaListesi';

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
];

const ciz = (onTasi = jest.fn<(a: number, b: number) => void>()) => {
  const r = render(<SiralaListesi satirlar={satirlar} bas={<Text>Başlangıç</Text>} yukseklik={600} onTasi={onTasi} onSatirBas={() => undefined} />);
  return { r, h: r.getAllByLabelText(/sürükle/i)[1].props, onTasi };
};
const kaydirmaAcik = (r: ReturnType<typeof render>) => r.UNSAFE_getByType(ScrollView).props.scrollEnabled;

afterEach(() => {
  jest.useRealTimers();
});

describe('#1577 KK4 · ≡ kaydırmayı bozmaz', () => {
  it('dokunur dokunmaz sürükleme başlamaz, kaydırma açık kalır', () => {
    jest.useFakeTimers();
    const { r, h } = ciz();
    act(() => h.onResponderGrant(dokunus(300, 300, 1)));
    expect(kaydirmaAcik(r)).toBe(true);
    act(() => {
      jest.advanceTimersByTime(TUTMA_MS - 1);
    });
    expect(kaydirmaAcik(r)).toBe(true);
  });

  it('tutuş dolmadan parmak kayarsa (kaydırma) sürükleme hiç başlamaz, sıra değişmez', () => {
    jest.useFakeTimers();
    const { r, h, onTasi } = ciz();
    act(() => h.onResponderGrant(dokunus(300, 300, 1)));
    act(() => h.onResponderMove(dokunus(300 - TUTMA_TOLERANS - 4, 300, 2)));
    act(() => {
      jest.advanceTimersByTime(TUTMA_MS * 3);
    });
    act(() => h.onResponderMove(dokunus(100, 300, 3)));
    act(() => h.onResponderRelease(dokunus(100, 300, 4)));
    expect(kaydirmaAcik(r)).toBe(true);
    expect(onTasi).not.toHaveBeenCalled();
  });

  it('yerel kaydırma dokunuşu alırsa (sonlandırma) sürükleme başlamaz; tutuşta dokunuş bırakılabilir, sürüklerken bırakılmaz', () => {
    jest.useFakeTimers();
    const { r, h } = ciz();
    act(() => h.onResponderGrant(dokunus(300, 300, 1)));
    expect(h.onResponderTerminationRequest(dokunus(300, 300, 2))).toBe(true);
    act(() => h.onResponderTerminate(dokunus(300, 300, 2)));
    act(() => {
      jest.advanceTimersByTime(TUTMA_MS * 2);
    });
    expect(kaydirmaAcik(r)).toBe(true);
    // Yeni dokunuş, tutuş doldu: sürükleme başladı, kaydırma kapandı ve dokunuş artık bırakılmaz.
    const h2 = r.getAllByLabelText(/sürükle/i)[1].props;
    act(() => h2.onResponderGrant(dokunus(300, 300, 3)));
    act(() => {
      jest.advanceTimersByTime(TUTMA_MS);
    });
    expect(kaydirmaAcik(r)).toBe(false);
    expect(h2.onResponderTerminationRequest(dokunus(300, 300, 4))).toBe(false);
    act(() => h2.onResponderRelease(dokunus(300, 300, 5)));
    expect(kaydirmaAcik(r)).toBe(true);
  });

  it('küçük titreme (tolerans içinde) tutuşu bozmaz', () => {
    jest.useFakeTimers();
    const { r, h } = ciz();
    act(() => h.onResponderGrant(dokunus(300, 300, 1)));
    act(() => h.onResponderMove(dokunus(300 - TUTMA_TOLERANS + 2, 300, 2)));
    act(() => {
      jest.advanceTimersByTime(TUTMA_MS);
    });
    expect(kaydirmaAcik(r)).toBe(false);
  });
});

describe('#1577 KK4 · liste kayarken panel kademesinden oynamaz', () => {
  it('karar: kaymış listede başlayan aşağı hareket bırakılır (liste kayar), en üstte başlayan sayfayı taşır', () => {
    expect(cekmeKarari({ dx: 0, dy: 20, icerikY: 0, kilitli: false, kaymistaBasladi: true })).toBe('birak');
    expect(cekmeKarari({ dx: 0, dy: 20, icerikY: 0, kilitli: false })).toBe('basla');
    expect(cekmeKarari({ dx: 0, dy: 20, icerikY: 120, kilitli: false })).toBe('bekle');
  });
  it('takip (yalnız üstten): dokunuşta liste kaymışsa, liste aynı hareketle en üste varsa da sayfa başlamaz', () => {
    const k = new CekmeTakibi(true);
    k.icerikY = 200;
    k.dokunma(0, 300);
    expect(k.hareket(0, 320)).toBe('birak');
    k.icerikY = 0;
    expect(k.hareket(0, 400)).toBe('birak');
    // Yeni dokunuş en üstte: aşağı çekiş paneli indirebilir.
    k.dokunma(0, 300);
    expect(k.hareket(0, 320)).toBe('basla');
  });
  it('eski davranış (modal sayfalar, varsayılan): liste en üste varınca aynı hareketle sayfa taşınır', () => {
    const k = new CekmeTakibi();
    k.icerikY = 200;
    k.dokunma(0, 300);
    expect(k.hareket(0, 320)).toBe('bekle');
    k.icerikY = 0;
    expect(k.hareket(0, 330)).toBe('basla');
  });
});
