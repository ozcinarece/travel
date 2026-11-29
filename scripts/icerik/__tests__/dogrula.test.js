// İçerik hattı doğrulayıcısı (docs/07): HATA yüklemeyi durdurur, UYARI rapora girer.
import {
  VARSAYILAN_DAKIKA,
  detayIdleri,
  mekanDurumuDenetle,
  dolarEtiketi,
  gunleriDenetle,
  kelimeSayisi,
  markdownHatalari,
  mekanIzleri,
  planDenetle,
  rehberDenetle,
  sehirKimligi,
  sehirKimligiSql,
  slugUret,
  yuklemeVerisi,
  yurumeDk,
  AMACLAR,
  amacHatasi,
  osmIdleri,
  osmKimlikSorgusu,
  osmKonumDenetle,
  adSade,
  adUyar,
  osmEslestir,
  osmOgeKonumu,
  osmUzaklik,
  osmEsleAyir,
  mesafeM,
  OSM_ESLESME_M,
  OSM_ALAN_ESLESME_M,
  OSM_ALAN_KUTU_EN_COK_M,
  osmDbKaydi,
  eslemeKareleri,
  eslemeYaricapi,
  yemekMi,
  GELISLER,
  aracDk,
  gelisYazimHatasi,
} from '../dogrula.mjs';
import { anahtarCifti, coz, sifrele } from '../sifre.mjs';
import { VARSAYILAN_DAKIKA as UYGULAMA_DAKIKA } from '../../../src/lib/kategori';

const ID = {
  kursunlu: 'ChIJkursunlu0001',
  modern: 'ChIJmodernmuze01',
  cam: 'ChIJcamsanatlar1',
  ogle: 'ChIJogleyemegi01',
  kafe: 'ChIJkafeyerim001',
  sazova: 'ChIJsazovaparki1',
};

const paragraf = (n) => Array.from({ length: n }, (_, i) => `kelime${i}`).join(' ');

function ornekPlan() {
  return {
    surum: 1,
    sehir: { slug: 'eskisehir' },
    gezi: {
      slug: 'eskisehirde-bir-hafta-sonu',
      baslik: "Eskişehir'de bir hafta sonu",
      ozet: 'Yürüyerek, rahat tempoda; ilk kez gidenler için',
      yazar_ad: 'Tripmate ekibi',
      yazi_md: [
        `Giriş ${paragraf(250)}.`,
        '',
        '> Pazartesi müzeler kapalı; planı hafta sonuna kur.',
        '',
        '## 1. gün · Odunpazarı',
        '',
        `Sabah [Kurşunlu Külliyesi](mekan:${ID.kursunlu}) ile başla, sonra [Modern Müze](mekan:${ID.modern}) ve [Cam Müzesi](mekan:${ID.cam}).`,
        `::mekan[${ID.modern}]`,
        '',
        `Öğlen [yemek](mekan:${ID.ogle}), akşamüstü **kahve** için [kafe](mekan:${ID.kafe}). ${paragraf(250)}`,
        '',
        '- Kısa madde, *italik* bir not',
        '',
        `Kısaltmak istersen [Sazova](mekan:${ID.sazova}) ekle.`,
      ].join('\n'),
    },
    gunler: [
      {
        baslik: 'Odunpazarı',
        duraklar: [
          { place_id: ID.kursunlu, osm: 'way/101', ad: 'Kurşunlu Külliyesi', sure_dk: 30, sure_gerekcesi: 'avlu küçük', kapali_gunler: [], rehber: 'kursunlu' },
          { place_id: ID.modern, osm: 'way/102', ad: 'Odunpazarı Modern Müze', sure_dk: 90, kapali_gunler: ['pazartesi'], rehber: 'omm' },
          { place_id: ID.cam, osm: 'node/103', ad: 'Çağdaş Cam Sanatları Müzesi', sure_dk: 45, sure_gerekcesi: 'tek kat', kapali_gunler: ['Pazartesi'], rehber: 'cam' },
          { place_id: ID.ogle, osm: 'node/104', ad: 'Öğle yemeği', sure_dk: 75, kapali_gunler: [], rehber: 'ogle' },
          { place_id: ID.kafe, osm: 'node/105', ad: 'Kafe', sure_dk: 30, kapali_gunler: [], rehber: 'kafe' },
        ],
      },
    ],
    ek_mekanlar: [{ place_id: ID.sazova, ad: 'Sazova Parkı' }],
    notlar: { dogrulanacaklar: [], fotograf_onerileri: [], varsayimlar: ['Hafta sonu: 1. gün cumartesi'] },
  };
}

// Odunpazarı çevresi: duraklar birbirine yürüme mesafesinde.
const det = (lat, lng, primary_type) => ({ lat, lng, primary_type, durum: 'OPERATIONAL' });

// Mekan rehberi: ~170 kelime, tek ipucu.
const ornekRehber = (ad) => `${ad} ${paragraf(80)}.\n\n${paragraf(80)}.\n\n> Girişte sağdaki merdivenden çık; üst kat daha sakin.`;
const REHBERLER = new Map(['kursunlu', 'omm', 'cam', 'ogle', 'kafe'].map((k) => [k, ornekRehber(k)]));
function detaylar() {
  return new Map([
    [ID.kursunlu, det(39.7627, 30.5261, 'mosque')],
    [ID.modern, det(39.7646, 30.5236, 'museum')],
    [ID.cam, det(39.764, 30.5248, 'museum')],
    [ID.ogle, det(39.7655, 30.5247, 'restaurant')],
    [ID.kafe, det(39.7660, 30.5240, 'cafe')],
    [ID.sazova, det(39.7536, 30.4556, 'park')],
  ]);
}

describe('slugUret', () => {
  it('Türkçe harfleri sadeleştirir, yalnız küçük harf, rakam ve tire', () => {
    expect(slugUret("Eskişehir'de bir hafta sonu")).toBe('eskisehirde-bir-hafta-sonu');
    expect(slugUret('Çarşı, Göl & Ülke — İzmir 2 gün')).toBe('carsi-gol-ulke-izmir-2-gun');
    expect(slugUret('a'.repeat(100))).toHaveLength(80);
  });
});

