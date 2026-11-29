import { describe, expect, it } from '@jest/globals';

import { benzinKurusu, ciftAlanlari, ciftFormu, ciftSirasi, dakikaya, kurusa, tarihMetni, tuketime, tuketimMetni, type YolCifti } from '../yolFiyat';

// #737 KK16: BO › Yol fiyatları — form ↔ satır (kuruş, tek yön), veritabanı kısıtlarıyla aynı denetim.
const cift: YolCifti = {
  id: 'c1',
  ad_a: 'Eskişehir',
  ad_b: 'İstanbul',
  kopru_otoyol_kurus: 45000,
  tren_min_kurus: 50000,
  tren_max_kurus: 60000,
  tren_dakika: 205,
  tren_alt: 'Söğütlüçeşme → Eskişehir, standart bilet',
  otobus_min_kurus: 55000,
  otobus_max_kurus: 65000,
  otobus_dakika: 290,
  otobus_alt: null,
  ucak_min_kurus: null,
  ucak_max_kurus: null,
  ucak_dakika: null,
  ucak_alt: null,
  guncellendi: '2026-11-29',
};

describe('#737 KK16 yol fiyatları formu', () => {
  it('satır → form → satır değişmeden döner', () => {
    const f = ciftFormu(cift);
    expect(f.kopru).toBe('450');
    expect(f.tren).toEqual({ min: '500', max: '600', dakika: '205', alt: 'Söğütlüçeşme → Eskişehir, standart bilet' });
    expect(f.ucak).toEqual({ min: '', max: '', dakika: '', alt: '' });
    const sonuc = ciftAlanlari(f);
    const { id: _id, ad_a: _a, ad_b: _b, guncellendi: _g, ...beklenen } = cift;
    expect(sonuc).toEqual({ alanlar: beklenen });
  });

  it('₺ metni kuruşa: binlik nokta, virgüllü kuruş; sıfır geçerli; boş null', () => {
    expect(kurusa('1.250')).toBe(125000);
    expect(kurusa('1.250,50')).toBe(125050);
    expect(kurusa('0')).toBe(0);
    expect(kurusa('  ')).toBeNull();
    expect(kurusa('abc')).toBeUndefined();
    expect(dakikaya('205')).toBe(205);
    expect(dakikaya('0')).toBeUndefined();
    expect(dakikaya('3 sa')).toBeUndefined();
  });

  it('bir türün alanları birlikte; en az ≤ en çok; alt satır fiyatsız olmaz', () => {
    const f = ciftFormu(cift);
    expect(ciftAlanlari({ ...f, ucak: { min: '1.500', max: '', dakika: '', alt: '' } })).toEqual({ hatalar: ['ucak.max', 'ucak.dakika'] });
    expect(ciftAlanlari({ ...f, tren: { ...f.tren, min: '700' } })).toEqual({ hatalar: ['tren.max'] });
    expect(ciftAlanlari({ ...f, ucak: { min: '', max: '', dakika: '', alt: 'Esenboğa' } })).toEqual({ hatalar: ['ucak.alt'] });
    expect(ciftAlanlari({ ...f, kopru: 'x' })).toEqual({ hatalar: ['kopru'] });
  });

  it('genel ayarlar: benzin ₺/L ve tüketim L/100 km', () => {
    expect(benzinKurusu('55')).toBe(5500);
    expect(benzinKurusu('55,40')).toBe(5540);
    expect(benzinKurusu('0,5')).toBeUndefined();
    expect(tuketime('6,5')).toBe(6.5);
    expect(tuketime('7')).toBe(7);
    expect(tuketime('45')).toBeUndefined();
    expect(tuketime('')).toBeUndefined();
    expect(tuketimMetni(6.5)).toBe('6,5');
  });

  it('tarih ve sıra', () => {
    expect(tarihMetni('2026-11-29')).toBe('29 Kasım 2026');
    const liste = [
      { ad_a: 'İzmir', ad_b: 'İstanbul' },
      { ad_a: 'Ankara', ad_b: 'İstanbul' },
      { ad_a: 'Bursa', ad_b: 'İstanbul' },
    ].sort(ciftSirasi);
    expect(liste.map((c) => c.ad_a)).toEqual(['Ankara', 'Bursa', 'İzmir']);
  });
});
