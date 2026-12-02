// #961 KK1 · KK2 · KK4: sohbetteki mekan kartında önerilen gün boşsa "N. gün boş"; Güne yerleştir bildirimi alttaki boşluk
// değişince zıplamaz, kayar. #976 KK1–KK3: yalnız Geri al bandı payı (`kayma`) kayar, `alt` (klavye) anında; konumsuz duraklı gün
// "boş" değil; hareketi azaltta değer doğrudan atanır.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { useReducer, useRef } from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import * as Reanimated from 'react-native-reanimated';

import { GuneYerlestirBildirimi } from '@/components/yerler/GuneYerlestirBildirimi';
import { gunIpucuMetni, onerilenGun } from '@/features/yerler/gunBaglami';
import type { Durak, Gun, Mekan } from '@/lib/tipler';
import { SURE } from '@/ui/hareket';

jest.mock('@/ui/hareketTemel', () => ({
  ...jest.requireActual<object>('@/ui/hareketTemel'),
  hareketiAzaltMi: jest.fn(() => false),
  useHareketiAzalt: jest.fn(() => false),
}));
const azalt = jest.requireMock<{ useHareketiAzalt: jest.Mock }>('@/ui/hareketTemel').useHareketiAzalt;

const gun = (index: number): Gun => ({ id: `g${index}`, index, date: null }) as unknown as Gun;
const mekan = (id: string, lat: number) => ({ id, lat, lng: 31.6 }) as unknown as Pick<Mekan, 'id' | 'lat' | 'lng'>;
const durak = (gunId: string, ref: string, key: string, minutes = 60) =>
  ({ day_id: gunId, place_ref: ref, order_key: key, minutes, skipped: false }) as Pick<Durak, 'day_id' | 'place_ref' | 'order_key' | 'minutes' | 'skipped'>;
/** Her durak 12 dk yürüyüş. */
const onIkiDk = () => 12 * 60;

describe('#961 KK1 · KK4 mekan kartı gün ipucu', () => {
  it('önerilen gün boş (konumlu durak yok): "2. gün boş"', () => {
    const oneri = onerilenGun([gun(1), gun(2)], [durak('g1', 'a', 'a0')], [mekan('a', 40.73)], { lat: 40.9, lng: 31.6 }, onIkiDk);
    expect(oneri).toEqual({ gunIndex: 2, dk: null, durakSayisi: 0 });
    expect(gunIpucuMetni(oneri)).toBe('2. gün boş');
  });

  it('önerilen günde konumlu durak varken: "2. güne 12 dk" (bugünkü gibi)', () => {
    // 1. gün dolu (600 dk), 2. günde tek durak: öneri 2. gün.
    const duraklar = [durak('g1', 'a', 'a0', 300), durak('g1', 'b', 'a1', 300), durak('g2', 'c', 'a0', 60)];
    const mekanlar = [mekan('a', 40.7301), mekan('b', 40.7302), mekan('c', 40.74)];
    const oneri = onerilenGun([gun(1), gun(2)], duraklar, mekanlar, { lat: 40.73, lng: 31.6 }, onIkiDk);
    expect(oneri).toEqual({ gunIndex: 2, dk: 12, durakSayisi: 1 });
    expect(gunIpucuMetni(oneri)).toBe('2. güne 12 dk');
  });

  it('önerilecek gün yoksa ipucu yazılmaz', () => {
    expect(gunIpucuMetni(null)).toBeNull();
  });

  it('#976 KK2: önerilen günde yalnız konumsuz durak varsa gün "boş" değil, ipucu yazılmaz', () => {
    // 1. gün dolu (600 dk), 2. günde tek konumsuz durak: öneri 2. gün, dakika yok.
    const duraklar = [durak('g1', 'a', 'a0', 300), durak('g1', 'b', 'a1', 300), durak('g2', 'k', 'a0', 60)];
    const mekanlar = [mekan('a', 40.7301), mekan('b', 40.7302), { id: 'k', lat: null, lng: null } as unknown as Pick<Mekan, 'id' | 'lat' | 'lng'>];
    const oneri = onerilenGun([gun(1), gun(2)], duraklar, mekanlar, { lat: 40.73, lng: 31.6 }, onIkiDk);
    expect(oneri).toEqual({ gunIndex: 2, dk: null, durakSayisi: 1 });
    expect(gunIpucuMetni(oneri)).toBeNull();
  });
});

