// #800 Çanta v20 Parça 1: saf hesaplar — başlangıç listesi (KK2), süzgeçler ve kategori grupları (KK3), gezinin türüne uyan
// eşyalar (KK5), ilerleme ve başlık alt satırı (KK6), Türkçe büyük harf (KK11). Parça 2: kişi sırası ve yüz renkleri, ortak
// liste özeti ve bölümleri (KK7, KK10), "Üstlendiğin ortak eşyalar" (KK9), doldurmada ortak listedeki aynı adlı eşya.
import { describe, expect, it } from '@jest/globals';

import tr from '@/i18n/tr.json';
import { kisiRengi } from '@/lib/kisiRengi';
import { cantaV20 } from '@/theme';

import {
  BASLANGIC,
  adaGoreTekil,
  cantaKisileri,
  cantamiEtkiler,
  ayirtEdilenOrtakIdleri,
  ortagiEtkiler,
  ortakBolumleri,
  ortakOzeti,
  ustlendiklerim,
  baslangicListesi,
  hapSirasi,
  cantaAltSatiri,
  cantaGirisMetni,
  ETIKETLER,
  ilerleme,
  KATEGORILER,
  kategoriGruplari,
  suz,
  suzgecler,
  trBuyuk,
  uyanEsyalar,
  type CantaMaddesi,
  type Esya,
} from '../canta';

let sayac = 0;
const esya = (ad: string, kategori: string | null, etiketler: string[] = [], kategori_id: string | null = null): Esya => ({
  id: `e${++sayac}`,
  ad,
  kategori,
  kategori_id,
  etiketler,
  created_at: `2026-11-30T10:00:${String(sayac).padStart(2, '0')}Z`,
});
const madde = (ad: string, esya_id: string | null = null, cantada = false): CantaMaddesi => ({
  id: `m-${ad}`,
  trip_id: 't1',
  kapsam: 'kisisel',
  sahip_id: 'ben',
  ad,
  kategori: 'elektronik',
  kategori_id: null,
  cantada,
  getiren_id: null,
  esya_id,
  created_at: '2026-11-30T10:00:00Z',
});

describe('#800 KK2 başlangıç listesi', () => {
  it('issue listesindeki 24 eşya; adlar tr.json\'dan, kategori ve etiketler sözlükte', () => {
    const liste = baslangicListesi();
    expect(liste).toHaveLength(24);
    expect(liste.map((e) => e.ad)).toEqual([
      'Telefon şarj aleti', 'Powerbank', 'Kulaklık', 'Araç içi telefon tutucu',
      'Kimlik ve ehliyet', 'Pasaport',
      'Diş fırçası ve macun', 'Şampuan', 'Deodorant', 'Güneş kremi',
      'Ağrı kesici', 'Yara bandı',
      'Rüzgarlık', 'Mayo', 'Terlik', 'Bere ve eldiven',
      'Uyku tulumu', 'Kafa lambası', 'Mat', 'Termos',
      'Plaj havlusu', 'Şnorkel',
      'Su matarası', 'Atıştırmalık',
    ]);
    for (const e of BASLANGIC) {
      expect(KATEGORILER).toContain(e.kategori);
      for (const x of e.etiketler) expect(ETIKETLER).toContain(x);
    }
    expect(liste.find((e) => e.ad === 'Güneş kremi')?.etiketler).toEqual(['deniz', 'kamp']);
    expect(liste.find((e) => e.ad === 'Pasaport')?.etiketler).toEqual(['yurtdisi']);
    expect(liste.find((e) => e.ad === 'Powerbank')?.etiketler).toEqual([]);
  });

  it('kategori ve etiket adları not nCanta20 ile aynı; kategori sırası kanvas r38 Duzenle sırası (#806 KK+T5)', () => {
    expect(KATEGORILER.map((k) => tr.canta.kategoriler[k])).toEqual([
      'Kişisel bakım', 'Kıyafet', 'Elektronik', 'Kamp ekipmanı', 'Sağlık', 'Plaj', 'Bebek', 'Belgeler', 'Çocuk', 'Yiyecek ve içecek',
    ]);
    expect(ETIKETLER.map((e) => tr.canta.etiketler[e])).toEqual([
      'Şehir', 'Deniz tatili', 'Kamp', 'Kaplıca', 'Kış ve kayak', 'Doğa yürüyüşü', 'Yurt dışı', 'Araba yolculuğu',
    ]);
  });
});

