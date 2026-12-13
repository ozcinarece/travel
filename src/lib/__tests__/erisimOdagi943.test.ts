// #943 KK1 · KK3: web'de `erisimOdagi` `findNodeHandle` çağırmaz (react-native-web fırlatıyordu, koşu 29 adım 22); görünüm DOM
// öğesidir, odak `focus()` ile verilir. Görünüm yoksa ya da `focus` yoksa sessizce döner. Native yol değişmez.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { AccessibilityInfo, Platform, type View } from 'react-native';

import { erisimOdagi } from '../erisimOdagi';

// web'deki gibi: tutamak istenirse fırlatır. Native testlerinde bir tutamak döner.
const mockFnh = jest.fn<(g: unknown) => number | null>();
jest.mock('react-native', () => {
  const gercek = jest.requireActual<object>('react-native');
  return Object.defineProperty(Object.create(gercek), 'findNodeHandle', { value: (g: unknown) => mockFnh(g) });
});

const ILK_OS = Object.getOwnPropertyDescriptor(Platform, 'OS');
function platform(os: string) {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
}
let odak: ReturnType<typeof jest.spyOn>;
beforeEach(() => {
  mockFnh.mockReset();
  odak = jest.spyOn(AccessibilityInfo, 'setAccessibilityFocus').mockImplementation(() => undefined);
});
afterEach(() => {
  if (ILK_OS) Object.defineProperty(Platform, 'OS', ILK_OS);
  odak.mockRestore();
});

describe('#943 · erisimOdagi', () => {
  it('web: findNodeHandle çağrılmaz, DOM öğesinin focus() 1 kez çağrılır, hata fırlamaz', () => {
    platform('web');
    mockFnh.mockImplementation(() => {
      throw new Error('findNodeHandle is not supported on web');
    });
    const focus = jest.fn();
    expect(() => erisimOdagi({ focus } as unknown as View)).not.toThrow();
    expect(focus).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(mockFnh).not.toHaveBeenCalled();
    expect(odak).not.toHaveBeenCalled();
  });

  it('web: görünüm yoksa ya da focus yoksa sessizce döner', () => {
    platform('web');
    mockFnh.mockImplementation(() => {
      throw new Error('findNodeHandle is not supported on web');
    });
    expect(() => erisimOdagi(null)).not.toThrow();
    expect(() => erisimOdagi({} as unknown as View)).not.toThrow();
    expect(mockFnh).not.toHaveBeenCalled();
  });

  it.each(['ios', 'android'])('%s: yerel tutamakla ekran okuyucu odağı, focus() yok (davranış aynı)', (os) => {
    platform(os);
    mockFnh.mockReturnValue(42);
    const focus = jest.fn();
    const gorunum = { focus } as unknown as View;
    erisimOdagi(gorunum);
    expect(mockFnh).toHaveBeenCalledWith(gorunum);
    expect(odak).toHaveBeenCalledTimes(1);
    expect(odak).toHaveBeenCalledWith(42);
    expect(focus).not.toHaveBeenCalled();
  });

  it('native: görünüm yoksa ya da tutamak bulunamazsa bir şey yapmaz', () => {
    platform('android');
    mockFnh.mockReturnValue(null);
    erisimOdagi(null);
    erisimOdagi({} as unknown as View);
    expect(odak).not.toHaveBeenCalled();
  });
});
