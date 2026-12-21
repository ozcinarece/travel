import { describe, expect, it } from '@jest/globals';

import { aramaMetni, fotoDurumu, ilSatiri, suzgecSayilari, yerleriSuz, type IlYeri, type YerDurumu } from '../ilCalisma';

const yer = (id: string, ad: string, durum: YerDurumu, ek: Partial<IlYeri> = {}): IlYeri => ({
  id,
  il_slug: 'bitlis',
  sira: Number(id.replace(/\D/g, '')) || 1,
  ad,
  kategori: 'tarih',
  amaclar: [],
  ilce: 'Merkez',
  merkeze_km: null,
  neden: null,
  place_id: null,
  gorunur: durum === 'oneri',
  durum,
  foto_url: null,
  foto_atif: null,
  konum_dogrulanamadi: false,
  ...ek,
});

// Bitlis: gizli küçük camiler bugün `aday` okunur (#1578); Yerler sekmesi hepsini gösterir.
const YERLER = [
  yer('y1', 'Nemrut Krater Gölü', 'oneri', { ilce: 'Tatvan', kategori: 'doga' }),
  yer('y2', 'Bitlis Kalesi', 'oneri', { foto_url: 'https://x.supabase.co/storage/v1/object/public/icerik/kapak/oneri/yer/bitlis/aaaaaaaaaaaaaaaaaaaaaaaa.webp' }),
  yer('y3', 'Gökmeydan Camii', 'aday'),
  yer('y4', 'Şerefiye Camii', 'aday'),
  yer('y5', 'Meltem Büryan Salonu', 'yeni', { ilce: 'Tatvan', kategori: 'yemek' }),
  yer('y6', 'Kef Kalesi', 'elendi', { ilce: 'Adilcevaz' }),
];
const ADAYLAR = new Map([
  ['y1', 3],
  ['y5', 2],
  ['y3', 1],
]);
const BOS = { durum: null, foto: null, metin: '' };

describe('#1574 B2a il çalışma alanı › Yerler', () => {
  it('süzgeçsiz bütün yerler (öneri, aday, yeni, elendi) listedeki sırayla gelir', () => {
    expect(yerleriSuz(YERLER, BOS, ADAYLAR).map((y) => y.id)).toEqual(['y1', 'y2', 'y3', 'y4', 'y5', 'y6']);
  });

  it('fotoğraf durumu: onaylı fotoğraf adaydan önce, aday yoksa Yok', () => {
    expect(fotoDurumu(YERLER[1], 2)).toBe('onayli');
    expect(fotoDurumu(YERLER[0], 3)).toBe('aday');
    expect(fotoDurumu(YERLER[3], 0)).toBe('yok');
  });

  it('durum, fotoğraf ve arama birlikte süzer', () => {
    expect(yerleriSuz(YERLER, { ...BOS, durum: 'aday' }, ADAYLAR).map((y) => y.ad)).toEqual(['Gökmeydan Camii', 'Şerefiye Camii']);
    expect(yerleriSuz(YERLER, { ...BOS, durum: 'aday', foto: 'yok' }, ADAYLAR).map((y) => y.id)).toEqual(['y4']);
    expect(yerleriSuz(YERLER, { ...BOS, metin: 'tatvan' }, ADAYLAR).map((y) => y.id)).toEqual(['y1', 'y5']);
    // Türkçe harf farkı yok sayılır.
    expect(yerleriSuz(YERLER, { ...BOS, metin: 'serefiye' }, ADAYLAR).map((y) => y.id)).toEqual(['y4']);
    expect(aramaMetni('  İĞNE Göl ')).toBe('igne gol');
  });

  it('çip sayıları: durum sayısı fotoğraf süzgecine, fotoğraf sayısı durum süzgecine göre', () => {
    const tum = suzgecSayilari(YERLER, BOS, ADAYLAR);
    expect(tum).toEqual({ hepsi: 6, durum: { oneri: 2, aday: 2, yeni: 1, elendi: 1 }, foto: { onayli: 1, aday: 3, yok: 2 } });
    const adayli = suzgecSayilari(YERLER, { ...BOS, foto: 'aday', durum: 'oneri' }, ADAYLAR);
    expect(adayli.hepsi).toBe(3);
    expect(adayli.durum).toEqual({ oneri: 1, aday: 1, yeni: 1, elendi: 0 });
    expect(adayli.foto).toEqual({ onayli: 1, aday: 1, yok: 0 });
  });

  it('il listesi satırı: öneri + aday sayısı; yeni ve elenen sayılmaz', () => {
    expect(
      ilSatiri({ il_slug: 'bitlis', il: 'Bitlis', yayinda: false, il_oneriler: YERLER.map((y) => ({ durum: y.durum })) }),
    ).toEqual({ il_slug: 'bitlis', il: 'Bitlis', yayinda: false, oneri: 2, aday: 2 });
    expect(ilSatiri({ il_slug: 'van', il: 'Van', yayinda: true, il_oneriler: null })).toMatchObject({ oneri: 0, aday: 0 });
  });
});
