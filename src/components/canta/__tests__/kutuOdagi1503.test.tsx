// #1503 KK2 (#1501 küçükleri): web'de Kategoriye Ekle'nin iki odak yeri de ekran okuyucu odağını `erisimOdagi`'den verir (#943:
// web'de `findNodeHandle` yok; web atlaması `erisimOdagi`'nin içinde, çağrı yerlerinde değil). 1) Kutu açılınca (efekt,
// `KategoriyeEkle.tsx` `ver`) 2) aynı bandın artısına yeniden basılınca (`ac`, kutu zaten açık). Çağrı yerlerinden birine
// `Platform.OS !== 'web'` atlaması geri konursa ya da çağrı silinirse bu test düşer. Gerçek `useKategoriyeEkle` ve
// `SatirIciKutu`; yalnız `erisimOdagi` sayılır. Google'a istek yok. KK3: yalnız test dosyası.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, Pressable, TextInput, View } from 'react-native';

import type { KategoriSecimi } from '@/features/canta/canta';
import { erisimOdagi } from '@/lib/erisimOdagi';

import { SatirIciKutu, useKategoriyeEkle } from '../KategoriyeEkle';

jest.mock('@/lib/erisimOdagi', () => ({ erisimOdagi: jest.fn() }));
jest.mock('expo-router', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- mock fabrikası içe aktarma yapamaz
  useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(() => cb(), [cb]),
}));

const KAMP: KategoriSecimi = { kategori: 'kamp_ekipmani', kategori_id: null };
const BEBEK: KategoriSecimi = { kategori: 'bebek', kategori_id: null };

/** Ekrandaki gibi: bant artısı `ac`, açık kutu `SatirIciKutu` (aynı `kutu` ref'i). */
function Ekran() {
  const e = useKategoriyeEkle({ hazir: true, mevcut: () => undefined, ekle: async () => undefined, onHata: () => undefined });
  const acik = e.acik;
  return (
    <View>
      <Pressable testID="arti-kamp" onPress={() => e.ac(KAMP)} />
      <Pressable testID="arti-bebek" onPress={() => e.ac(BEBEK)} />
      {acik ? (
        <SatirIciKutu
          key={acik.n}
          k={acik.k}
          baslik="Kamp ekipmanı"
          kutu={e.kutu}
          ad={e.ad}
          onAd={e.adYaz}
          onEkle={e.gonder}
          onFocus={() => e.odakGeldi(acik.n)}
          onBlur={() => e.odakGitti(acik.n)}
          mesgul={e.mesgul}
        />
      ) : null}
    </View>
  );
}

const odak = jest.mocked(erisimOdagi);
/** `erisimOdagi`'ye verilen görünüm açık kutunun kendisi mi (TextInput örneği; başka öğe değil). */
const kutuyaMi = (g: unknown) => {
  const host = screen.getByTestId('satir-ici-kutu').findByType(TextInput);
  return g != null && host.instance === g;
};
const kutuyaCagri = () => odak.mock.calls.filter(([g]) => kutuyaMi(g)).length;

const ILK_OS = Object.getOwnPropertyDescriptor(Platform, 'OS');
beforeEach(() => {
  jest.useFakeTimers();
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'web' });
  odak.mockClear();
});
afterEach(() => {
  if (ILK_OS) Object.defineProperty(Platform, 'OS', ILK_OS);
  jest.useRealTimers();
});

describe('#1503 KK2 · web: Kategoriye Ekle odağı erisimOdagi ile', () => {
  it('kutu açılınca (bekleme yok) erisimOdagi kutuyla bir kez çağrılır', () => {
    expect(Platform.OS).toBe('web');
    render(<Ekran />);
    fireEvent.press(screen.getByTestId('arti-kamp'));
    // Web'de odak dokunuşun içinde, hemen (zamanlayıcı beklenmez).
    expect(odak).toHaveBeenCalledTimes(1);
    expect(kutuyaCagri()).toBe(1);
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(odak).toHaveBeenCalledTimes(1);
  });

  it('kutu açıkken aynı bandın artısına yeniden basılınca erisimOdagi kutuyla bir kez daha çağrılır', () => {
    render(<Ekran />);
    fireEvent.press(screen.getByTestId('arti-kamp'));
    odak.mockClear();
    fireEvent.press(screen.getByTestId('arti-kamp'));
    expect(odak).toHaveBeenCalledTimes(1);
    expect(kutuyaCagri()).toBe(1);
  });

  it('kutu başka banda taşınınca yeni kutuya bir kez', () => {
    render(<Ekran />);
    fireEvent.press(screen.getByTestId('arti-kamp'));
    odak.mockClear();
    fireEvent.press(screen.getByTestId('arti-bebek'));
    expect(odak).toHaveBeenCalledTimes(1);
    expect(kutuyaCagri()).toBe(1);
  });
});
