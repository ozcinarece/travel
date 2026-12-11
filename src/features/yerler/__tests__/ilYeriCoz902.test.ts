// #902 KK2 · KK4 · KK5: il listesi satırının "+ Ekle" çözümü (`ilYeriniCoz`) ve iki kimlikle gelen aynı yer
// (`ayniYerEslesmeleri`). Google uçları sahte; kimlikler, adlar ve konumlar uydurma (Google verisi yok).
import { describe, expect, it, jest } from '@jest/globals';

import { GunlukSinir } from '../api';
import { ayniYerEslesmeleri } from '../benzerYer';
import { adDogrula, GeciciCozumHatasi, ilYeriKonumu, ilYeriniCoz, type Cozucu, type IlSatiri } from '../ilYeriniCoz';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const AG = new TypeError('Network request failed');
const MERKEZ = { lat: 40.73, lng: 31.6 };
type Sahte = { lat: number; lng: number; ad?: string; primary_type?: string | null };

function cozucu(p: { hafif?: Record<string, Sahte | Error>; kimlik?: string[] | Error } = {}) {
  const hafif = jest.fn(async (id: string) => {
    const h = p.hafif?.[id];
    if (h instanceof Error) throw h;
    return h ? { ad: h.ad ?? '', lat: h.lat, lng: h.lng, primary_type: h.primary_type ?? null } : undefined;
  });
  const kimlik = jest.fn(async (_metin: string, _merkez: { lat: number; lng: number }) => {
    if (p.kimlik instanceof Error) throw p.kimlik;
    return p.kimlik ?? [];
  });
  const c: Cozucu = { hafif, kimlik, ilAdi: 'Bolu', merkez: MERKEZ };
  return { c, hafif, kimlik };
}

const satir = (o: Partial<IlSatiri> = {}): IlSatiri => ({ place_id: 'ChIJ-il-1', ad: 'Göl Kıyısı', primary_type: null, lat: null, lng: null, ...o });
const HATA_502 = Object.assign(new Error('Edge Function returned a non-2xx status code'), { context: { status: 502 } });

