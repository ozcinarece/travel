import { describe, expect, it, jest } from '@jest/globals';

import { ilListeleriniYayinla, useYayinlanabilirIller } from '@/features/yonetim/ilOneriSorgulari';

// #757: istemcinin PostgREST zinciri. N yalnız taslakta olup en az 1 görünür yeri olan ili sayar; yayın tek güncellemedir.
const cagrilar: [string, unknown[]][] = [];
const zincir: Record<string, unknown> = {};
for (const ad of ['select', 'eq', 'limit', 'update', 'in']) {
  zincir[ad] = (...a: unknown[]) => {
    cagrilar.push([ad, a]);
    return zincir;
  };
}
zincir.then = (coz: (v: unknown) => unknown) => coz({ data: [{ il_slug: 'bolu' }], error: null });
const mockFrom = jest.fn((tablo: string) => {
  cagrilar.push(['from', [tablo]]);
  return zincir;
});
jest.mock('@/lib/supabase', () => ({ supabase: { from: (t: string) => mockFrom(t) } }));
jest.mock('@tanstack/react-query', () => ({ useQuery: (o: unknown) => o }));

describe('#757 il toplu yayın sorguları', () => {
  it('KK1: taslak + görünür yer süzgeci, il başına tek gömülü satır', async () => {
    cagrilar.length = 0;
    const { queryFn } = useYayinlanabilirIller() as unknown as { queryFn: () => Promise<string[]> };
    expect(await queryFn()).toEqual(['bolu']);
    expect(cagrilar).toEqual([
      ['from', ['il_listeleri']],
      ['select', ['il_slug, il_oneriler!inner(id)']],
      ['eq', ['yayinda', false]],
      ['eq', ['il_oneriler.gorunur', true]],
      ['limit', [1, { referencedTable: 'il_oneriler' }]],
    ]);
  });

  it('KK2: tek güncelleme; tarih ve yonetim yazılır, yalnız hâlâ taslak olanlar', async () => {
    cagrilar.length = 0;
    expect(await ilListeleriniYayinla(['bolu', 'duzce'])).toBe(1);
    const guncelle = cagrilar.find(([a]) => a === 'update')![1][0] as Record<string, unknown>;
    expect(guncelle).toMatchObject({ yayinda: true, degistiren: 'yonetim' });
    expect(typeof guncelle.yayinlandi_at).toBe('string');
    expect(cagrilar.filter(([a]) => a === 'update')).toHaveLength(1);
    expect(cagrilar).toContainEqual(['in', ['il_slug', ['bolu', 'duzce']]]);
    expect(cagrilar).toContainEqual(['eq', ['yayinda', false]]);
  });

  it('boş listede istek yok', async () => {
    mockFrom.mockClear();
    expect(await ilListeleriniYayinla([])).toBe(0);
    expect(mockFrom).not.toHaveBeenCalled();
  });
});
