/**
 * @jest-environment jsdom
 */
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, type ReactNode } from 'react';

import { htmlMd } from '@/features/yonetim/bloklar';
import { mekanBaglari } from '@/features/yonetim/sehir';

import { BlokEditoru } from '../BlokEditoru';

// Mekan arama kutusu yerine "cam evi" yazılıp "Metne bağla" ile mekan seçilmiş gibi tek düğme.
jest.mock('../MekanEkleKutusu', () => ({
  MekanEkleKutusu: ({ onEkle }: { onEkle: (yer: unknown, bicim: string, girdi: string) => void }) => (
    <button
      type="button"
      data-test="metne-bagla"
      onClick={() => onEkle({ place_id: 'ChIJ-cam-sanat-0003', ad: 'Google adı', lat: 41, lng: 29, primary_type: null }, 'metin', 'cam evi')}
    />
  ),
}));
jest.mock('@/features/icerik/mekanBilgileri', () => ({ useIcerikMekanlari: () => ({}) }));
jest.mock('@/features/yerler/api', () => ({ hafifOnbellek: { oku: () => undefined } }));

// Projede @types/react-dom yok; yalnız bu testin kullandığı kadarı.
type Root = { render: (n: ReactNode) => void; unmount: () => void };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createRoot } = require('react-dom/client') as { createRoot: (el: Element) => Root };

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom'da yok; "/" menüsü görünür alana kaydırılır.
Element.prototype.scrollIntoView = () => {};

// #664 KK2 (#694 inceleme): "/" → Mekan kartı → "Metne bağla" ile seçimden sonra imleç bağlantının sonunda (boşluktan sonra),
// seçim yok; editör cümleye devam ederse yazdığı metin bağlantının dışında kalır, `mekan:` bağlantısı ve metni (yayında
// `yerler.ad`) bozulmaz.
describe('"Metne bağla" sonrası imleç (#664)', () => {
  let kok: Root | null = null;
  afterEach(() => {
    act(() => kok?.unmount());
    kok = null;
    document.body.innerHTML = '';
  });

  /**
   * Tarayıcıdaki tuşa basma gibi: seçimi siler, metni imlecin olduğu yere koyar. Not: jsdom imleci tarayıcı gibi normalize
   * etmez (öğe sonundaki konumu son metin düğümüne taşımaz); burada metin, imlecin bulunduğu düğüm konumuna girer.
   */
  const yaz = (metin: string) => {
    const r = window.getSelection()!.getRangeAt(0);
    r.deleteContents();
    r.insertNode(document.createTextNode(metin));
  };

  it('yazılan metin bağlantının dışında kalır; bağlantı ve metni korunur', () => {
    const kap = document.createElement('div');
    document.body.appendChild(kap);
    const degisen: string[] = [];
    act(() => {
      kok = createRoot(kap);
      kok.render(<BlokEditoru md="" onDegis={(m) => degisen.push(m)} merkez={undefined} fotoYukle={async () => ''} onHata={() => {}} />);
    });

    const paragraf = () => kap.querySelector<HTMLElement>('[data-metin="paragraf"]')!;
    // jsdom contentEditable'ı odaklanabilir saymaz; tarayıcıdaki gibi odak alsın.
    paragraf().tabIndex = 0;
    act(() => {
      paragraf().textContent = '/';
      paragraf().dispatchEvent(new Event('input', { bubbles: true }));
    });
    const mekan = [...kap.querySelectorAll('[role="option"]')][0]!;
    act(() => {
      mekan.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    });
    act(() => {
      kap.querySelector<HTMLElement>('[data-test="metne-bagla"]')!.click();
    });

    const el = paragraf();
    const a = el.querySelector('a')!;
    expect(el.innerHTML).toBe('<a href="mekan:ChIJ-cam-sanat-0003">cam evi</a> ');
    // Seçim yok (ilk tuş hiçbir şeyin üzerine yazmaz), imleç bağlantının içinde değil.
    const sec = window.getSelection()!;
    expect(sec.rangeCount).toBe(1);
    expect(sec.isCollapsed).toBe(true);
    expect(el.contains(sec.anchorNode)).toBe(true);
    expect(a.contains(sec.anchorNode)).toBe(false);

    yaz('çok güzel');
    expect(a.getAttribute('href')).toBe('mekan:ChIJ-cam-sanat-0003');
    expect(a.textContent).toBe('cam evi');
    const sonuc = htmlMd(el);
    expect(sonuc).toBe('[cam evi](mekan:ChIJ-cam-sanat-0003) çok güzel');
    expect(mekanBaglari(sonuc)).toEqual([{ place_id: 'ChIJ-cam-sanat-0003', bicim: 'satir', ad: 'cam evi' }]);
  });
});
