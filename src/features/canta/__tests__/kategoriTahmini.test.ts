// #869 KK9 (Hızlı ekle "kategori (tahmin)") ve KK5 (Parça 2): addan kategori — liste, sözlük, kısmi eşleşme, "Diğer".
import { describe, expect, it } from '@jest/globals';

import { kategoriTahmini, sade } from '../kategoriTahmini';

const profil = [
  { ad: 'Kafa feneri', kategori: 'kamp_ekipmani' },
  { ad: 'Kamp feneri (LED)', kategori: 'kamp_ekipmani' },
  { ad: 'Fotoğraf makinesi', kategori: null },
  { ad: 'Bluetooth hoparlör', kategori: 'saglik' },
];

describe('#869 kategori tahmini', () => {
  it('sade yazım: Türkçe harf ve büyük harf farkı yok, noktalama boşluk', () => {
    expect(sade('  Şarj  ALETİ (USB-C) ')).toBe('sarj aleti usb c');
    expect(sade('IŞIK')).toBe('isik');
  });

  it('başlangıç listesinde aynı ad (tr.json adlarıyla)', () => {
    expect(kategoriTahmini('Su matarası')).toBe('yiyecek');
    expect(kategoriTahmini('termos')).toBe('kamp_ekipmani');
    expect(kategoriTahmini('Şnorkel')).toBe('plaj');
  });

  it('profil listesinde aynı ad sözlükten önce gelir (kullanıcının seçimi)', () => {
    expect(kategoriTahmini('bluetooth hoparlör', profil)).toBe('saglik');
    expect(kategoriTahmini('Bluetooth hoparlör')).toBe('elektronik');
  });

  it('sözlük: çekim ekiyle kelime başı, kısa anahtar tam kelime, uzun anahtar önce', () => {
    expect(kategoriTahmini('Powerbank 20.000 mAh')).toBe('elektronik');
    expect(kategoriTahmini('USB-C şarj kablosu')).toBe('elektronik');
    expect(kategoriTahmini('Araç şarj adaptörü')).toBe('elektronik');
    expect(kategoriTahmini('Katlanır sandalye')).toBe('kamp_ekipmani');
    expect(kategoriTahmini('Diş fırçası & macun')).toBe('kisisel_bakim');
    expect(kategoriTahmini('Güneş kremi SPF 50')).toBe('kisisel_bakim');
    expect(kategoriTahmini('Plaj havlusu')).toBe('plaj');
    expect(kategoriTahmini('Havlu')).toBe('kisisel_bakim');
    expect(kategoriTahmini('Matara 750 ml')).toBe('yiyecek');
    expect(kategoriTahmini('2 lt su')).toBe('yiyecek');
    expect(kategoriTahmini('Süngerli yastık')).toBe('diger');
    expect(kategoriTahmini('Çadır')).toBe('kamp_ekipmani');
    expect(kategoriTahmini('sarj aleti')).toBe('elektronik');
    expect(kategoriTahmini('Yağmurluk')).toBe('kiyafet');
    expect(kategoriTahmini('Pasaport fotokopisi')).toBe('belgeler');
    expect(kategoriTahmini('Biberon')).toBe('bebek');
    expect(kategoriTahmini('Oyuncak araba')).toBe('cocuk');
    expect(kategoriTahmini('Ağrı kesici')).toBe('saglik');
  });

  it('yazılmakta olan kelime listedeki eşyanın kelime başında geçiyorsa onun kategorisi (kanvas: "fen" → Kamp ekipmanı)', () => {
    expect(kategoriTahmini('fen', profil)).toBe('kamp_ekipmani');
    expect(kategoriTahmini('fen')).toBe('diger');
    // Kullanıcının kendi kategorisindeki eşya kaynak olmaz.
    expect(kategoriTahmini('fotoğraf', profil)).toBe('diger');
    expect(kategoriTahmini('Mayonez')).toBe('yiyecek');
  });

  it('bulunamazsa ve boşsa "Diğer"', () => {
    expect(kategoriTahmini('Zxq')).toBe('diger');
    expect(kategoriTahmini('   ')).toBe('diger');
  });
});
