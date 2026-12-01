// #329 (kanvas 24b): konumu güncellenemeyen durak — bacak süresi yok (KK3), sıralama (KK5), konum hali (KK1 · KK6),
// elle varış (KK4), harita bacağı (KK3).
import { describe, expect, it, jest } from '@jest/globals';

import { elleBuradaId } from '@/features/konum/elleVaris';
import { GECILEN_RENK, programCizgileri } from '@/features/program/haritaVerisi';
import { bacakListesi, type MatrisNoktasi } from '@/features/program/sorgular';
import { planSatirlari } from '@/features/plan/planListesi';
import { konumsuzHal } from '@/lib/konum';
import type { Durak, Gun, Mekan } from '@/lib/tipler';

import { programHesapla, type ProgramDuragi } from '../program';
import { konumsuzSabitSira, varsayilanSira } from '../siralama';
import type { TempoSonucu } from '../tempo';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const otel = { lat: 41.9, lng: 12.5 };
const d = (id: string, ek: Partial<ProgramDuragi> = {}): ProgramDuragi => ({
  id,
  key: id,
  konum: { lat: 41.9 + Number(id.slice(1)) * 0.005, lng: 12.5 },
  dakika: 60,
  tamamlandiDk: null,
  skipped: false,
  ...ek,
});
// Her bacak 10 dk, 800 m.
const sabit = () => ({ sn: 600, m: 800 });

describe('#329 KK3 · bacak: konumsuz durağın ardı', () => {
  it('ardındaki bacak bilinmiyor; geliş saati önceki konumlu duraktan hesaplanmaz', () => {
    const sorulan: string[] = [];
    const kaynak = (a: string, b: string) => {
      sorulan.push(`${a}>${b}`);
      return sabit();
    };
    const p = programHesapla({ baslangic: '09:00', duraklar: [d('d1'), d('d2', { konum: null }), d('d3'), d('d4')], otel: null, yuruyus: kaynak, simdiDk: null });
    // d1→d3 sorulmaz (yol bilinmiyor); d3→d4 normal.
    expect(sorulan).toEqual(['d3>d4']);
    const [s1, s2, s3, s4] = p.satirlar;
    expect(s1.varisDk).toBe(540);
    expect(s2.yuruyus).toBeNull();
    expect(s2.yolBilinmiyor).toBeUndefined();
    expect(s2.varisDk).toBe(600);
    // d3: konumsuz d2'nin ayrılışında (11:00), bacak eklenmez.
    expect(s3.yuruyus).toBeNull();
    expect(s3.yolBilinmiyor).toBe(true);
    expect(s3.varisDk).toBe(660);
    expect(s4.yolBilinmiyor).toBeUndefined();
    expect(s4.varisDk).toBe(660 + 60 + 10);
  });

  it('atlanan durak zinciri bozmaz; son durak konumsuzsa otele dönüş hesaplanmaz', () => {
    const p = programHesapla({ baslangic: '09:00', duraklar: [d('d1'), d('d2', { konum: null }), d('d3', { skipped: true }), d('d4')], otel, yuruyus: sabit, simdiDk: null });
    expect(p.satirlar[3].yolBilinmiyor).toBe(true);
    const son = programHesapla({ baslangic: '09:00', duraklar: [d('d1'), d('d2', { konum: null })], otel, yuruyus: sabit, simdiDk: null });
    expect(son.oteleDonus).toBeNull();
  });

  it('plan satırı bayrağı taşır (atlananda yok)', () => {
    const p = programHesapla({ baslangic: '09:00', duraklar: [d('d1', { konum: null }), d('d2')], otel: null, yuruyus: sabit, simdiDk: null });
    const durak = (id: string) => ({ id, place_ref: `m${id}`, skipped: false }) as Durak;
    const mekan = (id: string) => ({ id: `m${id}`, place_id: id, primary_type: null, lat: null, lng: null }) as unknown as Mekan;
    const satirlar = planSatirlari([durak('d1'), durak('d2')], new Map([['md1', mekan('d1')], ['md2', mekan('d2')]]), p.satirlar);
    expect(satirlar.map((s) => s.yolBilinmiyor)).toEqual([false, true]);
  });

  it('harita: konumsuzu atlayan bacak rota istemez, kesik gri çizgi, hap yok', () => {
    const n: MatrisNoktasi[] = [
      { key: 'stay:1', lat: 41.9, lng: 12.5 },
      { key: 'a', lat: 41.91, lng: 12.5 },
      { key: 'c', lat: 41.92, lng: 12.5, kopuk: true },
      { key: 'd', lat: 41.93, lng: 12.5 },
    ];
    // İstek listesi: kopuk bacak yok; noktalarda yalnız anahtar ve koordinat (sunucuya fazladan alan gitmez).
    expect(bacakListesi(n).map((b) => `${b.from.key}>${b.to.key}`)).toEqual(['stay:1>a', 'c>d']);
    expect(bacakListesi(n)[1].from).toEqual({ key: 'c', lat: 41.92, lng: 12.5 });
    expect(bacakListesi(n, true).map((b) => !!b.kopuk)).toEqual([false, true, false]);
    const gun = { id: 'g', index: 1 } as Gun;
    const tempolar = new Map([['g', { sira: ['x'] } as unknown as TempoSonucu]]);
    const cizgiler = programCizgileri({
      gunler: [gun],
      tempolar,
      seciliGunId: 'g',
      seciliNoktalar: n,
      rotalar: {},
      bacak: () => ({ yuruyusSn: 600, taksiSn: null, kestirim: true }),
      gecilenBacak: 0,
    });
    expect(cizgiler).toHaveLength(3);
    const kopuk = cizgiler[1];
    expect(kopuk.id).toBe('rota:g:a>c');
    expect(kopuk).toMatchObject({ kesik: true, ince: true, renk: GECILEN_RENK });
    expect(kopuk.etiket).toBeUndefined();
    expect(cizgiler[2].etiket).toBeDefined();
  });
});

