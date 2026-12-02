// #262: kullanıcı tablolarının (places, trips, stays) Google koordinatı 30 günü geçmeden yenilenir; yenilenemeyen 30. günde
// boşaltılır (places-yenile). #974: il önerilerinin Google konumu (`il_oneriler`, google_30g) da, kullanıcı tablolarından
// sonra; tavan ortak. Saf yardımcılar
// burada (Jest de sınar); Google ve veritabanı çağrıları fonksiyonda.

/** Aylık üst sınır: bu kadar Essentials isteğinden sonra iş durur ve masaya bir kez yazılır (ücretsiz kota 10.000/ay). */
export const AYLIK_SINIR = 8000;

/** Bir turda en çok bu kadar place_id yenilenir (günlük iş; aylık sınırın altında kalır: 30 × 250 = 7.500). */
export const TUR_BASINA = 250;

/** Place Details Essentials: yalnız `location` istenir (ad, puan, saat gelmez; PRD §7). */
export const KONUM_MASKESI = 'location';

/** Places API (New) place_id biçimi: harf, rakam, `_` ve `-`; yol olarak kullanılacağı için başka karakter kabul edilmez. */
export function placeIdGecerli(id: unknown): id is string {
  return typeof id === 'string' && id.length > 0 && id.length <= 300 && /^[A-Za-z0-9_-]+$/.test(id);
}

/** Google cevabından koordinat; eksik ya da aralık dışıysa null. */
export function konumAyikla(cevap: unknown): { lat: number; lng: number } | null {
  const konum = (cevap as { location?: { latitude?: unknown; longitude?: unknown } } | null)?.location;
  const lat = konum?.latitude;
  const lng = konum?.longitude;
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

export type YenilemeSonucu = {
  /** Yenileme yaşındaki place_id (bu tur alınan). */
  aday: number;
  /** Koordinatı yazılan place_id. */
  yenilenen: number;
  /** Yazılan satır (places, trips, stays; aynı place_id birden çok yerde olabilir). */
  satir: number;
  /** Google 404: place_id artık yok; koordinatı hemen boşaltılır (satır silinmez). */
  bulunamadi: number;
  /** Turun sonunda boşaltılan koordinat (404 + 30 günü geçen); satır silinmez. */
  bosaltilan: number;
  hatali: number;
  /** Aylık sınır doldu, Google'a istek gitmedi. */
  durdu: boolean;
  /** Bu ay ilk durma: masaya yazılır. */
  ilk_durma: boolean;
  /** #318 inceleme 2 ve 4: tur Google hatalarıyla kesildi (anahtar, kısıt ya da kota); toplu boşaltma 32 gün eşiğiyle yapıldı. */
  kesildi: boolean;
};

export function bosSonuc(): YenilemeSonucu {
  return { aday: 0, yenilenen: 0, satir: 0, bulunamadi: 0, bosaltilan: 0, hatali: 0, durdu: false, ilk_durma: false, kesildi: false };
}

/** Art arda bu kadar Google hatasından sonra tur biter (anahtar ya da kota sorunu; boşuna istek gitmesin). */
export const ART_ARDA_HATA = 5;

/**
 * #318 inceleme 2: tur Google hatalarıyla kesildi mi? Art arda `ART_ARDA_HATA` hata ya da istek gitti ama hiçbiri
 * sonuç vermedi (yenilenen ve bulunamadı 0). O zaman toplu boşaltma `KESIK_TUR_GUN` eşiğiyle yapılır (bkz. topluBosalt).
 * 404 boşaltması (tek place_id) yine yapılır.
 */
export function turKesildi({ artArda, googleHatasi, yenilenen, bulunamadi }: { artArda: number; googleHatasi: number; yenilenen: number; bulunamadi: number }): boolean {
  return artArda >= ART_ARDA_HATA || (googleHatasi > 0 && yenilenen === 0 && bulunamadi === 0);
}

/**
 * #318 inceleme 4: kesilen turda toplu boşaltma eşiği. Anahtar ya da kota günlerce bozuk kalsa da koordinat 32 günü
 * geçmez (PRD §7); 30–32 gün arası, Google geçici olarak hata verdiyse bir sonraki başarılı tura kalır.
 */
export const KESIK_TUR_GUN = 32;

type Rpc = (ad: string, arg?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string } | null }>;

