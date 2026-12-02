// #345 KK2: Commons kapağı — plan biçimi, lisans kabulü, yazar temizliği, Commons cevabının eşlenmesi.
import { adresOzeti, commonsAdresNormal, COMMONS_INDIRME_HOSTLARI, commonsBilgisi, COMMONS_BASAMAKLARI, COMMONS_DOSYA, EN_BUYUK_KAPAK, EN_UZUN_KAYNAK_URL, indirmeAdresiUygun, kapakDenetimi, kapakDenetle, kapakIndir, kapakIstekleri, kapakVerisi, kapakYolu, lisansCoz, yazarBul, yazarTemizle } from '../kapak.mjs';

const meta = (kisa, kod, yazar = 'Ad Soyad') => ({ LicenseShortName: { value: kisa }, License: { value: kod }, Artist: { value: yazar } });

describe('kapakDenetle', () => {
  it('kapak isteğe bağlı', () => {
    expect(kapakDenetle({ gezi: {}, sehir: {}, gunler: [{ duraklar: [{}] }] })).toEqual([]);
  });
  it('gezi, şehir ve durak kapağının biçimi denetlenir', () => {
    const h = kapakDenetle({
      gezi: { kapak: { commons: 'File:Koza Han.jpg' } },
      sehir: { kapak: 'File:x.jpg' },
      gunler: [{ duraklar: [{ kapak: { commons: 'Koza.jpg' } }, { kapak: { commons: 'File:a.gif' } }, { kapak: { commons: 'File:a.jpg', url: 'x' } }] }],
    });
    expect(h).toEqual([
      'sehir.kapak: {commons: "File:…"} olmalı',
      'g1.d1.kapak.commons: "File:Ad.jpg" biçiminde bir Commons dosyası olmalı (jpg, png, webp)',
      'g1.d2.kapak.commons: "File:Ad.jpg" biçiminde bir Commons dosyası olmalı (jpg, png, webp)',
      'g1.d3.kapak: {commons: "File:…"} olmalı',
    ]);
  });
});

describe('kapakIstekleri', () => {
  it('gezi, şehir (yeni ya da mevcut) ve durak; aynı yer bir kez', () => {
    const plan = {
      gezi: { slug: 'g', kapak: { commons: 'File:A.jpg' } },
      sehir: { yeni: { slug: 'bursa' }, kapak: { commons: 'File:B.jpg' } },
      gunler: [{ duraklar: [{ place_id: 'p1', kapak: { commons: 'File:C.jpg' } }, { place_id: 'p2' }] }, { duraklar: [{ place_id: 'p1', kapak: { commons: 'File:D.jpg' } }] }],
    };
    expect(kapakIstekleri(plan)).toEqual([
      { hedef: 'gezi', anahtar: 'g', dosya: 'File:A.jpg' },
      { hedef: 'sehir', anahtar: 'bursa', dosya: 'File:B.jpg' },
      { hedef: 'yer', anahtar: 'p1', dosya: 'File:C.jpg' },
    ]);
  });
});

describe('lisansCoz', () => {
  it.each([
    [meta('CC BY-SA 4.0', 'cc-by-sa-4.0'), { kabul: true, lisans: 'CC BY-SA 4.0' }],
    [meta('CC BY 2.0', 'cc-by-2.0'), { kabul: true, lisans: 'CC BY 2.0' }],
    [meta('CC0', 'cc0'), { kabul: true, lisans: 'CC0' }],
    [meta('Public domain', 'pd'), { kabul: true, lisans: 'PD' }],
    [meta('CC BY-NC-SA 2.0', 'cc-by-nc-sa-2.0'), { kabul: false, lisans: 'CC BY-NC-SA 2.0' }],
    [meta('CC BY-ND 4.0', 'cc-by-nd-4.0'), { kabul: false, lisans: 'CC BY-ND 4.0' }],
    [meta('GFDL', 'gfdl'), { kabul: false, lisans: 'GFDL' }],
    [{}, { kabul: false, lisans: 'bilinmiyor' }],
  ])('%#', (m, beklenen) => {
    expect(lisansCoz(m)).toEqual(beklenen);
  });
});

