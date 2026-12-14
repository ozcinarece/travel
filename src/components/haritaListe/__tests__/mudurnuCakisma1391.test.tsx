// #1391 (#1389 Ürün sorusu 2): Yer ekle › bölge seçiciden Mudurnu seçilince kasabanın 7 yeri 4 km'lik alanda, Babas ~4 km ötede
// (7 km çekirdeğin içinde). Kadraj #1323 kuralıyla kasabayı ortalar ve Babas'ı da içine alır (zoom ~12,7–12,8); kasabanın yerleri
// adsız noktaya iner (#1291) ama noktalar birbirine biniyordu: nokta kayması yalnız "aynı konumda değil" (3 pt) diye bakıyordu.
// Şimdi uzakta değilken nokta önce başka bir noktaya da binmeyen kaymayı seçer (20 pt içinde, #1291 KK4); yoksa ya da il (uzak)
// görünümünde eski kural. Kadraj değişmez.
// Kanvas `Harita_v39` / `Harita_v40_BolgeSecici`: "hiçbir zoomda üst üste binmez".
// Koordinatlar `ilFiksturu`'nun elle verilmiş yaklaşık noktaları (Google verisi değil).
import { describe, expect, it } from '@jest/globals';

import { yanPaylari } from '@/components/harita/cekirdek/kamera';
import { bolgeHesapla, mesafeM, sigdirmaKamerasi, v40AdKutusu, v40Yaricap, zoomTavaniNoktalari } from '@/components/harita/geo';
import type { HaritaPini, Konum } from '@/components/harita/tipler';
import { bolgeleriTuret } from '@/features/yerler/haritaV24';
import { haritaSeviyesi } from '@/features/yerler/haritaV32';
import { ayrismaOlcegi } from '@/features/yerler/haritaV39';
import {
  BOLGE_CEKIRDEK_M,
  BOLGE_KADRAJ_EN_COK_ZOOM,
  bolgeCekirdegi,
  bolgeKadrajNoktalari,
  bolgeKadrajYanPayi,
  NOKTA_KAYMA_SINIRI,
  v40Ekrani,
  v40OneriPini,
  v40Yerlesim,
} from '@/features/yerler/haritaV40';
import { BOLU_MERKEZ, boluYerleri } from '@/testYardim/ilFiksturu';

const BOLU = boluYerleri();
const BOLGELER = bolgeleriTuret(BOLU, BOLU_MERKEZ);
const bolgeYerleri = (ad: string) => {
  const b = BOLGELER.find((x) => x.ad === ad)!;
  return BOLU.filter((y) => b.yerler.includes(y.place_id));
};
const konumlar = (ys: readonly { lat: number | null; lng: number | null }[]): Konum[] => ys.map((y) => ({ lat: y.lat!, lng: y.lng! }));
const MUDURNU = bolgeYerleri('Mudurnu');
const NOKTALAR = konumlar(MUDURNU);

/** Telefon 360 / 390 × 844; yüzen üst alan ~120, kısa sayfa 96 (bolgeKadraj1323 · bolgeYumak1374 ile aynı varsayım). */
const YUKSEKLIK = 844;
const UST = 24 + 120;
const ALT = 16 + 96;
/** Ekrandaki yerleşim: haritanın yan payı (`yanPaylari` kısıtıyla) ve bölge kadrajının zoom tavanı. */
const PAY = bolgeKadrajYanPayi(MUDURNU.map(() => ({ v40Bicim: 'pin' as const })));

const dunyaY = (lat: number) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};
const dunyaLat = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/** Sığdırma kamerası (fitBounds / fitToCoordinates ile aynı hesap; yan paylar `yanPaylari` kısıtıyla, zoom tavanı 15). */
function kamera(noktalar: Konum[], en: number) {
  const yan = yanPaylari({ sol: PAY, sag: PAY }, en);
  const olcu = { genislik: en, yukseklik: YUKSEKLIK };
  const kenar = { top: UST, bottom: ALT, left: yan.sol, right: yan.sag };
  const { merkez, zoom } = sigdirmaKamerasi(zoomTavaniNoktalari(noktalar, olcu, kenar, BOLGE_KADRAJ_EN_COK_ZOOM), olcu, kenar, { kesirli: true });
  const olcek = 256 * 2 ** zoom;
  const my = dunyaY(merkez.lat);
  const latDelta = dunyaLat(my - YUKSEKLIK / 2 / olcek) - dunyaLat(my + YUKSEKLIK / 2 / olcek);
  const bolge = bolgeHesapla(merkez, latDelta, (en / olcek) * 360, zoom);
  const ekranda = (k: Konum) => ({ x: en / 2 + ((k.lng - merkez.lng) / 360) * olcek, y: YUKSEKLIK / 2 + (dunyaY(k.lat) - dunyaY(merkez.lat)) * olcek });
  return { zoom, bolge, ekranda, en };
}
type Kamera = ReturnType<typeof kamera>;

/** Haritanın yerleşimi: ekrandaki gibi (`HaritaListe`: ölçek `ayrismaOlcegi`, seviye, ekranın kenarı). */
function yerlesim(k: Kamera): HaritaPini[] {
  const pinler = MUDURNU.map((y) => v40OneriPini({ ...y, lat: y.lat!, lng: y.lng! }, { enSevilen: false }));
  return v40Yerlesim({ pinler, olcek: ayrismaOlcegi(k.bolge, k.en), uzak: haritaSeviyesi(k.bolge, 'uzak') === 'uzak', ekran: v40Ekrani(k.bolge, k.en) });
}

