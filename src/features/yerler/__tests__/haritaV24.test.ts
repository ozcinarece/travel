// #835 (UX önerileri kanvası r38 "Harita v24 · ONAYLI"): bölünmüş harita–liste düzeninin saf kuralları — bölge türetme (KK2),
// alan süzme (KK3), kategori süzme (KK5), pin biçimi / çakışma sırası / satır ↔ pin eşleşmesi (KK4, KK6) ve satır metni (KK6).
import { describe, expect, it } from '@jest/globals';

import { pinZ } from '@/components/harita/geo';
import type { HaritaBolgesi } from '@/components/harita/tipler';
import { alandakiler, bolgedekiler, bolgeHapSatiri, bolgeleriTuret, EN_AZ_BOLGE_YERI, EN_COK_BOLGE, gecerliBolge, gorunumKm, gorunurPinler, ilListesiYerleri, kategoriyeGore, numaraAta, oneriSayisi, oneriSekmesiSec, oneriYerleri, otelPini, pinBicimi, pinYeri, satirAltMetni, siraZ, sureMetni, type V24Yer } from '@/features/yerler/haritaV24';
import { hizliCipSecili, TURISTIK, VARSAYILAN_FILTRE } from '@/features/yerler/filtre';
import { kategoriEtiketi } from '@/lib/kategori';
import { seviyePinleri } from '@/features/yerler/haritaV32';
import { pinErisimEtiketi } from '@/features/yerler/yerEkleV18';

import boluIl from '../../../../icerik/iller/bolu.json';

/** Ad, sınır ve sıra kurallarının testleri küçük listelerle: #975 eşiği (6 yer) burada 1; eşik kendi `describe`'ında. */
const turet1 = (y: readonly V24Yer[], m: Parameters<typeof bolgeleriTuret>[1]) => bolgeleriTuret(y, m, 1);

// Bolu: merkez 40.735, 31.607. Gölcük ~13 km güney; Abant ~30 km batı (Mudurnu ilçesi); Mudurnu ~50 km batı; Yedigöller ~40 km kuzey.
const MERKEZ = { lat: 40.735, lng: 31.607 };
const yer = (no: number, ad: string, lat: number, lng: number, ilce: string | null, kategori = 'doga'): V24Yer => ({ place_id: `p${no}`, ad, no, lat, lng, ilce, kategori });
const BOLU: V24Yer[] = [
  yer(1, 'Abant Gölü', 40.61, 31.28, 'Mudurnu'),
  yer(2, 'Gölcük Tabiat Parkı', 40.66, 31.63, 'Merkez'),
  yer(3, 'Yedigöller Milli Parkı', 40.94, 31.75, 'Merkez'),
  yer(4, 'Mudurnu Tarihi Evleri', 40.47, 31.21, 'Mudurnu', 'tarih'),
  yer(5, 'Kökez Çarşısı', 40.736, 31.61, 'Merkez', 'carsi'),
  yer(6, 'Mengen Aşçısı', 40.738, 31.605, 'Merkez', 'yemek'),
  yer(7, 'Yedigöller Kamp', 40.945, 31.76, 'Merkez'),
  yer(8, 'Konumsuz', null as unknown as number, null as unknown as number, 'Merkez'),
];

