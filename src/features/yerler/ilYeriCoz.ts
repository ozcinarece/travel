// #902 KK2: il listesindeki bir satırın "+ Ekle"si için eklenecek kayıt. Listede görünen her satır eklenebilir; hiçbir yol
// sessizce düşmez (KK1 teşhisi: Bolu'da görünen 43 satırın 32'sinde place_id var ama konum yok; eski kod bu satırlarda hiçbir
// şey yapmıyordu). Sıra:
//   1. place_id ve (OSM) konum varsa olduğu gibi.
//   2. place_id var, konum yok: Google konumu places-light'tan (ortak hafif önbellek; eklemeden hemen sonra listenin adı ve
//      puanı için zaten istenen veri, yani ek istek yok).
//   3. place_id yok ya da Google o kimliği çözemedi: ad + il konumuyla Text Search IDs Only (ücretsiz). Sonuçta satırın kendi
//      kimliği varsa başka kimlik alınmaz. Farklı kimlik yalnız doğrulanırsa alınır: satırın OSM konumu varsa Google konumu
//      ona en çok 60 m; yoksa ad birebir (sözcüklerden biri ötekini kapsar, genel ekler atılmadan: "Yeşil Camii" ≠ "Yeşil Türbe").
//   4. Yine çözülemezse null: konumsuz kayıt eklenmez (koordinat yenileme işi konumu boş satırı görmez); çağıran satırda
//      "Bu yer bulunamadı." gösterir (#915 KK2: "Tekrar dene" yok). Bir adım geçici hata aldıysa (502) ya da merkez yoksa
//      null değil `GeciciCozumHatasi`: "Eklenemedi." ve "Tekrar dene".
// Bağlantı yoksa ya da günlük sınır dolduysa zincir durur ve hata çağırana gider (KK3). Google'ın başka hataları (502)
// zinciri durdurmaz, sonraki adıma geçilir (zincir sonuçsuz biterse `GeciciCozumHatasi`, #915).
// Zincirin 3–4. adımları ve #915 ekleri `ilYeriniCoz.ts`'te: davet girişi (#550 KK2 bütçesi) `ilOnerileri` üzerinden
// yalnız bu dosyayı (`ilYeriKonumu`) çeker.
// PRD §7: dönen kayıtta Google'dan yalnız place_id, konum ve birincil tip var; ad yalnız doğrulamada bellekte kullanılır.
import { agHatasi } from '@/lib/baglanti';

import { GunlukSinir, type HafifYer } from './api';

export type IlSatiri = { place_id: string | null; ad: string; primary_type: string | null; lat: number | null; lng: number | null };

/** Eklenecek kayıt; `yol` testte (Google verisi değil) hangi adımın çözdüğünü söyler. */
export type EklenecekYer = {
  place_id: string;
  primary_type: string | null;
  lat: number;
  lng: number;
  yol: 'liste' | 'google' | 'kimlik';
};

export type Cozucu = {
  /** place_id → hafif yer (places-light); bulunamazsa undefined ya da hata. */
  hafif: (placeId: string) => Promise<Pick<HafifYer, 'ad' | 'lat' | 'lng' | 'primary_type'> | undefined>;
  /** Ad + konum → place_id'ler (IDs Only). */
  kimlik: (metin: string, merkez: { lat: number; lng: number }) => Promise<string[]>;
  /** Kimlik aramasının metnine eklenen il adı ("Abant Gölü, Bolu"). */
  ilAdi: string | null;
  /** Satırın konumu yoksa kimlik aramasının merkezi (il / seyahat merkezi). */
  merkez: { lat: number; lng: number } | null;
  /**
   * #915 KK5: IDs Only'nin farklı kimliğini doğrulamak için place_id → ad + konum. Puan istemez (places-light Pro maskesi,
   * Enterprise değil). Verilmezse `hafif`.
   */
  aday?: Cozucu['hafif'];
  /**
   * #915 KK6: bu oturumda Google'ın bulamadığı (null dönen) satır kimlikleri. Verilirse kümedeki satır için Google'a yeniden
   * gidilmez (null), bulunamayan satır kümeye yazılır. Hata (bağlantı, sınır, geçici Google hatası) yazılmaz.
   */
  bulunamayan?: Set<string>;
};

/** Bağlantı yok ya da günlük sınır: yeniden denenebilir, zincir burada durur (başka Google isteği gönderilmez). */
export const durduranHata = (e: unknown) => e instanceof GunlukSinir || agHatasi(e);

/** (0, 0) Google'ın konum döndürmediği hal (hafifDetay varsayılanı); konum sayılmaz. */
export const konumGecerli = (lat: unknown, lng: unknown): boolean => typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);

/** Durduran hata dışındaki Google hatası undefined olur (sonraki adım). */
export async function dene<T>(is: () => Promise<T>): Promise<T | undefined> {
  try {
    return await is();
  } catch (e) {
    if (durduranHata(e)) throw e;
    return undefined;
  }
}

/** Konum adımlarının (1–2) sonucu: satırın kendi kimliği ve konumu. */
export type KonumluIlYeri = Omit<EklenecekYer, 'yol'> & { yol: 'liste' | 'google' };

/**
 * #1151 KK1: il satırının konum adımları (1–2) — sihirbaz ("+ Ekle" ve adına dokunuş) ile Yer ekle (adına dokunuş; "+ Ekle"
 * `ilYeriniCoz` içinden) aynı yolu kullanır. Konumlu satırda istek yok; konumsuzda satırın kendi kimliğiyle en çok 1
 * places-light isteği (`hafif`, ortak önbellek: aynı yerin ikinci dokunuşu istek atmaz). KK3: satırın tipi boşsa Google'ın
 * birincil tipi. null: kimlik yok ya da Google konum döndürmedi. Bağlantı / günlük sınır hatası çağırana gider.
 */
export async function ilYeriKonumu(y: IlSatiri, hafif: Cozucu['hafif']): Promise<KonumluIlYeri | null> {
  const konum = konumGecerli(y.lat, y.lng) ? { lat: y.lat as number, lng: y.lng as number } : null;
  if (!y.place_id) return null;
  if (konum) return { place_id: y.place_id, primary_type: y.primary_type, ...konum, yol: 'liste' };
  const pid = y.place_id;
  const h = await dene(() => hafif(pid));
  if (h && konumGecerli(h.lat, h.lng)) return { place_id: pid, primary_type: y.primary_type ?? h.primary_type, lat: h.lat, lng: h.lng, yol: 'google' };
  return null;
}
