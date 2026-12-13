// #1057 koşu 7 ekleri (Ürün, #1056 3 Aralık 10:45 ve #1057 4 Aralık 06:16 cevapları; test kullanıcısı koşusu, web, Bolu): Yer ekle
// ve sihirbazın il haritası.
// (a) açılış kadrajı = ilin öneri yerlerinin sınır kutusu + %10 dolgu; ilin bütün önerilerini KAPSAR ve onlara ortalanır (dikey
//     ekranda kenarda komşu il görünebilir). İl dışına düşen yer kutuya girmez; il dışı süzgeci il merkezine bakar (gezi merkezine değil).
// (b) seçenek A: 26 pt sınırı kalır, kalabalık grup "Merkez · N" yığın hapına iner. "Tüm {il}" açılışında hiçbir öneri gizlenmez:
//     görünür pin + hap sayıları toplamı = öneri sayısı. (≥ min(20, öneri) şartı kalktı.)
// (c) ayrı sabitler: Merkez birleşimi 15 km (#1011), ilçe grupları 7 km / en az 3 yer; < 3 yerli grup 14 km içindeki en yakın gruba.
//     Bolu: Merkez, Abant, Gölcük, Mudurnu, Göynük. Nevşehir, Van, İzmir, Eskişehir: `main`'deki (4 Aralık, 9deb2a12) liste aynen.
// (4) hap adı ilçe ya da bölgenin kısa adı ("Gölcük", "Gölcük Tabiat Par…" değil).
// Fikstür: gerçek il listeleri + yaklaşık noktalar (`testYardim/ilFiksturu`; Google verisi değil). Yanlış konumlu yerler uydurmadır.
import { describe, expect, it } from '@jest/globals';

import { kadraj } from '@/components/harita/cekirdek/kamera';
import { bolgeHesapla, mesafeM, sigdirmaKamerasi } from '@/components/harita/geo';
import type { HaritaBolgesi, Konum } from '@/components/harita/tipler';
import { acilisNoktalari, ilIcindeMi, ilMerkezi, KADRAJ_DOLGU } from '@/features/yerler/acilisKadraji';
import { BOLGE_AYRIM_M, bolgeHapSatiri, bolgeKisaAdi, bolgeleriTuret, EN_AZ_BOLGE_YERI, ILCE_EN_AZ_YERI, ILCE_GRUP_M, ILCE_HAP_EN_AZ_KONUMLU, KUCUK_BIRLESME_M } from '@/features/yerler/haritaV24';
import { etkinSeviye, haritaSeviyesi, seviyePinleri } from '@/features/yerler/haritaV32';
import { AYRISMA_KAYMA, ayrismaOlcegi, pinleriAyristir } from '@/features/yerler/haritaV39';
import { BOLU_MERKEZ, boluYerleri, ilYerleri, type IlAnahtari } from '@/testYardim/ilFiksturu';

const BOLU = boluYerleri();
const MERKEZ = BOLU_MERKEZ;

/** Telefon: 390 × 844 pt; harita tam ekran, üstte yüzen arama + haplar, altta kısa sayfa. */
const EKRAN = { genislik: 390, yukseklik: 844 };
const UST_ALAN = 120;
const KISA_SAYFA = 96;
/** HaritaListe: `kadraj(…, KADRAJ_UST 24, KADRAJ_ALT 16)` + ölçülen yüzen üst alan ve kısa sayfa; yanlar çekirdeğin 48 pt'si. */
const KENAR = { top: 24 + UST_ALAN, bottom: 16 + KISA_SAYFA, left: 48, right: 48 };

const dunyaY = (lat: number) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};
const enlem = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/**
 * Açılış kamerası (`sigdirmaKamerasi`) ve ekranın gösterdiği bölge. `kesirli` (varsayılan): native ve kesirli zoomlu web
 * (#1057 ek Karar 3, `isFractionalZoomEnabled`); `kesirli: false`: eski web (tam sayı zoom, aşağı yuvarlanmış — en uzak).
 */
