// #1574 B3b: il-arastirma işleminin saf parçaları (istek ayrıştırma, araştırma dosyası doğrulayıcısı, yazım verisi).
import {
  arastirmaCagrisi,
  arastirmaDosyasiDenetle,
  arastirmaIstegi,
  arastirmaOsmIdleri,
  arastirmaYazimSatiri,
  arastirmaYazimVerisi,
} from '../ilArastirma.mjs';

const ID = '15740000-0000-4000-8000-0000000000aa';

describe('#1574 B3b arastirmaIstegi', () => {
  it('dört iş', () => {
    expect(arastirmaIstegi({ is: 'al', acik_anahtar: 'x' })).toEqual({ is: 'al' });
    expect(arastirmaIstegi({ is: 'adim', istek_id: ID, adim: 4, sayac: 39, toplam: 41 })).toEqual({ is: 'adim', istek_id: ID, adim: 4, sayac: 39, toplam: 41, aday: null });
    expect(arastirmaIstegi({ is: 'bitir', istek_id: ID, durum: 'hata' })).toEqual({ is: 'bitir', istek_id: ID, durum: 'hata', hata: 'bilinmiyor' });
    expect(arastirmaIstegi({ is: 'bitir', istek_id: ID, durum: 'bitti', hata: 'kaynak' }).hata).toBeNull();
    expect(arastirmaIstegi({ is: 'yaz', istek_id: ID })).toEqual({ is: 'yaz', istek_id: ID });
  });

  it('geçersiz girdi SQL\'e gitmez', () => {
    expect(() => arastirmaIstegi({})).toThrow('istek.is');
    expect(() => arastirmaIstegi({ is: 'adim', istek_id: "x'; drop", adim: 2 })).toThrow('uuid');
    expect(() => arastirmaIstegi({ is: 'adim', istek_id: ID, adim: 1 })).toThrow('2–6');
    expect(() => arastirmaIstegi({ is: 'adim', istek_id: ID, adim: 3, sayac: 5, toplam: 4 })).toThrow('toplamı');
    expect(() => arastirmaIstegi({ is: 'adim', istek_id: ID, adim: 3, aday: -1 })).toThrow('aday');
    expect(() => arastirmaIstegi({ is: 'bitir', istek_id: ID, durum: 'iptal' })).toThrow('durum');
    expect(() => arastirmaIstegi({ is: 'bitir', istek_id: ID, durum: 'hata', hata: 'x' })).toThrow('hata');
  });

  it('SQL çağrıları', () => {
    expect(arastirmaCagrisi({ is: 'al' })).toBe('public.icerik_il_arastirma_al()');
    expect(arastirmaCagrisi(arastirmaIstegi({ is: 'adim', istek_id: ID, adim: 2, aday: 41 }))).toBe(
      `public.icerik_il_arastirma_ilerleme('${ID}'::uuid, 2::smallint, null, null, 41::smallint)`,
    );
    expect(arastirmaCagrisi(arastirmaIstegi({ is: 'bitir', istek_id: ID, durum: 'hata', hata: 'konum' }))).toBe(
      `public.icerik_il_arastirma_bitir('${ID}'::uuid, 'hata', 'konum')`,
    );
  });
});

const dosya = () => ({
  il_slug: 'bitlis',
  yerler: [
    { ad: 'Ahlat Selçuklu Mezarlığı', kategori: 'tarih', amaclar: ['kultur_tarih'], ilce: 'Ahlat', neden: 'Bin yıllık taşlar', osm: 'way/123', place_id: 'ChIJabcdefghij' },
    { ad: 'Konumsuz Han', kategori: 'tarih', place_id: 'ChIJklmnopqrst' },
  ],
  tanitim: {
    bolge: { deger: "Doğu Anadolu · Van Gölü'nün batı kıyısı", kaynaklar: ['https://tr.wikipedia.org/wiki/Bitlis'] },
    ideal_sure: { deger: { gun: 3, not: 'merkez · Ahlat · Tatvan' } },
    iyi_aylar: { deger: ['kis', 'kis', 'kis', 'ilkbahar', 'ilkbahar', 'ilkbahar', 'yok', 'yok', 'sonbahar', 'sonbahar', 'kis', 'kis'] },
  },
  ilgi_alanlari: [{ ad: 'Tarih', aciklama: 'Kümbet, medrese', yerler: [{ osm: 'way/123', oncelik: 'mutlaka' }] }],
});

