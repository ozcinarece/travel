// #817 KK7 (kanvas r40 `Canta_v21_Ver` 7): gezi ⋯ menüsünde "Çanta"nın 8 px sağında Mandalina sayı rozeti (en az 22 × 22, köşe 11,
// rakam 12/800 Gece); boşta eşya yoksa rozet yok. Ekran okuyucu "Çanta, 2 eşya boşta".
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { SecimMenusu } from '@/components/program/SecimMenusu';
import { t } from '@/i18n';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);

const ciz = (n: number, onPress = jest.fn()) =>
  render(
    <SecimMenusu
      acik
      baslik="Kazdağları hafta sonu"
      secenekler={[{ etiket: t('canta.menu'), rozet: n > 0 ? { sayi: n, etiket: t('canta.menuRozet', { n }) } : undefined, onPress }]}
      onKapat={() => undefined}
    />,
  );

describe('#817 KK7 menü rozeti', () => {
  it('boşta eşya varsa "Çanta" yanında rozet; okunuşu "Çanta, 2 eşya boşta"', () => {
    const onPress = jest.fn();
    ciz(2, onPress);
    const satir = screen.getByRole('button', { name: 'Çanta, 2 eşya boşta' });
    expect(screen.getByText('Çanta')).toBeTruthy();
    // Rozet ekran okuyucudan gizli (okunuş satırın etiketinde).
    const rakam = screen.getByText('2', { includeHiddenElements: true });
    expect(StyleSheet.flatten(rakam.props.style)).toEqual(expect.objectContaining({ fontSize: 12, color: '#152a6b' }));
    let rozet = rakam.parent;
    while (rozet && !StyleSheet.flatten(rozet.props.style)?.minWidth) rozet = rozet.parent;
    expect(StyleSheet.flatten(rozet!.props.style)).toEqual(expect.objectContaining({ minWidth: 22, height: 22, borderRadius: 11, backgroundColor: '#ff7a1a' }));
    expect(StyleSheet.flatten(satir.props.style)).toEqual(expect.objectContaining({ flexDirection: 'row', gap: 8 }));
    fireEvent.press(satir);
    expect(onPress).toHaveBeenCalled();
  });

  it('boşta eşya yoksa rozet yok, metin yalnız "Çanta"', () => {
    ciz(0);
    expect(screen.getByText('Çanta')).toBeTruthy();
    expect(screen.queryByText('0', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByText(/üstlenilmedi/)).toBeNull();
  });
});
