import { describe, expect, it } from '@jest/globals';

import { ACIK_HARITA_STILI, GEZI_HARITA_STILI, haritaStili } from '../haritaStili';

/** Bir kuralın stylers'ı (featureType + elementType ile). */
function kural(featureType: string | undefined, elementType?: string) {
  return ACIK_HARITA_STILI.find((k) => ('featureType' in k ? k.featureType : undefined) === featureType && ('elementType' in k ? k.elementType : undefined) === elementType)?.stylers;
}

describe('harita stili (#51, #53, #758 KK1)', () => {
  it('yalnız 6 haneli renk (Android 8 haneliyi #AARRGGBB okur)', () => {
    const renkler = ACIK_HARITA_STILI.flatMap((k) => k.stylers.map((s) => ('color' in s ? s.color : undefined))).filter((r): r is string => !!r);
    expect(renkler.length).toBeGreaterThan(0);
    for (const r of renkler) expect(r).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('bina blokları ve POI (işletme ikonları, etiketleri) kapalı', () => {
    expect(ACIK_HARITA_STILI).toContainEqual({ featureType: 'landscape.man_made', stylers: [{ visibility: 'off' }] });
    expect(ACIK_HARITA_STILI).toContainEqual({ featureType: 'poi', stylers: [{ visibility: 'off' }] });
    expect(ACIK_HARITA_STILI).toContainEqual({ elementType: 'labels.icon', stylers: [{ visibility: 'off' }] });
  });

  it('#758 KK1: kanvas notundaki renkler — zemin, su, yeşil alan, anayol dolgu + kenar', () => {
    expect(kural(undefined, 'geometry')).toEqual([{ color: '#eef0ea' }]);
    expect(kural('water', 'geometry')).toEqual([{ color: '#a9d2ea' }]);
    expect(kural('poi.park', 'geometry')).toEqual([{ visibility: 'on' }, { color: '#d3e6c8' }]);
    expect(kural('road.highway', 'geometry.fill')).toEqual([{ color: '#f7d88b' }]);
    expect(kural('road.highway', 'geometry.stroke')).toEqual([{ color: '#e2b65c' }]);
  });

  it('#758 KK1: yol kenarı, şehir ve semt adları açık', () => {
    expect(kural('road', 'geometry.stroke')).toContainEqual({ visibility: 'on' });
    expect(kural('administrative.locality', 'labels')).toEqual([{ visibility: 'on' }]);
    expect(kural('administrative.neighborhood', 'labels')).toEqual([{ visibility: 'on' }]);
    // Şehir adı kapatan eski kural (#53) kalmadı.
    expect(ACIK_HARITA_STILI).not.toContainEqual({ featureType: 'administrative.locality', elementType: 'labels', stylers: [{ visibility: 'off' }] });
  });
});

describe('#310 KK5: gezi günü stili', () => {
  /** Google stil kuralları sırayla uygulanır: aynı featureType + elementType için SON kural geçerli. */
  const son = (featureType: string, elementType: string) =>
    [...GEZI_HARITA_STILI].reverse().find((k) => ('featureType' in k ? k.featureType : undefined) === featureType && ('elementType' in k ? k.elementType : undefined) === elementType)?.stylers;

  it('ara sokak adları açık (açık stilde kapalı), ikonları kapalı', () => {
    expect(son('road.local', 'labels')).toEqual([{ visibility: 'on' }]);
    expect(son('road.local', 'labels.icon')).toEqual([{ visibility: 'off' }]);
    expect(kural('road.local', 'labels')).toEqual([{ visibility: 'off' }]);
  });

  it('semt ve yerleşim adları açık, POI kapalı kalır', () => {
    expect(son('administrative.locality', 'labels')).toEqual([{ visibility: 'on' }]);
    expect(son('administrative.neighborhood', 'labels')).toEqual([{ visibility: 'on' }]);
    expect(GEZI_HARITA_STILI).toContainEqual({ featureType: 'poi', stylers: [{ visibility: 'off' }] });
    expect(GEZI_HARITA_STILI.some((k) => 'featureType' in k && k.featureType?.startsWith('poi') && k.stylers.some((s) => 'visibility' in s && s.visibility === 'on') && k.featureType !== 'poi.park')).toBe(false);
  });

  it('etiket renkleri kanvastan, yalnız 6 haneli', () => {
    expect(son('road', 'labels.text.fill')).toEqual([{ color: '#5b6178' }]);
    expect(son('administrative.neighborhood', 'labels.text.fill')).toEqual([{ color: '#4a5274' }]);
    for (const k of GEZI_HARITA_STILI) for (const s of k.stylers) if ('color' in s) expect(s.color).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('stil seçimi: yalnız `gezi` gezi stilini verir', () => {
    expect(haritaStili('gezi')).toBe(GEZI_HARITA_STILI);
    expect(haritaStili('acik')).toBe(ACIK_HARITA_STILI);
    expect(haritaStili(undefined)).toBe(ACIK_HARITA_STILI);
  });
});