describe('KK2 · bölge türetme', () => {
  it('önce ilçe; ilçe içinde tohuma > 15 km yer ayrı grup; "Merkez" ilçesinde ilçe adı otele en yakın gruba; Merkez önde', () => {
    const b = turet1(BOLU, MERKEZ);
    expect(b.map((x) => x.ad)).toEqual(['Merkez', 'Abant Gölü', 'Yedigöller Milli…', 'Mudurnu']);
    expect(b[0].yerler).toEqual(['p2', 'p5', 'p6']);
    expect(b.find((x) => x.ad === 'Yedigöller Milli…')?.yerler).toEqual(['p3', 'p7']);
  });

  it('aynı ilçede iki grup: adı ilçeyi içeren yerin grubu ilçe adını, diğeri en önemli yerinin tam adını (≤ 18) alır', () => {
    const b = turet1(BOLU, null);
    expect(b.map((x) => x.ad)).toEqual(['Abant Gölü', 'Merkez', 'Yedigöller Milli…', 'Mudurnu']);
    expect(b.map((x) => x.yerler[0])).toEqual(['p1', 'p2', 'p3', 'p4']);
  });

  it('sıfatla başlayan ad kesilmez: "Tarihi Çarşı" (ilk sözcük değil, tam ad)', () => {
    const b = turet1([yer(1, 'Ulu Cami', 40.0, 31.0, 'A'), yer(2, 'Tarihi Çarşı', 40.5, 31.0, 'A')], null);
    expect(b.map((x) => x.ad)).toEqual(['A', 'Tarihi Çarşı']);
  });

  it('otel başka ilçede ve "Merkez" ilçesi varken iki "Merkez" çıkmaz: otelin grubu ilçe adını korur', () => {
    const otel = { lat: 40.5, lng: 31.0 };
    const b = turet1([yer(1, 'Saat Kulesi', 40.0, 31.0, 'Merkez'), yer(2, 'Göl Kıyısı', 40.5, 31.0, 'Gölyaka')], otel);
    expect(b.map((x) => x.ad)).toEqual(['Merkez', 'Gölyaka']);
    expect(b.filter((x) => x.ad === 'Merkez')).toHaveLength(1);
  });

  it('otel başka ilçede, "Merkez" adlı bölge yoksa otelin grubu "Merkez" olur ve önde', () => {
    const otel = { lat: 40.5, lng: 31.0 };
    const b = turet1([yer(1, 'Saat Kulesi', 40.0, 31.0, 'Odunpazarı'), yer(2, 'Göl Kıyısı', 40.5, 31.0, 'Gölyaka')], otel);
    expect(b.map((x) => x.ad)).toEqual(['Merkez', 'Odunpazarı']);
  });

  it('aynı ad iki grupta: sonraki grup en önemli yerinin adıyla', () => {
    const b = turet1([yer(1, 'Abant Gölü', 40.0, 31.0, null), yer(2, 'Abant Gölü', 40.5, 31.0, 'Abant Gölü'), yer(3, 'Abant Köyü', 40.51, 31.0, 'Abant Gölü')], null);
    expect(new Set(b.map((x) => x.ad)).size).toBe(b.length);
  });

  it('zincirleme yok: 10 km arayla 6 yer (50 km) tek bölge olmaz; grupta her yer tohuma ≤ 15 km', () => {
    const zincir = Array.from({ length: 6 }, (_, i) => yer(i + 1, `Durak ${i + 1}`, 40 + i * 0.09, 31, 'X'));
    const b = turet1(zincir, null);
    expect(b.length).toBeGreaterThanOrEqual(3);
    expect(b[0].yerler).toEqual(['p1', 'p2']);
  });

  it('0 ya da 1 yer, tek grup: bölge yok; en çok 6 bölge', () => {
    expect(turet1([], MERKEZ)).toEqual([]);
    expect(turet1([yer(1, 'A', 40.7, 31.6, 'X')], MERKEZ)).toEqual([]);
    expect(turet1([yer(1, 'A', 40.7, 31.6, 'X'), yer(2, 'B', 40.71, 31.6, 'X')], null)).toEqual([]);
    expect(turet1([yer(1, 'Abant Gölü', 40.61, 31.28, null), yer(2, 'Gölcük', 40.95, 31.75, null)], null).map((b) => b.ad)).toEqual(['Abant Gölü', 'Gölcük']);
    const cok = Array.from({ length: 9 }, (_, i) => yer(i + 1, `Yer${i}`, 40 + i * 0.5, 31, `Ilce${i}`));
    expect(turet1(cok, null)).toHaveLength(EN_COK_BOLGE);
  });

  it('hap satırı: "Tüm {il} · N" (#1038: konumsuz da sayılır, listedeki öneriyle aynı) + "Ad · N"; sayılar kategoriye göre, 0 olan bölge yok', () => {
    const bolgeler = turet1(BOLU, MERKEZ);
    const hepsi = bolgeHapSatiri({ bolgeler, gecenler: BOLU, ilAdi: 'Bolu', elle: false, alanSayisi: 0 });
    expect(hepsi.map((h) => h.metin)).toEqual(['Tüm Bolu · 8', 'Merkez · 3', 'Abant Gölü · 1', 'Yedigöller Milli… · 2', 'Mudurnu · 1']);
    const yemek = bolgeHapSatiri({ bolgeler, gecenler: kategoriyeGore(BOLU, 'yemek'), ilAdi: 'Bolu', elle: false, alanSayisi: 0 });
    expect(yemek.map((h) => h.metin)).toEqual(['Tüm Bolu · 1', 'Merkez · 1']);
    expect(yemek[1].noktalar).toEqual([{ lat: 40.738, lng: 31.605 }]);
    // Bölge seçiliyken kategori o bölgeyi 0'a indirirse seçim "Tüm"e döner.
    const abant = bolgeler.find((x) => x.ad === 'Abant Gölü')!.id;
    expect(gecerliBolge(abant, hepsi)).toBe(abant);
    expect(gecerliBolge(abant, yemek)).toBe('tum');
    expect(gecerliBolge('tum', yemek)).toBe('tum');
  });

  it('#1038 KK2 · KK3: hap sayısı = o hap seçiliyken listedeki öneri sayısı; eklenen yer ikisinden birlikte düşer', () => {
    const bolgeler = turet1(BOLU, MERKEZ);
    const kontrol = (listede: (id: string) => boolean) => {
      const haplar = bolgeHapSatiri({ bolgeler, gecenler: BOLU, ilAdi: 'Bolu', elle: false, alanSayisi: 0, listede });
      // Her hap için: liste = o hapın satırları (`bolgedekiler`), başlık sayısı = `oneriSayisi` — hapla aynı.
      for (const h of haplar) expect(h.sayi).toBe(oneriSayisi(bolgedekiler(BOLU, bolgeler, h.id), listede));
      return haplar;
    };
    expect(kontrol(() => false)[0].metin).toBe('Tüm Bolu · 8');
    // Merkez'den bir yer eklendi ("Eklendi" satırı listede kalır ama öneri sayılmaz): Tüm ve Merkez birlikte 1 azalır.
    const eklendi = kontrol((id) => id === 'p5');
    expect(eklendi.map((h) => h.metin)).toEqual(['Tüm Bolu · 7', 'Merkez · 2', 'Abant Gölü · 1', 'Yedigöller Milli… · 2', 'Mudurnu · 1']);
    // #1051 KK1: bölgenin bütün yerleri eklenince hap gizlenir (aşağıdaki testte ayrıntı).
    expect(kontrol((id) => id === 'p1').some((h) => h.metin.startsWith('Abant'))).toBe(false);
    // Konumsuz yer pin olmaz ama "Tüm" sayısında ve listede.
    expect(oneriSayisi(bolgedekiler(BOLU, bolgeler, 'tum'), () => false)).toBe(8);
  });

  it('#1051 KK1: önerisi 0 olan bölge hapı gizlenir, seçiliyse seçim "Tüm {il}"e geçer; "Tüm {il}" ve "Bu alanda" 0\'da kalır', () => {
    const bolgeler = turet1(BOLU, MERKEZ);
    const abant = bolgeler.find((x) => x.ad === 'Abant Gölü')!.id;
    // Abant'ın tek yeri (p1) eklendi: "Eklendi" satırı gecenler'de kalsa da öneri 0 → hap yok, seçim "Tüm".
    const haplar = bolgeHapSatiri({ bolgeler, gecenler: BOLU, ilAdi: 'Bolu', elle: false, alanSayisi: 0, listede: (id) => id === 'p1' });
    expect(haplar.map((h) => h.metin)).toEqual(['Tüm Bolu · 7', 'Merkez · 3', 'Yedigöller Milli… · 2', 'Mudurnu · 1']);
    expect(gecerliBolge(abant, haplar)).toBe('tum');
    // Başka bölge seçiliyken seçim korunur.
    const merkez = bolgeler.find((x) => x.ad === 'Merkez')!.id;
    expect(gecerliBolge(merkez, haplar)).toBe(merkez);
    // Her şey eklendi: yalnız "Tüm Bolu · 0"; elle gezinmede "Bu alanda · 0" ve "Tüm Bolu · 0" kalır, bölge hapı yok.
    const hepsiEkli = () => true;
    expect(bolgeHapSatiri({ bolgeler, gecenler: BOLU, ilAdi: 'Bolu', elle: false, alanSayisi: 0, listede: hepsiEkli }).map((h) => h.metin)).toEqual(['Tüm Bolu · 0']);
    expect(bolgeHapSatiri({ bolgeler, gecenler: BOLU, ilAdi: 'Bolu', elle: true, alanSayisi: 0, listede: hepsiEkli }).map((h) => h.metin)).toEqual(['Bu alanda · 0', 'Tüm Bolu · 0']);
    expect(bolgeHapSatiri({ bolgeler: [], gecenler: BOLU, ilAdi: null, elle: false, alanSayisi: 0, listede: hepsiEkli }).map((h) => h.metin)).toEqual(['Bu alanda · 0']);
  });

  it('#1100 KK1 · KK2: seçili bölgenin hapı 0\'da da kalır (seçim korunur); seçili olmayan 0\'lı hap ve geçen yeri olmayan bölge gizli', () => {
    const bolgeler = turet1(BOLU, MERKEZ);
    const abant = bolgeler.find((x) => x.ad === 'Abant Gölü')!.id;
    const merkez = bolgeler.find((x) => x.ad === 'Merkez')!.id;
    const listede = (id: string) => id === 'p1';
    const satir = (secili: string | null) => bolgeHapSatiri({ bolgeler, gecenler: BOLU, ilAdi: 'Bolu', elle: false, alanSayisi: 0, listede, secili });
    // KK1: Abant seçiliyken tek yeri eklendi → "Abant Gölü · 0" kalır, seçim Abant'ta.
    const seciliyken = satir(abant);
    expect(seciliyken.map((h) => h.metin)).toEqual(['Tüm Bolu · 7', 'Merkez · 3', 'Abant Gölü · 0', 'Yedigöller Milli… · 2', 'Mudurnu · 1']);
    expect(gecerliBolge(abant, seciliyken)).toBe(abant);
    // KK2: başka hap seçili (ya da elle gezinme: `secili` verilmez) → 0'lı hap yok.
    expect(satir(merkez).some((h) => h.metin.startsWith('Abant'))).toBe(false);
    expect(satir(null).some((h) => h.metin.startsWith('Abant'))).toBe(false);
    // Kategori değişti, bölgede geçen yer yok: seçili de olsa hap yok, seçim "Tüm" (KK2 · KK5 v24).
    const abantsiz = BOLU.filter((y) => y.place_id !== 'p1');
    const kategorisiz = bolgeHapSatiri({ bolgeler, gecenler: abantsiz, ilAdi: 'Bolu', elle: false, alanSayisi: 0, listede, secili: abant });
    expect(kategorisiz.some((h) => h.id === abant)).toBe(false);
    expect(gecerliBolge(abant, kategorisiz)).toBe('tum');
  });
});

