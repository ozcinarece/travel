// #312 KK2: Plan haritasında gün değişince yalnız görünümü değişen işaretçiler yeniden kurulur. Seçili gün 1'den 2'ye geçince
// 1. ve 2. günün durakları (numaralı ↔ soluk nokta) değişir; 3. günün soluk noktaları ve oteli aynı kalır: anahtarları ve pin
// değerleri aynıdır, harita onlara dokunmaz (`isaretciPlani` anahtarı, `pinAyni` memo karşılaştırması).
import { describe, expect, it, jest } from '@jest/globals';

import { gizliEtiketler } from '@/components/harita/geo';
import { isaretciPlani, pinAyni, planFarki } from '@/components/harita/isaretciler';
import type { HaritaPini } from '@/components/harita/tipler';
import type { GunUcNoktalari } from '@/features/konaklama/plan';

import { programPinleri } from '../haritaVerisi';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/oturum', () => ({ useOturum: () => ({}) }));

const merkez = { lat: 40.74, lng: 31.6 };
const bolge = { merkez, yaricapM: 3000, latDelta: 0.06, lngDelta: 0.03, zoom: 14 };
const ekran = { genislik: 400, yukseklik: 800 };

// Üç gün, her gün iki durak; birbirinden uzak (etiket çakışması gün değişiminden etkilenmesin).
const gunNo = [1, 2, 3];
const mekanlar = gunNo.flatMap((g) => [0, 1].map((i) => ({ id: `m${g}${i}`, place_id: `p${g}${i}`, lat: merkez.lat - 0.02 + g * 0.01, lng: merkez.lng - 0.01 + i * 0.02, primary_type: null }))) as never;
const duraklar = gunNo.flatMap((g) => [0, 1].map((i) => ({ id: `d${g}${i}`, day_id: `g${g}`, place_ref: `m${g}${i}` }))) as never;
const gunler = gunNo.map((g) => ({ id: `g${g}`, index: g })) as never;
const tempolar = new Map(gunNo.map((g) => [`g${g}`, { sira: [`m${g}0`, `m${g}1`] }])) as never;
// 3. günün oteli (yalnız o günün başlangıç / bitişi).
const otel = { key: 'otel-3', lat: merkez.lat + 0.025, lng: merkez.lng };
const gunUclari = new Map<string, GunUcNoktalari>([['g3', { baslangic: otel, bitis: otel } as unknown as GunUcNoktalari]]);

function pinler(seciliGunId: string): HaritaPini[] {
  return programPinleri({ gunUclari, mekanlar, duraklar, gunler, tempolar, adlar: undefined, seciliGunId, seciliMekanId: null, tamamlananMekanIds: new Set(), konum: null });
}
const planla = (p: HaritaPini[]) => isaretciPlani(p, gizliEtiketler(p, bolge, ekran), bolge.zoom, true);

describe('#312 KK2: gün değişince yalnız değişen işaretçiler', () => {
  const gun1 = pinler('g1');
  const gun2 = pinler('g2');
  const p1 = planla(gun1);
  const p2 = planla(gun2);
  const anahtar = (plan: typeof p1, id: string) => plan.filter((i) => i.pin.id === id).map((i) => i.anahtar);

  it('1. ve 2. günün durakları yeniden kurulur (numaralı ↔ soluk nokta)', () => {
    for (const id of ['m:m10', 'm:m11', 'm:m20', 'm:m21']) expect(anahtar(p2, id)).not.toEqual(anahtar(p1, id));
  });

  it('3. günün noktaları ve oteli: anahtar ve pin değeri aynı (işaretçi yeniden kurulmaz, yeniden çizilmez)', () => {
    for (const id of ['m:m30', 'm:m31', 'otel:otel-3']) {
      expect(anahtar(p2, id).length).toBeGreaterThan(0);
      expect(anahtar(p2, id)).toEqual(anahtar(p1, id));
      expect(pinAyni(gun1.find((p) => p.id === id)!, gun2.find((p) => p.id === id)!)).toBe(true);
    }
  });

  it('değişen yuva sayısı yalnız iki günün durakları kadar', () => {
    const degisen = new Set([...p1, ...p2].filter((i) => !p1.some((x) => x.anahtar === i.anahtar) || !p2.some((x) => x.anahtar === i.anahtar)).map((i) => i.pin.id));
    expect([...degisen].sort()).toEqual(['m:m10', 'm:m11', 'm:m20', 'm:m21']);
    expect(planFarki(p1, p2)).toBe(4);
  });
});
