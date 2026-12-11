import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { readFileSync } from 'fs';
import { join } from 'path';

// #1375 KK2/KK4: route-legs önbellek yazımı cevabı bekletmez; yazım düşse de cevap döner, loga içerik girmez.
// arkaPlan.ts bir Deno modülü (uygulamanın tsc denetimine girmesin diye) — tipi burada yazılıp çalışma anında yüklenir.
type YazimSonucu = { error: { code?: string | null; message?: string } | null };
type Modul = {
  arkaPlandaYaz: (etiket: string, yaz: () => PromiseLike<YazimSonucu>, bekletici?: (is: Promise<unknown>) => void) => Promise<void>;
};
const { arkaPlandaYaz } = jest.requireActual<Modul>('../../../../supabase/functions/_shared/arkaPlan');

const GIZLI = 'ChIJgizliYerKimligi polyline_abc Bearer eyJsecret';

/** route-legs'in sonu gibi: yazımı başlatır, beklemeden cevabı döner. */
function cevapVer(yaz: () => PromiseLike<YazimSonucu>, bekletici: (is: Promise<unknown>) => void) {
  arkaPlandaYaz('walk_cache upsert (route-legs)', yaz, bekletici);
  return { bacaklar: [{ from_key: 'a', to_key: 'b' }] };
}

describe('arkaPlandaYaz (#1375)', () => {
  let hata: jest.SpiedFunction<typeof console.error>;
  beforeEach(() => {
    hata = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => hata.mockRestore());

  const loglar = () => hata.mock.calls.map((c: unknown[]) => c.map(String).join(' ')).join('\n');

  it('cevap yazımı beklemez: hiç bitmeyen yazımda da cevap hemen döner, söz waitUntil\'e verilir', () => {
    const verilen: Promise<unknown>[] = [];
    const yaz = jest.fn(() => new Promise<YazimSonucu>(() => undefined));
    const cevap = cevapVer(yaz, (is) => verilen.push(is));
    expect(cevap.bacaklar).toHaveLength(1);
    expect(verilen).toHaveLength(1);
  });

  it('yazım reddedilirse cevap döner; söz reddedilmez, loga yalnız hata türü girer', async () => {
    const verilen: Promise<unknown>[] = [];
    const cevap = cevapVer(() => Promise.reject(new TypeError(GIZLI)), (is) => verilen.push(is));
    expect(cevap.bacaklar).toHaveLength(1);
    await expect(verilen[0]).resolves.toBeUndefined();
    expect(hata).toHaveBeenCalledWith('walk_cache upsert (route-legs)', 'yazılamadı', 'TypeError');
    expect(loglar()).not.toContain('ChIJ');
    expect(loglar()).not.toContain('eyJ');
  });

  it('yazım eşzamanlı fırlatırsa cevap döner, hata loglanır', async () => {
    const verilen: Promise<unknown>[] = [];
    const cevap = cevapVer(
      () => {
        throw new Error(GIZLI);
      },
      (is) => verilen.push(is),
    );
    expect(cevap.bacaklar).toHaveLength(1);
    await expect(verilen[0]).resolves.toBeUndefined();
    expect(hata).toHaveBeenCalledWith('walk_cache upsert (route-legs)', 'yazılamadı', 'Error');
    expect(loglar()).not.toContain('ChIJ');
  });

  it('Supabase { error } dönerse yalnız hata kodu loglanır (mesaj değil)', async () => {
    const is = arkaPlandaYaz('etiket', async () => ({ error: { code: '23505', message: GIZLI } }), () => undefined);
    await expect(is).resolves.toBeUndefined();
    expect(hata).toHaveBeenCalledWith('etiket', 'yazılamadı', '23505');
    expect(loglar()).not.toContain('ChIJ');
  });

  it('başarılı yazımda log yok', async () => {
    await arkaPlandaYaz('etiket', async () => ({ error: null }), () => undefined);
    expect(hata).not.toHaveBeenCalled();
  });

  it('EdgeRuntime yokken (varsayılan bekletici) yazım yine başlar ve düşerse söz reddedilmez', async () => {
    const yaz = jest.fn(() => Promise.reject(new Error(GIZLI)));
    const is = arkaPlandaYaz('etiket', yaz);
    await expect(is).resolves.toBeUndefined();
    expect(yaz).toHaveBeenCalledTimes(1);
    expect(hata).toHaveBeenCalledWith('etiket', 'yazılamadı', 'Error');
  });

  it('EdgeRuntime varsa söz waitUntil\'e verilir', async () => {
    const waitUntil = jest.fn();
    (globalThis as { EdgeRuntime?: unknown }).EdgeRuntime = { waitUntil };
    try {
      const is = arkaPlandaYaz('etiket', async () => ({ error: null }));
      expect(waitUntil).toHaveBeenCalledWith(is);
      await is;
    } finally {
      delete (globalThis as { EdgeRuntime?: unknown }).EdgeRuntime;
    }
  });

  it('bekletici fırlatsa da cevap etkilenmez', async () => {
    const cevap = cevapVer(async () => ({ error: null }), () => {
      throw new Error('waitUntil yok');
    });
    expect(cevap.bacaklar).toHaveLength(1);
    expect(hata).toHaveBeenCalledWith('walk_cache upsert (route-legs)', 'waitUntil', 'Error');
  });
});

describe('route-legs (#1375 KK2)', () => {
  const kaynak = readFileSync(join(__dirname, '../../../../supabase/functions/route-legs/index.ts'), 'utf8');

  it('walk_cache upsert arkaPlandaYaz ile yapılır, beklenmez', () => {
    expect(kaynak).toMatch(/arkaPlandaYaz\('walk_cache upsert \(route-legs\)', \(\) => servis\.from\('walk_cache'\)\.upsert\(/);
    expect(kaynak).not.toMatch(/await\s+servis\s*\.from\('walk_cache'\)\s*\.upsert/);
    expect(kaynak).not.toMatch(/(await|return)\s+arkaPlandaYaz\(/);
  });

  it('KK3: ikinci sayaç denetimi yerinde', () => {
    expect(kaynak).toContain("const paralelAraba = plan.kesinAraba.length > 0 && !(await sinirKontrol(k, 'rota', plan.kesinAraba.length));");
  });
});