describe('planDenetle', () => {
  it('örnek plan temiz', () => {
    const { hatalar, uyarilar } = planDenetle(ornekPlan(), { rehberler: REHBERLER });
    expect(hatalar).toEqual([]);
    expect(uyarilar).toEqual([]);
  });

  it('uzunluk ve desen sınırları HATA', () => {
    const p = ornekPlan();
    p.gezi.baslik = 'x'.repeat(51);
    p.gezi.ozet = 'y'.repeat(71);
    p.gezi.slug = 'Buyuk_Harf';
    p.gunler[0].baslik = 'z'.repeat(31);
    p.gunler[0].duraklar[1].sure_dk = 10;
    p.gunler[0].duraklar[2].sure_dk = 45.5;
    p.gunler[0].duraklar[3].place_id = 'kisa';
    p.gunler[0].duraklar[4].ad = 'a'.repeat(121);
    const { hatalar } = planDenetle(p, { rehberler: REHBERLER });
    expect(hatalar).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^gezi\.baslik: 51 karakter/),
        expect.stringMatching(/^gezi\.ozet: 71 karakter/),
        expect.stringMatching(/^gezi\.slug/),
        expect.stringMatching(/^1\. gün: başlık 31 karakter/),
        expect.stringMatching(/^g1\.d2: sure_dk/),
        expect.stringMatching(/^g1\.d3: sure_dk/),
        expect.stringMatching(/^g1\.d4: place_id/),
        expect.stringMatching(/^g1\.d5: ad 121 karakter/),
      ]),
    );
  });

  it('yayin=true, Google alanları ve boş gün HATA', () => {
    const p = ornekPlan();
    p.gezi.yayin = true;
    p.gunler[0].duraklar[0].lat = 39.7;
    p.gunler[0].duraklar[1].puan = 4.6;
    p.gunler.push({ baslik: 'Boş', duraklar: [] });
    const { hatalar } = planDenetle(p, { rehberler: REHBERLER });
    expect(hatalar).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^yayin/),
        expect.stringMatching(/^gunler\[0\]\.duraklar\[0\]\.lat: plan dosyasında Google verisi/),
        expect.stringMatching(/^gunler\[0\]\.duraklar\[1\]\.puan/),
        '2. gün: en az 1 durak olmalı',
      ]),
    );
    expect(planDenetle({ ...ornekPlan(), gezi: { ...ornekPlan().gezi, yayin: false } }, { rehberler: REHBERLER }).hatalar).toEqual([]);
  });

  it('yazıda bilinmeyen mekan HATA; araştırmadaki ya da ek mekan geçer', () => {
    const p = ornekPlan();
    p.gezi.yazi_md += '\n\n::mekan[ChIJbilinmeyen001]';
    expect(planDenetle(p, { rehberler: REHBERLER }).hatalar).toEqual([expect.stringContaining('ChIJbilinmeyen001 ne durakta ne araştırmada')]);
    expect(planDenetle(p, { bilinenIdler: ['ChIJbilinmeyen001'], rehberler: REHBERLER }).hatalar).toEqual([]);
  });

  it('durak sayısı, yazıda geçmeyen durak, kelime sayısı, klişe UYARI', () => {
    const p = ornekPlan();
    p.gunler[0].duraklar = p.gunler[0].duraklar.slice(0, 3);
    p.gezi.yazi_md = p.gezi.yazi_md.replace(`[Cam Müzesi](mekan:${ID.cam})`, 'Cam Müzesi') + ' Muhteşem bir gün.';
    const { hatalar, uyarilar } = planDenetle(p, { bilinenIdler: [ID.ogle, ID.kafe], rehberler: REHBERLER });
    expect(hatalar).toEqual([]);
    expect(uyarilar).toEqual(
      expect.arrayContaining(['1. gün: 3 durak (önerilen 4–7)', expect.stringMatching(/^g1\.d3: yazıda bağlantılı geçmiyor/), 'yazi_md: klişe "muhteşem"']),
    );
    p.gezi.yazi_md = p.gezi.yazi_md.replace(paragraf(250), '').replace(paragraf(250), '');
    expect(planDenetle(p, { bilinenIdler: [ID.ogle, ID.kafe], rehberler: REHBERLER }).uyarilar).toEqual(expect.arrayContaining([expect.stringMatching(/^yazi_md: \d+ kelime/)]));
  });

  it('yeni şehir place_id ister', () => {
    const p = ornekPlan();
    p.sehir = { yeni: { ad: 'Bursa', slug: 'bursa' } };
    expect(planDenetle(p, { rehberler: REHBERLER }).hatalar).toEqual([expect.stringMatching(/^sehir\.yeni\.place_id/)]);
  });
});

