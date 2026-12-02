// #347: places-light'ın toplu okuma kuralı sahte Details ucuyla sınanır (Google içeriği yok; yalnız sayılar ve token'ın
// hangi isteğe bağlandığı). #321: sunucu önbelleği yok; her tekil kimlik Google'a gider.
import { describe, expect, it } from '@jest/globals';

import { oturumAnahtari, topluOku } from '../../../../supabase/functions/_shared/oturum';

function sahteDetay() {
  const cagrilar: { id: string; oturum: string | undefined }[] = [];
  const detay = async (id: string, oturum: string | undefined) => {
    cagrilar.push({ id, oturum });
    return { place_id: id };
  };
  return { cagrilar, detay };
}

describe('#347 places-light oturumu', () => {
  it("token yalnız Google'a giden ilk kayda bağlanır; sonuç sırası kimliklerle aynı", async () => {
    const { cagrilar, detay } = sahteDetay();
    const token = 'jeton12345678';
    const yerler = await topluOku(['a', 'b'], token, detay);
    expect(cagrilar).toEqual([
      { id: 'a', oturum: token },
      { id: 'b', oturum: undefined },
    ]);
    expect(yerler).toEqual([{ place_id: 'a' }, { place_id: 'b' }]);
  });

  it('KK2: token 8–36 karakter, yalnız harf, rakam, _ ve -', () => {
    expect(oturumAnahtari('A'.repeat(36))).toBe('A'.repeat(36));
    expect(oturumAnahtari('A'.repeat(37))).toBeUndefined();
    expect(oturumAnahtari('kisa')).toBeUndefined();
    expect(oturumAnahtari('jeton 12345')).toBeUndefined();
    expect(oturumAnahtari(42)).toBeUndefined();
  });
});
