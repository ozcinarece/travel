// #786 KK1: adı gizli üyenin avatarı hapta, tüm il dairesinde ve gün dairesinde aynı gri: temadaki `yerEkleV18.gunsuz` (#C4C9D4).
import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { yerEkleV18 } from '@/theme';

import { PinIcerigi } from '../PinIcerigi';
import type { HaritaPini } from '../tipler';

const gizli = { harf: null, metin: 'Bir arkadaşın ekledi' };
const temel = { konum: { lat: 40, lng: 31 }, renk: '#F0A020', arkadas: gizli } as const;
const pinler: [string, HaritaPini, string][] = [
  ['hap', { ...temel, id: 'h1', tur: 'hap', hapMetin: 'Gölcük' }, 'hap-avatar'],
  ['tüm il dairesi', { ...temel, id: 'd1', tur: 'daire', etiket: '3' }, 'daire-avatar'],
  ['gün dairesi', { ...temel, id: 'g:d1', tur: 'gun', etiket: '1' }, 'gun-avatar'],
];

describe('#786 KK1 adı gizli üyenin avatarı her pinde aynı gri', () => {
  it.each(pinler)('%s: baş harfsiz, #C4C9D4', (_ad, pin, testID) => {
    const avatar = render(<PinIcerigi pin={pin} />).getByTestId(testID);
    expect(yerEkleV18.gunsuz).toBe('#C4C9D4');
    expect(StyleSheet.flatten(avatar.props.style).backgroundColor).toBe(yerEkleV18.gunsuz);
    expect(avatar.children).toHaveLength(0);
  });

  it('adı görünen üyede avatar Gece kalır', () => {
    const avatar = render(<PinIcerigi pin={{ ...pinler[0][1], arkadas: { harf: 'A', metin: 'Ayşe ekledi' } }} />).getByTestId('hap-avatar');
    expect(StyleSheet.flatten(avatar.props.style).backgroundColor).not.toBe(yerEkleV18.gunsuz);
  });
});
