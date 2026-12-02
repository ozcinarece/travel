// #932 Çanta v36 saf hesaplar: "Hangi gezilerde?" ön seçimi (KK7), kategoride aynı ad (KK10), yeni eklenenler kategorinin başında
// (KK8), Profil › Çantam grupları (KK1 · KK3), kutuyu klavyenin üstünde tutan kaydırma (KK6). #900 renkleri (KK12): kanvas
// tablosuyla birebir ve kontrast.
import { describe, expect, it } from '@jest/globals';

import { grupSecimi, kaydirmaHedefi, kategorideAyni, onSecimTurleri, profilGruplari, vurguAnahtari, yenilerOnde, type Esya } from '@/features/canta/canta';
import { cantaKategori } from '@/theme';

const esya = (id: string, ad: string, kategori: string | null, etiketler: string[] = [], kategori_id: string | null = null): Esya => ({
  id,
  ad,
  kategori,
  kategori_id,
  etiketler,
  created_at: '2026-12-01T10:00:00Z',
});

describe('#932 KK7 "Hangi gezilerde?" ön seçimi', () => {
  it('süzgeç seçili değilse kategori varsayılanı: Kamp ekipmanı → Kamp, Plaj → Deniz, diğerleri ve kullanıcının kategorisi → Her gezi', () => {
    expect(onSecimTurleri({ kategori: 'kamp_ekipmani' })).toEqual(['kamp']);
    expect(onSecimTurleri({ kategori: 'plaj' }, 'tumu')).toEqual(['deniz']);
    expect(onSecimTurleri({ kategori: 'elektronik' })).toEqual([]);
    expect(onSecimTurleri({ kategori: 'diger' })).toEqual([]);
    expect(onSecimTurleri({ kategori: null })).toEqual([]);
  });

  it('süzgeç bir türse o tür; "Her gezi"yse boş (kategori varsayılanı geçmez)', () => {
    expect(onSecimTurleri({ kategori: 'elektronik' }, 'araba')).toEqual(['araba']);
    expect(onSecimTurleri({ kategori: 'kamp_ekipmani' }, 'deniz')).toEqual(['deniz']);
    expect(onSecimTurleri({ kategori: 'kamp_ekipmani' }, 'herGezi')).toEqual([]);
  });
});

describe('#932 KK10 kategoride aynı ad', () => {
  const liste = [esya('1', 'Mayo', 'kiyafet'), esya('2', 'Işık', 'kamp_ekipmani'), esya('3', 'Şal', null, [], 'k1')];
  it('boşluk ve büyük/küçük harf (Türkçe) farkı yok sayılır; yalnız aynı kategoride', () => {
    expect(kategorideAyni(liste, '  mayo ', { kategori: 'kiyafet', kategori_id: null })?.id).toBe('1');
    expect(kategorideAyni(liste, 'IŞIK', { kategori: 'kamp_ekipmani', kategori_id: null })?.id).toBe('2');
    expect(kategorideAyni(liste, 'Mayo', { kategori: 'plaj', kategori_id: null })).toBeUndefined();
    expect(kategorideAyni(liste, 'şal', { kategori: null, kategori_id: 'k1' })?.id).toBe('3');
    expect(kategorideAyni(liste, 'şal', { kategori: null, kategori_id: 'k2' })).toBeUndefined();
  });
  it('vurgu anahtarı kategori + ad anahtarı', () => {
    expect(vurguAnahtari({ ad: ' MAYO', kategori: 'kiyafet', kategori_id: null })).toBe(vurguAnahtari(liste[0]));
    expect(vurguAnahtari({ ad: 'Şal', kategori: null, kategori_id: 'k1' })).toBe('ozel:k1|şal');
  });
});

describe('#932 KK8 yeni eklenenler kategorinin başında', () => {
  it('bu açılışta eklenenler en yenisi üstte, diğerlerinin sırası korunur', () => {
    const g = [esya('1', 'Kafa feneri', 'kamp_ekipmani'), esya('2', 'Uyku tulumu', 'kamp_ekipmani'), esya('3', 'Kamp ocağı', 'kamp_ekipmani'), esya('4', 'Çakmak', 'kamp_ekipmani')];
    const yeniler = [vurguAnahtari(g[2]), vurguAnahtari(g[3])];
    expect(yenilerOnde(g, yeniler).map((e) => e.ad)).toEqual(['Çakmak', 'Kamp ocağı', 'Kafa feneri', 'Uyku tulumu']);
    expect(yenilerOnde(g, []).map((e) => e.id)).toEqual(['1', '2', '3', '4']);
  });
});