describe('#329 KK5 · otomatik sıralama', () => {
  it('konumsuz yerinde kalır, konumlular aralarında sıralanır', () => {
    // Konumlular 0, 2, 3 (alt indeks 0, 1, 2); sıralama tersine çevirsin.
    expect(konumsuzSabitSira([true, false, true, true], (n) => Array.from({ length: n }, (_, i) => n - 1 - i))).toEqual([3, 1, 2, 0]);
    expect(konumsuzSabitSira([false, true, true], () => [1, 0])).toEqual([0, 2, 1]);
    expect(konumsuzSabitSira([true, true], () => [0, 1])).toEqual([0, 1]);
  });

  it('gerçek sıralayıcıyla: konumsuz ortadaki yerini korur', () => {
    // Doğrusal noktalar: 0 → 10 → 5 km; konumsuz 1. sırada. Konumlular en yakın komşu: 0, 5, 10.
    const x = [0, 10, 5];
    const sira = konumsuzSabitSira([true, false, true, true], (n) => varsayilanSira(n, (a, b) => Math.abs(x[a] - x[b]), false));
    expect(sira).toEqual([0, 1, 3, 2]);
  });
});

describe('#329 KK1 · KK6 · konum hali', () => {
  const m = (ek: object) => ({ lat: null, lng: null, google_fetched_at: '2026-10-01T00:00:00Z', ...ek });
  it('koordinat varsa null; yoksa güncellenemedi; 404 damgadan sonraysa bulunamadı', () => {
    expect(konumsuzHal({ lat: 41, lng: 29, google_fetched_at: '2026-10-01T00:00:00Z' })).toBeNull();
    expect(konumsuzHal(m({}))).toBe('guncellenemedi');
    expect(konumsuzHal(m({ konum_bulunamadi: '2026-11-05T00:00:00Z' }))).toBe('bulunamadi');
    // 404'ten sonra yeniden eklendi: iş yine dener.
    expect(konumsuzHal(m({ google_fetched_at: '2026-11-06T00:00:00Z', konum_bulunamadi: '2026-11-05T00:00:00Z' }))).toBe('guncellenemedi');
  });
});

describe('#329 KK4 · Buradayım ile elle varış', () => {
  const an = new Date('2026-12-01T09:00:00Z');
  const mekanIle = new Map([
    ['konumsuz', { lat: null, lng: null }],
    ['konumlu', { lat: 41, lng: 29 }],
  ]);
  const durak = (id: string, ek: Partial<Durak>) =>
    ({ id, place_ref: 'konumsuz', arrived_at: '2026-12-01T08:30:00Z', arrived_by: 'ben', completed_at: null, skipped: false, ...ek }) as Durak;
  it('bugün benim işaretlediğim, gezilmemiş konumsuz durak', () => {
    const p = { mekanIle, benId: 'ben', an, tz: 'Europe/Istanbul' };
    expect(elleBuradaId({ ...p, gunDurak: [durak('a', {})] })).toBe('a');
    expect(elleBuradaId({ ...p, gunDurak: [durak('a', { arrived_by: 'o' })] })).toBeNull();
    expect(elleBuradaId({ ...p, gunDurak: [durak('a', { completed_at: '2026-12-01T08:45:00Z' })] })).toBeNull();
    expect(elleBuradaId({ ...p, gunDurak: [durak('a', { place_ref: 'konumlu' })] })).toBeNull();
    expect(elleBuradaId({ ...p, gunDurak: [durak('a', { arrived_at: '2026-11-30T08:30:00Z' })] })).toBeNull();
    expect(elleBuradaId({ ...p, gunDurak: [durak('a', {}), durak('b', { arrived_at: '2026-12-01T08:50:00Z' })] })).toBe('b');
    expect(elleBuradaId({ ...p, benId: null, gunDurak: [durak('a', {})] })).toBeNull();
  });
});
