import { describe, expect, it } from '@jest/globals';

import { hicbiriOnayMetni, sayiIyelikEki, topluSayac } from '../kapakOneri';

describe('#891 kapak önerileri küçükleri (saf)', () => {
  it('KK2: sayaç "12 kapak bekliyor · 5\'inin önerisi var"; önerisi olan yoksa yalnız ilk kısım', () => {
    const satir = (n: number) => ({ oneriler: new Array(n).fill(null) as never[] });
    const liste = [...[1, 2, 3, 1, 1].map(satir), ...new Array(7).fill(0).map(() => satir(0))];
    expect(topluSayac(liste)).toBe("12 kapak bekliyor · 5'inin önerisi var");
    expect(topluSayac([satir(0), satir(0)])).toBe('2 kapak bekliyor');
    expect(topluSayac([satir(2), satir(0)])).toBe("2 kapak bekliyor · 1'inin önerisi var");
  });

  it('KK2: sayı eki okunuşun son kelimesine göre', () => {
    const ek = (n: number) => `${n}${sayiIyelikEki(n)}`;
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9].map(ek)).toEqual(["1'inin", "2'sinin", "3'ünün", "4'ünün", "5'inin", "6'sının", "7'sinin", "8'inin", "9'unun"]);
    expect([10, 20, 30, 40, 50, 60, 70, 80, 90].map(ek)).toEqual(["10'unun", "20'sinin", "30'unun", "40'ının", "50'sinin", "60'ının", "70'inin", "80'inin", "90'ının"]);
    expect([0, 12, 100, 300, 1000, 2000, 1000000].map(ek)).toEqual(["0'ının", "12'sinin", "100'ünün", "300'ünün", "1000'inin", "2000'inin", "1000000'unun"]);
  });

  it('KK3: tek öneride "Bu öneri reddedilsin mi?"', () => {
    expect(hicbiriOnayMetni(1)).toBe('Bu öneri reddedilsin mi?');
    expect(hicbiriOnayMetni(3)).toBe('Bu 3 önerinin hepsi reddedilsin mi?');
  });
});
