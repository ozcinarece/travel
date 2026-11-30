import { describe, expect, it } from '@jest/globals';

import type { DavetOzeti } from '@/lib/tipler';

import { bulunmaEki, davetAdimi, tamlayanEki, yonelmeEki } from '../katilim';

const ozet: DavetOzeti = { trip_id: 't', name: 'İzmir Gezisi', city_label: 'İzmir', start_date: null, end_date: null, member_count: 1, place_count: 3, day_count: 2, inviter_name: 'Ece', uye: false, gunler: [] };

describe('davetAdimi (#137)', () => {
  it('özet beklenirken ve oturum okunmadan "yükleniyor"', () => {
    expect(davetAdimi({ ozet: undefined, ozetBekliyor: true, hazir: true, hesapli: false, profilVar: undefined })).toBe('yukleniyor');
    expect(davetAdimi({ ozet, ozetBekliyor: false, hazir: false, hesapli: false, profilVar: undefined })).toBe('yukleniyor');
  });
  it('token bilinmiyorsa geçersiz; oturum yoksa giriş; profil yoksa profil; zaten üyeyse üye; aksi hâlde katıl', () => {
    expect(davetAdimi({ ozet: null, ozetBekliyor: false, hazir: true, hesapli: true, profilVar: true })).toBe('gecersiz');
    expect(davetAdimi({ ozet, ozetBekliyor: false, hazir: true, hesapli: false, profilVar: undefined })).toBe('giris');
    expect(davetAdimi({ ozet, ozetBekliyor: false, hazir: true, hesapli: true, profilVar: undefined })).toBe('yukleniyor');
    expect(davetAdimi({ ozet, ozetBekliyor: false, hazir: true, hesapli: true, profilVar: false })).toBe('profil');
    expect(davetAdimi({ ozet: { ...ozet, uye: true }, ozetBekliyor: false, hazir: true, hesapli: true, profilVar: true })).toBe('uye');
    expect(davetAdimi({ ozet, ozetBekliyor: false, hazir: true, hesapli: true, profilVar: true })).toBe('katil');
  });
});

describe('#239 davetAdimi: ağ hatası ile geçersiz davet ayrı', () => {
  it('özet isteği hata verdiyse "ag" (girişli ya da girişsiz)', () => {
    expect(davetAdimi({ ozet: undefined, ozetBekliyor: false, ozetHata: true, hazir: true, hesapli: false, profilVar: undefined })).toBe('ag');
    expect(davetAdimi({ ozet: undefined, ozetBekliyor: false, ozetHata: true, hazir: true, hesapli: true, profilVar: true })).toBe('ag');
  });
  it('istek başarılı ama davet yoksa "gecersiz"', () => {
    expect(davetAdimi({ ozet: null, ozetBekliyor: false, ozetHata: false, hazir: true, hesapli: false, profilVar: undefined })).toBe('gecersiz');
    expect(davetAdimi({ ozet: null, ozetBekliyor: false, ozetHata: false, hazir: true, hesapli: true, profilVar: true })).toBe('gecersiz');
  });
  it('önceki özet varken yenileme hatası akışı bozmaz', () => {
    expect(davetAdimi({ ozet, ozetBekliyor: false, ozetHata: true, hazir: true, hesapli: true, profilVar: true })).toBe('katil');
  });
});

describe('yonelmeEki', () => {
  it('ünlü uyumu ve kaynaştırma', () => {
    expect(yonelmeEki('Eskişehir Gezisi')).toBe("Eskişehir Gezisi'ne");
    expect(yonelmeEki('Roma Turu')).toBe("Roma Turu'na");
    expect(yonelmeEki('Ankara')).toBe("Ankara'ya");
    expect(yonelmeEki('İzmir')).toBe("İzmir'e");
    expect(yonelmeEki('İstanbul')).toBe("İstanbul'a");
    expect(yonelmeEki('Ürgüp')).toBe("Ürgüp'e");
    expect(yonelmeEki('Bodrum ')).toBe("Bodrum'a");
    expect(yonelmeEki('')).toBe('');
  });
  it('#573: tek kelimelik ünlüyle biten ad y alır; n yalnız iyelik ekiyle bitende', () => {
    expect(yonelmeEki('Denizli')).toBe("Denizli'ye");
    expect(yonelmeEki('Bali')).toBe("Bali'ye");
    expect(yonelmeEki('Baku')).toBe("Baku'ya");
    expect(yonelmeEki('Urla')).toBe("Urla'ya");
    expect(yonelmeEki('Kuşadası')).toBe("Kuşadası'na");
    expect(yonelmeEki('Urla bağ rotası')).toBe("Urla bağ rotası'na");
    expect(yonelmeEki('Salda Gölü')).toBe("Salda Gölü'ne");
  });
});

describe('#181 bulunmaEki', () => {
  it('ünlü uyumu ve ünsüz benzeşmesi', () => {
    expect(bulunmaEki('Eskişehir')).toBe("Eskişehir'de");
    expect(bulunmaEki('İstanbul')).toBe("İstanbul'da");
    expect(bulunmaEki('Paris')).toBe("Paris'te");
    expect(bulunmaEki('Bodrum')).toBe("Bodrum'da");
    expect(bulunmaEki('Ankara')).toBe("Ankara'da");
    expect(bulunmaEki('Kapadokya')).toBe("Kapadokya'da");
    expect(bulunmaEki('Kaş')).toBe("Kaş'ta");
  });
});

describe('#230 tamlayanEki', () => {
  it('dört yönlü uyum ve kaynaştırma', () => {
    expect(tamlayanEki('Ayşe')).toBe("Ayşe'nin");
    expect(tamlayanEki('Mert')).toBe("Mert'in");
    expect(tamlayanEki('Burak')).toBe("Burak'ın");
    expect(tamlayanEki('Umut')).toBe("Umut'un");
    expect(tamlayanEki('Göktürk')).toBe("Göktürk'ün");
    expect(tamlayanEki('Ali')).toBe("Ali'nin");
    expect(tamlayanEki('Defne')).toBe("Defne'nin");
    expect(tamlayanEki('Mustafa')).toBe("Mustafa'nın");
    expect(tamlayanEki(' ')).toBe('');
  });
  it('#779 KK3: sondaki emoji, nokta ve boşluk atlanır, son harfe bakılır', () => {
    expect(tamlayanEki('Ayşe 🌸')).toBe("Ayşe 🌸'nin");
    expect(tamlayanEki('Mert.')).toBe("Mert.'in");
    expect(tamlayanEki('Burak 🚗 ')).toBe("Burak 🚗'ın");
    expect(tamlayanEki('Defne!!')).toBe("Defne!!'nin");
    expect(tamlayanEki('🌸')).toBe("🌸'in");
  });
});
