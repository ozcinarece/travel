// #926 KK1: route-legs negatif önbelleği. Google bir bacak için yürüyüş rotası döndürmezse (`rotaBacagi` → null) bacak
// walk_cache'e "rota yok" olarak yazılır ve ROTA_YOK_GUN boyunca Google'a yeniden sorulmaz; istemcide çizgi tahmini kalır.
// Şema değişmez: bayrak `polyline = ''` (boş metin; null = "henüz sorulmadı"). Saklanan yalnız bacak anahtarı ve bayrak (PRD §7):
// seconds / meters -1 (Google verisi değil, "süre yok" işareti; route-matrix bu satırları okumaz). Saf yardımcılar burada (Jest de
// sınar); akış route-legs'te.

/** "Rota yok" bayrağının ömrü (gün); sonra bacak Google'a yeniden sorulur. */
export const ROTA_YOK_GUN = 7;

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
};

/** Satır "rota yok" bayrağı mı (polyline boş metin)? */
export const rotaYokMu = (s: Pick<OnbellekSatiri, 'polyline'>) => s.polyline === '';

/**
 * walk_cache satırları (≤ 30 gün, polyline null olmayan) → gerçek yol satırları ve tazeliği süren "rota yok" bacakları
 * (`from>to`). Süresi geçmiş bayrak hiçbirine girmez: bacak yeniden sorulur.
 */
export function onbellegiAyir<S extends OnbellekSatiri>(satirlar: S[], simdi: number): { gercek: S[]; rotaYok: Set<string> } {
  const gercek: S[] = [];
  const rotaYok = new Set<string>();
  for (const s of satirlar) {
    if (rotaYokMu(s)) {
      const zaman = Date.parse(s.fetched_at);
      if (Number.isFinite(zaman) && simdi - zaman < ROTA_YOK_GUN * 86_400_000) rotaYok.add(`${s.from_key}>${s.to_key}`);
    } else if (s.polyline) gercek.push(s);
  }
  return { gercek, rotaYok };
}

/** walk_cache'e yazılacak "rota yok" satırı: yalnız anahtar + bayrak (süre / mesafe / yol yok). */
export function rotaYokSatiri(tripId: string, fromKey: string, toKey: string, simdiIso: string) {
  return {
    trip_id: tripId,
    from_key: fromKey,
    to_key: toKey,
    seconds: -1,
    meters: -1,
    mode: 'WALK',
    polyline: '',
    drive_seconds: null,
    drive_meters: null,
    drive_polyline: null,
    fetched_at: simdiIso,
  };
}
