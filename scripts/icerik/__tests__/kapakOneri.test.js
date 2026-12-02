// #882 KK1–KK2: kapak önerileri — plan şeması, lisans beyaz listesi (NC/ND ve Google reddedilir), Commons beyanı, indirme sınırı.
import { planDenetle } from '../dogrula.mjs';
import {
  adayYolu,
  dosyaAdi,
  onerileriHazirla,
  webpGecerli,
  commonsBasligi,
  commonsUyumu,
  kapakOnerileriDenetle,
  oneriIndir,
  oneriIndirmeUygun,
  oneriIstekleri,
  oneriVerisi,
  ONERI_INDIRME_HOSTLARI,
  pexelsIndirmeAdresi,
} from '../kapakOneri.mjs';
import { COMMONS_INDIRME_HOSTLARI } from '../kapak.mjs';

const commons = (ek = {}) => ({
  kaynak: 'commons',
  kaynak_url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Koza_Han.jpg',
  sayfa_url: 'https://commons.wikimedia.org/wiki/File:Koza_Han.jpg',
  lisans: 'CC BY-SA 4.0',
  yazar: 'Ayşe Y.',
  atif: 'Foto: Ayşe Y. · CC BY-SA 4.0',
  ...ek,
});
const pexels = (ek = {}) => ({
  kaynak: 'pexels',
  kaynak_url: 'https://images.pexels.com/photos/123456/pexels-photo-123456.jpeg',
  sayfa_url: 'https://www.pexels.com/photo/kale-123456/',
  lisans: 'Pexels',
  yazar: 'Can D.',
  atif: 'Foto: Can D. · Pexels',
  ...ek,
});

