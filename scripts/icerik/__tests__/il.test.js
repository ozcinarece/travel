// #401 KK1/KK3: il önerileri doğrulayıcısı ve yükleme verisi.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import {
  googleKonumlariAyikla,
  IL_KATEGORILERI,
  ilDenetle,
  ilGoogleIdleri,
  ilOnDenetimHatasi,
  ilOnDenetimSql,
  ilOsmIdleri,
  ilYuklemeVerisi,
  kategoriDagilimi,
} from '../il.mjs';

const KAT = ['doga', 'yemek', 'tarih', 'muze', 'carsi', 'manzara', 'aktivite'];
function liste(n = 21) {
  return {
    il: 'Deneme',
    slug: 'deneme',
    guncelleme: '2026-11-19',
    oneriler: Array.from({ length: n }, (_, i) => ({
      sira: i + 1,
      ad: `Yer ${i + 1}`,
      kategori: KAT[i % KAT.length],
      amaclar: ['doga'],
      ilce: 'Merkez',
      merkeze_km: i,
      neden: 'Kısa bir neden',
      ...(i === 0 ? { osm: 'node/1' } : {}),
      place_id: i === 1 ? 'ChIJ_test_1' : null,
    })),
  };
}

describe('ilDenetle', () => {
  it('geçerli listeyi kabul eder, OSM\'siz yerleri tek uyarıda sayar (#974: place_id\'liler Google\'dan)', () => {
    const { hatalar, uyarilar } = ilDenetle(liste(), { dosyaSlug: 'deneme' });
    expect(hatalar).toEqual([]);
    expect(uyarilar).toEqual(["20 yerde OSM kimliği yok; 1 yerin konumu Google'dan alınır (30 gün), 19 yer konumsuz kalır"]);
  });

  it('20–50 yer sınırı', () => {
    expect(ilDenetle(liste(19)).hatalar).toContain('oneriler: 20–50 yer olmalı (19)');
    expect(ilDenetle(liste(51)).hatalar).toContain('oneriler: 20–50 yer olmalı (51)');
  });

  it('kategori zorunlu, listede olmalı; bulunan kategoride en az 3 yer', () => {
    const v = liste();
    v.oneriler[0].kategori = 'gece';
    v.oneriler[1].kategori = 'tatli_kahve';
    const { hatalar } = ilDenetle(v);
    expect(hatalar).toContain(`oneriler[0].kategori: ${IL_KATEGORILERI.join(', ')} değerlerinden biri`);
    expect(hatalar).toContain('kategori tatli_kahve: en az 3 yer (1)');
  });

  it('#504: yemek kategorisinde 2 yer yeter, 1 yer hata', () => {
    const iki = liste();
    iki.oneriler[15].kategori = 'doga'; // yemek: 1, 8 → 2 yer
    expect(ilDenetle(iki).hatalar).toEqual([]);
    const bir = liste();
    bir.oneriler[8].kategori = 'doga';
    bir.oneriler[15].kategori = 'doga'; // yemek: yalnız 1
    expect(ilDenetle(bir).hatalar).toContain('kategori yemek: en az 2 yer (1)');
  });

  it('#1108: muze kategorisinde 1 yer yeter; öbür kategorilerin eşiği değişmez', () => {
    const tekMuze = liste();
    tekMuze.oneriler[10].kategori = 'doga';
    tekMuze.oneriler[17].kategori = 'doga'; // muze: yalnız 3 → 1 yer
    expect(tekMuze.oneriler.filter((o) => o.kategori === 'muze')).toHaveLength(1);
    expect(ilDenetle(tekMuze).hatalar).toEqual([]);

    const ikiTatli = liste(28); // her kategori 4 yer
    ikiTatli.oneriler[0].kategori = 'tatli_kahve'; // doga 3
    ikiTatli.oneriler[1].kategori = 'tatli_kahve'; // yemek 3; tatli_kahve 2
    expect(ilDenetle(ikiTatli).hatalar).toEqual(['kategori tatli_kahve: en az 3 yer (2)']);
  });

  it('sira tekil ve 1\'den ardışık', () => {
    const v = liste();
    v.oneriler[3].sira = 3;
    expect(ilDenetle(v).hatalar).toContain('sira: tekil olmalı');
    const w = liste();
    w.oneriler[20].sira = 25;
    expect(ilDenetle(w).hatalar).toContain('sira: 1’den başlayıp boşluksuz ardışık olmalı');
  });

  it('neden zorunlu ve en çok 90 karakter', () => {
    const v = liste();
    v.oneriler[2].neden = 'a'.repeat(91);
    v.oneriler[4].neden = ' ';
    const { hatalar } = ilDenetle(v);
    expect(hatalar).toContain('oneriler[2].neden: en çok 90 karakter (91)');
    expect(hatalar).toContain('oneriler[4].neden: zorunlu');
  });

  it('Google alanı ve bilinmeyen alan reddedilir', () => {
    const v = liste();
    Object.assign(v.oneriler[0], { lat: 40, puan: 4.5 });
    v.oneriler[1].foo = 1;
    const { hatalar } = ilDenetle(v);
    expect(hatalar).toContain('oneriler[0].lat: il dosyasında Google verisi olmaz');
    expect(hatalar).toContain('oneriler[0].puan: il dosyasında Google verisi olmaz');
    expect(hatalar).toContain('oneriler[1].foo: bilinmeyen alan');
  });

  it('amaç, OSM kimliği ve dosya adı denetlenir', () => {
    const v = liste();
    v.oneriler[0].amaclar = ['deniz'];
    v.oneriler[1].osm = 'yol/5';
    const { hatalar } = ilDenetle(v, { dosyaSlug: 'baska' });
    expect(hatalar.some((h) => h.startsWith('oneriler[0].amaclar:'))).toBe(true);
    expect(hatalar).toContain('oneriler[1].osm: node/…, way/… ya da relation/…');
    expect(hatalar).toContain('slug: dosya adıyla aynı olmalı');
  });

  it('#1442: gorunur yalnız true/false', () => {
    const v = liste();
    v.oneriler[0].gorunur = false;
    v.oneriler[1].gorunur = 'hayir';
    const { hatalar } = ilDenetle(v);
    expect(hatalar).toContain('oneriler[1].gorunur: true ya da false');
    expect(hatalar.some((h) => h.startsWith('oneriler[0].'))).toBe(false);
  });

  it('repodaki il dosyaları kurallara uyar', () => {
    const klasor = path.join(__dirname, '../../../icerik/iller');
    for (const ad of readdirSync(klasor).filter((d) => d.endsWith('.json'))) {
      const veri = JSON.parse(readFileSync(path.join(klasor, ad), 'utf8'));
      expect({ ad, hatalar: ilDenetle(veri, { dosyaSlug: ad.replace(/\.json$/, '') }).hatalar }).toEqual({ ad, hatalar: [] });
    }
  });
});