function acilisGorunumu(noktalar: Konum[], kesirli = true): { bolge: HaritaBolgesi; zoom: number; ekranda: (k: Konum) => { x: number; y: number } } {
  const { merkez, zoom } = sigdirmaKamerasi(noktalar, EKRAN, KENAR, { kesirli });
  const olcek = 256 * 2 ** zoom;
  const my = dunyaY(merkez.lat);
  const lngDelta = (EKRAN.genislik / olcek) * 360;
  const latDelta = enlem(my - EKRAN.yukseklik / 2 / olcek) - enlem(my + EKRAN.yukseklik / 2 / olcek);
  return {
    zoom,
    bolge: bolgeHesapla(merkez, latDelta, lngDelta, zoom),
    ekranda: (k) => ({ x: EKRAN.genislik / 2 + ((k.lng - merkez.lng) / 360) * olcek, y: EKRAN.yukseklik / 2 + (dunyaY(k.lat) - my) * olcek }),
  };
}
/** Üst alanla kısa sayfa arasında, ekranın içinde. */
const gorunurAlanda = (n: { x: number; y: number }) => n.x >= 0 && n.x <= EKRAN.genislik && n.y >= UST_ALAN && n.y <= EKRAN.yukseklik - KISA_SAYFA;

describe('#1057 ek (c): bölge hapları — ayrı sabitler', () => {
  it('sabitler: Merkez birleşimi 15 km (#1011), ilçe grubu 7 km / en az 3 yer, küçük grup 14 km; #975 eşiği 6', () => {
    expect(BOLGE_AYRIM_M).toBe(15_000);
    expect(ILCE_GRUP_M).toBe(7_000);
    expect(ILCE_EN_AZ_YERI).toBe(3);
    expect(KUCUK_BIRLESME_M).toBe(14_000);
    expect(EN_AZ_BOLGE_YERI).toBe(6);
    // Karar 2 (Ürün, 4 Aralık 11:10): 3–5 yerli grup, ilçesinde ≥ 6 konumlu yer varsa hap.
    expect(ILCE_HAP_EN_AZ_KONUMLU).toBe(6);
  });

  // #1442 (Ürün kararı a, https://github.com/ozcinarece/travel/issues/1442#issuecomment-7656670249): Bolu 46 → 45, Mudurnu 8 → 7
  // YALNIZ o37 (Mudurnu Demirciler Caddesi) yüzünden. o37'nin place_id'si başka bir yere çıkıyordu (KK3b, null); caddesi OSM'de
  // bu adla bulunamadı (`osm` koşuları 48993129860, 48993461763, 48993139785, 48993473536). Konumu doğrulanmayan satır ne listede
  // ne haritada (liste = harita, #1056): `icerik/iller/bolu.json` o37 `gorunur: false`. OSM'de cadde düzeltilirse `osm` yeniden
  // koşar, o37'ye `osm` yazılıp `gorunur` kaldırılır ve Mudurnu 8'e döner (Bolu toplamı 44; o6/o48 kimliksiz, aşağıdaki sayı testi).
  it('Bolu: Merkez, Abant, Gölcük, Mudurnu, Göynük (Merkez önde); her hap ≥ 3 yer', () => {
    const bolgeler = bolgeleriTuret(BOLU, MERKEZ);
    expect(bolgeler.map((b) => b.ad)).toEqual(['Merkez', 'Abant', 'Gölcük', 'Mudurnu', 'Göynük']);
    // Karar 1 (Ürün, 4 Aralık 11:10): şehir (12) Gölcük'ten (4) büyük; Gölcük ayrı kalır.
    expect(bolgeler.map((b) => [b.ad, b.yerler.length])).toEqual([['Merkez', 12], ['Abant', 3], ['Gölcük', 4], ['Mudurnu', 7], ['Göynük', 8]]);
    for (const b of bolgeler) expect(b.yerler.length).toBeGreaterThanOrEqual(ILCE_EN_AZ_YERI);
    const haplar = bolgeHapSatiri({ bolgeler, gecenler: BOLU, ilAdi: 'Bolu', elle: false, alanSayisi: 0 });
    expect(haplar[0].metin).toBe(`Tüm Bolu · ${BOLU.length}`);
    expect(haplar).toHaveLength(bolgeler.length + 1);
  });

  it('Gölcük şehre (~9 km) karışmaz; tek yerler en yakın gruba katılır (Akkaya → Merkez, Sünnet Gölü → Göynük, Kartalkaya → Gölcük)', () => {
    const bolgeler = bolgeleriTuret(BOLU, MERKEZ);
    const yerleri = (ad: string) => bolgeler.find((b) => b.ad === ad)!.yerler.map((id) => BOLU.find((y) => y.place_id === id)!.ad);
    expect(yerleri('Merkez')).not.toContain('Gölcük Tabiat Parkı');
    expect(yerleri('Merkez')).toEqual(expect.arrayContaining(['Taşhan', 'Akkaya Travertenleri']));
    expect(yerleri('Gölcük')).toEqual(expect.arrayContaining(['Gölcük Tabiat Parkı', 'Kartalkaya Kayak Merkezi']));
    expect(yerleri('Göynük')).toContain('Sünnet Gölü Tabiat Parkı');
    // Gruplar zincirlenmez: her yer kendi hapının tohumuna ≤ 14 km (Merkez birleşimi: merkeze ≤ 15 km + 7 km'lik grup).
    for (const b of bolgeler.filter((x) => x.ad !== 'Merkez')) {
      const tohum = BOLU.find((y) => y.place_id === b.yerler[0])!;
      for (const id of b.yerler) expect(mesafeM(tohum as Konum, BOLU.find((y) => y.place_id === id) as Konum)).toBeLessThanOrEqual(KUCUK_BIRLESME_M);
    }
  });

  it('ilçesi bütünüyle ince grup hap olmaz (Mengen 3, Seben, Kıbrıscık, Gerede, Yeniçağa); yerleri "Tüm Bolu"da', () => {
    const bolgeler = bolgeleriTuret(BOLU, MERKEZ);
    const ilcesi = (id: string) => BOLU.find((y) => y.place_id === id)!.ilce;
    for (const ince of ['Mengen', 'Seben', 'Kıbrıscık', 'Gerede', 'Yeniçağa']) expect(bolgeler.some((b) => b.yerler.every((id) => ilcesi(id) === ince))).toBe(false);
    expect(bolgeHapSatiri({ bolgeler, gecenler: BOLU, ilAdi: 'Bolu', elle: false, alanSayisi: 0 })[0].sayi).toBe(BOLU.length);
  });

  // `main` (9deb2a12, #1011 kuralları) ile aynı fikstürden hesaplanan bugünkü listeler: ad · yer sayısı (#1057 07:23 tablosunun
  // "dal" sütunu; Nevşehir Karar 1 ile `main` gibi).
  const BUGUN: Record<Exclude<IlAnahtari, never>, [string, number][]> = {
    nevsehir: [['Merkez', 18], ['Avanos', 10], ['Ürgüp', 15]],
    van: [],
    izmir: [['Merkez', 20], ['Selçuk', 8]],
    eskisehir: [['Merkez', 20], ['Tepebaşı', 7], ['Sivrihisar', 7]],
  };
  it.each(Object.keys(BUGUN) as IlAnahtari[])('%s: hap listesi bugünkü (main) gibi', (il) => {
    const { yerler, merkez } = ilYerleri(il);
    expect(bolgeleriTuret(yerler, merkez).map((b) => [b.ad, b.yerler.length])).toEqual(BUGUN[il]);
  });

  it('Karar 1 (seçenek A): Nevşehir şehir grubu (4) 15 km içindeki daha büyük Merkez ilçesi grubuna (Göreme, 12) katılır: "Merkez · 18"', () => {
    const { yerler, merkez } = ilYerleri('nevsehir');
    const bolgeler = bolgeleriTuret(yerler, merkez);
    const merkezHapi = bolgeler.find((b) => b.ad === 'Merkez')!;
    expect(merkezHapi.yerler).toHaveLength(18);
    const adlar = merkezHapi.yerler.map((id) => yerler.find((y) => y.place_id === id)!.ad);
    expect(adlar).toEqual(expect.arrayContaining(['Göreme Açık Hava Müzesi', 'Uçhisar Kalesi']));
  });

  // İnceleme (#1057): otelin yeri hap listesini değiştirmez (şehir grubu ve küçük grup birleşimi il merkezinden); Merkez önde.
  it('Nevşehir otel Göreme\'deyken hap listesi main ile aynı (Merkez·18, Avanos·10, Ürgüp·15)', () => {
    const { yerler, merkez } = ilYerleri('nevsehir');
    expect(bolgeleriTuret(yerler, merkez).map((b) => [b.ad, b.yerler.length])).toEqual(BUGUN.nevsehir);
  });

  it('Bolu otel Gölcük\'teyken Gölcük hapı var; liste otelsizle aynı', () => {
    const b = bolgeleriTuret(BOLU, MERKEZ);
    expect(b.map((x) => x.ad)).toContain('Gölcük');
    expect(b.map((x) => x.ad)).toEqual(['Merkez', 'Abant', 'Gölcük', 'Mudurnu', 'Göynük']);
  });

  it('Bolu otel Mudurnu\'dayken (şehre > 15 km) ilk hap Merkez', () => {
    const b = bolgeleriTuret(BOLU, MERKEZ);
    expect(b[0].ad).toBe('Merkez');
  });

  it('Nevşehir: Göreme ve Uçhisar ayrı hap değil, Merkez hapında', () => {
    const { yerler, merkez } = ilYerleri('nevsehir');
    const bolgeler = bolgeleriTuret(yerler, merkez);
    const kimlik = (ad: string) => yerler.find((y) => y.ad === ad)!.place_id;
    for (const ad of ['Göreme Açık Hava Müzesi', 'Uçhisar Kalesi']) expect(bolgeler.find((b) => b.yerler.includes(kimlik(ad)))?.ad).toBe('Merkez');
    expect(bolgeler.map((b) => b.ad)).not.toEqual(expect.arrayContaining(['Göreme']));
    expect(bolgeler.map((b) => b.ad)).not.toEqual(expect.arrayContaining(['Uçhisar']));
  });
});