describe('#800 KK11 Türkçe büyük harf', () => {
  it('i → İ, ı → I', () => {
    expect(trBuyuk('Elektronik')).toBe('ELEKTRONİK');
    expect(trBuyuk('Kişisel bakım')).toBe('KİŞİSEL BAKIM');
    expect(trBuyuk('Kamp ekipmanı')).toBe('KAMP EKİPMANI');
    expect(trBuyuk('Üstlendiğin ortak eşyalar')).toBe('ÜSTLENDİĞİN ORTAK EŞYALAR');
  });
});

describe('#800 KK3 süzgeçler ve gruplar', () => {
  const sarj = esya('Telefon şarj aleti', 'elektronik');
  const tutucu = esya('Araç içi telefon tutucu', 'elektronik', ['araba']);
  const tulum = esya('Uyku tulumu', 'kamp_ekipmani', ['kamp']);
  const termos = esya('Termos', 'kamp_ekipmani', ['araba', 'kamp']);
  const dis = esya('Diş fırçası ve macun', 'kisisel_bakim');
  const tripod = esya('Tripod', null, [], 'k1');
  const liste = [sarj, tutucu, tulum, termos, dis, tripod];

  it('Tümü, Her gezi, sonra kullanılan etiketler sabit sırada', () => {
    expect(suzgecler(liste)).toEqual(['tumu', 'herGezi', 'kamp', 'araba']);
    expect(suzgecler([])).toEqual(['tumu', 'herGezi']);
  });

  it('kullanılan etiketler çoktan aza (kanvas: Kamp, Deniz tatili, …); eşitlikte sabit sıra', () => {
    const ornek = [
      esya('Mayo', 'kiyafet', ['deniz']),
      esya('Şnorkel', 'plaj', ['deniz']),
      esya('Çadır', 'kamp_ekipmani', ['kamp']),
      esya('Tulum', 'kamp_ekipmani', ['kamp']),
      esya('Mat', 'kamp_ekipmani', ['kamp']),
      esya('Harita', 'belgeler', ['sehir']),
    ];
    expect(suzgecler(ornek)).toEqual(['tumu', 'herGezi', 'kamp', 'deniz', 'sehir']);
    // Başlangıç listesinde: Kamp 7, Deniz tatili 5, Doğa yürüyüşü 3, Araba yolculuğu 3 (eşit: sabit sıra), Kaplıca 2, Kış ve kayak 1, Yurt dışı 1.
    const baslangic = baslangicListesi().map((e) => esya(e.ad, e.kategori, e.etiketler));
    expect(suzgecler(baslangic)).toEqual(['tumu', 'herGezi', 'kamp', 'deniz', 'doga', 'araba', 'kaplica', 'kis', 'yurtdisi']);
  });

  it('hap sırası: seçililer önde; diğerleri sabit sırada ya da listede kullanım sıklığına göre', () => {
    // Kanvas EsyaEkle: Deniz tatili, Kamp ✓, sonra Şehir, Kaplıca, Kış ve kayak, Doğa yürüyüşü, Yurt dışı, Araba yolculuğu.
    expect(hapSirasi(['kamp', 'deniz'])).toEqual(['deniz', 'kamp', 'sehir', 'kaplica', 'kis', 'doga', 'yurtdisi', 'araba']);
    // Kanvas Aktar: Kamp, Araba yolculuğu ✓, Doğa yürüyüşü, Şehir (Doğa listede geçiyor, Şehir geçmiyor).
    expect(hapSirasi(['araba', 'kamp'], [esya('Kafa lambası', 'kamp_ekipmani', ['kamp', 'doga'])]).slice(0, 4)).toEqual(['kamp', 'araba', 'doga', 'sehir']);
  });

  it('süzgeç: Her gezi etiketsizler, etiket o etiketi taşıyanlar', () => {
    expect(suz(liste, 'herGezi').map((e) => e.ad)).toEqual(['Telefon şarj aleti', 'Diş fırçası ve macun', 'Tripod']);
    expect(suz(liste, 'araba').map((e) => e.ad)).toEqual(['Araç içi telefon tutucu', 'Termos']);
    expect(suz(liste, 'tumu')).toHaveLength(6);
  });

  it('kategori grupları adına göre alfabetik (kanvas: Elektronik, Kamp ekipmanı, Kişisel bakım), grup içi sıra korunur', () => {
    const gruplar = kategoriGruplari(liste, [{ id: 'k1', ad: 'Fotoğraf' }]);
    expect(gruplar.map((g) => g.baslik)).toEqual(['Elektronik', 'Fotoğraf', 'Kamp ekipmanı', 'Kişisel bakım']);
    expect(gruplar[0].ogeler.map((e) => e.ad)).toEqual(['Telefon şarj aleti', 'Araç içi telefon tutucu']);
  });
});

