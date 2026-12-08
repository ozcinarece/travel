// #869 madde 4 (UX önerileri kanvası `Profil_v41_BosHaller` C): gezi türü çoklu seçicisinin açık hali — alt çekmece, başlık ve
// not, "Her gezi" + 8 pt ayraç + `ETIKETLER` sırasıyla 8 tür (uzun ad), satır 48, onay kutusu 22, Gece dolu "Tamam"; seçim kuralı.
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { ETIKETLER, geziTuruDokunus } from '@/features/canta/canta';

import { GeziTuruSecici } from '../GeziTuruSecici';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);

describe('#869 madde 4 seçim kuralı', () => {
  it('"Her gezi" diğerlerini temizler; tür seçilince "Her gezi" kalkar; tür kalmazsa "Her gezi"; sonuç ETIKETLER sırasında', () => {
    expect(geziTuruDokunus(['kamp', 'araba'], null)).toEqual([]);
    expect(geziTuruDokunus([], null)).toEqual([]);
    expect(geziTuruDokunus([], 'araba')).toEqual(['araba']);
    expect(geziTuruDokunus(['araba'], 'kamp')).toEqual(['kamp', 'araba']);
    expect(geziTuruDokunus(['kamp', 'araba'], 'kamp')).toEqual(['araba']);
    expect(geziTuruDokunus(['araba'], 'araba')).toEqual([]);
  });
});

function Sarici({ ilk = [] as string[], onKapat = () => {} }) {
  const [secili, setSecili] = useState<string[]>(ilk);
  return <GeziTuruSecici acik secili={secili} onDegistir={setSecili} onKapat={onKapat} />;
}

const kutu = (ad: string) => screen.getByRole('checkbox', { name: ad });
const isaretli = () =>
  screen
    .getAllByRole('checkbox')
    .filter((c) => c.props.accessibilityState?.checked)
    .map((c) => c.props.accessibilityLabel);

describe('#869 madde 4 çekmece', () => {
  it('başlık (header) ve not; "Her gezi", ayraç, 8 tür uzun adla ETIKETLER sırasında; ölçüler kanvastan', () => {
    render(<Sarici ilk={['kamp', 'araba']} />);
    expect(screen.getByRole('header', { name: 'Gezi türü' })).toHaveStyle({ fontSize: 18, letterSpacing: -0.3 });
    expect(screen.getByText('Birden çok tür seçebilirsin.')).toHaveStyle({ fontSize: 13, color: '#4a5274' });
    expect(screen.getAllByRole('checkbox').map((c) => c.props.accessibilityLabel)).toEqual([
      'Her gezi',
      'Şehir',
      'Deniz tatili',
      'Kamp',
      'Kaplıca',
      'Kış ve kayak',
      'Doğa yürüyüşü',
      'Yurt dışı',
      'Araba yolculuğu',
    ]);
    expect(ETIKETLER).toHaveLength(8);
    expect(screen.getByTestId('gezi-turu-ayrac')).toHaveStyle({ height: 8, marginHorizontal: -16, backgroundColor: '#f1f3f8' });
    expect(kutu('Şehir')).toHaveStyle({ height: 48, borderBottomWidth: 1, borderBottomColor: '#E4E7EE' });
    expect(StyleSheet.flatten(kutu('Araba yolculuğu').props.style).borderBottomWidth).toBeUndefined();
    expect(screen.getByTestId('gezi-turu-sehir-kutu')).toHaveStyle({ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: '#C3C8D4' });
    expect(screen.getByTestId('gezi-turu-kamp-kutu')).toHaveStyle({ width: 22, height: 22, backgroundColor: '#152a6b' });
    expect(screen.getByText('Kamp')).toHaveStyle({ fontSize: 16, fontFamily: 'Figtree_600SemiBold' });
    expect(screen.getByText('Şehir')).toHaveStyle({ fontSize: 16, fontFamily: 'Figtree_400Regular' });
    const tamam = screen.getByTestId('gezi-turu-tamam');
    expect(tamam).toHaveStyle({ height: 48, borderRadius: 24, backgroundColor: '#152a6b' });
    expect(screen.getByText('Tamam')).toHaveStyle({ color: '#ffffff', fontSize: 15 });
    expect(screen.queryByText('Vazgeç')).toBeNull();
  });

  it('dokunuş anında yazılır: tür "Her gezi"yi kaldırır, "Her gezi" türleri temizler, son tür kalkınca "Her gezi"; Tamam kapatır', () => {
    const kapat = jest.fn();
    render(<Sarici onKapat={kapat} />);
    expect(isaretli()).toEqual(['Her gezi']);
    fireEvent.press(kutu('Deniz tatili'));
    fireEvent.press(kutu('Şehir'));
    expect(isaretli()).toEqual(['Şehir', 'Deniz tatili']);
    fireEvent.press(kutu('Her gezi'));
    expect(isaretli()).toEqual(['Her gezi']);
    fireEvent.press(kutu('Kamp'));
    fireEvent.press(kutu('Kamp'));
    expect(isaretli()).toEqual(['Her gezi']);
    fireEvent.press(screen.getByTestId('gezi-turu-tamam'));
    expect(kapat).toHaveBeenCalledTimes(1);
  });
});

describe('#1197 KK3 · KK4 büyük yazı boyutu', () => {
  it('çekmece en çok ekranın %85\'i; tür listesi kayan alanda, başlık ve "Tamam" onun dışında (sabit)', () => {
    render(<Sarici />);
    const liste = screen.getByTestId('gezi-turu-liste');
    expect(liste.type).toBe('RCTScrollView');
    expect(StyleSheet.flatten(liste.props.style)).toMatchObject({ flexGrow: 0, flexShrink: 1, marginHorizontal: -16 });
    // Bütün seçenekler listenin içinde; başlık ve Tamam dışında.
    expect(within(liste).getAllByRole('checkbox')).toHaveLength(ETIKETLER.length + 1);
    expect(within(liste).queryByRole('header')).toBeNull();
    expect(within(liste).queryByTestId('gezi-turu-tamam')).toBeNull();
    // Kayan alanı taşıyan çekmece kutusu %85 ile sınırlı; Tamam aynı kutuda, listeden sonra.
    let kutu = liste.parent;
    while (kutu && StyleSheet.flatten(kutu.props.style)?.maxHeight === undefined) kutu = kutu.parent;
    expect(StyleSheet.flatten(kutu!.props.style).maxHeight).toBe('85%');
    expect(within(kutu!).getByTestId('gezi-turu-tamam')).toBeTruthy();
    expect(within(kutu!).getByRole('header', { name: 'Gezi türü' })).toBeTruthy();
  });
});

