// #758 Parça 1: Yer ekle v18 saf kuralları — bölge hapları (KK3, Bolu benzeri sabit veri), isimli pin / nokta / küme planı
// (KK4–KK5), pin hapı adı kısaltması ve satırdaki kuş uçuşu uzaklık (KK6).
import { describe, expect, it } from '@jest/globals';

import { bolgeHesapla, GUN_PIN_CAP, isaretciImzasi, kaydirmaMi, kisaAd, mesafeM, pinZ, v18Capasi } from '@/components/harita/geo';
import type { HaritaBolgesi } from '@/components/harita/tipler';
import {
  BOLGE_ESIGI_M,
  GUN_PIN_OPAKLIK,
  KART_PIN_PAYI_PT,
  KUME_KAPALI_ZOOM,
  YAKININDA_CIPLERI,
  YAKININDA_YARICAP_M,
  bolgeHaplari,
  ekleyenBilgisi,
  gorunurGunPinleri,
  gunDurakPinleri,
  isaretciErisimi,
  kartaGoreKaydirma,
  listedekiGunleri,
  listendeAltSatir,
  listendeNoktaRengi,
  kisaYerAdi,
  oneriPinPlani,
  pinErisimEtiketi,
  uzaklikMetni,
  yakinindaAnahtari,
  yakinindaYokMetni,
  type BolgeYeri,
  type PlanYeri,
} from '@/features/yerler/yerEkleV18';
import type { Durak, Gun, Mekan } from '@/lib/tipler';
import { gunRengi, renk } from '@/theme';

// Bolu benzeri: otel şehir merkezinde; Gölcük (~10 km güney), Abant (~28 km batı), Yedigöller (~24 km kuzey) çevresi.
const OTEL = { lat: 40.7356, lng: 31.6061 };
const y = (sira: number, ad: string, lat: number, lng: number): BolgeYeri => ({ place_id: `p${sira}`, ad, sira, lat, lng });
const BOLU: BolgeYeri[] = [
  y(1, 'Gölcük Tabiat Parkı', 40.645, 31.6264),
  y(2, 'Abant Gölü', 40.6094, 31.2781),
  y(3, 'Yedigöller', 40.9431, 31.7417),
  y(4, 'Bolu Müzesi', 40.7362, 31.6075),
  y(5, 'Kültür Parkı', 40.733, 31.612),
  y(6, 'Göl Evi Kahvaltı', 40.648, 31.632),
  y(7, 'Abant Kahvaltı', 40.605, 31.285),
  y(9, 'Gölcük Doğa Kafe', 40.642, 31.62),
];

describe('#758 KK3 bölge hapları', () => {
  it('Bolu: Tüm il · Merkez (otele en yakın grup) · "<kısa ad> çevresi" · tek yerlik grupta yalnız ad', () => {
    const haplar = bolgeHaplari(BOLU, OTEL, 'Bolu');
    expect(haplar.map((h) => h.metin)).toEqual(['Tüm Bolu', 'Merkez', 'Gölcük çevresi', 'Abant çevresi', 'Yedigöller']);
    // Tüm il bütün yerleri, gruplar kendi yerlerini kapsar.
    expect(haplar[0].noktalar).toHaveLength(BOLU.length);
    expect(haplar[1].noktalar).toEqual([
      { lat: 40.7362, lng: 31.6075 },
      { lat: 40.733, lng: 31.612 },
    ]);
    expect(haplar[2].noktalar).toHaveLength(3);
    expect(haplar[4].noktalar).toEqual([{ lat: 40.9431, lng: 31.7417 }]);
  });

  it('en çok 5 hap; gruplar en üst sıradaki yerlerine göre (girdi sırası önemsiz)', () => {
    const fazla = [...BOLU, y(10, 'Mudurnu Çarşısı', 40.465, 31.205), y(8, 'Seben Kaya Evleri', 40.41, 31.575)];
    const haplar = bolgeHaplari([...fazla].reverse(), OTEL, 'Bolu');
    expect(haplar).toHaveLength(5);
    expect(haplar.map((h) => h.metin)).toEqual(['Tüm Bolu', 'Merkez', 'Gölcük çevresi', 'Abant çevresi', 'Yedigöller']);
  });

  it('≤ 8 km zincirleme: A–B ve B–C yakınsa A–C uzak olsa da tek grup', () => {
    const a = y(1, 'A Yeri', 40.0, 31.0);
    const b = y(2, 'B Yeri', 40.054, 31.0);
    const c = y(3, 'C Yeri', 40.108, 31.0);
    expect(mesafeM(a, b)).toBeLessThanOrEqual(BOLGE_ESIGI_M);
    expect(mesafeM(a, c)).toBeGreaterThan(BOLGE_ESIGI_M);
    const d = y(4, 'D Yeri', 41.0, 31.0);
    const haplar = bolgeHaplari([a, b, c, d], null, 'İl');
    expect(haplar.map((h) => h.metin)).toEqual(['Tüm İl', 'A çevresi', 'D Yeri']);
    expect(haplar[1].noktalar).toHaveLength(3);
  });

  it('tek grup varsa hap satırı yok', () => {
    const a = y(1, 'A Yeri', 40.0, 31.0);
    const b = y(2, 'B Yeri', 40.054, 31.0);
    expect(bolgeHaplari([a, b], OTEL, 'İl')).toEqual([]);
    expect(bolgeHaplari([a], OTEL, 'İl')).toEqual([]);
  });

  it('merkez yoksa "Merkez" hapı yok; yer yoksa hap yok', () => {
    expect(bolgeHaplari(BOLU, null, 'Bolu').map((h) => h.metin)).toEqual(['Tüm Bolu', 'Gölcük çevresi', 'Abant çevresi', 'Yedigöller', 'Bolu çevresi']);
    expect(bolgeHaplari([], OTEL, 'Bolu')).toEqual([]);
  });

  it('kısa ad: adın ilk sözcüğü', () => {
    expect(kisaYerAdi('Gölcük Tabiat Parkı')).toBe('Gölcük');
    expect(kisaYerAdi('  Abant Gölü ')).toBe('Abant');
  });
});

