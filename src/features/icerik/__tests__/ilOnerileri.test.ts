// #401 KK5 (`Ekran07cIlOnerileri`): il önerilerinin uygulama kuralları — slug, dolu kategoriler, sekmeye göre süzme (sıra
// her zaman `sira`), alt satır (5 km ve altında km yok), eklenebilirlik, "Yakındaki diğer yerler" süzgeci.
import { describe, expect, it, jest } from '@jest/globals';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { doluKategoriler, durakTuru, eklenebilir, googleAltSatiri, ilceOnde, ilEslesmesi, ilSlugu, ilYeriAltSatiri, ilYeriHaritasi, ilYeriMekani, REHBER_ILI, sekmeyeGore, YAKIN_CIP, yakindakiDigerleri, type IlYeri } from '../ilOnerileri';
import { ILCE_ILI, ILLER } from '../ilTablosu';
import { slugUret } from '@/features/yonetim/gezi';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const yer = (sira: number, kategori: IlYeri['kategori'], ek: Partial<IlYeri> = {}): IlYeri => ({
  id: `y${sira}`,
  sira,
  ad: `Yer ${sira}`,
  kategori,
  ilce: 'Merkez',
  merkeze_km: null,
  neden: null,
  place_id: `p${sira}`,
  primary_type: null,
  lat: 40.7,
  lng: 31.6,
  ...ek,
});

describe('#401 il önerileri (uygulama)', () => {
  it('il slug: rehber şehrinin slug’ı, yoksa şehir adından', () => {
    expect(ilSlugu({ slug: 'bolu' }, 'Bolu')).toBe('bolu');
    expect(ilSlugu(undefined, 'Çanakkale, Türkiye')).toBe('canakkale');
    expect(ilSlugu(undefined, 'Şanlıurfa')).toBe('sanliurfa');
    expect(ilSlugu(undefined, '')).toBeNull();
  });

  it('dolu kategoriler BO süzgeç sırasıyla (Doğa · Yemek · Tarih · Müze · Çarşı · Aktivite · Tatlı ve kahve · Manzara)', () => {
    const liste = [yer(1, 'manzara'), yer(2, 'tatli_kahve'), yer(3, 'muze'), yer(4, 'doga'), yer(5, 'tarih'), yer(6, 'doga')];
    expect(doluKategoriler(liste)).toEqual(['doga', 'tarih', 'muze', 'tatli_kahve', 'manzara']);
    expect(doluKategoriler([])).toEqual([]);
  });

  it('sekme listeyi süzer; sıra her zaman sira', () => {
    const liste = [yer(3, 'doga'), yer(1, 'doga'), yer(2, 'yemek')];
    expect(sekmeyeGore(liste, null).map((y) => y.sira)).toEqual([1, 2, 3]);
    expect(sekmeyeGore(liste, 'doga').map((y) => y.sira)).toEqual([1, 3]);
    expect(sekmeyeGore(liste, 'muze')).toEqual([]);
  });

  it('alt satır "Kategori · İlçe · N km"; 5 km ve altında km yazmaz; ilçe yoksa atlanır', () => {
    expect(ilYeriAltSatiri({ kategori: 'doga', ilce: 'Mudurnu', merkeze_km: 31.4 })).toBe('Doğa · Mudurnu · 31 km');
    expect(ilYeriAltSatiri({ kategori: 'doga', ilce: 'Merkez', merkeze_km: 5 })).toBe('Doğa · Merkez');
    expect(ilYeriAltSatiri({ kategori: 'tatli_kahve', ilce: null, merkeze_km: 12 })).toBe('Tatlı ve kahve · 12 km');
    expect(ilYeriAltSatiri({ kategori: 'carsi', ilce: 'Merkez', merkeze_km: null })).toBe('Çarşı · Merkez');
  });

  it('kimliği ya da konumu olmayan yer listeye eklenemez; eklenebilen puansız, rehber kaydı', () => {
    expect(eklenebilir(yer(1, 'doga', { place_id: null }))).toBe(false);
    expect(eklenebilir(yer(1, 'doga', { lat: null, lng: null }))).toBe(false);
    expect(ilYeriMekani(yer(1, 'doga', { place_id: null }), null)).toBeNull();
    const m = ilYeriMekani(yer(1, 'yemek', { primary_type: 'restaurant' }), 'https://foto');
    expect(m).toMatchObject({ place_id: 'p1', ad: 'Yer 1', puan: null, neden: 'rehber', foto_uri: 'https://foto', dakika: 75 });
  });

  it('Yakındaki diğer yerler: il listesindekiler ve konaklama çıkar, popülerlik sırası; sekmenin kümesi', () => {
    const g = (id: string, puan: number, sayi: number, tip = 'park') => ({ place_id: id, ad: id, lat: 40.7, lng: 31.6, primary_type: tip, tz: null, puan, puan_sayisi: sayi, acik: null, ulke_kodu: null });
    const sonuc = yakindakiDigerleri([g('p1', 5, 900), g('a', 4.2, 50), g('b', 4.6, 800), g('otel', 4.9, 999, 'hotel')], new Set(['p1']));
    expect(sonuc.map((y) => y.place_id)).toEqual(['b', 'a']);
    expect(YAKIN_CIP.hepsi).toBe('gormen');
    expect(YAKIN_CIP.tatli_kahve).toBe('kafe');
  });

  it('Google satırı "Kategori · ★ puan · N km" (merkeze kuş uçuşu)', () => {
    const y = { primary_type: 'park', puan: 4.5, lat: 40.7, lng: 31.6 };
    expect(googleAltSatiri(y, { lat: 40.7, lng: 31.6355 })).toMatch(/★ 4,5 · 3 km$/);
    expect(googleAltSatiri({ ...y, puan: null }, null)).not.toMatch(/★|km/);
  });
});

