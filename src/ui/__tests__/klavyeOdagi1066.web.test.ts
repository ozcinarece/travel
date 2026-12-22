// #1066 KK3: dokunmatik web'de (pointer: coarse) sanal klavyenin tuşları odak çerçevesini açmaz; yalnız Tab açar.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

type Modul = typeof import('../klavyeOdagi');

function yukle(dokunmatik: boolean): Modul {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (q: string) => ({ matches: dokunmatik && q === '(pointer: coarse)', media: q, addEventListener() {}, removeEventListener() {} }),
  });
  let m: Modul | undefined;
  // Modül dinleyicilerini yüklenince kurar; her vaka kendi kopyasıyla başlar.
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- yalıtılmış modül kopyası için
    m = require('../klavyeOdagi') as Modul;
  });
  return m!;
}

const tus = (key: string, ek: Partial<KeyboardEventInit> = {}) =>
  document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...ek }));
const dokun = () => document.dispatchEvent(new Event('pointerdown', { bubbles: true }));

afterEach(() => {
  dokun();
});

describe('#1066 KK3 klavyeIleOdak (web)', () => {
  it('dokunmatik cihazda harf, Enter ve silme tuşu çerçeve açmaz', () => {
    const { klavyeIleOdak } = yukle(true);
    dokun();
    for (const k of ['a', 'Enter', 'Backspace', ' ']) {
      tus(k);
      expect(klavyeIleOdak()).toBe(false);
    }
  });

  it('dokunmatik cihazda Tab ve Shift+Tab çerçeveyi açar; dokunuş kapatır', () => {
    const { klavyeIleOdak } = yukle(true);
    tus('Tab');
    expect(klavyeIleOdak()).toBe(true);
    dokun();
    expect(klavyeIleOdak()).toBe(false);
    tus('Tab', { shiftKey: true });
    expect(klavyeIleOdak()).toBe(true);
  });

  it('fareli cihazda bugünkü gibi her tuş (değiştiricisiz) çerçeveyi açar', () => {
    const { klavyeIleOdak } = yukle(false);
    tus('a');
    expect(klavyeIleOdak()).toBe(true);
    dokun();
    tus('c', { metaKey: true });
    expect(klavyeIleOdak()).toBe(false);
  });
});

describe('#1066 KK3 klavyeTusuSayilir', () => {
  const { klavyeTusuSayilir } = jest.requireActual<Modul>('../klavyeOdagi');
  const e = (key: string, ek: Partial<{ metaKey: boolean; ctrlKey: boolean; altKey: boolean }> = {}) => ({ key, metaKey: false, ctrlKey: false, altKey: false, ...ek });
  it('dokunmatikte yalnız Tab; değiştiricili tuş hiçbir zaman', () => {
    expect(klavyeTusuSayilir(e('Tab'), true)).toBe(true);
    expect(klavyeTusuSayilir(e('Enter'), true)).toBe(false);
    expect(klavyeTusuSayilir(e('a'), false)).toBe(true);
    expect(klavyeTusuSayilir(e('Tab', { ctrlKey: true }), false)).toBe(false);
  });
});
