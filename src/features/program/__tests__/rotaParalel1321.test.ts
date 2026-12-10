// #1321: route-legs'te yürüyüşü kesin 40 dk'yı aşan bacağın araba yolu yürüyüşün cevabı beklenmeden onunla aynı anda istenir
// (Plan gün haritası açılışında "hesaplanıyor…" bir Google turu kısalır). Karar kuş uçuşuyla: yürüme yolu kuş uçuşundan kısa
// olamaz; eşik 6 km/sa'lik hızlı yürüyüşte bile 40 dk'yı aşacak kadar büyük olmalı ki istek sayısı artmasın. İstek planı
// (`rotaIstekPlani`, `arabaHemenMi`) saf yardımcıda: hangi istek önceden, hangisi ayrı sayılır. Koordinatlar uydurmadır.
import { describe, expect, it, jest } from '@jest/globals';

type Konum = { lat: number; lng: number };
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
type Plan = { onceden: number; kesinAraba: string[]; onceSayildi: (cift: string) => boolean };
type Modul = {
  KESIN_ARABA_KUS_UCUSU_M: number;
  TAKSI_ESIGI_SN: number;
  kusUcusuM: (a: Konum, b: Konum) => number;
  arabaKesin: (a: Konum, b: Konum) => boolean;
  rotaIstekPlani: (
    bacaklar: { cift: string; from: Konum; to: Konum }[],
    o: { bilinen: Map<string, Satir>; rotaYokSatirlari: Map<string, Satir>; arabaSecili: Set<string>; aracIstendi: boolean },
  ) => Plan;
  arabaHemenMi: (plan: Plan, cift: string, paralel: boolean) => boolean;
};
// rotaYok.ts bir Deno modülü (uygulamanın tsc denetimine girmesin diye) — tipi burada yazılıp çalışma anında yüklenir.
const { KESIN_ARABA_KUS_UCUSU_M, TAKSI_ESIGI_SN, kusUcusuM, arabaKesin, rotaIstekPlani, arabaHemenMi } = jest.requireActual<Modul>(
  '../../../../supabase/functions/_shared/rotaYok',
);

/** Hızlı yürüyüş (6 km/sa); Google'ın yürüyüş hızı bunun altında. */
const HIZLI_YURUYUS_MS = 6000 / 3600;

const OTEL = { lat: 40.735, lng: 31.6 };
const YAKIN = { lat: 40.744, lng: 31.6 }; // ~1 km
const UZAK = { lat: 40.61, lng: 31.71 }; // ~17 km
const satir = (cift: string, alan: Partial<Satir>): Satir => {
  const [from_key, to_key] = cift.split('>');
  return { from_key, to_key, seconds: 600, meters: 800, mode: 'WALK', polyline: 'p', drive_seconds: null, drive_meters: null, drive_polyline: null, fetched_at: '', yol_fetched_at: '', rota_yok_at: null, ...alan };
};
const bos = { bilinen: new Map<string, Satir>(), rotaYokSatirlari: new Map<string, Satir>(), arabaSecili: new Set<string>(), aracIstendi: false };

describe('#1321 araba yolu kesin gerekecek bacak (route-legs, yürüyüşle aynı anda)', () => {
  it('eşik: kuş uçuşu eşiği aşan bacağın yürüyüşü 6 km/sa\'te bile 40 dk\'nın üstünde (ek Google isteği yok)', () => {
    expect(TAKSI_ESIGI_SN).toBe(40 * 60);
    expect(KESIN_ARABA_KUS_UCUSU_M / HIZLI_YURUYUS_MS).toBeGreaterThan(TAKSI_ESIGI_SN);
  });

  it('kuş uçuşu (haversine): 0,1° enlem ≈ 11,1 km; aynı nokta 0', () => {
    expect(kusUcusuM({ lat: 40.7, lng: 31.6 }, { lat: 40.8, lng: 31.6 })).toBeCloseTo(11_119, -1);
    expect(kusUcusuM({ lat: 40.7, lng: 31.6 }, { lat: 40.7, lng: 31.6 })).toBe(0);
  });

  it('şehir dışı bacak araba kesin; şehir içi (~1 km) ve eşiğin altı (~4,4 km) değil', () => {
    expect(arabaKesin(OTEL, UZAK)).toBe(true);
    expect(arabaKesin(OTEL, YAKIN)).toBe(false);
    expect(arabaKesin({ lat: 40.7, lng: 31.6 }, { lat: 40.74, lng: 31.6 })).toBe(false);
  });
});