describe('#777 il listesi: ilçe ve bölge seyahatleri kendi ilinin listesini bulur', () => {
  const kok = join(__dirname, '../../../..');
  const ilDosyasi = (slug: string) => JSON.parse(readFileSync(join(kok, 'icerik/iller', `${slug}.json`), 'utf8')) as { oneriler: { ilce?: string }[] };

  it('KK1.1: rehber şehri il slug’ıysa o', () => {
    expect(ilEslesmesi({ slug: 'bolu' }, 'Bolu')).toEqual({ slug: 'bolu', ad: 'Bolu', ilceler: null });
    expect(ilSlugu({ slug: 'bolu' }, 'Bolu')).toBe('bolu');
  });

  it('KK1.2: rehber şehri → il (Kapadokya, Safranbolu, Amasra, Sapanca); şehir adına bakılmaz', () => {
    expect(ilSlugu({ slug: 'kapadokya' }, 'Kapadokya')).toBe('nevsehir');
    expect(ilSlugu({ slug: 'safranbolu' }, 'Safranbolu')).toBe('karabuk');
    expect(ilSlugu({ slug: 'amasra' }, 'Amasra, Bartın')).toBe('bartin');
    expect(ilSlugu({ slug: 'sapanca' }, 'Sapanca')).toBe('sakarya');
    expect(ilEslesmesi({ slug: 'safranbolu' }, 'Safranbolu')?.ilceler).toEqual(['Safranbolu']);
  });

  it('KK1.2: rehberdeki her şehir (icerik/yerler, icerik/geziler) bir ile çözülür; bölge ilçeleri il listesinde var', () => {
    const sehirler = new Set(readdirSync(join(kok, 'icerik/yerler')));
    for (const f of readdirSync(join(kok, 'icerik/geziler')).filter((d) => d.endsWith('.json'))) {
      const { sehir } = JSON.parse(readFileSync(join(kok, 'icerik/geziler', f), 'utf8')) as { sehir: { slug?: string; yeni?: { slug: string } } };
      const slug = sehir.slug ?? sehir.yeni?.slug;
      if (slug) sehirler.add(slug);
    }
    expect(sehirler.size).toBeGreaterThan(15);
    for (const slug of sehirler) expect([slug, ILLER[ilSlugu({ slug }, null) ?? ''] ?? null]).toEqual([slug, expect.any(String)]);
    for (const [bolge, { il, ilceler }] of Object.entries(REHBER_ILI)) {
      const var_ = new Set(ilDosyasi(il).oneriler.map((y) => y.ilce));
      for (const ilce of ilceler) expect([bolge, ilce, var_.has(ilce)]).toEqual([bolge, ilce, true]);
    }
  });

  it('KK1.3: city_label’ın her virgüllü parçası 81 il adıyla; Türkçe harf ve büyük harf fark etmez', () => {
    expect(Object.keys(ILLER)).toHaveLength(81);
    expect(ilEslesmesi(undefined, 'Bodrum, Muğla')).toEqual({ slug: 'mugla', ad: 'Muğla', ilceler: ['Bodrum'] });
    expect(ilSlugu(undefined, 'Bodrum, MUĞLA, Türkiye')).toBe('mugla');
    expect(ilSlugu(undefined, 'İZMİR')).toBe('izmir');
    expect(ilSlugu(undefined, 'Iğdır')).toBe('igdir');
    expect(ilSlugu(undefined, 'Çanakkale, Türkiye')).toBe('canakkale');
    expect(ilSlugu(undefined, 'Şanlıurfa')).toBe('sanliurfa');
    // Rehber şehri il değilse ve tabloda yoksa şehir adına geçilir.
    expect(ilSlugu({ slug: 'bilinmeyen-bolge' }, 'Fethiye, Muğla')).toBe('mugla');
  });

  it('KK1.4 · KK4: ilçe ve belde adları (Bodrum, Fethiye, Göreme, Pamukkale, Uzungöl) ilçe → il tablosuyla', () => {
    expect(ilEslesmesi(undefined, 'Bodrum')).toEqual({ slug: 'mugla', ad: 'Muğla', ilceler: ['Bodrum'] });
    expect(ilEslesmesi(undefined, 'Fethiye')).toEqual({ slug: 'mugla', ad: 'Muğla', ilceler: ['Fethiye'] });
    expect(ilEslesmesi(undefined, 'Göreme')).toEqual({ slug: 'nevsehir', ad: 'Nevşehir', ilceler: ['Merkez'] });
    expect(ilEslesmesi(undefined, 'Pamukkale')).toEqual({ slug: 'denizli', ad: 'Denizli', ilceler: ['Pamukkale'] });
    expect(ilEslesmesi(undefined, 'Uzungöl, Çaykara')).toEqual({ slug: 'trabzon', ad: 'Trabzon', ilceler: ['Çaykara'] });
    expect(ilSlugu(undefined, 'UZUNGÖL')).toBe('trabzon');
    expect(ilSlugu(undefined, 'fethiye')).toBe('mugla');
    // İl adı ilçe adından önce gelir (3. yol 4. yoldan önce), sıra parçadan bağımsız; #787 KK1: aynı ilin ilçesi önde.
    expect(ilEslesmesi(undefined, 'Fethiye, Muğla')).toEqual({ slug: 'mugla', ad: 'Muğla', ilceler: ['Fethiye'] });
  });

  it('KK4: Kapadokya, Safranbolu, Amasra, Sapanca rehbersiz (yalnız şehir adıyla) da kendi ilinde', () => {
    expect(ilSlugu(undefined, 'Safranbolu, Karabük')).toBe('karabuk');
    expect(ilSlugu(undefined, 'Amasra')).toBe('bartin');
    expect(ilSlugu(undefined, 'Sapanca')).toBe('sakarya');
    expect(ilSlugu({ slug: 'kapadokya' }, null)).toBe('nevsehir');
  });

  it('KK1.4: rehber bölge adı rehber yüklenmemişken de (yalnız city_label) ile ve bölge ilçeleriyle çözülür; tablolar aynı', () => {
    expect(ilEslesmesi(undefined, 'Kapadokya')).toEqual({ slug: 'nevsehir', ad: 'Nevşehir', ilceler: REHBER_ILI.kapadokya.ilceler });
    expect(ilEslesmesi(undefined, 'KAPADOKYA, Türkiye')?.slug).toBe('nevsehir');
    for (const [bolge, v] of Object.entries(REHBER_ILI)) expect([bolge, ILCE_ILI[bolge]]).toEqual([bolge, v]);
  });

  it('KK1.4: resmî listede birden çok ilde geçen ilçe adları (Ereğli, Kemer, Yenişehir…) belirsiz → null', () => {
    for (const ad of ['Ereğli', 'Kemer', 'Yenişehir', 'Saray', 'Kale', 'Yenice', 'Yeşilyurt', 'Ortaköy', 'Altınyayla', 'Pınarbaşı', 'Akyaka']) expect([ad, ilEslesmesi(undefined, ad)]).toEqual([ad, null]);
    // İl adı varsa 3. yoldan çözülür.
    expect(ilSlugu(undefined, 'Ereğli, Konya')).toBe('konya');
    expect(ilSlugu(undefined, 'Kemer, Antalya')).toBe('antalya');
  });

  it('KK3: eşleşme il adını taşır (başlıklar "Muğla\'da", "Nevşehir\'de")', () => {
    expect(ilEslesmesi({ slug: 'kapadokya' }, 'Kapadokya')?.ad).toBe('Nevşehir');
    expect(ilEslesmesi(undefined, 'Fethiye')?.ad).toBe('Muğla');
    expect(ilEslesmesi(undefined, 'İzmir')?.ad).toBe('İzmir');
  });

  it('KK4: eşleşmeyen ad ("Atlantis") ve belirsiz ilçe (Merkez, Pazar) null → Google yedeği', () => {
    expect(ilEslesmesi(undefined, 'Atlantis')).toBeNull();
    expect(ilSlugu(undefined, 'Atlantis')).toBeNull();
    expect(ilSlugu(undefined, 'Merkez')).toBeNull();
    expect(ilSlugu(undefined, 'Pazar')).toBeNull();
    expect(ilSlugu(undefined, '')).toBeNull();
    expect(ilSlugu(undefined, null)).toBeNull();
  });

  it('üretilen ilçe tablosu (KK1.4): anahtar = slugUret(ilçe) (belde ve bölgeler hariç), her satır kendi iline çözülür', () => {
    const ozel = new Set(['goreme', 'uchisar', 'uzungol', 'ayder', 'oludeniz', 'dalyan', 'kapadokya']);
    for (const [k, v] of Object.entries(ILCE_ILI)) {
      expect([k, ILLER[v.il] !== undefined, v.ilceler.some((i) => slugUret(i) === k) || ozel.has(k)]).toEqual([k, true, true]);
      if (!ILLER[k]) expect([k, ilSlugu(undefined, k)]).toEqual([k, v.il]);
    }
    expect(ILCE_ILI.merkez).toBeUndefined();
  });

  it('KK2: ilçe/bölge eşleşmesinde önce o ilçe, sonra ilin geri kalanı; her grupta sira; sira görünen sıraya yeniden verilir', () => {
    const liste = [yer(1, 'doga', { ilce: 'Fethiye' }), yer(2, 'tarih', { ilce: 'Köyceğiz' }), yer(3, 'muze', { ilce: 'Bodrum' }), yer(4, 'doga', { ilce: 'Seydikemer' }), yer(5, 'yemek', { ilce: 'Bodrum' }), yer(6, 'doga', { ilce: null })];
    const s = ilceOnde(liste, ilEslesmesi(undefined, 'Bodrum')?.ilceler);
    expect(s.map((y) => y.id)).toEqual(['y3', 'y5', 'y1', 'y2', 'y4', 'y6']);
    expect(s.map((y) => y.sira)).toEqual([1, 2, 3, 4, 5, 6]);
    // Sekme ve numaralar (Keşfet: sekmeyeGore sırası, pin no = index + 1) görünen sırayı izler.
    expect(sekmeyeGore(s, 'doga').map((y) => y.id)).toEqual(['y1', 'y4', 'y6']);
    expect(sekmeyeGore(s, null).map((y) => y.id)).toEqual(['y3', 'y5', 'y1', 'y2', 'y4', 'y6']);
    // Bölge (Kapadokya): birden çok ilçe tek grup.
    const k = [yer(1, 'doga', { ilce: 'Hacıbektaş' }), yer(2, 'doga', { ilce: 'Ürgüp' }), yer(3, 'doga', { ilce: 'Merkez' }), yer(4, 'doga', { ilce: 'Kozaklı' })];
    expect(ilceOnde(k, ilEslesmesi({ slug: 'kapadokya' }, null)?.ilceler).map((y) => y.id)).toEqual(['y2', 'y3', 'y1', 'y4']);
  });

  it('KK2: il adıyla eşleşmede sıra yalnız sira (liste değişmez)', () => {
    const liste = [yer(1, 'doga', { ilce: 'Fethiye' }), yer(2, 'tarih', { ilce: 'Bodrum' })];
    expect(ilceOnde(liste, ilEslesmesi(undefined, 'Muğla')?.ilceler)).toEqual(liste);
    expect(ilceOnde(liste, ilEslesmesi({ slug: 'mugla' }, 'Bodrum')?.ilceler)).toEqual(liste);
  });
});

