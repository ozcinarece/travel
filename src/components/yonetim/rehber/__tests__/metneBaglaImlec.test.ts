/**
 * @jest-environment jsdom
 */
import { describe, expect, it } from '@jest/globals';

import { htmlMd, mdHtml } from '@/features/yonetim/bloklar';
import { satirIciBaglanti } from '@/features/yonetim/rehberTaslak';
import { mekanBaglari } from '@/features/yonetim/sehir';

import { odakla } from '../dom';

// #664 KK2 (#694 inceleme): "Metne bağla"dan sonra imleç bağlantının sonuna (boşluktan sonra) gider; editör cümleye devam
// ederse yazdığı metin bağlantının dışında kalır, `mekan:` bağlantısı ve metni (yayında `yerler.ad`) bozulmaz.
describe('"Metne bağla" sonrası imleç (#664)', () => {
  /** Tarayıcıdaki tuşa basma gibi: seçimi siler, metni imlecin olduğu yere koyar, imleci arkasına alır. */
  const yaz = (metin: string) => {
    const sec = window.getSelection()!;
    const r = sec.getRangeAt(0);
    r.deleteContents();
    const d = document.createTextNode(metin);
    r.insertNode(d);
    r.setStartAfter(d);
    r.collapse(true);
    sec.removeAllRanges();
    sec.addRange(r);
  };

  it('yazılan metin bağlantının dışında kalır; bağlantı ve metni korunur', () => {
    const md = satirIciBaglanti('cam evi', 'ChIJ-cam-sanat-0003')!;
    const el = document.createElement('div');
    el.contentEditable = 'true';
    el.tabIndex = 0; // jsdom contentEditable'ı odaklanabilir saymaz.
    el.innerHTML = mdHtml(md);
    document.body.appendChild(el);

    odakla(el, 'son');
    // Seçim yok (ilk tuş hiçbir şeyin üzerine yazmaz), imleç bağlantının içinde değil, arkasındaki boşluktan sonra.
    const sec = window.getSelection()!;
    expect(sec.isCollapsed).toBe(true);
    expect(el.querySelector('a')!.contains(sec.anchorNode)).toBe(false);
    expect(el.innerHTML).toBe('<a href="mekan:ChIJ-cam-sanat-0003">cam evi</a> ');
    yaz('çok güzel');

    const a = el.querySelector('a')!;
    expect(a.getAttribute('href')).toBe('mekan:ChIJ-cam-sanat-0003');
    expect(a.textContent).toBe('cam evi');
    const sonuc = htmlMd(el);
    expect(sonuc).toBe('[cam evi](mekan:ChIJ-cam-sanat-0003) çok güzel');
    expect(mekanBaglari(sonuc)).toEqual([{ place_id: 'ChIJ-cam-sanat-0003', bicim: 'satir', ad: 'cam evi' }]);
  });
});