describe('#1321 route-legs istek planı (rotaIstekPlani · arabaHemenMi)', () => {
  it('bilinmeyen uzak bacak: yürüyüş önceden 1, araba ayrı sayılır (kesinAraba) ve sığarsa yürüyüşle aynı anda; toplam eskisiyle aynı (2)', () => {
    const plan = rotaIstekPlani([{ cift: 'A>B', from: OTEL, to: UZAK }], bos);
    expect(plan.onceden).toBe(1);
    expect(plan.kesinAraba).toEqual(['A>B']);
    expect(plan.onceden + plan.kesinAraba.length).toBe(2);
    expect(arabaHemenMi(plan, 'A>B', true)).toBe(true);
    // Ayrı sayım sığmadı: eskisi gibi yürüyüşten sonra (tek tek sayılır).
    expect(arabaHemenMi(plan, 'A>B', false)).toBe(false);
  });

  it('bilinmeyen yakın bacak: yalnız yürüyüş; araba aynı anda istenmez', () => {
    const plan = rotaIstekPlani([{ cift: 'A>C', from: OTEL, to: YAKIN }], bos);
    expect(plan).toMatchObject({ onceden: 1, kesinAraba: [] });
    expect(arabaHemenMi(plan, 'A>C', true)).toBe(false);
  });

  it('araba istendi ya da seçili: önceden 1 + 1, kesinAraba\'ya ayrıca girmez (iki kez sayılmaz), aynı anda istenir', () => {
    for (const o of [{ ...bos, aracIstendi: true }, { ...bos, arabaSecili: new Set(['A>B']) }]) {
      const plan = rotaIstekPlani([{ cift: 'A>B', from: OTEL, to: UZAK }], o);
      expect(plan).toMatchObject({ onceden: 2, kesinAraba: [] });
      expect(arabaHemenMi(plan, 'A>B', false)).toBe(true);
    }
  });

  it('önbellekte bilinen bacak: yürüyüş yok; 40 dk üstü ve araba yolu yoksa 1, varsa 0; kesinAraba\'ya girmez', () => {
    const uzun = rotaIstekPlani([{ cift: 'A>B', from: OTEL, to: UZAK }], { ...bos, bilinen: new Map([['A>B', satir('A>B', { seconds: 3 * 3600 })]]) });
    expect(uzun).toMatchObject({ onceden: 1, kesinAraba: [] });
    const arabali = rotaIstekPlani([{ cift: 'A>B', from: OTEL, to: UZAK }], { ...bos, bilinen: new Map([['A>B', satir('A>B', { seconds: 3 * 3600, drive_polyline: 'd' })]]) });
    expect(arabali).toMatchObject({ onceden: 0, kesinAraba: [] });
  });

  it('rota yok bacak: yalnız araba seçili ve yolu önbellekte yoksa 1; kesinAraba\'ya girmez', () => {
    const rotaYok = new Map([['A>B', satir('A>B', { polyline: null, rota_yok_at: 'x' })]]);
    expect(rotaIstekPlani([{ cift: 'A>B', from: OTEL, to: UZAK }], { ...bos, rotaYokSatirlari: rotaYok })).toMatchObject({ onceden: 0, kesinAraba: [] });
    expect(rotaIstekPlani([{ cift: 'A>B', from: OTEL, to: UZAK }], { ...bos, rotaYokSatirlari: rotaYok, arabaSecili: new Set(['A>B']) })).toMatchObject({ onceden: 1, kesinAraba: [] });
  });
});
