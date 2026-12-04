// #1056 KK4 (kapanış kanıtı, Ürün 4 Aralık 12:14): Bolu ile "Tüm Bolu"da ≥ 20 yer ve en az 4 ilçeden yer görünür. Yer ekle
// (`kesfet.tsx`) ve sihirbaz (`AdimIlOnerileri`) aynı zinciri kullanır: `ilListesiYerleri` → `bolgeleriTuret` → `bolgeHapSatiri`
// ("Tüm Bolu · N") → `bolgedekiler(…, 'tum')` (liste satırları) → `oneriSayisi`. Bu test o saf zinciri gerçek il listesiyle
// (`icerik/iller/bolu.json`) dener; ilçe yerleri herhangi bir halkada süzülürse düşer. Bileşen düzeyindeki karşılığı (harita
// pinleri ve liste, sihirbaz): `components/sihirbaz/__tests__/sihirbazHaritasi1056.test.tsx` KK4.
// Fikstür: gerçek satırlar + elle yazılmış yaklaşık noktalar (`testYardim/ilFiksturu`; Google verisi değil).
import { describe, expect, it } from '@jest/globals';

import { acilisNoktalari, ilMerkezi } from '@/features/yerler/acilisKadraji';
import { bolgedekiler, bolgeHapSatiri, bolgeleriTuret, ilListesiYerleri, oneriSayisi } from '@/features/yerler/haritaV24';
import { BOLU_MERKEZ, BOLU_NOKTA, BOLU_SATIRLARI } from '@/testYardim/ilFiksturu';

/** Uygulamanın il listesi satırları (`IlYeri`): kimlik `bolu-<sira>`, konum yaklaşık nokta. */
const SATIRLAR = BOLU_SATIRLARI.map((y) => ({
  sira: y.sira,
  ad: y.ad,
  kategori: y.kategori,
  ilce: y.ilce,
  merkeze_km: y.merkeze_km,
  neden: null,
  place_id: y.place_id ? `bolu-${y.sira}` : null,
  primary_type: null,
  lat: BOLU_NOKTA[y.sira]?.[0] ?? null,
  lng: BOLU_NOKTA[y.sira]?.[1] ?? null,
}));
const ILCE = new Map(SATIRLAR.flatMap((y) => (y.place_id ? [[y.place_id, y.ilce ?? ''] as const] : [])));
const ilceleri = (ids: readonly string[]) => new Set(ids.map((id) => ILCE.get(id)).filter(Boolean));

function tumBolu(listede: (id: string) => boolean = () => false) {
  const yerler = ilListesiYerleri(SATIRLAR, (k) => k);
  const bolgeler = bolgeleriTuret(yerler, ilMerkezi(yerler, BOLU_MERKEZ));
  const haplar = bolgeHapSatiri({ bolgeler, gecenler: yerler, ilAdi: 'Bolu', elle: false, alanSayisi: 0, listede });
  const satirlar = bolgedekiler(yerler, bolgeler, 'tum');
  return { yerler, bolgeler, haplar, satirlar };
}

describe('#1056 KK4: Bolu "Tüm Bolu" ≥ 20 yer, ≥ 4 ilçe (Yer ekle ve sihirbazın ortak zinciri)', () => {
  it('liste: kimlikli her öneri, ≥ 20 yer, ≥ 4 ilçe (Merkez, Mudurnu, Göynük, Mengen …)', () => {
    const { satirlar } = tumBolu();
    const kimlikli = SATIRLAR.filter((y) => y.place_id).map((y) => y.place_id);
    expect(satirlar.map((y) => y.place_id)).toEqual(kimlikli);
    expect(satirlar.length).toBeGreaterThanOrEqual(20);
    const ilce = ilceleri(satirlar.map((y) => y.place_id));
    expect(ilce.size).toBeGreaterThanOrEqual(4);
    for (const ad of ['Merkez', 'Mudurnu', 'Göynük', 'Mengen']) expect(ilce.has(ad)).toBe(true);
  });

  it('hap: "Tüm Bolu · N" ilk hap, N = liste sayısı ≥ 20; listeye eklenen öneri sayısından düşer', () => {
    const { haplar, satirlar } = tumBolu();
    expect(haplar[0].id).toBe('tum');
    expect(haplar[0].sayi).toBe(satirlar.length);
    expect(haplar[0].sayi).toBeGreaterThanOrEqual(20);
    expect(haplar[0].metin).toBe(`Tüm Bolu · ${satirlar.length}`);
    const ekli = new Set([satirlar[0].place_id]);
    const ikinci = tumBolu((id) => ekli.has(id));
    expect(ikinci.haplar[0].sayi).toBe(satirlar.length - 1);
    expect(oneriSayisi(ikinci.satirlar, (id) => ekli.has(id))).toBe(ikinci.haplar[0].sayi);
  });

  it('harita: "Tüm Bolu" pin noktaları ve açılış kadrajı ≥ 20 yer, ≥ 4 ilçeden (ilçe yerleri kadraj dışına itilmez)', () => {
    const { yerler, haplar } = tumBolu();
    expect(haplar[0].noktalar.length).toBeGreaterThanOrEqual(20);
    const acilis = acilisNoktalari(yerler, ilMerkezi(yerler, BOLU_MERKEZ));
    const kutu = {
      gb: { lat: Math.min(...acilis.map((n) => n.lat)), lng: Math.min(...acilis.map((n) => n.lng)) },
      kd: { lat: Math.max(...acilis.map((n) => n.lat)), lng: Math.max(...acilis.map((n) => n.lng)) },
    };
    const kadrajda = yerler.filter((y) => y.lat !== null && y.lng !== null && y.lat >= kutu.gb.lat && y.lat <= kutu.kd.lat && y.lng >= kutu.gb.lng && y.lng <= kutu.kd.lng);
    expect(kadrajda.length).toBeGreaterThanOrEqual(20);
    expect(ilceleri(kadrajda.map((y) => y.place_id)).size).toBeGreaterThanOrEqual(4);
  });

  it('bölge hapları ilçe yerlerini "Tüm Bolu"dan almaz: her bölgenin yerleri "Tüm Bolu" listesinde', () => {
    const { bolgeler, satirlar } = tumBolu();
    const tum = new Set(satirlar.map((y) => y.place_id));
    expect(bolgeler.length).toBeGreaterThanOrEqual(2);
    for (const b of bolgeler) for (const id of b.yerler) expect(tum.has(id)).toBe(true);
  });
});