// Görünüm: 390 × 844 pt ekranda ~0,04° (≈ 10 px / 0,001°) — 40 pt ≈ 0,0019° enlem.
const BOLGE: HaritaBolgesi = { merkez: { lat: 40.7, lng: 31.6 }, latDelta: 0.08, lngDelta: 0.04, yaricapM: 2000, zoom: 12 };
const EKRAN = { genislik: 390, yukseklik: 844 };
const p = (no: number, lat: number, lng: number, ad = `Yer ${no}`): PlanYeri => ({ place_id: `p${no}`, ad, lat, lng, no });

describe('#758 KK4–KK5 öneri pin planı', () => {
  it('bölge yokken: ilk 8 numaralı isimli hap (numara = liste sırası), kalanlar nokta', () => {
    const yerler = Array.from({ length: 11 }, (_, i) => p(i + 1, 40.6 + i * 0.01, 31.6));
    const { pinler, kumeler } = oneriPinPlani([...yerler].reverse(), null, null, EKRAN);
    expect(kumeler.size).toBe(0);
    expect(pinler.filter((x) => x.tur === 'hap').map((x) => x.etiket)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
    expect(pinler.filter((x) => x.tur === 'nokta').map((x) => x.id)).toEqual(['o:p9', 'o:p10', 'o:p11']);
    expect(pinler.find((x) => x.id === 'o:p1')).toMatchObject({ tur: 'hap', hapRozet: 'numara', hapMetin: 'Yer 1', konum: { lat: 40.6, lng: 31.6 } });
  });

  it('ekranda 40 pt\'den yakın düşenler sayılı kümede (ortasında); dokunma için üyelerin konumu', () => {
    const yerler = [p(1, 40.7, 31.6), p(2, 40.7005, 31.6), p(3, 40.7008, 31.6003), p(4, 40.72, 31.6)];
    const { pinler, kumeler } = oneriPinPlani(yerler, null, BOLGE, EKRAN);
    const kume = pinler.find((x) => x.tur === 'kume');
    expect(kume).toMatchObject({ id: 'kume:p1', etiket: '3' });
    expect(kume!.konum.lat).toBeCloseTo((40.7 + 40.7005 + 40.7008) / 3, 6);
    expect(kumeler.get('kume:p1')).toHaveLength(3);
    // 0,02° ≈ 211 pt uzaktaki yer tek başına: isimli hap.
    expect(pinler.find((x) => x.id === 'o:p4')).toMatchObject({ tur: 'hap', etiket: '4' });
  });

  it('zoom ≥ 18\'de kümeleme kapalı: üst üste düşen pinler ayrı çizilir (sonsuz küme döngüsü yok)', () => {
    const yerler = [p(1, 40.7, 31.6), p(2, 40.7, 31.6), p(3, 40.70001, 31.6)];
    const yakin: HaritaBolgesi = { merkez: { lat: 40.7, lng: 31.6 }, latDelta: 0.0014, lngDelta: 0.0007, yaricapM: 40, zoom: KUME_KAPALI_ZOOM };
    const { pinler, kumeler } = oneriPinPlani(yerler, null, yakin, EKRAN);
    expect(kumeler.size).toBe(0);
    expect(pinler.map((x) => x.tur)).toEqual(['hap', 'hap', 'hap']);
    // Bir adım uzakta aynı yerler kümelenir.
    expect(oneriPinPlani(yerler, null, { ...yakin, zoom: KUME_KAPALI_ZOOM - 0.5 }, EKRAN).kumeler.size).toBe(1);
  });

  it('seçili yer hiçbir zaman kümeye girmez ve isimli haptır (sırası 8\'den büyük olsa da)', () => {
    const yerler = [p(1, 40.7, 31.6), p(12, 40.7003, 31.6), p(13, 40.7004, 31.6)];
    const { pinler } = oneriPinPlani(yerler, 'p12', BOLGE, EKRAN);
    expect(pinler.find((x) => x.id === 'o:p12')).toMatchObject({ tur: 'hap', etiket: '12' });
    expect(pinler.find((x) => x.tur === 'kume')).toMatchObject({ etiket: '2' });
  });

  it('görünür alanın dışındaki yer numarası küçük olsa da nokta; hap hakkı görünenlere', () => {
    const disarida = p(1, 41.5, 31.6);
    const icerde = Array.from({ length: 9 }, (_, i) => p(i + 2, 40.665 + i * 0.008, 31.6));
    const { pinler } = oneriPinPlani([disarida, ...icerde], null, BOLGE, EKRAN);
    expect(pinler.find((x) => x.id === 'o:p1')?.tur).toBe('nokta');
    expect(pinler.filter((x) => x.tur === 'hap').map((x) => x.etiket)).toEqual(['2', '3', '4', '5', '6', '7', '8', '9']);
    expect(pinler.find((x) => x.id === 'o:p10')?.tur).toBe('nokta');
  });

  it('KK11: numarasız yer ("Yakınında" sonucu) tek kalınca nokta (hap hakkı almaz); seçiliyken rozetsiz lacivert hap; kümelenir', () => {
    const yakin = (id: string, lat: number, lng: number): PlanYeri => ({ place_id: id, ad: `Yakın ${id}`, lat, lng });
    const yerler = [yakin('y1', 40.69, 31.6), p(1, 40.7, 31.6), yakin('y2', 40.7004, 31.6), yakin('y3', 40.71, 31.61)];
    const { pinler, kumeler } = oneriPinPlani(yerler, null, BOLGE, EKRAN);
    // Numarasız tek yer: 14 pt lacivert nokta (görünür alanda ve hap hakkı varken bile).
    expect(pinler.find((x) => x.id === 'o:y1')).toMatchObject({ tur: 'nokta', renk: renk.ana });
    expect(pinler.find((x) => x.id === 'o:y3')).toMatchObject({ tur: 'nokta' });
    expect(pinler.find((x) => x.id === 'o:y1')?.etiket).toBeUndefined();
    // Numaralı yerin 40 pt yakınındaki numarasız yer onun kümesine girer (numaralılardan sonra dolaşılır).
    expect(pinler.find((x) => x.tur === 'kume')).toMatchObject({ id: 'kume:p1', etiket: '2' });
    expect(kumeler.get('kume:p1')).toHaveLength(2);
    // Seçiliyken: kümeye girmez, numara rozetsiz hap (Harita seçili hapı lacivert çizer).
    const secili = oneriPinPlani(yerler, 'y2', BOLGE, EKRAN).pinler;
    const hap = secili.find((x) => x.id === 'o:y2');
    expect(hap).toMatchObject({ tur: 'hap', renk: renk.ana, hapMetin: 'Yakın y2' });
    expect(hap?.hapRozet).toBeUndefined();
    expect(hap?.etiket).toBeUndefined();
    expect(secili.find((x) => x.id === 'o:p1')).toMatchObject({ tur: 'hap', hapRozet: 'numara', etiket: '1' });
    expect(pinErisimEtiketi(hap!)).toBe('Yakın y2');
  });

  it('hap adı en çok 18 karakter, fazlası "…"', () => {
    expect(kisaAd('Gölcük Doğa Kafe')).toBe('Gölcük Doğa Kafe');
    expect(kisaAd('Gölcük Tabiat Parkı Doğa Alanı')).toBe('Gölcük Tabiat Par…');
    expect(kisaAd('Gölcük Tabiat Parkı Doğa Alanı').length).toBe(18);
  });
});

describe('#758 KK6 kuş uçuşu uzaklık', () => {
  it('otele; otel yoksa seyahat merkezine; en az 1 km; konum yoksa yok', () => {
    const golcuk = { lat: 40.645, lng: 31.6264 };
    expect(uzaklikMetni(golcuk, OTEL, { lat: 0, lng: 0 })).toBe(`otele ${Math.round(mesafeM(OTEL, golcuk) / 1000)} km`);
    expect(uzaklikMetni(golcuk, null, OTEL)).toBe(`merkeze ${Math.round(mesafeM(OTEL, golcuk) / 1000)} km`);
    expect(uzaklikMetni({ lat: 40.7357, lng: 31.6062 }, OTEL, null)).toBe('otele 1 km');
    expect(uzaklikMetni({ lat: null, lng: null }, OTEL, null)).toBeNull();
    expect(uzaklikMetni(golcuk, null, null)).toBeNull();
  });
});

// ---------------------------------------------------------------- Parça 2

const mekan = (id: string, placeId: string, konum: { lat: number; lng: number } | null, addedBy: string | null = 'ben'): Mekan => ({
  id,
  trip_id: 't',
  place_id: placeId,
  primary_type: null,
  lat: konum?.lat ?? null,
  lng: konum?.lng ?? null,
  google_fetched_at: '',
  default_minutes: 60,
  added_by: addedBy,
  note: null,
  created_at: '',
});
const gun = (id: string, index: number): Gun => ({ id, trip_id: 't', index, date: null, start_time: null, end_time: null, order_manual: false, start_stay_id: null, end_stay_id: null });
const durak = (id: string, dayId: string, placeRef: string, orderKey: string) => ({ id, trip_id: 't', day_id: dayId, place_ref: placeRef, order_key: orderKey, minutes: 60, arrived_at: null, arrived_by: null, completed_at: null, completed_by: null, auto_completed: false, skipped: false }) as Durak;

describe('#758 KK8 gün pinleri', () => {
  const havuz = [mekan('m1', 'p1', { lat: 40.64, lng: 31.62 }), mekan('m2', 'p2', { lat: 40.73, lng: 31.6 }), mekan('m3', 'p3', null), mekan('m4', 'p4', { lat: 40.6, lng: 31.3 })];
  const gunler = [gun('g1', 1), gun('g2', 2)];

  it('gün renginde, gün içindeki sırayla numaralı, %90 opak daire; konumsuz, listede olmayan ve günü olmayan durak yok', () => {
    const pinler = gunDurakPinleri(
      [durak('d2', 'g1', 'm2', 'b'), durak('d1', 'g1', 'm1', 'a'), durak('d3', 'g1', 'm3', 'c'), durak('d4', 'g2', 'm4', 'a'), durak('d5', 'g9', 'm4', 'b'), durak('d6', 'g2', 'yok', 'b')],
      gunler,
      havuz,
    );
    expect(pinler.map((p) => [p.id, p.etiket, p.renk, p.placeId, p.gunNo])).toEqual([
      ['g:d1', '1', gunRengi(1), 'p1', 1],
      ['g:d2', '2', gunRengi(1), 'p2', 1],
      ['g:d4', '1', gunRengi(2), 'p4', 2],
    ]);
    expect(pinler.every((p) => p.tur === 'gun' && p.opaklik === GUN_PIN_OPAKLIK && GUN_PIN_OPAKLIK === 0.9)).toBe(true);
    // #776 KK5: "{N}. gün, {sıra}. durak, {ad}"; ad bilinmiyorsa son parça yok.
    expect(pinErisimEtiketi(pinler[1])).toBe('1. gün, 2. durak');
    const adli = gunDurakPinleri([durak('d1', 'g1', 'm1', 'a'), durak('d2', 'g1', 'm2', 'b')], gunler, havuz, { adlar: (id) => (id === 'p2' ? 'Gölcük' : undefined) });
    expect(pinErisimEtiketi(adli[1])).toBe('1. gün, 2. durak, Gölcük');
  });

  it('#776 KK4: başka üyenin eklediği durakta avatar (arkadas); kendi eklediğin ya da bilinmeyen yerde yok; görünüm imzasına girer', () => {
    const ekleyenler = new Map([
      ['p1', { harf: 'A', metin: 'Ayşe ekledi' }],
      ['p2', { harf: null, metin: 'Bir arkadaşın ekledi' }],
    ]);
    const pinler = gunDurakPinleri([durak('d1', 'g1', 'm1', 'a'), durak('d2', 'g1', 'm2', 'b'), durak('d4', 'g2', 'm4', 'a')], gunler, havuz, { ekleyenler });
    expect(pinler.map((p) => p.arkadas?.harf)).toEqual(['A', null, undefined]);
    expect(pinler[2].arkadas).toBeUndefined();
    expect(isaretciImzasi(pinler[0], false, false)).not.toBe(isaretciImzasi({ ...pinler[0], arkadas: undefined }, false, false));
  });

  it('gün daireleri öneri noktalarının altında; çapa merkezde, 22 pt kutu', () => {
    const p = gunDurakPinleri([durak('d1', 'g1', 'm1', 'a')], gunler, havuz)[0];
    expect(pinZ(p)).toBeLessThan(pinZ({ id: 'o:x', konum: p.konum, renk: '#000', tur: 'nokta' }));
    expect(v18Capasi(p)).toEqual({ x: 0.5, y: 0.5 });
    expect(GUN_PIN_CAP).toBe(22);
  });
});

describe('#758 KK8 gün pinleri: Android başarımı', () => {
  const pin = (id: string, lat: number, lng: number) => ({ id, konum: { lat, lng }, renk: '#000', tur: 'gun' as const });
  it('yalnız görünür alandakiler (+ %25 pay) çizilir; bölge yoksa hepsi', () => {
    const b = bolgeHesapla({ lat: 40, lng: 30 }, 0.1, 0.1);
    const pinler = [pin('ic', 40.01, 30.01), pin('payda', 40.07, 30), pin('disarida', 40.2, 30), pin('dogu', 40, 30.08)];
    expect(gorunurGunPinleri(pinler, b).map((p) => p.id)).toEqual(['ic', 'payda']);
    expect(gorunurGunPinleri(pinler, b, 0).map((p) => p.id)).toEqual(['ic']);
    expect(gorunurGunPinleri(pinler, null)).toHaveLength(4);
  });
});

describe('#758 KK10 kaydırma mı (yakınlaştırma değil)', () => {
  const olcu = { genislik: 400, yukseklik: 800 };
  const bas = bolgeHesapla({ lat: 40, lng: 30 }, 0.02, 0.01, 15);
  it('merkez ≥ 24 px kayıp zoom aynı kalınca kaydırma; iki parmakla yakınlaştırma (merkez biraz kaysa da) ve titreme değil', () => {
    expect(kaydirmaMi(bas, bolgeHesapla({ lat: 40, lng: 30.001 }, 0.02, 0.01, 15), olcu)).toBe(true); // 40 px
    expect(kaydirmaMi(bas, bolgeHesapla({ lat: 40.0002, lng: 30 }, 0.02, 0.01, 15), olcu)).toBe(false); // 8 px
    expect(kaydirmaMi(bas, bolgeHesapla({ lat: 40, lng: 30.002 }, 0.01, 0.005, 16), olcu)).toBe(false); // zoom +1
    expect(kaydirmaMi(bas, bolgeHesapla({ lat: 40, lng: 30.002 }, 0.02, 0.01, 15.1), olcu)).toBe(true);
  });
});

describe('#758 KK9 arkadaş rozeti', () => {
  const uyeler = [
    { user_id: 'ben', display_name: 'Ece' },
    { user_id: 'u2', display_name: 'ayşe Yılmaz' },
    { user_id: 'u3', display_name: '  ' },
  ];
  it('başka üye: ilk adın baş harfi ve "{ad} ekledi"; kendi eklediğin, ekleyensiz ya da üyeler gelmeden yok', () => {
    expect(ekleyenBilgisi('u2', 'ben', uyeler)).toEqual({ harf: 'A', metin: 'ayşe ekledi' });
    expect(ekleyenBilgisi('ben', 'ben', uyeler)).toBeNull();
    expect(ekleyenBilgisi(null, 'ben', uyeler)).toBeNull();
    expect(ekleyenBilgisi('u2', 'ben', undefined)).toBeNull();
  });
  it('#510: adı gizli üyede (ya da ayrılmış üyede) baş harfsiz, "Bir arkadaşın ekledi"', () => {
    expect(ekleyenBilgisi('u3', 'ben', uyeler)).toEqual({ harf: null, metin: 'Bir arkadaşın ekledi' });
    expect(ekleyenBilgisi('ayrildi', 'ben', uyeler)).toEqual({ harf: null, metin: 'Bir arkadaşın ekledi' });
  });
  it('türkçe baş harf: "ilknur" → "İ"', () => {
    expect(ekleyenBilgisi('u4', 'ben', [{ user_id: 'u4', display_name: 'ilknur' }])?.harf).toBe('İ');
  });
  it('avatar hapın görünüm imzasına girer (Android bitmap yeniden alınır)', () => {
    const hap = { id: 'm:p', konum: { lat: 0, lng: 0 }, renk: '#000', tur: 'hap' as const, hapRozet: 'tik' as const, hapMetin: 'Gölcük' };
    expect(isaretciImzasi({ ...hap, arkadas: { harf: 'A', metin: 'Ayşe ekledi' } }, false, false)).not.toBe(isaretciImzasi(hap, false, false));
    expect(isaretciImzasi({ ...hap, arkadas: { harf: null, metin: 'x' } }, false, false)).not.toBe(isaretciImzasi({ ...hap, arkadas: { harf: 'A', metin: 'x' } }, false, false));
  });
});

describe('#758 KK10 seçili pin kartın altında kalmaz (yalnız kaydırma)', () => {
  // Ekran 800 pt, kart alanı alttan 155 pt: kartın üst kenarı y = 645. Bölge: üst kenar 40.74, 0,08° = 800 pt (1 pt = 0,0001°).
  const b: HaritaBolgesi = { merkez: { lat: 40.7, lng: 31.6 }, latDelta: 0.08, lngDelta: 0.04, yaricapM: 2000, zoom: 12 };
  const H = 800;
  const KART = 155;
  const latY = (yPt: number) => 40.74 - yPt * 0.0001;
  it('kartın üstündeki görünür alandaki pin: kamera kalır', () => {
    expect(kartaGoreKaydirma({ lat: latY(100), lng: 31.6 }, b, H, KART)).toBeNull();
    expect(kartaGoreKaydirma({ lat: latY(645 - KART_PIN_PAYI_PT), lng: 31.61 }, b, H, KART)).toBeNull();
  });
  it('kart alanına düşen pin: yalnız dikey kayma, pin kartın üstündeki alanın ortasına; boylam aynı', () => {
    const pin = { lat: latY(700), lng: 31.61 };
    const yeni = kartaGoreKaydirma(pin, b, H, KART);
    expect(yeni).not.toBeNull();
    expect(yeni!.lng).toBe(b.merkez.lng);
    // Yeni bölgede (aynı deltalar, zoom aynı) pinin ekran y'si = (H − kart) / 2 → kartın üst kenarının üstünde.
    const yeniY = ((yeni!.lat + b.latDelta / 2 - pin.lat) / b.latDelta) * H;
    expect(yeniY).toBeCloseTo((H - KART) / 2, 6);
    expect(yeniY + KART_PIN_PAYI_PT).toBeLessThan(H - KART);
    // Kart kenarına pay kadar yakın pin de kaydırılır.
    expect(kartaGoreKaydirma({ lat: latY(645 - KART_PIN_PAYI_PT + 1), lng: 31.6 }, b, H, KART)).not.toBeNull();
  });
  it('bölge bilinmiyorsa kamera kalır', () => {
    expect(kartaGoreKaydirma({ lat: 40.7, lng: 31.6 }, null, H, KART)).toBeNull();
    expect(kartaGoreKaydirma({ lat: 40.7, lng: 31.6 }, { ...b, latDelta: 0 }, H, KART)).toBeNull();
  });
});

describe('#776 KK1 Listendekiler', () => {
  const havuz = [mekan('m1', 'p1', { lat: 40.64, lng: 31.62 }), mekan('m2', 'p2', { lat: 40.73, lng: 31.6 }), mekan('m3', 'p3', null)];
  it('satırın günü: yerin en küçük gün sırası; güne atanmamışsa yok', () => {
    const gunler = [gun('g1', 1), gun('g2', 2)];
    const g = listedekiGunleri([durak('d1', 'g2', 'm1', 'a'), durak('d2', 'g1', 'm1', 'b'), durak('d3', 'g2', 'm2', 'a'), durak('d4', 'g9', 'm3', 'a')], gunler, havuz);
    expect([...g]).toEqual([
      ['p1', 1],
      ['p2', 2],
    ]);
  });
  it('alt satır "N. gün · kategori · {ad} ekledi"; ekleyen yoksa uzaklık; günsüzde "Güne atanmadı" ve gri nokta', () => {
    expect(listendeAltSatir(2, 'Doğa', 'Ayşe ekledi', 'otele 13 km')).toBe('2. gün · Doğa · Ayşe ekledi');
    expect(listendeAltSatir(1, 'Doğa', null, 'otele 42 km')).toBe('1. gün · Doğa · otele 42 km');
    expect(listendeAltSatir(null, 'Doğa', null, null)).toBe('Güne atanmadı · Doğa');
    expect(listendeNoktaRengi(null)).toBe('#C4C9D4');
    expect(listendeNoktaRengi(2)).toBe(gunRengi(2));
  });
});

describe('#758 KK11 Yakınında', () => {
  it('üç çip: Yemek → yemek, Kahve → kafe, Doğa → park; anahtar yer + çip', () => {
    expect(YAKININDA_CIPLERI.map((c) => [c.id, c.cip])).toEqual([
      ['yemek', 'yemek'],
      ['kahve', 'kafe'],
      ['doga', 'park'],
    ]);
    expect(yakinindaAnahtari('p1', 'kafe')).toBe('p1|kafe');
  });
  it('yarıçap sabit 1500 m (zoom kademesi yok)', () => {
    expect(YAKININDA_YARICAP_M).toBe(1500);
  });
  it('#776 KK3: 0 sonuç metni çipin kategorisiyle', () => {
    expect(yakinindaYokMetni('yemek')).toBe('1,5 km içinde yemek yeri yok. Başka bir çip dene.');
    expect(yakinindaYokMetni('kahve')).toBe('1,5 km içinde kahve yeri yok. Başka bir çip dene.');
    expect(yakinindaYokMetni('doga')).toBe('1,5 km içinde doğa alanı yok. Başka bir çip dene.');
  });
});

describe('#758 KK13 · #776 KK5 pinlerin ekran okuyucu metni', () => {
  const p = { id: 'x', konum: { lat: 0, lng: 0 }, renk: '#000' };
  it('numaralı hap, listedeki hap (+ ekleyen), otel ve küme ad / sayıyla okunur; diğerleri yok', () => {
    expect(pinErisimEtiketi({ ...p, tur: 'hap', hapRozet: 'numara', etiket: '3', hapMetin: 'Yedigöller' })).toBe('3, Yedigöller');
    expect(pinErisimEtiketi({ ...p, tur: 'hap', hapRozet: 'tik', hapMetin: 'Gölcük' })).toBe('Gölcük, listende');
    expect(pinErisimEtiketi({ ...p, tur: 'hap', hapRozet: 'tik', hapMetin: 'Gölcük', arkadas: { harf: 'A', metin: 'Ayşe ekledi' } })).toBe('Gölcük, listende, Ayşe ekledi');
    expect(pinErisimEtiketi({ ...p, tur: 'hap', hapRozet: 'ev', hapMetin: 'Otel' })).toBe('Otel');
    expect(pinErisimEtiketi({ ...p, tur: 'kume', etiket: '4' })).toBe('4 yer, yakınlaştırmak için dokun');
    expect(pinErisimEtiketi({ ...p, tur: 'gun', erisim: '1. gün, 2. durak, Gölcük' })).toBe('1. gün, 2. durak, Gölcük');
    expect(pinErisimEtiketi({ ...p, tur: 'nokta' })).toBeNull();
    expect(pinErisimEtiketi({ ...p, tur: 'oneri' })).toBeNull();
  });
  it('native Marker özellikleri: metni olan pinde accessible + accessibilityLabel, diğerlerinde boş', () => {
    expect(isaretciErisimi({ ...p, tur: 'kume', etiket: '4' })).toEqual({ accessible: true, accessibilityLabel: '4 yer, yakınlaştırmak için dokun' });
    expect(isaretciErisimi({ ...p, tur: 'nokta' })).toEqual({});
    expect(isaretciErisimi({ ...p, tur: 'oneri' })).toEqual({});
  });
});
