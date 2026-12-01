import { describe, expect, it } from '@jest/globals';

import { ILLER } from '@/features/icerik/ilTablosu';

import { bulunmaEkli, ilgiEkli, iyelikEkli, yonelmeEkli } from '../ek';

describe('iyelikEkli (#143)', () => {
  it('son okunan sayının sesine göre ek', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9].map(iyelikEkli)).toEqual(["1'i", "2'si", "3'ü", "4'ü", "5'i", "6'sı", "7'si", "8'i", "9'u"]);
    expect([10, 20, 30, 40, 50, 60, 70, 80, 90].map(iyelikEkli)).toEqual(["10'u", "20'si", "30'u", "40'ı", "50'si", "60'ı", "70'i", "80'i", "90'ı"]);
    expect([11, 26, 100, 1000].map(iyelikEkli)).toEqual(["11'i", "26'sı", "100'ü", "1000'i"]);
  });
});

describe('yonelmeEkli (#144)', () => {
  it('ünsüz / ünlü / iyelikli tamlama', () => {
    expect(['Eskişehir', 'Bursa', 'Kapadokya', 'Paris', 'New York', 'Eskişehir Gezisi', 'Roma Tatili', 'Ece ile Roma', 'İzmir'].map(yonelmeEkli)).toEqual([
      "Eskişehir'e",
      "Bursa'ya",
      "Kapadokya'ya",
      "Paris'e",
      "New York'a",
      "Eskişehir Gezisi'ne",
      "Roma Tatili'ne",
      "Ece ile Roma'ya",
      "İzmir'e",
    ]);
    expect(yonelmeEkli('Yaz 2026')).toBeNull();
  });

  it('#864: yabancı adda -y-, Türkçe iyelikli tamlamada -n-', () => {
    expect(['Abu Dabi', 'Machu Picchu', 'Ağrı Dağı', 'Kapadokya Turu', 'Ege Gölü', 'Anadolu Kalesi', 'Ece ile Bodrum Tatili'].map(yonelmeEkli)).toEqual([
      "Abu Dabi'ye",
      "Machu Picchu'ya",
      "Ağrı Dağı'na",
      "Kapadokya Turu'na",
      "Ege Gölü'ne",
      "Anadolu Kalesi'ne",
      "Ece ile Bodrum Tatili'ne",
    ]);
  });

  it('#864: ünlü uyumuna uymayan Türkçe tamlamalar -n- kalır', () => {
    expect(['Film Festivali', 'Şampiyonlar Ligi Finali', 'Sabiha Gökçen Terminali', 'Galata Saati', 'Mount Fuji'].map(yonelmeEkli)).toEqual([
      "Film Festivali'ne",
      "Şampiyonlar Ligi Finali'ne",
      "Sabiha Gökçen Terminali'ne",
      "Galata Saati'ne",
      "Mount Fuji'ye",
    ]);
  });

  it('#864: 81 il adının hepsi bugünkü sonucu korur', () => {
    // #864 öncesi kural: ünlüyle biten çok kelimeli adda ı/i/u/ü → -n-, kalan ünlülerde -y-.
    const eski = (ad: string): string | null => {
      const son = ad.slice(-1).toLocaleLowerCase('tr');
      if (!/\p{L}/u.test(son)) return null;
      const sonUnlu = [...ad.toLocaleLowerCase('tr')].reverse().find((h) => 'aeıioöuü'.includes(h));
      const ek = sonUnlu && 'aıou'.includes(sonUnlu) ? 'a' : 'e';
      if (!'aeıioöuü'.includes(son)) return `${ad}'${ek}`;
      return `${ad}'${/\s/.test(ad) && 'ıiuü'.includes(son) ? 'n' : 'y'}${ek}`;
    };
    const iller = Object.values(ILLER);
    expect(iller).toHaveLength(81);
    expect(iller.map(yonelmeEkli)).toEqual(iller.map(eski));
    expect(yonelmeEkli('Kırşehir')).toBe("Kırşehir'e");
    expect(yonelmeEkli('Iğdır')).toBe("Iğdır'a");
  });
});

describe('bulunmaEkli (#191)', () => {
  it('kalın / ince ünlü, sert ünsüz, iyelikli tamlama', () => {
    expect(['Eskişehir', 'Bursa', 'Düzce', 'Kars', 'Sultanahmet', 'Bodrum', 'Kapadokya', 'İstanbul', 'Eskişehir Merkezi', 'New York'].map(bulunmaEkli)).toEqual([
      "Eskişehir'de",
      "Bursa'da",
      "Düzce'de",
      "Kars'ta",
      "Sultanahmet'te",
      "Bodrum'da",
      "Kapadokya'da",
      "İstanbul'da",
      "Eskişehir Merkezi'nde",
      "New York'ta",
    ]);
    expect(bulunmaEkli('Yaz 2026')).toBeNull();
  });
});

describe('ilgiEkli (#432 KK9)', () => {
  it('son ünlüye göre -ın/-in/-un/-ün, ünlüyle bitende -n-', () => {
    expect(['Ayşe', 'Mert', 'Okan', 'Burcu', 'Göktürk', 'Deniz', 'Ali', 'Selma', 'Umut', 'Ece Özçınar'].map(ilgiEkli)).toEqual([
      "Ayşe'nin",
      "Mert'in",
      "Okan'ın",
      "Burcu'nun",
      "Göktürk'ün",
      "Deniz'in",
      "Ali'nin",
      "Selma'nın",
      "Umut'un",
      "Ece Özçınar'ın",
    ]);
    expect(ilgiEkli('Ayşe 2')).toBeNull();
  });
});