const bolge = (lat: number, lng: number, d: number): HaritaBolgesi => ({ merkez: { lat, lng }, latDelta: d, lngDelta: d, yaricapM: 0, zoom: 12 });

describe('#975 · ince bölge hap olmaz', () => {
  // İlçe başına tek nokta çevresinde (≤ 1 km) n yer: ilçe tek grup.
  const ilce = (ad: string, lat: number, n: number, ilkNo: number) =>
    Array.from({ length: n }, (_, i) => yer(ilkNo + i, `${ad} yeri ${i + 1}`, lat + i * 0.001, 31, ad));

  it('KK1: en az 6 konumlu yer; 5 yerli grup elenir (konumsuz sayılmaz), "Merkez" de', () => {
    expect(EN_AZ_BOLGE_YERI).toBe(6);
    const yerler = [...ilce('Merkez', 40.0, 5, 1), yer(6, 'Konumsuz', null as unknown as number, null as unknown as number, 'Merkez'), ...ilce('Göynük', 40.5, 6, 7), ...ilce('Mudurnu', 41.0, 7, 13)];
    const b = bolgeleriTuret(yerler, { lat: 40.0, lng: 31 });
    expect(b.map((x) => [x.ad, x.yerler.length])).toEqual([['Göynük', 6], ['Mudurnu', 7]]);
  });

  it('KK2: elenen grubun yerleri "Tüm {il}"de ve haritada kalır; hiçbir yer kaybolmaz', () => {
    const yerler = [...ilce('Seben', 40.0, 2, 1), ...ilce('Göynük', 40.5, 6, 3), ...ilce('Mudurnu', 41.0, 6, 9)];
    const b = bolgeleriTuret(yerler, null);
    expect(b.map((x) => x.ad)).toEqual(['Göynük', 'Mudurnu']);
    expect(bolgedekiler(yerler, b, 'tum')).toHaveLength(14);
    // Uzak (il) seviyede: kalın gruplar küme, elenen grubun yerleri kendi pininde; toplam yer kaybolmaz.
    const uzak = seviyePinleri({ yerler, seviye: 'uzak', bolgeler: b, eklendi: () => false, altMetin: () => '' });
    expect(uzak.map((p) => `${p.tur}:${p.id}`)).toEqual([`bolge:b:${b[0].id}`, `bolge:b:${b[1].id}`, 'kategori:o:p1', 'kategori:o:p2']);
    expect(uzak.reduce((n, p) => n + (p.tur === 'bolge' ? Number(p.etiket) : 1), 0)).toBe(14);
    expect(bolgeHapSatiri({ bolgeler: b, gecenler: yerler, ilAdi: 'Bolu', elle: false, alanSayisi: 0 }).map((h) => h.metin)).toEqual(['Tüm Bolu · 14', 'Göynük · 6', 'Mudurnu · 6']);
  });

  it('KK1: tek grup kalırsa ya da hepsi inceyse hap yok', () => {
    expect(bolgeleriTuret([...ilce('A', 40.0, 6, 1), ...ilce('B', 40.5, 5, 7)], null)).toEqual([]);
    expect(bolgeleriTuret([...ilce('A', 40.0, 5, 1), ...ilce('B', 40.5, 5, 6), ...ilce('C', 41.0, 2, 11)], null)).toEqual([]);
  });

  it('KK3: 6 hap sınırı eşikten SONRA: önde duran ince gruplar 6 kalın grubun yerini almaz', () => {
    const ince = Array.from({ length: 6 }, (_, i) => ilce(`Ince${i}`, 38 + i * 0.5, 1, i + 1)).flat();
    const kalin = Array.from({ length: 7 }, (_, i) => ilce(`Kalin${i}`, 42 + i * 0.5, 6, 100 + i * 10)).flat();
    const b = bolgeleriTuret([...ince, ...kalin], null);
    expect(b).toHaveLength(EN_COK_BOLGE);
    expect(b.map((x) => x.ad)).toEqual(['Kalin0', 'Kalin1', 'Kalin2', 'Kalin3', 'Kalin4', 'Kalin5']);
  });

  it('KK4: Bolu dosyası (#973): yalnız ≥ 6 yerli ilçe hap; Seben, Kıbrıscık, Gerede gibi ince ilçeler "Tüm Bolu"da', () => {
    // Dosyada konum yok (yükleme anında gelir): her ilçeye ayrı bir nokta, ilçe içi ≤ 1 km (ilçe tek grup).
    const ilceler = [...new Set(boluIl.oneriler.map((o) => o.ilce))];
    const yerler: V24Yer[] = boluIl.oneriler.map((o, i) => ({ place_id: `b${o.sira}`, ad: o.ad, no: o.sira, lat: 39 + ilceler.indexOf(o.ilce) * 0.5 + (i % 10) * 0.001, lng: 31, ilce: o.ilce, kategori: o.kategori }));
    const sayi = (ad: string) => yerler.filter((y) => y.ilce === ad).length;
    const b = bolgeleriTuret(yerler, null);
    expect(b.length).toBeGreaterThanOrEqual(2);
    for (const x of b) expect(x.yerler.length).toBeGreaterThanOrEqual(EN_AZ_BOLGE_YERI);
    expect(b.map((x) => x.ad).sort()).toEqual(ilceler.filter((a) => sayi(a) >= EN_AZ_BOLGE_YERI).sort());
    for (const ince of ['Seben', 'Kıbrıscık', 'Gerede']) if (ilceler.includes(ince) && sayi(ince) < EN_AZ_BOLGE_YERI) expect(b.map((x) => x.ad)).not.toContain(ince);
    expect(bolgedekiler(yerler, b, 'tum')).toHaveLength(yerler.length);
    // Dosyada gerçekten ince ilçe var (test boşa geçmesin) ve uzak seviyede hepsi haritada: küme sayıları + tekil pinler.
    expect(ilceler.some((a) => sayi(a) < EN_AZ_BOLGE_YERI)).toBe(true);
    const uzak = seviyePinleri({ yerler, seviye: 'uzak', bolgeler: b, eklendi: () => false, altMetin: () => '' });
    expect(uzak.reduce((n, p) => n + (p.tur === 'bolge' ? Number(p.etiket) : 1), 0)).toBe(yerler.length);
  });
});

