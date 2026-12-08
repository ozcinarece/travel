// #1025 KK5: "rota yok" bayrağı yalnız yürüyüş isteğini kapatır; araba seçili bayraklı bacakta araba yolu yine alınır ve
// istemci bu bacağı (yürüme yolu yok, seconds -1) araba süresiyle gösterir.
import { describe, expect, it, jest } from '@jest/globals';

import type { Gun } from '@/lib/tipler';
import type { BacakKaynagi, TempoSonucu } from '@/schedule/tempo';

import { bilinenYurumeSn, seciciSecenekleri } from '../bacakSecimi';
import { programCizgileri } from '../haritaVerisi';
import { bacakKaynagi, type MatrisNoktasi, type RotaBacagi } from '../sorgular';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({}) }));

// rotaYok.ts bir Deno modülü (uygulamanın tsc denetimine girmesin diye) — tipi burada yazılıp çalışma anında yüklenir.
type Satir = {
  from_key: string;
  to_key: string;
  seconds: number;
  meters: number;
  mode: string | null;
  polyline: string | null;
  drive_seconds: number | null;
  drive_meters: number | null;
  drive_polyline: string | null;
  fetched_at: string;
  yol_fetched_at: string | null;
  rota_yok_at: string | null;
};
type Modul = {
  sorulacaklar: (ciftler: string[], satirlar: Satir[], simdi: number) => { bilinen: Map<string, Satir>; rotaYok: Set<string>; rotaYokSatirlari: Map<string, Satir>; sor: string[] };
  rotaYokArabaSorulacak: (satir: Pick<Satir, 'drive_polyline'> | undefined, arabaSecili: boolean) => boolean;
};
const { sorulacaklar, rotaYokArabaSorulacak } = jest.requireActual<Modul>('../../../../supabase/functions/_shared/rotaYok');

