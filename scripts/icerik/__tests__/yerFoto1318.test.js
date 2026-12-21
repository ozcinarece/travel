// #1318 KK1–KK2, KK5: il önerilerine Commons fotoğraf adayı — arama, süzgeç (boyut, lisans, yazar, host), sıra, seçim.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { COMMONS_INDIRME_HOSTLARI } from '../kapak.mjs';
import {
  adAramaAdresi,
  adayDegerlendir,
  adaylariBul,
  adaySirala,
  basliklariAl,
  bilgiAdresi,
  EN_COK_ADAY,
  geoAramaAdresi,
  HAVUZ,
  hedefYerler,
  kategorileriAl,
  manifest,
  manifestDenetle,
  secim,
  yazimVerisi,
  yerFotoYolu,
} from '../yerFoto.mjs';

const meta = (ek = {}) => ({
  LicenseShortName: { value: 'CC BY-SA 4.0' },
  License: { value: 'cc-by-sa-4.0' },
  Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:Ayse">Ayşe Y.</a>' },
  ...ek,
});
const sayfa = (ad, ek = {}, bilgi = {}) => ({
  title: `File:${ad}.jpg`,
  categories: ek.categories ?? [],
  imageinfo: [
    {
      mime: 'image/jpeg',
      width: 4000,
      height: 3000,
      timestamp: '2020-05-01T10:00:00Z',
      url: `https://upload.wikimedia.org/wikipedia/commons/a/ab/${ad}.jpg`,
      descriptionurl: `https://commons.wikimedia.org/wiki/File:${ad}.jpg`,
      thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${ad}.jpg/1280px-${ad}.jpg`,
      extmetadata: meta(),
      ...bilgi,
    },
  ],
});

describe('kategorileriAl ve hedefYerler (KK1)', () => {
  it('boşsa doga,manzara; bilinmeyen kategori hata', () => {
    expect(kategorileriAl('').kategoriler).toEqual(['doga', 'manzara']);
    expect(kategorileriAl(' doga , tarih ').kategoriler).toEqual(['doga', 'tarih']);
    expect(kategorileriAl('doga,plaj').hata).toMatch(/plaj bilinmiyor/);
  });

  it('yalnız seçili kategoriler; Bolu dosyasında Ürün listesindeki 10 yer doğa ya da manzara', () => {
    const bolu = JSON.parse(readFileSync(path.join(__dirname, '../../../icerik/iller/bolu.json'), 'utf8'));
    const ad = hedefYerler(bolu, ['doga', 'manzara']).map((y) => y.ad);
    for (const beklenen of ['Abant Gölü', 'Yedigöller', 'Gölcük', 'Sünnet Gölü', 'Akkaya Travertenleri', 'Sülüklü Göl', 'Kapankaya', 'Sarıalan', 'Yeniçağa Gölü', 'Şahbazlar Şelalesi']) {
      expect(ad.some((a) => a.startsWith(beklenen))).toBe(true);
    }
    expect(hedefYerler(bolu, ['doga', 'manzara']).every((y) => y.osm === null || /^(node|way|relation)\//.test(y.osm))).toBe(true);
    expect(hedefYerler(bolu, ['muze']).map((y) => y.ad)).not.toContain('Abant Gölü');
  });
});

describe('Commons istekleri (KK1)', () => {
  it('geosearch 300 m, dosya ad alanı; ad araması il adıyla; bilgi isteği kalite kategorilerini ister', () => {
    const g = new URL(geoAramaAdresi({ lat: 40.6, lng: 31.27 }));
    expect(g.searchParams.get('list')).toBe('geosearch');
    expect(g.searchParams.get('gsradius')).toBe('300');
    expect(g.searchParams.get('gsnamespace')).toBe('6');
    expect(g.searchParams.get('gscoord')).toBe('40.6|31.27');
    const a = new URL(adAramaAdresi('Abant Gölü', 'Bolu'));
    expect(a.searchParams.get('srsearch')).toBe('Abant Gölü Bolu');
    expect(a.searchParams.get('srnamespace')).toBe('6');
    const b = new URL(bilgiAdresi(['File:A.jpg']));
    expect(b.searchParams.get('clcategories')).toContain('Category:Quality images');
    expect(b.searchParams.get('iiurlwidth')).toBe('1280');
  });

  it('aramadan yalnız resim dosyası başlıkları', () => {
    expect(basliklariAl({ query: { geosearch: [{ title: 'File:A.jpg' }, { title: 'File:B.pdf' }], search: [{ title: 'File:C.PNG' }, { title: 'Category:X' }] } })).toEqual([
      'File:A.jpg',
      'File:C.PNG',
    ]);
  });
});

describe('adayDegerlendir (KK1, KK5)', () => {
  it('uygun dosya aday olur; atıf "Foto: Yazar · Lisans"', () => {
    const a = adayDegerlendir(sayfa('Abant'));
    expect(a).toMatchObject({
      kaynak: 'commons',
      kaynak_url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Abant.jpg',
      sayfa_url: 'https://commons.wikimedia.org/wiki/File:Abant.jpg',
      lisans: 'CC BY-SA 4.0',
      yazar: 'Ayşe Y.',
      atif: 'Foto: Ayşe Y. · CC BY-SA 4.0',
      kalite: false,
    });
  });

  it('kısa kenarı 800 px altı, NC/ND lisans, yazarsız, desteklenmeyen tür ve izinsiz indirme host’u reddedilir', () => {
    expect(adayDegerlendir(sayfa('K', {}, { width: 1200, height: 799 }))).toBeNull();
    expect(adayDegerlendir(sayfa('K', {}, { width: 800, height: 800 }))).not.toBeNull();
    expect(adayDegerlendir(sayfa('K', {}, { extmetadata: meta({ LicenseShortName: { value: 'CC BY-NC 4.0' }, License: { value: 'cc-by-nc-4.0' } }) }))).toBeNull();
    expect(adayDegerlendir(sayfa('K', {}, { extmetadata: meta({ LicenseShortName: { value: 'CC BY-ND 4.0' }, License: { value: 'cc-by-nd-4.0' } }) }))).toBeNull();
    expect(adayDegerlendir(sayfa('K', {}, { extmetadata: meta({ Artist: { value: '' } }) }))).toBeNull();
    expect(adayDegerlendir(sayfa('K', {}, { mime: 'image/tiff' }))).toBeNull();
    expect(adayDegerlendir(sayfa('K', {}, { thumburl: 'https://lh3.googleusercontent.com/x.jpg' }))).toBeNull();
    expect(adayDegerlendir(sayfa('K', {}, { thumburl: 'https://ornek.com/x.jpg' }))).toBeNull();
    expect(adayDegerlendir({ title: 'File:Yok.jpg', missing: true })).toBeNull();
  });

  it('indirme adresi yalnız Commons sunucuları (KK5)', () => {
    const a = adayDegerlendir(sayfa('Abant'));
    expect(COMMONS_INDIRME_HOSTLARI).toContain(new URL(a.indir).hostname);
  });
});

describe('adaySirala (KK1)', () => {
  it('önce Quality/Featured, sonra yeni, sonra büyük', () => {
    const eski = adayDegerlendir(sayfa('Eski', {}, { timestamp: '2015-01-01T00:00:00Z' }));
    const yeni = adayDegerlendir(sayfa('Yeni', {}, { timestamp: '2023-01-01T00:00:00Z' }));
    const yeniBuyuk = adayDegerlendir(sayfa('YeniBuyuk', {}, { timestamp: '2023-01-01T00:00:00Z', width: 6000, height: 4000 }));
    const kalite = adayDegerlendir(sayfa('Kalite', { categories: [{ title: 'Category:Quality images' }] }, { timestamp: '2010-01-01T00:00:00Z' }));
    const secilmis = adayDegerlendir(sayfa('Secilmis', { categories: [{ title: 'Category:Featured pictures on Wikimedia Commons' }] }, { timestamp: '2011-01-01T00:00:00Z' }));
    expect(adaySirala([eski, yeni, kalite, yeniBuyuk, secilmis]).map((a) => a.baslik)).toEqual([
      'File:Secilmis.jpg',
      'File:Kalite.jpg',
      'File:YeniBuyuk.jpg',
      'File:Yeni.jpg',
      'File:Eski.jpg',
    ]);
  });
});

describe('adaylariBul (KK1, KK7)', () => {
  it('OSM konumu varsa geosearch + ad, yoksa yalnız ad; havuz en çok HAVUZ; her istekte User-Agent ve bekleme', async () => {
    const istekler = [];
    const fetchFn = async (url, secenek) => {
      istekler.push({ url: new URL(url), ua: secenek?.headers?.['user-agent'] });
      const u = new URL(url);
      if (u.searchParams.get('list') === 'geosearch') return { ok: true, json: async () => ({ query: { geosearch: Array.from({ length: HAVUZ + 3 }, (_, i) => ({ title: `File:G${i}.jpg` })) } }) };
      if (u.searchParams.get('list') === 'search') return { ok: true, json: async () => ({ query: { search: [{ title: 'File:A0.jpg' }] } }) };
      const basliklar = u.searchParams.get('titles').split('|');
      return { ok: true, json: async () => ({ query: { pages: basliklar.map((t) => sayfa(t.slice(5, -4))) } }) };
    };
    let bekleme = 0;
    const sonuc = await adaylariBul(
      [
        { sira: 1, ad: 'Abant Gölü', osm: 'node/1' },
        { sira: 13, ad: 'Sülüklü Göl', osm: null },
      ],
      { il: 'Bolu', konumlar: new Map([['node/1', { lat: 40.6, lng: 31.27 }]]), fetchFn, bekle: async () => void bekleme++ },
    );
    expect(sonuc[0].adaylar).toHaveLength(HAVUZ);
    expect(sonuc[1].adaylar.map((a) => a.baslik)).toEqual(['File:A0.jpg']);
    expect(istekler.filter((i) => i.url.searchParams.get('list') === 'geosearch')).toHaveLength(1);
    expect(istekler.every((i) => /^TripmateIcerikHatti\//.test(i.ua))).toBe(true);
    expect(bekleme).toBe(istekler.length);
  });

  it('Commons 429 bir kez beklenip yeniden denenir; ikinci hata düşer', async () => {
    let n = 0;
    const fetchFn = async () => (++n === 1 ? { ok: false, status: 429 } : { ok: true, json: async () => ({ query: { search: [] } }) });
    await expect(adaylariBul([{ sira: 1, ad: 'X', osm: null }], { il: 'Bolu', fetchFn, bekle: async () => {} })).resolves.toHaveLength(1);
    const hep = async () => ({ ok: false, status: 503 });
    await expect(adaylariBul([{ sira: 1, ad: 'X', osm: null }], { il: 'Bolu', fetchFn: hep, bekle: async () => {} })).rejects.toThrow('Commons API 503');
  });
});

describe('manifest ve seçim (KK1–KK2)', () => {
  const a = (ad) => adayDegerlendir(sayfa(ad));
  const yerler = [
    { sira: 1, ad: 'Abant Gölü', osm: 'node/1', adaylar: [a('A1'), a('A2'), a('A3'), a('A4')] },
    { sira: 2, ad: 'Yedigöller', osm: 'way/2', adaylar: [a('Y1')] },
    { sira: 13, ad: 'Sülüklü Göl', osm: null, adaylar: [a('S1'), a('S2')] },
    { sira: 16, ad: 'Kapankaya', osm: null, adaylar: [a('K1')] },
    { sira: 20, ad: 'Olmayan', osm: null, adaylar: [a('O1')] },
    { sira: 22, ad: 'Adaysız', osm: null, adaylar: [] },
  ];
  const durum = [
    { osm: 'node/1', ad: 'Abant', fotolu: false, bekleyen: 0, bilinen: ['https://upload.wikimedia.org/wikipedia/commons/a/ab/A1.jpg'] },
    { osm: 'way/2', ad: 'Yedigöller', fotolu: true, bekleyen: 0, bilinen: [] },
    { osm: null, ad: '  sülüklü göl ', fotolu: false, bekleyen: 0, bilinen: [] },
    { osm: null, ad: 'Kapankaya', fotolu: false, bekleyen: 2, bilinen: [] },
    { osm: null, ad: 'Adaysız', fotolu: false, bekleyen: 0, bilinen: [] },
  ];

  it('OSM, yoksa adla eşler; fotoğraflı ve bekleyen adaylı yer atlanır; bilinen (reddedilen) dosya geri gelmez; en çok 3', () => {
    const s = secim('bolu', yerler, durum);
    expect(s.map((y) => y.durum)).toEqual(['secildi', 'fotolu', 'secildi', 'bekliyor', 'eslesmedi', 'aday-yok']);
    expect(s[0].oneriler.map((o) => o.baslik)).toEqual(['File:A2.jpg', 'File:A3.jpg', 'File:A4.jpg']);
    expect(s[0].oneriler).toHaveLength(EN_COK_ADAY);
    expect(s[0].oneriler.map((o) => o.sira)).toEqual([1, 2, 3]);
    expect(s[0].oneriler[0].yol).toBe(yerFotoYolu('bolu', 'https://upload.wikimedia.org/wikipedia/commons/a/ab/A2.jpg'));
    expect(s[0].oneriler[0].yol).toMatch(/^yer\/bolu\/[0-9a-f]{24}\.webp$/);
  });

  it('yazım verisi yalnız adaylı yerler ve DB alanları (baslik, indir, kalite yazılmaz)', () => {
    const v = yazimVerisi('bolu', secim('bolu', yerler, durum));
    expect(v.il_slug).toBe('bolu');
    expect(v.yerler.map((y) => y.ad)).toEqual(['Abant Gölü', 'Sülüklü Göl']);
    expect(Object.keys(v.yerler[0].oneriler[0]).sort()).toEqual(['atif', 'kaynak', 'kaynak_url', 'lisans', 'sayfa_url', 'sira', 'yazar', 'yol']);
  });

  it('manifest yalnız inen başlıkları taşır; bozuk ya da başka ilin listesi reddedilir', () => {
    const m = manifest('bolu', yerler.slice(0, 1), new Set(['File:A1.jpg', 'File:A3.jpg']));
    expect(m).toEqual({ il_slug: 'bolu', yerler: [{ sira: 1, ad: 'Abant Gölü', osm: 'node/1', basliklar: ['File:A1.jpg', 'File:A3.jpg'], openverse: [] }] });
    expect(manifestDenetle(m, 'bolu')).toBeNull();
    expect(manifestDenetle(m, 'duzce')).toMatch(/bu ile ait değil/);
    expect(manifestDenetle({ ...m, yerler: [{ ...m.yerler[0], basliklar: ['https://ornek.com/x.jpg'] }] }, 'bolu')).toMatch(/bozuk başlık/);
    expect(manifestDenetle({ ...m, yerler: [{ ...m.yerler[0], basliklar: Array(HAVUZ + 1).fill('File:A.jpg') }] }, 'bolu')).toMatch(/bozuk yer/);
  });
});
