// #1574 B2d: "Yeni aday ara" kuyruğu — kuyruk satırlarından il listesi, kuyruk dosyası denetimi, hat sonucundan istek sonucu.
import { istekSonuclari, KUYRUK_EN_COK, kuyrukDenetle, kuyrukDurumu, kuyrukIlleri, secim, yazimVerisi } from '../yerFoto.mjs';

const satir = (o) => ({
  istek_id: `i${o.sira}`,
  il_slug: 'bitlis',
  il: 'Bitlis',
  sira: 1,
  ad: 'Nemrut Krater Gölü',
  osm: 'way/1',
  kategori: 'doga',
  fotolu: false,
  bekleyen: 0,
  bilinen: [],
  ...o,
});

describe('kuyrukIlleri', () => {
  it('il başına gruplar, adı kırpar; Google alanı ya da durum taşımaz', () => {
    const iller = kuyrukIlleri([satir({ sira: 1 }), satir({ sira: 7, ad: ' Küçük cami ', osm: null }), satir({ sira: 2, il_slug: 'van', il: 'Van' })]);
    expect(iller).toEqual([
      {
        il_slug: 'bitlis',
        il: 'Bitlis',
        yerler: [
          { sira: 1, ad: 'Nemrut Krater Gölü', osm: 'way/1' },
          { sira: 7, ad: 'Küçük cami', osm: null },
        ],
      },
      {
        il_slug: 'van',
        il: 'Van',
        yerler: [{ sira: 2, ad: 'Nemrut Krater Gölü', osm: 'way/1' }],
      },
    ]);
  });
  it('bozuk satırı atlar ve en çok 20 yer alır', () => {
    expect(kuyrukIlleri([satir({ il_slug: '../x' }), satir({ ad: ' ' }), satir({ sira: '1' }), null])).toEqual([]);
    const cok = Array.from({ length: 25 }, (_, i) => satir({ sira: i + 1 }));
    expect(kuyrukIlleri(cok)[0].yerler).toHaveLength(KUYRUK_EN_COK);
    expect(kuyrukIlleri(null)).toEqual([]);
  });
});

describe('kuyrukDenetle', () => {
  it('geçerli dosyayı kabul eder', () => {
    expect(kuyrukDenetle({ iller: kuyrukIlleri([satir({ sira: 1 })]) })).toBeNull();
    expect(kuyrukDenetle({ iller: [] })).toBeNull();
  });
  it('bozuk dosyayı reddeder', () => {
    expect(kuyrukDenetle(null)).toMatch(/bozuk/);
    expect(kuyrukDenetle({ iller: [{ il_slug: 'A B', il: 'x', yerler: [] }] })).toMatch(/il/);
    expect(
      kuyrukDenetle({
        iller: [
          {
            il_slug: 'bitlis',
            il: 'Bitlis',
            yerler: [{ sira: 1, ad: 'x', osm: 5 }],
          },
        ],
      }),
    ).toMatch(/yer/);
    const cok = Array.from({ length: 21 }, (_, i) => ({
      sira: i + 1,
      ad: 'x',
      osm: null,
    }));
    expect(
      kuyrukDenetle({
        iller: [{ il_slug: 'bitlis', il: 'Bitlis', yerler: cok }],
      }),
    ).toMatch(/20/);
  });
});

it('kuyrukDurumu: secim girdisi yalnız durum alanlarını taşır', () => {
  expect(kuyrukDurumu([satir({ sira: 1, bekleyen: 2, bilinen: ['u'] })])).toEqual([
    {
      osm: 'way/1',
      ad: 'Nemrut Krater Gölü',
      kategori: 'doga',
      fotolu: false,
      bekleyen: 2,
      bilinen: ['u'],
    },
  ]);
});

