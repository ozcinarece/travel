// #902 KK2: il listesindeki bir satırın "+ Ekle"si için eklenecek kayıt. Listede görünen her satır eklenebilir; hiçbir yol
// sessizce düşmez (KK1 teşhisi: Bolu'da görünen 43 satırın 32'sinde place_id var ama konum yok; eski kod bu satırlarda hiçbir
// şey yapmıyordu). Sıra:
//   1. place_id ve (OSM) konum varsa olduğu gibi.
//   2. place_id var, konum yok: Google konumu places-light'tan (ortak hafif önbellek; eklemeden hemen sonra listenin adı ve
//      puanı için zaten istenen veri, yani ek istek yok).
//   3. place_id yok ya da Google o kimliği çözemedi: ad + il konumuyla Text Search IDs Only (ücretsiz), sonra 2'deki konum.
//   4. Yine çözülemezse kimliği olan yer kendi kaydıyla konumsuz eklenir (haritada yok; koordinat yenileme işi dener, #329).
// Bağlantı yoksa ya da günlük sınır dolduysa zincir durur ve hata çağırana gider (satırda "Tekrar dene", KK3).
// PRD §7: dönen kayıtta Google'dan yalnız place_id, konum ve birincil tip var; ad, puan saklanmaz.
import { agHatasi } from '@/lib/baglanti';

import { GunlukSinir, type HafifYer } from './api';

export type IlSatiri = { place_id: string | null; ad: string; primary_type: string | null; lat: number | null; lng: number | null };

/** Eklenecek kayıt; `yol` testte ve izde (Google verisi değil) hangi adımın çözdüğünü söyler. */
export type EklenecekYer = {
  place_id: string;
  primary_type: string | null;
  lat: number | null;
  lng: number | null;
  yol: 'liste' | 'google' | 'kimlik' | 'konumsuz';
};

export type Cozucu = {
  /** place_id → hafif yer (places-light); bulunamazsa undefined ya da hata. */
  hafif: (placeId: string) => Promise<Pick<HafifYer, 'lat' | 'lng' | 'primary_type'> | undefined>;
  /** Ad + konum → place_id'ler (IDs Only). */
  kimlik: (metin: string, merkez: { lat: number; lng: number }) => Promise<string[]>;
  /** Kimlik aramasının metnine eklenen il adı ("Abant Gölü, Bolu"). */
  ilAdi: string | null;
  /** Satırın konumu yoksa kimlik aramasının merkezi (il / seyahat merkezi). */
  merkez: { lat: number; lng: number } | null;
};

/** Bağlantı yok ya da günlük sınır: yeniden denenebilir, zincir burada durur (başka Google isteği gönderilmez). */
export const durduranHata = (e: unknown) => e instanceof GunlukSinir || agHatasi(e);

/** (0, 0) Google'ın konum döndürmediği hal (hafifDetay varsayılanı); konum sayılmaz. */
const konumGecerli = (lat: unknown, lng: unknown): boolean => typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);

/** null: kimliksiz ve çözülemeyen satır (eklenemez; çağıran hata gösterir). */
export async function ilYeriniCoz(y: IlSatiri, c: Cozucu): Promise<EklenecekYer | null> {
  const konum = konumGecerli(y.lat, y.lng) ? { lat: y.lat as number, lng: y.lng as number } : null;
  if (y.place_id && konum) return { place_id: y.place_id, primary_type: y.primary_type, ...konum, yol: 'liste' };

  if (y.place_id) {
    try {
      const h = await c.hafif(y.place_id);
      if (h && konumGecerli(h.lat, h.lng)) return { place_id: y.place_id, primary_type: y.primary_type ?? h.primary_type, lat: h.lat, lng: h.lng, yol: 'google' };
    } catch (e) {
      if (durduranHata(e)) throw e;
      // Google bu kimliği çözemedi (eskimiş kimlik): IDs Only ile yeniden bulunur.
    }
  }

  const merkez = konum ?? c.merkez;
  if (merkez) {
    const metin = c.ilAdi ? `${y.ad.trim()}, ${c.ilAdi}` : y.ad.trim();
    const yeni = (await c.kimlik(metin, merkez)).find((id) => id !== y.place_id);
    if (yeni) {
      if (konum) return { place_id: yeni, primary_type: y.primary_type, ...konum, yol: 'kimlik' };
      const h = await c.hafif(yeni);
      if (h && konumGecerli(h.lat, h.lng)) return { place_id: yeni, primary_type: y.primary_type ?? h.primary_type, lat: h.lat, lng: h.lng, yol: 'kimlik' };
    }
  }

  if (y.place_id) return { place_id: y.place_id, primary_type: y.primary_type, lat: null, lng: null, yol: 'konumsuz' };
  return null;
}
