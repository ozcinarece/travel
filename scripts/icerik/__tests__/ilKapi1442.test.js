// #1442 KK-ek1 · KK3a: `il` adımının kapı bölümü (`ilKimlikAdimi`) davranışla sınanır; bağımlılıklar (ön denetim, Google,
// log) sahtedir. Kapılar: (1) kimlik denetimi kuru çalıştırmada da yapılır, (2) şüpheli satır varsa liste yüklenmez (kuru ve
// gerçekte aynı), (3) yayındaki liste: kuru=true yalnız kimlik denetimi, kuru=false Google'dan önce reddedilir.
import { IL_KIMLIK_M, IlKapiHatasi, ilDenetle, ilKimlikAdimi, ilKimlikDenetle, ilKimlikKapisi, ilKonumIdleri, ilYazimAdimi } from '../il.mjs';

const METRE_DERECE = (6371000 * Math.PI) / 180;
const OSM = { lat: 40.7356123, lng: 31.6061456 };
const kuzey = (p, m) => ({ lat: p.lat + m / METRE_DERECE, lng: p.lng });

const veri = {
  il: 'Deneme',
  slug: 'deneme',
  oneriler: [
    { sira: 1, ad: 'Eski Çarşı', kategori: 'carsi', osm: 'node/1', place_id: 'ChIJ_kimlik_1' },
    { sira: 2, ad: 'Uzak Bina', kategori: 'muze', osm: 'node/2', place_id: 'ChIJ_kimlik_2' },
    { sira: 3, ad: 'OSMsiz Lokanta', kategori: 'yemek', place_id: 'ChIJ_osmsuz_3' },
  ],
};
const osmKonumlari = () =>
  new Map([
    ['node/1', OSM],
    ['node/2', OSM],
  ]);

/** Sahte bağımlılıklar: Google `konum` cevabı verilen haritadan; çağrılar ve loglar kaydedilir. */
function sahte({ yayinda = false, kaynak = true, google = {} } = {}) {
  const cagrilar = [];
  const loglar = [];
  return {
    cagrilar,
    loglar,
    onDenetimOku: async () => ({ yayinda, kaynak }),
    googleFn: async (govde) => {
      cagrilar.push(govde);
      return { yerler: govde.idler.filter((id) => google[id]).map((id) => ({ place_id: id, ...google[id] })) };
    },
    bildir: (tur, baslik, satirlar) => loglar.push({ tur, baslik, satirlar }),
  };
}
const sorulan = (d) => d.cagrilar.flatMap((c) => c.idler);
const temiz = { ChIJ_kimlik_1: kuzey(OSM, 10), ChIJ_kimlik_2: kuzey(OSM, IL_KIMLIK_M - 1), ChIJ_osmsuz_3: kuzey(OSM, 5000) };
const supheli = { ...temiz, ChIJ_kimlik_2: kuzey(OSM, 395) };
const calistir = (d, kuru) => ilKimlikAdimi({ veri, osmKonumlari: osmKonumlari(), kuru, onDenetimOku: d.onDenetimOku, googleFn: d.googleFn, bildir: d.bildir });

describe('#1442 KK-ek1 kapı 1: kimlik denetimi kuru çalıştırmada da yapılır', () => {
  it('kuru=true: OSM\'li satırların id\'leri Google\'a sorulur, OSM\'siz satırınki sorulmaz; hiçbir konum yazılmaz', async () => {
    const d = sahte({ google: temiz });
    const r = await calistir(d, true);
    expect(sorulan(d)).toEqual(['ChIJ_kimlik_1', 'ChIJ_kimlik_2']);
    expect(r.kimlik.denetlenen).toBe(2);
    expect(r.googleKonumlari.size).toBe(0);
    expect(r.yalnizKimlik).toBe(false);
  });

  it('kuru=false: OSM\'siz satırın konumu da sorulur ve yazılacak konumlara girer', async () => {
    const d = sahte({ google: temiz });
    const r = await calistir(d, false);
    expect(sorulan(d)).toEqual(['ChIJ_kimlik_1', 'ChIJ_kimlik_2', 'ChIJ_osmsuz_3']);
    expect([...r.googleKonumlari.keys()]).toEqual(['ChIJ_osmsuz_3']);
    expect(r.kimlik.denetlenen).toBe(2);
  });

  it('ilKonumIdleri: tekrarsız; kuru\'da OSM\'siz id yok', () => {
    expect(ilKonumIdleri({ kimlikIdler: ['a', 'b', 'a'], googleIdler: ['c'], kuru: false })).toEqual(['a', 'b', 'c']);
    expect(ilKonumIdleri({ kimlikIdler: ['a', 'b'], googleIdler: ['c'], kuru: true })).toEqual(['a', 'b']);
  });
});

