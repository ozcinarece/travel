// #896 (#892 küçükleri): Kur geçişi. KK2 Android geri solma süresi, KK3 aynı girişte geçiş bir kez, KK4 web `pointerEvents` stilde.
// KK1 (hareketi azalt canlı) #921 KK5 ile `hareketTemel.ts`'te; testi `hareket921.test.ts`'te.
import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';

import { gecisOynadi, GERI_MS, girisGecisi } from '@/features/geziKur/gecis';

describe('#896 KK2 Android geri solma', () => {
  // `animationDuration` Android'de işlemez; `fade` react-native-screens'in sabit animasyonunu kullanır
  // (`FragmentTransactionKt.kt` → `rns_fade_in` / `rns_fade_out`). Süre o dosyalardan okunur, sürüm yükselince test yakalar.
  const sure = (ad: string) => {
    const xml = readFileSync(join(dirname(require.resolve('react-native-screens/package.json')), 'android/src/main/res/base/anim', `${ad}.xml`), 'utf8');
    return Number(/android:duration="(\d+)"/.exec(xml)?.[1]);
  };

  it.each(['rns_fade_in', 'rns_fade_out'])('%s ≤ 200 ms (GERI_MS), bu yüzden Android\'de de `fade` kalır', (ad) => {
    expect(sure(ad)).toBeGreaterThan(0);
    expect(sure(ad)).toBeLessThanOrEqual(GERI_MS);
    expect(GERI_MS).toBeLessThanOrEqual(200);
  });
});

describe('#896 KK3 girisGecisi', () => {
  it('ilk kurulumda geçiş çözülür; aynı `n` oynadıktan sonra "doğrudan" (null)', () => {
    expect(girisGecisi('k3-a', 'arama', '400')).toEqual({ kutuY: 400 });
    gecisOynadi('k3-a');
    expect(girisGecisi('k3-a', 'arama', '400')).toBeNull();
    expect(girisGecisi('k3-b', 'arama', '400')).toEqual({ kutuY: 400 });
  });

  it('`n` yoksa ya da geçiş yoksa eski davranış (aramaGecisi)', () => {
    gecisOynadi(undefined);
    gecisOynadi('');
    expect(girisGecisi(undefined, 'arama', undefined)).toEqual({ kutuY: null });
    expect(girisGecisi('', 'arama', '10')).toEqual({ kutuY: 10 });
    expect(girisGecisi('k3-c', undefined, '10')).toBeNull();
  });
});
