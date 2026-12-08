import { describe, expect, it, jest } from '@jest/globals';
import { readFileSync } from 'fs';
import { join } from 'path';

// #1220: route-matrix'in walk_cache upsert gövdesi. matrisSatirlari.ts bir Deno modülü (uygulamanın tsc denetimine girmesin
// diye) — tipi burada yazılıp çalışma anında yüklenir.
type Bacak = { from_key: string; to_key: string; seconds: number; meters: number };
type Modul = { matrisSatirlari: (tripId: string, bacaklar: Bacak[], simdi: string) => Record<string, unknown>[] };
const { matrisSatirlari } = jest.requireActual<Modul>('../../../../supabase/functions/_shared/matrisSatirlari');

const TRIP = '00000000-0000-4000-8000-000000000001';
const SIMDI = '2026-12-08T19:00:00.000Z';
const MATRIS_SUTUNLARI = ['fetched_at', 'from_key', 'meters', 'seconds', 'to_key', 'trip_id'];

describe('#1220 route-matrix upsert gövdesi', () => {
  const satirlar = matrisSatirlari(
    TRIP,
    [
      { from_key: 'A', to_key: 'B', seconds: 600, meters: 750 },
      { from_key: 'B', to_key: 'A', seconds: 610, meters: 760 },
    ],
    SIMDI,
  );

  it('KK1: her satır yalnız matrisin sütunlarını taşır', () => {
    expect(satirlar).toHaveLength(2);
    for (const s of satirlar) expect(Object.keys(s).sort()).toEqual(MATRIS_SUTUNLARI);
    expect(satirlar[0]).toEqual({ trip_id: TRIP, from_key: 'A', to_key: 'B', seconds: 600, meters: 750, fetched_at: SIMDI });
  });

  it('KK1: yol sütunları (polyline, drive_*, yol_fetched_at) gövdede yok', () => {
    for (const s of satirlar) {
      expect(s).not.toHaveProperty('polyline');
      expect(s).not.toHaveProperty('yol_fetched_at');
      expect(Object.keys(s).filter((k) => k.startsWith('drive_'))).toEqual([]);
    }
  });

  it('girişteki fazladan alanlar gövdeye taşınmaz', () => {
    const [s] = matrisSatirlari(
      TRIP,
      [{ from_key: 'A', to_key: 'B', seconds: 1, meters: 1, polyline: 'x', yol_fetched_at: SIMDI } as Bacak],
      SIMDI,
    );
    expect(Object.keys(s).sort()).toEqual(MATRIS_SUTUNLARI);
  });

  it('route-matrix walk_cache\'e yalnız bu gövdeyle yazar', () => {
    const kaynak = readFileSync(join(__dirname, '../../../../supabase/functions/route-matrix/index.ts'), 'utf8');
    const yazimlar = kaynak.match(/\.(upsert|insert|update)\(/g) ?? [];
    expect(yazimlar).toEqual(['.upsert(']);
    expect(kaynak).toMatch(/\.upsert\(\s*matrisSatirlari\(/);
  });
});