describe('#1442 KK-ek1 kapı 2: şüpheli satır varsa liste yüklenmez', () => {
  it.each([true, false])('kuru=%s: Google konumu ~395 m uzak satır listeyi durdurur; logda yalnız kod, place_id, ~metre', async (kuru) => {
    const d = sahte({ google: supheli });
    await expect(calistir(d, kuru)).rejects.toThrow(IlKapiHatasi);
    const hata = d.loglar.find((l) => l.tur === 'error');
    expect(hata.satirlar).toEqual([`o2: kimlik şüpheli, Google konumu OSM'den ~400 m uzak (en çok ${IL_KIMLIK_M} m; ChIJ_kimlik_2)`]);
  });

  it('eşik: 149 m geçer, 151 m düşer', async () => {
    await expect(calistir(sahte({ google: { ...temiz, ChIJ_kimlik_2: kuzey(OSM, 149) } }), true)).resolves.toBeDefined();
    await expect(calistir(sahte({ google: { ...temiz, ChIJ_kimlik_2: kuzey(OSM, 151) } }), true)).rejects.toThrow(/Kuru denetim: 1 şüpheli satır/);
  });

  it('durma iletisinde ad, place_id ve koordinat yok', async () => {
    const e = await calistir(sahte({ google: supheli }), false).catch((x) => x);
    expect(e).toBeInstanceOf(IlKapiHatasi);
    expect(e.message).toEqual(expect.stringContaining('yüklenmedi'));
    expect(e.message).not.toMatch(/Uzak Bina|ChIJ_|\d+[.,]\d{3,}/);
  });

  it('Google konumu gelmeyen satır uyarıdır, kapıyı kapatmaz', async () => {
    const d = sahte({ google: { ChIJ_kimlik_1: kuzey(OSM, 10) } });
    const r = await calistir(d, false);
    expect(r.kimlik.denetlenen).toBe(1);
    expect(r.kimlikUyarilari).toEqual(['o2: Google konumu gelmedi; kimlik denetlenmedi (ChIJ_kimlik_2)']);
    expect(r.googleHata).toBe(1); // OSM'siz satırın konumu da gelmedi
  });

  it('ilKimlikKapisi: şüphesiz sonuç null', () => {
    expect(ilKimlikKapisi(ilKimlikDenetle(veri, osmKonumlari(), new Map()))).toBeNull();
  });

  it('loglarda ad ve koordinat yok (ad içeren satırlar süzülür)', async () => {
    const d = sahte({ google: supheli });
    await calistir(d, true).catch(() => {});
    const metin = JSON.stringify(d.loglar);
    expect(metin).not.toMatch(/Eski Çarşı|Uzak Bina|OSMsiz Lokanta|\d+[.,]\d{3,}/);
  });
});