describe('markdownHatalari', () => {
  it('uygulamanın çizdiği sözdizimi geçer', () => {
    const md = `Paragraf **kalın** ve *italik*, [Ad](mekan:${ID.modern}).\n\n> İpucu\n\n## 1. gün · Odunpazarı\n\n::mekan[${ID.modern}]\n\n- Madde [Ad](mekan:${ID.cam})`;
    expect(markdownHatalari(md)).toEqual([]);
  });

  it.each([
    ['# Başlık', /tek diyezli/],
    ['### Alt başlık', /###/],
    ['| a | b |', /tablo/],
    ['|---|---|', /tablo/],
    ['1. birinci', /numaralı/],
    ['- üst\n  - alt', /iç içe liste/],
    ['* madde', /"- " kullan/],
    ['Bkz. https://ornek.com', /dış bağlantı/],
    ['[Site](https://ornek.com)', /dış bağlantı/],
    ['![Kapak](foto:geziler/x/a.webp)', /foto/],
    ['Burada [doğrula] kaldı', /köşeli parantez/],
    ['Açılış saati 10:00 [kaynak: müze]', /köşeli parantez|kaynak/],
    ['***kalın italik***', /iç içe/],
    ['**kalın *içinde italik* var**', /iç içe/],
    ['*kapanmamış italik', /kapanmamış/],
    ['::mekan[kisa]', /geçersiz kart/],
  ])('%s → HATA', (md, beklenen) => {
    expect(markdownHatalari(md).join('\n')).toMatch(beklenen);
  });
});

describe('mekanIzleri ve kelimeSayisi', () => {
  it('yazı sırasıyla satır ve kart', () => {
    const md = `A [X](mekan:${ID.cam}) b.\n::mekan[${ID.modern}]\nC [Y](mekan:${ID.kafe})`;
    expect(mekanIzleri(md)).toEqual([
      { place_id: ID.cam, bicim: 'satir', ad: 'X' },
      { place_id: ID.modern, bicim: 'kart' },
      { place_id: ID.kafe, bicim: 'satir', ad: 'Y' },
    ]);
    expect(kelimeSayisi(`## 1. gün · Odunpazarı\n\nBir [iki](mekan:${ID.cam}) üç.\n::mekan[${ID.modern}]`)).toBe(6);
  });
});

describe('kapalı günler ve mekan rehberi', () => {
  it('kapali_gunler zorunlu ve yalnız gün adı; rehber dosyası bulunmalı', () => {
    const p = ornekPlan();
    delete p.gunler[0].duraklar[0].kapali_gunler;
    p.gunler[0].duraklar[1].kapali_gunler = ['pzt'];
    p.gunler[0].duraklar[2].rehber = 'yok-boyle';
    delete p.gunler[0].duraklar[3].rehber;
    const { hatalar, uyarilar } = planDenetle(p, { rehberler: REHBERLER });
    expect(hatalar).toEqual(
      expect.arrayContaining([expect.stringMatching(/^g1\.d1: kapali_gunler gerekli/), expect.stringMatching(/^g1\.d2: kapali_gunler yalnız gün adı/), expect.stringMatching(/^g1\.d3: rehber dosyası bulunamadı/)]),
    );
    expect(uyarilar).toContain('g1.d4: mekan rehberi yok (rehber)');
  });

  it('rehber: tek ipucu, 150–300 kelime, fiyat ve saat yok, sözdizimi', () => {
    expect(rehberDenetle(ornekRehber('OMM'))).toEqual({ hatalar: [], uyarilar: [] });
    expect(rehberDenetle(`${paragraf(170)}.`).hatalar).toEqual(['tek bir ">" İPUCU olmalı (gelen 0)']);
    expect(rehberDenetle(`${paragraf(170)}.\n\n> Bir.\n\n> İki.`).hatalar).toEqual(['tek bir ">" İPUCU olmalı (gelen 2)']);
    const kisa = rehberDenetle('Kısa.\n\n> İpucu, giriş 250 TL ve 10:00 açılır.');
    expect(kisa.uyarilar).toEqual(expect.arrayContaining([expect.stringMatching(/kelime/), expect.stringMatching(/fiyat ya da saat/)]));
    expect(rehberDenetle(`# Başlık\n\n${paragraf(170)}.\n\n> İpucu [kaynak].`).hatalar.join('\n')).toMatch(/tek diyezli[\s\S]*köşeli parantez/);
  });
});

describe('gunleriDenetle', () => {
  it('örnek gün: uyarı yok; yürüme kestirimi 1,3 × kuş uçuşu ÷ 75', () => {
    const p = ornekPlan();
    const { uyarilar, gunler } = gunleriDenetle(p, detaylar());
    expect(uyarilar).toEqual([]);
    expect(gunler[0].durak).toBe(5);
    expect(yurumeDk({ lat: 39.7627, lng: 30.5261 }, { lat: 39.7646, lng: 30.5236 })).toBe(6);
  });

  it('pazartesi kapalı müze, uzun geçiş, öğle yemeği, 8 saat, gerekçesiz süre', () => {
    const p = ornekPlan();
    p.takvim = { ilk_gun: 'pazartesi' };
    p.gunler[0].duraklar.splice(4, 0, { place_id: ID.sazova, ad: 'Sazova', sure_dk: 400, kapali_gunler: [] });
    p.gunler[0].duraklar.splice(3, 1);
    const { uyarilar } = gunleriDenetle(p, detaylar());
    expect(uyarilar).toEqual(
      expect.arrayContaining([
        'g1.d2: pazartesi günü kapalı',
        'g1.d3: pazartesi günü kapalı',
        expect.stringMatching(/^g1\.d4: önceki duraktan tahmini yürüme \d+ dk/),
        '1. gün: 12:00–14:00 arasına yemek durağı düşmüyor',
        expect.stringMatching(/^1\. gün: \d+ dk \(> 480/),
        'g1.d4: süre 400 dk, varsayılan 45; sure_gerekcesi yaz',
      ]),
    );
  });
});

describe('#311 gelis (bacak modu)', () => {
  // Kafe Sazova'ya taşınır: Odunpazarı'ndan ~6 km, yürüyerek ~100 dk.
  const uzakPlan = (gelis) => {
    const p = ornekPlan();
    p.gunler[0].duraklar[4] = { ...p.gunler[0].duraklar[4], place_id: ID.sazova, ...(gelis === undefined ? {} : { gelis }) };
    return p;
  };

  it('KK1: "yuru" ve "arac" geçerli; alan yoksa ya da null ise sorun yok', () => {
    expect(GELISLER).toEqual(['yuru', 'arac']);
    for (const g of [undefined, null, 'yuru', 'arac']) {
      const p = ornekPlan();
      if (g !== undefined) p.gunler[0].duraklar[1].gelis = g;
      const { hatalar, uyarilar } = planDenetle(p, { rehberler: REHBERLER });
      expect(hatalar.filter((h) => h.includes('gelis'))).toEqual([]);
      expect(uyarilar.filter((u) => u.includes('gelis'))).toEqual([]);
    }
  });

  it('KK1: başka değer HATA; ilk durakta gelis UYARI', () => {
    const p = ornekPlan();
    p.gunler[0].duraklar[1].gelis = 'taksi';
    p.gunler[0].duraklar[2].gelis = true;
    p.gunler[0].duraklar[0].gelis = 'arac';
    const { hatalar, uyarilar } = planDenetle(p, { rehberler: REHBERLER });
    expect(hatalar).toEqual(expect.arrayContaining(['g1.d2: gelis "yuru" ya da "arac" olmalı', 'g1.d3: gelis "yuru" ya da "arac" olmalı']));
    expect(uyarilar).toContain('g1.d1: günün ilk durağında gelis yok sayılır (önceki durak yok)');
  });

  it('KK1: yükleme verisine yalnız geçerli gelis girer', () => {
    const p = ornekPlan();
    p.gunler[0].duraklar[1].gelis = 'arac';
    p.gunler[0].duraklar[2].gelis = 'yuru';
    p.gunler[0].duraklar[3].gelis = null;
    const d = yuklemeVerisi(p, detaylar()).gunler[0].duraklar;
    expect(d.map((x) => x.gelis)).toEqual([undefined, 'arac', 'yuru', undefined, undefined]);
    expect(d[3]).not.toHaveProperty('gelis');
  });

  it('KK4: uzun yürüme uyarısı "arac" bacağında çıkmaz; "yuru" ve boş bacakta çıkar', () => {
    const uzun = (g) => gunleriDenetle(uzakPlan(g), detaylar()).uyarilar.filter((u) => u.startsWith('g1.d5: önceki duraktan tahmini yürüme'));
    expect(uzun(undefined)).toHaveLength(1);
    expect(uzun('yuru')).toHaveLength(1);
    expect(uzun('arac')).toEqual([]);
  });

  it('A2: eski yükleme fonksiyonu gelis\'i yutarsa HATA; plan gelis içermiyorsa denetim yok', () => {
    const p = ornekPlan();
    p.gunler[0].duraklar[1].gelis = 'arac';
    p.gunler[0].duraklar[2].gelis = 'yuru';
    const v = yuklemeVerisi(p, detaylar());
    expect(gelisYazimHatasi(v, { slug: 'x' })).toMatch(/^gelis yazılmadı: plan 2 durakta .*migration 20261224100000_gezi_durak_gelis uygulanmamış/);
    expect(gelisYazimHatasi(v, { gelis_yazilan: 1 })).toBe('gelis eksik yazıldı: plan 2, yazılan 1');
    expect(gelisYazimHatasi(v, { gelis_yazilan: 2 })).toBeNull();
    expect(gelisYazimHatasi(yuklemeVerisi(ornekPlan(), detaylar()), { slug: 'x' })).toBeNull();
  });

  it('KK4: araç bacağı yürümeye sayılmaz; süre araç tahminiyle gün toplamına girer', () => {
    const yuru = gunleriDenetle(uzakPlan(undefined), detaylar()).gunler[0];
    const arac = gunleriDenetle(uzakPlan('arac'), detaylar()).gunler[0];
    const a = aracDk(detaylar().get(ID.ogle), detaylar().get(ID.sazova));
    expect(arac.arac).toBe(a);
    expect(arac.yurume).toBeLessThan(yuru.yurume);
    expect(yuru.arac).toBe(0);
    expect(a).toBeGreaterThan(3);
    expect(a).toBeLessThan(yurumeDk(detaylar().get(ID.ogle), detaylar().get(ID.sazova)));
  });
});

describe('#300 amaç etiketleri', () => {
  it('sabit 6 etiket; amaclar yoksa ya da null ise sorun yok', () => {
    expect(AMACLAR).toEqual(['kultur_tarih', 'lezzet', 'doga', 'yavas', 'gece', 'cocuklu']);
    expect(amacHatasi(undefined)).toBeNull();
    expect(amacHatasi(null)).toBeNull();
    expect(amacHatasi([])).toBeNull();
    expect(amacHatasi(['lezzet', 'doga'])).toBeNull();
  });

  it('listede olmayan değer, tekrar ya da dizi olmayan alan HATA', () => {
    const plan = ornekPlan();
    plan.gezi.amaclar = ['lezzet', 'plaj'];
    plan.gunler[0].duraklar[1].amaclar = ['doga', 'doga'];
    plan.gunler[0].duraklar[2].amaclar = 'gece';
    const { hatalar } = planDenetle(plan, { rehberler: REHBERLER });
    expect(hatalar).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^gezi\.amaclar listede olmayan değer/),
        expect.stringMatching(/^g1\.d2: amaclar aynı değeri iki kez/),
        expect.stringMatching(/^g1\.d3: amaclar bir dizi olmalı/),
      ]),
    );
    plan.gezi.amaclar = ['lezzet', 'kultur_tarih'];
    plan.gunler[0].duraklar[1].amaclar = ['doga'];
    plan.gunler[0].duraklar[2].amaclar = ['gece'];
    expect(planDenetle(plan, { rehberler: REHBERLER }).hatalar.filter((h) => h.includes('amaclar'))).toEqual([]);
  });

  it('yükleme verisi amaçları taşır; boş ya da verilmemişse alan yok', () => {
    const plan = ornekPlan();
    expect(yuklemeVerisi(plan, detaylar()).gezi).not.toHaveProperty('amaclar');
    plan.gezi.amaclar = ['kultur_tarih'];
    plan.gunler[0].duraklar[0].amaclar = ['lezzet', 'yavas'];
    plan.gunler[0].duraklar[1].amaclar = [];
    const v = yuklemeVerisi(plan, detaylar());
    expect(v.gezi.amaclar).toEqual(['kultur_tarih']);
    expect(v.gunler[0].duraklar[0].amaclar).toEqual(['lezzet', 'yavas']);
    expect(v.gunler[0].duraklar[1]).not.toHaveProperty('amaclar');
  });
});

