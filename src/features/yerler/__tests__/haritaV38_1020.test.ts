// #1020 Harita v38: "Yakındaki diğer yerler"in saf kuralları ve Edge Function isteği. KK6 sekme eşlemesi (tek yer:
// `supabase/functions/_shared/digerYerler.ts`), KK7 alan ve tembel eşik, KK8 tekrar yok, KK5 satır metni, KK9 en dar alan maskesi.
// Bütün kimlikler ve adlar uydurmadır (Google cevabı değil).
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { digerAlani, digerAltMetni, digerAyracY, digerBaslikGorunur, digerEsigi, digerSatirlari, digerSekmesi, DIGER_EN_AZ_M, DIGER_EN_COK_M } from '@/features/yerler/haritaV38';
import type { V24Yer } from '@/features/yerler/haritaV24';

import { DIGER_SEKMELERI, digerEslemesi, digerSekmesindeMi, digerSuz } from '../../../../supabase/functions/_shared/digerYerler';

const Y = (place_id: string, lat: number | null, lng: number | null): V24Yer => ({ place_id, ad: place_id, no: 1, lat, lng, ilce: null, kategori: null });

describe('KK6: sekme eşlemesi (tek yer)', () => {
  it.each([
    ['yemek', 'restaurant', true],
    ['yemek', 'turkish_restaurant', true],
    ['yemek', 'kebab_shop', true],
    ['yemek', 'cafe', false],
    ['yemek', 'bakery', false],
    ['tatli_kahve', 'cafe', true],
    ['tatli_kahve', 'bakery', true],
    ['tatli_kahve', 'restaurant', false],
    ['tarih', 'museum', true],
    ['tarih', 'mosque', true],
    ['tarih', 'historical_landmark', true],
    ['tarih', 'park', false],
    ['muze', 'museum', true],
    ['muze', 'mosque', false],
    ['doga', 'park', true],
    ['doga', 'national_park', true],
    ['doga', 'museum', false],
    ['carsi', 'market', true],
    ['carsi', 'clothing_store', true],
    ['carsi', 'shopping_mall', true],
    ['carsi', 'cafe', false],
    // Soru 8 (Ürün kararı): `store` ve diğer `*_store` (market zinciri, kırtasiye…) Çarşı değil.
    ['carsi', 'store', false],
    ['carsi', 'grocery_store', false],
    ['carsi', 'supermarket', false],
    ['carsi', 'convenience_store', false],
    ['hepsi', 'cafe', true],
    ['hepsi', 'clothing_store', true],
    ['hepsi', 'store', false],
    ['hepsi', 'hardware_store', false],
    ['hepsi', 'hotel', false],
    ['hepsi', 'dentist', false],
  ])('%s · %s → %s', (sekme, tip, beklenen) => {
    expect(digerSekmesindeMi(sekme, tip)).toBe(beklenen);
  });

  it('boş tip hiçbir sekmeye girmez; Manzara ve Aktivite (KK6\'da yok) ve tanınmayan sekmede eşleme yok', () => {
    expect(digerSekmesindeMi('hepsi', null)).toBe(false);
    expect(digerEslemesi('manzara')).toBeNull();
    expect(digerEslemesi('aktivite')).toBeNull();
    expect(digerEslemesi('bilinmeyen')).toBeNull();
    expect(digerEslemesi('__proto__')).toBeNull();
    expect(DIGER_SEKMELERI).toContain('hepsi');
  });

  it('istek tipleri Table A içinden ve en çok 50 (includedTypes sınırı); Hepsi beş sekmenin birleşimi', () => {
    for (const s of ['hepsi', 'yemek', 'tatli_kahve', 'tarih', 'muze', 'doga', 'carsi']) {
      const e = digerEslemesi(s)!;
      expect(e.istek.length).toBeGreaterThan(0);
      expect(e.istek.length).toBeLessThanOrEqual(50);
      expect(new Set(e.istek).size).toBe(e.istek.length);
    }
    expect(digerEslemesi('hepsi')!.istek).toEqual(expect.arrayContaining(['restaurant', 'cafe', 'museum', 'mosque', 'park', 'shopping_mall']));
    expect(digerEslemesi('hepsi')!.istek).not.toContain('store');
  });

  it('Soru 8: Çarşı istek ve birincil tipleri yalnız Ürün\'ün dokuz tipi', () => {
    const DOKUZ = ['shopping_mall', 'market', 'farmers_market', 'flea_market', 'department_store', 'gift_shop', 'book_store', 'clothing_store', 'jewelry_store'];
    const e = digerEslemesi('carsi')!;
    expect([...e.istek].sort()).toEqual([...DOKUZ].sort());
    for (const tip of DOKUZ) expect(e.birincil(tip)).toBe(true);
    for (const tip of ['store', 'shoe_store', 'electronics_store', 'grocery_store', 'home_goods_store']) expect(e.birincil(tip)).toBe(false);
  });

  it('cevap süzgeci: sekmeye girmeyen birincil tip düşer, sıra korunur, en çok 20', () => {
    const yerler = [
      { place_id: 'a', ad: 'A', lat: 0, lng: 0, primary_type: 'cafe' },
      { place_id: 'b', ad: 'B', lat: 0, lng: 0, primary_type: 'restaurant' },
      { place_id: 'c', ad: 'C', lat: 0, lng: 0, primary_type: 'bakery' },
    ];
    expect(digerSuz('tatli_kahve', yerler).map((y) => y.place_id)).toEqual(['a', 'c']);
    expect(digerSuz('hepsi', Array.from({ length: 30 }, (_, i) => ({ ...yerler[0], place_id: `x${i}` })))).toHaveLength(20);
  });

  it('istemci sekmesi: null = Hepsi; bölümü olmayan sekmede null', () => {
    expect(digerSekmesi(null)).toBe('hepsi');
    expect(digerSekmesi('yemek')).toBe('yemek');
    expect(digerSekmesi('manzara')).toBeNull();
  });
});