describe('#787 il listesi ilçe takibi', () => {
  it('KK1: virgüllü etikette kalan parça aynı ilin ilçesiyse o ilçe önde', () => {
    const es = ilEslesmesi(undefined, 'Bodrum, Muğla');
    expect(es).toEqual({ slug: 'mugla', ad: 'Muğla', ilceler: ['Bodrum'] });
    expect(ilEslesmesi(undefined, 'Muğla, Bodrum, Türkiye')).toEqual({ slug: 'mugla', ad: 'Muğla', ilceler: ['Bodrum'] });
    const liste = [
      { id: 'a', sira: 1, ilce: 'Fethiye' },
      { id: 'b', sira: 2, ilce: 'Bodrum' },
      { id: 'c', sira: 3, ilce: 'Bodrum' },
    ];
    expect(ilceOnde(liste, es?.ilceler).map((y) => [y.id, y.sira])).toEqual([['b', 1], ['c', 2], ['a', 3]]);
  });

  it('KK1: kalan parça başka ilin ilçesiyse ya da ilçe değilse il listesi olduğu gibi', () => {
    expect(ilEslesmesi(undefined, 'Fethiye, Antalya')).toEqual({ slug: 'antalya', ad: 'Antalya', ilceler: null });
    expect(ilEslesmesi(undefined, 'Muğla, Türkiye')).toEqual({ slug: 'mugla', ad: 'Muğla', ilceler: null });
    expect(ilEslesmesi(undefined, 'Muğla')).toEqual({ slug: 'mugla', ad: 'Muğla', ilceler: null });
  });

  it('KK1: il rehberi olan şehirde de ("Kadıköy, İstanbul") aynı ilin ilçesi önde', () => {
    expect(ilEslesmesi({ slug: 'istanbul' }, 'Kadıköy, İstanbul')).toEqual({ slug: 'istanbul', ad: 'İstanbul', ilceler: ['Kadıköy'] });
    expect(ilEslesmesi({ slug: 'antalya' }, 'Konyaaltı, Antalya, Türkiye')).toEqual({ slug: 'antalya', ad: 'Antalya', ilceler: ['Konyaaltı'] });
    expect(ilEslesmesi({ slug: 'istanbul' }, 'İstanbul')).toEqual({ slug: 'istanbul', ad: 'İstanbul', ilceler: null });
    expect(ilEslesmesi({ slug: 'istanbul' }, 'Bodrum, Muğla')).toEqual({ slug: 'istanbul', ad: 'İstanbul', ilceler: null });
  });

  it('KK1: belirsiz ilçe adı il yazılınca o ilde çözülür ("Kemer, Antalya"); tek başına eşleşmez', () => {
    expect(ilEslesmesi(undefined, 'Kemer, Antalya')).toEqual({ slug: 'antalya', ad: 'Antalya', ilceler: ['Kemer'] });
    expect(ilEslesmesi(undefined, 'Kemer, Muğla')).toEqual({ slug: 'mugla', ad: 'Muğla', ilceler: null });
    expect(ilEslesmesi(undefined, 'Kemer')).toBeNull();
    // "Merkez" il bağlamında da ilçe sayılmaz.
    expect(ilEslesmesi(undefined, 'Merkez, Muğla')).toEqual({ slug: 'mugla', ad: 'Muğla', ilceler: null });
  });

  it('KK4: "Ortahisar" belirsiz (Trabzon ilçesi, Ürgüp beldesi): tek başına eşleşme yok, Google yedeği', () => {
    expect(ilEslesmesi(undefined, 'Ortahisar')).toBeNull();
    expect(ILCE_ILI.ortahisar).toBeUndefined();
    // İl adı da yazılmışsa o ilde çözülür; Ortahisar yerleri Trabzon listesinde önde kalır.
    expect(ilEslesmesi(undefined, 'Ortahisar, Trabzon')).toEqual({ slug: 'trabzon', ad: 'Trabzon', ilceler: ['Ortahisar'] });
    expect(ilEslesmesi(undefined, 'Ortahisar, Nevşehir')).toEqual({ slug: 'nevsehir', ad: 'Nevşehir', ilceler: null });
  });
});

