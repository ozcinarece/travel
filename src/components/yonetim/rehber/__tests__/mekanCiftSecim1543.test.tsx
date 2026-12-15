/**
 * @jest-environment jsdom
 */
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, type ReactNode } from 'react';

import { MekanEkleKutusu } from '../MekanEkleKutusu';

// #1543 KK4 (#1541'in küçüğü): Details beklerken ikinci seçim (çift Enter/tıklama) aynı jetonla ikinci Details göndermez.
const mockDetay: { oturum: string; coz: (v: unknown[]) => void }[] = [];
jest.mock('@/features/yerler/api', () => ({
  yeniOturumJetonu: () => 'jeton',
  linkGibiMi: () => false,
  linkCoz: async () => ({ yer: undefined }),
  hafifOnbellek: { yaz: () => undefined, oku: () => undefined },
  hafifYerler: (_ids: string[], o: { oturum: string }) => new Promise<unknown[]>((coz) => mockDetay.push({ oturum: o.oturum, coz })),
  useOneriler: (_anahtar: string, girdi: string) => ({
    data: girdi ? [{ place_id: 'ChIJ-ornek', ana: girdi, ikincil: 'Kadıköy', tipler: ['cafe'] }] : [],
    isFetching: false,
  }),
}));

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

describe('BO "Mekan ekle" çift seçim (#1543 KK4)', () => {
  let kok: Root | null = null;
  afterEach(() => {
    act(() => kok?.unmount());
    kok = null;
    document.body.innerHTML = '';
  });

  it('Details beklerken iki seçim: tek Details isteği', async () => {
    const kap = document.createElement('div');
    document.body.appendChild(kap);
    const onEkle = jest.fn();
    act(() => {
      kok = createRoot(kap);
      kok.render(<MekanEkleKutusu merkez={undefined} onEkle={onEkle} onVazgec={() => {}} />);
    });
    yaz(kap.querySelector('input')!, 'kahve');
    const sec = async () => {
      await act(async () => {
        kap.querySelector('[role="option"]')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      });
    };
    await sec();
    await sec();
    expect(mockDetay).toHaveLength(1);
    await act(async () => {
      mockDetay[0].coz([{ place_id: 'ChIJ-ornek', ad: 'Örnek', lat: 41, lng: 29, primary_type: null }]);
    });
    expect(onEkle).toHaveBeenCalledTimes(1);
  });
});