describe('#932 KK1 · KK3 Profil › Çantam grupları', () => {
  const liste = [esya('1', 'Powerbank', 'elektronik'), esya('2', 'Termos', 'kamp_ekipmani', ['kamp']), esya('3', 'Şal', null, ['kis'], 'k1')];
  const ozel = [{ id: 'k1', ad: 'Aksesuar' }];
  it('"Tümü"de her kategori bandı (boş olsa da) ve kullanıcının kategorileri; boşlar dolulardan sonra, ikisinde de başlığa göre, "Diğer" en sonda', () => {
    const g = profilGruplari(liste, ozel, 'tumu');
    expect(g.map((x) => x.baslik)).toEqual(['Aksesuar', 'Elektronik', 'Kamp ekipmanı', 'Bebek', 'Belgeler', 'Çocuk', 'Kıyafet', 'Kişisel bakım', 'Plaj', 'Sağlık', 'Yiyecek ve içecek', 'Diğer']);
    expect(g.find((x) => x.anahtar === 'elektronik')!.ogeler.map((e) => e.ad)).toEqual(['Powerbank']);
    expect(g.find((x) => x.anahtar === 'bebek')!.ogeler).toEqual([]);
    expect(g.find((x) => x.anahtar === 'ozel:k1')!.ogeler.map((e) => e.ad)).toEqual(['Şal']);
  });
  it('KK6: yalnız bu açılışta eklenenlerle dolan bant yerinde (boşların arasında) kalır; kutu kapanınca dolulara geçer', () => {
    const yeni = esya('9', 'Biberon', 'bebek');
    const ikinci = esya('10', 'Mama önlüğü', 'bebek');
    const once = profilGruplari(liste, ozel, 'tumu').map((x) => x.anahtar);
    const muaf = [vurguAnahtari(yeni), vurguAnahtari(ikinci)];
    const sonra = profilGruplari([...liste, yeni, ikinci], ozel, 'tumu', muaf);
    expect(sonra.map((x) => x.anahtar)).toEqual(once);
    expect(sonra.find((x) => x.anahtar === 'bebek')!.ogeler.map((e) => e.ad)).toEqual(['Biberon', 'Mama önlüğü']);
    // Dolu banda eklemek bandın yerini değiştirmez.
    const termos2 = esya('11', 'Çakmak', 'kamp_ekipmani', ['kamp']);
    expect(profilGruplari([...liste, termos2], ozel, 'tumu', [vurguAnahtari(termos2)]).map((x) => x.anahtar)).toEqual(once);
    // Kutu kapanınca (muaf boş) Bebek dolu bantların arasına, başlığa göre.
    expect(profilGruplari([...liste, yeni], ozel, 'tumu').map((x) => x.baslik).slice(0, 4)).toEqual(['Aksesuar', 'Bebek', 'Elektronik', 'Kamp ekipmanı']);
  });
  it('"Tümü"de eşya yokken bütün bantlar boş görünür', () => {
    const g = profilGruplari([], ozel, 'tumu');
    expect(g.map((x) => x.anahtar)).toEqual(['ozel:k1', 'bebek', 'belgeler', 'cocuk', 'elektronik', 'kamp_ekipmani', 'kiyafet', 'kisisel_bakim', 'plaj', 'saglik', 'yiyecek', 'diger']);
    expect(g.every((x) => x.ogeler.length === 0)).toBe(true);
  });
  it('süzgeç seçiliyken boş kalan bant gizlenir; bu açılışta eklenenler (muaf) süzgeçten bağımsız görünür', () => {
    expect(profilGruplari(liste, ozel, 'kamp').map((x) => x.anahtar)).toEqual(['kamp_ekipmani']);
    expect(profilGruplari(liste, ozel, 'herGezi').map((x) => x.anahtar)).toEqual(['elektronik']);
    const muaf = [vurguAnahtari(liste[0])];
    expect(profilGruplari(liste, ozel, 'kamp', muaf).map((x) => [x.anahtar, x.ogeler.map((e) => e.ad)])).toEqual([
      ['elektronik', ['Powerbank']],
      ['kamp_ekipmani', ['Termos']],
    ]);
  });
  it('grup anahtarından kategori seçimi', () => {
    expect(grupSecimi('plaj')).toEqual({ kategori: 'plaj', kategori_id: null });
    expect(grupSecimi('ozel:k1')).toEqual({ kategori: null, kategori_id: 'k1' });
  });
});