describe('KK3 · elle gezinme ve alan süzme', () => {
  it('görünen alandaki yerler (sıra korunur, konumsuz yok); bölge yoksa hepsi', () => {
    expect(alandakiler(BOLU, bolge(40.736, 31.607, 0.02)).map((y) => y.place_id)).toEqual(['p5', 'p6']);
    expect(alandakiler(BOLU, null)).toHaveLength(8);
  });

  it('elle gezinmede ilk hap "Bu alanda · N", "Tüm {il}" ikinci (geri dönüş); il listesi yoksa (KK10) yalnız "Bu alanda"', () => {
    const bolgeler = turet1(BOLU, MERKEZ);
    expect(bolgeHapSatiri({ bolgeler, gecenler: BOLU, ilAdi: 'Bolu', elle: true, alanSayisi: 2 }).slice(0, 2).map((h) => h.metin)).toEqual(['Bu alanda · 2', 'Tüm Bolu · 8']);
    expect(bolgeHapSatiri({ bolgeler: [], gecenler: BOLU, ilAdi: null, elle: false, alanSayisi: 5 }).map((h) => h.metin)).toEqual(['Bu alanda · 5']);
  });

  it('seçili bölgenin yerleri; tüm/alan hepsi', () => {
    const bolgeler = turet1(BOLU, MERKEZ);
    expect(bolgedekiler(BOLU, bolgeler, bolgeler[0].id).map((y) => y.place_id)).toEqual(['p2', 'p5', 'p6']);
    expect(bolgedekiler(BOLU, bolgeler, 'tum')).toHaveLength(8);
  });
});

