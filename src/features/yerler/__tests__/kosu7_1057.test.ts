// #1057 koşu 7 ekleri (Ürün, #1056 3 Aralık 10:45; test kullanıcısı koşusu, web, Bolu): Yer ekle ve sihirbazın il haritası.
// (a) açılış kadrajı = ilin öneri yerlerinin sınır kutusu + %10 dolgu; il dışına düşen yer kutuya girmez.
// (b) "Tüm {il}" açılışında, tipik telefonda (390 × 844 pt) görünür pin + sayılan hap ≥ min(20, öneri sayısı). Ürün kararı: yığın
//     hapı da görünür pin sayılır, ama bir bölgenin hepsini tek hapta toplayan hap / küme (uzak zoomda "Merkez · 12") sayılmaz.
// (c) bölge hapları geri gelir: Bolu'da Merkez, Abant, Gölcük, Mudurnu, Göynük.
// Fikstür: gerçek Bolu il listesi (46 kimlikli yer) + #1056 testindeki yaklaşık noktalar (`testYardim/boluFiksturu`; Google verisi
// değil). Yanlış konumlu yerler uydurmadır.
import { describe, expect, it } from '@jest/globals';

import { kadraj } from '@/components/harita/cekirdek/kamera';
import { bolgeHesapla, sigdirmaKamerasi } from '@/components/harita/geo';
import type { HaritaBolgesi, HaritaPini, Konum } from '@/components/harita/tipler';
import { acilisNoktalari, ilIcindeMi, KADRAJ_DOLGU } from '@/features/yerler/acilisKadraji';
import { bolgeHapSatiri, bolgeleriTuret, EN_AZ_BOLGE_YERI, type Bolge } from '@/features/yerler/haritaV24';
import { etkinSeviye, haritaSeviyesi, seviyePinleri } from '@/features/yerler/haritaV32';
import { ayrismaOlcegi, CAKISMA_PX, pinleriAyristir } from '@/features/yerler/haritaV39';
import { BOLU_MERKEZ, boluYerleri } from '@/testYardim/boluFiksturu';

const BOLU = boluYerleri();
const MERKEZ = BOLU_MERKEZ;

/** Telefon: 390 × 844 pt; harita tam ekran, üstte yüzen arama + haplar, altta kısa sayfa. */
const EKRAN = { genislik: 390, yukseklik: 844 };
const UST_ALAN = 120;
const KISA_SAYFA = 96;
/** HaritaListe: `kadraj(…, KADRAJ_UST 24, KADRAJ_ALT 16)` + ölçülen yüzen üst alan; yanlar çekirdeğin 48 pt'si (web: sayfa payı yok). */
const KENAR = { top: 24 + UST_ALAN, bottom: 16, left: 48, right: 48 };

const dunyaY = (lat: number) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};
const enlem = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/** Açılış kamerası (web `sigdirmaKamerasi`: tam sayı zoom, yani daha uzak — en kötü durum) ve ekranın gösterdiği bölge. */
function acilisGorunumu(noktalar: Konum[]): { bolge: HaritaBolgesi; ekranda: (k: Konum) => { x: number; y: number } } {
  const { merkez, zoom } = sigdirmaKamerasi(noktalar, EKRAN, KENAR);
  const olcek = 256 * 2 ** zoom;
  const my = dunyaY(merkez.lat);
  const lngDelta = (EKRAN.genislik / olcek) * 360;
  const latDelta = enlem(my - EKRAN.yukseklik / 2 / olcek) - enlem(my + EKRAN.yukseklik / 2 / olcek);
  return {
    bolge: bolgeHesapla(merkez, latDelta, lngDelta, zoom),
    ekranda: (k) => ({ x: EKRAN.genislik / 2 + ((k.lng - merkez.lng) / 360) * olcek, y: EKRAN.yukseklik / 2 + (dunyaY(k.lat) - my) * olcek }),
  };
}

/**
 * Ekrandaki görünür pin sayısı (Ürün tanımı): üst alanla kısa sayfa arasında kalan, birbirinden ≥ 26 pt ayrı kategori pinleri +
 * yığın hapları (her biri 1). Bölge kümesi ve bir bölgenin bütün yerlerini toplayan yığın hapı sayılmaz (Bolu Merkez gibi bir küme
 * tek hapa inmiş). Üst üste binen pinler tek sayılır.
 */
