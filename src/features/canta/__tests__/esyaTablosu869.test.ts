// #869 KK4–KK5 (kanvas r39 `Profil_v28_Cantam`, not `nProf28`): Profil › Çantam tablosunun saf hesapları — gezi türü sütunu,
// sayılı haplar, çoklu tür seçimi, tablo sırası ve "Yeni eşya yaz…" kutusunun kategori tahmini.
import { describe, expect, it } from '@jest/globals';

import { hapMetni, suzgecler, tabloSirasi, turDegistir, turMetni, type Esya } from '@/features/canta/canta';
import { kategoriTahmini } from '@/features/canta/kategoriTahmini';

const esya = (id: string, ad: string, etiketler: string[] = [], kategori: string | null = 'kiyafet'): Esya => ({ id, ad, kategori, kategori_id: null, etiketler, created_at: '2026-11-30T10:00:00Z' });

describe('#869 KK4 gezi türü sütunu ve sayılı haplar', () => {
  it('etiketsiz "Her gezi"; etiketler kısa adla, sabit sırada', () => {
    expect(turMetni([])).toBe('Her gezi');
    expect(turMetni(['kamp', 'deniz'])).toBe('Deniz · Kamp');
    expect(turMetni(['araba', 'kamp'])).toBe('Kamp · Araba');
    expect(turMetni(['kis', 'doga', 'yurtdisi'])).toBe('Kış · Doğa · Yurt dışı');
  });

  it('haplar: Tümü, Her gezi, sonra kullanılan etiketler; her birinde o süzgeçteki eşya sayısı', () => {
    const liste = [esya('1', 'Powerbank'), esya('2', 'Mayo', ['deniz']), esya('3', 'Güneş kremi', ['deniz', 'kamp']), esya('4', 'Uyku tulumu', ['kamp']), esya('5', 'Termos', ['kamp', 'araba'])];
    expect(suzgecler(liste).map((h) => hapMetni(h, liste))).toEqual(['Tümü (5)', 'Her gezi (1)', 'Kamp (3)', 'Deniz (2)', 'Araba (1)']);
    expect(hapMetni('tumu', [])).toBe('Tümü (0)');
  });
});

describe('#869 KK5 gezi türü çoklu seçimi', () => {
  it('ekler ya da çıkarır; sonuç sabit sırada; boş = her gezi', () => {
    expect(turDegistir([], 'kamp')).toEqual(['kamp']);
    expect(turDegistir(['kamp'], 'deniz')).toEqual(['deniz', 'kamp']);
    expect(turDegistir(['deniz', 'kamp'], 'deniz')).toEqual(['kamp']);
    expect(turDegistir(['kamp'], 'kamp')).toEqual([]);
  });
});

describe('#869 KK5 tablo sırası', () => {
  it('bu oturumda eklenenler en üstte (en yenisi önce), sonra liste sırası', () => {
    const liste = [esya('a', 'A'), esya('b', 'B'), esya('y1', 'Y1'), esya('c', 'C'), esya('y2', 'Y2')];
    expect(tabloSirasi(liste, ['y1', 'y2']).map((e) => e.id)).toEqual(['y2', 'y1', 'a', 'b', 'c']);
    expect(tabloSirasi(liste, []).map((e) => e.id)).toEqual(['a', 'b', 'y1', 'c', 'y2']);
    // Süzgeçte görünmeyen yeni eşya sırayı bozmaz.
    expect(tabloSirasi(liste.slice(0, 2), ['y1']).map((e) => e.id)).toEqual(['a', 'b']);
  });
});

describe('#869 KK5 "Yeni eşya yaz…" kategori tahmini', () => {
  it('profil listesindeki aynı ad önce, sonra sözlük; bulunamazsa "Diğer"', () => {
    const profil = [esya('1', 'Fotoğraf makinesi çantası', [], 'kiyafet')];
    expect(kategoriTahmini('fotoğraf makinesi çantası', profil)).toBe('kiyafet');
    expect(kategoriTahmini('Kafa feneri', profil)).toBe('kamp_ekipmani');
    expect(kategoriTahmini('Powerbank 20.000 mAh', profil)).toBe('elektronik');
    expect(kategoriTahmini('Zımbırtı', profil)).toBe('diger');
    expect(kategoriTahmini('   ', profil)).toBe('diger');
  });
});