describe('#1574 B3b arastirmaDosyasiDenetle', () => {
  it('geçerli dosya', () => {
    expect(arastirmaDosyasiDenetle(dosya(), { dosyaSlug: 'bitlis' }).hatalar).toEqual([]);
  });

  it('Google verisi, konum ve öne çıkan araştırmadan gelmez', () => {
    const d = dosya();
    d.yerler[0].rating = 4.6;
    d.yerler[1].lat = 38.4;
    d.tanitim.one_cikan = { deger: [] };
    expect(arastirmaDosyasiDenetle(d).hatalar).toEqual([
      'yerler[0].rating: araştırma dosyasında Google verisi olmaz',
      'yerler[1].lat: araştırma dosyasında Google verisi olmaz',
      'tanitim.one_cikan: öne çıkanları Ece seçer, araştırmadan gelmez',
    ]);
  });

  it('kaynak yalnız https bağlantısı; alan değerleri veritabanı kurallarıyla aynı', () => {
    const d = dosya();
    d.tanitim.bolge.kaynaklar = ['Kitaptan alıntı'];
    d.tanitim.ideal_sure.deger = { gun: 20 };
    d.tanitim.tema = { deger: [] };
    expect(arastirmaDosyasiDenetle(d).hatalar).toEqual([
      'tanitim.bolge.kaynaklar: en çok 10 https bağlantısı (metin kopyalanmaz)',
      'tanitim.ideal_sure.deger: {gun: 1–14, not?: ≤ 120}',
      'tanitim.tema.deger: 1–6 etiket (≤ 40)',
    ]);
  });

  it('yer ve ilgi alanı kuralları', () => {
    const d = dosya();
    d.il_slug = 'van';
    d.yerler.push({ ad: 'Tekrar', kategori: 'tarih', osm: 'way/123' }, { ad: 'Kimliksiz', kategori: 'kale' });
    d.ilgi_alanlari.push({ ad: 'tarih', yerler: [{ oncelik: 'belki' }] });
    expect(arastirmaDosyasiDenetle(d, { dosyaSlug: 'bitlis' }).hatalar).toEqual([
      'il_slug: dosya adıyla aynı olmalı',
      'yerler[2].: aynı yer iki kez',
      'yerler[3].kategori: doga, yemek, tatli_kahve, muze, tarih, carsi, aktivite, manzara',
      'yerler[3].: osm ya da place_id gerekli',
      'ilgi_alanlari[1].ad: aynı ad iki kez',
      'ilgi_alanlari[1].yerler[0].oncelik: mutlaka | tercihen | yer_kalirsa',
      'ilgi_alanlari[1].yerler[0].: osm ya da place_id gerekli',
    ]);
  });

  it('en çok 80 yer', () => {
    const d = { il_slug: 'bitlis', yerler: Array.from({ length: 81 }, (_, i) => ({ ad: `Y${i}`, kategori: 'doga', osm: `node/${i + 1}` })) };
    expect(arastirmaDosyasiDenetle(d).hatalar).toEqual(['yerler: en çok 80 (81)']);
  });
});

describe('#1574 B3b yazım verisi', () => {
  it('konum yalnız OSM\'den; okunamayan yer konumsuz gider', () => {
    const d = dosya();
    expect(arastirmaOsmIdleri(d)).toEqual(['way/123']);
    const v = arastirmaYazimVerisi(d, new Map([['way/123', { lat: 38.7, lng: 42.5, sinir: [1, 2, 3, 4] }]]));
    expect(v.yerler[0]).toMatchObject({ osm: 'way/123', lat: 38.7, lng: 42.5 });
    expect(v.yerler[0].sinir).toBeUndefined();
    expect(v.yerler[1].lat).toBeUndefined();
    expect(Object.keys(v)).toEqual(['yerler', 'tanitim', 'ilgi_alanlari']);
    expect(arastirmaYazimVerisi({ il_slug: 'bitlis', tanitim: {} })).toEqual({});
  });

  it('duyuru yalnız sayı', () => {
    const r = { il_slug: 'bitlis', yer_yeni: 2, yer_korunan: 30, yer_konumsuz: 1, tanitim: 3, ilgi_yeni: 1, ilgi_korunan: 0, ilgi_yer: 1, ilgi_eslesmeyen: 0 };
    expect(arastirmaYazimSatiri(r, { kuru: true })[0]).toBe('KURU: denetimler geçti, hiçbir şey yazılmadı · il bitlis');
    expect(arastirmaYazimSatiri(r, { kuru: false }).join('\n')).not.toMatch(/Ahlat|38\.7/);
  });
});
