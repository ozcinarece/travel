/**
 * @jest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, type ReactNode } from 'react';

import { MekanEkleKutusu } from '../MekanEkleKutusu';

// #1557 KK1: BO "Mekan ekle" seçiminin Details isteği `detayIstegi` ile gider. 429 (`GunlukSinir`) sunucuda Google'dan önce
// reddedilir, oturum kapanmaz: sonraki öneriler aynı jetonla gider. Hata (502) ya da boş sonuçta Details Google'a gitti,
// jeton yenilenir. 429 ayrımı kaldırılırsa (her seçimde yenileme) ilk vaka düşer.
const mockOneriJetonlari: string[] = [];
let mockSayac = 0;
let mockDetay: () => Promise<unknown[]> = async () => [];
jest.mock('@/features/yerler/api', () => {
  class GunlukSinir extends Error {}
  return {
    GunlukSinir,
    yeniOturumJetonu: () => `jeton-${++mockSayac}`,
    linkGibiMi: () => false,
    linkCoz: async () => ({ yer: undefined }),
    hafifOnbellek: { yaz: () => undefined, oku: () => undefined },
    hafifYerler: () => mockDetay(),
    useOneriler: (_anahtar: string, girdi: string, oturum: string) => {
      if (girdi) mockOneriJetonlari.push(oturum);
      return { data: girdi ? [{ place_id: 'ChIJ-ornek', ana: girdi, ikincil: 'Kadıköy', tipler: ['cafe'] }] : [], isFetching: false };
    },
  };
});
const { GunlukSinir } = jest.requireMock<{ GunlukSinir: new () => Error }>('@/features/yerler/api');

// Projede @types/react-dom yok; yalnız bu testin kullandığı kadarı.
type Root = { render: (n: ReactNode) => void; unmount: () => void };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createRoot } = require('react-dom/client') as { createRoot: (el: Element) => Root };

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.scrollIntoView = () => {};

const yaz = (alan: HTMLInputElement, deger: string) => {
  const ayarla = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    ayarla.call(alan, deger);
    alan.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

describe('BO "Mekan ekle" 429 jetonu (#1557 KK1)', () => {
  let kok: Root | null = null;
  let kap: HTMLDivElement;
  beforeEach(() => {
    mockOneriJetonlari.length = 0;
    kap = document.createElement('div');
    document.body.appendChild(kap);
    act(() => {
      kok = createRoot(kap);
      kok.render(<MekanEkleKutusu merkez={undefined} onEkle={() => {}} onVazgec={() => {}} />);
    });
  });
  afterEach(() => {
    act(() => kok?.unmount());
    kok = null;
    document.body.innerHTML = '';
  });

  // Seçimden önceki ve sonraki son öneri isteğinin jetonu.
  const secVeJetonlar = async () => {
    yaz(kap.querySelector('input')!, 'kahve');
    const once = mockOneriJetonlari.at(-1);
    await act(async () => {
      kap.querySelector('[role="option"]')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
    return { once, sonra: mockOneriJetonlari.at(-1) };
  };

  it('429: jeton korunur', async () => {
    mockDetay = () => Promise.reject(new GunlukSinir());
    const { once, sonra } = await secVeJetonlar();
    expect(sonra).toBe(once);
  });

  it('502: Details gitti, jeton yenilenir', async () => {
    mockDetay = () => Promise.reject(new Error('502'));
    const { once, sonra } = await secVeJetonlar();
    expect(sonra).not.toBe(once);
  });

  it('boş sonuç: Details gitti, jeton yenilenir', async () => {
    mockDetay = async () => [];
    const { once, sonra } = await secVeJetonlar();
    expect(sonra).not.toBe(once);
  });
});