describe('#902 KK2: il satırı çözümü', () => {
  it('kimlik ve (OSM) konum varsa olduğu gibi; Google isteği yok', async () => {
    const { c, hafif, kimlik } = cozucu();
    await expect(ilYeriniCoz(satir({ lat: 40.6, lng: 31.3 }), c)).resolves.toEqual({ place_id: 'ChIJ-il-1', primary_type: null, lat: 40.6, lng: 31.3, yol: 'liste' });
    expect(hafif).not.toHaveBeenCalled();
    expect(kimlik).not.toHaveBeenCalled();
  });

  it('kimlik var, konum yok (KK1: Bolu 32 satır): konum hafif veriden; IDs Only yok', async () => {
    const { c, kimlik } = cozucu({ hafif: { 'ChIJ-il-1': { lat: 40.61, lng: 31.31, primary_type: 'park' } } });
    await expect(ilYeriniCoz(satir(), c)).resolves.toEqual({ place_id: 'ChIJ-il-1', primary_type: 'park', lat: 40.61, lng: 31.31, yol: 'google' });
    expect(kimlik).not.toHaveBeenCalled();
  });

  it("place_id'siz satır: ad + il ile IDs Only; farklı kimlik OSM konumuna ≤ 60 m ise alınır", async () => {
    const { c, kimlik } = cozucu({ kimlik: ['ChIJ-uzak', 'ChIJ-yakin'], hafif: { 'ChIJ-uzak': { lat: 40.61, lng: 31.3 }, 'ChIJ-yakin': { lat: 40.6002, lng: 31.3002 } } });
    await expect(ilYeriniCoz(satir({ place_id: null, lat: 40.6, lng: 31.3 }), c)).resolves.toEqual({ place_id: 'ChIJ-yakin', primary_type: null, lat: 40.6002, lng: 31.3002, yol: 'kimlik' });
    expect(kimlik).toHaveBeenCalledWith('Göl Kıyısı, Bolu', { lat: 40.6, lng: 31.3 });
  });

  it('Google eski kimliği çözemezse (502) IDs Only; konumsuz satırda farklı kimlik yalnız ad doğrulanırsa alınır', async () => {
    const { c, kimlik } = cozucu({
      hafif: { 'ChIJ-il-1': HATA_502, 'ChIJ-baska': { lat: 40.62, lng: 31.32, ad: 'Yeşil Türbe' }, 'ChIJ-yeni': { lat: 40.63, lng: 31.33, ad: 'Göl Kıyısı Tabiat Parkı' } },
      kimlik: ['ChIJ-baska', 'ChIJ-yeni'],
    });
    await expect(ilYeriniCoz(satir(), c)).resolves.toEqual({ place_id: 'ChIJ-yeni', primary_type: null, lat: 40.63, lng: 31.33, yol: 'kimlik' });
    expect(kimlik).toHaveBeenCalledWith('Göl Kıyısı, Bolu', MERKEZ);
  });

  it('IDs Only satırın kendi kimliğini döndürürse başka kimlik alınmaz; konum yoksa çözülemedi', async () => {
    const { c, hafif } = cozucu({ hafif: { 'ChIJ-il-1': { lat: 0, lng: 0 }, 'ChIJ-yeni': { lat: 40.63, lng: 31.33, ad: 'Göl Kıyısı' } }, kimlik: ['ChIJ-yeni', 'ChIJ-il-1'] });
    await expect(ilYeriniCoz(satir(), c)).resolves.toBeNull();
    expect(hafif).toHaveBeenCalledTimes(1);
  });

  it('çözülemeyen satır (Google bulamadı, IDs Only boş ya da doğrulanamadı): null, konumsuz kayıt eklenmez', async () => {
    await expect(ilYeriniCoz(satir(), cozucu({ kimlik: [] }).c)).resolves.toBeNull();
    await expect(ilYeriniCoz(satir(), cozucu({ hafif: { 'ChIJ-il-1': { lat: 0, lng: 0 } }, kimlik: [] }).c)).resolves.toBeNull();
    await expect(ilYeriniCoz(satir({ ad: 'Yeşil Camii' }), cozucu({ hafif: { 'ChIJ-x': { lat: 40.6, lng: 31.3, ad: 'Yeşil Türbe' } }, kimlik: ['ChIJ-x'] }).c)).resolves.toBeNull();
  });

  it('IDs Only ya da yeni kimliğin hafif isteği 502 dönerse zincir son adıma iner; sonuçsuzsa #915: GeciciCozumHatasi (null değil)', async () => {
    await expect(ilYeriniCoz(satir(), cozucu({ hafif: { 'ChIJ-il-1': HATA_502 }, kimlik: HATA_502 }).c)).rejects.toBeInstanceOf(GeciciCozumHatasi);
    await expect(ilYeriniCoz(satir(), cozucu({ hafif: { 'ChIJ-il-1': HATA_502, 'ChIJ-yeni': HATA_502 }, kimlik: ['ChIJ-yeni'] }).c)).rejects.toBeInstanceOf(GeciciCozumHatasi);
    await expect(ilYeriniCoz(satir(), cozucu({ hafif: { 'ChIJ-il-1': HATA_502 }, kimlik: [] }).c)).rejects.toBeInstanceOf(GeciciCozumHatasi);
  });

  it('bağlantı yoksa ya da günlük sınır dolduysa zincir durur ve hata çağırana gider (KK3: Tekrar dene)', async () => {
    const ag = cozucu({ hafif: { 'ChIJ-il-1': AG } });
    await expect(ilYeriniCoz(satir(), ag.c)).rejects.toBe(AG);
    expect(ag.kimlik).not.toHaveBeenCalled();
    const sinir = cozucu({ hafif: { 'ChIJ-il-1': HATA_502 }, kimlik: new GunlukSinir() });
    await expect(ilYeriniCoz(satir(), sinir.c)).rejects.toBeInstanceOf(GunlukSinir);
  });

  it('ad doğrulaması genel ekleri atmaz', () => {
    expect(adDogrula('Yeşil Camii', 'Yeşil Türbe')).toBe(false);
    expect(adDogrula('Göl Kıyısı', 'Göl Kıyısı Tabiat Parkı')).toBe(true);
    expect(adDogrula('GÖL KIYISI', 'göl kiyisi')).toBe(true);
  });
});

