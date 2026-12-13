/**
 * @jest-environment jsdom
 */
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, type ReactNode } from 'react';

import { MekanEkleKutusu } from '../MekanEkleKutusu';

// Öneri isteğinin hangi jetonla gittiği (girdi, oturum) çiftleriyle kaydedilir; seçim isteğinin jetonu ayrı.
const mockOneriIstekleri: { girdi: string; oturum: string }[] = [];
const mockSecimIstekleri: string[] = [];
let mockSayac = 0;
jest.mock('@/features/yerler/api', () => ({
  yeniOturumJetonu: () => `jeton-${++mockSayac}`,
  linkGibiMi: () => false,
  linkCoz: async () => ({ yer: undefined }),
  hafifOnbellek: { yaz: () => undefined, oku: () => undefined },
  hafifYerler: async (ids: string[], o: { oturum: string }) => {
    mockSecimIstekleri.push(o.oturum);
    return ids.map((place_id) => ({ place_id, ad: 'Örnek', lat: 41, lng: 29, primary_type: null }));
  },
  useOneriler: (_anahtar: string, girdi: string, oturum: string) => {
    if (girdi) mockOneriIstekleri.push({ girdi, oturum });
    return { data: girdi ? [{ place_id: `ChIJ-ornek-${girdi}`, ana: girdi, ikincil: 'Kadıköy', tipler: ['cafe'] }] : [], isFetching: false };
  },
}));

// Projede @types/react-dom yok; yalnız bu testin kullandığı kadarı.
type Root = { render: (n: ReactNode) => void; unmount: () => void };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createRoot } = require('react-dom/client') as { createRoot: (el: Element) => Root };

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.scrollIntoView = () => {};

// React'in denetimli girdisine değer yazar (tarayıcıdaki yazma gibi onChange tetiklenir).
const yaz = (alan: HTMLInputElement, deger: string) => {
  const ayarla = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    ayarla.call(alan, deger);
    alan.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

const sec = async () => {
  const satir = document.querySelector('[role="option"]')!;
  await act(async () => {
    satir.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  });
};

// #360 KK1/KK3: iki ardışık seçimde öneri istekleri farklı jetonlarla gider; her seçim kendi oturumunun jetonunu kapatır.
// Gerçekte başarılı seçimde kutu kapanır (BlokEditoru); burada `onEkle` kutuyu açık bırakır ki iki seçim aynı kutuda olsun.
describe('BO "Mekan ekle" oturum jetonu (#360)', () => {
  let kok: Root | null = null;
  afterEach(() => {
    act(() => kok?.unmount());
    kok = null;
    document.body.innerHTML = '';
  });

  it('iki ardışık seçimde öneri istekleri farklı jetonla gider', async () => {
    const kap = document.createElement('div');
    document.body.appendChild(kap);
    const eklenen: string[] = [];
    act(() => {
      kok = createRoot(kap);
      kok.render(<MekanEkleKutusu merkez={undefined} onEkle={(yer) => eklenen.push(yer.place_id)} onVazgec={() => {}} />);
    });
    const alan = kap.querySelector('input')!;

    yaz(alan, 'kahve');
    await sec();
    yaz(alan, 'müze');
    const secimOncesi = mockOneriIstekleri.length;
    await sec();

    expect(eklenen).toEqual(['ChIJ-ornek-kahve', 'ChIJ-ornek-müze']);
    // Seçim, o ana kadarki önerilerin jetonuyla oturumu kapatır; ikinci aramanın önerileri yeni jetonla gider.
    const [ilkSecim, ikinciSecim] = mockSecimIstekleri;
    expect(mockSecimIstekleri).toHaveLength(2);
    expect(ikinciSecim).not.toBe(ilkSecim);
    const ikinci = mockOneriIstekleri.slice(0, secimOncesi).filter((i) => i.girdi === 'müze').map((i) => i.oturum);
    expect(ikinci.length).toBeGreaterThan(0);
    expect(ikinci.every((j) => j === ikinciSecim)).toBe(true);
    expect(ikinci).not.toContain(ilkSecim);
  });
});
