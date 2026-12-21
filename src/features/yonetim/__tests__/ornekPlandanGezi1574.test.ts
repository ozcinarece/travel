import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { OrnekGeziHatasi, ornekPlandanGezi } from '@/features/yonetim/ilGeziSorgulari';
import type { OrnekPlan } from '@/features/yonetim/ornekPlan';

// #1574 B4b: örnek plandan taslak gezi — yazılanlar, gün eşlemesi ve hata olunca geri alma.
type Cagri = { tablo: string; islem: string; deger?: unknown; eq?: unknown[] };
let cagrilar: Cagri[] = [];
let hatali: string | null = null;
let silmeHatali = false;
const yerler = [
  { id: 'o1', ad: ' Nemrut Krater Gölü ', place_id: null, primary_type: 'natural_feature', osm: 'way/1', lat: 38.6, lng: 42.2, konum_kaynagi: 'osm', google_fetched_at: null },
  { id: 'o2', ad: 'Bitlis Müzesi', place_id: 'ChIJ2', primary_type: 'museum', osm: null, lat: 38.4, lng: 42.1, konum_kaynagi: 'google_30g', google_fetched_at: '2026-12-10T00:00:00Z' },
  { id: 'o3', ad: 'Konumsuz', place_id: null, primary_type: null, osm: null, lat: null, lng: null, konum_kaynagi: null, google_fetched_at: null },
];

function mockZincir(tablo: string) {
  const c: Cagri = { tablo, islem: 'select' };
  const z: Record<string, unknown> = {};
  const ekle = (islem: string) => (deger?: unknown) => {
    c.islem = islem;
    c.deger = deger;
    cagrilar.push(c);
    return z;
  };
  z.select = (s: string) => {
    if (!cagrilar.includes(c)) {
      c.deger = s;
      cagrilar.push(c);
    }
    return z;
  };
  z.insert = ekle('insert');
  z.delete = ekle('delete');
  z.in = () => z;
  z.eq = (...a: unknown[]) => {
    c.eq = a;
    return z;
  };
  z.single = () => z;
  z.then = (coz: (v: unknown) => unknown) => {
    if (c.islem === 'delete') return coz({ data: null, error: silmeHatali ? { message: 'ağ' } : null });
    if (hatali === tablo && c.islem === 'insert') return coz({ data: null, error: { message: 'düştü' } });
    if (tablo === 'il_oneriler') return coz({ data: yerler, error: null });
    if (tablo === 'geziler') return coz({ data: { id: 'g1' }, error: null });
    if (tablo === 'gezi_gunleri') return coz({ data: (c.deger as { sira: number }[]).map((g) => ({ id: `gun${g.sira}`, sira: g.sira })), error: null });
    return coz({ data: null, error: null });
  };
  return z;
}
jest.mock('@/lib/supabase', () => ({ supabase: { from: (t: string) => mockZincir(t) } }));

const plan: OrnekPlan = {
  gunler: [{ yerler: [{ id: 'o1', ad: '' }, { id: 'o3', ad: '' }] }, { yerler: [{ id: 'o2', ad: '' }] }, { yerler: [] }],
  sigmayan: 0,
};
const simdi = new Date('2026-12-21T12:00:00Z');

beforeEach(() => {
  cagrilar = [];
  hatali = null;
  silmeHatali = false;
});

describe('#1574 B4b ornekPlandanGezi', () => {
  it('taslak gezi, plan kadar gün ve konumlu duraklar; konum kaynağı ve damga yerden', async () => {
    const sonuc = await ornekPlandanGezi({ sehirId: 's1', yazar: 'Ece', baslik: 'Bitlis örnek planı', plan, simdi });
    expect(sonuc).toEqual({ id: 'g1', durak: 2, konumsuz: 1 });
    const gezi = cagrilar.find((c) => c.tablo === 'geziler' && c.islem === 'insert')!.deger as Record<string, unknown>;
    expect(gezi).toMatchObject({ sehir_id: 's1', baslik: 'Bitlis örnek planı', yazar_ad: 'Ece', yayin: false });
    expect(gezi.slug).toMatch(/^bitlis-ornek-plani-[a-z0-9]{1,4}$/);
    expect(cagrilar.find((c) => c.tablo === 'gezi_gunleri')!.deger).toEqual([
      { gezi_id: 'g1', sira: 1 },
      { gezi_id: 'g1', sira: 2 },
      { gezi_id: 'g1', sira: 3 },
    ]);
    const duraklar = cagrilar.find((c) => c.tablo === 'gezi_duraklari')!.deger as Record<string, unknown>[];
    expect(duraklar).toEqual([
      expect.objectContaining({ gezi_gun_id: 'gun1', sira: 1, ad: 'Nemrut Krater Gölü', place_id: null, konum_kaynagi: 'osm', osm_id: 'way/1' }),
      expect.objectContaining({ gezi_gun_id: 'gun2', sira: 1, place_id: 'ChIJ2', konum_kaynagi: 'google_30g', google_fetched_at: '2026-12-10T00:00:00Z' }),
    ]);
    for (const d of duraklar) expect(d.sure_dk).toEqual(expect.any(Number));
    expect(duraklar.every((d) => (d.sure_dk as number) >= 15 && (d.sure_dk as number) <= 480)).toBe(true);
    expect(cagrilar.some((c) => c.islem === 'delete')).toBe(false);
  });

  it('hiçbir yer durak olamıyorsa gezi açılmaz', async () => {
    const sonuc = await ornekPlandanGezi({ sehirId: 's1', yazar: null, baslik: 'B', plan: { gunler: [{ yerler: [{ id: 'o3', ad: '' }] }], sigmayan: 0 }, simdi });
    expect(sonuc).toEqual({ id: null, durak: 0, konumsuz: 1 });
    expect(cagrilar.some((c) => c.islem === 'insert')).toBe(false);
  });

  it('durak yazımı düşerse yeni gezi geri silinir', async () => {
    hatali = 'gezi_duraklari';
    await expect(ornekPlandanGezi({ sehirId: 's1', yazar: null, baslik: 'B', plan, simdi })).rejects.toMatchObject({ taslakKalmisOlabilir: false });
    expect(cagrilar.find((c) => c.islem === 'delete')).toMatchObject({ tablo: 'geziler', eq: ['id', 'g1'] });
  });

  it('geri alma da düşerse "taslak kalmış olabilir" denir', async () => {
    hatali = 'gezi_gunleri';
    silmeHatali = true;
    const e = await ornekPlandanGezi({ sehirId: 's1', yazar: null, baslik: 'B', plan, simdi }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(OrnekGeziHatasi);
    expect((e as OrnekGeziHatasi).taslakKalmisOlabilir).toBe(true);
  });
});