describe('#961 KK2 · #976 KK1 · KK3 · #991 KK1 bildirimin alt boşluğu', () => {
  const ortak = { onSec: jest.fn(), onGeriAl: jest.fn(), onKapat: jest.fn(), mesgul: false, ad: 'Abant Gölü', onerilenId: 'g1', eklenenGun: null, olay: 1, kutular: [] };
  const alt = (ekran: ReturnType<typeof render>) => StyleSheet.flatten(ekran.getByTestId('gune-yerlestir-bildirimi').props.style).bottom;
  // Reanimated mock'u her çizimde yeni shared value kurar (bottom hep prop'tan okunur). Gerçekteki gibi kararlı değer: yalnız
  // efekt `.set` çağırınca değişir; atananlar kaydedilir (sayı = doğrudan atama, `withTiming` mock'u da hedefi döndürür).
  // #991 KK1: `.set` bileşeni yeniden çizdirir; mock `useAnimatedStyle` her çizimde çalıştığından render edilmiş stil
  // (`alt(ekran)`) atanan son değeri gösterir (gerçekte UI iş parçacığının yaptığı güncelleme).
  let atananlar: unknown[] = [];
  beforeEach(() => {
    atananlar = [];
    // Ekran okuyucu sorgusu bu testlerde yanıtlanmaz (kapalı sayılır); zorla çizimle act dışı güncelleme uyarısı çıkmasın.
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockReturnValue(new Promise<boolean>(() => undefined));
    jest.spyOn(Reanimated, 'useSharedValue').mockImplementation(((ilk: unknown) => {
      const [, ciz] = useReducer((n: number) => n + 1, 0);
      const r = useRef<{ get: () => unknown; set: (v: unknown) => void } | null>(null);
      if (!r.current) {
        let deger = ilk;
        r.current = {
          get: () => deger,
          set: (v: unknown) => {
            atananlar.push(v);
            deger = v;
            ciz();
          },
        };
      }
      return r.current;
    }) as unknown as typeof Reanimated.useSharedValue);
  });
  afterEach(() => {
    jest.restoreAllMocks();
    azalt.mockReturnValue(false);
  });

  it('Geri al bandı kapanınca (kayma 60 → 0) bildirim yeni yerine iner', () => {
    const ekran = render(<GuneYerlestirBildirimi {...ortak} alt={12} kayma={60} />);
    expect(alt(ekran)).toBe(72);
    atananlar = [];
    ekran.rerender(<GuneYerlestirBildirimi {...ortak} alt={12} kayma={0} />);
    // alt aynı (atanmaz), kayma 0'a (mock'ta withTiming hedefi döner).
    expect(atananlar).toEqual([0]);
    expect(alt(ekran)).toBe(12);
  });

  it('kayma değişince #921 liste süresiyle (200 ms) kayar; hedef yeni kayma', () => {
    const izle = jest.spyOn(Reanimated, 'withTiming');
    const ekran = render(<GuneYerlestirBildirimi {...ortak} alt={12} kayma={60} />);
    // İlk çizimde hareket kurulmaz.
    expect(izle).not.toHaveBeenCalled();
    ekran.rerender(<GuneYerlestirBildirimi {...ortak} alt={12} kayma={0} />);
    expect(izle).toHaveBeenCalledTimes(1);
    expect(izle.mock.calls[0][0]).toBe(0);
    expect((izle.mock.calls[0][1] as { duration: number }).duration).toBe(SURE.liste);
  });

  it('#976 KK1: klavye ya da yazı alanı yüksekliği (alt) değişince anında atanır; kayma hareketi kurulmaz', () => {
    const izle = jest.spyOn(Reanimated, 'withTiming');
    const ekran = render(<GuneYerlestirBildirimi {...ortak} alt={12} />);
    atananlar = [];
    // Klavye açıldı: yazı alanı 300 pt yukarı.
    ekran.rerender(<GuneYerlestirBildirimi {...ortak} alt={312} />);
    expect(atananlar).toEqual([312]);
    expect(alt(ekran)).toBe(312);
    // Bant açıkken klavye kapanır: kayma payı korunur, yine hareket yok.
    ekran.rerender(<GuneYerlestirBildirimi {...ortak} alt={312} kayma={60} />);
    izle.mockClear();
    atananlar = [];
    ekran.rerender(<GuneYerlestirBildirimi {...ortak} alt={12} kayma={60} />);
    expect(atananlar).toEqual([12]);
    expect(izle).not.toHaveBeenCalled();
    // #991 KK1: klavye kapandıktan sonra render edilmiş stil: 12 (alt) + 60 (bant payı).
    expect(alt(ekran)).toBe(72);
  });

  it('#991 KK1: klavye açılıp kapanınca render edilmiş bottom yazı alanının üstünde kalır', () => {
    const ekran = render(<GuneYerlestirBildirimi {...ortak} alt={12} />);
    expect(alt(ekran)).toBe(12);
    ekran.rerender(<GuneYerlestirBildirimi {...ortak} alt={312} />);
    expect(alt(ekran)).toBe(312);
    ekran.rerender(<GuneYerlestirBildirimi {...ortak} alt={12} />);
    expect(alt(ekran)).toBe(12);
  });

  it('#976 KK3: hareketi azalt açıkken withTiming çağrılmaz, değer doğrudan atanır', () => {
    azalt.mockReturnValue(true);
    const izle = jest.spyOn(Reanimated, 'withTiming');
    const ekran = render(<GuneYerlestirBildirimi {...ortak} alt={12} kayma={60} />);
    atananlar = [];
    ekran.rerender(<GuneYerlestirBildirimi {...ortak} alt={12} kayma={0} />);
    expect(izle).not.toHaveBeenCalled();
    expect(atananlar).toEqual([0]);
    expect(alt(ekran)).toBe(12);
  });
});
