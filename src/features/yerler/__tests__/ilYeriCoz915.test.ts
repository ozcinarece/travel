// #915 KK5 · KK6 · KK7: il satırı çözümünün aday doğrulaması (puansız maske), oturumda çözülemeyen satır kümesi ve zaman
// aşımı. Google uçları sahte; kimlikler, adlar ve konumlar uydurma (Google verisi yok).
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { CozumZamanAsimi, COZUM_SURESI_MS, GeciciCozumHatasi, ilYeriniCoz, sureyleSinirla, type Cozucu, type IlSatiri } from '../ilYeriniCoz';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const AG = new TypeError('Network request failed');
const HATA_502 = Object.assign(new Error('Edge Function returned a non-2xx status code'), { context: { status: 502 } });
const MERKEZ = { lat: 40.73, lng: 31.6 };
const satir = (o: Partial<IlSatiri> = {}): IlSatiri => ({ place_id: 'ChIJ-il-1', ad: 'Göl Kıyısı', primary_type: null, lat: null, lng: null, ...o });
type Yanit = { lat: number; lng: number; ad: string } | Error;

function cozucu(p: { hafif?: Record<string, Yanit>; aday?: Record<string, Yanit>; kimlik?: string[]; merkez?: typeof MERKEZ | null; bulunamayan?: Set<string> }) {
  const sahte = (tablo: Record<string, Yanit> | undefined) =>
    jest.fn(async (id: string) => {
      const h = tablo?.[id];
      if (h instanceof Error) throw h;
      return h ? { ...h, primary_type: null } : undefined;
    });
  const hafif = sahte(p.hafif);
  const aday = sahte(p.aday);
  const kimlik = jest.fn(async () => p.kimlik ?? []);
  const c: Cozucu = { hafif, aday, kimlik, ilAdi: 'Bolu', merkez: p.merkez === undefined ? MERKEZ : p.merkez, bulunamayan: p.bulunamayan };
  return { c, hafif, aday, kimlik };
}

describe('#915 KK5: IDs Only adayı hafif (puansız) çağrıyla doğrulanır', () => {
  it('satırın kendi kimliği `hafif` ile, farklı aday `aday` ile', async () => {
    const { c, hafif, aday } = cozucu({ hafif: { 'ChIJ-il-1': HATA_502 }, aday: { 'ChIJ-yeni': { lat: 40.63, lng: 31.33, ad: 'Göl Kıyısı' } }, kimlik: ['ChIJ-yeni'] });
    await expect(ilYeriniCoz(satir(), c)).resolves.toEqual(expect.objectContaining({ place_id: 'ChIJ-yeni', yol: 'kimlik' }));
    expect(hafif.mock.calls.map((a) => a[0])).toEqual(['ChIJ-il-1']);
    expect(aday.mock.calls.map((a) => a[0])).toEqual(['ChIJ-yeni']);
  });
});

describe('#915 KK6: çözülemeyen satır oturumda not edilir', () => {
  it('Google bulamadı (kendi kimliği dönmedi, aday ad doğrulamasından geçmedi): kümeye yazılır; ikinci çağrı istek atmadan null', async () => {
    const bulunamayan = new Set<string>();
    const { c, hafif, aday, kimlik } = cozucu({ aday: { 'ChIJ-x': { lat: 40.6, lng: 31.3, ad: 'Yeşil Türbe' } }, kimlik: ['ChIJ-x'], bulunamayan });
    await expect(ilYeriniCoz(satir(), c)).resolves.toBeNull();
    expect(bulunamayan.has('ChIJ-il-1')).toBe(true);
    const istekler = hafif.mock.calls.length + aday.mock.calls.length + kimlik.mock.calls.length;
    await expect(ilYeriniCoz(satir(), c)).resolves.toBeNull();
    expect(hafif.mock.calls.length + aday.mock.calls.length + kimlik.mock.calls.length).toBe(istekler);
  });

  it('IDs Only boş cevap verdiyse ve kendi kimliği konumsuz (0, 0) döndüyse de bulunamadı', async () => {
    const bulunamayan = new Set<string>();
    await expect(ilYeriniCoz(satir(), cozucu({ hafif: { 'ChIJ-il-1': { lat: 0, lng: 0, ad: 'Göl Kıyısı' } }, kimlik: [], bulunamayan }).c)).resolves.toBeNull();
    expect([...bulunamayan]).toEqual(['ChIJ-il-1']);
  });

  it('geçici Google hatası (502: kendi kimliği, aday ya da kimlik araması) bulunamadı sayılmaz: GeciciCozumHatasi, not edilmez', async () => {
    const bulunamayan = new Set<string>();
    await expect(ilYeriniCoz(satir(), cozucu({ hafif: { 'ChIJ-il-1': HATA_502 }, kimlik: [], bulunamayan }).c)).rejects.toBeInstanceOf(GeciciCozumHatasi);
    await expect(ilYeriniCoz(satir(), cozucu({ aday: { 'ChIJ-x': HATA_502 }, kimlik: ['ChIJ-x'], bulunamayan }).c)).rejects.toBeInstanceOf(GeciciCozumHatasi);
    const { c, kimlik } = cozucu({ bulunamayan });
    kimlik.mockRejectedValueOnce(HATA_502);
    await expect(ilYeriniCoz(satir(), c)).rejects.toBeInstanceOf(GeciciCozumHatasi);
    expect(bulunamayan.size).toBe(0);
  });

  it('bağlantı hatası ve merkez yokken (Google’a sorulmadı) not edilmez; çözülen satır da not edilmez', async () => {
    const bulunamayan = new Set<string>();
    await expect(ilYeriniCoz(satir(), cozucu({ hafif: { 'ChIJ-il-1': AG }, bulunamayan }).c)).rejects.toBe(AG);
    await expect(ilYeriniCoz(satir(), cozucu({ merkez: null, bulunamayan }).c)).rejects.toBeInstanceOf(GeciciCozumHatasi);
    await expect(ilYeriniCoz(satir(), cozucu({ hafif: { 'ChIJ-il-1': { lat: 40.6, lng: 31.3, ad: 'Göl Kıyısı' } }, bulunamayan }).c)).resolves.toEqual(expect.objectContaining({ place_id: 'ChIJ-il-1' }));
    expect(bulunamayan.size).toBe(0);
  });
});

describe('#915 KK7: zaman aşımı', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('8 sn içinde bitmeyen iş CozumZamanAsimi ile düşer; zamanında biten olduğu gibi', async () => {
    jest.useFakeTimers();
    expect(COZUM_SURESI_MS).toBe(8000);
    const asili = sureyleSinirla(new Promise<never>(() => undefined));
    const sonuc = expect(asili).rejects.toBeInstanceOf(CozumZamanAsimi);
    jest.advanceTimersByTime(7999);
    let bitti = false;
    void asili.catch(() => (bitti = true));
    await Promise.resolve();
    expect(bitti).toBe(false);
    jest.advanceTimersByTime(1);
    await sonuc;
    await expect(sureyleSinirla(Promise.resolve(5))).resolves.toBe(5);
  });
});
