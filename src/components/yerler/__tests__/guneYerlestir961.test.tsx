// #961 KK1 · KK2 · KK4: sohbetteki mekan kartında önerilen gün boşsa "N. gün boş"; Güne yerleştir bildirimi alttaki boşluk
// değişince zıplamaz, kayar.
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import * as Reanimated from 'react-native-reanimated';

import { GuneYerlestirBildirimi } from '@/components/yerler/GuneYerlestirBildirimi';
import { gunIpucuMetni, onerilenGun } from '@/features/yerler/gunBaglami';
import type { Durak, Gun, Mekan } from '@/lib/tipler';
import { SURE } from '@/ui/hareket';

const gun = (index: number): Gun => ({ id: `g${index}`, index, date: null }) as unknown as Gun;
const mekan = (id: string, lat: number) => ({ id, lat, lng: 31.6 }) as unknown as Pick<Mekan, 'id' | 'lat' | 'lng'>;
const durak = (gunId: string, ref: string, key: string, minutes = 60) =>
  ({ day_id: gunId, place_ref: ref, order_key: key, minutes, skipped: false }) as Pick<Durak, 'day_id' | 'place_ref' | 'order_key' | 'minutes' | 'skipped'>;
/** Her durak 12 dk yürüyüş. */
const onIkiDk = () => 12 * 60;

describe('#961 KK1 · KK4 mekan kartı gün ipucu', () => {
  it('önerilen gün boş (konumlu durak yok): "2. gün boş"', () => {
    const oneri = onerilenGun([gun(1), gun(2)], [durak('g1', 'a', 'a0')], [mekan('a', 40.73)], { lat: 40.9, lng: 31.6 }, onIkiDk);
    expect(oneri).toEqual({ gunIndex: 2, dk: null });
    expect(gunIpucuMetni(oneri)).toBe('2. gün boş');
  });

  it('önerilen günde konumlu durak varken: "2. güne 12 dk" (bugünkü gibi)', () => {
    // 1. gün dolu (600 dk), 2. günde tek durak: öneri 2. gün.
    const duraklar = [durak('g1', 'a', 'a0', 300), durak('g1', 'b', 'a1', 300), durak('g2', 'c', 'a0', 60)];
    const mekanlar = [mekan('a', 40.7301), mekan('b', 40.7302), mekan('c', 40.74)];
    const oneri = onerilenGun([gun(1), gun(2)], duraklar, mekanlar, { lat: 40.73, lng: 31.6 }, onIkiDk);
    expect(oneri).toEqual({ gunIndex: 2, dk: 12 });
    expect(gunIpucuMetni(oneri)).toBe('2. güne 12 dk');
  });

  it('önerilecek gün yoksa ipucu yazılmaz', () => {
    expect(gunIpucuMetni(null)).toBeNull();
  });
});

describe('#961 KK2 bildirimin alt boşluğu', () => {
  const ortak = { onSec: jest.fn(), onGeriAl: jest.fn(), onKapat: jest.fn(), mesgul: false, ad: 'Abant Gölü', onerilenId: 'g1', eklenenGun: null, olay: 1, kutular: [] };

  it('alt 72 → 12 olunca bildirim yeni yerine iner', () => {
    const ekran = render(<GuneYerlestirBildirimi {...ortak} alt={72} />);
    const alt = () => StyleSheet.flatten(ekran.getByTestId('gune-yerlestir-bildirimi').props.style).bottom;
    expect(alt()).toBe(72);
    ekran.rerender(<GuneYerlestirBildirimi {...ortak} alt={12} />);
    expect(alt()).toBe(12);
  });

  it('alt değişince #921 liste süresiyle (200 ms) kayar; hedef yeni alt', () => {
    const izle = jest.spyOn(Reanimated, 'withTiming');
    const ekran = render(<GuneYerlestirBildirimi {...ortak} alt={72} />);
    izle.mockClear();
    ekran.rerender(<GuneYerlestirBildirimi {...ortak} alt={12} />);
    expect(izle).toHaveBeenCalledTimes(1);
    expect(izle.mock.calls[0][0]).toBe(12);
    expect((izle.mock.calls[0][1] as { duration: number }).duration).toBe(SURE.liste);
    izle.mockRestore();
  });
});