describe('yükleme verisi', () => {
  it('kategori ve konum detaydan, ad plandan; yayın alanı yok', () => {
    const v = yuklemeVerisi(ornekPlan(), detaylar());
    expect(v.sehir).toEqual({ slug: 'eskisehir' });
    expect(v.gezi).not.toHaveProperty('yayin');
    expect(v.gunler[0].duraklar[1]).toEqual({ place_id: ID.modern, ad: 'Odunpazarı Modern Müze', kategori: 'museum', sure_dk: 90, lat: 39.7646, lng: 30.5236 });
    expect(detayIdleri(ornekPlan())).toEqual([ID.kursunlu, ID.modern, ID.cam, ID.ogle, ID.kafe]);
    const r = yuklemeVerisi(ornekPlan(), detaylar(), REHBERLER);
    expect(r.gunler[0].duraklar[1].rehber_md).toBe(ornekRehber('omm'));
  });

  it('#205 KK2: OSM adayı olan durakta konum OSM\'den ve osm_id ile; olmayanda Google detayından', () => {
    const plan = ornekPlan();
    plan.gunler[0].duraklar[1].osm = 'way/123456';
    const osm = new Map([['way/123456', { lat: 39.7648, lng: 30.5237 }]]);
    const v = yuklemeVerisi(plan, detaylar(), new Map(), osm);
    expect(v.gunler[0].duraklar[1]).toEqual({ place_id: ID.modern, ad: 'Odunpazarı Modern Müze', kategori: 'museum', sure_dk: 90, lat: 39.7648, lng: 30.5237, osm_id: 'way/123456' });
    expect(v.gunler[0].duraklar[0]).not.toHaveProperty('osm_id');
    expect(v.gunler[0].duraklar[0].lat).toBe(39.7627);
    // Overpass'ta okunamadıysa (denetim bunu hata sayar) Google konumuna düşer, osm_id yazılmaz.
    expect(yuklemeVerisi(plan, detaylar()).gunler[0].duraklar[1]).not.toHaveProperty('osm_id');
    expect(osmIdleri(plan)).toEqual(['way/101', 'way/123456', 'node/103', 'node/104', 'node/105']);
  });

  it('#205 KK2: OSM adayı bulunamazsa ya da 150 m\'den uzaksa hata; satırda koordinat yok', () => {
    const plan = ornekPlan();
    for (const d of plan.gunler[0].duraklar) delete d.osm;
    plan.gunler[0].duraklar[0].osm = 'node/1';
    plan.gunler[0].duraklar[1].osm = 'way/2';
    plan.gunler[0].duraklar[2].osm = 'relation/3';
    const osm = new Map([
      ['node/1', { lat: 39.7628, lng: 30.5262 }],
      ['way/2', { lat: 39.7700, lng: 30.5236 }],
    ]);
    const h = osmKonumDenetle(plan, detaylar(), osm);
    expect(h).toEqual(['g1.d2: OSM konumu Google konumundan 600 m uzakta (en çok 150; way/2)', 'g1.d3: OSM nesnesi bulunamadı (relation/3)']);
    expect(h.join(' ')).not.toMatch(/39\.|30\./);
  });

  it('#205 KK2: plan denetimi osm biçimini sınar, eksikse uyarır', () => {
    const plan = ornekPlan();
    plan.gunler[0].duraklar[0].osm = 'node/abc';
    delete plan.gunler[0].duraklar[1].osm;
    const { hatalar, uyarilar } = planDenetle(plan, { rehberler: REHBERLER });
    expect(hatalar).toContain('g1.d1: osm "node/123", "way/45" ya da "relation/6" olmalı');
    expect(uyarilar).toContain("g1.d2: OSM adayı yok (osm); konum Google'dan, 30 günde yenilenmeli");
  });

  it('#205 KK2: OSM kimlik sorgusu türlere ayrılır; geçersiz kimlik sorguya girmez', () => {
    expect(osmKimlikSorgusu(['node/1', 'way/2', 'node/3'])).toBe('[out:json][timeout:60];\n(\n  node(id:1,3);\n  way(id:2);\n);\nout bb;');
    expect(() => osmKimlikSorgusu(['node/1);out;'])).toThrow('osm kimliği biçimi geçersiz');
  });

  it('dolar tırnağı etiketi metinde geçmez', () => {
    let n = 0;
    const sira = ['abc', 'abc', 'xyz'];
    expect(dolarEtiketi('içinde $iabc$ var', () => sira[n++])).toBe('$ixyz$');
  });
});