/**
 * Turun sonunda toplu boşaltma (her çıkışta çağrılır). Normal turda 30 günü geçen, kesilen turda `KESIK_TUR_GUN` günü
 * geçen koordinatlar boşaltılır; satır silinmez. Sonucu `s`'ye yazar.
 */
export async function topluBosalt(rpc: Rpc, s: YenilemeSonucu): Promise<void> {
  const { data, error } = s.kesildi
    ? await rpc('places_koordinat_bosalt', { p_gun: KESIK_TUR_GUN })
    : await rpc('places_koordinat_bosalt');
  if (error) {
    s.hatali += 1;
    console.error('places-yenile: boşaltma', error.code ?? '');
  } else {
    s.bosaltilan += bosaltilanToplami(data);
  }
}

/** `places_yenilenecekler` satırı: #974'ten sonra `il` (il önerisi grubu, kullanıcı tablolarından sonra) da gelir. */
export type Aday = { place_id: unknown; il?: unknown };

/**
 * #974 inceleme 1: aylık sayaç tur için bir kez ve hep-ya-hiç artar. Bütün liste sığmazsa yalnız kullanıcı satırları
 * (`il` olmayanlar; liste sırası zaten kullanıcılar önce) denenir: ayın sonunda il satırları kullanıcıların yenilenmesini
 * engellemesin. Döner: `{ idler, il_atlanan }` (sığdı) · `{ sigmadi: true }` · `{ hata }` (sayaç okunamadı).
 */
export async function sayacaSigdir(
  rpc: Rpc,
  adaylar: Aday[],
  sinir: number = AYLIK_SINIR,
): Promise<{ idler: string[]; il_atlanan: number } | { sigmadi: true } | { hata: string }> {
  const gecerli = adaylar.filter((a): a is { place_id: string; il?: unknown } => placeIdGecerli(a.place_id));
  const kullanici = gecerli.filter((a) => a.il !== true);
  const denemeler = kullanici.length < gecerli.length && kullanici.length > 0 ? [gecerli, kullanici] : [gecerli];
  for (const liste of denemeler) {
    const { data, error } = await rpc('places_yenileme_artir', { p_adet: liste.length, p_sinir: sinir });
    if (error) return { hata: error.code ?? '' };
    if (data === true) return { idler: liste.map((a) => a.place_id), il_atlanan: gecerli.length - liste.length };
  }
  return { sigmadi: true };
}

/** `places_koordinat_bosalt` cevabındaki dört sayının toplamı; bozuk cevapta 0. */
export function bosaltilanToplami(satirlar: unknown): number {
  const satir = Array.isArray(satirlar) ? satirlar[0] : satirlar;
  if (!satir || typeof satir !== 'object') return 0;
  return ['yer', 'seyahat', 'otel', 'konaklama'].reduce((t, k) => {
    const v = (satir as Record<string, unknown>)[k];
    return t + (Number.isInteger(v) && (v as number) > 0 ? (v as number) : 0);
  }, 0);
}

/** Log ve Actions özeti için tek satır; yalnız sayı (place_id, koordinat yazılmaz). */
export function ozetSatiri(s: Partial<YenilemeSonucu>): string {
  const sayi = (v: unknown) => (Number.isInteger(v) ? String(v) : '?');
  return `aday ${sayi(s.aday)} · yenilenen ${sayi(s.yenilenen)} · satır ${sayi(s.satir)} · bulunamadı ${sayi(s.bulunamadi)} · boşaltılan ${sayi(s.bosaltilan)} · hata ${sayi(s.hatali)}${s.durdu ? ' · AYLIK SINIR DOLDU' : ''}${s.kesildi ? ` · KESİLDİ, yalnız ${KESIK_TUR_GUN} günü geçen boşaltıldı` : ''}`;
}
