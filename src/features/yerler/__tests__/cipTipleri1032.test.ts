import { describe, expect, it, jest } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// #1032 KK3: places-nearby'de çip adı düz nesneden okunuyordu; `constructor` gibi prototip adı 400'e düşmüyordu. google.ts bir
// Deno modülü: tipi burada yazılıp çalışma anında yüklenir (turistikIbadet.test.ts ile aynı yol).
type GoogleModulu = {
  CIP_TIPLERI: Record<string, string[]>;
  cipTipleri: (cip: string) => string[] | null;
};
const { CIP_TIPLERI, cipTipleri } = jest.requireActual<GoogleModulu>('../../../../supabase/functions/_shared/google');

describe('#1032 KK3 · çip tipleri yalnız tablonun kendi anahtarları', () => {
  it('bilinen çipler tablodaki tipleri döndürür', () => {
    for (const cip of Object.keys(CIP_TIPLERI)) expect(cipTipleri(cip)).toBe(CIP_TIPLERI[cip]);
    expect(cipTipleri('otel')).toEqual(['lodging']);
  });

  it('prototip adları ve bilinmeyen çip null (istek 400)', () => {
    for (const cip of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf', 'yok', '']) expect(cipTipleri(cip)).toBeNull();
  });

  it('places-nearby çipi düz nesneden değil cipTipleri ile okur', () => {
    const kaynak = readFileSync(join(__dirname, '../../../../supabase/functions/places-nearby/index.ts'), 'utf8');
    expect(kaynak).toMatch(/const tipler = cipTipleri\(cip\);\s*\n\s*if \(!tipler\) return hata\('cip geçersiz'\);/);
    expect(kaynak).not.toMatch(/CIP_TIPLERI\[/);
  });
});