describe('#902 KK4: aynı yer iki kimlikle', () => {
  const kayit = (place_id: string, ad: string, lat = 40.6001, lng = 31.3001) => ({ place_id, lat, lng, ad });

  it('birebir aynı ad ve 30 m içinde bağlanır; benzer ad ("Yeşil Camii"/"Yeşil Türbe") ya da uzak yer bağlanmaz', () => {
    const eslesme = ayniYerEslesmeleri(
      [kayit('ChIJ-il-1', 'Göl Kıyısı', 40.6, 31.3), kayit('ChIJ-il-2', 'Yeşil Camii', 40.6, 31.3), kayit('ChIJ-il-3', 'Saat Kulesi', 40.6005, 31.3)],
      [kayit('ChIJ-g-1', 'göl kıyısı'), kayit('ChIJ-g-2', 'Yeşil Türbe'), kayit('ChIJ-g-3', 'Saat Kulesi', 40.601, 31.3)],
    );
    expect([...eslesme]).toEqual([['ChIJ-il-1', 'ChIJ-g-1']]);
  });

  it('bir kayda birden çok il satırı bağlanmaz; kimliği listede olan satır atlanır; adı bilinmeyen kayıt eşleşmez', () => {
    expect(ayniYerEslesmeleri([kayit('ChIJ-il-1', 'Göl Kıyısı', 40.6, 31.3), kayit('ChIJ-il-2', 'Göl Kıyısı', 40.6, 31.3)], [kayit('ChIJ-g-1', 'Göl Kıyısı')]).size).toBe(0);
    expect(ayniYerEslesmeleri([kayit('ChIJ-g-1', 'Göl Kıyısı')], [kayit('ChIJ-g-1', 'Göl Kıyısı')]).size).toBe(0);
    expect(ayniYerEslesmeleri([kayit('ChIJ-il-1', 'Göl Kıyısı', 40.6, 31.3)], [{ place_id: 'ChIJ-g-1', lat: 40.6, lng: 31.3, ad: undefined }]).size).toBe(0);
  });
});

describe('#1151 KK1 · KK3: ortak konum yardımcısı (ilYeriKonumu)', () => {
  it('konumlu satır olduğu gibi (istek yok); konumsuzda tek hafif istek, tipi boşsa Google tipi, satırın tipi varsa o', async () => {
    const { c, hafif } = cozucu({ hafif: { 'ChIJ-il-1': { lat: 40.61, lng: 31.31, primary_type: 'park' } } });
    await expect(ilYeriKonumu(satir({ lat: 40.6, lng: 31.3 }), c.hafif)).resolves.toEqual({ place_id: 'ChIJ-il-1', primary_type: null, lat: 40.6, lng: 31.3, yol: 'liste' });
    expect(hafif).not.toHaveBeenCalled();
    await expect(ilYeriKonumu(satir(), c.hafif)).resolves.toEqual({ place_id: 'ChIJ-il-1', primary_type: 'park', lat: 40.61, lng: 31.31, yol: 'google' });
    await expect(ilYeriKonumu(satir({ primary_type: 'museum' }), c.hafif)).resolves.toMatchObject({ primary_type: 'museum' });
    expect(hafif).toHaveBeenCalledTimes(2);
  });

  it("kimliksiz satır, (0, 0) ya da 502: null (IDs Only'ye geçmez); bağlantı / sınır hatası çağırana gider", async () => {
    const { c, hafif } = cozucu({ hafif: { 'ChIJ-il-1': { lat: 0, lng: 0 } } });
    await expect(ilYeriKonumu(satir({ place_id: null, lat: 40.6, lng: 31.3 }), c.hafif)).resolves.toBeNull();
    expect(hafif).not.toHaveBeenCalled();
    await expect(ilYeriKonumu(satir(), c.hafif)).resolves.toBeNull();
    await expect(ilYeriKonumu(satir(), cozucu({ hafif: { 'ChIJ-il-1': HATA_502 } }).c.hafif)).resolves.toBeNull();
    await expect(ilYeriKonumu(satir(), cozucu({ hafif: { 'ChIJ-il-1': AG } }).c.hafif)).rejects.toBe(AG);
    await expect(ilYeriKonumu(satir(), cozucu({ hafif: { 'ChIJ-il-1': new GunlukSinir() } }).c.hafif)).rejects.toBeInstanceOf(GunlukSinir);
  });
});