describe('KK5 · kategori süzme', () => {
  it('Hepsi (null) ya da tek kategori; sıra korunur', () => {
    expect(kategoriyeGore(BOLU, null)).toHaveLength(8);
    expect(kategoriyeGore(BOLU, 'doga').map((y) => y.no)).toEqual([1, 2, 3, 7, 8]);
  });
});

describe('KK4 · pinler', () => {
  it('tüm il ya da > 25 km alan: daire; yakın görünüm: isimli hap', () => {
    expect(pinBicimi(true, bolge(40.7, 31.6, 0.05))).toBe('daire');
    expect(pinBicimi(false, bolge(40.7, 31.6, 0.5))).toBe('daire');
    expect(pinBicimi(false, bolge(40.7, 31.6, 0.1))).toBe('hap');
    expect(gorunumKm(bolge(40.7, 31.6, 0.1))).toBeCloseTo(11.1, 0);
    // Eşik çevresinde (±3 km) önceki biçim korunur.
    const b26 = bolge(40.7, 31.6, 26 / 111.32);
    expect(pinBicimi(false, b26)).toBe('daire');
    expect(pinBicimi(false, b26, 'hap')).toBe('hap');
    expect(pinBicimi(false, bolge(40.7, 31.6, 24 / 111.32), 'daire')).toBe('daire');
    expect(pinBicimi(false, bolge(40.7, 31.6, 20 / 111.32), 'daire')).toBe('hap');
  });

  // #964: öneri pinleri artık numarasız kategori pini (`seviyePinleri`); görünür alan, çizim sırası ve kimlik kuralları aynı.
  const v37Pinleri = (yerler: readonly V24Yer[], eklendi: (id: string) => boolean = () => false) => seviyePinleri({ yerler, seviye: 'orta', bolgeler: [], eklendi, altMetin: () => '' });

  it('görünen alanın dışındaki pinler (yarım ekran payla) elenir; korunan (seçili) pin kalır', () => {
    const pinler = v37Pinleri(BOLU);
    const dar = bolge(40.736, 31.607, 0.02);
    expect(gorunurPinler(pinler, dar, new Set()).map((p) => p.id)).toEqual(['o:p5', 'o:p6']);
    expect(gorunurPinler(pinler, dar, new Set(['o:p1'])).map((p) => p.id)).toEqual(['o:p1', 'o:p5', 'o:p6']);
    expect(gorunurPinler(pinler, null, new Set())).toHaveLength(7);
  });

  it('kimlik o:<place_id>; küme yok; liste sırası önde olan üstte (numara görünmez); tamsayı z; seçili ve otel üstte', () => {
    const pinler = v37Pinleri(BOLU.slice(0, 3));
    expect(pinler.map((p) => [p.id, p.tur, p.etiket])).toEqual([
      ['o:p1', 'kategori', undefined],
      ['o:p2', 'kategori', undefined],
      ['o:p3', 'kategori', undefined],
    ]);
    expect(pinZ(pinler[0])).toBeGreaterThan(pinZ(pinler[1]));
    expect(pinZ(pinler[1])).toBeGreaterThan(pinZ(pinler[2]));
    expect(siraZ(1)).toBeGreaterThan(siraZ(12));
    for (const pz of pinler.map(pinZ)) expect(Number.isInteger(pz)).toBe(true);
    expect([1, 2, 9, 10, 11, 999, 1500].map(siraZ)).toEqual([999, 998, 991, 990, 989, 1, 1]);
    expect(pinZ({ ...pinler[2], secili: true })).toBeGreaterThan(pinZ(pinler[0]));
    expect(pinZ(otelPini('otel:1', { lat: 0, lng: 0 }, 'daire'))).toBeGreaterThan(pinZ(pinler[0]));
  });

  it('ad pinde tam (kısaltma çizimde), ekran okuyucu yalnız adla; konumsuz yer pinsiz', () => {
    const pinler = v37Pinleri(BOLU, (id) => id === 'p5');
    expect(pinler).toHaveLength(7);
    expect(pinler[0]).toMatchObject({ tur: 'kategori', hapMetin: 'Abant Gölü' });
    expect(pinErisimEtiketi(pinler[0])).toBe('Abant Gölü');
    expect(pinler.find((p) => p.id === 'o:p5')?.hapRozet).toBe('tik');
  });

  it('satır ↔ pin eşleşmesi: pin kimliği satırın yerine döner', () => {
    const pinler = v37Pinleri(BOLU);
    expect(pinler.map((p) => pinYeri(p.id))).toEqual(BOLU.filter((y) => typeof y.lat === 'number').map((y) => y.place_id));
    expect(pinYeri('otel:1')).toBeNull();
    expect(pinYeri('g:5')).toBeNull();
  });

});