describe('#800 KK5 gezinin türüne uyan eşyalar', () => {
  const sarj = esya('Telefon şarj aleti', 'elektronik');
  const powerbank = esya('Powerbank', 'elektronik');
  const tutucu = esya('Araç içi telefon tutucu', 'elektronik', ['araba']);
  const termos = esya('Termos', 'kamp_ekipmani', ['araba', 'kamp']);
  const mayo = esya('Mayo', 'kiyafet', ['deniz', 'kaplica']);
  const liste = [sarj, powerbank, tutucu, termos, mayo];

  it('etiket kesişimi + her gezi; eşleşen etiketler sabit sırada', () => {
    const uyan = uyanEsyalar(liste, ['kamp', 'araba'], []);
    expect(uyan.map((e) => e.ad)).toEqual(['Telefon şarj aleti', 'Powerbank', 'Araç içi telefon tutucu', 'Termos']);
    expect(uyan.find((e) => e.ad === 'Termos')?.eslesen).toEqual(['kamp', 'araba']);
    expect(uyan.find((e) => e.ad === 'Powerbank')?.eslesen).toEqual([]);
  });

  it('aynı adlı iki eşya birlikte gelmez (Türkçe küçük harf, boşluk); adaGoreTekil ilkini tutar', () => {
    const iki = [esya('Şarj aleti', 'elektronik'), esya(' ŞARJ  ALETİ', 'elektronik', ['kamp']), esya('Islak mendil', 'saglik'), esya('ıslak mendil', 'saglik')];
    expect(uyanEsyalar(iki, ['kamp'], []).map((e) => e.ad)).toEqual(['Şarj aleti', 'Islak mendil']);
    expect(adaGoreTekil(iki).map((e) => e.ad)).toEqual(['Şarj aleti', 'Islak mendil']);
  });

  it('tür seçilmemişse yalnız her gezi eşyaları', () => {
    expect(uyanEsyalar(liste, [], []).map((e) => e.ad)).toEqual(['Telefon şarj aleti', 'Powerbank']);
  });

  it('çantada olan tekrar eklenmez: aynı kaynak ya da aynı ad (büyük/küçük harf, boşluk farkı yok sayılır)', () => {
    const uyan = uyanEsyalar(liste, ['kamp', 'araba'], [madde('Başka ad', sarj.id), madde('  POWERBANK ')]);
    expect(uyan.map((e) => e.ad)).toEqual(['Araç içi telefon tutucu', 'Termos']);
  });
});

describe('#800 KK6 ilerleme ve başlık', () => {
  it('"N/M çantada" ve oran', () => {
    expect(ilerleme([madde('a', null, true), madde('b'), madde('c', null, true), madde('d')])).toEqual({ cantada: 2, toplam: 4, oran: 0.5 });
    expect(ilerleme([])).toEqual({ cantada: 0, toplam: 0, oran: 0 });
  });

  it('#869 KK8 alt satır: tarih aralığı · türler (sabit sırada); tarih ya da tür yoksa o kısım yok', () => {
    const tarihli = { start_date: '2026-09-18', end_date: '2026-09-20' };
    expect(cantaAltSatiri(tarihli, ['araba', 'kamp'])).toBe('18–20 Eylül · Kamp · Araba yolculuğu');
    expect(cantaAltSatiri(tarihli, [])).toBe('18–20 Eylül');
    expect(cantaAltSatiri({ start_date: null, end_date: null }, ['kamp'])).toBe('Kamp');
    expect(cantaAltSatiri({ start_date: null, end_date: null }, [])).toBe('');
  });
});

