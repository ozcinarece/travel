// #968 Çanta v37 saf hesaplar: ortak liste kategori bantları (KK1), "Sadece benimkiler" (KK2), "Kim getirecek?" sayıları (KK4),
// getireni kim değiştirir (KK5; veritabanı kuralıyla aynı), özet metni ve "Ayşe'ye verildi" ekleri.
import { describe, expect, it } from '@jest/globals';

import { getireniDegistirebilir, ortakGruplari, ortakKategorili, ortakSilinebilir, sadeceBenimkiler, ustlenmeSayilari, type CantaMaddesi } from '@/features/canta/canta';
import { t } from '@/i18n';
import { iyelikEkli, yonelmeEkli } from '@/lib/ek';
import { cantaKategori, cantaV37 } from '@/theme';

const madde = (id: string, ad: string, kategori: string | null, getiren_id: string | null = null): CantaMaddesi => ({
  id,
  trip_id: 't1',
  kapsam: 'ortak',
  sahip_id: null,
  ad,
  kategori,
  kategori_id: null,
  cantada: false,
  getiren_id,
  esya_id: null,
  created_at: '2026-12-01T10:00:00Z',
});

const ORTAK = [
  madde('1', 'Çadır', 'kamp_ekipmani', 'mert'),
  madde('2', 'Kamp ocağı ve tüp', 'kamp_ekipmani', 'ben'),
  madde('3', 'Katlanır masa', 'kamp_ekipmani'),
  madde('4', 'Güneş kremi', 'kisisel_bakim'),
  madde('5', 'İlk yardım kiti', 'saglik', 'mert'),
  madde('6', 'Hoparlör', null, 'ben'),
];

describe('#968 KK1 ortak liste bantları', () => {
  it('kategoriye göre, başlığa göre sıralı; kategorisi olmayan eski ortak madde "Diğer" bandında, en sonda', () => {
    const g = ortakGruplari(ORTAK);
    expect(g.map((x) => x.anahtar)).toEqual(['kamp_ekipmani', 'kisisel_bakim', 'saglik', 'diger']);
    expect(g[0].ogeler.map((m) => m.ad)).toEqual(['Çadır', 'Kamp ocağı ve tüp', 'Katlanır masa']);
    expect(g[3].ogeler.map((m) => m.id)).toEqual(['6']);
  });
  it('ortakKategorili kategorili maddeye dokunmaz', () => {
    const k = ortakKategorili(ORTAK);
    expect(k[0]).toBe(ORTAK[0]);
    expect(k[5].kategori).toBe('diger');
    expect(ORTAK[5].kategori).toBeNull();
  });
});

describe('#968 KK2 özet ve süzgeç', () => {
  it('"Sadece benimkiler" yalnız getireni ben olanlar; kapalıyken hepsi', () => {
    expect(sadeceBenimkiler(ORTAK, 'ben', true).map((m) => m.id)).toEqual(['2', '6']);
    expect(sadeceBenimkiler(ORTAK, 'ben', false)).toHaveLength(6);
    expect(sadeceBenimkiler(ORTAK, undefined, true)).toEqual([]);
  });
  it('özet: "7 eşyadan 2\'si üstlenilmedi" (sayının iyelik eki)', () => {
    expect(t('canta.v37.ozet', { m: 7, n: iyelikEkli(2) })).toBe("7 eşyadan 2'si üstlenilmedi");
    expect(t('canta.v37.ozet', { m: 4, n: iyelikEkli(1) })).toBe("4 eşyadan 1'i üstlenilmedi");
    expect(t('canta.v37.ozet', { m: 10, n: iyelikEkli(6) })).toBe("10 eşyadan 6'sı üstlenilmedi");
  });
});

describe('#968 KK3 · KK4', () => {
  it('"Üstlenilmedi" renkleri kanvastan (Sağlık bandıyla aynı kırmızı)', () => {
    expect(cantaV37).toEqual(expect.objectContaining({ ustlenilmediZemin: '#FDE8E8', ustlenilmedi: '#C53B3B', benHapZemin: '#EEF3FF' }));
    expect(cantaKategori.saglik).toEqual({ zemin: cantaV37.ustlenilmediZemin, yazi: cantaV37.ustlenilmedi });
  });
  it('"Kim getirecek?" sayıları: kişi başına üstlendiği; üstlenilmeyen sayılmaz', () => {
    const s = ustlenmeSayilari(ORTAK);
    expect(s.get('ben')).toBe(2);
    expect(s.get('mert')).toBe(2);
    expect(s.get('ayse')).toBeUndefined();
  });
  it('bant: "Ayşe\'ye verildi", "Mert\'e verildi"', () => {
    expect(t('canta.v37.verildi', { kisiye: yonelmeEkli('Ayşe') ?? '' })).toBe("Ayşe'ye verildi");
    expect(t('canta.v37.verildi', { kisiye: yonelmeEkli('Mert') ?? '' })).toBe("Mert'e verildi");
    expect(t('canta.v37.verildi', { kisiye: yonelmeEkli('Okan') ?? '' })).toBe("Okan'a verildi");
  });
});

describe('#968 KK5 getireni kim değiştirir', () => {
  it('üstlenilmeyeni herkes; üstlenileni yalnız getiren ya da gezi yöneticisi', () => {
    expect(getireniDegistirebilir({ getiren_id: null }, 'ayse', false)).toBe(true);
    expect(getireniDegistirebilir({ getiren_id: 'ayse' }, 'ayse', false)).toBe(true);
    expect(getireniDegistirebilir({ getiren_id: 'mert' }, 'ayse', false)).toBe(false);
    expect(getireniDegistirebilir({ getiren_id: 'mert' }, 'ayse', true)).toBe(true);
    expect(getireniDegistirebilir({ getiren_id: 'mert' }, undefined, false)).toBe(false);
  });

  it('#1025 KK1: ortak eşyayı silebilir mi — RLS `canta_maddeleri_delete` ile aynı', () => {
    const uyeler = [{ id: 'ayse' }, { id: 'mert' }];
    expect(ortakSilinebilir({ getiren_id: null }, 'ayse', false, uyeler)).toBe(true);
    expect(ortakSilinebilir({ getiren_id: 'ayse' }, 'ayse', false, uyeler)).toBe(true);
    expect(ortakSilinebilir({ getiren_id: 'mert' }, 'ayse', false, uyeler)).toBe(false);
    expect(ortakSilinebilir({ getiren_id: 'mert' }, 'ayse', true, uyeler)).toBe(true);
    // Getiren gezide değil (ayrıldı ya da çıkarıldı): herkes siler.
    expect(ortakSilinebilir({ getiren_id: 'zeynep' }, 'ayse', false, uyeler)).toBe(true);
  });
});
