// #890 ek not: belirtme ekine tamlama kuralı geldi ("Beyoğlu'nu"), ama bavul düğmesi eşya adını tamlama sezgisine sokmaz;
// "Spor ayakkabı’yı" bozulmasın. Tamlama kuralına geçiş Ürün kararıyla.
import { describe, expect, it } from '@jest/globals';

import { ekleDugmesi } from '../bavul';

describe('#890 bavul düğmesinde eşya adının belirtme eki', () => {
  it('son kelimesi yalın eşya adı -y- alır', () => {
    expect(ekleDugmesi('benim', ['Spor ayakkabı'])).toBe('Spor ayakkabı’yı bavuluma ekle');
    expect(ekleDugmesi('ortak', ['Mini ütü'])).toBe('Mini ütü’yü ortak listeye ekle');
    expect(ekleDugmesi('benim', ['Havlu'])).toBe('Havlu’yu bavuluma ekle');
    expect(ekleDugmesi('benim', ['Çadır'])).toBe('Çadır’ı bavuluma ekle');
  });
});
