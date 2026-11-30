// #790 KK1–KK2: taslak sayfasının varsayılan seçimi stepper'daki sayıya göre.
import { describe, expect, it } from '@jest/globals';

import { taslakVarsayilanSecili } from '../hesap';

const herkes = ['a', 'b', 'c', 'd', 'e', 'f'];

describe('taslakVarsayilanSecili', () => {
  it('stepper üye sayısından küçükse ilk N üye (katılma sırası)', () => {
    expect(taslakVarsayilanSecili(herkes, [], 4)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('önce arabaya oy verenler (oy sırasıyla), sonuç katılma sırasında', () => {
    expect(taslakVarsayilanSecili(herkes, ['f', 'd'], 3)).toEqual(['a', 'd', 'f']);
    expect(taslakVarsayilanSecili(herkes, ['f', 'd', 'e'], 2)).toEqual(['d', 'f']);
  });

  it('üye olmayan ya da tekrarlanan oy veren sayılmaz', () => {
    expect(taslakVarsayilanSecili(herkes, ['x', 'e', 'e'], 2)).toEqual(['a', 'e']);
  });

  it('stepper üye sayısına eşit ya da büyükse herkes', () => {
    expect(taslakVarsayilanSecili(herkes, ['f'], 6)).toEqual(herkes);
    expect(taslakVarsayilanSecili(['a', 'b'], [], 4)).toEqual(['a', 'b']);
  });
});
