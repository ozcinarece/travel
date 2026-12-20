import { describe, expect, it } from '@jest/globals';

import { ACIK_HARITA_STILI, GEZI_ACIK, GEZI_HARITA_STILI, googleYerleriAcik, HARITADAN_HARITA_STILI, haritadanKategoriStili, haritaStili, PLAN_HARITA_STILI, webMapId } from '../haritaStili';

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

  it('semt ve yerleşim adları açık; #1565 KK1: Google yerleri (poi) de açık', () => {
    expect(son('administrative.locality', 'labels')).toEqual([{ visibility: 'on' }]);
    expect(son('administrative.neighborhood', 'labels')).toEqual([{ visibility: 'on' }]);
    expect(son('poi', 'labels')).toEqual([{ visibility: 'on' }]);
    expect(son('poi', 'labels.icon')).toEqual([{ visibility: 'on' }]);
  });

  it('etiket renkleri kanvastan, yalnız 6 haneli', () => {
    expect(son('road', 'labels.text.fill')).toEqual([{ color: '#5b6178' }]);
    expect(son('administrative.neighborhood', 'labels.text.fill')).toEqual([{ color: '#4a5274' }]);
    for (const k of GEZI_HARITA_STILI) for (const s of k.stylers) if ('color' in s) expect(s.color).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('stil seçimi: yalnız `gezi` gezi stilini verir; #1565 `plan` plan stilini', () => {
    expect(haritaStili('gezi')).toBe(GEZI_HARITA_STILI);
    expect(haritaStili('plan')).toBe(PLAN_HARITA_STILI);
    expect(haritaStili('acik')).toBe(ACIK_HARITA_STILI);
    expect(haritaStili(undefined)).toBe(ACIK_HARITA_STILI);
  });
});