const simdi = Date.parse('2026-12-03T10:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();
const satir = (cift: string, alan: Partial<Satir>): Satir => {
  const [from_key, to_key] = cift.split('>');
  return { from_key, to_key, seconds: -1, meters: -1, mode: null, polyline: null, drive_seconds: null, drive_meters: null, drive_polyline: null, fetched_at: iso(simdi), yol_fetched_at: null, rota_yok_at: iso(simdi), ...alan };
};

describe('#1025 KK5: rotasız bacakta araba isteği (route-legs)', () => {
  it('rotasız bacakta araba seçiliyse araba istenir, yürüyüş istenmez', () => {
    const k = sorulacaklar(['A>B'], [satir('A>B', {})], simdi + 60_000);
    expect(k.sor).toEqual([]);
    expect([...k.rotaYok]).toEqual(['A>B']);
    expect(rotaYokArabaSorulacak(k.rotaYokSatirlari.get('A>B'), true)).toBe(true);
  });

  it('araba seçili değilse rotasız bacak için hiç istek yok', () => {
    const k = sorulacaklar(['A>B'], [satir('A>B', {})], simdi + 60_000);
    expect(k.sor).toEqual([]);
    expect(rotaYokArabaSorulacak(k.rotaYokSatirlari.get('A>B'), false)).toBe(false);
  });

  it('bayraklı satırda araba yolu varsa Google’a gidilmez (önbellekten döner)', () => {
    const k = sorulacaklar(['A>B'], [satir('A>B', { drive_seconds: 600, drive_meters: 4000, drive_polyline: 'araba' })], simdi + 60_000);
    const s = k.rotaYokSatirlari.get('A>B');
    expect(s?.drive_seconds).toBe(600);
    expect(rotaYokArabaSorulacak(s, true)).toBe(false);
  });

  it('gerçek yolu olan bacak rotasız sayılmaz (araba kararı her zamanki akışta)', () => {
    const k = sorulacaklar(['A>B'], [satir('A>B', { seconds: 300, meters: 400, polyline: 'yol', yol_fetched_at: iso(simdi), rota_yok_at: null })], simdi);
    expect(k.rotaYokSatirlari.size).toBe(0);
    expect([...k.bilinen.keys()]).toEqual(['A>B']);
  });
});

describe('#1025 KK5: istemci rotasız bacağı araba süresiyle gösterir', () => {
  const rotasiz: RotaBacagi = { from_key: 'A', to_key: 'B', seconds: -1, meters: -1, mode: 'WALK', polyline: '', drive_seconds: 540, drive_meters: 4200, drive_polyline: null };

  it('bacak kaynağı: araba süresi gerçek; -1 yürüme süresi hiç kullanılmaz', () => {
    const modlar = new Map([['A>B', 'araba' as const]]);
    const matrisli = bacakKaynagi(() => ({ sn: 1800, m: 2200 }), { 'A>B': rotasiz }, modlar);
    expect(matrisli('A', 'B')).toEqual({ sn: 1800, m: 2200, taksi: { sn: 540, m: 4200 }, secim: 'araba' });
    // Matris de yoksa (ör. ada–kara): araba seçiliyken zaman çizelgesi haritadaki gerçek araba süresini kullanır.
    const matrissiz = bacakKaynagi(() => null, { 'A>B': rotasiz }, modlar);
    expect(matrissiz('A', 'B')).toEqual({ sn: 540, m: 4200, taksi: { sn: 540, m: 4200 }, secim: 'araba', yuruBilinmez: true });
    // Araba seçili değilse -1 yürüme süresi kullanılmaz: bacak bilinmiyor (kestirim).
    expect(bacakKaynagi(() => null, { 'A>B': rotasiz }, new Map())('A', 'B')).toBeNull();
  });

  it('seçici: rotasız ve matrissiz bacakta araba seçiliyken yürüme seçeneği kestirim (~), araba süresi değil', () => {
    const c = bacakKaynagi(() => null, { 'A>B': rotasiz }, new Map([['A>B', 'araba' as const]]))('A', 'B');
    expect(bilinenYurumeSn(c)).toBeNull();
    const [yurume, araba] = seciciSecenekleri({ yurumeSn: bilinenYurumeSn(c), yurumeKestirimSn: 2280, arabaSn: 540, arabaKestirimSn: 600, arabaYukleniyor: false, etkin: 'taksi' });
    expect(yurume).toMatchObject({ mod: 'yurume', dk: 38, kestirim: true });
    expect(araba).toMatchObject({ mod: 'araba', dk: 9, kestirim: false, secili: true });
    // Matris varsa yürüme süresi gerçektir.
    const m = bacakKaynagi(() => ({ sn: 1800, m: 2200 }), { 'A>B': rotasiz }, new Map([['A>B', 'araba' as const]]))('A', 'B');
    expect(bilinenYurumeSn(m)).toBe(1800);
  });

  const A: MatrisNoktasi = { key: 'A', lat: 40.73, lng: 31.6 };
  const B: MatrisNoktasi = { key: 'B', lat: 40.735, lng: 31.61 };
  const gun = { id: 'g1', index: 1 } as unknown as Gun;
  const tempolar = new Map<string, TempoSonucu>([['g1', { sira: ['a', 'b'] } as unknown as TempoSonucu]]);
  const cizgi = (secim: 'yurume' | 'araba' | null) => {
    const bacak: BacakKaynagi = () => ({ yuruyusSn: 1500, taksiSn: null, kestirim: true, secim });
    return programCizgileri({ gunler: [gun], tempolar, seciliGunId: 'g1', seciliNoktalar: [A, B], rotalar: { 'A>B': rotasiz }, bacak, gecilenBacak: 0 })[0];
  };

  it('araba seçili rotasız bacakta hap gerçek araba süresi (tahmin işareti yok)', () => {
    const c = cizgi('araba');
    expect(c.arac).toBe(true);
    expect(c.etiket).toContain('9 dk');
    expect(c.etiket).not.toContain('~');
  });

  it('yürüme seçilirse -1 değil kestirim gösterilir (~)', () => {
    const c = cizgi('yurume');
    expect(c.arac).toBe(false);
    expect(c.etiket).toContain('~25 dk');
  });
});
