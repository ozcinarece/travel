// #921: HareketliModal — kapanış solmayla biter, kapanırken yeniden açılırsa kapanmaz (yarış), `onShow` giriş bitince bir kez,
// koşullu çizilen sayfalar için kapanış tutucu.
import { describe, expect, it, jest } from '@jest/globals';
import { act, render, renderHook } from '@testing-library/react-native';
import { Modal, Text } from 'react-native';

import { HareketliModal, useKapanisTutucu } from '@/components/ui/HareketliModal';

const reanimated = jest.requireMock<{ withTiming: (v: number, c: unknown, cb?: (b: boolean) => void) => number }>('react-native-reanimated');

describe('#921 HareketliModal', () => {
  it('kapanır ve yeniden açılır; içerik yeniden çizilir', () => {
    const r = render(
      <HareketliModal visible>
        <Text>icerik</Text>
      </HareketliModal>,
    );
    expect(r.getByText('icerik')).toBeTruthy();
    r.rerender(
      <HareketliModal visible={false}>
        <Text>icerik</Text>
      </HareketliModal>,
    );
    expect(r.queryByText('icerik')).toBeNull();
    r.rerender(
      <HareketliModal visible>
        <Text>icerik</Text>
      </HareketliModal>,
    );
    expect(r.getByText('icerik')).toBeTruthy();
  });

  it('yarış: kapanış hareketi bitmeden yeniden açılırsa, geç gelen "bitti" modalı kapatmaz', () => {
    let bitir: ((b: boolean) => void) | undefined;
    const asil = reanimated.withTiming;
    const sahte = jest.spyOn(reanimated, 'withTiming').mockImplementation((v, c, cb) => {
      // Yalnız kapanış (0'a giden) bekletilir; giriş hareketleri hemen biter.
      if (v === 0 && cb) {
        bitir = cb;
        return v;
      }
      return asil(v, c, cb);
    });
    try {
      const r = render(
        <HareketliModal visible>
          <Text>icerik</Text>
        </HareketliModal>,
      );
      r.rerender(
        <HareketliModal visible={false}>
          <Text>icerik</Text>
        </HareketliModal>,
      );
      // Hareket sürüyor: modal hâlâ çizili.
      expect(r.getByText('icerik')).toBeTruthy();
      r.rerender(
        <HareketliModal visible>
          <Text>icerik</Text>
        </HareketliModal>,
      );
      act(() => bitir?.(true));
      expect(r.getByText('icerik')).toBeTruthy();
      expect(r.UNSAFE_getByType(Modal).props.visible).toBe(true);
    } finally {
      sahte.mockRestore();
    }
  });

  it('`onShow` yerel gösterim ve giriş hareketi bitince bir kez çağrılır', () => {
    const onShow = jest.fn();
    const r = render(
      <HareketliModal visible onShow={onShow} tur="tamEkran">
        <Text>icerik</Text>
      </HareketliModal>,
    );
    const modal = r.UNSAFE_getByType(Modal);
    act(() => (modal.props as { onShow: () => void }).onShow());
    act(() => (modal.props as { onShow: () => void }).onShow());
    expect(onShow).toHaveBeenCalledTimes(1);
  });

  it('`onShow` giriş hareketi bitmeden çağrılmaz', () => {
    let bitir: ((b: boolean) => void) | undefined;
    const sahte = jest.spyOn(jest.requireMock<{ withSpring: (v: number, c: unknown, cb?: (b: boolean) => void) => number }>('react-native-reanimated'), 'withSpring').mockImplementation((v, _c, cb) => {
      bitir = cb;
      return v;
    });
    try {
      const onShow = jest.fn();
      const r = render(
        <HareketliModal visible onShow={onShow} tur="tamEkran">
          <Text>icerik</Text>
        </HareketliModal>,
      );
      act(() => (r.UNSAFE_getByType(Modal).props as { onShow: () => void }).onShow());
      expect(onShow).not.toHaveBeenCalled();
      act(() => bitir?.(true));
      expect(onShow).toHaveBeenCalledTimes(1);
    } finally {
      sahte.mockRestore();
    }
  });

  it('kapanış tutucu: son değeri tutar, her yeni açılışta anahtar artar', () => {
    const h = renderHook(({ d }: { d: string | null }) => useKapanisTutucu(d), { initialProps: { d: 'a' as string | null } });
    expect(h.result.current).toEqual({ son: 'a', acik: true, anahtar: 0 });
    h.rerender({ d: null });
    expect(h.result.current).toEqual({ son: 'a', acik: false, anahtar: 0 });
    h.rerender({ d: 'b' });
    expect(h.result.current).toMatchObject({ son: 'b', acik: true, anahtar: 1 });
  });
});
