// #1060 KK2: gün detayındaki "Pzt kapalı" uyarısı düzenleme listesinin satırında; uyarı kesilmez, önce alt satır kısalır.
import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { anaV5 } from '@/theme';

import { SiralaListesi, type SiralaSatiri } from '../SiralaListesi';

const satir = (id: string, ek: Partial<SiralaSatiri> = {}): SiralaSatiri => ({ id, ad: `Yer ${id}`, saat: '10:00', alt: 'Müze · 1 sa · 11:00\'e kadar', numara: 1, ...ek });
const ciz = (satirlar: SiralaSatiri[]) =>
  render(<SiralaListesi satirlar={satirlar} bas={<Text>Başlangıç</Text>} yukseklik={600} onTasi={() => undefined} onSatirBas={() => undefined} />);

describe('#1060 KK2: sıralama satırında kapalı uyarısı', () => {
  it('uyarı alt satırın sonunda, Adım renginde ve kısalmaz; alt satır kısalabilir', () => {
    const { getByText } = ciz([satir('a', { kapali: 'Pzt kapalı' })]);
    const uyari = getByText(' · Pzt kapalı');
    const stil = StyleSheet.flatten(uyari.props.style);
    expect(stil.color).toBe(anaV5.adim);
    expect(stil.flexShrink).toBe(0);
    expect(StyleSheet.flatten(getByText("Müze · 1 sa · 11:00'e kadar").props.style).flexShrink).toBe(1);
  });

  it('uyarı yoksa alt satır eskisi gibi tek metin', () => {
    const { getByText, queryByText } = ciz([satir('b')]);
    expect(getByText("Müze · 1 sa · 11:00'e kadar")).toBeTruthy();
    expect(queryByText(/kapalı/)).toBeNull();
  });
});