describe('kapakOnerileriDenetle (KK1)', () => {
  it('alan isteğe bağlı; geçerli Commons ve Pexels önerisi geçer', () => {
    expect(kapakOnerileriDenetle({ gezi: {}, sehir: {} })).toEqual([]);
    expect(kapakOnerileriDenetle({ gezi: { kapak_onerileri: [commons(), pexels()] }, sehir: { kapak_onerileri: [commons({ lisans: 'CC0', atif: 'Foto: Ayşe Y. · CC0' })] } })).toEqual([]);
  });

  it('en çok 3 öneri; boş liste ve aynı dosya iki kez HATA', () => {
    const dort = [commons(), pexels(), commons({ kaynak_url: 'https://upload.wikimedia.org/b.jpg' }), commons({ kaynak_url: 'https://upload.wikimedia.org/c.jpg' })];
    expect(kapakOnerileriDenetle({ gezi: { kapak_onerileri: dort } })).toEqual(['gezi.kapak_onerileri: 1–3 öneri listesi olmalı']);
    expect(kapakOnerileriDenetle({ sehir: { kapak_onerileri: [] } })).toEqual(['sehir.kapak_onerileri: 1–3 öneri listesi olmalı']);
    expect(kapakOnerileriDenetle({ gezi: { kapak_onerileri: [commons(), commons()] } })).toEqual(['gezi.kapak_onerileri[1]: aynı dosya iki kez']);
  });

  it.each(['CC BY-NC 4.0', 'CC BY-NC-SA 4.0', 'CC BY-ND 2.0', 'CC BY-NC-ND 3.0'])('NC/ND lisans reddedilir: %s', (lisans) => {
    const h = kapakOnerileriDenetle({ gezi: { kapak_onerileri: [commons({ lisans, atif: `Foto: Ayşe Y. · ${lisans}` })] } });
    expect(h).toEqual([`gezi.kapak_onerileri[0].lisans: ${lisans} ticari kullanıma ya da değiştirmeye kapalı (NC/ND kabul edilmez)`]);
  });

  it('beyaz liste dışı lisans ve kaynağa uymayan lisans HATA', () => {
    expect(kapakOnerileriDenetle({ gezi: { kapak_onerileri: [commons({ lisans: 'GFDL', atif: 'Foto: Ayşe Y. · GFDL' })] } })).toEqual([
      'gezi.kapak_onerileri[0].lisans: CC0, PD, CC BY [sürüm], CC BY-SA [sürüm] olmalı',
    ]);
    expect(kapakOnerileriDenetle({ gezi: { kapak_onerileri: [pexels({ lisans: 'CC0', atif: 'Foto: Can D. · CC0' })] } })).toEqual(['gezi.kapak_onerileri[0].lisans: Pexels olmalı']);
    expect(kapakOnerileriDenetle({ gezi: { kapak_onerileri: [commons({ lisans: 'Pexels', atif: 'Foto: Ayşe Y. · Pexels' })] } })).toHaveLength(1);
  });

  it('Google fotoğrafı reddedilir (KK1, KK7)', () => {
    const h = kapakOnerileriDenetle({
      gezi: { kapak_onerileri: [pexels({ kaynak_url: 'https://lh3.googleusercontent.com/places/abc', sayfa_url: 'https://maps.google.com/x' })] },
    });
    expect(h).toContain('gezi.kapak_onerileri[0]: Google fotoğrafı kabul edilmez (PRD §7)');
    expect(h.some((x) => x.includes('.kaynak_url:'))).toBe(true);
    expect(kapakOnerileriDenetle({ gezi: { kapak_onerileri: [pexels({ kaynak: 'google' })] } })).toContain('gezi.kapak_onerileri[0].kaynak: commons ya da pexels olmalı');
  });

  it('adresler kaynağın kendi sunucusundan, https', () => {
    const h = kapakOnerileriDenetle({
      gezi: { kapak_onerileri: [commons({ kaynak_url: 'http://upload.wikimedia.org/a.jpg', sayfa_url: 'https://en.wikipedia.org/wiki/File:A.jpg' })] },
    });
    expect(h).toHaveLength(2);
    expect(kapakOnerileriDenetle({ gezi: { kapak_onerileri: [pexels({ sayfa_url: 'https://www.pexels.com/tr-tr/photo/kale-123456/' })] } })).toEqual([]);
  });

  it('dosya ve sayfa aynı fotoğraf: Pexels numarası, Commons dosya adı', () => {
    expect(kapakOnerileriDenetle({ gezi: { kapak_onerileri: [pexels({ sayfa_url: 'https://www.pexels.com/photo/kale-999/' })] } })).toEqual([
      'gezi.kapak_onerileri[0]: kaynak_url ile sayfa_url aynı fotoğrafı göstermiyor (fotoğraf numarası farklı)',
    ]);
    expect(kapakOnerileriDenetle({ gezi: { kapak_onerileri: [commons({ sayfa_url: 'https://commons.wikimedia.org/wiki/File:Baska.jpg' })] } })).toEqual([
      'gezi.kapak_onerileri[0]: kaynak_url ile sayfa_url aynı fotoğrafı göstermiyor (dosya adı farklı)',
    ]);
    expect(kapakOnerileriDenetle({ gezi: { kapak_onerileri: [commons({ sayfa_url: 'https://commons.wikimedia.org/wiki/File:Koza%20Han.jpg' })] } })).toEqual([]);
  });

  it('eksik ve bilinmeyen alan; atıf yazarı ve lisansı içerir', () => {
    const { yazar, ...yazarsiz } = commons();
    expect(yazar).toBeTruthy();
    expect(kapakOnerileriDenetle({ gezi: { kapak_onerileri: [{ ...yazarsiz, foto: 'x' }] } })).toEqual([
      'gezi.kapak_onerileri[0]: bilinmeyen alan (foto); yalnız kaynak, kaynak_url, sayfa_url, lisans, yazar, atif',
      'gezi.kapak_onerileri[0]: eksik alan (yazar)',
    ]);
    expect(kapakOnerileriDenetle({ gezi: { kapak_onerileri: [commons({ atif: 'Foto: Başkası · CC BY-SA 4.0' })] } })).toEqual(['gezi.kapak_onerileri[0].atif: yazarın adını içermeli']);
    expect(kapakOnerileriDenetle({ gezi: { kapak_onerileri: [commons({ atif: 'Foto: Ayşe Y.' })] } })).toEqual(['gezi.kapak_onerileri[0].atif: lisansı içermeli']);
  });

  it('planDenetle öneri hatalarını da verir', () => {
    const { hatalar } = planDenetle({ gezi: { kapak_onerileri: [commons({ lisans: 'CC BY-NC 4.0', atif: 'Foto: Ayşe Y. · CC BY-NC 4.0' })] } });
    expect(hatalar.some((h) => h.startsWith('gezi.kapak_onerileri[0].lisans:'))).toBe(true);
  });
});