function gorunurSayi(pinler: readonly HaritaPini[], uyeler: ReadonlyMap<string, readonly HaritaPini[]>, bolgeler: readonly Bolge[], ekranda: (k: Konum) => { x: number; y: number }): number {
  const icerde = (k: Konum) => {
    const { x, y } = ekranda(k);
    return x >= 0 && x <= EKRAN.genislik && y >= UST_ALAN && y <= EKRAN.yukseklik - KISA_SAYFA;
  };
  const sayilan: { x: number; y: number }[] = [];
  let n = 0;
  for (const p of pinler) {
    if (!icerde(p.konum)) continue;
    if (p.tur === 'kategori') {
      const e = ekranda(p.konum);
      if (sayilan.some((s) => Math.hypot(s.x - e.x, s.y - e.y) < CAKISMA_PX - 0.5)) continue;
      sayilan.push(e);
      n += 1;
    } else if (p.tur === 'bolge') {
      const yigin = uyeler.get(p.id);
      if (!yigin) continue;
      const ids = new Set(yigin.map((x) => x.id.slice(2)));
      if (bolgeler.some((b) => b.yerler.every((id) => ids.has(id)))) continue;
      n += 1;
    }
  }
  return n;
}

describe('#1057 ek (c): bölge hapları geri gelir', () => {
  it('Bolu: Merkez, Abant, Gölcük, Mudurnu, Göynük hapları (Merkez önde); her hap ≥ 3 yer', () => {
    const bolgeler = bolgeleriTuret(BOLU, MERKEZ);
    const adlar = bolgeler.map((b) => b.ad);
    expect(adlar[0]).toBe('Merkez');
    for (const ad of ['Merkez', 'Abant Gölü', 'Gölcük Tabiat Par…', 'Mudurnu', 'Göynük']) expect(adlar).toContain(ad);
    for (const b of bolgeler) expect(b.yerler.length).toBeGreaterThanOrEqual(EN_AZ_BOLGE_YERI);
    const haplar = bolgeHapSatiri({ bolgeler, gecenler: BOLU, ilAdi: 'Bolu', elle: false, alanSayisi: 0 });
    expect(haplar[0].metin).toBe(`Tüm Bolu · ${BOLU.length}`);
    expect(haplar).toHaveLength(bolgeler.length + 1);
  });

  it('Gölcük şehre (~9 km) karışmaz; tek yerler en yakın bölgeye katılır (Akkaya → Merkez, Sünnet Gölü → Göynük, Kartalkaya → Gölcük)', () => {
    const bolgeler = bolgeleriTuret(BOLU, MERKEZ);
    const yerleri = (ad: string) => bolgeler.find((b) => b.ad === ad)!.yerler.map((id) => BOLU.find((y) => y.place_id === id)!.ad);
    expect(yerleri('Merkez')).not.toContain('Gölcük Tabiat Parkı');
    expect(yerleri('Merkez')).toEqual(expect.arrayContaining(['Taşhan', 'Akkaya Travertenleri']));
    expect(yerleri('Gölcük Tabiat Par…')).toEqual(expect.arrayContaining(['Gölcük Tabiat Parkı', 'Kartalkaya Kayak Merkezi']));
    expect(yerleri('Göynük')).toContain('Sünnet Gölü Tabiat Parkı');
  });

  it('#975 kuralı yalnız gerçekten küçük grubu birleştirir: komşusuz 1–2 yerli ilçe (Seben, Kıbrıscık, Gerede, Yeniçağa) hap olmaz', () => {
    expect(EN_AZ_BOLGE_YERI).toBe(3);
    const bolgeler = bolgeleriTuret(BOLU, MERKEZ);
    const ilcesi = (id: string) => BOLU.find((y) => y.place_id === id)!.ilce;
    for (const ince of ['Seben', 'Kıbrıscık', 'Gerede', 'Yeniçağa']) expect(bolgeler.some((b) => b.yerler.every((id) => ilcesi(id) === ince))).toBe(false);
    // Hapı olmayan yerler yalnız "Tüm Bolu"da: liste sayısı değişmez.
    expect(bolgeHapSatiri({ bolgeler, gecenler: BOLU, ilAdi: 'Bolu', elle: false, alanSayisi: 0 })[0].sayi).toBe(BOLU.length);
  });
});

