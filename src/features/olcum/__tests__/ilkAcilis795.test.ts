// #795 KK1: ilk açılışın anı cihazda bir kez; yalnız kullanıcının ilk `plan_kuruldu` olayına `ilk_acilistan_sn`.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { olayYaz } from '@/features/icerik/sorgular';
import { ILK_ACILIS_ANAHTARI, ilkAcilisiKaydet, ilkPlanEki } from '@/features/olcum/ilkAcilis';

const mockInsert = jest.fn();
let mockOncekiPlanlar: { id: string }[] = [];
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      insert: (...a: unknown[]) => {
        mockInsert(...a);
        return Promise.resolve({ error: null });
      },
      select: () => ({ eq: () => ({ limit: () => Promise.resolve({ data: mockOncekiPlanlar, error: null }) }) }),
    }),
  },
}));

beforeEach(async () => {
  await AsyncStorage.clear();
  mockInsert.mockClear();
  mockOncekiPlanlar = [];
});

describe('ilk açılış (#795 KK1)', () => {
  it('ilk açılışta an bir kez yazılır; sonraki açılış değiştirmez', async () => {
    await ilkAcilisiKaydet(1_000);
    await ilkAcilisiKaydet(9_000);
    expect(await AsyncStorage.getItem(ILK_ACILIS_ANAHTARI)).toBe('1000');
  });

  it('bu sürümden önce kurulmuş cihaz (depoda başka anahtar var): ölçülmez', async () => {
    await AsyncStorage.setItem('baska', '1');
    await ilkAcilisiKaydet(1_000);
    expect(await ilkPlanEki(200_000)).toBeNull();
  });

  it('ilk plana süre eklenir, ikinci plana eklenmez', async () => {
    await ilkAcilisiKaydet(1_000);
    expect(await ilkPlanEki(151_400)).toEqual({ ilk_acilistan_sn: 150 });
    expect(await ilkPlanEki(500_000)).toBeNull();
  });

  it('kullanıcının daha önce planı varsa (başka cihaz) eklenmez', async () => {
    await ilkAcilisiKaydet(1_000);
    mockOncekiPlanlar = [{ id: 'x' }];
    expect(await ilkPlanEki(60_000)).toBeNull();
  });

  it('olayYaz: yalnız plan_kuruldu ve yalnız ilk kez meta.ilk_acilistan_sn taşır', async () => {
    await ilkAcilisiKaydet(Date.now() - 125_000);
    await olayYaz('sihirbaz_bitti', 't1', { mekan: 3 });
    expect(mockInsert).toHaveBeenLastCalledWith({ tur: 'sihirbaz_bitti', hedef_id: 't1', meta: { mekan: 3 } });
    await olayYaz('plan_kuruldu', 't1', { mekan: 3, sure_sn: 90 });
    expect(mockInsert).toHaveBeenLastCalledWith({ tur: 'plan_kuruldu', hedef_id: 't1', meta: { mekan: 3, sure_sn: 90, ilk_acilistan_sn: expect.any(Number) } });
    const sn = (mockInsert.mock.lastCall![0] as { meta: { ilk_acilistan_sn: number } }).meta.ilk_acilistan_sn;
    expect(sn).toBeGreaterThanOrEqual(125);
    expect(sn).toBeLessThan(135);
    await olayYaz('plan_kuruldu', 't2', { mekan: 4 });
    expect(mockInsert).toHaveBeenLastCalledWith({ tur: 'plan_kuruldu', hedef_id: 't2', meta: { mekan: 4 } });
  });
});
