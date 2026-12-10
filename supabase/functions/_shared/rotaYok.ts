// #926 KK1: route-legs önbellek kararı ve negatif önbelleği. Google bir bacak için yürüyüş rotası döndürmezse (`rotaBacagi` →
// null) bacak walk_cache'te "rota yok" diye işaretlenir (`rota_yok_at`, RPC `walk_cache_rota_yok`) ve ROTA_YOK_GUN boyunca
// Google'a yeniden sorulmaz; istemcide çizgi tahmini kalır. Saklanan yalnız bacak anahtarı ve bayrak (PRD §7); var olan satırın
// seconds / meters / fetched_at'i korunur. Saf yardımcılar burada (Jest de sınar); akış route-legs'te.
// #1025 KK5: bayrak yalnız yürüyüşü kapatır; araba seçili bacakta araba yolu yine alınır (`rotaYokArabaSorulacak`).
// #1046 KK1: gerçek yolun (polyline, drive_*) yaşı `yol_fetched_at`; `fetched_at` yalnız seconds / meters'ın yaşıdır (route-matrix
// onu tazeler, yola dokunmaz). Damgasız yol (#1046 öncesi satır) eski sayılır: yeniden sorulur, gece temizliği boşaltır.

/** Gerçek yol (polyline) önbelleğinin ömrü (gün; Google Routes koşulu). */
export const ONBELLEK_GUN = 30;
/** "Rota yok" bayrağının ömrü (gün); sonra bacak Google'a yeniden sorulur. */
export const ROTA_YOK_GUN = 7;
const GUN_MS = 86_400_000;

export type OnbellekSatiri = {
  from_key: string;
  to_key: string;
  seconds: number;
  meters: number;
  mode: string | null;
  polyline: string | null;
  drive_seconds: number | null;
  drive_meters: number | null;
  drive_polyline: string | null;
  fetched_at: string;
  /** #1046: polyline / drive_* ne zaman Google'dan geldi (null = bilinmiyor, eski sayılır). */
  yol_fetched_at: string | null;
  rota_yok_at: string | null;
};

const yeniMi = (zaman: string | null | undefined, simdi: number, gun: number) => {
  const t = zaman ? Date.parse(zaman) : NaN;
  return Number.isFinite(t) && simdi - t < gun * GUN_MS;
};

/**
 * walk_cache okuması için PostgREST `or` süzgeci: ≤ 30 günlük gerçek yol ya da ≤ 7 günlük "rota yok" bayrağı. Kesin karar
 * `sorulacaklar`da.
 */
export function onbellekSuzgeci(simdi: number): string {
  const yol = new Date(simdi - ONBELLEK_GUN * GUN_MS).toISOString();
  const bayrak = new Date(simdi - ROTA_YOK_GUN * GUN_MS).toISOString();
  return `and(polyline.not.is.null,yol_fetched_at.gte."${yol}"),rota_yok_at.gte."${bayrak}"`;
}

/**
 * İstenen bacaklar (`from>to`) + walk_cache satırları → bilinen gerçek yollar, "rota yok" bacakları ve yürüyüşü Google'a
 * sorulacak bacaklar. Taze gerçek yol bayrağa üstündür (ör. "Seyahatime al" sonradan yol getirdiyse).
 */
export function sorulacaklar<S extends OnbellekSatiri>(
  ciftler: string[],
  satirlar: S[],
  simdi: number,
): { bilinen: Map<string, S>; rotaYok: Set<string>; rotaYokSatirlari: Map<string, S>; sor: string[] } {
  const bilinen = new Map<string, S>();
  const bayrakli = new Map<string, S>();
  for (const s of satirlar) {
    const cift = `${s.from_key}>${s.to_key}`;
    if (s.polyline && yeniMi(s.yol_fetched_at, simdi, ONBELLEK_GUN)) bilinen.set(cift, s);
    else if (yeniMi(s.rota_yok_at, simdi, ROTA_YOK_GUN)) bayrakli.set(cift, s);
  }
  const rotaYokSatirlari = new Map([...bayrakli].filter(([c]) => !bilinen.has(c)));
  const rotaYok = new Set(rotaYokSatirlari.keys());
  const sor = ciftler.filter((c, i) => ciftler.indexOf(c) === i && !bilinen.has(c) && !rotaYok.has(c));
  return { bilinen, rotaYok, rotaYokSatirlari, sor };
}

/**
 * #1025 KK5: "rota yok" bayrağı yalnız yürüyüş isteğini kapatır. Araba seçili (`bacak_modlari`) bayraklı bacakta araba yolu
 * bayraktan bağımsız alınır; bayraklı satırın `drive_*` sütunları o yolun önbelleğidir (bayrakla yaşar: bayrak tazelenince ya
 * da gece temizliğinde 7 günü geçince boşalır). Önbellekte araba yolu varsa Google'a gidilmez.
 */
export function rotaYokArabaSorulacak(satir: Pick<OnbellekSatiri, 'drive_polyline'> | undefined, arabaSecili: boolean): boolean {
  return arabaSecili && !satir?.drive_polyline;
}

/** `walk_cache_rota_yok` RPC argümanı: yalnız anahtarlar. */
export function rotaYokArgumani(ciftler: string[]): { from_key: string; to_key: string }[] {
  return ciftler.map((c) => {
    const i = c.indexOf('>');
    return { from_key: c.slice(0, i), to_key: c.slice(i + 1) };
  });
}

/**
 * #1321: kuş uçuşu bu mesafeyi (m) aşan bacağın yürüyüşü kesin 40 dk'yı aşar — yürüme yolu kuş uçuşundan kısa olamaz; 5 km
 * 6 km/sa'te bile 50 dk. Böyle bir bacağın araba yolu zaten istenecektir (`TAKSI_ESIGI_SN`); yürüyüşün cevabı beklenmeden
 * onunla aynı anda istenir. Google'a giden istek sayısı değişmez, bekleme bir tur kısalır.
 */
export const KESIN_ARABA_KUS_UCUSU_M = 5000;

/** İki nokta arası kuş uçuşu (m, haversine). */
export function kusUcusuM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = (x: number) => (x * Math.PI) / 180;
  const dLat = r(b.lat - a.lat);
  const dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** #1321: yürüyüşü kesin 40 dk'nın üstünde olan (araba yolu kesin gerekecek) bacak. */
export function arabaKesin(a: { lat: number; lng: number }, b: { lat: number; lng: number }): boolean {
  return kusUcusuM(a, b) > KESIN_ARABA_KUS_UCUSU_M;
}
