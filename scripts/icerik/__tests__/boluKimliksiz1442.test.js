// #1442 Ürün kararı (a), 2026-12-13: Bolu o6 ve o48'de 100 m içinde doğru kimlik yok (yeniden bulma koşusu 49142038283);
// `place_id` boşaltılır, yer OSM konumuyla kalır. Dosyada iki satır `place_id: null`, `osm` dolu; dosya geçerli kalır.
// Güncel karar (a1–a3, https://github.com/ozcinarece/travel/issues/1442#issuecomment-7679602014): yayına dar yazım yapılmaz;
// o6 yayında BO'dan `gorunur: false`, o48 kapsam dışı, kimliksiz satır uygulamada gösterilmez (#846 KK6).
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { ilDenetle } from '../il.mjs';
import { darYazimFarki } from '../ilKimlikYaz.mjs';

const bolu = JSON.parse(readFileSync(path.join(__dirname, '../../../icerik/iller/bolu.json'), 'utf8'));
const o = (sira) => bolu.oneriler.find((x) => x.sira === sira);

const ESKI_O6 = 'ChIJXUBfrDbXnEARoRYl3WTGRi4';
const ESKI_O48 = 'ChIJA3g-K2AtnUAR8zDNBzfJy1s';

describe('#1442 Bolu o6 ve o48 kimliksiz, OSM konumlu', () => {
  it.each([6, 48])('o%i: place_id null, osm dolu', (sira) => {
    expect(o(sira)).toHaveProperty('place_id', null);
    expect(o(sira).osm).toMatch(/^(node|way|relation)\/[0-9]+$/);
  });

  it('eski iki kimlik il dosyasında hiçbir satırda geçmez', () => {
    const idler = bolu.oneriler.map((x) => x.place_id);
    expect(idler).not.toContain(ESKI_O6);
    expect(idler).not.toContain(ESKI_O48);
  });

  it('dosya il denetiminden hatasız geçer', () => {
    expect(ilDenetle(bolu, { dosyaSlug: 'bolu', kuru: true }).hatalar).toEqual([]);
  });

  // Yalnız araç davranışı: a1/a2 sonrası yayına dar yazım yapılmıyor.
  it('yayındaki satır aynı OSM kimliğiyle eski id taşısaydı dar yazım farkı `eski → null` olurdu', () => {
    const db = bolu.oneriler.filter((x) => x.osm).map((x) => ({ osm: x.osm, place_id: x.place_id ?? null }));
    db.find((x) => x.osm === o(6).osm).place_id = ESKI_O6;
    db.find((x) => x.osm === o(48).osm).place_id = ESKI_O48;
    expect(darYazimFarki(bolu, db).farklar).toEqual([
      { kod: 'o6', osm: o(6).osm, eski: ESKI_O6, yeni: null },
      { kod: 'o48', osm: o(48).osm, eski: ESKI_O48, yeni: null },
    ]);
  });
});
