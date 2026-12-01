// #902 KK2 · KK4 · KK5: il listesi satırının "+ Ekle" çözümü (`ilYeriniCoz`) ve iki kimlikle gelen aynı yer
// (`benzerEslesmeleri`). Google uçları sahte; kimlikler ve konumlar uydurma (Google verisi yok).
import { describe, expect, it, jest } from '@jest/globals';

import { GunlukSinir } from '../api';
import { benzerEslesmeleri, listedekiBenzerler } from '../benzerYer';
import { ilYeriniCoz, type Cozucu, type IlSatiri } from '../ilYeriCoz';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const AG = new TypeError('Network request failed');
const MERKEZ = { lat: 40.73, lng: 31.6 };

function cozucu(p: { hafif?: Record<string, { lat: number; lng: number; primary_type?: string | null } | Error>; kimlik?: string[] | Error } = {}) {
  const hafif = jest.fn(async (id: string) => {
    const h = p.hafif?.[id];
    if (h instanceof Error) throw h;
    return h ? { lat: h.lat, lng: h.lng, primary_type: h.primary_type ?? null } : undefined;
  });
  const kimlik = jest.fn(async (_metin: string, _merkez: { lat: number; lng: number }) => {
    if (p.kimlik instanceof Error) throw p.kimlik;
    return p.kimlik ?? [];
  });
  const c: Cozucu = { hafif, kimlik, ilAdi: 'Bolu', merkez: MERKEZ };
  return { c, hafif, kimlik };
}

const satir = (o: Partial<IlSatiri> = {}): IlSatiri => ({ place_id: 'ChIJ-il-1', ad: 'Göl Kıyısı', primary_type: null, lat: null, lng: null, ...o });

describe('#902 KK2: il satırı her zaman eklenebilir', () => {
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

  it("place_id'siz satır: ad + il ile IDs Only; konum satırın OSM konumu (Details yok)", async () => {
    const { c, hafif, kimlik } = cozucu({ kimlik: ['ChIJ-yeni'] });
    await expect(ilYeriniCoz(satir({ place_id: null, lat: 40.6, lng: 31.3 }), c)).resolves.toEqual({ place_id: 'ChIJ-yeni', primary_type: null, lat: 40.6, lng: 31.3, yol: 'kimlik' });
    expect(kimlik).toHaveBeenCalledWith('Göl Kıyısı, Bolu', { lat: 40.6, lng: 31.3 });
    expect(hafif).not.toHaveBeenCalled();
  });

  it('Google eski kimliği çözemezse IDs Only (il merkeziyle) yeni kimliği bulur; konum yeni kimliğin hafif verisinden', async () => {
    const { c, kimlik } = cozucu({ hafif: { 'ChIJ-il-1': new Error('502'), 'ChIJ-yeni': { lat: 40.62, lng: 31.32 } }, kimlik: ['ChIJ-il-1', 'ChIJ-yeni'] });
    await expect(ilYeriniCoz(satir(), c)).resolves.toEqual({ place_id: 'ChIJ-yeni', primary_type: null, lat: 40.62, lng: 31.32, yol: 'kimlik' });
    expect(kimlik).toHaveBeenCalledWith('Göl Kıyısı, Bolu', MERKEZ);
  });

  it('çözülemeyen satır (Google bulamadı, IDs Only boş): kendi kimliğiyle konumsuz eklenir, sessizce düşmez', async () => {
    const { c } = cozucu({ hafif: { 'ChIJ-il-1': new Error('502') }, kimlik: [] });
    await expect(ilYeriniCoz(satir(), c)).resolves.toEqual({ place_id: 'ChIJ-il-1', primary_type: null, lat: null, lng: null, yol: 'konumsuz' });
  });

  it('Google konum döndürmezse (0, 0) konum sayılmaz', async () => {
    const { c } = cozucu({ hafif: { 'ChIJ-il-1': { lat: 0, lng: 0 } }, kimlik: [] });
    await expect(ilYeriniCoz(satir(), c)).resolves.toMatchObject({ yol: 'konumsuz', lat: null });
  });

  it('bağlantı yoksa ya da günlük sınır dolduysa zincir durur ve hata çağırana gider (KK3: Tekrar dene)', async () => {
    const ag = cozucu({ hafif: { 'ChIJ-il-1': AG } });
    await expect(ilYeriniCoz(satir(), ag.c)).rejects.toBe(AG);
    expect(ag.kimlik).not.toHaveBeenCalled();
    const sinir = cozucu({ hafif: { 'ChIJ-il-1': new GunlukSinir() } });
    await expect(ilYeriniCoz(satir(), sinir.c)).rejects.toBeInstanceOf(GunlukSinir);
    expect(sinir.kimlik).not.toHaveBeenCalled();
    // IDs Only da düşerse (Google kapalı) hata yine çağırana gider; konumsuz eklemeye düşülmez.
    const kapali = cozucu({ hafif: { 'ChIJ-il-1': new Error('502') }, kimlik: new Error('502') });
    await expect(ilYeriniCoz(satir(), kapali.c)).rejects.toThrow('502');
  });

  it("kimliksiz ve çözülemeyen satır null (eklenemez; çağıran hata gösterir)", async () => {
    const { c } = cozucu({ kimlik: [] });
    await expect(ilYeriniCoz(satir({ place_id: null, lat: 40.6, lng: 31.3 }), c)).resolves.toBeNull();
  });
});

describe('#902 KK4: aynı yer iki kimlikle', () => {
  const liste = [{ place_id: 'ChIJ-google', lat: 40.6001, lng: 31.3001, ad: 'Göl Kıyısı Tabiat Parkı' }];

  it('il satırı listedeki ikizine bağlanır (60 m + benzer ad); uzak ya da adı farklı yer bağlanmaz', () => {
    const eslesme = benzerEslesmeleri(
      [
        { place_id: 'ChIJ-il-1', lat: 40.6, lng: 31.3, ad: 'Göl Kıyısı' },
        { place_id: 'ChIJ-il-2', lat: 40.7, lng: 31.3, ad: 'Göl Kıyısı' },
        { place_id: 'ChIJ-il-3', lat: 40.6, lng: 31.3, ad: 'Çarşı Hamamı' },
      ],
      liste,
    );
    expect([...eslesme]).toEqual([['ChIJ-il-1', 'ChIJ-google']]);
  });

  it('aynı kimlik eşleşme sayılmaz; listedekiBenzerler aynı kuralı kullanır', () => {
    expect(benzerEslesmeleri([{ place_id: 'ChIJ-google', lat: 40.6, lng: 31.3, ad: 'Göl Kıyısı' }], liste).size).toBe(0);
    expect(listedekiBenzerler([{ place_id: 'ChIJ-il-1', lat: 40.6, lng: 31.3, ad: 'Göl Kıyısı' }], liste)).toEqual(new Set(['ChIJ-il-1']));
  });
});