describe('#1057 ek (a): açılış kadrajı = sınır kutusu + %10, il dışı yer yok', () => {
  it("kutu öneri yerlerinin sınır kutusu, her yanda açıklığın %10'u; kadraj iki köşeye sığar", () => {
    const k = acilisNoktalari(BOLU, MERKEZ);
    const lat = BOLU.map((y) => y.lat!);
    const lng = BOLU.map((y) => y.lng!);
    const [g, kz, b, d] = [Math.min(...lat), Math.max(...lat), Math.min(...lng), Math.max(...lng)];
    expect(k).toHaveLength(2);
    expect(k[0].lat).toBeCloseTo(g - (kz - g) * KADRAJ_DOLGU, 9);
    expect(k[1].lat).toBeCloseTo(kz + (kz - g) * KADRAJ_DOLGU, 9);
    expect(k[0].lng).toBeCloseTo(b - (d - b) * KADRAJ_DOLGU, 9);
    expect(k[1].lng).toBeCloseTo(d + (d - b) * KADRAJ_DOLGU, 9);
    for (const y of BOLU) {
      expect(y.lat! > k[0].lat && y.lat! < k[1].lat).toBe(true);
      expect(y.lng! > k[0].lng && y.lng! < k[1].lng).toBe(true);
    }
    expect(kadraj(k, 24, 16)?.noktalar).toEqual(k);
  });

  it("il dışına düşen yer (yanlış konum: \"merkeze_km 1\" ama Zonguldak'ta / Eskişehir'de) kutuya girmez", () => {
    const zonguldak = { place_id: 'z', ad: 'Yanlış konumlu lokanta', no: 50, lat: 41.45, lng: 31.79, ilce: 'Merkez', kategori: 'yemek', merkeze_km: 1 };
    const eskisehir = { place_id: 'e', ad: 'Yanlış konumlu müze', no: 51, lat: 39.78, lng: 30.52, ilce: 'Merkez', kategori: 'muze', merkeze_km: 0 };
    expect(ilIcindeMi(zonguldak, MERKEZ)).toBe(false);
    expect(ilIcindeMi(eskisehir, MERKEZ)).toBe(false);
    // Gerçek yerlerin hepsi il içinde (en uzağı Göynük, ~79 km).
    expect(BOLU.every((y) => ilIcindeMi({ ...y, lat: y.lat!, lng: y.lng! }, MERKEZ))).toBe(true);
    const k = acilisNoktalari([...BOLU, zonguldak, eskisehir], MERKEZ);
    expect(k).toEqual(acilisNoktalari(BOLU, MERKEZ));
    expect(k[1].lat).toBeLessThan(41.1);
    expect(k[0].lat).toBeGreaterThan(40.2);
  });

  it('merkez ya da "merkeze_km" yoksa yer il içinde sayılır; tek yer tek nokta; konumsuz yer yok', () => {
    expect(acilisNoktalari([BOLU[0]], MERKEZ)).toEqual([{ lat: BOLU[0].lat, lng: BOLU[0].lng }]);
    expect(acilisNoktalari([{ lat: null, lng: null }], MERKEZ)).toEqual([]);
    expect(ilIcindeMi({ lat: 41.45, lng: 31.79, merkeze_km: 1 }, null)).toBe(true);
    expect(ilIcindeMi({ lat: 41.45, lng: 31.79 }, MERKEZ)).toBe(true);
  });
});

describe('#1057 ek (b): "Tüm {il}" açılışında görünür pin ≥ min(20, n)', () => {
  const bolgeler = bolgeleriTuret(BOLU, MERKEZ);
  const { bolge, ekranda } = acilisGorunumu(acilisNoktalari(BOLU, MERKEZ));
  const pinler = (seviye: ReturnType<typeof etkinSeviye>) => seviyePinleri({ yerler: BOLU, seviye, bolgeler, eklendi: () => false, altMetin: () => '' });
  const hedef = Math.min(20, BOLU.length);

  it('açılış il ölçeğinde (uzak); "Tüm {il}"de bölgeler kümeye, kalabalık yığına inmez; görünür pin ≥ 20', () => {
    expect(haritaSeviyesi(bolge)).toBe('uzak');
    const seviye = etkinSeviye({ ham: haritaSeviyesi(bolge), bolgeVar: bolgeler.length >= 2, tumIl: true });
    expect(seviye).toBe('orta');
    const a = pinleriAyristir({ pinler: pinler(seviye), olcek: ayrismaOlcegi(bolge, EKRAN.genislik), yiginAdi: () => 'Merkez', yiginsiz: true });
    expect(a.pinler.filter((p) => p.tur === 'bolge')).toEqual([]);
    expect(a.pinler.filter((p) => p.tur === 'kategori')).toHaveLength(BOLU.length);
    expect(gorunurSayi(a.pinler, a.uyeler, bolgeler, ekranda)).toBeGreaterThanOrEqual(hedef);
  });

  it('neden: eski kural (uzakta bölge kümeleri ya da dörtten kalabalığa yığın hapı) Bolu Merkez gibi bölgeleri tek hapa indirir', () => {
    const olcek = ayrismaOlcegi(bolge, EKRAN.genislik);
    const kumeler = pinleriAyristir({ pinler: pinler('uzak'), olcek, yiginAdi: () => 'Merkez' });
    expect(gorunurSayi(kumeler.pinler, kumeler.uyeler, bolgeler, ekranda)).toBeLessThan(hedef);
    const yiginli = pinleriAyristir({ pinler: pinler('orta'), olcek, yiginAdi: () => 'Merkez' });
    expect(gorunurSayi(yiginli.pinler, yiginli.uyeler, bolgeler, ekranda)).toBeLessThan(hedef);
  });

  it('elle uzaklaşınca ("Bu alanda") ve bölge seçiliyken bugünkü kurallar', () => {
    expect(etkinSeviye({ ham: 'uzak', bolgeVar: true, tumIl: false })).toBe('uzak');
    expect(etkinSeviye({ ham: 'uzak', bolgeVar: true, tumIl: false, bolgeSecili: true })).toBe('orta');
  });
});
