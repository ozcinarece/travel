import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { renderHook } from '@testing-library/react-native';

import { hafifOnbellek, useMekanOzeti } from '../api';

// #1414 KK3: pin paneli özeti (`useMekanOzeti`) Google'ın tanımadığı kimlik için null alınca kimlik oturumluk "bulunamadı"
// kümesine girer (#1390 KK2); aynı kimlik ortak önbellekten bir daha istenmez. Kimlikler uydurma.
type Secenek = { queryKey: unknown[]; enabled: boolean; queryFn: () => Promise<unknown> };
const kayitlar: Secenek[] = [];
jest.mock('@tanstack/react-query', () => ({
  useQuery: (o: Secenek) => {
    kayitlar.push(o);
    return { data: undefined, isPending: true, isError: false };
  },
}));
const mockInvoke = jest.fn<(ad: string, secenek: unknown) => Promise<{ data: unknown; error: null }>>();
jest.mock('@/lib/supabase', () => ({ supabase: { functions: { invoke: (ad: string, secenek: unknown) => mockInvoke(ad, secenek) } } }));

describe('useMekanOzeti (#1414 KK3)', () => {
  beforeEach(() => {
    kayitlar.length = 0;
    mockInvoke.mockReset();
    hafifOnbellek.temizle();
  });

  it('null cevap kimliği bulunamayan kümesine yazar; ortak önbellek aynı kimliği yeniden istemez', async () => {
    renderHook(() => useMekanOzeti('ChIJyokA'));
    mockInvoke.mockResolvedValueOnce({ data: { yerler: [null] }, error: null });
    await expect(kayitlar.at(-1)!.queryFn()).resolves.toBeNull();
    expect(mockInvoke).toHaveBeenCalledTimes(1);
    expect(mockInvoke.mock.calls[0][0]).toBe('places-light');

    await expect(hafifOnbellek.getirHepsi(['ChIJyokA'], ['foto'])).resolves.toEqual({});
    expect(mockInvoke).toHaveBeenCalledTimes(1);
  });

  it('dolu cevap önceki gibi önbelleğe yazılır (ayrıca istenmez)', async () => {
    renderHook(() => useMekanOzeti('ChIJvarA'));
    const yer = { place_id: 'ChIJvarA', ad: 'Sahte Yer', lat: 40.7, lng: 31.6, primary_type: null, tz: null, puan: 4.5, puan_sayisi: 10, acik: null, ulke_kodu: null, foto: null };
    mockInvoke.mockResolvedValueOnce({ data: { yerler: [yer] }, error: null });
    await kayitlar.at(-1)!.queryFn();
    expect(hafifOnbellek.oku('ChIJvarA')?.ad).toBe('Sahte Yer');
    await hafifOnbellek.getirHepsi(['ChIJvarA'], ['foto']);
    expect(mockInvoke).toHaveBeenCalledTimes(1);
  });
});
