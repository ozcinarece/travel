// #1331 KK3, KK5: yeniden il yüklemesinde yetim kova dosyaları; bozuk yazar alanı yalnız o adayı atlatır.
import { yazarBul, yazarTemizle } from '../kapak.mjs';
import { adayBilgisi, adayDegerlendir, ilKovaDosyalariSql, yetimYollari } from '../yerFoto.mjs';

const sayfa = (ad, artist) => ({
  title: `File:${ad}.jpg`,
  categories: [],
  imageinfo: [
    {
      mime: 'image/jpeg',
      width: 4000,
      height: 3000,
      timestamp: '2020-05-01T10:00:00Z',
      url: `https://upload.wikimedia.org/wikipedia/commons/a/ab/${ad}.jpg`,
      descriptionurl: `https://commons.wikimedia.org/wiki/File:${ad}.jpg`,
      thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${ad}.jpg/1280px-${ad}.jpg`,
      extmetadata: {
        LicenseShortName: { value: 'CC BY-SA 4.0' },
        License: { value: 'cc-by-sa-4.0' },
        Artist: { value: artist },
        Credit: { value: 'Başka Kişi' },
      },
    },
  ],
});

describe('KK5: geçersiz HTML varlığı', () => {
  it('Unicode dışı, vekil ve NUL kod noktası hata atar; geçerli olanlar çözülür', () => {
    expect(yazarTemizle('Ay&#351;e &#x015F;')).toBe('Ayşe ş');
    for (const v of ['&#x110000;', '&#99999999999;', '&#xD800;', '&#0;']) expect(() => yazarTemizle(`Ali ${v}`)).toThrow();
  });

  it('yazarBul bozuk alanda boş döner, yedek alana (Credit) geçmez', () => {
    expect(yazarBul({ Artist: { value: 'Ali &#x110000;' }, Credit: { value: 'Başka Kişi' } })).toBe('');
    expect(yazarBul({ Artist: { value: '' }, Credit: { value: 'Başka Kişi' } })).toBe('Başka Kişi');
  });

  it('bozuk aday atlanır, aynı paketteki diğer adaylar gelir', async () => {
    expect(adayDegerlendir(sayfa('Bozuk', 'Ali &#x110000;'))).toBeNull();
    const fetchFn = async () => ({ ok: true, json: async () => ({ query: { pages: [sayfa('Bozuk', 'Ali &#x110000;'), sayfa('Iyi', 'Ayşe Y.')] } }) });
    const bilgi = await adayBilgisi(['File:Bozuk.jpg', 'File:Iyi.jpg'], { fetchFn, bekle: async () => {} });
    expect([...bilgi.keys()]).toEqual(['File:Iyi.jpg']);
    expect(bilgi.get('File:Iyi.jpg').yazar).toBe('Ayşe Y.');
  });
});

describe('KK3: yeniden il yüklemesinde yetim dosyalar', () => {
  it('yalnız yer fotoğrafı desenindeki onaylı kopyalar ve adaylar; tekrar yok', () => {
    const r = yetimYollari({
      foto: [
        'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/kapak/oneri/yer/bolu/0123456789abcdef01234567.webp',
        'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/kapak/oneri/yer/bolu/0123456789abcdef01234567.webp',
        'https://xwqeobelyeuzoxyuvauw.supabase.co/storage/v1/object/public/icerik/geziler/kapak.webp',
        null,
      ],
      aday: ['yer/bolu/89abcdef0123456789abcdef.webp', 'gezi/bolu/89abcdef0123456789abcdef.webp', '../x', 5],
    });
    expect(r).toEqual({ icerik: ['kapak/oneri/yer/bolu/0123456789abcdef01234567.webp'], aday: ['yer/bolu/89abcdef0123456789abcdef.webp'] });
    expect(yetimYollari(null)).toEqual({ icerik: [], aday: [] });
  });

  it('sorgu yalnız geçerli slug ile kurulur', () => {
    expect(ilKovaDosyalariSql('bolu')).toContain("o.il_slug = 'bolu'");
    expect(() => ilKovaDosyalariSql("bolu'; select 1; --")).toThrow();
  });
});
