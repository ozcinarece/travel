// #1574 B2c: Openverse ikinci fotoğraf kaynağı — lisans süzgeci, Flickr adres kuralı, konum gönderilmemesi, havuz birleşimi,
// adım (a) → (c) listesi.
import {
  flickrDosyaNo,
  flickrSayfaNo,
  havuzBirlestir,
  openverseAdaylariBul,
  openverseAramaAdresi,
  openverseAyrinti,
  openverseAyrintiAdresi,
  openverseDegerlendir,
  openverseIndirmeUygun,
  openverseJson,
  openverseLisans,
  yenidenBekleme,
  OPENVERSE_HAVUZ,
  OPENVERSE_SAYFA,
} from '../openverse.mjs';
import { oneriDenetle } from '../kapakOneri.mjs';
import { manifest, manifestDenetle } from '../yerFoto.mjs';

const ID = (n) => `0000000${n}-aaaa-4bbb-8ccc-dddddddddddd`.slice(-36);
const kayit = (ek = {}) => ({
  id: ID(1),
  title: 'Nemrut',
  url: 'https://live.staticflickr.com/65535/53000000001_0a1b2c3d4e_b.jpg',
  foreign_landing_url: 'https://www.flickr.com/photos/gezgin@N05/53000000001',
  creator: 'gezgin',
  license: 'by',
  license_version: '2.0',
  provider: 'flickr',
  source: 'flickr',
  width: 1024,
  height: 683,
  filetype: 'jpg',
  mature: false,
  ...ek,
});

describe('lisans (Commons beyaz listesiyle aynı)', () => {
  it('CC0, CC BY, CC BY-SA kabul; NC, ND, Flickr PD beyanı (pdm) ve bilinmeyen ret', () => {
    expect(openverseLisans('cc0', '1.0')).toBe('CC0');
    expect(openverseLisans('pdm', '1.0')).toBeNull();
    expect(openverseLisans('by', '2.0')).toBe('CC BY 2.0');
    expect(openverseLisans('BY-SA', '4.0')).toBe('CC BY-SA 4.0');
    expect(openverseLisans('by', 'x')).toBe('CC BY');
    for (const k of ['by-nc', 'by-nd', 'by-nc-sa', 'by-nc-nd', 'sampling+', 'nc-sampling+', '', null]) expect(openverseLisans(k, '2.0')).toBeNull();
  });
  it('NC ve ND kayıtlar aday olmaz', () => {
    expect(openverseDegerlendir(kayit({ license: 'by-nc' }))).toBeNull();
    expect(openverseDegerlendir(kayit({ license: 'by-nd' }))).toBeNull();
  });
});

