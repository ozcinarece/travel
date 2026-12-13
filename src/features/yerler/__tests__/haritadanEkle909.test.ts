// #909 (UX önerileri kanvası `Harita_v32_Haritadan`, not `nHarita32`; Ece'nin v33 kararı): haritadan ekle — saf hesaplar.
// KK1 soluk POI stili (yalnız gezilecek yer, ibadet yeri, park); KK2 lacivert işaret (çapa sapın ucu, en önde, dokunma alanı
// dairede); KK4 kendi pinimize eşleme; KK3 kart satırı; KK7 olay kaynağı. Test kimlikleri uydurmadır (Google'dan değil).
import { describe, expect, it } from '@jest/globals';

import { googleYeriPini } from '@/components/harita/cekirdek/pinler';
import { enYakinPin, GOOGLE_PIN_MERKEZ, isaretciImzasi, pinKutusu, pinZ, V40, v18Capasi, v40DamlaAdGenisligi } from '@/components/harita/geo';
import { haritaV40 } from '@/theme';
import { ACIK_HARITA_STILI, HARITADAN_HARITA_STILI, haritaStili } from '@/components/harita/haritaStili';
import type { HaritaPini } from '@/components/harita/tipler';
import { pinErisimEtiketi } from '@/features/yerler/yerEkleV18';

import { googlePiniMi, googlePinKimligi, haritadakiPin, haritadanKartYeri, tamdanHafif, tamdanOnerilen } from '../haritadanEkle';
import type { TamYer } from '../api';

const kural = (stil: readonly { featureType?: string; elementType?: string; stylers: object[] }[], featureType: string, elementType?: string) =>
  stil.filter((k) => k.featureType === featureType && k.elementType === elementType).at(-1)?.stylers;

const TAM: TamYer = {
  place_id: 'test-yer-1',
  ad: 'Örnek Müze',
  lat: 40.74,
  lng: 31.61,
  primary_type: 'museum',
  puan: 4.5,
  puan_sayisi: 100,
  acik: true,
  kapanis: null,
  acilis: null,
  saatler: [],
  bugun: null,
  adres: null,
  ozet: null,
  foto_uri: null,
  fotolar: [],
  google_maps_uri: null,
};

