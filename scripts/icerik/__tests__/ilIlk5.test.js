// #401 KK7: gezi doğrulayıcısı — duraklar il listesinin ilk 5'inden (sira 1–5) hiçbirini içermiyorsa UYARI ve gerekçe
// `notlar.il_ilk5`'te istenir. Eşleşme place_id ya da osm ile; gerekçe yazılmışsa ya da il dosyası yoksa uyarı yok.
import { IL_ILK, ilIlk5Denetle, planDenetle } from '../dogrula.mjs';

const IL = {
  il: 'Bolu',
  slug: 'bolu',
  oneriler: [
    // Sıra dosyada karışık: ilk 5 `sira` ile seçilir.
    { sira: 6, ad: 'Altıncı', kategori: 'doga', place_id: 'ChIJaltinci00001', osm: 'way/6' },
    { sira: 1, ad: 'Birinci', kategori: 'doga', place_id: 'ChIJbirinci00001', osm: 'node/1' },
    { sira: 2, ad: 'İkinci', kategori: 'doga', place_id: null, osm: 'way/2' },
    { sira: 3, ad: 'Üçüncü', kategori: 'tarih', place_id: 'ChIJucuncu000001' },
    { sira: 4, ad: 'Dördüncü', kategori: 'yemek', place_id: 'ChIJdorduncu0001' },
    { sira: 5, ad: 'Beşinci', kategori: 'manzara', place_id: 'ChIJbesinci00001' },
  ],
};

const plan = (duraklar, notlar = {}) => ({ sehir: { slug: 'bolu' }, gunler: [{ baslik: 'Gün', duraklar }], notlar });
const UYARI = /ilk 5 yerden hiçbirini içermiyor; gerekçeyi notlar\.il_ilk5'e yaz/;

describe('#401 KK7 il listesinin ilk 5 uyarısı', () => {
  it('ilk 5 sabiti', () => {
    expect(IL_ILK).toBe(5);
  });

  it('duraklar ilk 5ten hiçbirini içermiyorsa uyarır (6. sıradaki sayılmaz); iletide yer adı yok', () => {
    const u = ilIlk5Denetle(plan([{ place_id: 'ChIJaltinci00001', osm: 'way/6' }, { place_id: 'ChIJbaskayer0001' }]), IL);
    expect(u).toHaveLength(1);
    expect(u[0]).toMatch(UYARI);
    expect(u[0]).toContain('bolu');
    expect(u[0]).not.toMatch(/Birinci|Altıncı/);
  });

  it('place_id ile eşleşen bir durak yeter', () => {
    expect(ilIlk5Denetle(plan([{ place_id: 'ChIJbaskayer0001' }, { place_id: 'ChIJbesinci00001' }]), IL)).toEqual([]);
  });

  it('place_id yoksa osm ile eşleşir; durak birden çok günde olabilir', () => {
    const p = { sehir: { slug: 'bolu' }, gunler: [{ duraklar: [{ place_id: 'ChIJbaskayer0001' }] }, { duraklar: [{ place_id: 'ChIJbaskayer0002', osm: 'way/2' }] }] };
    expect(ilIlk5Denetle(p, IL)).toEqual([]);
  });

  it('notlar.il_ilk5 gerekçesi yazılmışsa uyarı yok; boş gerekçe sayılmaz', () => {
    const duraklar = [{ place_id: 'ChIJbaskayer0001' }];
    expect(ilIlk5Denetle(plan(duraklar, { il_ilk5: 'Gezi yalnız Mudurnu çarşısı; ilk 5 merkezde' }), IL)).toEqual([]);
    expect(ilIlk5Denetle(plan(duraklar, { il_ilk5: '   ' }), IL)).toHaveLength(1);
  });

  it('il dosyası yoksa ya da listesi boşsa denetim yok', () => {
    const duraklar = [{ place_id: 'ChIJbaskayer0001' }];
    expect(ilIlk5Denetle(plan(duraklar), null)).toEqual([]);
    expect(ilIlk5Denetle(plan(duraklar), { slug: 'bolu', oneriler: [] })).toEqual([]);
  });

  it('planDenetle uyarılarına girer (HATA değil); il verilmezse girmez', () => {
    const p = plan([{ place_id: 'ChIJbaskayer0001', ad: 'Yer', sure_dk: 45, kapali_gunler: [] }]);
    const ile = planDenetle(p, { il: IL });
    expect(ile.uyarilar.some((u) => UYARI.test(u))).toBe(true);
    expect(ile.hatalar.some((h) => UYARI.test(h))).toBe(false);
    expect(planDenetle(p).uyarilar.some((u) => UYARI.test(u))).toBe(false);
  });
});