describe('KK6 · satır metni', () => {
  const OTEL = { lat: 40.735, lng: 31.607 };
  it('"kategori · otele X km · ~Y dk" — kuş uçuşu, tahmin modeli (40 dk üstü araç)', () => {
    expect(satirAltMetni('Yemek', { lat: 40.738, lng: 31.605 }, OTEL, null)).toMatch(/^Yemek · otele \d{3} m · ~\d dk$/);
    expect(satirAltMetni('Yemek', { lat: 40.745, lng: 31.607 }, OTEL, null)).toMatch(/^Yemek · otele 1 km · ~\d+ dk$/);
    expect(satirAltMetni('Doğa', { lat: 40.61, lng: 31.28 }, OTEL, null)).toMatch(/^Doğa · otele 31 km · ~1 sa \d+ dk$/);
  });
  it('otel yoksa "merkeze X km", süre yok; konum yoksa yalnız kategori', () => {
    expect(satirAltMetni('Doğa', { lat: 40.66, lng: 31.63 }, null, MERKEZ)).toBe('Doğa · merkeze 9 km');
    expect(satirAltMetni('Doğa', { lat: null, lng: null }, OTEL, MERKEZ)).toBe('Doğa');
  });
  it('süre biçimi', () => {
    expect(sureMetni(OTEL, OTEL)).toBe('~1 dk');
    expect(sureMetni(OTEL, { lat: 40.745, lng: 31.607 })).toBe('~19 dk');
  });
});

