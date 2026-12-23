// #771 KK5–KK7: "Oy ver" etiketi şablondan, kalkış uyarısının duyurusu ve temizlenmesi, tek liderde kart bilgisi düğme değil.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { KalkisSecici } from '@/components/yol/KalkisSecici';
import { SecenekKarti } from '@/components/yol/YolParcalari';
import { t } from '@/i18n';

jest.mock('@/features/yerler/api', () => ({
  placesHatasi: () => '',
  useSehirOnerileri: () => ({ data: undefined, isFetching: false, isPlaceholderData: false, isError: false }),
  yeniOturumJetonu: () => 'jeton',
}));

const kart = (secilebilir: boolean, onSec = jest.fn()) =>
  render(<SecenekKarti tur="tren" sure="4 sa" fiyat="300–500 ₺" alt={null} oylar={[]} benimOyum={false} cerceve={!secilebilir} secili secilebilir={secilebilir} onSec={onSec} onOy={() => undefined} />);

describe('#771 SecenekKarti', () => {
  it('KK5: "Oy ver" erişim etiketi tr.json şablonundan', () => {
    const r = kart(true);
    expect(r.getByLabelText(t('yol.oyVerEtiket', { secenek: t('yol.ad.tren') }))).toBeTruthy();
    expect(t('yol.oyVerEtiket', { secenek: 'Tren' })).toBe('Oy ver: Tren');
  });

  it('KK7: lider yokken kart bilgisi seçim düğmesi; tek liderde düğme değil, dokunmak bir şey yapmaz', () => {
    const onSec = jest.fn();
    const acik = kart(true, onSec);
    expect(acik.getAllByRole('button')).toHaveLength(2);
    fireEvent.press(acik.getByTestId('yol-kart-tren'));
    expect(onSec).toHaveBeenCalledTimes(1);

    const liderSec = jest.fn();
    const lider = kart(false, liderSec);
    // Yalnız "Oy ver" düğmesi kalır.
    expect(lider.getAllByRole('button')).toHaveLength(1);
    fireEvent.press(lider.getByTestId('yol-kart-tren'));
    expect(liderSec).not.toHaveBeenCalled();
  });
});

describe('#771 KK6 KalkisSecici uyarısı', () => {
  let duyur: jest.SpiedFunction<typeof AccessibilityInfo.announceForAccessibility>;
  beforeEach(() => {
    duyur = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    duyur.mockClear();
  });

  it('uyarı bir kez duyurulur; arama metni değişince onUyariSil çağrılır', () => {
    const sil = jest.fn();
    const uyari = t('yol.kalkis.ayniSehir');
    const r = render(<KalkisSecici acik onKapat={() => undefined} onSec={() => undefined} uyari={uyari} onUyariSil={sil} />);
    expect(r.getByText(uyari)).toBeTruthy();
    expect(duyur).toHaveBeenCalledTimes(1);
    expect(duyur).toHaveBeenCalledWith(uyari);
    r.rerender(<KalkisSecici acik onKapat={() => undefined} onSec={() => undefined} uyari={uyari} onUyariSil={sil} />);
    expect(duyur).toHaveBeenCalledTimes(1);
    fireEvent.changeText(r.getByLabelText(t('yol.kalkis.ara')), 'An');
    expect(sil).toHaveBeenCalledTimes(1);
  });

  it('uyarı yokken yazmak onUyariSil çağırmaz, duyuru yok', () => {
    const sil = jest.fn();
    const r = render(<KalkisSecici acik onKapat={() => undefined} onSec={() => undefined} uyari={null} onUyariSil={sil} />);
    fireEvent.changeText(r.getByLabelText(t('yol.kalkis.ara')), 'An');
    expect(sil).not.toHaveBeenCalled();
    expect(duyur).not.toHaveBeenCalled();
  });
});
