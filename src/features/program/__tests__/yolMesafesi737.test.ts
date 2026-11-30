import { describe, expect, it, jest } from '@jest/globals';

// #737 KK3: şehirler arası yol mesafesi önbelleğinin anahtarı ve tazeliği. yolMesafesi.ts bir Deno modülü (uygulamanın tsc
// denetimine girmesin diye) — tipi burada yazılıp çalışma anında yüklenir.
type Satir = { metre: number | null; saniye: number | null; fetched_at: string };
type Modul = {
  YOL_ONBELLEK_GUN: number;
  placeIdGecerli: (x: unknown) => boolean;
  ciftAnahtari: (a: unknown, b: unknown) => { yer_a: string; yer_b: string } | null;
  tazeMi: (s: Pick<Satir, 'fetched_at'> | null | undefined, simdi: number) => boolean;
  yolCevabi: (s: Pick<Satir, 'metre' | 'saniye'> | null) => { metre: number; saniye: number } | null;
};
const { YOL_ONBELLEK_GUN, placeIdGecerli, ciftAnahtari, tazeMi, yolCevabi } = jest.requireActual<Modul>('../../../../supabase/functions/_shared/yolMesafesi');

const ISTANBUL = 'ChIJawhoAASnyhQR0LABvJj-zOE';
const ESKISEHIR = 'ChIJ_eskisehir_000000';

describe('#737 KK3 yol mesafesi', () => {
  it('çift yönsüz: iki yönden aynı anahtar', () => {
    expect(ciftAnahtari(ISTANBUL, ESKISEHIR)).toEqual(ciftAnahtari(ESKISEHIR, ISTANBUL));
    const c = ciftAnahtari(ISTANBUL, ESKISEHIR)!;
    expect(c.yer_a < c.yer_b).toBe(true);
  });

  it('E1: sıra bayt sırası (veritabanında collate "C" ile aynı): büyük harf ve "_" küçük harften önce', () => {
    expect(ciftAnahtari('ChIJaaaaaaaaaa', 'ChIJZzzzzzzzzz')).toEqual({ yer_a: 'ChIJZzzzzzzzzz', yer_b: 'ChIJaaaaaaaaaa' });
    expect(ciftAnahtari('ChIJaaaaaaaaaa', 'ChIJ_zzzzzzzzz')).toEqual({ yer_a: 'ChIJ_zzzzzzzzz', yer_b: 'ChIJaaaaaaaaaa' });
    expect(ciftAnahtari('ChIJ-aaaaaaaaa', 'ChIJ0zzzzzzzzz')).toEqual({ yer_a: 'ChIJ-aaaaaaaaa', yer_b: 'ChIJ0zzzzzzzzz' });
  });

  it('aynı şehir ya da geçersiz kimlik: Google’a gidilmez (null)', () => {
    expect(ciftAnahtari(ISTANBUL, ISTANBUL)).toBeNull();
    expect(ciftAnahtari(ISTANBUL, null)).toBeNull();
    expect(ciftAnahtari(ISTANBUL, 'kısa')).toBeNull();
    expect(ciftAnahtari(ISTANBUL, 'ChIJ yer; drop')).toBeNull();
    expect(placeIdGecerli(42)).toBe(false);
    expect(placeIdGecerli(ESKISEHIR)).toBe(true);
  });

  it('önbellek 30 gün taze; sonra yeniden sorulur', () => {
    const simdi = Date.parse('2026-11-29T12:00:00Z');
    const gun = 86_400_000;
    expect(YOL_ONBELLEK_GUN).toBe(30);
    expect(tazeMi({ fetched_at: new Date(simdi - 29 * gun).toISOString() }, simdi)).toBe(true);
    expect(tazeMi({ fetched_at: new Date(simdi - 30 * gun).toISOString() }, simdi)).toBe(false);
    expect(tazeMi(null, simdi)).toBe(false);
    expect(tazeMi({ fetched_at: 'bozuk' }, simdi)).toBe(false);
  });

  it('istemciye yalnız metre ve saniye; yol çıkmadıysa null', () => {
    expect(yolCevabi({ metre: 330000, saniye: 13200 })).toEqual({ metre: 330000, saniye: 13200 });
    expect(yolCevabi({ metre: null, saniye: null })).toBeNull();
    expect(yolCevabi(null)).toBeNull();
  });
});
