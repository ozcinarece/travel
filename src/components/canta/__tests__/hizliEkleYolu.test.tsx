// #869 KK9 (#877 Ürün maddesi 1): Hızlı ekle'de "“x” ekle"nin yolu. Ad profil eşyasıyla birebir aynıysa kişisel çantaya o eşya
// eklenir; "Ortak listeye ekle" işaretliyse ad eşleşse de ortak listeye yeni madde olarak gider.
import { describe, expect, it } from '@jest/globals';

import type { Esya } from '@/features/canta/canta';

import { hizliEkleYolu } from '../HizliEkle';

const esya = (id: string, ad: string): Esya => ({ id, ad, kategori: 'kamp_ekipmani', kategori_id: null, etiketler: [], created_at: '2026-11-30T10:00:00Z' });
const ESLESEN = [esya('e1', 'Kafa feneri'), esya('e2', 'Kamp feneri (LED)')];

describe('#869 KK9 hizliEkleYolu', () => {
  it('Ortak işaretsiz + ad profil eşyasıyla aynı: o eşya kişisel çantaya (büyük/küçük harf farkı yok)', () => {
    expect(hizliEkleYolu(ESLESEN, 'Kafa feneri', 'benim', false)).toEqual({ tur: 'esya', esya: ESLESEN[0] });
    expect(hizliEkleYolu(ESLESEN, 'kafa FENERİ', 'benim', false)).toEqual({ tur: 'esya', esya: ESLESEN[0] });
  });

  it('Ortak işaretli + ad profil eşyasıyla aynı: ortak listeye yeni madde', () => {
    expect(hizliEkleYolu(ESLESEN, 'Kafa feneri', 'benim', true)).toEqual({ tur: 'yeni' });
  });

  it('ad birebir aynı değilse her durumda yeni madde', () => {
    expect(hizliEkleYolu(ESLESEN, 'fen', 'benim', false)).toEqual({ tur: 'yeni' });
    expect(hizliEkleYolu(ESLESEN, 'fen', 'benim', true)).toEqual({ tur: 'yeni' });
  });

  it('Ortak liste sekmesinde ad aynıysa eşleşen eşya (ortak listeye eklenir); işaret yok sayılır', () => {
    expect(hizliEkleYolu(ESLESEN, 'Kafa feneri', 'ortak', false)).toEqual({ tur: 'esya', esya: ESLESEN[0] });
  });
});