describe('şifreleme (arastir sonucu)', () => {
  it('RSA-OAEP-SHA256 ile sarılmış AES-256-GCM: açık anahtarla şifrelenir, özel anahtarla çözülür', async () => {
    const { acik, ozelPem } = await anahtarCifti();
    const paket = await sifrele('{"ara":"çok gizli"}', acik);
    expect(paket.alg).toBe('RSA-OAEP-SHA256+AES-256-GCM');
    expect(JSON.stringify(paket)).not.toContain('gizli');
    expect(await coz(paket, ozelPem)).toBe('{"ara":"çok gizli"}');
    await expect(coz({ ...paket, veri: Buffer.from('bozuk').toString('base64') }, ozelPem)).rejects.toThrow();
  });
});

describe('#197 şehir kimliği', () => {
  const sehir = { lat: 39.7767, lng: 30.5206 };
  const yer = { place_id: 'ChIJ_eskisehir_1', tz: 'Europe/Istanbul', ulke_kodu: 'TR', lat: 39.78, lng: 30.52 };
  test('geçerli ve yakın: kimlik, saat dilimi, ülke kodu', () => {
    expect(sehirKimligi(sehir, yer)).toEqual({ place_id: 'ChIJ_eskisehir_1', tz: 'Europe/Istanbul', ulke_kodu: 'TR' });
    expect(sehirKimligi(sehir, { ...yer, ulke_kodu: null })).toEqual({ place_id: 'ChIJ_eskisehir_1', tz: 'Europe/Istanbul', ulke_kodu: null });
    expect(sehirKimligi(sehir, { ...yer, tz: 'America/Argentina/Buenos_Aires' })?.tz).toBe('America/Argentina/Buenos_Aires');
  });
  test("Google'ın şehri 50 km'den uzaksa ya da biçim bozuksa yazılmaz", () => {
    expect(sehirKimligi(sehir, { ...yer, lat: 41.0, lng: 29.0 })).toBeNull();
    expect(sehirKimligi(sehir, { ...yer, tz: null })).toBeNull();
    expect(sehirKimligi(sehir, { ...yer, tz: "Europe/Istanbul'; drop" })).toBeNull();
    expect(sehirKimligi(sehir, { ...yer, place_id: 'kisa' })).toBeNull();
    expect(sehirKimligi(sehir, null)).toBeNull();
    // #205 Parça 1: şehrimizin konumu boşaldıysa 50 km denetimi yapılamaz; yazılmaz.
    expect(sehirKimligi({ lat: null, lng: null }, yer)).toBeNull();
  });
  test('SQL yalnız doğrulanmış değerlerle', () => {
    expect(sehirKimligiSql('eskisehir', { place_id: 'ChIJ_eskisehir_1', tz: 'Europe/Istanbul', ulke_kodu: 'TR' })).toBe(
      "select public.icerik_sehir_kimligi_yaz('eskisehir', 'ChIJ_eskisehir_1', 'Europe/Istanbul', 'TR') as y",
    );
    expect(sehirKimligiSql('eskisehir', { place_id: 'ChIJ_eskisehir_1', tz: 'UTC', ulke_kodu: null })).toContain("'UTC', null)");
    expect(() => sehirKimligiSql("x'; drop", { place_id: 'ChIJ_eskisehir_1', tz: 'UTC' })).toThrow();
    expect(() => sehirKimligiSql('eskisehir', { place_id: "ChIJ'x", tz: 'UTC' })).toThrow();
    expect(() => sehirKimligiSql('eskisehir', { place_id: 'ChIJ_eskisehir_1', tz: 'UTC', ulke_kodu: 'tr' })).toThrow();
  });
});

