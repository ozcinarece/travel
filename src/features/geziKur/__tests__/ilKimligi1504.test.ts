// #1504 KK2c: RPC kimliğinden sihirbaz seçimi. Kimlikler 1 sa önbellekte kaldığı için Google konumu seçim anında 30 günü aşmış
// olabilir: o zaman konum ve damga boş (PRD §7); damgasız (OSM, elle) konum etkilenmez.
import { describe, expect, it, jest } from '@jest/globals';

import { ilKimligindenSecim, type IlKimligi } from '@/features/geziKur/ilKimligi';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const SIMDI = new Date('2026-12-13T12:00:00.000Z');
const gunOnce = (n: number) => new Date(SIMDI.getTime() - n * 24 * 60 * 60 * 1000).toISOString();
const KIMLIK: IlKimligi = { il_slug: 'bolu', place_id: 'ChIJ_test_bolu', tz: 'Europe/Istanbul', ulke_kodu: 'TR', lat: 40.73, lng: 31.6, google_fetched_at: gunOnce(2) };

describe('#1504 ilKimligindenSecim', () => {
  it('taze Google damgası (29 gün): konumlu, damgasıyla', () => {
    const k = { ...KIMLIK, google_fetched_at: gunOnce(29) };
    expect(ilKimligindenSecim(k, 'Bolu', SIMDI)).toEqual({
      place_id: 'ChIJ_test_bolu', ad: 'Bolu', ikincil: '', lat: 40.73, lng: 31.6, tz: 'Europe/Istanbul', country_code: 'TR', google_fetched_at: gunOnce(29),
    });
  });

  it.each([
    ['30 günü 1 dk geçmiş (önbellekte eskimiş)', new Date(SIMDI.getTime() - 30 * 24 * 60 * 60 * 1000 - 60_000).toISOString()],
    ['31 gün', gunOnce(31)],
    ['okunamayan damga', 'bozuk'],
  ])('eski Google damgası: %s → konumsuz, damga boş', (_ad, damga) => {
    const s = ilKimligindenSecim({ ...KIMLIK, google_fetched_at: damga }, 'Bolu', SIMDI);
    expect(s).toEqual(expect.objectContaining({ place_id: 'ChIJ_test_bolu', tz: 'Europe/Istanbul', lat: null, lng: null, google_fetched_at: null }));
  });

  it('damgasız (OSM, elle) konum: olduğu gibi, damgasız', () => {
    expect(ilKimligindenSecim({ ...KIMLIK, google_fetched_at: null }, 'Bolu', SIMDI)).toEqual(
      expect.objectContaining({ lat: 40.73, lng: 31.6, google_fetched_at: null }),
    );
  });

  it('place_id ya da tz boş: null (bugünkü yol)', () => {
    expect(ilKimligindenSecim({ ...KIMLIK, place_id: null }, 'Bolu', SIMDI)).toBeNull();
    expect(ilKimligindenSecim({ ...KIMLIK, tz: null }, 'Bolu', SIMDI)).toBeNull();
    expect(ilKimligindenSecim(undefined, 'Bolu', SIMDI)).toBeNull();
  });
});
