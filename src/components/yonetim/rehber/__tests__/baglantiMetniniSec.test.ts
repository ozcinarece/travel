/**
 * @jest-environment jsdom
 */
import { describe, expect, it } from '@jest/globals';

import { baglantiMetniniSec } from '../dom';

// #664 KK2: "Metne bağla"dan sonra bağlantı metni seçili gelir; editörün ilk tuşu arama metninin üzerine yazar.
describe('baglantiMetniniSec (#664)', () => {
  const paragraf = (html: string) => {
    const el = document.createElement('div');
    el.contentEditable = 'true';
    // jsdom contentEditable'ı odaklanabilir saymaz; tarayıcıdaki gibi odak alsın.
    el.tabIndex = 0;
    el.innerHTML = html;
    document.body.appendChild(el);
    return el;
  };

  it('eklenen bağlantının metnini seçer', () => {
    const el = paragraf('Önce <a href="mekan:ChIJ-baska-000001">başka</a> sonra <a href="mekan:ChIJ-cam-sanat-0003">cam</a> ');
    expect(baglantiMetniniSec(el, 'ChIJ-cam-sanat-0003')).toBe(true);
    expect(window.getSelection()?.toString()).toBe('cam');
    expect(document.activeElement).toBe(el);
  });

  it('bağlantı yoksa false: çağıran imleci sona koyar', () => {
    const el = paragraf('düz metin');
    window.getSelection()?.removeAllRanges();
    expect(baglantiMetniniSec(el, 'ChIJ-cam-sanat-0003')).toBe(false);
    expect(window.getSelection()?.toString()).toBe('');
  });
});
