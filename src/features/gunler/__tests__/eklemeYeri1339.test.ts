// #1339: gezi sırasında yalnız bugün seçilen yer günün sonuna girer; öbür günler en ucuz yere. Hesaba giren durağı olmayan
// dolu günde yer sona girer (günün başlangıcı olmaz).
import { describe, expect, it, jest } from '@jest/globals';

import { gunSecenekleri } from '@/features/listem/listem';
import type { Durak, Gun, Mekan } from '@/lib/tipler';
import { kacinciGun } from '@/lib/zaman';

import { gunEklemeIndeksi } from '../eklemeYeri';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({}) }));

// Kuzey–güney hat: güneydeki yer (S) — göl (G) — kuzeydeki park (K). Yeni yer S, en ucuz yeri günün başı.
const mekan = (id: string, lat: number): Mekan =>
  ({ id, trip_id: 't1', place_id: `p-${id}`, primary_type: null, lat, lng: 31.6, default_minutes: 60, added_by: null, note: null, created_at: '2026-12-01T00:00:00Z' }) as unknown as Mekan;
const GOL = mekan('gol', 40.66);
const PARK = mekan('park', 40.94);
const GUNEY = mekan('guney', 40.41);
const mekanIle = new Map([GOL, PARK, GUNEY].map((m) => [m.id, m]));
const durak = (id: string, gunId: string, m: Mekan, order_key: string, ek: Partial<Durak> = {}): Durak =>
  ({ id, trip_id: 't1', day_id: gunId, place_ref: m.id, order_key, minutes: 60, arrived_at: null, completed_at: null, skipped: false, ...ek }) as unknown as Durak;
const gun = (id: string, index: number): Gun => ({ id, index, date: null, start_time: null, end_time: null, order_manual: false }) as unknown as Gun;

// 4 günlük gezi, İstanbul saatiyle 2. gün bugün.
const seyahat = { start_date: '2026-12-09', end_date: '2026-12-12', tz: 'Europe/Istanbul' };
const an = new Date('2026-12-10T09:00:00Z');
const gunler = [gun('g1', 1), gun('g2', 2), gun('g3', 3), gun('g4', 4)];
// 2. ve 4. günde aynı rota: göl → park.
const duraklar = ['g2', 'g4'].flatMap((g) => [durak(`${g}-1`, g, GOL, 'a'), durak(`${g}-2`, g, PARK, 'b')]);

describe('#1339 KK1 yalnız bugün sona', () => {
  it('gezinin 2. günü bugünken 2. güne ekleme sona, 4. güne ekleme en ucuz yere', () => {
    const bugunIndex = kacinciGun(seyahat, an);
    expect(bugunIndex).toBe(2);
    const indeks = (g: Gun) => gunEklemeIndeksi({ gunDuraklari: duraklar.filter((d) => d.day_id === g.id), mekanIle, yeni: GUNEY, bugun: bugunIndex === g.index });
    expect(indeks(gunler[1])).toBeUndefined();
    expect(indeks(gunler[3])).toBe(0);
  });
  it('"Hangi güne?" önizlemesi aynı kural: bugün sona (bitiş daha geç), 4. gün başa', () => {
    const ortak = { seyahat: { day_start: '09:00:00' }, mekanIle, gunUclari: new Map(), yuruyus: () => null, gunler, duraklar, mekan: GUNEY };
    const secenek = (bugunIndex: number | null, id: string) => gunSecenekleri({ ...ortak, bugunIndex }).find((s) => s.gun.id === id)!;
    // Bugün 2. gün: 2. günde yer sona girer, 4. günde başa (4. gün gezi öncesindeki gibi).
    expect(secenek(2, 'g2').yeniBitisDk).toBeGreaterThan(secenek(2, 'g4').yeniBitisDk!);
    expect(secenek(2, 'g4').yeniBitisDk).toBe(secenek(null, 'g4').yeniBitisDk);
    expect(secenek(null, 'g2').yeniBitisDk).toBe(secenek(null, 'g4').yeniBitisDk);
  });
});

describe('#1339 KK2 hesaba giren durak yoksa sona', () => {
  it('yer listesi henüz yüklenmemiş: 0 değil undefined (yeni yer günün başlangıcı olmaz)', () => {
    const gunDuraklari = [durak('d1', 'g1', GOL, 'a'), durak('d2', 'g1', PARK, 'b')];
    expect(gunEklemeIndeksi({ gunDuraklari, mekanIle: new Map(), yeni: GUNEY })).toBeUndefined();
  });
  it('bütün duraklar atlanmış: sona', () => {
    const gunDuraklari = [durak('d1', 'g1', GOL, 'a', { skipped: true }), durak('d2', 'g1', PARK, 'b', { skipped: true })];
    expect(gunEklemeIndeksi({ gunDuraklari, mekanIle, yeni: GUNEY })).toBeUndefined();
  });
  it('boş gün değişmez (0); hesaba giren durak varken en ucuz yer', () => {
    expect(gunEklemeIndeksi({ gunDuraklari: [], mekanIle, yeni: GUNEY })).toBe(0);
    // Atlanan park · göl · park: hesaba giren durak var; güneydeki yer gölün önüne, günün başına (0).
    const gunDuraklari = [durak('d0', 'g1', PARK, 'a', { skipped: true }), durak('d1', 'g1', GOL, 'b'), durak('d2', 'g1', PARK, 'c')];
    expect(gunEklemeIndeksi({ gunDuraklari, mekanIle, yeni: GUNEY })).toBe(0);
  });
});