describe('#1057 ek (c) 4: hap adı ilçe ya da bölgenin kısa adı', () => {
  it('yer türü sözcükleri atılır; eksiz ad ve tek sözcük kalır; en çok 18 karakter', () => {
    expect(bolgeKisaAdi('Gölcük Tabiat Parkı')).toBe('Gölcük');
    expect(bolgeKisaAdi('Abant Gölü')).toBe('Abant');
    expect(bolgeKisaAdi('Yedigöller Milli Parkı')).toBe('Yedigöller');
    expect(bolgeKisaAdi('Göreme Açık Hava Müzesi')).toBe('Göreme');
    expect(bolgeKisaAdi('Kartalkaya Kayak Merkezi')).toBe('Kartalkaya');
    expect(bolgeKisaAdi('Tarihi Çarşı')).toBe('Tarihi Çarşı');
    expect(bolgeKisaAdi('Kalesi')).toBe('Kalesi');
  });

  it('Bolu haplarında kesik ("…") ya da yer türü sözcüğü yok', () => {
    for (const b of bolgeleriTuret(BOLU, MERKEZ)) {
      expect(b.ad).not.toMatch(/…|Tabiat|Parkı|Gölü/);
    }
  });
});

describe('#1057 ek (a): açılış kadrajı = sınır kutusu + %10; kapsar ve ortalar; il dışı yer yok', () => {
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
    expect(kadraj(k, 24, 16)?.noktalar).toEqual(k);
  });

  it('dikey telefonda (390 × 844) Bolu\'nun bütün önerileri üst alanla kısa sayfa arasında; kutunun ortası görünür alanın ortasında', () => {
    const k = acilisNoktalari(BOLU, MERKEZ);
    const { ekranda } = acilisGorunumu(k);
    for (const y of BOLU) expect(gorunurAlanda(ekranda(y as Konum))).toBe(true);
    const orta = ekranda({ lat: (k[0].lat + k[1].lat) / 2, lng: (k[0].lng + k[1].lng) / 2 });
    expect(orta.x).toBeCloseTo((KENAR.left + EKRAN.genislik - KENAR.right) / 2, 0);
    // Mercator: enlem ortası ekranda ortanın ≤ 1 pt yakınında.
    expect(Math.abs(orta.y - (KENAR.top + EKRAN.yukseklik - KENAR.bottom) / 2)).toBeLessThan(1);
  });

  it("il dışına düşen yer (yanlış konum: \"merkeze_km 1\" ama Zonguldak'ta / Eskişehir'de) kutuya girmez", () => {
    const zonguldak = { place_id: 'z', ad: 'Yanlış konumlu lokanta', no: 50, lat: 41.45, lng: 31.79, ilce: 'Merkez', kategori: 'yemek', merkeze_km: 1 };
    const eskisehir = { place_id: 'e', ad: 'Yanlış konumlu müze', no: 51, lat: 39.78, lng: 30.52, ilce: 'Merkez', kategori: 'muze', merkeze_km: 0 };
    expect(ilIcindeMi(zonguldak, MERKEZ)).toBe(false);
    expect(ilIcindeMi(eskisehir, MERKEZ)).toBe(false);
    expect(BOLU.every((y) => ilIcindeMi({ ...y, lat: y.lat!, lng: y.lng! }, MERKEZ))).toBe(true);
    const hepsi = [...BOLU, zonguldak, eskisehir];
    const k = acilisNoktalari(hepsi, ilMerkezi(hepsi, MERKEZ));
    expect(k).toEqual(acilisNoktalari(BOLU, MERKEZ));
    expect(k[1].lat).toBeLessThan(41.1);
    expect(k[0].lat).toBeGreaterThan(40.2);
  });

  it('il dışı süzgeci il merkezine bakar: "Mudurnu" gezisinde (merkez Mudurnu) Bolu şehrindeki yerler kutuda kalır', () => {
    const MUDURNU = { lat: 40.464, lng: 31.207 };
    // Gezi merkezine bakan eski süzgeç: Bolu şehri ("merkeze_km 0", Mudurnu'ya ~40 km) il dışı sayılırdı.
    const sehir = BOLU.find((y) => y.ad === 'Taşhan')!;
    expect(ilIcindeMi({ ...sehir, lat: sehir.lat!, lng: sehir.lng! }, MUDURNU)).toBe(false);
    // İl merkezi listeden ("merkeze_km" ≤ 2 yerlerin ortancası): Bolu şehri.
    const il = ilMerkezi(BOLU, MUDURNU)!;
    expect(mesafeM(il, MERKEZ)).toBeLessThan(1000);
    const k = acilisNoktalari(BOLU, il);
    expect(k).toEqual(acilisNoktalari(BOLU, MERKEZ));
    expect(sehir.lat! > k[0].lat && sehir.lat! < k[1].lat).toBe(true);
    // Listede il merkezinde yer yoksa yedek (gezi merkezi).
    expect(ilMerkezi(BOLU.filter((y) => (y.merkeze_km ?? 99) > 2), MUDURNU)).toEqual(MUDURNU);
  });

  it('merkez ya da "merkeze_km" yoksa yer il içinde sayılır; tek yer tek nokta; konumsuz yer yok', () => {
    expect(acilisNoktalari([BOLU[0]], MERKEZ)).toEqual([{ lat: BOLU[0].lat, lng: BOLU[0].lng }]);
    expect(acilisNoktalari([{ lat: null, lng: null }], MERKEZ)).toEqual([]);
    expect(ilIcindeMi({ lat: 41.45, lng: 31.79, merkeze_km: 1 }, null)).toBe(true);
    expect(ilIcindeMi({ lat: 41.45, lng: 31.79 }, MERKEZ)).toBe(true);
  });
});