describe('oneriIstekleri ve veri (KK2)', () => {
  it('gezi ve şehir (yeni ya da mevcut); sıra plandan; yol hedefe ve dosyaya bağlı, webp', () => {
    const plan = { gezi: { slug: 'bursada-bir-gun', kapak_onerileri: [commons(), pexels()] }, sehir: { yeni: { slug: 'bursa' }, kapak_onerileri: [commons()] } };
    const l = oneriIstekleri(plan);
    expect(l.map((i) => [i.hedef, i.slug, i.sira])).toEqual([
      ['gezi', 'bursada-bir-gun', 1],
      ['gezi', 'bursada-bir-gun', 2],
      ['sehir', 'bursa', 1],
    ]);
    expect(l[0].yol).toMatch(/^gezi\/bursada-bir-gun\/[0-9a-f]{24}\.webp$/);
    expect(l[0].yol).toBe(adayYolu('gezi', 'bursada-bir-gun', commons().kaynak_url));
    expect(l[2].yol).not.toBe(l[0].yol);
    const v = oneriVerisi(l);
    expect(v).toHaveLength(2);
    expect(v[0]).toEqual({ hedef: 'gezi', slug: 'bursada-bir-gun', oneriler: expect.any(Array) });
    expect(Object.keys(v[0].oneriler[0]).sort()).toEqual(['atif', 'kaynak', 'kaynak_url', 'lisans', 'sayfa_url', 'sira', 'yazar', 'yol']);
  });

  it('Commons beyanı Commons bilgisiyle tutmalı', () => {
    const l = oneriIstekleri({ gezi: { slug: 'g1', kapak_onerileri: [commons(), commons({ kaynak_url: 'https://upload.wikimedia.org/b.jpg', sayfa_url: 'https://commons.wikimedia.org/wiki/File:B.jpg' })] } });
    expect(commonsBasligi(l[0].sayfa_url)).toBe('File:Koza Han.jpg');
    const bilgi = new Map([
      ['File:Koza Han.jpg', { var: true, kabul: true, lisans: 'CC BY-SA 4.0', yazar: 'Ayşe Y.', kucukUrl: 'https://upload.wikimedia.org/thumb/1600px-K.jpg' }],
      ['File:B.jpg', { var: true, kabul: true, lisans: 'CC BY 2.0', yazar: 'Ayşe Y.', kucukUrl: 'https://upload.wikimedia.org/thumb/b.jpg' }],
    ]);
    expect(commonsUyumu(l, bilgi)).toEqual(['gezi g1 öneri 2: planda CC BY-SA 4.0, Commons\'ta CC BY 2.0; planı düzelt']);
    expect(l[0].indir).toBe('https://upload.wikimedia.org/thumb/1600px-K.jpg');
    expect(commonsUyumu(l.slice(0, 1), new Map([['File:Koza Han.jpg', { var: true, kabul: false, lisans: 'CC BY-NC 4.0' }]]))).toEqual([
      'gezi g1 öneri 1: Commons lisansı uygun değil (CC BY-NC 4.0)',
    ]);
  });

  it('Commons önerisinde yazar Commons\'taki adla aynı olmalı (atıf `kapak_atif`\'e gider)', () => {
    const bilgi = (yazar) => new Map([['File:Koza Han.jpg', { var: true, kabul: true, lisans: 'CC BY-SA 4.0', yazar, kucukUrl: 'https://upload.wikimedia.org/thumb/K.jpg' }]]);
    const istek = (ek) => oneriIstekleri({ gezi: { slug: 'g1', kapak_onerileri: [commons(ek)] } });
    // Boşluk farkı uyuşmazlık sayılmaz.
    const l = istek();
    expect(commonsUyumu(l, bilgi('  Ayşe   Y. '))).toEqual([]);
    expect(l[0].indir).toBe('https://upload.wikimedia.org/thumb/K.jpg');
    // Başka ad: HATA, indirme adresi yok (yüklenmez).
    const y = istek({ yazar: 'Mehmet K.', atif: 'Foto: Mehmet K. · CC BY-SA 4.0' });
    expect(commonsUyumu(y, bilgi('Ayşe Y.'))).toEqual([
      'gezi g1 öneri 1: planda yazar "Mehmet K.", Commons\'ta "Ayşe Y."; planda yazar ve atıfı Commons\'taki adla düzelt',
    ]);
    expect(y[0].indir).toBeUndefined();
    // Commons'ta yazar yoksa atıfsız yüklenmez.
    expect(commonsUyumu(istek(), bilgi(''))).toEqual([
      "gezi g1 öneri 1: Commons'ta yazar yok (Artist, Credit ve Attribution boş); atıfsız yüklenmez",
    ]);
  });

  it('onerileriHazirla yazar uyuşmazlığını HATA olarak döndürür; Pexels etkilenmez', async () => {
    const plan = { gezi: { slug: 'g1', kapak_onerileri: [commons({ yazar: 'Başka', atif: 'Foto: Başka · CC BY-SA 4.0' }), pexels()] } };
    const commonsBilgisiFn = jest.fn(async () => new Map([['File:Koza Han.jpg', { var: true, kabul: true, lisans: 'CC BY-SA 4.0', yazar: 'Ayşe Y.', kucukUrl: 'https://upload.wikimedia.org/t.jpg' }]]));
    const { hatalar, istekler } = await onerileriHazirla(plan, { commonsBilgisiFn });
    expect(hatalar).toEqual(['gezi g1 öneri 1: planda yazar "Başka", Commons\'ta "Ayşe Y."; planda yazar ve atıfı Commons\'taki adla düzelt']);
    expect(istekler[1].indir).toContain('images.pexels.com');
    // #916 KK1: öneriler Commons'tan 1920 px standart basamağı ister (WebP adımı ≤ 1600'e indirir).
    expect(commonsBilgisiFn.mock.calls[0][1]).toEqual({ genislik: 1920, asilDosyaYedegi: true });
  });

  it("#916 KK2: indirme adresi yoksa hata iletisinde Commons'ın thumberror'ı", () => {
    const plan = { gezi: { slug: 'g1', kapak_onerileri: [commons()] } };
    const [i] = oneriIstekleri(plan);
    const bilgi = new Map([['File:Koza Han.jpg', { var: true, kabul: true, lisans: i.lisans, yazar: i.yazar, kucukUrl: null, kucukHata: 'Error creating thumbnail' }]]);
    expect(commonsUyumu([i], bilgi)).toEqual(['gezi g1 öneri 1: indirme adresi alınamadı (adres yok; Commons: Error creating thumbnail); başka dosya seç ya da sonra yeniden dene']);
  });

  describe('#916 KK5–KK6: indirme adresi teşhisi ve normalleştirme', () => {
    const plan = { gezi: { slug: 'g1', kapak_onerileri: [commons()] } };
    const uyum = (ek) => {
      const [i] = oneriIstekleri(plan);
      const bilgi = new Map([['File:Koza Han.jpg', { var: true, kabul: true, lisans: i.lisans, yazar: i.yazar, ...ek }]]);
      return { i, hatalar: commonsUyumu([i], bilgi) };
    };
    const ileti = (neden) => `gezi g1 öneri 1: indirme adresi alınamadı (${neden}); başka dosya seç ya da sonra yeniden dene`;
    const izinsiz = (neden) => `gezi g1 öneri 1: indirme adresi izinli değil (${neden}); yalnız https://upload.wikimedia.org ya da https://thumb.wikimedia.org kabul edilir, yeniden denemek düzeltmez: başka dosya seç ya da #916'ya yaz`;

    it('adres yok', () => {
      expect(uyum({ kucukUrl: null }).hatalar).toEqual([ileti('adres yok')]);
    });

    it('farklı host: reddedilir, iletide yalnız şema ve host (yol ve sorgu yok)', () => {
      const { i, hatalar } = uyum({ kucukUrl: 'https://commons.wikimedia.org/w/thumb.php?f=Gizli_Yol.jpg&w=1920', kucukKaynak: 'thumburl' });
      expect(hatalar).toEqual([izinsiz('thumburl: https://commons.wikimedia.org')]);
      expect(hatalar[0]).not.toMatch(/thumb\.php|Gizli|w=1920/);
      expect(i.indir).toBeUndefined();
      expect(uyum({ kucukUrl: 'https://kisi:sifre@ornek.com:8443/a/b.jpg', kucukKaynak: 'url' }).hatalar).toEqual([izinsiz('url: https://ornek.com:8443')]);
      expect(uyum({ kucukUrl: '/wikipedia/commons/a/ab/X.jpg', kucukKaynak: 'thumburl' }).hatalar).toEqual([izinsiz('thumburl: şema ve host yok (göreli ya da biçimsiz adres)')]);
    });

    it("protokolsüz ya da http upload.wikimedia.org: https'e çevrilip kabul edilir", () => {
      for (const kucukUrl of ['//upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/1920px-X.jpg', 'http://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/1920px-X.jpg']) {
        const { i, hatalar } = uyum({ kucukUrl, kucukKaynak: 'thumburl' });
        expect(hatalar).toEqual([]);
        expect(i.indir).toBe('https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/1920px-X.jpg');
        expect(oneriIndirmeUygun(i.indir)).toBe(true);
      }
    });

    it('izinli host listesi genişlemez: benzer adlı host reddedilir', () => {
      const ornekler = [
        ['//upload.wikimedia.org.kotu.com/a.jpg', 'thumburl: //upload.wikimedia.org.kotu.com'],
        ['http://upload.wikimedia.orgx/a.jpg', 'thumburl: http://upload.wikimedia.orgx'],
        ['ftp://upload.wikimedia.org/a.jpg', 'thumburl: ftp://upload.wikimedia.org'],
        ['https://kotu.com\\gizli/yol', 'thumburl: https://kotu.com'],
        [' //upload.wikimedia.org/a.jpg', 'thumburl: şema ve host yok (göreli ya da biçimsiz adres)'],
      ];
      for (const [kucukUrl, neden] of ornekler) {
        expect(uyum({ kucukUrl, kucukKaynak: 'thumburl' }).hatalar).toEqual([izinsiz(neden)]);
      }
    });
  });

  describe('#916 KK7–KK8: thumb.wikimedia.org da izinli (tek liste, tam eşleşme)', () => {
    const plan = { gezi: { slug: 'g1', kapak_onerileri: [commons()] } };
    const uyum = (kucukUrl) => {
      const [i] = oneriIstekleri(plan);
      const bilgi = new Map([['File:Koza Han.jpg', { var: true, kabul: true, lisans: i.lisans, yazar: i.yazar, kucukUrl, kucukKaynak: 'thumburl' }]]);
      return { i, hatalar: commonsUyumu([i], bilgi) };
    };
    const izinsiz = (neden) => `gezi g1 öneri 1: indirme adresi izinli değil (thumburl: ${neden}); yalnız https://upload.wikimedia.org ya da https://thumb.wikimedia.org kabul edilir, yeniden denemek düzeltmez: başka dosya seç ya da #916'ya yaz`;
    const thumb = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/1920px-X.jpg';

    it('thumb.wikimedia.org kabul edilir ve indirilebilir', () => {
      const { i, hatalar } = uyum(thumb);
      expect(hatalar).toEqual([]);
      expect(i.indir).toBe(thumb);
      expect(oneriIndirmeUygun(i.indir)).toBe(true);
      expect(ONERI_INDIRME_HOSTLARI).toEqual([...COMMONS_INDIRME_HOSTLARI, 'images.pexels.com']);
    });

    it("http ve protokolsüz thumb adresi https'e çevrilir", () => {
      for (const kucukUrl of ['http://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/1920px-X.jpg', '//thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/1920px-X.jpg', 'HTTP://THUMB.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/1920px-X.jpg']) {
        const { i, hatalar } = uyum(kucukUrl);
        expect(hatalar).toEqual([]);
        expect(i.indir).toBe(thumb);
      }
    });

    it('benzer görünen host reddedilir', () => {
      const ornekler = [
        ['https://thumb.wikimedia.org.evil.com/a.jpg', 'https://thumb.wikimedia.org.evil.com'],
        ['https://x.thumb.wikimedia.org/a.jpg', 'https://x.thumb.wikimedia.org'],
        ['https://thumb.wikimedia.orgx/a.jpg', 'https://thumb.wikimedia.orgx'],
        ['https://thumb-wikimedia.org/a.jpg', 'https://thumb-wikimedia.org'],
        ['https://thumb.wikimedia.org:8443/a.jpg', 'https://thumb.wikimedia.org:8443'],
        ['https://kisi@thumb.wikimedia.org/a.jpg', 'https://thumb.wikimedia.org'],
        ['ftp://thumb.wikimedia.org/a.jpg', 'ftp://thumb.wikimedia.org'],
        ['https://wikimedia.org/a.jpg', 'https://wikimedia.org'],
        ['https://thumb.wikimedia.org./a.jpg', 'https://thumb.wikimedia.org.'],
        ['https://thumb%2Ewikimedia.org/a.jpg', 'https://thumb%2ewikimedia.org'],
        ['https:\\\\thumb.wikimedia.org\\a.jpg', 'https://thumb.wikimedia.org'],
        ['https://thumb.wikimedia.org/a b.jpg', 'https://thumb.wikimedia.org'],
      ];
      for (const [kucukUrl, neden] of ornekler) {
        const { i, hatalar } = uyum(kucukUrl);
        expect(hatalar).toEqual([izinsiz(neden)]);
        expect(i.indir).toBeUndefined();
      }
    });

    it("plandaki kaynak_url genişlemez (DB kısıtı yalnız upload.wikimedia.org)", () => {
      const h = kapakOnerileriDenetle({ gezi: { slug: 'g1', kapak_onerileri: [commons({ kaynak_url: 'https://thumb.wikimedia.org/wikipedia/commons/a/ab/Koza_Han.jpg' })] } });
      expect(h.join(' ')).toMatch(/kaynak_url/);
    });
  });

  it('Pexels indirme adresi CDN boyutlandırmasıyla', () => {
    const u = new URL(pexelsIndirmeAdresi('https://images.pexels.com/photos/1/a.jpeg?w=9999'));
    expect(u.hostname).toBe('images.pexels.com');
    expect(u.searchParams.get('w')).toBe('1600');
    expect(u.searchParams.get('fit')).toBe('max');
  });
});

