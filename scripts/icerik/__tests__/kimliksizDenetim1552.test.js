// #1552: #1536 ile gelen kimliksiz (OSM'li) durak denetim raporunda da sayılır.
// KK1: gün süresine girer, bacak OSM konumundan; konum yoksa uyarı, bacak yok. KK2: aynı `osm` "aynı mekan" uyarısı alır.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { gunleriDenetle, planDenetle, yurumeDk } from '../dogrula.mjs';

const KOK = path.join(__dirname, '../../../icerik');
const gercekPlan = () => JSON.parse(readFileSync(path.join(KOK, 'geziler/yedigoller-ve-mengen.json'), 'utf8'));

const A = { lat: 40.7, lng: 31.6 };
const B = { lat: 40.705, lng: 31.605 };
const C = { lat: 40.71, lng: 31.61 };
const OSM = 'node/42';

/** Tek gün: Google'lı A → kimliksiz (OSM) → Google'lı C. Süreler varsayılan (45) olsun ki süre uyarısı karışmasın. */
const plan = (orta = {}) => ({
  gunler: [
    {
      baslik: 'Gün',
      duraklar: [
        { place_id: 'ChIJa', ad: 'A', sure_dk: 45, kapali_gunler: [] },
        { place_id: null, osm: OSM, ad: 'Kuş', sure_dk: 60, kapali_gunler: [], ...orta },
        { place_id: 'ChIJc', ad: 'C', sure_dk: 45, kapali_gunler: [] },
      ],
    },
  ],
});
const detaylar = new Map([
  ['ChIJa', { ...A, primary_type: 'museum' }],
  ['ChIJc', { ...C, primary_type: 'museum' }],
]);

describe('#1552 KK1 · kimliksiz durak gün süresine girer', () => {
  it('süre 45 + 60 + 45; yürüme iki bacak OSM konumu üzerinden', () => {
    const { gunler, uyarilar } = gunleriDenetle(plan(), detaylar, { osmKonumlari: new Map([[OSM, B]]) });
    expect(gunler[0].sure).toBe(150);
    expect(gunler[0].yurume).toBe(yurumeDk(A, B) + yurumeDk(B, C));
    expect(uyarilar.filter((u) => u.startsWith('g1.d2:'))).toEqual([]);
  });

  it('gelis: "arac" kimliksiz durakta araç bacağı sayılır', () => {
    const { gunler } = gunleriDenetle(plan({ gelis: 'arac' }), detaylar, { osmKonumlari: new Map([[OSM, B]]) });
    expect(gunler[0].arac).toBeGreaterThan(0);
    expect(gunler[0].yurume).toBe(yurumeDk(B, C));
  });

  it('kapalı gün kimliksiz durakta da uyarılır', () => {
    const p = plan({ kapali_gunler: ['cumartesi'] });
    expect(gunleriDenetle(p, detaylar, { osmKonumlari: new Map([[OSM, B]]) }).uyarilar).toContain('g1.d2: cumartesi günü kapalı');
  });

  it('OSM konumu yoksa: süre yine girer, uyarı yazılır, iki bacak da hesaplanmaz', () => {
    const { gunler, uyarilar } = gunleriDenetle(plan(), detaylar);
    expect(gunler[0].sure).toBe(150);
    expect(gunler[0].yurume).toBe(0);
    expect(uyarilar).toContain(`g1.d2: kimliksiz durağın OSM konumu okunamadı (${OSM}); bu durağa gelen ve sonraki bacak hesaplanmadı`);
  });
});

describe('#1552 KK2 · aynı osm iki kimliksiz durakta', () => {
  it('ikinci durak "aynı mekan" uyarısı alır', () => {
    const p = gercekPlan();
    const kopya = { ...p.gunler[0].duraklar[0], place_id: null, osm: 'node/77' };
    p.gunler[0].duraklar[0] = kopya;
    p.gunler[0].duraklar[1] = { ...p.gunler[0].duraklar[1], place_id: null, osm: 'node/77' };
    const { uyarilar } = planDenetle(p);
    expect(uyarilar).toContain('g1.d2: aynı mekan g1.d1 durağında da var');
  });

  it('farklı osm uyarı almaz', () => {
    const p = gercekPlan();
    p.gunler[0].duraklar[0] = { ...p.gunler[0].duraklar[0], place_id: null, osm: 'node/77' };
    p.gunler[0].duraklar[1] = { ...p.gunler[0].duraklar[1], place_id: null, osm: 'node/78' };
    expect(planDenetle(p).uyarilar.filter((u) => u.includes('aynı mekan'))).toEqual([]);
  });
});