describe('il listesi → düzen yerleri', () => {
  it('#846 KK6: numara `sira` sırası; kimliksiz yer düşer ve numara tüketmez (1, 2 — atlama yok)', () => {
    const y = ilListesiYerleri(
      [
        { place_id: 'b', ad: 'B', sira: 2, lat: 1, lng: 1, ilce: null, kategori: 'yemek', primary_type: null },
        { place_id: null, ad: 'X', sira: 1, lat: 1, lng: 1, ilce: null, kategori: 'doga', primary_type: null },
        { place_id: 'c', ad: 'C', sira: 3, lat: 1, lng: 1, ilce: null, kategori: 'doga', primary_type: null },
      ],
      (k) => k.toUpperCase(),
    );
    expect(y.map((x) => [x.place_id, x.no, x.kategoriAdi])).toEqual([
      ['b', 1, 'YEMEK'],
      ['c', 2, 'DOGA'],
    ]);
  });
});

// #835 KK10: il listesi yayında olmayan yerde eldeki Google önerileri aynı satır ve pin biçimiyle; bölge hapı yalnız "Bu alanda".
describe('KK10 · Google önerileri (il listesi yok)', () => {
  const g = (id: string, ad: string, lat: number | null, lng: number | null, primary_type: string | null) => ({ place_id: id, ad, lat, lng, primary_type });
  const ONERILER = [
    g('ChIJ-a', 'Kale', 40.736, 31.61, 'castle'),
    g('ChIJ-b', 'Konumsuz Müze', null, null, 'museum'),
    g('ChIJ-c', 'Göl Lokantası', 40.738, 31.605, 'restaurant'),
    g('ChIJ-a', 'Kale (tekrar)', 40.736, 31.61, 'castle'),
    g('ChIJ-d', 'Uzak Şelale', 40.94, 31.75, 'tourist_attraction'),
  ];

  it('numara verilen sıra (1\'den, konumsuz ve tekrar numara tüketmez); kategori Google tipinden; ilçe yok', () => {
    const yerler = oneriYerleri(ONERILER, kategoriEtiketi);
    expect(yerler.map((y) => [y.place_id, y.no, y.kategoriAdi])).toEqual([
      ['ChIJ-a', 1, 'Kale'],
      ['ChIJ-c', 2, 'Restoran'],
      ['ChIJ-d', 3, 'Gezilecek yer'],
    ]);
    expect(yerler.every((y) => y.ilce === null && y.kategori === null)).toBe(true);
    // İl adı yoksa bölge hapı yok: bölgeler verilse de hap satırı yalnız "Bu alanda".
    expect(bolgeHapSatiri({ bolgeler: turet1(yerler, MERKEZ), gecenler: yerler, ilAdi: null, elle: true, alanSayisi: 3 }).map((h) => h.metin)).toEqual(['Bu alanda · 3']);
  });

  it('satır ↔ pin eşleşmesi: kimlik o:<place_id>, numara yok; satır metni', () => {
    const yerler = oneriYerleri(ONERILER, kategoriEtiketi);
    const pinler = seviyePinleri({ yerler, seviye: 'orta', bolgeler: [], eklendi: (id) => id === 'ChIJ-c', altMetin: () => '' });
    expect(pinler.map((p) => [pinYeri(p.id), p.etiket, p.hapRozet, p.hapMetin])).toEqual([
      ['ChIJ-a', undefined, undefined, 'Kale'],
      ['ChIJ-c', undefined, 'tik', 'Göl Lokantası'],
      ['ChIJ-d', undefined, undefined, 'Uzak Şelale'],
    ]);
    expect(pinErisimEtiketi(pinler[1])).toBe('Göl Lokantası, listende');
    expect(satirAltMetni(yerler[1].kategoriAdi, yerler[1], null, MERKEZ)).toBe('Restoran · merkeze 374 m');
  });

  it('bölge hapı yalnız "Bu alanda · N": N görünen alandaki öneri sayısı (seçili sekmeye göre); "Tüm" ve bölge yok', () => {
    const yerler = oneriYerleri(ONERILER, kategoriEtiketi);
    const alan = alandakiler(yerler, bolge(40.737, 31.607, 0.02));
    expect(alan.map((y) => y.place_id)).toEqual(['ChIJ-a', 'ChIJ-c']);
    const haplar = bolgeHapSatiri({ bolgeler: [], gecenler: yerler, ilAdi: null, elle: true, alanSayisi: alan.length });
    expect(haplar.map((h) => [h.id, h.metin])).toEqual([['alan', 'Bu alanda · 2']]);
    // Sekme seçimi (ör. yalnız yemek) sayıyı düşürür.
    const yemek = oneriYerleri(ONERILER.filter((y) => y.primary_type === 'restaurant'), kategoriEtiketi);
    expect(bolgeHapSatiri({ bolgeler: [], gecenler: yemek, ilAdi: null, elle: false, alanSayisi: alandakiler(yemek, bolge(40.737, 31.607, 0.02)).length }).map((h) => h.metin)).toEqual(['Bu alanda · 1']);
  });

  it('numara oturum boyu ilk görülme sırası: sonradan gelenler sona; sekme yalnız süzer (numara değişmez, liste numara sırasında)', () => {
    const ilk = numaraAta(new Map(), [{ place_id: 'ChIJ-d' }, { place_id: 'ChIJ-a' }, { place_id: 'ChIJ-a' }]);
    expect([...ilk]).toEqual([['ChIJ-d', 1], ['ChIJ-a', 2]]);
    expect(numaraAta(ilk, [{ place_id: 'ChIJ-a' }])).toBe(ilk);
    const sonra = numaraAta(ilk, [{ place_id: 'ChIJ-c' }, { place_id: 'ChIJ-d' }]);
    expect([...sonra]).toEqual([['ChIJ-d', 1], ['ChIJ-a', 2], ['ChIJ-c', 3]]);
    // Yemek sekmesi: yalnız lokanta, numarası 3 kalır; tüm liste numara sırasında, numarasız yer düşer.
    expect(oneriYerleri(ONERILER.filter((y) => y.primary_type === 'restaurant'), kategoriEtiketi, sonra).map((y) => [y.place_id, y.no])).toEqual([['ChIJ-c', 3]]);
    expect(oneriYerleri(ONERILER, kategoriEtiketi, sonra).map((y) => [y.place_id, y.no])).toEqual([['ChIJ-d', 1], ['ChIJ-a', 2], ['ChIJ-c', 3]]);
    expect(oneriYerleri(ONERILER, kategoriEtiketi, new Map())).toEqual([]);
  });

  it('sekme seçimi: başka sekme o kümeyi seçer; seçili sekmeye yeniden dokunmak değiştirmez (Turistik\'e dönmez)', () => {
    const yemek = oneriSekmesiSec(VARSAYILAN_FILTRE, 'yemek');
    expect(yemek.kategoriler).toEqual(['yemek']);
    expect(oneriSekmesiSec(yemek, 'yemek')).toBe(yemek);
    expect(oneriSekmesiSec(yemek, 'tumu').kategoriler).toEqual([]);
    expect(hizliCipSecili(oneriSekmesiSec(yemek, 'turistik'), 'turistik')).toBe(true);
    expect(oneriSekmesiSec(VARSAYILAN_FILTRE, 'turistik').kategoriler).toEqual(TURISTIK);
  });
});