describe('yazarTemizle', () => {
  it('HTML etiketleri ve varlıklar temizlenir', () => {
    expect(yazarTemizle('<a href="//commons.wikimedia.org/wiki/User:X">Ali &amp; Ayşe</a>\n<span>(foto)</span>')).toBe('Ali & Ayşe (foto)');
    // #888 öz-inceleme: etiket yerine konan boşluk noktalamanın önünde ve parantezin içinde kalmaz; görünmez karakter silinir.
    expect(yazarTemizle('<a href="//x">Ayşe</a>, <a href="//y">Y.</a>')).toBe('Ayşe, Y.');
    expect(yazarTemizle('<a href="//x">User</a> (<a href="//y">talk</a>)')).toBe('User (talk)');
    expect(yazarTemizle('\u200EAyşe Y.\u200F')).toBe('Ayşe Y.');
  });
  it('en çok 200 karakter', () => {
    expect([...yazarTemizle('ş'.repeat(300))]).toHaveLength(200);
  });
});

it('kapakYolu aynı dosyada aynı, türe göre uzantı', () => {
  expect(kapakYolu('File:A.jpg', 'image/jpeg')).toBe(kapakYolu('File:A.jpg', 'image/jpeg'));
  expect(kapakYolu('File:A.png', 'image/png')).toMatch(/^kapak\/commons\/[0-9a-f]{24}\.png$/);
});

describe('commonsBilgisi + kapakDenetimi', () => {
  const cevap = {
    query: {
      normalized: [{ from: 'File:Koza_Han.jpg', to: 'File:Koza Han.jpg' }],
      pages: [
        {
          title: 'File:Koza Han.jpg',
          imageinfo: [{ mime: 'image/jpeg', thumburl: 'https://upload.wikimedia.org/k1600.jpg', url: 'https://upload.wikimedia.org/k.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Koza_Han.jpg', extmetadata: meta('CC BY-SA 3.0', 'cc-by-sa-3.0', 'Yazar') }],
        },
        { title: 'File:Yok.jpg', missing: true },
        {
          title: 'File:NC.jpg',
          imageinfo: [{ mime: 'image/jpeg', thumburl: 'https://u/t.jpg', descriptionurl: 'https://c/NC', extmetadata: meta('CC BY-NC 2.0', 'cc-by-nc-2.0') }],
        },
      ],
    },
  };
  const fetchFn = jest.fn(async () => ({ ok: true, json: async () => cevap }));

  it('lisansı uygun dosya hazır, diğerleri HATA; istek standart basamak (1280 px) ister', async () => {
    const istekler = [
      { hedef: 'gezi', anahtar: 'g', dosya: 'File:Koza_Han.jpg' },
      { hedef: 'yer', anahtar: 'p1', dosya: 'File:Yok.jpg' },
      { hedef: 'yer', anahtar: 'p2', dosya: 'File:NC.jpg' },
    ];
    const bilgi = await commonsBilgisi(istekler.map((i) => i.dosya), { fetchFn });
    const adres = new URL(fetchFn.mock.calls[0][0]);
    expect(adres.searchParams.get('iiurlwidth')).toBe('1280');
    expect(COMMONS_BASAMAKLARI).toContain(Number(adres.searchParams.get('iiurlwidth')));
    expect(fetchFn.mock.calls[0][1].headers['user-agent']).toMatch(/Tripmate/);
    const { hatalar, hazir } = kapakDenetimi(istekler, bilgi);
    expect(hatalar).toEqual([
      "yer p1: File:Yok.jpg Commons'ta bulunamadı",
      'yer p2: File:NC.jpg lisansı uygun değil (CC BY-NC 2.0); yalnız CC0, PD, CC BY, CC BY-SA',
    ]);
    expect(hazir).toHaveLength(1);
    expect(hazir[0]).toMatchObject({ kucukUrl: 'https://upload.wikimedia.org/k1600.jpg', yazar: 'Yazar', lisans: 'CC BY-SA 3.0' });

    const veri = kapakVerisi({ gezi: { slug: 'g' }, sehir: { slug: 'bursa' } }, hazir, 'https://x.supabase.co/');
    expect(veri).toEqual({
      sehir_slug: 'bursa',
      gezi_slug: 'g',
      yerler: [],
      gezi: {
        kapak_url: `https://x.supabase.co/storage/v1/object/public/icerik/${hazir[0].yol}`,
        kapak_atif: { yazar: 'Yazar', lisans: 'CC BY-SA 3.0', kaynak_url: 'https://commons.wikimedia.org/wiki/File:Koza_Han.jpg' },
      },
    });
  });

  it('Commons hata verirse fırlatır', async () => {
    await expect(commonsBilgisi(['File:A.jpg'], { fetchFn: async () => ({ ok: false, status: 503 }) })).rejects.toThrow('Commons API 503');
  });
});

