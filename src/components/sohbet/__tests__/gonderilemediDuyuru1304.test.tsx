// #1304 KK1: "Gönderilemedi · Tekrar dene" satırının ekran okuyucu duyurusu mesaj başına bir kez yapılır. FlatList satırı
// kaydırılıp geri gelince (yeniden mount) aynı duyuru tekrar okunmaz (iOS duyuru, Android canlı bölge); "Tekrar dene"den sonra yine düşerse bir kez daha okunur.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';

import { t } from '@/i18n';

import { MesajBalonu } from '../MesajParcalari';

let duyur: jest.SpiedFunction<typeof AccessibilityInfo.announceForAccessibility>;
let onceki: typeof Platform.OS;
beforeEach(() => {
  onceki = Platform.OS;
  Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
  duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  duyur.mockClear();
});
afterEach(() => {
  Object.defineProperty(Platform, 'OS', { value: onceki, configurable: true });
  duyur.mockRestore();
});

function balon(mesajId: string, onTekrarDene: () => void = () => {}) {
  return <MesajBalonu benim ad="Ece" avatarRenk="#000" foto={null} ust metin="Çibörek?" silindi={false} saat="12:00" okundu={false} onTekrarDene={onTekrarDene} mesajId={mesajId} />;
}
const sayi = () => duyur.mock.calls.filter(([m]) => m === t('sohbet.balonTekrarDeneEtiket')).length;

describe('#1304 KK1: Gönderilemedi duyurusu mesaj başına bir kez', () => {
  it('satır yeniden mount edilince duyuru ikinci kez çağrılmaz', () => {
    const ilk = render(balon('gecici-kk1-a'));
    expect(sayi()).toBe(1);
    ilk.unmount();
    // FlatList satırı kaydırılıp geri geldi: aynı mesaj yeniden mount.
    const ikinci = render(balon('gecici-kk1-a'));
    ikinci.rerender(balon('gecici-kk1-a'));
    expect(sayi()).toBe(1);
    ikinci.unmount();
    // Başka bir gönderilemeyen mesaj kendi duyurusunu yapar.
    render(balon('gecici-kk1-b'));
    expect(sayi()).toBe(2);
  });

  it('Tekrar dene sonrası yine düşerse bir kez daha duyurulur', () => {
    const tekrar = jest.fn();
    const ilk = render(balon('gecici-kk1-c', tekrar));
    expect(sayi()).toBe(1);
    fireEvent.press(ilk.getByTestId('sohbet-tekrar-dene'));
    expect(tekrar).toHaveBeenCalledTimes(1);
    ilk.unmount();
    render(balon('gecici-kk1-c', tekrar));
    expect(sayi()).toBe(2);
  });

  it("Android: canlı bölge yalnız ilk görünüşte 'polite'; yeniden mount edilen satırda 'none'", () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const ilk = render(balon('gecici-kk1-d'));
    expect(ilk.getByTestId('sohbet-gonderilemedi').props.accessibilityLiveRegion).toBe('polite');
    ilk.unmount();
    const ikinci = render(balon('gecici-kk1-d'));
    expect(ikinci.getByTestId('sohbet-gonderilemedi').props.accessibilityLiveRegion).toBe('none');
    // Android'de iOS duyurusu yapılmaz (canlı bölge okur).
    expect(sayi()).toBe(0);
    ikinci.unmount();
    // Başka bir mesaj yine okunur.
    expect(render(balon('gecici-kk1-e')).getByTestId('sohbet-gonderilemedi').props.accessibilityLiveRegion).toBe('polite');
  });
});
