// #329 KK4 (kanvas 24b-B → 12b): konumu olmayan durağa varışı konum algılayamaz; kullanıcı Şimdi kartındaki "Buradayım" ile
// işaretler. İşaret mevcut varış alanıdır (`stops.arrived_at` / `arrived_by`, #140 KK9; grup "vardı" görür) — yeni veri yok.
// Bu dosya o işaretten "buradasın" durağını türetir (saf).
import { konumVar } from '@/lib/konum';
import type { Durak, Mekan } from '@/lib/tipler';
import { yerelTarih } from '@/lib/zaman';

/**
 * Bugün (seyahat diliminde) benim "Buradayım" dediğim, gezilmemiş ve atlanmamış konumsuz durak; birden çoksa en son varılan.
 * Konumlu durakta elle işaret sayılmaz (orada konum karar verir).
 */
export function elleBuradaId(p: {
  gunDurak: Pick<Durak, 'id' | 'place_ref' | 'arrived_at' | 'arrived_by' | 'completed_at' | 'skipped'>[];
  mekanIle: Map<string, Pick<Mekan, 'lat' | 'lng'>>;
  benId: string | null | undefined;
  an: Date;
  tz: string;
}): string | null {
  if (!p.benId) return null;
  const bugun = yerelTarih(p.an, p.tz);
  let son: { id: string; at: number } | null = null;
  for (const d of p.gunDurak) {
    if (!d.arrived_at || d.arrived_by !== p.benId || d.completed_at || d.skipped) continue;
    if (konumVar(p.mekanIle.get(d.place_ref))) continue;
    const at = Date.parse(d.arrived_at);
    if (!Number.isFinite(at) || yerelTarih(new Date(at), p.tz) !== bugun) continue;
    if (!son || at > son.at) son = { id: d.id, at };
  }
  return son?.id ?? null;
}