describe('#205 KK3: OSM eşleştirmesi (ad + 150 m)', () => {
  const satir = { ad: 'Kurşunlu Camii', lat: 39.7667, lng: 30.5256 };
  // ~0,001° enlem ≈ 111 m
  const yakin = { osm: 'way/10', adlar: ['Kurşunlu Camii'], lat: 39.7677, lng: 30.5256 };
  const uzak = { osm: 'way/11', adlar: ['Kurşunlu Camii'], lat: 39.7687, lng: 30.5256 };
  const baskaAd = { osm: 'node/12', adlar: ['Başka Kafe'], lat: 39.7667, lng: 30.5256 };

  it('adı Türkçe harf ve noktalamadan bağımsız sadeleştirir', () => {
    expect(adSade('  KURŞUNLU Camii & Külliyesi ')).toBe('kursunlu camii kulliyesi');
    expect(adSade('İstanbul')).toBe('istanbul');
    expect(adSade('Işık')).toBe('isik');
  });

  it('aynı ad ya da tam sözcük dizisi olarak içerme uyar; kısa ya da yarım sözcük uymaz', () => {
    expect(adUyar('Kurşunlu Camii', 'KURSUNLU CAMİİ')).toBe(true);
    expect(adUyar('Odunpazarı Modern Müze', 'OMM Odunpazarı Modern Müze')).toBe(true);
    expect(adUyar('Park', 'Kent Park')).toBe(false);
    expect(adUyar('Kurşunlu', 'Kurşunluk Parkı')).toBe(false);
    expect(adUyar('', 'Kurşunlu')).toBe(false);
  });

  it('150 m içindeki adı uyan adayı seçer, en yakını tercih eder', () => {
    expect(osmEslestir(satir, [uzak, yakin, baskaAd])).toEqual({ osm_id: 'way/10', lat: yakin.lat, lng: yakin.lng });
    expect(osmEslestir(satir, [{ ...yakin, osm: 'node/13', lat: 39.7672 }, yakin])?.osm_id).toBe('node/13');
  });

  it('150 m dışı, adı uymayan ya da kimliği bozuk aday eşleşmez', () => {
    expect(osmEslestir(satir, [uzak])).toBeNull();
    expect(osmEslestir(satir, [baskaAd])).toBeNull();
    expect(osmEslestir(satir, [{ ...yakin, osm: 'node/abc' }])).toBeNull();
    expect(osmEslestir(satir, [])).toBeNull();
  });

  it('ikinci adlardan (name:tr, alt_name) da eşleşir', () => {
    expect(osmEslestir(satir, [{ ...yakin, adlar: ['Kursunlu Mosque', 'Kurşunlu Camii'] }])?.osm_id).toBe('way/10');
  });

  it('Overpass daireyi en çok 6 km kenarlı karelere böler, daireyi kapsar', () => {
    const m = { lat: 41.9028, lng: 12.4964 };
    expect(eslemeKareleri(m, 1000)).toHaveLength(1);
    const k = eslemeKareleri(m, 12000);
    // 24 km çap → 4×4 ızgara; köşedeki 4 kare de daireye değer (karenin iç köşesi merkeze 8,5 km).
    expect(k).toHaveLength(16);
    const k30 = eslemeKareleri(m, 30000);
    expect(k30.length).toBeLessThan(100);
    expect(k30.length).toBeGreaterThan(70);
    for (const [g, b, kz, d] of k30) {
      expect(kz).toBeGreaterThan(g);
      expect(d).toBeGreaterThan(b);
      expect((kz - g) * 111320).toBeLessThanOrEqual(6000 + 12);
    }
    // Dairenin dört ucu bir karenin içinde.
    const dLat = 30000 / 111320;
    const dLng = 30000 / (111320 * Math.cos((m.lat * Math.PI) / 180));
    for (const [la, ln] of [[m.lat + dLat * 0.999, m.lng], [m.lat - dLat * 0.999, m.lng], [m.lat, m.lng + dLng * 0.999], [m.lat, m.lng - dLng * 0.999]])
      expect(k30.some(([g, b, kz, d]) => la >= g && la <= kz && ln >= b && ln <= d)).toBe(true);
    // Köşeler 4 ondalığa yuvarlanır.
    for (const v of k30.flat()) expect(Math.round(v * 1e4) / 1e4).toBe(v);
  });

  it('Overpass yarıçapı en uzak satırı kapsar; 1–30 km', () => {
    const m = { lat: 39.7667, lng: 30.5256 };
    expect(eslemeYaricapi(m, [])).toBe(1000);
    expect(eslemeYaricapi(m, [{ lat: 39.7967, lng: 30.5256 }])).toBeGreaterThan(3800);
    expect(eslemeYaricapi(m, [{ lat: 41, lng: 30.5256 }])).toBe(30000);
    // #205 Parça 1: konumu boşalmış satır yarıçapa girmez.
    expect(eslemeYaricapi(m, [{ lat: null, lng: null }, { lat: 39.7967, lng: 30.5256 }])).toBe(eslemeYaricapi(m, [{ lat: 39.7967, lng: 30.5256 }]));
  });
});

describe('#335 işletme durumu denetimi', () => {
  const yer = (place_id, durum) => ({ place_id, lat: 38.4, lng: 27.1, ...(durum === undefined ? {} : { durum }) });

  test('boş durum (null ya da yok) uyarı; yükleme sürer', () => {
    const r = mekanDurumuDenetle(['aaaaaaaaaa1', 'aaaaaaaaaa2'], [yer('aaaaaaaaaa1', null), yer('aaaaaaaaaa2')]);
    expect(r.hatalar).toEqual([]);
    expect(r.uyarilar).toEqual([
      "aaaaaaaaaa1: işletme durumu Google'da boş; kapalı günleri elle doğrula",
      "aaaaaaaaaa2: işletme durumu Google'da boş; kapalı günleri elle doğrula",
    ]);
  });

  test('CLOSED_TEMPORARILY ve CLOSED_PERMANENTLY hata, metin aynı', () => {
    const r = mekanDurumuDenetle(['bbbbbbbbbb1', 'bbbbbbbbbb2'], [yer('bbbbbbbbbb1', 'CLOSED_TEMPORARILY'), yer('bbbbbbbbbb2', 'CLOSED_PERMANENTLY')]);
    expect(r.hatalar).toEqual([
      'bbbbbbbbbb1: işletme durumu OPERATIONAL değil (CLOSED_TEMPORARILY)',
      'bbbbbbbbbb2: işletme durumu OPERATIONAL değil (CLOSED_PERMANENTLY)',
    ]);
    expect(r.uyarilar).toEqual([]);
  });

  test('bilinmeyen değer hata (temkinli)', () => {
    const r = mekanDurumuDenetle(['cccccccccc1'], [yer('cccccccccc1', 'BUSINESS_STATUS_UNSPECIFIED')]);
    expect(r.hatalar).toEqual(['cccccccccc1: işletme durumu OPERATIONAL değil (BUSINESS_STATUS_UNSPECIFIED)']);
  });

  test('OPERATIONAL sorunsuz', () => {
    expect(mekanDurumuDenetle(['dddddddddd1'], [yer('dddddddddd1', 'OPERATIONAL')])).toEqual({ hatalar: [], uyarilar: [] });
  });

  test('şehrin kendi place_id\'si durumdan muaf; detay ya da konum yoksa hata', () => {
    const r = mekanDurumuDenetle(
      ['sehir000001', 'eeeeeeeeee1', 'eeeeeeeeee2'],
      [yer('sehir000001', 'CLOSED_PERMANENTLY'), { place_id: 'eeeeeeeeee1', hata: 'HTTP 404' }, { place_id: 'eeeeeeeeee2', durum: 'OPERATIONAL' }],
      'sehir000001',
    );
    expect(r.hatalar).toEqual(['eeeeeeeeee1: detay alınamadı (HTTP 404)', 'eeeeeeeeee2: konum yok']);
    expect(r.uyarilar).toEqual([]);
  });
});

describe('#160 KK-ek4: kebapçı yemek sayılır', () => {
  it('kebab_shop yemek; restoran türleri bugünkü gibi; müze değil', () => {
    expect(yemekMi('kebab_shop')).toBe(true);
    expect(yemekMi('turkish_restaurant')).toBe(true);
    expect(yemekMi('museum')).toBe(false);
  });
});

describe('#440: cafeteria yemek durağı', () => {
  it('cafeteria yemek; cafe ve coffee_shop değil', () => {
    expect(yemekMi('cafeteria')).toBe(true);
    expect(yemekMi('cafe')).toBe(false);
    expect(yemekMi('coffee_shop')).toBe(false);
  });
});

describe('VARSAYILAN_DAKIKA (#440)', () => {
  it('içerik hattı tablosu uygulamanınkiyle aynı', () => {
    expect(VARSAYILAN_DAKIKA).toEqual(UYGULAMA_DAKIKA);
  });
  it('lokanta restoran kadar sürer', () => {
    expect(VARSAYILAN_DAKIKA.cafeteria).toBe(75);
  });
});

