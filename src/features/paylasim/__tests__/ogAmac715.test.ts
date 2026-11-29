// #715 KK1: paylaşım önizlemesinin amaç zemini görselleri (scripts/og-amac-gorselleri.mjs) `AmacKapagi` ile aynı zemin, tepe,
// daire ve ikonu kullanır. Betik TypeScript içe aktaramadığı için renkler ve yollar orada kopya; bu test ayrışmadıklarını denetler.
import { describe, expect, it } from '@jest/globals';

import { AMAC_OG_IKONLARI, AMAC_OG_TONLARI } from '../../../../scripts/og-amac-gorselleri.mjs';
import { amacTonu } from '../../../../scripts/web-paylasim-og.mjs';
import { AMAC_IKON_YOLLARI } from '@/components/ortak/AmacKapagi';
import { AKIS_AMACLARI } from '@/features/icerik/amaclar';
import { amacTonlari } from '@/theme';

describe('önizleme amaç zemini (#715)', () => {
  it('renkler src/theme.ts amacTonlari ile aynı', () => {
    expect(AMAC_OG_TONLARI).toEqual(amacTonlari);
    expect(Object.keys(AMAC_OG_TONLARI)).toEqual(Object.keys(amacTonlari));
  });

  it('ikon yolları AmacKapagi AMAC_IKON_YOLLARI ile aynı', () => {
    expect(AMAC_OG_IKONLARI).toEqual(AMAC_IKON_YOLLARI);
  });

  it('worker ton seçimi uygulamanın amaç listesiyle aynı; başka her değer yok', () => {
    for (const amac of AKIS_AMACLARI) expect(amacTonu(amac)).toBe(amac);
    for (const amac of ['yok', 'deniz', null, undefined, '']) expect(amacTonu(amac)).toBe('yok');
  });
});