describe('#869 KK10 gezi sayfası girişi', () => {
  it('"N/M hazır" (kişisel ve üstlendiğim ortaklar) · "K eşya üstlenilmedi"; boş kısımlar yazılmaz', () => {
    const ortak = [ortakMadde('Çadır', null), ortakMadde('Ocak', null), ortakMadde('Çöp poşeti', 'ben', true), ortakMadde('Masa', 'mert', true)];
    expect(cantaGirisMetni([madde('a', null, true), madde('b')], ortak, 'ben')).toBe('2/3 hazır · 2 eşya üstlenilmedi');
    expect(cantaGirisMetni([madde('a')], [], 'ben')).toBe('0/1 hazır');
    expect(cantaGirisMetni([], [ortakMadde('Çadır', null)], 'ben')).toBe('1 eşya üstlenilmedi');
    expect(cantaGirisMetni([], [], 'ben')).toBeNull();
  });
});

describe('#869 "Diğer" kategorisi', () => {
  it('Diğer grubu adından bağımsız en sonda', () => {
    const m = (ad: string, kategori: string) => ({ ...madde(ad), kategori });
    expect(kategoriGruplari([m('x', 'diger'), m('y', 'yiyecek'), m('z', 'belgeler')], []).map((g) => g.baslik)).toEqual(['Belgeler', 'Yiyecek ve içecek', 'Diğer']);
  });
});

const ortakMadde = (ad: string, getiren_id: string | null, cantada = false): CantaMaddesi => ({
  ...madde(ad, null, cantada),
  id: `o-${ad}`,
  kapsam: 'ortak',
  sahip_id: null,
  kategori: null,
  getiren_id,
});