describe('#348 inceleme 5: yazar', () => {
  it('Artist boşsa Credit, o da boşsa Attribution; üçü de boşsa boş', () => {
    expect(yazarBul({ Artist: { value: ' ' }, Credit: { value: '<b>Kredi</b>' } })).toBe('Kredi');
    expect(yazarBul({ Artist: { value: '' }, Credit: { value: '' }, Attribution: { value: 'Atıf Adı' } })).toBe('Atıf Adı');
    expect(yazarBul({ Artist: { value: '<span> </span>' } })).toBe('');
  });
  it('yazarı olmayan CC BY dosyası HATA, yüklenmez', async () => {
    const cevap = {
      query: {
        pages: [
          {
            title: 'File:Y.jpg',
            imageinfo: [{ mime: 'image/jpeg', thumburl: 'https://upload.wikimedia.org/y.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Y.jpg', extmetadata: meta('CC BY 4.0', 'cc-by-4.0', '') }],
          },
        ],
      },
    };
    const bilgi = await commonsBilgisi(['File:Y.jpg'], { fetchFn: async () => ({ ok: true, json: async () => cevap }) });
    const { hatalar, hazir } = kapakDenetimi([{ hedef: 'gezi', anahtar: 'g', dosya: 'File:Y.jpg' }], bilgi);
    expect(hazir).toEqual([]);
    expect(hatalar).toEqual(['gezi g: File:Y.jpg yazarı yok (Artist, Credit ve Attribution boş); atıfsız yüklenmez']);
  });
});

describe('#351 KK3: kaynak_url uzunluğu yüklemeden önce denetlenir', () => {
  const bilgiIle = (dosya, kaynakUrl) =>
    new Map([[dosya, { var: true, mime: 'image/jpeg', kucukUrl: 'https://upload.wikimedia.org/x.jpg', kaynakUrl, yazar: 'Ad Soyad', kabul: true, lisans: 'CC BY 4.0' }]]);

  it("Türkçe karakterli uzun ad: dosya adı kabul edilir ama yüzde-kodlu adres 500'ü aşar → HATA, hazır yok", () => {
    const dosya = `File:${'Şişli Çarşı Ğ '.repeat(17)}.jpg`;
    expect(COMMONS_DOSYA.test(dosya)).toBe(true);
    const kaynak = `https://commons.wikimedia.org/wiki/${encodeURIComponent(dosya.replace(/ /g, '_'))}`;
    expect(kaynak.length).toBeGreaterThan(EN_UZUN_KAYNAK_URL);
    const { hatalar, hazir } = kapakDenetimi([{ hedef: 'gezi', anahtar: 'g', dosya }], bilgiIle(dosya, kaynak));
    expect(hazir).toEqual([]);
    expect(hatalar).toHaveLength(1);
    expect(hatalar[0]).toContain(`kaynak adresi ${kaynak.length} karakter (en çok 500)`);
  });

  it('tam 500 karakter geçer', () => {
    const kaynak = `https://commons.wikimedia.org/wiki/File:${'a'.repeat(500 - 44)}.jpg`;
    expect(kaynak.length).toBe(500);
    const { hatalar, hazir } = kapakDenetimi([{ hedef: 'gezi', anahtar: 'g', dosya: 'File:A.jpg' }], bilgiIle('File:A.jpg', kaynak));
    expect(hatalar).toEqual([]);
    expect(hazir).toHaveLength(1);
  });
});