describe('#1256 durakTuru', () => {
  it('il listesindeki yerde listedeki kategori; değilse birincil tipin etiketi; tanınmayan kategori yok sayılır', () => {
    expect(durakTuru(null, 'doga')).toBe('Doğa');
    expect(durakTuru(null, 'tarih')).toBe('Tarih');
    expect(durakTuru('restaurant', 'yemek')).toBe('Yemek');
    expect(durakTuru('museum', null)).toBe('Müze');
    expect(durakTuru(null, undefined)).toBe('Mekan');
    expect(durakTuru('park', 'bilinmeyen')).toBe('Park');
  });
});

describe('#1273 KK3 ilYeriHaritasi', () => {
  it('önce seyahatin ilinin listesi; orada olmayan yer için diğer illerden alfabetik ilk il, sonra sira', () => {
    const birincil = [yer(1, 'doga', { place_id: 'ortak', ad: 'Bolu adı' }), yer(2, 'tarih', { place_id: 'bolu-2' }), yer(3, 'muze', { place_id: null })];
    const yedek = [
      { ...yer(1, 'muze', { place_id: 'ortak', ad: 'Amasya adı' }), il_slug: 'amasya' },
      { ...yer(5, 'manzara', { place_id: 'yalniz-yedek', ad: 'Zonguldak adı' }), il_slug: 'zonguldak' },
      { ...yer(9, 'yemek', { place_id: 'yalniz-yedek', ad: 'Aksaray 9' }), il_slug: 'aksaray' },
      { ...yer(2, 'carsi', { place_id: 'yalniz-yedek', ad: 'Aksaray 2' }), il_slug: 'aksaray' },
    ];
    const h = ilYeriHaritasi(birincil, yedek);
    expect(h.get('ortak')?.ad).toBe('Bolu adı');
    expect(h.get('bolu-2')?.kategori).toBe('tarih');
    expect(h.get('yalniz-yedek')).toMatchObject({ ad: 'Aksaray 2', kategori: 'carsi' });
    expect(h.size).toBe(3);
    // Seyahatin ili yoksa (birincil boş) yedeklerin alfabetik ilki.
    expect(ilYeriHaritasi(undefined, yedek).get('ortak')?.ad).toBe('Amasya adı');
  });
});