describe('aday değerlendirme', () => {
  it('Flickr kaydı Commons adayıyla aynı biçimde; atıf otomatik', () => {
    const a = openverseDegerlendir(kayit());
    expect(a).toEqual({
      kaynak: 'openverse',
      kaynak_url: 'https://live.staticflickr.com/65535/53000000001_0a1b2c3d4e_b.jpg',
      sayfa_url: 'https://www.flickr.com/photos/gezgin@N05/53000000001',
      lisans: 'CC BY 2.0',
      yazar: 'gezgin',
      atif: 'Foto: gezgin · CC BY 2.0',
      ov: ID(1),
      indir: 'https://live.staticflickr.com/65535/53000000001_0a1b2c3d4e_b.jpg',
    });
  });
  it('http adresi https olur', () => {
    expect(openverseDegerlendir(kayit({ url: 'http://farm8.staticflickr.com/7001/53000000001_ffee.jpg', foreign_landing_url: 'http://www.flickr.com/photos/x/53000000001/' }))?.kaynak_url).toBe(
      'https://farm8.staticflickr.com/7001/53000000001_ffee.jpg',
    );
  });
  it('yazarsız fotoğraf yalnız CC0 ile ("anonim"); CC BY atıf ister', () => {
    expect(openverseDegerlendir(kayit({ creator: '  ', license: 'cc0' }))?.atif).toBe('Foto: anonim · CC0');
    expect(openverseDegerlendir(kayit({ creator: null }))).toBeNull();
  });
  it('müstehcen, küçük, Flickr dışı, Google ya da numarası tutmayan kayıt ret', () => {
    expect(openverseDegerlendir(kayit({ mature: true }))).toBeNull();
    expect(openverseDegerlendir(kayit({ width: 640, height: 480 }))).toBeNull();
    expect(openverseDegerlendir(kayit({ width: null }))).toBeNull();
    expect(openverseDegerlendir(kayit({ source: 'wikimedia', provider: 'wikimedia' }))).toBeNull();
    expect(openverseDegerlendir(kayit({ url: 'https://lh3.googleusercontent.com/p/53000000001_ab.jpg' }))).toBeNull();
    expect(openverseDegerlendir(kayit({ url: 'https://ornek.staticflickr.com.kotu.com/1/53000000001_ab.jpg' }))).toBeNull();
    expect(openverseDegerlendir(kayit({ foreign_landing_url: 'https://www.flickr.com/photos/x/99999/' }))).toBeNull();
    expect(openverseDegerlendir(kayit({ filetype: 'gif' }))).toBeNull();
    expect(openverseDegerlendir(kayit({ id: 'x' }))).toBeNull();
    expect(openverseDegerlendir(null)).toBeNull();
  });
  it('#1318 aday denetimini (oneriDenetle) Commons gibi geçecek alanlar: yazar ve lisans atıfta', () => {
    const { kaynak_url, sayfa_url, lisans, yazar, atif } = openverseDegerlendir(kayit());
    expect(atif.includes(yazar) && atif.includes(lisans)).toBe(true);
    // oneriDenetle plan dosyası için yalnız commons/pexels kabul eder: Openverse plana önerilemez.
    expect(oneriDenetle({ kaynak: 'openverse', kaynak_url, sayfa_url, lisans, yazar, atif }, 'x').join()).toMatch(/commons ya da pexels/);
  });
});

describe('adresler', () => {
  it('Flickr dosya ve sayfa numarası', () => {
    expect(flickrDosyaNo('https://live.staticflickr.com/65535/53000000001_0a1b_b.jpg')).toBe('53000000001');
    expect(flickrDosyaNo('https://farm4.staticflickr.com/3456/1234567_abcd.png')).toBe('1234567');
    expect(flickrDosyaNo('https://live.staticflickr.com/65535/53000000001_0a1b_b.jpg?x=1')).toBeNull();
    expect(flickrDosyaNo('http://live.staticflickr.com/65535/53000000001_0a1b_b.jpg')).toBeNull();
    // Ham metin ayrıştırılmış adresle birebir (DB deseniyle aynı): büyük harf, port, kullanıcı bilgisi, `..` geçmez.
    for (const x of [
      'https://LIVE.staticflickr.com/65535/53000000001_0a1b_b.jpg',
      'https://live.staticflickr.com:8443/65535/53000000001_0a1b_b.jpg',
      'https://u:p@live.staticflickr.com/65535/53000000001_0a1b_b.jpg',
      'https://live.staticflickr.com/x/../65535/53000000001_0a1b_b.jpg',
    ])
      expect(flickrDosyaNo(x)).toBeNull();
    expect(flickrSayfaNo('https://WWW.flickr.com/photos/gezgin/53000000001/')).toBeNull();
    expect(flickrSayfaNo('https://www.flickr.com/photos/gezgin@N05/53000000001/')).toBe('53000000001');
    expect(flickrSayfaNo('https://flickr.com/photos/gezgin/53000000001/')).toBeNull();
  });
  it('indirme yalnız Flickr açık sunucusundan', () => {
    expect(openverseIndirmeUygun('https://live.staticflickr.com/65535/53000000001_0a1b_b.jpg')).toBe(true);
    expect(openverseIndirmeUygun('https://upload.wikimedia.org/wikipedia/commons/a/ab/G.jpg')).toBe(false);
    expect(openverseIndirmeUygun('https://api.openverse.org/v1/images/x/thumb/')).toBe(false);
  });
  it('arama yalnız metinle: konum gönderilmez; lisans ve Flickr süzgeci; anahtarsız sayfa sınırı', () => {
    const u = new URL(openverseAramaAdresi('Nemrut Krater Gölü', 'Bitlis'));
    expect(u.origin + u.pathname).toBe('https://api.openverse.org/v1/images/');
    expect(u.searchParams.get('q')).toBe('Nemrut Krater Gölü Bitlis');
    expect(u.searchParams.get('license')).toBe('cc0,pdm,by,by-sa');
    expect(u.searchParams.get('source')).toBe('flickr');
    expect(Number(u.searchParams.get('page_size'))).toBe(OPENVERSE_SAYFA);
    expect(OPENVERSE_SAYFA).toBeLessThanOrEqual(20);
    expect([...u.searchParams.keys()].some((k) => /lat|lng|lon|coord|geo|konum/i.test(k))).toBe(false);
  });
  it('ayrıntı adresi yalnız geçerli kimlikle', () => {
    expect(openverseAyrintiAdresi(ID(1))).toBe(`https://api.openverse.org/v1/images/${ID(1)}/`);
    expect(() => openverseAyrintiAdresi('../x')).toThrow();
  });
});

