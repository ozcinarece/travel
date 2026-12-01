// #835 inceleme 6: v24 dairesinin vurgusu — numaralı ve tikli (listedeki) daire seçilince ikisi de Lacivert dolgu alır.
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { renk } from '@/theme';

import { PinIcerigi } from '../PinIcerigi';
import type { HaritaPini } from '../tipler';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const pin = (p: Partial<HaritaPini>): HaritaPini => ({ id: 'o:a', konum: { lat: 0, lng: 0 }, renk: renk.ana, tur: 'daire', etiket: '3', ...p });
const zemin = (p: HaritaPini) => StyleSheet.flatten(render(<PinIcerigi pin={p} />).getByTestId('v24-daire').props.style).backgroundColor;

describe('#835 v24 daire vurgusu', () => {
  it('numaralı: beyaz → seçili Lacivert', () => {
    expect(zemin(pin({ hapRozet: 'numara' }))).toBe(renk.zemin);
    expect(zemin(pin({ hapRozet: 'numara', secili: true }))).toBe(renk.ana);
  });
  it('tikli: Mandalina → seçili Lacivert (tik Mandalina kalır)', () => {
    expect(zemin(pin({ hapRozet: 'tik' }))).toBe(renk.vurgu);
    expect(zemin(pin({ hapRozet: 'tik', secili: true }))).toBe(renk.ana);
  });
});