describe('KK7: alan (bölge merkezi ve yarıçapı)', () => {
  const yerler = [Y('a', 40.0, 31.0), Y('b', 40.02, 31.0), Y('c', 41.0, 32.0), Y('d', null, null)];
  const bolgeler = [{ id: 'b1', ad: 'Merkez', yerler: ['a', 'b'] }];

  it('seçili bölgenin yerlerinin ağırlık merkezi; yarıçap en uzak yer + pay, en az 1 km', () => {
    const a = digerAlani({ yerler, bolgeler, seciliBolge: 'b1', elle: false, ilVar: true })!;
    expect(a.merkez.lat).toBeCloseTo(40.01, 6);
    expect(a.merkez.lng).toBeCloseTo(31.0, 6);
    expect(a.yaricapM).toBeGreaterThanOrEqual(DIGER_EN_AZ_M);
    expect(a.yaricapM).toBeLessThan(2000);
  });

  it('"Tüm {il}" bütün konumlu yerler; yarıçap en çok 15 km', () => {
    const a = digerAlani({ yerler, bolgeler, seciliBolge: 'tum', elle: false, ilVar: true })!;
    expect(a.yaricapM).toBe(DIGER_EN_COK_M);
  });

  it('elle gezinmede, il listesi yokken ya da bilinmeyen bölgede alan yok; aynı bölge aynı anahtar', () => {
    expect(digerAlani({ yerler, bolgeler, seciliBolge: 'b1', elle: true, ilVar: true })).toBeNull();
    expect(digerAlani({ yerler, bolgeler, seciliBolge: 'b1', elle: false, ilVar: false })).toBeNull();
    expect(digerAlani({ yerler, bolgeler, seciliBolge: 'yok', elle: false, ilVar: true })).toBeNull();
    const a = digerAlani({ yerler, bolgeler, seciliBolge: 'b1', elle: false, ilVar: true })!;
    const b = digerAlani({ yerler: [...yerler], bolgeler, seciliBolge: 'b1', elle: false, ilVar: true })!;
    expect(a.anahtar).toBe(b.anahtar);
  });
});

describe('KK7: ayracın yeri (inceleme düzeltmesi)', () => {
  it('içerik yüksekliği − alt pay − bölüm yüksekliği; ölçülmeden null', () => {
    expect(digerAyracY({ icerikH: 1000, altPay: 16, bolumH: 300 })).toBe(684);
    expect(digerAyracY({ icerikH: 0, altPay: 16, bolumH: 300 })).toBeNull();
    expect(digerAyracY({ icerikH: 1000, altPay: 16, bolumH: 0 })).toBeNull();
  });

  it('başlıkta "+ yakındaki her yer" yüklenirken ve doluyken; boş ya da hatalıyken yok', () => {
    expect(digerBaslikGorunur('bekliyor', 0)).toBe(true);
    expect(digerBaslikGorunur('hazir', 3)).toBe(true);
    expect(digerBaslikGorunur('hazir', 0)).toBe(false);
    expect(digerBaslikGorunur('hata', 0)).toBe(false);
  });
});

describe('KK7: tembel eşik', () => {
  it('kısa yükseklikte, kart açıkken, ölçülmeden ya da zaten istenmişse denetim yok', () => {
    const t = { istendi: false, hal: 'yarim' as const, kartAcik: false, ayracY: 300, gorunenH: 400 };
    expect(digerEsigi(t)).toBe(-100);
    expect(digerEsigi({ ...t, ayracY: 900 })).toBe(500);
    expect(digerEsigi({ ...t, hal: 'kisa' })).toBeNull();
    expect(digerEsigi({ ...t, kartAcik: true })).toBeNull();
    expect(digerEsigi({ ...t, ayracY: null })).toBeNull();
    expect(digerEsigi({ ...t, istendi: true })).toBeNull();
  });
});