describe('#932 KK6 kutuyu klavyenin üstünde tutan kaydırma', () => {
  it('kutu görünürse kaymaz; altı örtülüyse kutunun altı örtünün 8 pt üstüne gelir; üstte kaldıysa 8 pt boşlukla görünür', () => {
    expect(kaydirmaHedefi({ kutuUst: 100, kutuAlt: 190, ofset: 0, gorunum: 600, ortu: 0 })).toBeNull();
    expect(kaydirmaHedefi({ kutuUst: 540, kutuAlt: 630, ofset: 0, gorunum: 600, ortu: 300 })).toBe(338);
    expect(kaydirmaHedefi({ kutuUst: 540, kutuAlt: 630, ofset: 400, gorunum: 600, ortu: 300 })).toBeNull();
    expect(kaydirmaHedefi({ kutuUst: 40, kutuAlt: 130, ofset: 200, gorunum: 600, ortu: 300 })).toBe(32);
    // Kutu görünür alandan büyükse üst kenarı görünür kalır.
    expect(kaydirmaHedefi({ kutuUst: 500, kutuAlt: 900, ofset: 0, gorunum: 600, ortu: 300 })).toBe(492);
  });
});

function goreliParlaklik(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const kontrast = (a: string, b: string) => {
  const [x, y] = [goreliParlaklik(a), goreliParlaklik(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

describe('#900 · #932 KK12 kategori renkleri (not `nCanta29`)', () => {
  it('kanvas tablosuyla birebir; "Diğer" (ve kullanıcının kategorileri) gri', () => {
    expect(cantaKategori).toEqual({
      elektronik: { zemin: '#E6EEFA', yazi: '#2F5BD3' },
      kamp_ekipmani: { zemin: '#E3F4EC', yazi: '#0E7A52' },
      kisisel_bakim: { zemin: '#F3E8FA', yazi: '#7B4FE0' },
      kiyafet: { zemin: '#FFF1DC', yazi: '#9A5B00' },
      belgeler: { zemin: '#EEF0F4', yazi: '#4A5060' },
      saglik: { zemin: '#FDE8E8', yazi: '#C53B3B' },
      plaj: { zemin: '#E2F4FA', yazi: '#1A7FA3' },
      bebek: { zemin: '#FFF1E6', yazi: '#C9590A' },
      cocuk: { zemin: '#FFF6D6', yazi: '#8A6A00' },
      yiyecek: { zemin: '#FFEEDB', yazi: '#A65A00' },
      diger: { zemin: '#EEF0F4', yazi: '#4A5060' },
    });
  });

  it('bant yazısı/zemin kontrastı: kanvastaki dört renk 4,5:1 altında (Ürün kararı bekliyor), diğerleri ≥ 4,5', () => {
    const dusuk = Object.entries(cantaKategori)
      .filter(([, r]) => kontrast(r.yazi, r.zemin) < 4.5)
      .map(([k]) => k)
      .sort();
    // Kanvastaki dört renk 12 pt kalın yazıda 4,5:1'in altında (kişisel bakım 4,39 · sağlık 4,40 · plaj 4,03 · bebek 3,86); renk
    // kanvastan değiştirilmez, liste değişirse bu test haber verir.
    expect(dusuk).toEqual(['bebek', 'kisisel_bakim', 'plaj', 'saglik']);
    for (const r of Object.values(cantaKategori)) expect(kontrast(r.yazi, r.zemin)).toBeGreaterThanOrEqual(3.8);
  });
});