describe('#909 KK1 → #1020 KK1: haritadan stili', () => {
  it('açık stilin üstüne Google yerleri açık — #1020: yalnız gezilecek yer / ibadet / park değil, bütün `poi` (işletmeler dahil)', () => {
    expect(haritaStili('haritadan')).toBe(HARITADAN_HARITA_STILI);
    expect(haritaStili(undefined)).toBe(ACIK_HARITA_STILI);
    // Açık stilin bütün kuralları önce gelir (sonraki kural öncekini ezer).
    expect(HARITADAN_HARITA_STILI.slice(0, ACIK_HARITA_STILI.length)).toEqual(ACIK_HARITA_STILI);
    for (const tur of ['poi', 'poi.park']) {
      expect(kural(HARITADAN_HARITA_STILI, tur, 'labels')).toEqual([{ visibility: 'on' }]);
      expect(kural(HARITADAN_HARITA_STILI, tur, 'labels.icon')).toContainEqual({ visibility: 'on' });
    }
    // Alt türü kapatan kural yok (işletme, okul, sağlık, resmi kurum da açık).
    for (const tur of ['poi.business', 'poi.school', 'poi.medical', 'poi.government', 'poi.sports_complex']) expect(HARITADAN_HARITA_STILI.some((k) => 'featureType' in k && k.featureType === tur)).toBe(false);
  });

  it('#964 KK7 → #1020 (kanvas r48 `Harita_v38_TumYerler`): Google yer adları okunur gri #5F6B7A (park dahil), ikonlar renksiz gri; yalnız 6 haneli renk (Android)', () => {
    for (const tur of ['poi', 'poi.park']) {
      expect(kural(HARITADAN_HARITA_STILI, tur, 'labels.text.fill')).toEqual([{ color: '#5f6b7a' }]);
      expect(kural(HARITADAN_HARITA_STILI, tur, 'labels.icon')).toEqual([{ visibility: 'on' }, { saturation: -100 }]);
    }
    const renkler = HARITADAN_HARITA_STILI.flatMap((k) => k.stylers.map((s) => ('color' in s ? s.color : undefined))).filter((r): r is string => !!r);
    for (const r of renkler) expect(r).toMatch(/^#[0-9a-f]{6}$/i);
  });
});

describe('#909 KK2: Google yeri işareti', () => {
  const pin = googleYeriPini(googlePinKimligi('test-yer-1'), { lat: 40.74, lng: 31.61 }, 'Örnek Müze');

  it('#1285 KK7: kırmızı seçili damla, kategori glifi, ekran okuyucuda adı; kimliği öneri / listedeki pinlerden ayrı', () => {
    expect(pin).toEqual(expect.objectContaining({ id: 'gy:test-yer-1', tur: 'google', renk: haritaV40.secili }));
    // #1520: damla `ikon` okumuyordu; alan kalktı, imzaya da girmez.
    expect(pin.ikon).toBeUndefined();
    // İmza yalnız ekranda çizilenle değişir: aynı ad ve glif → aynı imza; glif değişince imza da değişir.
    const muze = googleYeriPini(googlePinKimligi('test-yer-1'), { lat: 40.74, lng: 31.61 }, 'Örnek Müze', 'muze');
    expect(isaretciImzasi(muze, false, false)).toBe(isaretciImzasi({ ...muze }, false, false));
    expect(isaretciImzasi(muze, false, false)).not.toBe(isaretciImzasi({ ...muze, glif: undefined }, false, false));
    expect(pinErisimEtiketi(pin)).toBe('Örnek Müze');
    expect(googlePiniMi(pin.id)).toBe(true);
    expect(googlePiniMi('o:test-yer-1')).toBe(false);
  });

  it('#1285 KK7: çapa damlanın ucu (konum), en önde; engel kutusu konumun üstünde, adı da kapsar', () => {
    const tam = 2 * V40.pay + V40.damla.boy;
    const adsiz = { ...pin, hapMetin: undefined };
    expect(v18Capasi(adsiz)).toEqual({ x: 0.5, y: (tam - V40.pay) / tam });
    expect(pinZ(pin)).toBe(4000);
    expect(pinKutusu(adsiz, 100, 200)).toEqual({ x1: 81, y1: 150, x2: 119, y2: 200 });
    const adEn = v40DamlaAdGenisligi(pin);
    const en = 2 * V40.pay + V40.damla.en + V40.damla.adX - V40.damla.en / 2 + adEn;
    expect(v18Capasi(pin)).toEqual({ x: (V40.pay + V40.damla.en / 2) / en, y: (tam - V40.pay) / tam });
    expect(pinKutusu(pin, 100, 200)).toEqual({ x1: 81, y1: 150, x2: 100 + V40.damla.adX + adEn, y2: 200 });
  });

  it('dokunma: dairenin merkezine (ucun 25 px üstü) dokunmak işarete düşer', () => {
    const bolge = { merkez: { lat: 40.74, lng: 31.61 }, yaricapM: 1000, latDelta: 0.01, lngDelta: 0.01, zoom: 15 };
    const ekran = { genislik: 400, yukseklik: 400 };
    // 400 px / 0,01° → 1 px = 0,000025°.
    const daireMerkezi = { lat: 40.74 + GOOGLE_PIN_MERKEZ * 0.000025, lng: 31.61 };
    expect(enYakinPin([pin as HaritaPini], bolge, ekran, daireMerkezi)).toBe('gy:test-yer-1');
  });
});

describe('#909 KK4: dokunulan yer bizim pinimiz mi?', () => {
  const pinler = [{ id: 'otel:1' }, { id: 'm:test-yer-2' }, { id: 'o:test-yer-3' }, { id: 'm:test-yer-3' }, { id: 'g:test-yer-4' }];

  it('listedeki satır (o:) önce, sonra listemizdeki yer (m:); yoksa null (kart açılır)', () => {
    expect(haritadakiPin('test-yer-3', pinler)).toBe('o:test-yer-3');
    expect(haritadakiPin('test-yer-2', pinler)).toBe('m:test-yer-2');
    expect(haritadakiPin('test-yer-9', pinler)).toBeNull();
    // Gün dairesinin kimliği yer kimliği taşımaz: eşlenmez, kart "✓ Eklendi" ile açılır.
    expect(haritadakiPin('test-yer-4', pinler)).toBeNull();
  });
});

describe('#909 KK3 · KK6: kart satırı ve panel verisi yalnız bellekteki Edge Function cevabından', () => {
  it('kart satırı: numarasız, kategori adı primary_type\'tan', () => {
    expect(haritadanKartYeri(TAM)).toEqual({ place_id: 'test-yer-1', ad: 'Örnek Müze', no: 0, lat: 40.74, lng: 31.61, ilce: null, kategori: 'museum', kategoriAdi: 'Müze', primary_type: 'museum' });
  });

  it('panel ve sihirbaz girdisi: ekleme yalnız place_id, konum, primary_type ve süreyi taşır', () => {
    expect(tamdanHafif(TAM)).toEqual(expect.objectContaining({ place_id: 'test-yer-1', lat: 40.74, lng: 31.61, primary_type: 'museum' }));
    const o = tamdanOnerilen(TAM);
    expect(o).toEqual(expect.objectContaining({ place_id: 'test-yer-1', primary_type: 'museum', lat: 40.74, lng: 31.61, neden: null, foto_uri: null }));
    expect(o.dakika).toBeGreaterThan(0);
  });
});