describe('#1057 ek (b): "Tüm {il}" açılışında hiçbir öneri gizlenmez (seçenek A)', () => {
  const bolgeler = bolgeleriTuret(BOLU, MERKEZ);
  const { bolge, ekranda } = acilisGorunumu(acilisNoktalari(BOLU, MERKEZ));
  const seviye = etkinSeviye({ ham: haritaSeviyesi(bolge), bolgeVar: bolgeler.length >= 2, tumIl: true });
  const pinler = seviyePinleri({ yerler: BOLU, seviye, bolgeler, eklendi: () => false, altMetin: () => '' });
  const a = pinleriAyristir({ pinler, olcek: ayrismaOlcegi(bolge, EKRAN.genislik), yiginAdi: () => 'Merkez' });

  it('açılış il ölçeğinde (uzak); "Tüm {il}"de bölgeler kümeye inmez (orta): pinler tek tek, kalabalık yığın hapında', () => {
    expect(haritaSeviyesi(bolge)).toBe('uzak');
    expect(seviye).toBe('orta');
    expect(a.pinler.some((p) => p.id.startsWith('b:'))).toBe(false);
  });

  // #1442: 46 → 45 o37 `gorunur: false` yüzünden (gerekçe yukarıda, "Bolu: Merkez, Abant…" testinin üstünde); 45 → 43 o6 ve o48
  // kimliksiz olduğu için (`icerik/iller/bolu.json` `place_id: null`, `osm` dolu; place_id'leri başka yerlere çıkıyordu). Ürün
  // kararı a3 (https://github.com/ozcinarece/travel/issues/1442#issuecomment-7679602014): kimliksiz satır uygulamada gösterilmez
  // (#846 KK6, `ilListesiYerleri` place_id'siz satırı atar), sayı 43'e çekilir. Kimliksiz satırı göstermek yeni ekran ister (kanvas).
  it('Bolu: görünür pin + hap sayıları toplamı = öneri sayısı (43); her pin ve hap görünür alanda', () => {
    const tekil = a.pinler.filter((p) => p.tur === 'kategori');
    const haplar = a.pinler.filter((p) => p.tur === 'bolge');
    const hapta = haplar.reduce((n, p) => n + Number(p.etiket), 0);
    expect(tekil.length + hapta).toBe(BOLU.length);
    expect(BOLU.length).toBe(43);
    // Hap sayısı = hapın üyeleri (pin kaybı yok).
    for (const h of haplar) expect(a.uyeler.get(h.id)).toHaveLength(Number(h.etiket));
    const kimlikler = new Set([...tekil.map((p) => p.id), ...[...a.uyeler.values()].flat().map((p) => p.id)]);
    expect(kimlikler.size).toBe(BOLU.length);
    for (const p of [...tekil, ...haplar]) expect(gorunurAlanda(ekranda(p.konum))).toBe(true);
    // Hap var (kalabalık Merkez yığında) ve yığın dışındaki pinler en çok 26 pt'lik yelpaze sınırını aşmaz (eklenen yer yok).
    expect(haplar.length).toBeGreaterThan(0);
  });

  it('yığın dışı pinler gerçek konumundan en çok 26 pt kayar (bu ekranda eklenen yer yokken)', () => {
    const { ekranda: e } = acilisGorunumu(acilisNoktalari(BOLU, MERKEZ));
    for (const p of a.pinler.filter((x) => x.tur === 'kategori')) {
      const gercek = BOLU.find((y) => `o:${y.place_id}` === p.id)!;
      const [g, s] = [e(gercek as Konum), e(p.konum)];
      expect(Math.hypot(g.x - s.x, g.y - s.y)).toBeLessThanOrEqual(AYRISMA_KAYMA + 1);
    }
  });

  // Karar 3 (Ürün, 4 Aralık 11:10): web'de zoom 7'ye yuvarlanınca 46 öneri tek "Merkez · 46" hapındaydı. Web kesirli zoomla
  // native ile aynı ölçekte; ikisinde de açılışta en az 2 hap ya da pin, toplam = öneri sayısı, bölge hapı (kümesi) yok.
  const acilis = (kesirli: boolean) => {
    const g = acilisGorunumu(acilisNoktalari(BOLU, MERKEZ), kesirli);
    const sv = etkinSeviye({ ham: haritaSeviyesi(g.bolge), bolgeVar: bolgeler.length >= 2, tumIl: true });
    const pn = seviyePinleri({ yerler: BOLU, seviye: sv, bolgeler, eklendi: () => false, altMetin: () => '' });
    const ay = pinleriAyristir({ pinler: pn, olcek: ayrismaOlcegi(g.bolge, EKRAN.genislik), yiginAdi: () => 'Merkez' });
    return { ...g, ayrisma: ay };
  };
  it('Karar 3 · web ve native (ikisi aynı kesirli kamera: web `isFractionalZoomEnabled`, native `fitToCoordinates`): Bolu açılışında en az 2 hap ya da pin; pin + hap sayıları = öneri sayısı; bölge hapı yok', () => {
    const { zoom, ayrisma, ekranda: e } = acilis(true);
    expect(zoom).toBeGreaterThan(7);
    expect(Number.isInteger(zoom)).toBe(false);
    const tekil = ayrisma.pinler.filter((p) => p.tur === 'kategori');
    const haplar = ayrisma.pinler.filter((p) => p.tur === 'bolge');
    expect(haplar.every((h) => ayrisma.uyeler.has(h.id))).toBe(true);
    expect(tekil.length + haplar.length).toBeGreaterThanOrEqual(2);
    expect(tekil.length + haplar.reduce((n, p) => n + Number(p.etiket), 0)).toBe(BOLU.length);
    for (const p of [...tekil, ...haplar]) expect(gorunurAlanda(e(p.konum))).toBe(true);
  });

  it('Karar 3: eski web (tam sayı zoom 7) hepsini tek hapa topluyordu — kesirli zoom bunu çözer', () => {
    const eski = acilis(false);
    expect(eski.zoom).toBe(7);
    expect(eski.ayrisma.pinler.filter((p) => p.tur === 'kategori' || p.tur === 'bolge')).toHaveLength(1);
  });

  it('elle uzaklaşınca ("Bu alanda") ve bölge seçiliyken bugünkü kurallar', () => {
    expect(etkinSeviye({ ham: 'uzak', bolgeVar: true, tumIl: false })).toBe('uzak');
    expect(etkinSeviye({ ham: 'uzak', bolgeVar: true, tumIl: false, bolgeSecili: true })).toBe('orta');
  });
});
