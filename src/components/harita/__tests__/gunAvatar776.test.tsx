// #776 inceleme 1 (KK4, kanvas `YerEkle_v18_Haller` 3): gün dairesindeki avatar dairenin kardeşi — mutlak konum kenarsız
// sarmalayıcıdan ölçülür (2 pt kenarın içinden değil), taşma sağdan 8 / üstten 10. %90 opaklık yalnız dairede; avatar ve
// işaretçi tam opak.
import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { GUN_PIN_CAP } from '../geo';
import { isaretciOpakligi, PinIcerigi } from '../PinIcerigi';
import type { HaritaPini } from '../tipler';

const gun: HaritaPini = { id: 'g:d1', konum: { lat: 40, lng: 31 }, renk: '#F0A020', tur: 'gun', etiket: '1', opaklik: 0.9, arkadas: { harf: 'A', metin: 'Ayşe ekledi' } };

describe('#776 KK4 gün dairesinde avatar', () => {
  it('avatar dairenin içinde değil kardeşi; sağdan 8, üstten 10 taşar; 16 pt, 2 pt beyaz kenar, 8 px harf', () => {
    const { getByTestId } = render(<PinIcerigi pin={gun} />);
    const daire = getByTestId('gun-daire');
    const avatar = getByTestId('gun-avatar');
    // Kardeş: avatar dairenin altında değil, aynı (kenarsız) sarmalayıcıda.
    expect(daire.findAll((n) => n.props.testID === 'gun-avatar')).toHaveLength(0);
    const sarmal = getByTestId('gun-sarmal');
    expect(sarmal.findAll((n) => n.props.testID === 'gun-avatar').length).toBeGreaterThan(0);
    expect(StyleSheet.flatten(sarmal.props.style)).toEqual({ width: GUN_PIN_CAP, height: GUN_PIN_CAP });
    expect(StyleSheet.flatten(sarmal.props.style).borderWidth).toBeUndefined();
    const a = StyleSheet.flatten(avatar.props.style);
    expect(a).toEqual(expect.objectContaining({ position: 'absolute', right: -8, top: -10, width: 16, height: 16, borderWidth: 2 }));
    expect(a.opacity).toBeUndefined();
    expect(StyleSheet.flatten(daire.props.style).opacity).toBe(0.9);
  });

  it('adı gizli üyede baş harfsiz gri #C4C9D4', () => {
    const { getByTestId } = render(<PinIcerigi pin={{ ...gun, arkadas: { harf: null, metin: 'Bir arkadaşın ekledi' } }} />);
    const avatar = getByTestId('gun-avatar');
    expect(StyleSheet.flatten(avatar.props.style).backgroundColor).toBe('#C4C9D4');
    expect(avatar.children).toHaveLength(0);
  });

  it('işaretçi opaklığı: gün dairesinde 1 (opaklık içeride), diğer pinlerde `opaklik`', () => {
    expect(isaretciOpakligi(gun)).toBe(1);
    expect(isaretciOpakligi({ ...gun, tur: 'durak', opaklik: 0.4 })).toBe(0.4);
    expect(isaretciOpakligi({ ...gun, tur: 'hap', opaklik: undefined })).toBe(1);
  });
});