describe('#348 inceleme 6: indirme sınırı', () => {
  it('yalnız https://upload.wikimedia.org', () => {
    expect(indirmeAdresiUygun('https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/x.jpg')).toBe(true);
    expect(indirmeAdresiUygun('http://upload.wikimedia.org/x.jpg')).toBe(false);
    expect(indirmeAdresiUygun('https://upload.wikimedia.org.kotu.com/x.jpg')).toBe(false);
    expect(indirmeAdresiUygun('https://kotu.com/upload.wikimedia.org/x.jpg')).toBe(false);
    expect(indirmeAdresiUygun('https://a@upload.wikimedia.org/x.jpg')).toBe(false);
    expect(indirmeAdresiUygun(undefined)).toBe(false);
  });
  it('başka adres istenmeden reddedilir', async () => {
    const fetchFn = jest.fn();
    await expect(kapakIndir('https://ornek.com/x.jpg', { fetchFn })).rejects.toThrow('upload.wikimedia.org');
    expect(fetchFn).not.toHaveBeenCalled();
  });
  it('content-length 5 MB üstündeyse gövde okunmaz', async () => {
    const arrayBuffer = jest.fn();
    const fetchFn = jest.fn(async () => ({ ok: true, headers: new Map([['content-length', String(EN_BUYUK_KAPAK + 1)]]), arrayBuffer }));
    await expect(kapakIndir('https://upload.wikimedia.org/x.jpg', { fetchFn })).rejects.toThrow('5 MB');
    expect(arrayBuffer).not.toHaveBeenCalled();
    expect(fetchFn.mock.calls[0][1].redirect).toBe('error');
  });
  it('başlık yoksa okunan gövde 5 MB\'ta kesilir', async () => {
    const parca = new Uint8Array(1024 * 1024);
    let n = 0;
    const cancel = jest.fn(async () => {});
    const body = { getReader: () => ({ read: async () => (n++ < 10 ? { done: false, value: parca } : { done: true }), cancel }) };
    const fetchFn = async () => ({ ok: true, headers: new Map(), body });
    await expect(kapakIndir('https://upload.wikimedia.org/x.jpg', { fetchFn })).rejects.toThrow('5 MB');
    expect(cancel).toHaveBeenCalled();
    expect(n).toBe(6);
  });
  it('küçük dosya iner', async () => {
    const fetchFn = async () => ({ ok: true, headers: new Map([['content-length', '3']]), arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer });
    expect([...(await kapakIndir('https://upload.wikimedia.org/x.jpg', { fetchFn }))]).toEqual([1, 2, 3]);
  });
});

