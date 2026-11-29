// #649 KK1/KK3: "Bunu seç" çekmecesinde sınır rotanın kaynağına göre (hazır gezi 30, arkadaş rotası 60 gün). Sınırın son günü
// seçilebilir, bir sonraki gün geçmiş gün gibi pasif; tarihsiz sayaç da aynı sınırda durur.
import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { AdimNeZaman } from '@/components/sihirbaz/AdimNeZaman';
import { cekmeceEnCokGun, cekmeceSecimi, HAZIR_GEZI_EN_COK_GUN } from '@/features/geziKur/geziKur';
import { TARIH_EN_COK_GUN, TARIHSIZ_EN_COK } from '@/features/sihirbaz/sihirbaz';
import { t } from '@/i18n';
import { tarihEkle } from '@/lib/takvim';

jest.mock('react-native-safe-area-context', () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

// #662 KK4: sonuç çalıştırıldığı yıla bağlı olmasın; "bugün" sabit, yıllar sabit (2027 artık değil, 2028 artık).
// Yalnız `Date` sahte: `new Date()` `Date.now`'ı çağırmadığı için spyOn yetmez; zamanlayıcılar bilerek gerçek bırakıldı.
beforeAll(() => {
  jest.useFakeTimers({ now: new Date('2026-06-01T09:00:00Z'), doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'hrtime', 'performance'] });
});
afterAll(() => {
  jest.useRealTimers();
});

const yil = 2027;
const gidis = `${yil}-01-01`;

/** Çekmecedeki gibi: takvim hesaplanan dönüşü gösterir, sınır gerçek seçimden (yalnız gidiş) hesaplanır. */
function takvim(enCok: number, onAralik = jest.fn(), bas = gidis) {
  render(
    <AdimNeZaman
      aralik={{ gidis: bas, donus: `${bas.slice(0, 4)}-01-03` }}
      sinirAraligi={{ gidis: bas, donus: null }}
      enCokGun={enCok}
      onAralik={onAralik}
      tarihsizGun={null}
      onTarihsizGun={jest.fn()}
      ozetSatiri={null}
    />,
  );
  return onAralik;
}
const durum = (gun: string) => screen.getByTestId(`gun-${gun}`).props.accessibilityState as { disabled: boolean };

describe('#649 KK1 saf: sınır kaynağa göre', () => {
  it('hazır gezi 30, arkadaş rotası 60', () => {
    expect(HAZIR_GEZI_EN_COK_GUN).toBe(30);
    expect(cekmeceEnCokGun('gezi')).toBe(30);
    expect(cekmeceEnCokGun('arkadas')).toBe(TARIH_EN_COK_GUN);
    expect(TARIH_EN_COK_GUN).toBe(60);
  });

  it('tarihsiz gün sayısı ve hesaplanan dönüş sınırı aşmaz', () => {
    expect(cekmeceSecimi(null, 45, 3, 30)).toEqual({ tur: 'tarihsiz', gun: 30 });
    expect(cekmeceSecimi(null, 45, 3, 60)).toEqual({ tur: 'tarihsiz', gun: 45 });
    expect(cekmeceSecimi(null, 99, 3)).toEqual({ tur: 'tarihsiz', gun: 60 });
    expect(cekmeceSecimi({ gidis, donus: null }, null, 40, 30)).toEqual({ tur: 'tarihli', gidis, donus: `${yil}-01-30` });
  });
});

describe('#649 KK1/KK3 hazır gezi: takvim 30 gün', () => {
  it('30. gün seçilebilir, 31. gün pasif ve dokunuş seçim yapmaz', () => {
    const onAralik = takvim(HAZIR_GEZI_EN_COK_GUN);
    expect(durum(`${yil}-01-30`)).toMatchObject({ disabled: false });
    fireEvent.press(screen.getByTestId(`gun-${yil}-01-30`));
    expect(onAralik).toHaveBeenCalledTimes(1);
    expect(durum(`${yil}-01-31`)).toMatchObject({ disabled: true });
    fireEvent.press(screen.getByTestId(`gun-${yil}-01-31`));
    expect(onAralik).toHaveBeenCalledTimes(1);
  });
});

describe.each([
  [2027, '2027-03-01', '2027-03-02'],
  [2028, '2028-02-29', '2028-03-01'],
])('#649 KK1/KK3 arkadaş rotası: takvim 60 gün (%i)', (y, son, sonraki) => {
  it('60. gün seçilebilir, 61. gün pasif; 31. gün açık', () => {
    const bas = `${y}-01-01`;
    expect(tarihEkle(bas, TARIH_EN_COK_GUN - 1)).toBe(son);
    expect(tarihEkle(bas, TARIH_EN_COK_GUN)).toBe(sonraki);
    const onAralik = takvim(TARIH_EN_COK_GUN, jest.fn(), bas);
    expect(durum(`${y}-01-31`)).toMatchObject({ disabled: false });
    for (let i = 1; i < Number(son.slice(5, 7)); i++) fireEvent.press(screen.getByLabelText(t('sihirbaz.nezaman.sonrakiAy')));
    expect(durum(son)).toMatchObject({ disabled: false });
    fireEvent.press(screen.getByTestId(`gun-${son}`));
    expect(onAralik).toHaveBeenCalledTimes(1);
    if (sonraki.slice(5, 7) !== son.slice(5, 7)) fireEvent.press(screen.getByLabelText(t('sihirbaz.nezaman.sonrakiAy')));
    expect(durum(sonraki)).toMatchObject({ disabled: true });
    fireEvent.press(screen.getByTestId(`gun-${sonraki}`));
    expect(onAralik).toHaveBeenCalledTimes(1);
  });
});

