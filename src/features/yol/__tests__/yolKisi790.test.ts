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

  // #801 KK+1: taslağı açan kişi her zaman seçili.
  it('geç katılmış, oy vermemiş açan kişi stepper 2\'deyken listede', () => {
    expect(taslakVarsayilanSecili(herkes, [], 2, 'f')).toEqual(['a', 'f']);
    expect(taslakVarsayilanSecili(herkes, ['c', 'd'], 2, 'f')).toEqual(['c', 'f']);
  });

  it('sıra: oy verenler, sonra açan, sonra katılma sırası', () => {
    expect(taslakVarsayilanSecili(herkes, ['d'], 3, 'f')).toEqual(['a', 'd', 'f']);
    expect(taslakVarsayilanSecili(herkes, ['d', 'e'], 4, 'f')).toEqual(['a', 'd', 'e', 'f']);
  });

  it('stepper 1: yalnız açan kişi; oy veren açan kişi kendi yerinde', () => {
    expect(taslakVarsayilanSecili(herkes, ['d'], 1, 'f')).toEqual(['f']);
    expect(taslakVarsayilanSecili(herkes, ['d', 'f'], 2, 'f')).toEqual(['d', 'f']);
  });

  it('açan üye değilse ya da yoksa eski davranış', () => {
    expect(taslakVarsayilanSecili(herkes, ['d'], 2, 'x')).toEqual(['a', 'd']);
    expect(taslakVarsayilanSecili(herkes, ['d'], 2, null)).toEqual(['a', 'd']);
  });
});
