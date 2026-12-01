// #329 (kanvas 24b): Plan listesinde konumsuz durak satırı ve ardındaki bacak (A), gezi modu Şimdi kartı (B).
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';

import { konumsuzIpucuParcalari, SimdiV7 } from '@/components/gezi/SeyahatV7';
import { daireTuru, DurakSatirlari, type PlanSatirGorunumu } from '@/components/plan/PlanListesi';
import { t } from '@/i18n';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/components/harita/Harita', () => ({ Harita: () => null }));

const satir = (id: string, ek: Partial<PlanSatirGorunumu> = {}): PlanSatirGorunumu => ({
  id,
  mekanId: `m-${id}`,
  numara: Number(id),
  numaraRengi: '#2c64f5',
  saat: '10:00',
  ad: `Durak ${id}`,
  alt: 'Müze · 1 sa',
  gelis: null,
  vurgulu: false,
  buradasin: false,
  gecildi: false,
  atlandi: false,
  ...ek,
});

describe('#329 KK1 · KK3: Plan listesi', () => {
  it('KK1: numara korunur, rozet kesik çerçeveli gün renginde; alt satır konum durumunu söyler; dokununca kart açılır', () => {
    const onDurak = jest.fn();
    const ekran = render(
      <DurakSatirlari
        bugun={false}
        onDurak={onDurak}
        onDurakUzunBas={() => undefined}
        satirlar={[
          satir('1', { gelis: { metin: '12 dk · 900 m', araba: false } }),
          satir('2', { konumsuz: 'guncellenemedi', alt: t('plan.konumGuncellenemedi') }),
          satir('3', { gelisBilinmiyor: true }),
        ]}
      />,
    );
    const rozet = ekran.getByTestId('konumsuzRozet:2');
    const stil = Object.assign({}, ...[rozet.props.style].flat(3).filter(Boolean)) as Record<string, unknown>;
    expect(stil).toMatchObject({ borderStyle: 'dashed', borderColor: '#2c64f5', borderWidth: 2 });
    // İnceleme 2: numara metin renginde (kontrast), çerçeve gün renginde.
    const no = ekran.getByText('2');
    expect(Object.assign({}, ...[no.props.style].flat(3).filter(Boolean))).toMatchObject({ color: '#0e1430' });
    expect(ekran.getByText('Konum güncellenemedi · haritada yok')).toBeTruthy();
    fireEvent.press(ekran.getByText('Durak 2'));
    expect(onDurak).toHaveBeenCalledWith('m-2');
    // KK3: ardındaki bacakta süre yok, "Yol süresi bilinmiyor"; dokunulacak hap yok.
    const bacak = ekran.getByTestId('yolBilinmiyor:3');
    expect(bacak.props.accessibilityLabel).toBe('Yol süresi bilinmiyor');
    expect(ekran.getByText('Yol süresi bilinmiyor')).toBeTruthy();
    expect(ekran.queryByTestId('yolBilinmiyor:2')).toBeNull();
  });

  it('KK6: 404 alan durakta "Konum bulunamadı"', () => {
    const ekran = render(
      <DurakSatirlari bugun={false} onDurak={() => undefined} onDurakUzunBas={() => undefined} satirlar={[satir('1', { konumsuz: 'bulunamadi', alt: t('plan.konumBulunamadi') })]} />,
    );
    expect(ekran.getByText('Konum bulunamadı')).toBeTruthy();
  });

  it('daire: gezilen ve atlanan kendi halinde kalır', () => {
    expect(daireTuru({ gecildi: false, atlandi: false, vurgulu: true, konumsuz: 'guncellenemedi' }, true)).toBe('konumsuz');
    expect(daireTuru({ gecildi: true, atlandi: false, vurgulu: false, konumsuz: 'guncellenemedi' }, true)).toBe('tik');
    expect(daireTuru({ gecildi: false, atlandi: true, vurgulu: false, konumsuz: 'guncellenemedi' }, true)).toBe('kesik');
  });
});

describe('#329 KK4 · KK7: gezi modu Şimdi kartı', () => {
  const ciz = (konumsuz: Parameters<typeof SimdiV7>[0]['konumsuz'], onYolTarifi = jest.fn()) =>
    render(<SimdiV7 etiket="ŞİMDİ" ad="Kurşunlu" alt="11:03'te orada ol" onYolTarifi={onYolTarifi} konumsuz={konumsuz} />);

  it('alt satır, sarı ipucu ve iki düğme; Buradayım ve Yol tarifi çalışır', () => {
    const onBuradayim = jest.fn();
    const onYolTarifi = jest.fn();
    const ekran = ciz({ onBuradayim, yolTarifiPasif: false }, onYolTarifi);
    expect(ekran.getByText('Konum güncellenemedi · kalan yol hesaplanmıyor')).toBeTruthy();
    expect(ekran.queryByText("11:03'te orada ol")).toBeNull();
    const { bas, son } = konumsuzIpucuParcalari();
    expect(`${bas}Buradayım${son}`).toBe('Vardığını kendiliğinden anlayamayız. Vardığında Buradayım’a bas.');
    const buradayim = ekran.getByLabelText('Buradayım: Kurşunlu');
    fireEvent.press(buradayim);
    expect(onBuradayim).toHaveBeenCalledTimes(1);
    fireEvent.press(ekran.getByLabelText('Yol tarifi: Kurşunlu'));
    expect(onYolTarifi).toHaveBeenCalledTimes(1);
  });

  it('ad yüklenmemişse Yol tarifi pasif; yazılırken Buradayım meşgul', () => {
    const onYolTarifi = jest.fn();
    const ekran = ciz({ onBuradayim: () => undefined, yolTarifiPasif: true, buradayimMesgul: true }, onYolTarifi);
    const yol = ekran.getByLabelText('Yol tarifi: Kurşunlu');
    expect(yol.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(yol);
    expect(onYolTarifi).not.toHaveBeenCalled();
    expect(ekran.getByLabelText('Buradayım: Kurşunlu').props.accessibilityState).toMatchObject({ disabled: true, busy: true });
  });

  it('konumlu durakta eski hal: alt satır ve tek Yol tarifi', () => {
    const ekran = ciz(null);
    expect(ekran.getByText("11:03'te orada ol")).toBeTruthy();
    expect(ekran.queryByTestId('buradayim')).toBeNull();
  });
});
