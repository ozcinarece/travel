// #1018 KK3 · KK4 · KK5 · KK7: tek cümle, Geri al ve gün ekleme hata metinleri, gün çipinin uzun basma eylemi.
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';

import { GunKartlari } from '@/components/program/GunKartlari';
import { gunHataMetni, gunMenusuAciklamasi } from '@/features/plan/gunMenusu';
import { t } from '@/i18n';
import type { Gun } from '@/lib/tipler';

const gun = (index: number): Gun => ({ id: `g${index}`, trip_id: 't', index, date: null, start_time: null, end_time: null, order_manual: false, start_stay_id: null, end_stay_id: null }) as unknown as Gun;

describe('#1018', () => {
  it('KK3: tek gün kaldırılamaz — menü açıklaması ve ⋯ ipucu aynı tek cümle', () => {
    expect(t('gunler.sonGun')).toBe('Tek gün kaldırılamaz.');
    expect(gunMenusuAciklamasi(2, 1)).toBe('Tek gün kaldırılamaz.');
    expect(t('gunler.gunuKaldir')).toBe('Günü kaldır');
  });

  it('KK4: Geri al "gün yok" (P0002) ya da "geri alınamaz" (22023) dönerse "Bu değişiklik artık geri alınamaz."', () => {
    expect(gunHataMetni({ code: 'P0002', message: 'gün yok' }, 'geriAl')).toBe('Bu değişiklik artık geri alınamaz.');
    expect(gunHataMetni({ code: '22023', message: 'geri alınamaz' }, 'geriAl')).toBe('Bu değişiklik artık geri alınamaz.');
    // Ağ ya da yetki hatası genel metinde kalır.
    expect(gunHataMetni(new TypeError('Network request failed'), 'geriAl')).toBe(t('program.hata'));
    // Silinmiş gün / kayıt: RPC satırı bulamayınca 42501 döner.
    expect(gunHataMetni({ code: '42501', message: 'yetki yok' }, 'geriAl')).toBe('Bu değişiklik artık geri alınamaz.');
    expect(gunHataMetni({ code: '42501', message: 'yetki yok' }, 'ekle')).toBe(t('program.hata'));
  });

  it('KK5: gün ekleme 60 gün sınırında (22023) sihirbazın sınır metni; diğer hatalar genel metin', () => {
    expect(gunHataMetni({ code: '22023', message: 'seyahat en çok 60 gün' }, 'ekle')).toBe('En çok 60 gün seçebilirsin');
    expect(gunHataMetni({ code: '22023', message: 'geri alınamaz' }, 'ekle')).toBe(t('program.hata'));
    expect(gunHataMetni(undefined, 'ekle')).toBe(t('program.hata'));
  });

  it('KK7: gün çipinde uzun basma "Gün menüsü" eylemi olarak duyurulur ve aynı menüyü açar', () => {
    const uzunBas = jest.fn();
    const e = render(<GunKartlari gunler={[gun(1), gun(2)]} duraklar={[]} seciliId="g1" onSec={() => {}} onUzunBas={uzunBas} />);
    const cip = e.getByLabelText(`${t('program.gunSec', { n: 2 })} · ${t('gunler.durakSayisi', { n: 0 })}`);
    expect(cip.props.accessibilityActions).toEqual([{ name: 'longpress', label: 'Gün menüsü' }]);
    fireEvent(cip, 'accessibilityAction', { nativeEvent: { actionName: 'longpress' } });
    expect(uzunBas).toHaveBeenCalledWith(expect.objectContaining({ id: 'g2' }));
  });

  it('KK7: uzun basma yoksa eylem de yok', () => {
    const e = render(<GunKartlari gunler={[gun(1)]} duraklar={[]} seciliId="g1" onSec={() => {}} />);
    const cip = e.getByLabelText(`${t('program.gunSec', { n: 1 })} · ${t('gunler.durakSayisi', { n: 0 })}`);
    expect(cip.props.accessibilityActions).toBeUndefined();
  });
});