describe('#800 Parça 2 ortak liste', () => {
  it('kişi sırası: önce ben, sonra katılma sırası; Sen Gece, diğerleri kişiye sabit (#806 KK+P2-5, #993 KK1)', () => {
    const uyeler = [
      { user_id: 'mert', display_name: 'Mert' },
      { user_id: 'ben', display_name: 'Ece', photo_url: 'f.jpg' },
      { user_id: 'ayse', display_name: 'Ayşe' },
    ];
    const kisiler = cantaKisileri(uyeler, 'ben', { ben: cantaV20.ben, palet: cantaV20.yuzler });
    expect(kisiler.map((k) => [k.id, k.ben, k.foto])).toEqual([
      ['ben', true, 'f.jpg'],
      ['mert', false, null],
      ['ayse', false, null],
    ]);
    // Kanvas r47: "Sen" Gece zeminde beyaz harf.
    expect(kisiler[0]).toMatchObject({ zemin: '#152A6B', harf: '#FFFFFF' });
    // Diğerleri Gece'yi hiç almaz; Mert'in rengi Ayşe ayrılınca değişmez (önce katıldı).
    expect(kisiler.slice(1).every((k) => k.zemin !== '#152A6B')).toBe(true);
    const ikinci = cantaKisileri([uyeler[0], uyeler[1]], 'ben', { ben: cantaV20.ben, palet: cantaV20.yuzler });
    expect(ikinci.find((k) => k.id === 'mert')).toMatchObject({ zemin: kisiler[1].zemin, harf: kisiler[1].harf });
    // Tek başına katılan kişi karma rengini alır (#692): her ekranda aynı.
    const tek = cantaKisileri([uyeler[1], uyeler[2]], 'ben', { ben: cantaV20.ben, palet: cantaV20.yuzler });
    expect(tek[1].zemin).toBe(kisiRengi('ayse', cantaV20.yuzler).zemin);
  });

  it('#993 KK1: dört kişilik gezide iki kişi aynı renge düşmez; kanvastaki dördüncü renk (#E3F4EC / #0E7A52) palette', () => {
    expect(cantaV20.yuzler).toContainEqual({ zemin: '#E3F4EC', harf: '#0E7A52' });
    // Karması aynı renge düşen kimlikler dahil 200 farklı dörtlü: hepsinde dört ayrı renk.
    for (let n = 0; n < 200; n++) {
      const uyeler = ['ben', `a${n}`, `b${n}`, `c${n}`].map((id) => ({ user_id: id, display_name: id }));
      const zeminler = cantaKisileri(uyeler, 'ben', { ben: cantaV20.ben, palet: cantaV20.yuzler }).map((k) => k.zemin);
      expect(new Set(zeminler).size).toBe(4);
    }
    // Beşinci kişiden sonra renk tekrarlanabilir ama Gece olmaz.
    const bes = ['ben', 'a', 'b', 'c', 'd'].map((id) => ({ user_id: id, display_name: id }));
    expect(cantaKisileri(bes, 'ben', { ben: cantaV20.ben, palet: cantaV20.yuzler })[4].zemin).not.toBe('#152A6B');
  });

  it('KK7/KK10: özet (N/M çantada, üstlenilmeyen sayısı) ve bölümler (eklenme sırası korunur)', () => {
    const ortak = [ortakMadde('JBL hoparlör', null), ortakMadde('Çadır', 'mert', true), ortakMadde('İlk yardım', null), ortakMadde('Çöp poşeti', 'ben')];
    expect(ortakOzeti(ortak)).toEqual({ cantada: 1, toplam: 4, oran: 0.25, ustlenilmedi: 2 });
    const b = ortakBolumleri(ortak);
    expect(b.ustlenilmedi.map((m) => m.ad)).toEqual(['JBL hoparlör', 'İlk yardım']);
    expect(b.ustlenilen.map((m) => m.ad)).toEqual(['Çadır', 'Çöp poşeti']);
    expect(ortakOzeti([])).toEqual({ cantada: 0, toplam: 0, oran: 0, ustlenilmedi: 0 });
  });

  it('KK9: Üstlendiğin ortak eşyalar yalnız getireni ben olanlar', () => {
    const ortak = [ortakMadde('Çadır', 'mert'), ortakMadde('Çöp poşeti', 'ben')];
    expect(ustlendiklerim(ortak, 'ben').map((m) => m.ad)).toEqual(['Çöp poşeti']);
    expect(ustlendiklerim(ortak, undefined)).toEqual([]);
  });

  it('KK5: ortakta başkasının getirdiği aynı adlı eşya `ortakGetiren` ile gelir; benim getirdiğim gelmez; üstlenilmeyen etkilemez', () => {
    const liste = [esya('Çadır', 'kamp_ekipmani'), esya('çöp  POŞETİ', 'kisisel_bakim'), esya('JBL hoparlör', 'elektronik'), esya('Powerbank', 'elektronik')];
    const ortak = [ortakMadde('Çadır', 'mert'), ortakMadde('Çöp poşeti', 'ben'), ortakMadde('JBL hoparlör', null)];
    const uyan = uyanEsyalar(liste, [], [], ortak, 'ben');
    expect(uyan.map((e) => [e.ad, e.ortakGetiren])).toEqual([
      ['Çadır', 'mert'],
      ['JBL hoparlör', null],
      ['Powerbank', null],
    ]);
  });
});

describe('#806 KK+P2-8 Realtime: benim çantamı etkileyen olay', () => {
  it('kişisel kayıt ya da getireni ben (önce/sonra) ise; silmede kimlik çantamdaysa; başkasının ortak maddesi etkilemez', () => {
    expect(cantamiEtkiler({ new: { id: 'm1', kapsam: 'kisisel', getiren_id: null }, old: { id: 'm1' } }, 'ben', [])).toBe(true);
    expect(cantamiEtkiler({ new: { id: 'o1', kapsam: 'ortak', getiren_id: 'ben' }, old: { id: 'o1' } }, 'ben', [])).toBe(true);
    expect(cantamiEtkiler({ new: { id: 'o1', kapsam: 'ortak', getiren_id: 'mert' }, old: { id: 'o1', getiren_id: 'ben' } }, 'ben', [])).toBe(true);
    expect(cantamiEtkiler({ new: { id: 'o1', kapsam: 'ortak', getiren_id: 'mert' }, old: { id: 'o1' } }, 'ben', ['m1'])).toBe(false);
    expect(cantamiEtkiler({ new: {}, old: { id: 'm1' } }, 'ben', ['m1'])).toBe(true);
    expect(cantamiEtkiler({ new: {}, old: { id: 'o9' } }, 'ben', ['m1'])).toBe(false);
  });
});

