// #1058 inceleme (Ürün madde 2): "Nereye" listesinde rehberli olmayan il ya da ilçe Google'da ülke sınırıyla çözülür. Aramaya
// ", Türkiye" eklenir; dönen şehir Türkiye'de değilse seçim yapılmaz (çağıran ad yedeğine, Nereye'de aranmışa düşer).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { adlaSehirSecimi } from '@/features/sihirbaz/girisler';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({ hesapli: true }) }));

type Yer = { place_id: string; ad: string; lat: number; lng: number; tz: string | null; ulke_kodu: string | null };
let mockYer: Yer;
const mockOtomatik = jest.fn(async (_s: { girdi: string; oturum: string; tur: string; limit: number }) => [{ place_id: 'p-van', ana: 'Van', ikincil: 'Türkiye', tipler: [] }]);
const mockHafif = jest.fn(async (_ids: string[], _s: unknown) => [mockYer]);
jest.mock('@/features/yerler/api', () => ({
  birKezDene: () => false,
  otomatikTamamla: (s: { girdi: string; oturum: string; tur: string; limit: number }) => mockOtomatik(s),
  hafifYerler: (ids: string[], s: unknown) => mockHafif(ids, s),
  yeniOturumJetonu: () => 'jeton',
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockYer = { place_id: 'p-van', ad: 'Van', lat: 38.5, lng: 43.4, tz: 'Europe/Istanbul', ulke_kodu: 'TR' };
});

describe('#1058 adlaSehirSecimi ülke sınırı', () => {
  it('aramaya ", Türkiye" eklenir (ilçede il adından sonra); Türkiye\'deki şehir seçilir', async () => {
    await expect(adlaSehirSecimi('Van')).resolves.toMatchObject({ place_id: 'p-van', ad: 'Van', country_code: 'TR', tz: 'Europe/Istanbul' });
    expect(mockOtomatik).toHaveBeenCalledWith(expect.objectContaining({ girdi: 'Van, Türkiye', tur: 'cities', limit: 1, oturum: 'jeton' }));
    await adlaSehirSecimi('Mudurnu', 'Mudurnu, Bolu');
    expect(mockOtomatik).toHaveBeenLastCalledWith(expect.objectContaining({ girdi: 'Mudurnu, Bolu, Türkiye' }));
  });

  it('dönen şehir Türkiye dışındaysa (ya da ülke bilinmiyorsa) seçim yapılmaz', async () => {
    mockYer = { ...mockYer, place_id: 'p-van-abd', ulke_kodu: 'US', tz: 'America/Chicago' };
    await expect(adlaSehirSecimi('Van')).rejects.toThrow();
    mockYer = { ...mockYer, ulke_kodu: null };
    await expect(adlaSehirSecimi('Van')).rejects.toThrow();
    // Google'a giden istek artmaz: bir Autocomplete, bir hafif Details.
    expect(mockOtomatik).toHaveBeenCalledTimes(2);
    expect(mockHafif).toHaveBeenCalledTimes(2);
  });

  it('öneri yoksa seçim yapılmaz', async () => {
    mockOtomatik.mockResolvedValueOnce([]);
    await expect(adlaSehirSecimi('Kars')).rejects.toThrow();
    expect(mockHafif).not.toHaveBeenCalled();
  });
});
