// #1321: route-legs'te yürüyüşü kesin 40 dk'yı aşan bacağın araba yolu yürüyüşün cevabı beklenmeden onunla aynı anda istenir
// (Plan gün haritası açılışında "hesaplanıyor…" bir Google turu kısalır). Karar kuş uçuşuyla: yürüme yolu kuş uçuşundan kısa
// olamaz; eşik 6 km/sa'lik hızlı yürüyüşte bile 40 dk'yı aşacak kadar büyük olmalı ki istek sayısı artmasın. Koordinatlar uydurmadır.
import { describe, expect, it, jest } from '@jest/globals';

type Konum = { lat: number; lng: number };
type Modul = {
  KESIN_ARABA_KUS_UCUSU_M: number;
  kusUcusuM: (a: Konum, b: Konum) => number;
  arabaKesin: (a: Konum, b: Konum) => boolean;
};
// rotaYok.ts bir Deno modülü (uygulamanın tsc denetimine girmesin diye) — tipi burada yazılıp çalışma anında yüklenir.
const { KESIN_ARABA_KUS_UCUSU_M, kusUcusuM, arabaKesin } = jest.requireActual<Modul>('../../../../supabase/functions/_shared/rotaYok');

/** route-legs `TAKSI_ESIGI_SN`: bu süreyi aşan yürüyüşün araba yolu da alınır. */
const TAKSI_ESIGI_SN = 40 * 60;
/** Hızlı yürüyüş (6 km/sa); Google'ın yürüyüş hızı bunun altında. */
const HIZLI_YURUYUS_MS = 6000 / 3600;

describe('#1321 araba yolu kesin gerekecek bacak (route-legs, yürüyüşle aynı anda)', () => {
  it('eşik: kuş uçuşu eşiği aşan bacağın yürüyüşü 6 km/sa\'te bile 40 dk\'nın üstünde (ek Google isteği yok)', () => {
    expect(KESIN_ARABA_KUS_UCUSU_M / HIZLI_YURUYUS_MS).toBeGreaterThan(TAKSI_ESIGI_SN);
  });

  it('kuş uçuşu (haversine): 0,1° enlem ≈ 11,1 km; aynı nokta 0', () => {
    expect(kusUcusuM({ lat: 40.7, lng: 31.6 }, { lat: 40.8, lng: 31.6 })).toBeCloseTo(11_119, -1);
    expect(kusUcusuM({ lat: 40.7, lng: 31.6 }, { lat: 40.7, lng: 31.6 })).toBe(0);
  });

  it('şehir dışı bacak (~15 km) araba kesin; şehir içi (~1 km) ve eşiğin altı değil', () => {
    expect(arabaKesin({ lat: 40.735, lng: 31.6 }, { lat: 40.61, lng: 31.71 })).toBe(true);
    expect(arabaKesin({ lat: 40.735, lng: 31.6 }, { lat: 40.744, lng: 31.6 })).toBe(false);
    // ~4,4 km: yürüyüş 40 dk'yı aşabilir ama kesin değil — araba yolu eskisi gibi yürüyüşün cevabından sonra.
    expect(arabaKesin({ lat: 40.7, lng: 31.6 }, { lat: 40.74, lng: 31.6 })).toBe(false);
  });
});
