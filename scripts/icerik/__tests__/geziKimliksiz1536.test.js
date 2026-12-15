// #1536: #1442 kararıyla Bolu o48'in (Yeniçağa Kuş Gözlemevi) Google kimliği boşaltıldı; aynı kimlik `yedigoller-ve-mengen`
// gezisinde de duruyordu. KK0: OSM'li durakta `place_id: null` denetimden geçer, OSM'siz kimliksiz durak hata.
// KK1–KK3: durak kimliksiz, `yazi_md`'de bağlantı düz metin ve kart yok. KK5: yükleme verisi kimliksiz durakta çökmez.
// Eski kimlik bu dosyada açık yazılmaz (KK3 ölçütü `git grep … -- icerik/`; #1538'in testi ayrı).
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { planDenetle, yuklemeVerisi } from '../dogrula.mjs';

const KOK = path.join(__dirname, '../../../icerik');
const plan = () => JSON.parse(readFileSync(path.join(KOK, 'geziler/yedigoller-ve-mengen.json'), 'utf8'));
const KUS_OSM = 'node/10075237734';
/** #1498 sonrası (main, 55a3c99d) `yazi_md` paragraf sayısı; kart satırı tek başına bir paragraftı. */
const PARAGRAF_MAIN = 11;
const kusDuragi = (p) => p.gunler.flatMap((g) => g.duraklar).find((d) => d.osm === KUS_OSM);

/** Gezinin mekan rehberleri (hat.mjs ile aynı yol: icerik/yerler/<şehir>/<rehber>.md). */
function rehberler(p) {
  const m = new Map();
  for (const d of p.gunler.flatMap((g) => g.duraklar)) {
    if (d.rehber) m.set(d.rehber, readFileSync(path.join(KOK, 'yerler', p.sehir.slug, `${d.rehber}.md`), 'utf8'));
  }
  return m;
}

describe('#1536 KK0 · kimliksiz durak denetimi', () => {
  const tekDurakli = (durak) => {
    const p = plan();
    p.gunler[0].duraklar[0] = { ...p.gunler[0].duraklar[0], ...durak };
    return p;
  };
  const kod = 'g1.d1';

  it('OSM kimliği geçerli durakta place_id null hata değil (uyarı)', () => {
    const p = tekDurakli({ place_id: null, osm: 'way/123' });
    const { hatalar, uyarilar } = planDenetle(p, { rehberler: rehberler(p) });
    expect(hatalar.filter((h) => h.startsWith(`${kod}:`))).toEqual([]);
    expect(uyarilar).toContain(`${kod}: place_id yok; konum OSM'den (way/123)`);
  });

  it.each([
    ['osm yok', { place_id: null, osm: undefined }],
    ['osm geçersiz', { place_id: null, osm: 'yol/12' }],
    ['place_id alanı hiç yok', { place_id: undefined, osm: 'node/1' }],
    ['place_id boş metin', { place_id: '', osm: 'node/1' }],
  ])('%s → "place_id geçersiz" hatası', (_, durak) => {
    const p = tekDurakli(durak);
    expect(planDenetle(p, { rehberler: rehberler(p) }).hatalar).toContain(`${kod}: place_id geçersiz`);
  });
});

describe('#1536 KK1–KK3 · yedigoller-ve-mengen o48 durağı', () => {
  it('KK1: Kuş Gözlemevi durağı kimliksiz; osm ve öteki alanlar yerinde', () => {
    const d = kusDuragi(plan());
    expect(d).toEqual(expect.objectContaining({ place_id: null, osm: KUS_OSM, ad: 'Yeniçağa Kuş Gözlemevi', sure_dk: 60, rehber: 'yenicaga-kus-gozlemevi' }));
  });

  it('KK2: yazıda "kuş gözlemevi" düz metin, bağlantısı ve kartı yok; yazının her mekan izi bilinen bir kimliğe gider', () => {
    const p = plan();
    const md = p.gezi.yazi_md;
    // Bağlantıya yapışık ek düz metinde kesmesiz yazılır (cins isim).
    expect(md).toContain('kıyısındaki kuş gözlemevine çık');
    expect(md).not.toMatch(/\[kuş gözlemevi\]\(mekan:/);
    // Durak kimliksizken yazıda eski kimliğe iz kalırsa denetim "ne durakta ne araştırmada" der.
    expect(planDenetle(p, { rehberler: rehberler(p) }).hatalar).toEqual([]);
  });

  it("KK2: yalnız bu iki iz kalktı; main'deki 2 kart ve 6 bağlantıdan birer tane eksik", () => {
    const md = plan().gezi.yazi_md;
    expect(md.match(/^::mekan\[/gm)).toHaveLength(1);
    expect(md.match(/\]\(mekan:/g)).toHaveLength(5);
    expect(md).not.toMatch(/\n[ \t]*\n[ \t]*\n/);
    // main'deki metinden yalnız kart satırının paragrafı çıktı; başka paragraf silinmedi.
    expect(md.split('\n\n').length).toBe(PARAGRAF_MAIN - 1);
  });

  it('KK3: hiçbir gezi dosyasında Kuş Gözlemevi durağı kimlikli değil', () => {
    const klasor = path.join(KOK, 'geziler');
    for (const ad of readdirSync(klasor).filter((a) => a.endsWith('.json'))) {
      const p = JSON.parse(readFileSync(path.join(klasor, ad), 'utf8'));
      const d = kusDuragi(p);
      if (d) expect({ ad, place_id: d.place_id }).toEqual({ ad, place_id: null });
    }
  });
});

describe('#1536 KK5 · yükleme verisi', () => {
  const p = plan();
  const detaylar = new Map(
    p.gunler.flatMap((g) => g.duraklar).filter((d) => d.place_id).map((d, i) => [d.place_id, { lat: 40 + i / 100, lng: 31, primary_type: 'park' }]),
  );

  it('kimliksiz durak place_id null, OSM konumu ve osm_id ile, kategori null', () => {
    const osm = new Map([[KUS_OSM, { lat: 40.5, lng: 32.0 }]]);
    const v = yuklemeVerisi(p, detaylar, new Map(), osm);
    const d = v.gunler.flatMap((g) => g.duraklar).find((x) => x.osm_id === KUS_OSM);
    expect(d).toEqual(expect.objectContaining({ place_id: null, ad: 'Yeniçağa Kuş Gözlemevi', kategori: null, lat: 40.5, lng: 32.0, osm_id: KUS_OSM, sure_dk: 60 }));
  });

  it('OSM konumu okunamadıysa açık hatayla durur', () => {
    expect(() => yuklemeVerisi(p, detaylar, new Map(), new Map())).toThrow(`kimliksiz durak "Yeniçağa Kuş Gözlemevi": OSM konumu okunamadı (${KUS_OSM})`);
  });
});
