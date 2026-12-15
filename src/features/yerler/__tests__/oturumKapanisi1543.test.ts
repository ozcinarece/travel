import { describe, expect, it, jest } from '@jest/globals';

import { GunlukSinir } from '../api';
import { detayIstegi } from '../oturumKapanisi';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

// #1543 KK1–KK2: Details Google'a gittiyse (başarılı, hatalı ya da boş) oturum kapandı; 429'da (sinirKontrol Google'dan önce
// reddeder) Details gitmedi, jeton korunur.
describe('detayIstegi (#1543)', () => {
  it('başarılı ve boş sonuçta oturum kapandı', async () => {
    const k = { kapandi: false };
    await expect(detayIstegi(k, async () => ['yer'])).resolves.toEqual(['yer']);
    expect(k.kapandi).toBe(true);
    const bos = { kapandi: false };
    await expect(detayIstegi(bos, async () => [])).resolves.toEqual([]);
    expect(bos.kapandi).toBe(true);
  });

  it('hatada (502) oturum kapandı, hata aynen geçer', async () => {
    const k = { kapandi: false };
    const hata = new Error('mekan bilgisi şu an alınamıyor');
    await expect(detayIstegi(k, async () => Promise.reject(hata))).rejects.toBe(hata);
    expect(k.kapandi).toBe(true);
  });

  it('GunlukSinir (429): Details gitmedi, oturum açık kalır', async () => {
    const k = { kapandi: false };
    await expect(detayIstegi(k, async () => Promise.reject(new GunlukSinir()))).rejects.toBeInstanceOf(GunlukSinir);
    expect(k.kapandi).toBe(false);
  });
});