describe('#826 KK4 Realtime: ortak listeyi etkileyen olay', () => {
  it('silmede kimlik önbellekteki ortak maddelerdeyse yeniler, değilse (başka gezi) yenilemez; belirsizse yeniler', () => {
    expect(ortagiEtkiler({ eventType: 'DELETE', old: { id: 'o1' } }, ['o1', 'o2'])).toBe(true);
    expect(ortagiEtkiler({ eventType: 'DELETE', old: { id: 'x9' } }, ['o1', 'o2'])).toBe(false);
    expect(ortagiEtkiler({ eventType: 'DELETE', old: { id: 'x9' } }, undefined)).toBe(true);
    expect(ortagiEtkiler({ eventType: 'DELETE', old: {} }, ['o1'])).toBe(true);
    expect(ortagiEtkiler({ eventType: 'INSERT', old: {} }, ['o1'])).toBe(true);
    expect(ortagiEtkiler({ eventType: 'UPDATE', old: { id: 'x9' } }, ['o1'])).toBe(true);
  });
});

describe('#834 KK4 silmede ortak sayı: sayı listeden yeniyse kimlikle ayırt edilmez', () => {
  const liste = (ek: Partial<{ isInvalidated: boolean; fetchStatus: string; dataUpdatedAt: number }> = {}) => ({ data: [{ id: 'o1' }], isInvalidated: false, fetchStatus: 'idle', dataUpdatedAt: 100, ...ek });
  const sayi = (ek: Partial<{ isInvalidated: boolean; fetchStatus: string; dataUpdatedAt: number }> = {}) => ({ isInvalidated: false, fetchStatus: 'idle', dataUpdatedAt: 100, ...ek });
  it('liste taze ve sayı ondan eski ya da aynı yaşta: kimlikler verilir (başka gezinin silmesi yenilemez)', () => {
    expect(ayirtEdilenOrtakIdleri(liste(), sayi({ dataUpdatedAt: 90 }))).toEqual(['o1']);
    expect(ayirtEdilenOrtakIdleri(liste(), sayi())).toEqual(['o1']);
    expect(ayirtEdilenOrtakIdleri(liste(), undefined)).toEqual(['o1']);
    // Birlikte yenilemede sayı birkaç ms sonra gelir: daha yeni sayılmaz.
    expect(ayirtEdilenOrtakIdleri(liste(), sayi({ dataUpdatedAt: 140 }))).toEqual(['o1']);
  });
  it('kaçırılmış eklemeden sonra sayı listeden yeni: silinen madde listede yok ama sayıda; her silme yeniler', () => {
    const idler = ayirtEdilenOrtakIdleri(liste(), sayi({ dataUpdatedAt: 5000 }));
    expect(idler).toBeUndefined();
    expect(ortagiEtkiler({ eventType: 'DELETE', old: { id: 'o-yeni' } }, idler)).toBe(true);
  });
  it('liste ya da sayı geçersiz veya yükleniyorsa ayırt edilmez', () => {
    expect(ayirtEdilenOrtakIdleri(liste({ isInvalidated: true }), sayi())).toBeUndefined();
    expect(ayirtEdilenOrtakIdleri(liste({ fetchStatus: 'fetching' }), sayi())).toBeUndefined();
    expect(ayirtEdilenOrtakIdleri(liste(), sayi({ isInvalidated: true }))).toBeUndefined();
    expect(ayirtEdilenOrtakIdleri(liste(), sayi({ fetchStatus: 'fetching' }))).toBeUndefined();
    expect(ayirtEdilenOrtakIdleri(undefined, sayi())).toBeUndefined();
  });
});
