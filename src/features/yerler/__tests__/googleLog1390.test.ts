import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

// #1390 KK-ek (#1400'den): `yakinAra`'nın "tip listesi reddedildi" logu Google'ın hata metnini basmaz; yalnız etiket ve hata
// türü (`hataTuru`, #1401). Google sahte `fetch` ile taklit edilir; kimlik ve metin uydurma.
type Modul = {
  yakinAra: (s: { merkez: { lat: number; lng: number }; yaricapM: number; tipler: string[]; birincilTipler?: string[] }) => Promise<unknown[]>;
};
const { yakinAra } = jest.requireActual<Modul>('../../../../supabase/functions/_shared/google');

const GIZLI = 'Unsupported types: ChIJgizliYerKimligi Bearer eyJsecret';

const g = globalThis as unknown as { fetch: unknown; Deno?: unknown };
const eskiFetch = g.fetch;
let hata: jest.SpiedFunction<typeof console.error>;
beforeEach(() => {
  let ilk = true;
  g.fetch = jest.fn(async () => {
    if (ilk) {
      ilk = false;
      const govde = JSON.stringify({ error: { code: 400, message: GIZLI, status: 'INVALID_ARGUMENT' } });
      return { ok: false, status: 400, json: async () => JSON.parse(govde), text: async () => govde };
    }
    return { ok: true, status: 200, json: async () => ({ places: [] }), text: async () => '' };
  });
  g.Deno = { env: { get: () => 'test-anahtari' } };
  hata = jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  g.fetch = eskiFetch;
  delete g.Deno;
  hata.mockRestore();
});

describe('#1390 KK-ek: places-nearby tip reddi logu', () => {
  it('loga yalnız etiket, hangi liste, hata türü ve HTTP durumu girer; Google metni girmez', async () => {
    await expect(yakinAra({ merkez: { lat: 40.8, lng: 31.1 }, yaricapM: 3000, tipler: ['museum'], birincilTipler: ['museum'] })).resolves.toEqual([]);
    expect(hata).toHaveBeenCalledTimes(1);
    expect(hata).toHaveBeenCalledWith('places-nearby tip listesi reddedildi', 'includedPrimaryTypes', 'GoogleHatasi', 400);
    const loglar = JSON.stringify(hata.mock.calls);
    expect(loglar).not.toContain('ChIJ');
    expect(loglar).not.toContain('eyJ');
    expect(loglar).not.toContain('Unsupported');
  });
});