describe('ilYuklemeVerisi', () => {
  it('#1442: gorunur:false satır girdiye konmaz; gorunur:true ve alansız satır kalır', () => {
    const v = liste();
    v.oneriler[0].gorunur = false;
    v.oneriler[1].gorunur = true;
    const r = ilYuklemeVerisi(v);
    expect(r.oneriler.map((o) => o.sira)).toEqual(v.oneriler.slice(1).map((o) => o.sira));
    expect(r.oneriler.every((o) => !('gorunur' in o))).toBe(true);
  });

  it('#1442: Bolu dosyasında o37 (Mudurnu Demirciler Caddesi) gizli, girdiye konmaz; o4 görünür ve place_id\'si duruyor', () => {
    const bolu = JSON.parse(readFileSync(path.join(__dirname, '../../../icerik/iller/bolu.json'), 'utf8'));
    const o = (n) => bolu.oneriler.find((y) => y.sira === n);
    expect(o(37)).toMatchObject({ gorunur: false, place_id: null });
    expect(o(37).osm).toBeUndefined();
    expect(o(4).gorunur).toBeUndefined();
    expect(o(4).place_id).toBeTruthy();
    expect(bolu.oneriler.filter((y) => y.gorunur === false).map((y) => y.sira)).toEqual([37]);
    const siralar = ilYuklemeVerisi(bolu).oneriler.map((y) => y.sira);
    expect(siralar).not.toContain(37);
    expect(siralar).toHaveLength(bolu.oneriler.length - 1);
  });

  it('konum yalnız OSM\'den; place_id ve boş alanlar korunur', () => {
    const v = liste();
    const r = ilYuklemeVerisi(v, new Map([['node/1', { lat: 40.1, lng: 31.2 }]]));
    expect(r.slug).toBe('deneme');
    expect(r.oneriler[0]).toMatchObject({ sira: 1, osm: 'node/1', lat: 40.1, lng: 31.2 });
    expect(r.oneriler[1]).toMatchObject({ place_id: 'ChIJ_test_1', osm: null });
    expect(r.oneriler[1]).not.toHaveProperty('lat');
    expect(ilOsmIdleri(v)).toEqual(['node/1']);
  });

  it('#974 KK1: OSM\'siz ve place_id\'li satır Google konumunu google_30g olarak alır; OSM\'li satır Google\'a gitmez', () => {
    const v = liste();
    v.oneriler[2].place_id = 'ChIJ_google_3';
    v.oneriler[0].place_id = 'ChIJ_osmlu_1'; // OSM'li: OSM konumu bulunamasa da Google'a gitmez
    v.oneriler[3].place_id = 'kisa'; // biçim dışı id Google'a gönderilmez (Edge Function isteği bütünüyle reddederdi)
    expect(ilGoogleIdleri(v)).toEqual(['ChIJ_test_1', 'ChIJ_google_3']);
    const r = ilYuklemeVerisi(
      v,
      new Map(),
      new Map([
        ['ChIJ_test_1', { lat: 40.7, lng: 31.6 }],
        ['ChIJ_osmlu_1', { lat: 1, lng: 1 }],
      ]),
    );
    expect(r.oneriler[1]).toMatchObject({ place_id: 'ChIJ_test_1', osm: null, lat: 40.7, lng: 31.6, konum_kaynagi: 'google_30g' });
    expect(r.oneriler[0]).toMatchObject({ osm: 'node/1' });
    expect(r.oneriler[0]).not.toHaveProperty('lat');
    expect(r.oneriler[2]).not.toHaveProperty('lat'); // Google cevabında yok → konumsuz
    for (const o of r.oneriler) {
      for (const k of ['puan', 'rating', 'saatler', 'openingHours', 'displayName', 'google_ad']) expect(o).not.toHaveProperty(k);
    }
  });

  it('#974: OSM konumu varsa kaynak osm', () => {
    const r = ilYuklemeVerisi(liste(), new Map([['node/1', { lat: 40.1, lng: 31.2 }]]), new Map([['ChIJ_test_1', { lat: 1, lng: 2 }]]));
    expect(r.oneriler[0]).toMatchObject({ lat: 40.1, lng: 31.2, konum_kaynagi: 'osm' });
  });

  it('#974: Google cevabı ayıklanır; istenmeyen id, hata ve bozuk koordinat alınmaz, eksikler hata sayılır', () => {
    const istenen = ['ChIJ_aaaaaaaa', 'ChIJ_bbbbbbbb', 'ChIJ_cccccccc', 'ChIJ_dddddddd'];
    const { konumlar, hata } = googleKonumlariAyikla(
      {
        islem: 'konum',
        yerler: [
          { place_id: 'ChIJ_aaaaaaaa', lat: 40.5, lng: 31.5 },
          { place_id: 'ChIJ_bbbbbbbb', hata: 404 },
          { place_id: 'ChIJ_cccccccc', lat: 95, lng: 31 },
          { place_id: 'ChIJ_istenmedi', lat: 1, lng: 1 },
        ],
      },
      istenen,
    );
    expect([...konumlar.entries()]).toEqual([['ChIJ_aaaaaaaa', { lat: 40.5, lng: 31.5 }]]);
    expect(hata).toBe(3);
    expect(googleKonumlariAyikla(null, istenen).hata).toBe(4);
  });

  it('#974 inceleme 5: uyarıdaki Google sayısı ilGoogleIdleri ile aynı biçim kuralını kullanır', () => {
    const v = liste();
    v.oneriler[3].place_id = 'kisa';
    expect(ilDenetle(v).uyarilar).toEqual(["20 yerde OSM kimliği yok; 1 yerin konumu Google'dan alınır (30 gün), 19 yer konumsuz kalır"]);
  });

  it('#974 inceleme 2, 4: yayındaki liste ve eski şema Google\'dan önce durur; ileti yalnız slug ve sayı', () => {
    expect(ilOnDenetimSql('bolu')).toContain("il_slug = 'bolu'");
    expect(() => ilOnDenetimSql("x'; drop")).toThrow();
    expect(ilOnDenetimHatasi({ yayinda: true, kaynak: true }, 'bolu', 26)).toBe("il listesi yayında (bolu); yüklenmez, Google'a gidilmedi (26 istek atılmadı)");
    expect(ilOnDenetimHatasi({ yayinda: false, kaynak: false }, 'bolu', 26)).toMatch(/migration'ı yok.*26 istek atılmadı/);
    expect(ilOnDenetimHatasi({ yayinda: null, kaynak: true }, 'bolu', 26)).toBeNull(); // yeni liste
    expect(ilOnDenetimHatasi({ yayinda: false, kaynak: true }, 'bolu', 26)).toBeNull();
    expect(ilOnDenetimHatasi(undefined, 'bolu', 1)).not.toBeNull();
    // #1442 KK3a: kuru çalıştırmada yayındaki liste durdurulmaz (yalnız kimlik denetimi); migration denetimi kalır.
    expect(ilOnDenetimHatasi({ yayinda: true, kaynak: true }, 'bolu', 21, { kuru: true })).toBeNull();
    expect(ilOnDenetimHatasi({ yayinda: true, kaynak: true }, 'bolu', 21, { kuru: false })).toMatch(/yayında/);
    expect(ilOnDenetimHatasi({ yayinda: true, kaynak: false }, 'bolu', 21, { kuru: true })).toMatch(/migration'ı yok/);
  });

  it('kategori dağılımı kategori sırasıyla', () => {
    expect(kategoriDagilimi(liste(7))).toBe('doga 1 · yemek 1 · muze 1 · tarih 1 · carsi 1 · aktivite 1 · manzara 1');
  });
});