describe('#1020 KK1–KK2: Yer ekle ve sihirbaz haritasında Google\'ın bütün yerleri', () => {
  /** Aynı featureType + elementType için SON kural geçerli (Google kuralları sırayla uygular). */
  const son = (featureType: string, elementType?: string) =>
    [...HARITADAN_HARITA_STILI].reverse().find((k) => ('featureType' in k ? k.featureType : undefined) === featureType && ('elementType' in k ? k.elementType : undefined) === elementType)?.stylers;

  it('bütün `poi` katmanının etiketleri açık (yalnız gezilecek yer / ibadet / park değil): restoran, kafe, dükkân da görünür', () => {
    expect(son('poi', 'labels')).toEqual([{ visibility: 'on' }]);
    expect(son('poi', 'labels.icon')).toEqual([{ visibility: 'on' }]);
    // Açık stilin `poi` kapatma kuralı öncede; açma kuralı ondan SONRA (yoksa kapatma ezer).
    const kapat = HARITADAN_HARITA_STILI.findIndex((k) => 'featureType' in k && k.featureType === 'poi' && !('elementType' in k));
    const ac = HARITADAN_HARITA_STILI.findIndex((k) => 'featureType' in k && k.featureType === 'poi' && 'elementType' in k && k.elementType === 'labels');
    expect(kapat).toBeGreaterThanOrEqual(0);
    expect(ac).toBeGreaterThan(kapat);
  });

  it('#1565 KK1: Google yerleri kendi renklerinde — poi için ad rengi, gri ve doygunluk kuralı yok; genel etiket kuralları poi\'ye değmez', () => {
    for (const tur of ['poi', 'poi.park']) {
      expect(son(tur, 'labels.text.fill')).toBeUndefined();
      expect(HARITADAN_HARITA_STILI.some((k) => 'featureType' in k && k.featureType === tur && k.stylers.some((x) => 'saturation' in x))).toBe(false);
    }
    // Bütün etiketleri gri boyayan / ikonları kapatan genel (featureType'sız) kural kalmadı.
    expect(HARITADAN_HARITA_STILI.some((k) => !('featureType' in k && k.featureType) && 'elementType' in k && ['labels.icon', 'labels.text.fill'].includes(k.elementType as string))).toBe(false);
    for (const k of HARITADAN_HARITA_STILI) for (const s of k.stylers) if ('color' in s) expect(s.color).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('#1285 KK1: Google\'a yakın zemin — açık gri kara, beyaz yol + gri kenar, yeşil park, mavi su, sarı anayol (kanvas `Harita_v40_Genel`)', () => {
    expect(son('', 'geometry') ?? [...HARITADAN_HARITA_STILI].reverse().find((k) => !('featureType' in k) && 'elementType' in k && k.elementType === 'geometry')?.stylers).toEqual([{ color: '#f1f3f4' }]);
    expect(son('landscape.natural', 'geometry')).toEqual([{ color: '#f1f3f4' }]);
    expect(son('road', 'geometry.fill')).toEqual([{ color: '#ffffff' }]);
    expect(son('road', 'geometry.stroke')).toEqual([{ visibility: 'on' }, { color: '#dadce0' }]);
    expect(son('road.highway', 'geometry.fill')).toEqual([{ color: '#fde293' }]);
    expect(son('water', 'geometry')).toEqual([{ color: '#aadaff' }]);
    // Plan günü ve Gezi günü zemini değişmez.
    expect(ACIK_HARITA_STILI.find((k) => !('featureType' in k) && 'elementType' in k && k.elementType === 'geometry')?.stylers).toEqual([{ color: '#eef0ea' }]);
  });

  it('park yeşili (#1285: Google yeşili) ve sokak / semt adları açık stildekiyle aynı; işletme alanı geometrisi kapalı kalır', () => {
    expect(son('poi.park', 'geometry')).toEqual([{ visibility: 'on' }, { color: '#cde8c5' }]);
    expect([...HARITADAN_HARITA_STILI].reverse().find((k) => 'featureType' in k && k.featureType === 'road' && 'elementType' in k && k.elementType === 'labels.text.fill')?.stylers).toEqual([{ color: '#8a8f9c' }]);
    expect(son('administrative.neighborhood', 'labels')).toEqual([{ visibility: 'on' }]);
    expect(HARITADAN_HARITA_STILI.some((k) => 'featureType' in k && k.featureType === 'poi' && 'elementType' in k && k.elementType === 'geometry')).toBe(false);
  });

  it('#1565 KK1: Plan ve Gezi günü haritalarında da Google yerleri açık; açık stil (üst harita, paylaşım, otel seçimi) sade kalır', () => {
    expect(haritaStili('haritadan')).toBe(HARITADAN_HARITA_STILI);
    expect(haritaStili('gezi')).toBe(GEZI_HARITA_STILI);
    expect(haritaStili(undefined)).toBe(ACIK_HARITA_STILI);
    const acik = (stil: readonly { featureType?: string; stylers: object[] }[]) => stil.some((k) => k.featureType === 'poi' && k.stylers.some((x) => 'visibility' in x && x.visibility === 'on'));
    expect(acik(GEZI_HARITA_STILI)).toBe(true);
    expect(acik(PLAN_HARITA_STILI)).toBe(true);
    expect(acik(ACIK_HARITA_STILI)).toBe(false);
    for (const stil of ['gezi', 'plan', 'haritadan', 'haritadan:yemek'] as const) expect(googleYerleriAcik(stil)).toBe(true);
    for (const stil of [undefined, 'acik'] as const) expect(googleYerleriAcik(stil)).toBe(false);
  });

  it('#1565 KK3: kategori seçiliyken katman açık; o kategorinin türü adıyla, diğer türler adsız ve soluk', () => {
    const yemek = haritadanKategoriStili('yemek');
    expect(haritaStili('haritadan:yemek')).toEqual(yemek);
    const son2 = (tur: string, el: string) => [...yemek].reverse().find((k) => 'featureType' in k && k.featureType === tur && 'elementType' in k && k.elementType === el)?.stylers;
    expect(son2('poi', 'labels')).toEqual([{ visibility: 'on' }]);
    expect(son2('poi.business', 'labels.text')).toBeUndefined();
    expect(son2('poi.attraction', 'labels.text')).toEqual([{ visibility: 'off' }]);
    expect(son2('poi.park', 'labels.icon')).toEqual([{ saturation: -100 }, { lightness: 45 }]);
    expect(son2('poi.park', 'labels.text')).toEqual([{ visibility: 'off' }]);
    // Bilinmeyen kategori: soluklaştırma yok.
    expect(haritadanKategoriStili('yok')).toBe(HARITADAN_HARITA_STILI);
  });
});

describe('#1020 KK1 web mapId (Ürün değişiklik isteği 1)', () => {
  it('#1565: Google yerleri açık her harita (gezi, plan, haritadan, kategori) yerler mapId\'sini alır; tanımlı değilse GEZI_ACIK', () => {
    expect(GEZI_ACIK).toBe('GEZI_ACIK');
    expect(webMapId('haritadan', 'test-yerler')).toBe('test-yerler');
    expect(webMapId('haritadan', '')).toBe(GEZI_ACIK);
    expect(webMapId('haritadan', '   ')).toBe(GEZI_ACIK);
    for (const stil of ['gezi', 'plan', 'haritadan:yemek'] as const) expect(webMapId(stil, 'test-yerler')).toBe('test-yerler');
    for (const stil of [undefined, 'acik'] as const) expect(webMapId(stil, 'test-yerler')).toBe(GEZI_ACIK);
  });
});
