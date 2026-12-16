import { describe, expect, it } from '@jest/globals';

import { adaAdresi, adaIli } from './adres';

describe('#1562 ada adresi', () => {
  it('şehir etiketinden ili bulur', () => {
    expect(adaIli('Bolu')).toBe('bolu');
    expect(adaIli('Bolu, Türkiye')).toBe('bolu');
    expect(adaIli('BOLU')).toBe('bolu');
    expect(adaIli('Boluca')).toBeNull();
    expect(adaIli('Düzce')).toBeNull();
    expect(adaIli(null)).toBeNull();
  });
  it('web göreli, uygulama alan adıyla açar', () => {
    expect(adaAdresi('bolu', true)).toBe('/ada/bolu.html');
    expect(adaAdresi('bolu', false, 'gezi-web.pages.dev')).toBe('https://gezi-web.pages.dev/ada/bolu.html');
    expect(adaAdresi('bolu', false, undefined)).toBeNull();
  });
});