describe('#916 Commons küçük boyu', () => {
  const sayfa = (bilgi) => ({
    query: { pages: [{ title: 'File:A.jpg', imageinfo: [{ mime: 'image/jpeg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:A.jpg', extmetadata: meta('CC BY 4.0', 'cc-by-4.0'), ...bilgi }] }] },
  });
  const getir = (bilgi) => jest.fn(async () => ({ ok: true, json: async () => sayfa(bilgi) }));
  const istek = [{ hedef: 'gezi', anahtar: 'g', dosya: 'File:A.jpg' }];

  it('KK1: standart dışı genişlik istenmez (istek atılmadan hata)', async () => {
    const fetchFn = getir({});
    await expect(commonsBilgisi(['File:A.jpg'], { fetchFn, genislik: 1600 })).rejects.toThrow('standart değil (1600)');
    expect(fetchFn).not.toHaveBeenCalled();
    await commonsBilgisi(['File:A.jpg'], { fetchFn, genislik: 1920 });
    expect(new URL(fetchFn.mock.calls[0][0]).searchParams.get('iiurlwidth')).toBe('1920');
  });

  it('KK2: thumburl boşsa asıl dosyaya düşülür; yüklemede yalnız basamağı geçmeyen asıl dosya', async () => {
    for (const thumburl of [undefined, '']) {
      const b = await commonsBilgisi(['File:A.jpg'], { fetchFn: getir({ thumburl, url: 'https://upload.wikimedia.org/a.jpg', width: 1200 }) });
      expect(b.get('File:A.jpg').kucukUrl).toBe('https://upload.wikimedia.org/a.jpg');
      expect(kapakDenetimi(istek, b).hazir).toHaveLength(1);
    }
    // Büyük asıl dosya WebP adımı olmayan yüklemede alınmaz; önerilerde alınır (WebP adımı küçültür, 5 MB sınırı indirmede).
    const buyuk = { url: 'https://upload.wikimedia.org/a.jpg', width: 6000 };
    const yukleme = await commonsBilgisi(['File:A.jpg'], { fetchFn: getir(buyuk) });
    expect(yukleme.get('File:A.jpg')).toMatchObject({ kucukUrl: null, kucukHata: 'küçük boy yok, asıl dosya 6000 px' });
    expect(kapakDenetimi(istek, yukleme).hazir).toHaveLength(0);
    const oneri = await commonsBilgisi(['File:A.jpg'], { fetchFn: getir(buyuk), genislik: 1920, asilDosyaYedegi: true });
    expect(oneri.get('File:A.jpg').kucukUrl).toBe('https://upload.wikimedia.org/a.jpg');
  });

  it("#916 KK5–KK6: protokolsüz ya da http adres https'e çevrilir; adresin hangi alandan geldiği yazılır", async () => {
    const t = await commonsBilgisi(['File:A.jpg'], { fetchFn: getir({ thumburl: '//upload.wikimedia.org/t/A.jpg', url: 'https://upload.wikimedia.org/a.jpg', width: 3000 }) });
    expect(t.get('File:A.jpg')).toMatchObject({ kucukUrl: 'https://upload.wikimedia.org/t/A.jpg', kucukKaynak: 'thumburl', kucukHata: null });
    expect(kapakDenetimi(istek, t).hazir).toHaveLength(1);
    const u = await commonsBilgisi(['File:A.jpg'], { fetchFn: getir({ url: 'http://upload.wikimedia.org/a.jpg', width: 1000 }) });
    expect(u.get('File:A.jpg')).toMatchObject({ kucukUrl: 'https://upload.wikimedia.org/a.jpg', kucukKaynak: 'url' });
    const baska = await commonsBilgisi(['File:A.jpg'], { fetchFn: getir({ thumburl: 'https://ornek.com/a.jpg' }) });
    expect(baska.get('File:A.jpg')).toMatchObject({ kucukUrl: 'https://ornek.com/a.jpg', kucukKaynak: 'thumburl' });
    expect(kapakDenetimi(istek, baska).hazir).toHaveLength(0);
    const yok = await commonsBilgisi(['File:A.jpg'], { fetchFn: getir({}) });
    expect(yok.get('File:A.jpg')).toMatchObject({ kucukUrl: null, kucukKaynak: null, kucukHata: null });
  });

  it('#916 KK7–KK8: thumb.wikimedia.org kabul; benzer host ret; http ve protokolsüz https olur', async () => {
    expect(COMMONS_INDIRME_HOSTLARI).toEqual(['upload.wikimedia.org', 'thumb.wikimedia.org']);
    expect(indirmeAdresiUygun('https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/x.jpg/1920px-x.jpg')).toBe(true);
    for (const kotu of ['http://thumb.wikimedia.org/x.jpg', 'https://thumb.wikimedia.org.evil.com/x.jpg', 'https://x.thumb.wikimedia.org/x.jpg', 'https://thumb.wikimedia.orgx/x.jpg', 'https://thumb.wikimedia.org:8443/x.jpg', 'https://a@thumb.wikimedia.org/x.jpg', 'https://commons.wikimedia.org/x.jpg']) {
      expect(indirmeAdresiUygun(kotu)).toBe(false);
    }
    expect(commonsAdresNormal('http://thumb.wikimedia.org/t/A.jpg')).toBe('https://thumb.wikimedia.org/t/A.jpg');
    expect(commonsAdresNormal('//THUMB.wikimedia.org/t/A.jpg')).toBe('https://thumb.wikimedia.org/t/A.jpg');
    expect(commonsAdresNormal('http://thumb.wikimedia.org.evil.com/t/A.jpg')).toBe('http://thumb.wikimedia.org.evil.com/t/A.jpg');
    const t = await commonsBilgisi(['File:A.jpg'], { fetchFn: getir({ thumburl: 'http://thumb.wikimedia.org/t/A.jpg', url: 'https://upload.wikimedia.org/a.jpg', width: 3000 }) });
    expect(t.get('File:A.jpg')).toMatchObject({ kucukUrl: 'https://thumb.wikimedia.org/t/A.jpg', kucukKaynak: 'thumburl' });
    expect(kapakDenetimi(istek, t).hazir).toHaveLength(1);
    const fetchFn = jest.fn();
    await expect(kapakIndir('https://thumb.wikimedia.org.evil.com/a.jpg', { fetchFn })).rejects.toThrow('izinli değil');
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('#916 KK5: adresOzeti yalnız şema ve host', () => {
    expect(adresOzeti(undefined)).toBe('adres yok');
    expect(adresOzeti('')).toBe('adres yok');
    expect(adresOzeti('//UPLOAD.wikimedia.org/a/b.jpg?x=1')).toBe('//upload.wikimedia.org');
    expect(adresOzeti('HTTP://upload.wikimedia.org/a.jpg')).toBe('http://upload.wikimedia.org');
    expect(adresOzeti('a/b.jpg')).toBe('şema ve host yok (göreli ya da biçimsiz adres)');
  });

  it("KK2: ikisi de yoksa hata iletisinde Commons'ın thumberror'ı", async () => {
    const b = await commonsBilgisi(['File:A.jpg'], { fetchFn: getir({ thumberror: 'Error creating thumbnail: non-standard width' }) });
    expect(b.get('File:A.jpg')).toMatchObject({ kucukUrl: null, kucukHata: 'Error creating thumbnail: non-standard width' });
    expect(kapakDenetimi(istek, b).hatalar).toEqual([
      "gezi g: File:A.jpg adresi alınamadı ya da Commons indirme sunucusu değil (Commons: Error creating thumbnail: non-standard width); başka dosya seç ya da sonra yeniden dene",
    ]);
  });
});
