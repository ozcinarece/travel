import { describe, expect, it } from '@jest/globals';

import { ILLER } from '@/features/icerik/ilTablosu';

import { ayrilmaEkli, belirtmeEkli, bulunmaEkli, ilgiEkli, iyelikEkli, yalinBelirtmeEkli, yonelmeEkli } from '../ek';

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

  it('#890 KK4: 81 il "Gezisi" ve "Tatili" bileşiklerinde -n- alır', () => {
    const iller = Object.values(ILLER);
    expect(iller.map((il) => yonelmeEkli(`${il} Gezisi`))).toEqual(iller.map((il) => `${il} Gezisi'ne`));
    expect(iller.map((il) => yonelmeEkli(`${il} Tatili`))).toEqual(iller.map((il) => `${il} Tatili'ne`));
    expect(iller.map((il) => bulunmaEkli(`${il} Gezisi`))).toEqual(iller.map((il) => `${il} Gezisi'nde`));
    expect(iller.map((il) => ayrilmaEkli(`${il} Tatili`))).toEqual(iller.map((il) => `${il} Tatili'nden`));
  });

  it('#890 KK1: -li istisnası yalnız 3+ ünlülü son kelimede', () => {
    expect(['Film Festivali', 'Şampiyonlar Ligi Finali', 'Sabiha Gökçen Terminali', 'Bali', 'Kuta Bali', 'Lombok Gili'].map(yonelmeEkli)).toEqual([
      "Film Festivali'ne",
      "Şampiyonlar Ligi Finali'ne",
      "Sabiha Gökçen Terminali'ne",
      "Bali'ye",
      "Kuta Bali'ye",
      "Lombok Gili'ye",
    ]);
    expect(['Antalya İli', 'Sertavul Beli', 'Balık Hali'].map(yonelmeEkli)).toEqual(["Antalya İli'ne", "Sertavul Beli'ne", "Balık Hali'ne"]);
    expect(bulunmaEkli('Antalya İli')).toBe("Antalya İli'nde");
  });

  it('#890 KK2: Anadolu ve -lı/-li/-lu ilçe adları -ya/-ye alır', () => {
    expect(
      ['Doğu Anadolu', 'İç Anadolu', 'Güneydoğu Anadolu', 'İstanbul Şişli', 'Ankara Polatlı', 'İzmir Çiğli', 'Mersin Erdemli', 'Kastamonu İnebolu', 'Çeşme Alaçatı'].map(
        yonelmeEkli,
      ),
    ).toEqual([
      "Doğu Anadolu'ya",
      "İç Anadolu'ya",
      "Güneydoğu Anadolu'ya",
      "İstanbul Şişli'ye",
      "Ankara Polatlı'ya",
      "İzmir Çiğli'ye",
      "Mersin Erdemli'ye",
      "Kastamonu İnebolu'ya",
      "Çeşme Alaçatı'ya",
    ]);
    expect(bulunmaEkli('Doğu Anadolu')).toBe("Doğu Anadolu'da");
    expect(yonelmeEkli('Anadolu Kalesi')).toBe("Anadolu Kalesi'ne");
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

  it('#890 KK3: bulunma ve ayrılma yönelmeyle aynı kuralı kullanır', () => {
    expect(['Abu Dabi', 'Machu Picchu', 'Kuta Bali', 'Ağrı Dağı', 'Roma Tatili', 'Film Festivali', 'Galata Saati'].map(bulunmaEkli)).toEqual([
      "Abu Dabi'de",
      "Machu Picchu'da",
      "Kuta Bali'de",
      "Ağrı Dağı'nda",
      "Roma Tatili'nde",
      "Film Festivali'nde",
      "Galata Saati'nde",
    ]);
    expect(['Abu Dabi', 'Ankara Polatlı', 'Eskişehir Gezisi'].map(ayrilmaEkli)).toEqual(["Abu Dabi'den", "Ankara Polatlı'dan", "Eskişehir Gezisi'nden"]);
  });
});

