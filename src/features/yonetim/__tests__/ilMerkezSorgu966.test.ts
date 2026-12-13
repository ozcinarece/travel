import { describe, expect, it, jest } from '@jest/globals';

import { IL_LISTELERI, IL_MERKEZ_SATIRLARI, useIlMerkezSatirlari } from '@/features/yonetim/ilOneriSorgulari';

// #966 KK4: il seçicinin sayımı için tek okuma; yalnız mevcut tablolar, Google yok.
const cagrilar: [string, unknown[]][] = [];
const zincir: Record<string, unknown> = {};
for (const ad of ['select', 'lte', 'eq']) {
  zincir[ad] = (...a: unknown[]) => {
    cagrilar.push([ad, a]);
    return zincir;
  };
}
const satir = { merkeze_km: 2, osm: null, place_id: 'p', gorunur: true };
zincir.then = (coz: (v: unknown) => unknown) => coz({ data: [{ il_slug: 'sinop', il_oneriler: [satir] }], error: null });
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (t: string) => {
      cagrilar.push(['from', [t]]);
      return zincir;
    },
  },
}));
jest.mock('@tanstack/react-query', () => ({ useQuery: (o: unknown) => o }));

describe('#966 KK4 il merkezi satırları sorgusu', () => {
  it('il başına gömülü satırlar; merkeze ≤ 15 km ve görünür süzgeci; BO yazmalarıyla tazelenir', async () => {
    const { queryFn, queryKey } = useIlMerkezSatirlari() as unknown as { queryFn: () => Promise<Map<string, unknown>>; queryKey: readonly string[] };
    expect(queryKey.slice(0, IL_LISTELERI.length)).toEqual([...IL_LISTELERI]);
    expect(queryKey).toEqual([...IL_MERKEZ_SATIRLARI]);
    expect(await queryFn()).toEqual(new Map([['sinop', [satir]]]));
    expect(cagrilar).toEqual([
      ['from', ['il_listeleri']],
      ['select', ['il_slug, il_oneriler(merkeze_km, osm, place_id, gorunur)']],
      ['lte', ['il_oneriler.merkeze_km', 15]],
      ['eq', ['il_oneriler.gorunur', true]],
    ]);
  });
});