describe('istekSonuclari', () => {
  const satirlar = [satir({ sira: 1 }), satir({ sira: 2, ad: 'B' }), satir({ sira: 3, ad: 'C' }), satir({ sira: 4, ad: 'D' }), satir({ sira: 5, ad: 'E' })];
  const secilen = [
    { sira: 1, ad: 'Nemrut Krater Gölü', durum: 'secildi', oneriler: [{}, {}] },
    { sira: 2, ad: 'B', durum: 'aday-yok', oneriler: [] },
    { sira: 3, ad: 'C', durum: 'secildi', oneriler: [], kovaHatasi: true },
    { sira: 4, ad: 'D', durum: 'bekliyor', oneriler: [] },
  ];
  it('aday yazılan bitti(n), adayı çıkmayan bitti(0), kovaya konamayan ve listede olmayan hata', () => {
    expect(istekSonuclari(satirlar, new Map([['bitlis', secilen]]))).toEqual([
      { istek_id: 'i1', durum: 'bitti', aday_sayisi: 2 },
      { istek_id: 'i2', durum: 'bitti', aday_sayisi: 0 },
      { istek_id: 'i3', durum: 'hata', hata: 'kova' },
      { istek_id: 'i4', durum: 'bitti', aday_sayisi: 0 },
      { istek_id: 'i5', durum: 'hata', hata: 'arama' },
    ]);
  });
  it('ilin araması düştüyse o ilin bütün istekleri hata', () => {
    expect(istekSonuclari(satirlar.slice(0, 2), new Map([['bitlis', secilen]]), new Map([['bitlis', 'arama']])).map((x) => x.hata)).toEqual(['arama', 'arama']);
  });
  it('eşleşmeyen yer hata (eslesmedi)', () => {
    expect(
      istekSonuclari(
        [satir({ sira: 1 })],
        new Map([
          [
            'bitlis',
            [
              {
                sira: 1,
                ad: 'Nemrut Krater Gölü',
                durum: 'eslesmedi',
                oneriler: [],
              },
            ],
          ],
        ]),
      ),
    ).toEqual([{ istek_id: 'i1', durum: 'hata', hata: 'eslesmedi' }]);
  });
});

describe("yer kimliği (aynı ad ya da OSM'li iki yer)", () => {
  const U1 = '15740000-0000-4000-8000-0000000000d1';
  const U2 = '15740000-0000-4000-8000-0000000000d5';
  it('kuyrukIlleri kimliği taşır; bozuk kimlik düşer; denetim bozuk kimliği reddeder', () => {
    expect(kuyrukIlleri([satir({ sira: 5, oneri_id: U2 })])[0].yerler[0]).toEqual({
      sira: 5,
      ad: 'Nemrut Krater Gölü',
      osm: 'way/1',
      oneri_id: U2,
    });
    expect(kuyrukIlleri([satir({ sira: 5, oneri_id: 'x' })])[0].yerler[0]).not.toHaveProperty('oneri_id');
    expect(
      kuyrukDenetle({
        iller: [
          {
            il_slug: 'bitlis',
            il: 'Bitlis',
            yerler: [{ sira: 1, ad: 'x', osm: null, oneri_id: 'x' }],
          },
        ],
      }),
    ).toMatch(/yer/);
  });
  it('secim durumu kimlikle bulur; yazım ve sonuç kimliği taşır', () => {
    const durum = kuyrukDurumu([satir({ sira: 1, oneri_id: U1, bekleyen: 2 }), satir({ sira: 5, oneri_id: U2 })]);
    const aday = {
      kaynak: 'commons',
      kaynak_url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/G.jpg',
      sayfa_url: 's',
      lisans: 'CC0',
      yazar: 'y',
      atif: 'a',
    };
    const [y] = secim(
      'bitlis',
      [
        {
          sira: 5,
          ad: 'Nemrut Krater Gölü',
          osm: 'way/1',
          oneri_id: U2,
          adaylar: [aday],
        },
      ],
      durum,
    );
    expect(y).toMatchObject({ durum: 'secildi', oneri_id: U2 });
    expect(yazimVerisi('bitlis', [y]).yerler[0].oneri_id).toBe(U2);
    expect(istekSonuclari([satir({ sira: 5, oneri_id: U2, istek_id: 'i5' })], new Map([['bitlis', [y]]]))).toEqual([
      { istek_id: 'i5', durum: 'bitti', aday_sayisi: 1 },
    ]);
  });
  it('il dosyası yolunda (kimliksiz) davranış aynı', () => {
    const [y] = secim(
      'bitlis',
      [{ sira: 1, ad: 'Nemrut Krater Gölü', osm: 'way/1', adaylar: [] }],
      [{ osm: 'way/1', ad: 'x', fotolu: false, bekleyen: 0, bilinen: [] }],
    );
    expect(y).not.toHaveProperty('oneri_id');
    expect(y.durum).toBe('aday-yok');
  });
});