describe('#1442 KK3a: yayındaki liste', () => {
  it('kuru=true: yalnız kimlik denetimi çalışır (Google\'a kimlik id\'leri gider, yazılacak konum yok)', async () => {
    const d = sahte({ yayinda: true, google: temiz });
    const r = await calistir(d, true);
    expect(r.yalnizKimlik).toBe(true);
    expect(sorulan(d)).toEqual(['ChIJ_kimlik_1', 'ChIJ_kimlik_2']);
    expect(r.kimlik.denetlenen).toBe(2);
    expect(r.googleKonumlari.size).toBe(0);
  });

  it('kuru=true: şüpheli satır yayındaki listede de raporlanır', async () => {
    const d = sahte({ yayinda: true, google: supheli });
    await expect(calistir(d, true)).rejects.toThrow(/Kuru denetim: 1 şüpheli satır/);
    expect(d.loglar.find((l) => l.tur === 'error').satirlar[0]).toMatch(/^o2: .*~400 m/);
  });

  it('kuru=false: bugünkü gibi Google\'dan önce reddedilir', async () => {
    const d = sahte({ yayinda: true, google: temiz });
    await expect(calistir(d, false)).rejects.toThrow("il listesi yayında (deneme); yüklenmez, Google'a gidilmedi (3 istek atılmadı)");
    expect(d.cagrilar).toHaveLength(0);
  });

  it('#974 migration\'ı yoksa kuru dahil Google\'a gidilmez', async () => {
    const d = sahte({ kaynak: false, google: temiz });
    await expect(calistir(d, true)).rejects.toThrow(/migration'ı yok/);
    expect(d.cagrilar).toHaveLength(0);
  });
});

describe('#1460 inceleme 2: yazım kapısı (ilYazimAdimi)', () => {
  const yazanSahte = () => {
    const cagri = { n: 0 };
    return { cagri, yukle: async () => ((cagri.n += 1), { r: { slug: 'deneme' } }) };
  };

  it('yayındaki liste, kuru: kimlik denetiminden sonra yazan çağrı HİÇ yapılmaz', async () => {
    const d = sahte({ yayinda: true, google: temiz });
    const adim = await calistir(d, true);
    const y = yazanSahte();
    const r = await ilYazimAdimi({ adim, slug: veri.slug, kimlikSatiri: 'kimlik: 2 yer denetlendi', yukle: y.yukle, bildir: d.bildir });
    expect(y.cagri.n).toBe(0);
    expect(r.yazildi).toBe(false);
    expect(r.satir[0]).toBe('KURU (yalnız kimlik): il listesi yayında · il deneme · hiçbir şey yazılmadı');
    expect(r.satir[2]).toBe('Google: 2 istek (Essentials, yalnız konum; kimlik denetimi)');
    expect(d.loglar.find((l) => l.tur === 'notice').baslik).toBe('Kuru kimlik denetimi · deneme');
  });

  it.each([true, false])('taslak liste, kuru=%s: yazan çağrı bir kez yapılır', async (kuru) => {
    const d = sahte({ google: temiz });
    const adim = await calistir(d, kuru);
    const y = yazanSahte();
    const r = await ilYazimAdimi({ adim, slug: veri.slug, kimlikSatiri: '', yukle: y.yukle });
    expect(y.cagri.n).toBe(1);
    expect(r).toEqual({ yazildi: true, sonuc: { r: { slug: 'deneme' } } });
  });
});

describe('#1460 inceleme 3: iletiler olanı söyler', () => {
  it('kuru: şüpheli satır iletisi "Kuru denetim: N şüpheli satır, yazım yok"', async () => {
    await expect(calistir(sahte({ google: supheli }), true)).rejects.toThrow(new IlKapiHatasi('Kuru denetim: 1 şüpheli satır, yazım yok'));
    await expect(calistir(sahte({ yayinda: true, google: supheli }), true)).rejects.toThrow(new IlKapiHatasi('Kuru denetim: 1 şüpheli satır, yazım yok'));
  });

  it('kuru=false: şüpheli satır iletisi yükleme durdu der', async () => {
    await expect(calistir(sahte({ google: supheli }), false)).rejects.toThrow(/^1 satırda kimlik şüpheli .*yüklenmedi/);
  });

  it('ilDenetle uyarısı: kuru "N yerin konumu denetlenecek (kuru, yazım yok)", gerçekte Google\'dan alınır', () => {
    const tam = { il: 'Deneme', slug: 'deneme', oneriler: veri.oneriler.map((o) => ({ ...o, amaclar: ['doga'], neden: 'n' })) };
    const osmsuzUyari = (kuru) => ilDenetle(tam, { kuru }).uyarilar.find((u) => u.includes('OSM kimliği yok'));
    expect(osmsuzUyari(true)).toBe('1 yerde OSM kimliği yok; 2 yerin konumu denetlenecek (kuru, yazım yok)');
    expect(osmsuzUyari(false)).toBe("1 yerde OSM kimliği yok; 1 yerin konumu Google'dan alınır (30 gün)");
  });
});
