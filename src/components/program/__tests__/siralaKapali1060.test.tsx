// #1060 KK2: gün detayındaki "Pzt kapalı" uyarısı düzenleme listesinin satırında; uyarı kesilmez, önce alt satır kısalır.
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { t } from '@/i18n';
import { anaV5 } from '@/theme';

import { SiralaListesi, TASI_EYLEMI, TASI_HITSLOP, TASI_SATIR_YUKSEKLIK, type SiralaSatiri } from '../SiralaListesi';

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

  it('#1088 KK4: tür verilince önce tür, sonra süre kısalır; uyarı ve bağlantı kısalmaz', () => {
    const { getByText } = ciz([satir('t', { altTur: 'Müze', kapali: 'Pzt kapalı', kapaliUzun: 'Pazartesi kapalı', onBaskaGuneTasi: () => undefined })]);
    const tur = StyleSheet.flatten(getByText('Müze').props.style).flexShrink!;
    const ara = StyleSheet.flatten(getByText(" · 1 sa · 11:00'e kadar").props.style).flexShrink!;
    expect(tur).toBeGreaterThan(ara);
    expect(ara).toBeGreaterThan(0);
    expect(StyleSheet.flatten(getByText(' · Pzt kapalı').props.style).flexShrink).toBe(0);
    expect(StyleSheet.flatten(getByText(t('plan.baskaGuneTasiBag')).props.style).flexShrink ?? 0).toBe(0);
  });

  it('taşınacak gün varsa "Başka güne taşı" bağlantısı; ekran okuyucu etiketi uzun uyarıyla', () => {
    const tasi = jest.fn();
    const { getByLabelText, getByText } = ciz([satir('c', { kapali: 'Pzt kapalı', kapaliUzun: 'Pazartesi kapalı', onBaskaGuneTasi: tasi })]);
    expect(getByText(t('plan.baskaGuneTasiBag'))).toBeTruthy();
    fireEvent.press(getByLabelText(t('plan.kapaliTasiEtiket', { uyari: 'Pazartesi kapalı' })));
    expect(tasi).toHaveBeenCalledTimes(1);
  });

  it('uyarı yoksa alt satır eskisi gibi tek metin', () => {
    const { getByText, queryByText } = ciz([satir('b')]);
    expect(getByText("Müze · 1 sa · 11:00'e kadar")).toBeTruthy();
    expect(queryByText(/kapalı/)).toBeNull();
  });
});

describe('#1088 KK2 · KK3: "Başka güne taşı" ekran okuyucu ve dokunma alanı', () => {
  it('KK2: satır uzun uyarıyı okur, "Başka güne taşı" satırın özel eylemi ve ipucu; eylem taşımayı açar, satır dokunuşunu değil', () => {
    const tasi = jest.fn();
    const bas = jest.fn();
    const { getByLabelText } = render(
      <SiralaListesi satirlar={[satir('c', { kapali: 'Pzt kapalı', kapaliUzun: 'Pazartesi kapalı', onBaskaGuneTasi: tasi })]} bas={<Text>Başlangıç</Text>} yukseklik={600} onTasi={() => undefined} onSatirBas={bas} />,
    );
    const satirDugme = getByLabelText("10:00, Yer c, Müze, 1 sa, 11:00'e kadar, Pazartesi kapalı");
    expect(satirDugme.props.accessibilityHint).toBe(t('plan.baskaGuneTasi'));
    expect(satirDugme.props.accessibilityActions).toEqual([{ name: TASI_EYLEMI, label: t('plan.baskaGuneTasi') }]);
    fireEvent(satirDugme, 'accessibilityAction', { nativeEvent: { actionName: TASI_EYLEMI } });
    expect(tasi).toHaveBeenCalledTimes(1);
    expect(bas).not.toHaveBeenCalled();
  });

  it('KK2: taşınacak gün yoksa eylem ve ipucu yok; uyarısız satırın etiketi değişmez', () => {
    const { getByLabelText, queryByLabelText } = ciz([satir('d', { kapali: 'Pzt kapalı', kapaliUzun: 'Pazartesi kapalı' }), satir('e')]);
    const d = getByLabelText(/Yer d, .*Pazartesi kapalı$/);
    expect(d.props.accessibilityActions).toBeUndefined();
    expect(d.props.accessibilityHint).toBeUndefined();
    expect(queryByLabelText(/Yer e/)).toBeNull();
  });

  it('KK3: dokunma alanı 18 + üst + alt ≥ 44 pt; alt payı satırın dolgusunu aşmaz, sütun dolguya uzanır', () => {
    const { getByLabelText, getByText } = ciz([satir('f', { kapali: 'Pzt kapalı', kapaliUzun: 'Pazartesi kapalı', onBaskaGuneTasi: () => undefined })]);
    const bag = getByLabelText(t('plan.kapaliTasiEtiket', { uyari: 'Pazartesi kapalı' }));
    expect(bag.props.hitSlop).toEqual(TASI_HITSLOP);
    expect(StyleSheet.flatten(getByText(t('plan.baskaGuneTasiBag')).props.style).lineHeight).toBe(TASI_SATIR_YUKSEKLIK);
    expect(TASI_SATIR_YUKSEKLIK + TASI_HITSLOP.top + TASI_HITSLOP.bottom).toBeGreaterThanOrEqual(44);
    // `adKutu` (bağlantının sütunu) satırın 6 pt dolgusuna uzanır: Android'de alt pay bu dolgunun içinde kalır.
    let kutu = bag.parent;
    while (kutu && StyleSheet.flatten(kutu.props.style)?.alignSelf !== 'stretch') kutu = kutu.parent;
    const stil = StyleSheet.flatten(kutu!.props.style);
    expect(stil.marginVertical).toBe(-6);
    expect(stil.paddingVertical).toBeGreaterThanOrEqual(TASI_HITSLOP.bottom);
  });
});