const cevap = (j, status = 200, basliklar = {}) => ({ ok: status < 400, status, json: async () => j, headers: { get: (k) => basliklar[k] ?? null } });

describe('arama ve ayrıntı', () => {
  it('yer başına en çok OPENVERSE_HAVUZ aday, aynı dosya bir kez, sıralı istek', async () => {
    const sonuclar = Array.from({ length: 8 }, (_, i) =>
      kayit({ id: ID(i + 1), url: `https://live.staticflickr.com/1/${500 + (i % 6)}_ab_b.jpg`, foreign_landing_url: `https://www.flickr.com/photos/x/${500 + (i % 6)}/` }),
    );
    const istekler = [];
    const fetchFn = async (url) => (istekler.push(url), cevap({ results: sonuclar }));
    const m = await openverseAdaylariBul([{ sira: 1, ad: 'A', osm: 'way/1' }, { sira: 2, ad: 'B', osm: null }], { il: 'Bitlis', fetchFn, bekle: async () => {} });
    expect(istekler).toHaveLength(2);
    expect(m.hata).toBeNull();
    expect(m.adaylar.get(1)).toHaveLength(OPENVERSE_HAVUZ);
    expect(new Set(m.adaylar.get(1).map((a) => a.kaynak_url)).size).toBe(OPENVERSE_HAVUZ);
  });
  it('istek yönlendirmesiz, User-Agent ve zaman aşımıyla; istekler arası ≥ 3 sn', async () => {
    const secenekler = [];
    const beklemeler = [];
    await openverseJson('https://api.openverse.org/v1/images/?q=x', {
      fetchFn: async (_u, s) => (secenekler.push(s), cevap({})),
      bekle: async (ms) => beklemeler.push(ms),
    });
    expect(secenekler[0].redirect).toBe('error');
    expect(secenekler[0].headers['user-agent']).toMatch(/Tripmate/);
    expect(secenekler[0].signal).toBeDefined();
    expect(beklemeler[0]).toBeGreaterThanOrEqual(3000);
  });
  it('429: Retry-After kadar (en çok 60 sn) beklenip bir kez yeniden denenir', async () => {
    expect(yenidenBekleme(cevap({}, 429, { 'retry-after': '7' }))).toBe(7000);
    expect(yenidenBekleme(cevap({}, 429, { 'retry-after': '3600' }))).toBe(60000);
    expect(yenidenBekleme(cevap({}, 429))).toBe(10000);
    let n = 0;
    const fetchFn = async () => (++n === 1 ? cevap({}, 429) : cevap({ results: [] }));
    await expect(openverseAdaylariBul([{ sira: 1, ad: 'A', osm: null }], { il: 'X', fetchFn, bekle: async () => {} })).resolves.toMatchObject({ hata: null });
  });
  it('hız sınırında arama durur, o ana kadar bulunanlar kalır', async () => {
    let n = 0;
    const fetchFn = async () => (++n <= 1 ? cevap({ results: [kayit()] }) : cevap({}, 429));
    const yerler = [{ sira: 1, ad: 'A', osm: null }, { sira: 2, ad: 'B', osm: null }, { sira: 3, ad: 'C', osm: null }];
    const m = await openverseAdaylariBul(yerler, { il: 'X', fetchFn, bekle: async () => {} });
    expect(m.adaylar.get(1)).toHaveLength(1);
    expect(m.adaylar.has(2)).toBe(false);
    expect(m.hata).toMatch(/Openverse API 429 \(1\/3 yer arandı\)/);
  });
  it('adım (c): kimlikle yeniden alınır; 404 ya da artık süzgeçten geçmeyen düşer', async () => {
    const fetchFn = async (url) => {
      if (url.includes(ID(2))) return cevap({}, 404);
      if (url.includes(ID(3))) return cevap(kayit({ id: ID(3), license: 'by-nc' }));
      return cevap(kayit());
    };
    const m = await openverseAyrinti([ID(1), ID(2), ID(3), ID(1)], { fetchFn, bekle: async () => {} });
    expect([...m.bilgi.keys()]).toEqual([ID(1)]);
    expect(m.hata).toBeNull();
  });
  it('adım (c): hız sınırında okunanlar kalır', async () => {
    let n = 0;
    const fetchFn = async () => (++n === 1 ? cevap(kayit()) : cevap({}, 503));
    const m = await openverseAyrinti([ID(1), ID(2)], { fetchFn, bekle: async () => {} });
    expect([...m.bilgi.keys()]).toEqual([ID(1)]);
    expect(m.hata).toMatch(/503/);
  });
});

