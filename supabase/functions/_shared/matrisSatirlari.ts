// #1220: route-matrix'in walk_cache upsert gövdesi. Saf yardımcı burada (Jest de sınar); yazma route-matrix'te.
// #1046 KK1: yalnız matrisin sütunları (süre, mesafe ve onların yaşı `fetched_at`) yazılır; route-legs'in yolu (polyline,
// drive_*) ve yaşı (`yol_fetched_at`) değişmez, böylece eski yol taze görünmez (PRD §7).
import type { Bacak } from './routes.ts';

export type MatrisSatiri = {
  trip_id: string;
  from_key: string;
  to_key: string;
  seconds: number;
  meters: number;
  fetched_at: string;
};

/** walk_cache'e yazılacak satırlar; `simdi` her satırın `fetched_at`'i (ISO). */
export function matrisSatirlari(tripId: string, bacaklar: Bacak[], simdi: string): MatrisSatiri[] {
  return bacaklar.map((b) => ({
    trip_id: tripId,
    from_key: b.from_key,
    to_key: b.to_key,
    seconds: b.seconds,
    meters: b.meters,
    fetched_at: simdi,
  }));
}
