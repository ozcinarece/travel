// #702 (#696 incelemesi): davetiye-gorsel eski PNG'leri sayfalı listeyle siler; kapakta piksel sınırı da var.
import { describe, expect, it, jest } from '@jest/globals';

import {
  gorselBoyutu,
  kapakBoyutuUygun,
  KAPAK_EN_COK_PIKSEL,
  LISTE_EN_COK_SAYFA,
  LISTE_SAYFASI,
  sayfaliListele,
  type DepoNesnesi,
} from '../../../../supabase/functions/_shared/davetiyeOnbellek';

const nesneler = (n: number, bas = 0): DepoNesnesi[] => Array.from({ length: n }, (_, i) => ({ name: `${bas + i}.png` }));

function png(en: number, boy: number): Uint8Array {
  const v = new Uint8Array(33);
  v.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(v.buffer).setUint32(16, en);
  new DataView(v.buffer).setUint32(20, boy);
  return v;
}

function jpeg(en: number, boy: number): Uint8Array {
  // SOI, APP0 (16 bayt), DQT benzeri bir blok (C4 = DHT: SOF değil), sonra SOF0.
  const app0 = [0xff, 0xe0, 0, 16, ...new Array(14).fill(0)];
  const dht = [0xff, 0xc4, 0, 4, 0, 0];
  const sof = [0xff, 0xc0, 0, 17, 8, boy >> 8, boy & 0xff, en >> 8, en & 0xff, 3, ...new Array(9).fill(0)];
  return new Uint8Array([0xff, 0xd8, ...app0, ...dht, ...sof, 0xff, 0xd9]);
}

describe('#702 sayfalı listeleme', () => {
  it('100\'ün ötesini de okur; kısa sayfada durur', async () => {
    const sayfa = jest.fn(async (offset: number, limit: number) => nesneler(Math.min(limit, 250 - offset), offset));
    const liste = await sayfaliListele(sayfa);
    expect(liste).toHaveLength(250);
    expect(sayfa.mock.calls).toEqual([
      [0, LISTE_SAYFASI],
      [100, LISTE_SAYFASI],
      [200, LISTE_SAYFASI],
    ]);
  });

  it('tam 100\'de bir boş sayfa daha ister, sonra durur', async () => {
    const sayfa = jest.fn(async (offset: number) => (offset === 0 ? nesneler(100) : []));
    expect(await sayfaliListele(sayfa)).toHaveLength(100);
    expect(sayfa).toHaveBeenCalledTimes(2);
  });

  it('ilk sayfa alınamazsa null; sonraki alınamazsa okunanlar', async () => {
    expect(await sayfaliListele(async () => null)).toBeNull();
    expect(await sayfaliListele(async (offset) => (offset === 0 ? nesneler(100) : null))).toHaveLength(100);
  });

  it('en çok LISTE_EN_COK_SAYFA sayfa okur', async () => {
    const sayfa = jest.fn(async (offset: number, limit: number) => nesneler(limit, offset));
    expect(await sayfaliListele(sayfa)).toHaveLength(LISTE_EN_COK_SAYFA * LISTE_SAYFASI);
    expect(sayfa).toHaveBeenCalledTimes(LISTE_EN_COK_SAYFA);
  });
});

describe('#702 kapak piksel sınırı', () => {
  it('PNG ve JPEG başlığından boyut okunur', () => {
    expect(gorselBoyutu(png(1600, 900))).toEqual({ en: 1600, boy: 900 });
    expect(gorselBoyutu(jpeg(1280, 853))).toEqual({ en: 1280, boy: 853 });
  });

  it('sınırın içi uygun, dışı ve okunamayan uygun değil', () => {
    expect(kapakBoyutuUygun(png(6000, 4000))).toBe(true);
    expect(6000 * 4001).toBeGreaterThan(KAPAK_EN_COK_PIKSEL);
    expect(kapakBoyutuUygun(png(6000, 4001))).toBe(false);
    expect(kapakBoyutuUygun(png(30000, 30000))).toBe(false);
    expect(kapakBoyutuUygun(jpeg(1280, 853))).toBe(true);
    expect(kapakBoyutuUygun(new Uint8Array([1, 2, 3, 4]))).toBe(false);
    expect(kapakBoyutuUygun(png(0, 900))).toBe(false);
  });
});
