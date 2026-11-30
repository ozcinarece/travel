// #381: Giriş ekranının tanıtım kartı yayındaki `istanbulda-bir-gun`'un ilk iki durağını gösterir (kanvas Ekran01Giris).
// KK1: Sultanahmet Camii · 30 dk → 5 dk yürüyüş → 11:17 Ayasofya. KK2: Roma örneği (Roma, Forum Romanum, Pantheon) hiçbir
// yerde geçmez.
import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import GirisEkrani from '@/app/(auth)/giris';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/features/auth/giris', () => ({
  appleKullanilabilir: async () => false,
  appleIleGiris: jest.fn(),
  googleIleGiris: jest.fn(),
  girisHataAnahtari: () => 'giris.hata',
  iptalMi: () => false,
}));

function tumMetin(): string {
  return screen
    .UNSAFE_queryAllByType(Text)
    .map((n) => [n.props.children].flat(Infinity).filter((c) => typeof c === 'string').join(''))
    .join(' | ');
}

describe('#381 giriş tanıtım kartı', () => {
  it('KK1: İstanbul gezisinin ilk iki durağı, plan verisindeki süre ve saatlerle', async () => {
    render(<GirisEkrani />);
    await screen.findByText('10:42');
    expect(screen.getByText(/Sultanahmet Camii/)).toBeTruthy();
    expect(screen.getByText('· 30 dk')).toBeTruthy();
    expect(screen.getByText('5 dk yürüyüş')).toBeTruthy();
    expect(screen.getByText('11:17')).toBeTruthy();
    expect(screen.getByText(/Ayasofya/)).toBeTruthy();
    expect(screen.getByText('· Ayşe ekledi')).toBeTruthy();
  });

  it('Hizalama: 1. satır taban çizgisine (kanvas baseline), 2. satır (26 px hap) ortaya', async () => {
    render(<GirisEkrani />);
    await screen.findByText('10:42');
    expect(StyleSheet.flatten(screen.getByTestId('onizleme-satir1').props.style).alignItems).toBe('baseline');
    expect(StyleSheet.flatten(screen.getByTestId('onizleme-satir2').props.style).alignItems).toBe('center');
  });

  it('KK2: Roma, Forum Romanum ve Pantheon geçmez', async () => {
    render(<GirisEkrani />);
    await screen.findByText('10:42');
    const metin = tumMetin();
    expect(metin).toContain('Sultanahmet Camii');
    expect(metin).not.toMatch(/Roma|Forum Romanum|Pantheon/);
  });
});
