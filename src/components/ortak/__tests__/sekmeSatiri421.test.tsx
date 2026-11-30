import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { ScrollView } from 'react-native';

import { Sekme, SekmeSatiri, seciliKaydirma } from '../Sekme';

// #421: sığmayan sekme satırı yatay kayar; seçili sekme görünür alana getirilir.
describe('seciliKaydirma (#421)', () => {
  it('tümüyle görünen sekmede kaydırma yok', () => {
    expect(seciliKaydirma(16, 80, 0, 360)).toBeNull();
  });
  it('sağda taşan sekme kenarıyla birlikte görünür alana gelir', () => {
    // 5. sekme: x 367, genişlik 81 → sağ kenar 448 + 24 (#829 KK2) = 472; 360 px'te 112 kaydırılır.
    expect(seciliKaydirma(367, 81, 0, 360)).toBe(112);
  });
  it('solda kalan sekmeye geri kaydırılır (0’ın altına inmez)', () => {
    expect(seciliKaydirma(16, 80, 104, 360)).toBe(0);
    expect(seciliKaydirma(120, 57, 200, 360)).toBe(96);
  });
  it('genişlik bilinmeden kaydırılmaz', () => {
    expect(seciliKaydirma(367, 81, 0, 0)).toBeNull();
  });
});

describe('SekmeSatiri (#421)', () => {
  const ad = ['Nasıl gezilir', 'Ne yenir', 'Mahalleler', 'İpuçları', 'Gece hayatı'];
  const ciz = (secili: number) => (
    <SekmeSatiri aralik={24} etiket="Rehber bölümleri">
      {ad.map((b, i) => (
        <Sekme key={b} baslik={b} boyut={15} secili={i === secili} onPress={() => {}} />
      ))}
    </SekmeSatiri>
  );

  it('etiket sekme listesinin erişilebilir adı', () => {
    const e = render(ciz(0));
    // RNTL ScrollView'u rol sorgusunda saymaz; ad ve rol prop'tan.
    expect(e.getByLabelText('Rehber bölümleri').props.accessibilityRole).toBe('tablist');
    expect(e.getAllByRole('tab')).toHaveLength(5);
  });

  it('seçili sekme değişince görünür alana kaydırılır', () => {
    const kaydir = jest.spyOn(ScrollView.prototype as unknown as { scrollTo: (o: unknown) => void }, 'scrollTo').mockImplementation(() => {});
    const e = render(ciz(0));
    const satir = e.getByLabelText('Rehber bölümleri');
    fireEvent(satir, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 45 } } });
    const xler = [16, 120, 201, 293, 367];
    const wler = [80, 57, 69, 50, 81];
    e.getAllByRole('tab').forEach((t, i) => fireEvent(t.parent!, 'layout', { nativeEvent: { layout: { x: xler[i], y: 0, width: wler[i], height: 44 } } }));
    expect(kaydir).not.toHaveBeenCalled();
    e.rerender(ciz(4));
    expect(kaydir).toHaveBeenLastCalledWith({ x: 112, animated: true });
    kaydir.mockRestore();
  });
});