describe('havuz ve liste', () => {
  const c = (n, kalite = false) => ({ kaynak: 'commons', kaynak_url: `c${n}`, baslik: `File:C${n}.jpg`, kalite });
  const o = (n) => ({ kaynak: 'openverse', kaynak_url: `o${n}`, ov: ID(n) });
  it('önce Commons kalite etiketlileri, sonra dönüşümlü; en çok enCok', () => {
    expect(havuzBirlestir([c(1), c(2, true), c(3)], [o(1), o(2)], 10).map((a) => a.kaynak_url)).toEqual(['c2', 'c1', 'o1', 'c3', 'o2']);
    expect(havuzBirlestir([], [o(1), o(2)], 1).map((a) => a.kaynak_url)).toEqual(['o1']);
    expect(havuzBirlestir([c(1)], [{ ...o(1), kaynak_url: 'c1' }], 5)).toHaveLength(1);
  });
  it('liste yalnız inen Commons başlıklarını ve Openverse kimliklerini taşır; bozuk kimlik ret', () => {
    const m = manifest('bitlis', [{ sira: 1, ad: 'A', osm: null, adaylar: [c(1), o(1), o(2)] }], new Set(['File:C1.jpg', ID(2)]));
    expect(m.yerler[0]).toEqual({ sira: 1, ad: 'A', osm: null, basliklar: ['File:C1.jpg'], openverse: [ID(2)] });
    expect(manifestDenetle(m, 'bitlis')).toBeNull();
    expect(manifestDenetle({ ...m, yerler: [{ ...m.yerler[0], openverse: ['../x'] }] }, 'bitlis')).toMatch(/Openverse/);
    expect(manifestDenetle({ ...m, yerler: [{ ...m.yerler[0], openverse: Array(OPENVERSE_HAVUZ + 1).fill(ID(1)) }] }, 'bitlis')).toMatch(/Openverse/);
    // Eski liste (Openverse alanı yok) geçerli.
    const { openverse, ...eski } = m.yerler[0];
    expect(openverse).toHaveLength(1);
    expect(manifestDenetle({ ...m, yerler: [eski] }, 'bitlis')).toBeNull();
  });
});