describe('KK8 · KK5: satırlar', () => {
  const G = (id: string, primary_type: string | null, lat = 40.0, lng = 31.0) => ({ place_id: id, ad: id, lat, lng, primary_type });

  it('önerilerde ya da listede olan ve tekrar eden yer çıkmaz; sıra korunur', () => {
    const s = digerSatirlari([G('a', 'cafe'), G('oneri', 'museum'), G('liste', 'park'), G('a', 'cafe'), G('b', 'park')], 'hepsi', new Set(['oneri']), (id) => id === 'liste');
    expect(s.map((y) => y.place_id)).toEqual(['a', 'b']);
  });

  it('KK6: cevap istemcide de sekmeye göre süzülür (sunucuyla aynı eşleme); bölümsüz sekmede boş', () => {
    const yerler = [G('k', 'cafe'), G('r', 'restaurant'), G('m', 'museum'), G('c', 'mosque'), G('p', 'park'), G('d', 'clothing_store'), G('h', 'dentist'), G('s', 'stationery_store')];
    const yok = () => false;
    const ids = (sekme: string | null) => digerSatirlari(yerler, sekme, new Set(), yok).map((y) => y.place_id);
    expect(ids('hepsi')).toEqual(['k', 'r', 'm', 'c', 'p', 'd']);
    expect(ids('yemek')).toEqual(['r']);
    expect(ids('tatli_kahve')).toEqual(['k']);
    expect(ids('tarih')).toEqual(['m', 'c']);
    expect(ids('muze')).toEqual(['m']);
    expect(ids('doga')).toEqual(['p']);
    expect(ids('carsi')).toEqual(['d']);
    expect(ids(null)).toEqual([]);
  });

  it('"tür · otele km" (süre yok); 1 km altı metre; otel yoksa merkeze; tip yoksa "Mekan"', () => {
    const otel = { lat: 40.0, lng: 31.0 };
    expect(digerAltMetni(G('m', 'museum', 40.0, 31.03), otel, null)).toBe('Müze · otele 3 km');
    expect(digerAltMetni(G('k', 'cafe', 40.003, 31.0), otel, null)).toMatch(/^Kafe · otele \d+ m$/);
    expect(digerAltMetni(G('r', 'restaurant', 40.0, 31.03), null, otel)).toBe('Restoran · merkeze 3 km');
    expect(digerAltMetni(G('x', null), null, null)).toBe('Mekan');
  });
});

describe('KK9: Edge Function isteği (en dar alan maskesi, Nearby Search Pro)', () => {
  const g = globalThis as unknown as { Deno?: unknown; fetch: typeof fetch };
  const eskiFetch = g.fetch;
  afterEach(() => {
    g.fetch = eskiFetch;
    delete g.Deno;
  });

  it('maske yalnız id, ad, konum, birincil tip; konaklama dışlanır; en çok 20; cevaptan yalnız bu alanlar', async () => {
    g.Deno = { env: { get: (k: string) => (k === 'GOOGLE_SERVER_KEY' ? 'test-anahtar' : undefined) } };
    const istekler: { url: string; basliklar: Record<string, string>; govde: Record<string, unknown> }[] = [];
    g.fetch = jest.fn(async (url: unknown, o?: { headers?: Record<string, string>; body?: string }) => {
      istekler.push({ url: String(url), basliklar: o?.headers ?? {}, govde: JSON.parse(o?.body ?? '{}') });
      return { ok: true, json: async () => ({ places: [{ id: 'x1', displayName: { text: 'Deneme' }, location: { latitude: 1, longitude: 2 }, primaryType: 'cafe', rating: 5 }, { displayName: { text: 'Kimliksiz' } }] }) } as unknown as Response;
    }) as unknown as typeof fetch;
    // Deno modülü (uygulama tsconfig'inde değil): yalnız kullanılan iki ad tiplenir.
    type GoogleModulu = { DIGER_MASKE: string; digerYerAra: (s: { merkez: { lat: number; lng: number }; yaricapM: number; tipler: readonly string[] }) => Promise<unknown[]> };
    const google = jest.requireActual<GoogleModulu>('../../../../supabase/functions/_shared/google');
    const yerler = await google.digerYerAra({ merkez: { lat: 40, lng: 31 }, yaricapM: 2000, tipler: digerEslemesi('tatli_kahve')!.istek });
    expect(istekler).toHaveLength(1);
    expect(istekler[0].url).toMatch(/places:searchNearby$/);
    expect(istekler[0].basliklar['x-goog-fieldmask']).toBe('places.id,places.displayName,places.location,places.primaryType');
    expect(google.DIGER_MASKE.split(',')).toHaveLength(4);
    expect(istekler[0].govde).toEqual(
      expect.objectContaining({ includedTypes: ['cafe', 'coffee_shop', 'bakery', 'tea_house', 'dessert_shop'], maxResultCount: 20, excludedTypes: ['lodging'], excludedPrimaryTypes: expect.arrayContaining(['hotel']) }),
    );
    expect(yerler).toEqual([{ place_id: 'x1', ad: 'Deneme', lat: 1, lng: 2, primary_type: 'cafe' }]);
  });
});