describe('oneriIndir', () => {
  it('yalnız iki CDN', async () => {
    expect(oneriIndirmeUygun('https://upload.wikimedia.org/a.jpg')).toBe(true);
    expect(oneriIndirmeUygun('https://images.pexels.com/photos/1/a.jpg')).toBe(true);
    expect(oneriIndirmeUygun('https://lh3.googleusercontent.com/a')).toBe(false);
    expect(oneriIndirmeUygun('http://images.pexels.com/a')).toBe(false);
    const fetchFn = jest.fn();
    await expect(oneriIndir('https://ornek.com/a.jpg', { fetchFn })).rejects.toThrow('izinli değil');
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("başlık yoksa akış 5 MB'ta kesilir", async () => {
    const parca = new Uint8Array(1024 * 1024);
    let n = 0;
    const cancel = jest.fn();
    const fetchFn = jest.fn(async () => ({
      ok: true,
      headers: { get: () => null },
      body: { getReader: () => ({ read: async () => (n++ < 10 ? { done: false, value: parca } : { done: true }), cancel }) },
    }));
    await expect(oneriIndir('https://upload.wikimedia.org/a.jpg', { fetchFn })).rejects.toThrow('5 MB');
    expect(cancel).toHaveBeenCalled();
    expect(n).toBeLessThanOrEqual(7);
  });

  it("5 MB'tan büyük dosya okunmaz; yönlendirme izlenmez", async () => {
    const cancel = jest.fn();
    const fetchFn = jest.fn(async () => ({ ok: true, headers: { get: () => String(6 * 1024 * 1024) }, body: { cancel } }));
    await expect(oneriIndir('https://images.pexels.com/photos/1/a.jpg', { fetchFn })).rejects.toThrow('5 MB');
    expect(cancel).toHaveBeenCalled();
    expect(fetchFn.mock.calls[0][1].redirect).toBe('error');
  });
});

describe('adımlar arası dosya (KK2)', () => {
  it('dosya adı yoldan; WebP denetimi (RIFF…WEBP, ≤ 5 MB)', () => {
    expect(dosyaAdi('gezi/bursa-bir-gun/0123456789abcdef01234567.webp')).toBe('gezi__bursa-bir-gun__0123456789abcdef01234567');
    const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 '), Buffer.alloc(20)]);
    expect(webpGecerli(webp)).toBe(true);
    expect(webpGecerli(Buffer.from('\xff\xd8\xff\xe0 jpeg dosyası'))).toBe(false);
    expect(webpGecerli(Buffer.concat([webp, Buffer.alloc(5 * 1024 * 1024)]))).toBe(false);
  });

  it('onerileriHazirla: Commons uyuşmazlığı hata; Pexels indirme adresi', async () => {
    const plan = { gezi: { slug: 'g1', kapak_onerileri: [commons(), pexels()] } };
    const bilgi = new Map([['File:Koza Han.jpg', { var: true, kabul: true, lisans: 'CC BY 2.0', kucukUrl: 'https://upload.wikimedia.org/t.jpg' }]]);
    const { istekler, hatalar } = await onerileriHazirla(plan, { commonsBilgisiFn: async () => bilgi });
    expect(hatalar).toEqual(["gezi g1 öneri 1: planda CC BY-SA 4.0, Commons'ta CC BY 2.0; planı düzelt"]);
    expect(istekler[1].indir).toMatch(/^https:\/\/images\.pexels\.com\/photos\/123456\//);
    const dustu = await onerileriHazirla(plan, { commonsBilgisiFn: async () => { throw new Error('ağ'); } });
    expect(dustu.hatalar).toEqual(['öneri lisansı okunamadı (ağ)']);
  });
});