// #424 KK2/KK3, KK-ek1, KK-ek3: alan (way/relation) nesnelerinde Google noktası alanın içindeyse ya da sınır kutusuna en çok
// 500 m ise eşleşir; node'da 150 m kalır. Koordinatlar ve sınır kutuları SENTETİK (yaklaşık, küçültülmüş); Google verisi değil.
describe('#424: doğa ve alan nesneleri (alan sınır kutusunun içinde ya da kutuya ≤ 500 m)', () => {
  // Abant benzeri göl: ~1,3 km × 1,7 km'lik sınır kutusu, merkezi (40.606, 31.280).
  const abant = { osm: 'way/4240001', adlar: ['Abant Gölü'], lat: 40.606, lng: 31.28, sinir: [40.6, 31.27, 40.612, 31.29] };
  // Gölcük benzeri küçük göl.
  const golcuk = { osm: 'way/4240002', adlar: ['Gölcük'], lat: 40.6555, lng: 31.627, sinir: [40.654, 31.625, 40.657, 31.629] };
  // Google noktası gölün doğu kıyısının ~150 m dışında; göl merkezine ~1 km.
  const kiyi = { ad: 'Abant Gölü', lat: 40.606, lng: 31.2918 };

  it('sabitler: node 150 m, alan 500 m', () => {
    expect(OSM_ESLESME_M).toBe(150);
    expect(OSM_ALAN_ESLESME_M).toBe(500);
  });

  it('KK3: göl 1 km uzaktaki noktayla eşleşir (merkeze göre değil, sınıra göre)', () => {
    expect(mesafeM(kiyi, abant)).toBeGreaterThan(950);
    const u = osmUzaklik(kiyi, abant);
    expect(u).toMatchObject({ alan: true, enCok: 500, uyar: true });
    expect(Math.round(u.m)).toBeLessThan(200);
    expect(osmEslestir(kiyi, [abant])).toEqual({ osm_id: 'way/4240001', lat: 40.606, lng: 31.28 });
  });

  it('KK3: alanın içindeki nokta 0 m sayılır', () => {
    const ic = { ad: 'Gölcük Tabiat Parkı Gölcük', lat: 40.656, lng: 31.6262 };
    expect(osmUzaklik(ic, golcuk).m).toBe(0);
    expect(osmEslestir(ic, [golcuk])?.osm_id).toBe('way/4240002');
  });

  it('KK3: aynı mesafede bir restoran (node) eşleşmez', () => {
    const restoran = { osm: 'node/4240003', adlar: ['Abant Gölü'], lat: 40.606, lng: 31.28 };
    expect(osmUzaklik(kiyi, restoran)).toMatchObject({ alan: false, enCok: 150, uyar: false });
    expect(osmEslestir(kiyi, [restoran])).toBeNull();
  });

  it('KK3: adı uymayan göl eşleşmez', () => {
    expect(osmEslestir(kiyi, [{ ...abant, adlar: ['Yedigöller'] }])).toBeNull();
  });

  it('KK-ek1: alan sınırına 500 m\'den uzak nokta eşleşmez; sınırı okunamamış alan merkeze göre 150 m', () => {
    // Kutunun doğusundan ~0,0072° boylam (~600 m).
    const uzak = { ad: 'Abant Gölü', lat: 40.606, lng: 31.2972 };
    expect(osmUzaklik(uzak, abant).uyar).toBe(false);
    expect(osmEslestir(uzak, [abant])).toBeNull();
    const { sinir, ...sinirsiz } = abant;
    expect(sinir).toHaveLength(4);
    expect(osmEslestir(kiyi, [sinirsiz])).toBeNull();
  });

  it('KK-ek1: içinde olan alan, sınırı yakın olan alandan önce gelir', () => {
    const komsu = { ...golcuk, osm: 'relation/4240004', adlar: ['Abant Gölü'], sinir: [40.6, 31.2905, 40.612, 31.295], lat: 40.606, lng: 31.2927 };
    expect(osmEslestir(kiyi, [abant, komsu])?.osm_id).toBe('relation/4240004');
  });

  it('node önceliği: 150 m içinde aynı adlı node varsa noktayı içine alan aynı adlı alan yerine node seçilir', () => {
    const nokta = { ad: 'Abant Gölü', lat: 40.606, lng: 31.28 };
    // ~60 m kuzeyde node; alan noktayı içine alıyor (0 m).
    const node = { osm: 'node/4240006', adlar: ['Abant Gölü'], lat: 40.60654, lng: 31.28 };
    expect(Math.round(mesafeM(nokta, node))).toBe(60);
    expect(osmUzaklik(nokta, abant).m).toBe(0);
    expect(osmEslestir(nokta, [abant, node])?.osm_id).toBe('node/4240006');
    expect(osmEslestir(nokta, [node, abant])?.osm_id).toBe('node/4240006');
  });

  it('KK-ek1 türe değil geometriye bakar: bina olarak çizilmiş (way) aynı adlı restoran sınır kutusuna 400 m ise eşleşir', () => {
    // ~30 m'lik bina; Google noktası kutunun ~400 m güneyinde (0,0036° enlem).
    const bina = { osm: 'way/4240007', adlar: ['Kanaat Lokantası'], lat: 40.4602, lng: 31.2002, sinir: [40.46, 31.2, 40.4604, 31.2004] };
    const nokta = { ad: 'Kanaat Lokantası', lat: 40.4564, lng: 31.2002 };
    const u = osmUzaklik(nokta, bina);
    expect(u.alan).toBe(true);
    expect(Math.round(u.m)).toBe(400);
    expect(osmEslestir(nokta, [bina])?.osm_id).toBe('way/4240007');
    // Aynı yer node olarak çizilseydi eşleşmezdi.
    expect(osmEslestir(nokta, [{ osm: 'node/4240008', adlar: ['Kanaat Lokantası'], lat: 40.4602, lng: 31.2002 }])).toBeNull();
  });

  it('#733 KK4: osm-esle alan eşleşmesini sınır kutusuyla gönderir; elle listesinde yalnız veritabanı kuralını geçmeyenler', () => {
    // Abant kutusu ~1,7 km × 1,3 km (köşegen < 5 km). Büyük alan: ~0,05° × 0,05° (köşegen ~6,8 km > 5 km).
    const buyuk = { osm: 'relation/4240009', adlar: ['Büyük Orman'], lat: 40.725, lng: 31.425, sinir: [40.7, 31.4, 40.75, 31.45] };
    const sinirsiz = { osm: 'way/4240010', adlar: ['Kutusuz Park'], lat: 40.8, lng: 31.5 };
    const satirlar = [
      { tablo: 'gezi_duraklari', id: 'u-kiyi', ...kiyi },
      { tablo: 'yerler', id: 'u-ic', ad: 'Abant Gölü', lat: 40.6062, lng: 31.2801 },
      { tablo: 'yerler', id: 'u-yok', ad: 'Yedigöller', lat: 40.606, lng: 31.28 },
      { tablo: 'yerler', id: 'u-buyuk', ad: 'Büyük Orman', lat: 40.72, lng: 31.42 },
      { tablo: 'sehirler', id: 'u-kutusuz', ad: 'Kutusuz Park', lat: 40.8005, lng: 31.5 },
    ];
    const r = osmEsleAyir(satirlar, [abant, buyuk, sinirsiz]);
    const kutu = { minlat: 40.6, minlon: 31.27, maxlat: 40.612, maxlon: 31.29 };
    // Merkezi ~1 km uzak kıyı noktası artık veritabanına kutusuyla gider (eskiden elle listesindeydi).
    expect(r.eslesmeler).toEqual([
      { tablo: 'gezi_duraklari', id: 'u-kiyi', osm_id: 'way/4240001', lat: 40.606, lng: 31.28, sinir: kutu },
      { tablo: 'yerler', id: 'u-ic', osm_id: 'way/4240001', lat: 40.606, lng: 31.28, sinir: kutu },
    ]);
    // Kutusu 5 km'den büyük alan ve kutusu okunamamış way (merkeze 150 m ile seçildi) veritabanına gidemez.
    expect(r.elle).toEqual([
      { tablo: 'yerler', id: 'u-buyuk', osm_id: 'relation/4240009' },
      { tablo: 'sehirler', id: 'u-kutusuz', osm_id: 'way/4240010' },
    ]);
    expect(r.eslesmeyen).toEqual([{ tablo: 'yerler', id: 'u-yok' }]);
    expect(JSON.stringify(r.elle)).not.toMatch(/40\.|31\./);
    expect(osmEsleAyir(satirlar, []).eslesmeyen).toHaveLength(5);
  });

  it('#733: osmDbKaydi veritabanı kuralının aynısı (node 150 m; alan kutu ≤ 5 km, merkez kutuda, kutuya ≤ 500 m)', () => {
    expect(OSM_ALAN_KUTU_EN_COK_M).toBe(5000);
    const satir = { tablo: 'yerler', id: 'u', ...kiyi };
    expect(osmDbKaydi(satir, abant)?.sinir).toEqual({ minlat: 40.6, minlon: 31.27, maxlat: 40.612, maxlon: 31.29 });
    // Kutunun ~600 m doğusu.
    expect(osmDbKaydi({ ...satir, lng: 31.2972 }, abant)).toBeNull();
    // Merkez kutunun dışında: reddedilir.
    expect(osmDbKaydi(satir, { ...abant, lat: 40.7 })).toBeNull();
    // Node: kutu gönderilmez, merkeze 150 m.
    const node = { osm: 'node/4240011', adlar: [], lat: 40.6061, lng: 31.2918 };
    expect(osmDbKaydi(satir, node)).toEqual({ tablo: 'yerler', id: 'u', osm_id: 'node/4240011', lat: 40.6061, lng: 31.2918 });
    expect(osmDbKaydi(satir, { ...node, lat: 40.608 })).toBeNull();
  });

  it('KK-ek2: Overpass öğesinden konum ve sınır kutusu (`out bb`); node\'da sınır yok', () => {
    expect(osmOgeKonumu({ type: 'way', id: 1, bounds: { minlat: 40.6, minlon: 31.27, maxlat: 40.612, maxlon: 31.29 } })).toEqual({ lat: 40.606, lng: 31.28, sinir: [40.6, 31.27, 40.612, 31.29] });
    expect(osmOgeKonumu({ type: 'way', id: 1, center: { lat: 1, lon: 2 } })).toEqual({ lat: 1, lng: 2 });
    expect(osmOgeKonumu({ type: 'node', id: 1, lat: 1, lon: 2, bounds: { minlat: 0, minlon: 0, maxlat: 3, maxlon: 3 } })).toEqual({ lat: 1, lng: 2 });
    expect(osmOgeKonumu({ type: 'relation', id: 1, bounds: { minlat: 2, minlon: 0, maxlat: 1, maxlon: 3 } })).toBeNull();
    expect(osmOgeKonumu({ type: 'way', id: 1 })).toBeNull();
  });

  // KK-ek3: Kapadokya (#718). Kimlikler OSM'den (Göreme, Zelve); Güllüdere'nin kimliği burada örnektir. Kutular sentetik.
  describe('KK-ek3: Kapadokya kuru yüklemesi (osmKonumDenetle)', () => {
    const osm = new Map([
      ['way/26045752', { lat: 38.64075, lng: 34.84575, sinir: [38.6395, 34.844, 38.642, 34.8475] }],
      ['way/22271687', { lat: 38.673, lng: 34.86, sinir: [38.67, 34.856, 38.676, 34.864] }],
      ['way/4240005', { lat: 38.6465, lng: 34.8625, sinir: [38.638, 34.855, 38.655, 34.87] }],
    ]);
    const plan = {
      gunler: [
        {
          duraklar: [
            { place_id: 'g_goreme', osm: 'way/26045752' },
            { place_id: 'g_zelve', osm: 'way/22271687' },
            { place_id: 'g_gulludere', osm: 'way/4240005' },
          ],
        },
      ],
    };
    // Göreme: girişte, kutunun ~190 m batısında; Zelve: alanın içinde; Güllüdere: vadinin kuzey ucuna ~330 m.
    const detay = (gulludere) =>
      new Map([
        ['g_goreme', { lat: 38.64, lng: 34.8418 }],
        ['g_zelve', { lat: 38.6705, lng: 34.8565 }],
        ['g_gulludere', gulludere],
      ]);

    it('üç durak eşleşir; eski 150 m kuralında üçü de reddedilirdi', () => {
      const d = detay({ lat: 38.658, lng: 34.86 });
      expect(osmKonumDenetle(plan, d, osm)).toEqual([]);
      for (const [pid, id] of [['g_goreme', 'way/26045752'], ['g_zelve', 'way/22271687'], ['g_gulludere', 'way/4240005']]) {
        expect(mesafeM(d.get(pid), osm.get(id))).toBeGreaterThan(OSM_ESLESME_M);
      }
    });

    it('sınırdan 500 m\'den uzaksa hata; satırda koordinat yok', () => {
      const h = osmKonumDenetle(plan, detay({ lat: 38.662, lng: 34.86 }), osm);
      expect(h).toEqual(['g1.d3: Google konumu OSM alanının sınır kutusundan 778 m uzakta (en çok 500; way/4240005)']);
      expect(h.join(' ')).not.toMatch(/38\.|34\./);
    });
  });
});