describe('#912 ek küçükleri', () => {
  // KK5: her ad için yönelme, bulunma ve ayrılma.
  const beklenen: [string, string, string, string][] = [
    // KK1: ince "l"li Türkçe kökler (fil, tel) iki ünlüyle de tamlama.
    ['Afrika Fili', "Afrika Fili'ne", "Afrika Fili'nde", "Afrika Fili'nden"],
    ['Bakır Teli', "Bakır Teli'ne", "Bakır Teli'nde", "Bakır Teli'nden"],
    // KK2: Doğu bileşikleri.
    ['Orta Doğu', "Orta Doğu'ya", "Orta Doğu'da", "Orta Doğu'dan"],
    ['Uzak Doğu', "Uzak Doğu'ya", "Uzak Doğu'da", "Uzak Doğu'dan"],
    // KK3: -lı/-li/-lu ilçeler.
    ['İzmir Bayraklı', "İzmir Bayraklı'ya", "İzmir Bayraklı'da", "İzmir Bayraklı'dan"],
    ['İzmir Torbalı', "İzmir Torbalı'ya", "İzmir Torbalı'da", "İzmir Torbalı'dan"],
    ['İzmir Dikili', "İzmir Dikili'ye", "İzmir Dikili'de", "İzmir Dikili'den"],
    ['Tekirdağ Çorlu', "Tekirdağ Çorlu'ya", "Tekirdağ Çorlu'da", "Tekirdağ Çorlu'dan"],
    ['Giresun Dereli', "Giresun Dereli'ye", "Giresun Dereli'de", "Giresun Dereli'den"],
    ['Kütahya Tavşanlı', "Kütahya Tavşanlı'ya", "Kütahya Tavşanlı'da", "Kütahya Tavşanlı'dan"],
    // KK4: yabancı adlarda ünlü uyumu.
    ['Nepal', "Nepal'e", "Nepal'de", "Nepal'den"],
    ['Seul', "Seul'e", "Seul'de", "Seul'den"],
    ['New Delhi', "New Delhi'ye", "New Delhi'de", "New Delhi'den"],
  ];
  it.each(beklenen)('%s', (ad, yonelme, bulunma, ayrilma) => {
    expect(yonelmeEkli(ad)).toBe(yonelme);
    expect(bulunmaEkli(ad)).toBe(bulunma);
    expect(ayrilmaEkli(ad)).toBe(ayrilma);
  });

  it('ince "l"li ad ve Doğu tamlamanın ilk kelimesinde, sondaki boşlukla', () => {
    expect(['Nepal Gezisi', 'Seul ', 'Orta Doğu Gezisi'].map(yonelmeEkli)).toEqual(["Nepal Gezisi'ne", "Seul'e", "Orta Doğu Gezisi'ne"]);
    expect(['Nepal Gezisi', ' Nepal', 'Orta Doğu Gezisi'].map(bulunmaEkli)).toEqual(["Nepal Gezisi'nde", "Nepal'de", "Orta Doğu Gezisi'nde"]);
  });

  it('tek kelimelik Doğu ve kalın "l"li adlar değişmez', () => {
    expect(['Doğu', 'İstanbul', 'Kemal Paşa Gezisi', 'Bayraklı'].map(yonelmeEkli)).toEqual([
      "Doğu'ya",
      "İstanbul'a",
      "Kemal Paşa Gezisi'ne",
      "Bayraklı'ya",
    ]);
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

  it('#951 KK6: ince "l"li yabancı adlarda kalınlık kalinEkMi ile — Nepal\'in, Seul\'ün', () => {
    expect(['Nepal', 'Seul', ' Nepal ', 'Kathmandu Nepal', 'Okan', 'Bursa'].map(ilgiEkli)).toEqual([
      "Nepal'in",
      "Seul'ün",
      "Nepal'in",
      "Kathmandu Nepal'in",
      "Okan'ın",
      "Bursa'nın",
    ]);
  });
});

describe('belirtmeEkli (#1095 KK2)', () => {
  it('dört yönlü uyum ve ünlüden sonra -y-', () => {
    expect(belirtmeEkli('Deniz')).toBe("Deniz'i");
    expect(belirtmeEkli('Ece')).toBe("Ece'yi");
    expect(belirtmeEkli('Okan')).toBe("Okan'ı");
    expect(belirtmeEkli('Burcu')).toBe("Burcu'yu");
    expect(belirtmeEkli('Göktürk')).toBe("Göktürk'ü");
    expect(belirtmeEkli('Mert')).toBe("Mert'i");
    expect(belirtmeEkli('Ayşe')).toBe("Ayşe'yi");
  });
  it('harfle bitmeyen adda karar verilemez', () => {
    expect(belirtmeEkli('R2')).toBeNull();
  });
  it('#890: iyelikli adda -n- (yönelme ile aynı kural); iyeliksiz ve yabancı adda -y- kalır', () => {
    expect(['Beyoğlu', 'Tepebaşı', 'Odunpazarı', 'Kuşadası', 'Eminönü', 'Güneş gözlüğü', 'Diş fırçası', 'Ağrı Dağı'].map(belirtmeEkli)).toEqual([
      "Beyoğlu'nu",
      "Tepebaşı'nı",
      "Odunpazarı'nı",
      "Kuşadası'nı",
      "Eminönü'nü",
      "Güneş gözlüğü'nü",
      "Diş fırçası'nı",
      "Ağrı Dağı'nı",
    ]);
    expect(['Bolu', 'Mudurnu', 'Abu Dabi', 'Doğu Anadolu', 'Kuta Bali', 'Burcu', 'Ece'].map(belirtmeEkli)).toEqual([
      "Bolu'yu",
      "Mudurnu'yu",
      "Abu Dabi'yi",
      "Doğu Anadolu'yu",
      "Kuta Bali'yi",
      "Burcu'yu",
      "Ece'yi",
    ]);
  });
});

describe('yalinBelirtmeEkli (#890, #1377 KK2)', () => {
  it('tamlama kuralı yok: kişi soyadı ve eşya adı -y- alır', () => {
    expect(['Karaoğlu', 'Ayşe Karaoğlu', 'Spor ayakkabı', 'Mini ütü', 'Ece', 'Deniz', 'Okan'].map(yalinBelirtmeEkli)).toEqual([
      "Karaoğlu'yu",
      "Ayşe Karaoğlu'yu",
      "Spor ayakkabı'yı",
      "Mini ütü'yü",
      "Ece'yi",
      "Deniz'i",
      "Okan'ı",
    ]);
    expect(yalinBelirtmeEkli('R2')).toBeNull();
  });
});

describe('#890 ek not: "-adası" ve "-önü" bitişik iyelikli adlar', () => {
  it('bulunma, ayrılma ve yönelme -n- alır', () => {
    expect(['Kuşadası', 'Eminönü', 'Sarayönü'].map(bulunmaEkli)).toEqual(["Kuşadası'nda", "Eminönü'nde", "Sarayönü'nde"]);
    expect(['Kuşadası', 'Eminönü'].map(ayrilmaEkli)).toEqual(["Kuşadası'ndan", "Eminönü'nden"]);
    expect(['Kuşadası', 'Eminönü'].map(yonelmeEkli)).toEqual(["Kuşadası'na", "Eminönü'ne"]);
  });
  it('bileşenin kendisi ya da onunla bitmeyen ad değişmez', () => {
    expect(['Ada', 'Bozcaada', 'Büyükada'].map(bulunmaEkli)).toEqual(["Ada'da", "Bozcaada'da", "Büyükada'da"]);
  });
});
