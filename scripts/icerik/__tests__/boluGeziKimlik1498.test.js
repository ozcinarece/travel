// #1498: #1491 Bolu o1/o2 `place_id`'sini değiştirdi; iki gezi dosyası eski kimliklerle kalmıştı.
// KK1: depodaki gezi dosyalarında eski iki kimlik geçmez, yenisi durakta ve `yazi_md` `mekan:` bağlantısında geçer.
// KK2: `yedigoller-ve-mengen` il listesinin ilk 5'inden o2'yi `place_id` ile eşler; "ilk 5 yerden hiçbiri yok" uyarısı çıkmaz.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { ilIlk5Denetle, planDenetle } from '../dogrula.mjs';

const KOK = path.join(__dirname, '../../../icerik');
const oku = (yol) => JSON.parse(readFileSync(path.join(KOK, yol), 'utf8'));

const ESKI_O1 = 'ChIJs13emcRmnUARCbOVpuq01mk';
const ESKI_O2 = 'ChIJ8dcXWBo_nUARM6kPTfod8vY';
const YENI_O1 = 'ChIJryYA1GxnnUARmrKyMUf46iw';
const YENI_O2 = 'ChIJo8SC5aIfnUARecls1gN9wm0';

const duraklar = (plan) => plan.gunler.flatMap((g) => g.duraklar);
const UYARI = /ilk 5 yerden hiçbirini içermiyor/;

describe('#1498 Bolu gezilerinde o1/o2 kimliği', () => {
  const bolu = oku('iller/bolu.json');
  const o = (sira) => bolu.oneriler.find((x) => x.sira === sira);

  it('il listesinde o1 ve o2 #1491 kimliğiyle (dayanak)', () => {
    expect(o(1).place_id).toBe(YENI_O1);
    expect(o(2).place_id).toBe(YENI_O2);
  });

  it('KK1: hiçbir gezi dosyasında eski o1/o2 kimliği geçmez', () => {
    const klasor = path.join(KOK, 'geziler');
    for (const ad of readdirSync(klasor).filter((a) => a.endsWith('.json'))) {
      const metin = readFileSync(path.join(klasor, ad), 'utf8');
      expect({ ad, eskiO1: metin.includes(ESKI_O1), eskiO2: metin.includes(ESKI_O2) }).toEqual({ ad, eskiO1: false, eskiO2: false });
    }
  });

  it('KK1: boluda-iki-gun o1 durağı ve `mekan:` bağlantısı yeni kimlikte', () => {
    const plan = oku('geziler/boluda-iki-gun.json');
    expect(duraklar(plan).some((d) => d.place_id === YENI_O1)).toBe(true);
    expect(JSON.stringify(plan)).toContain(`mekan:${YENI_O1}`);
  });

  it('KK1: yedigoller-ve-mengen o2 durağı ve `mekan:` bağlantısı yeni kimlikte', () => {
    const plan = oku('geziler/yedigoller-ve-mengen.json');
    expect(duraklar(plan).some((d) => d.place_id === YENI_O2)).toBe(true);
    expect(JSON.stringify(plan)).toContain(`mekan:${YENI_O2}`);
  });

  it('KK2: yedigoller-ve-mengen ilk 5 denetiminden uyarısız geçer; eşleşen tek yer o2 ve place_id ile', () => {
    const plan = oku('geziler/yedigoller-ve-mengen.json');
    expect(ilIlk5Denetle(plan, bolu, 'bolu')).toEqual([]);
    expect(planDenetle(plan, { il: bolu, ilSlug: 'bolu' }).uyarilar.some((u) => UYARI.test(u))).toBe(false);

    // Eşleşme o2'nin place_id'sinden gelir: o durak eski kimliğe dönerse uyarı geri gelir (osm'siz durak).
    const eski = JSON.parse(JSON.stringify(plan).split(YENI_O2).join(ESKI_O2));
    const o2Durak = duraklar(eski).find((d) => d.place_id === ESKI_O2);
    expect(o2Durak).toBeDefined();
    expect(o2Durak.osm).toBeUndefined();
    expect(ilIlk5Denetle(eski, bolu, 'bolu')).toEqual([expect.stringMatching(UYARI)]);
  });
});