/** İki gövde kenarlarıyla en çok bu kadar (pt) iç içe girerse yine ayrı görünür (bolgeYumak1374 ile aynı). */
const KENAR_DEGMESI = 2;
type Kutu = { x1: number; y1: number; x2: number; y2: number };
const cakisir = (a: Kutu, b: Kutu) => a.x1 < b.x2 - 0.5 && a.x2 > b.x1 + 0.5 && a.y1 < b.y2 - 0.5 && a.y2 > b.y1 + 0.5;

/** Ekranda birbirine binen işaret çiftleri: iki gövde (daire / nokta) ya da bir gövde ile başka bir pinin adı. */
function binenler(k: Kamera, pinler: readonly HaritaPini[]): string[] {
  const e = pinler.map((p) => {
    const n = k.ekranda(p.konum);
    const r = v40Yaricap(p);
    return { p, n, r, govde: { x1: n.x - r, y1: n.y - r, x2: n.x + r, y2: n.y + r }, ad: p.ad ? v40AdKutusu(p, n.x, n.y, !!p.adSolda) : null };
  });
  const sonuc: string[] = [];
  for (let i = 0; i < e.length; i++) {
    for (let j = i + 1; j < e.length; j++) {
      const [a, b] = [e[i], e[j]];
      const govde = Math.hypot(a.n.x - b.n.x, a.n.y - b.n.y) < a.r + b.r - KENAR_DEGMESI;
      const ad = (a.ad && (cakisir(a.ad, b.govde) || (b.ad && cakisir(a.ad, b.ad)))) || (b.ad && cakisir(b.ad, a.govde));
      if (govde || ad) sonuc.push(`${a.p.id}~${b.p.id}`);
    }
  }
  return sonuc;
}

describe('#1391 Mudurnu: bölge seçilince işaretler üst üste binmez', () => {
  // #1442 (Ürün kararı a, https://github.com/ozcinarece/travel/issues/1442#issuecomment-7656670249): Bolu 46 → 45, Mudurnu 8 → 7
  // YALNIZ o37 (Mudurnu Demirciler Caddesi) yüzünden. o37'nin place_id'si başka bir yere çıkıyordu (KK3b, null); caddesi OSM'de
  // bu adla bulunamadı (`osm` koşuları 48993129860, 48993461763, 48993139785, 48993473536). Konumu doğrulanmayan satır ne listede
  // ne haritada (liste = harita, #1056): `icerik/iller/bolu.json` o37 `gorunur: false`. OSM'de cadde düzeltilirse `osm` yeniden
  // koşar, o37'ye `osm` yazılıp `gorunur` kaldırılır ve Mudurnu 8'e döner (Bolu toplamı 44; o6/o48 kimliksiz, #1442).
  it('fikstür: 7 yer; 6\'sı kasabada, Babas ~4 km ötede, hepsi 7 km çekirdeğin içinde (KK2: çekirdek dışı yer yok)', () => {
    expect(NOKTALAR).toHaveLength(7);
    const babas = MUDURNU.find((y) => y.ad.startsWith('Babas'))!;
    const kasaba = MUDURNU.filter((y) => y !== babas);
    const km = mesafeM(kasaba[0] as Konum, babas as Konum);
    expect(km).toBeGreaterThan(3_000);
    expect(km).toBeLessThan(BOLGE_CEKIRDEK_M);
    for (const a of kasaba) for (const b of kasaba) expect(mesafeM(a as Konum, b as Konum)).toBeLessThan(400);
    expect(bolgeCekirdegi(NOKTALAR)).toEqual(NOKTALAR);
  });

  it.each([360, 390])('%i pt: bütün yerler ilk kadrajda, zoom en çok 15 (KK2)', (en) => {
    const k = kamera(bolgeKadrajNoktalari(NOKTALAR), en);
    expect(k.zoom).toBeLessThanOrEqual(BOLGE_KADRAJ_EN_COK_ZOOM);
    for (const y of NOKTALAR) {
      const n = k.ekranda(y);
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(n.x).toBeLessThanOrEqual(en);
      expect(n.y).toBeGreaterThanOrEqual(UST - 1);
      expect(n.y).toBeLessThanOrEqual(YUKSEKLIK - ALT + 1);
    }
  });

  it.each([360, 390])('%i pt: hiçbir iki işaret üst üste binmez (binen === 0), hiçbir öneri gizlenmez (KK1)', (en) => {
    const k = kamera(bolgeKadrajNoktalari(NOKTALAR), en);
    const pinler = yerlesim(k);
    expect(pinler).toHaveLength(NOKTALAR.length);
    expect(binenler(k, pinler)).toEqual([]);
  });

  it.each([360, 390])('%i pt: adı sığmayan yer noktaya iner, nokta gerçek konumundan en çok 20 pt kayar (#1291)', (en) => {
    const k = kamera(bolgeKadrajNoktalari(NOKTALAR), en);
    const pinler = yerlesim(k);
    const ilk = new Map<string, Konum>(MUDURNU.map((y) => [`o:${y.place_id}`, { lat: y.lat!, lng: y.lng! }]));
    const noktalar = pinler.filter((p) => p.v40Bicim === 'nokta');
    // Kasabanın yerleri bu zoomda adsız nokta; adlılar (pin) gerçek konumunda.
    expect(noktalar.length).toBeGreaterThanOrEqual(6);
    for (const p of pinler) {
      if (p.v40Bicim === 'nokta') expect(p.ad).toBeUndefined();
      else expect(p.konum).toEqual(ilk.get(p.id));
    }
    // Yerleşim ölçeği 1/16 oktava yuvarlı (`ayrismaOlcegi`): ekrandaki kayma sınırın en çok ~%5 üstünde.
    for (const p of noktalar) {
      const a = k.ekranda(ilk.get(p.id)!);
      const b = k.ekranda(p.konum);
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThanOrEqual(NOKTA_KAYMA_SINIRI * 1.05);
    }
  });
});