describe('#662 KK2/KK3 ekran okuyucu', () => {
  const ipucu = (n: number) => t('sihirbaz.nezaman.enCokGunIpucu', { gun: n });
  const hucre = (gun: string) => screen.getByTestId(`gun-${gun}`).props as { accessibilityLabel: string; accessibilityHint?: string };

  it('gün hücresi okunur tarih; sınır dışı gün ipucu taşır, sınır içi ve geçmiş gün taşımaz', () => {
    takvim(HAZIR_GEZI_EN_COK_GUN);
    // #670 KK5: "bugün" 2026'da; 2027 günleri yılıyla okunur.
    expect(hucre('2027-01-30').accessibilityLabel).toBe('30 Ocak 2027 Cumartesi');
    expect(hucre('2027-01-30').accessibilityHint).toBeUndefined();
    expect(hucre('2027-01-31').accessibilityLabel).toBe(t('sihirbaz.nezaman.secilemez', { tarih: '31 Ocak 2027 Pazar' }));
    expect(hucre('2027-01-31').accessibilityHint).toBe('En çok 30 gün seçebilirsin');
    expect(screen.queryByText('En çok 30 gün seçebilirsin')).toBeNull();
  });

  it('gidiş geçmişte kalmışsa: sınır dışı geçmiş gün ipucu taşımaz, bugünden sonraki sınır dışı gün taşır', () => {
    // "bugün" 1 Haziran 2026; gidiş 1 Nisan, sınır 30 gün → 1 Mayıs'tan sonrası sınır dışı.
    render(<AdimNeZaman aralik={{ gidis: '2026-04-01', donus: null }} enCokGun={30} onAralik={jest.fn()} tarihsizGun={null} onTarihsizGun={jest.fn()} ozetSatiri={null} />);
    fireEvent.press(screen.getByLabelText(t('sihirbaz.nezaman.sonrakiAy')));
    expect(hucre('2026-05-31').accessibilityHint).toBeUndefined();
    fireEvent.press(screen.getByLabelText(t('sihirbaz.nezaman.sonrakiAy')));
    expect(hucre('2026-06-01').accessibilityHint).toBe(ipucu(30));
  });

  it('sayaçta "+" yalnız sınırdayken ipucu taşır', () => {
    render(<AdimNeZaman aralik={null} onAralik={jest.fn()} tarihsizGun={29} onTarihsizGun={jest.fn()} enCokGun={30} />);
    expect(screen.getByLabelText(t('sihirbaz.nezaman.gunArttir')).props.accessibilityHint).toBeUndefined();
    screen.unmount();
    render(<AdimNeZaman aralik={null} onAralik={jest.fn()} tarihsizGun={60} onTarihsizGun={jest.fn()} enCokGun={60} />);
    expect(screen.getByLabelText(t('sihirbaz.nezaman.gunArttir')).props.accessibilityHint).toBe(ipucu(60));
    screen.unmount();
    // Sınır verilmezse sayaç `TARIHSIZ_EN_COK`'ta durur, ipucu da onu söyler.
    render(<AdimNeZaman aralik={null} onAralik={jest.fn()} tarihsizGun={TARIHSIZ_EN_COK} onTarihsizGun={jest.fn()} />);
    expect(screen.getByLabelText(t('sihirbaz.nezaman.gunArttir')).props.accessibilityHint).toBe(ipucu(TARIHSIZ_EN_COK));
  });
});

describe('#649 KK1/KK3 tarihsiz sayaç', () => {
  const sayac = (n: number, enCok: number) => {
    const onTarihsizGun = jest.fn();
    render(<AdimNeZaman aralik={null} onAralik={jest.fn()} tarihsizGun={n} onTarihsizGun={onTarihsizGun} enCokGun={enCok} />);
    return { arti: screen.getByLabelText(t('sihirbaz.nezaman.gunArttir')), onTarihsizGun };
  };

  it('hazır gezide 29 → 30 olur, 30\'da "+" pasif', () => {
    const a = sayac(29, 30);
    expect(a.arti.props.accessibilityState).toMatchObject({ disabled: false });
    fireEvent.press(a.arti);
    expect(a.onTarihsizGun).toHaveBeenCalledWith(30);
    screen.unmount();
    const b = sayac(30, 30);
    expect(b.arti.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('arkadaş rotasında 30\'da "+" açık, 60\'ta pasif', () => {
    expect(sayac(30, 60).arti.props.accessibilityState).toMatchObject({ disabled: false });
    screen.unmount();
    expect(sayac(60, 60).arti.props.accessibilityState).toMatchObject({ disabled: true });
  });
});
