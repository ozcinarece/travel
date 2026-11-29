// davetiye-gorsel önbelleği (#667 KK2, Ürün incelemesi madde 3). Saf: depo, kapak indirme ve çizim dışarıdan verilir (Deno'da
// Supabase Storage + satori/resvg; jest'te sahteleri). Kurallar:
//   - Kart görseli `{trip_id}/{anahtar}.png` (anahtar = kartın görünen her şeyinin özeti); varsa çizilmez.
//   - Kapak bekleniyor ama inmediyse (biçim, boyut, Commons 404, zaman aşımı) yer tutuculu görsel de önbelleğe yazılır,
//     ama kısa süreli: `{anahtar}.kapaksiz-{pencere}.png`, pencere `KAPAKSIZ_SURESI_MS`. Pencere içindeki istekler Commons'a
//     gitmez ve yeniden çizmez; pencere dolunca kapak bir kez yeniden denenir (geçici hataysa kapaklı görsel gelir).
//   - Yazılan görselden en az `ESKI_SILME_PAYI_MS` önce yazılmış öteki görseller silinir (yalnız önbellek). Pay, eşzamanlı
//     ilk çizimde eski kartla gelen isteğin yeni kartın görselini silmemesi için (iki yazım birkaç saniye arayla olur).

export const KAPAKSIZ_SURESI_MS = 15 * 60 * 1000;
export const ESKI_SILME_PAYI_MS = 60 * 1000;
/** Cevabın `Cache-Control: max-age` süresi (saniye): kapaklı ya da kapak beklenmeyen kart / kapak inmemiş kart. */
export const ONBELLEK_SURESI_S = 600;
export const KAPAKSIZ_ONBELLEK_SURESI_S = 60;

export type DepoNesnesi = { name: string; updated_at?: string | null; created_at?: string | null };
export type OnbellekDeposu = {
  /** Yoksa null. */
  indir(yol: string): Promise<Uint8Array | Blob | null>;
  /** Yazıldıysa true. */
  yukle(yol: string, veri: Uint8Array): Promise<boolean>;
  listele(klasor: string): Promise<DepoNesnesi[] | null>;
  sil(yollar: string[]): Promise<void>;
};
export type GorselSonucu = { veri: Uint8Array | Blob; sure: number };

export const kartYolu = (tripId: string, anahtar: string) => `${tripId}/${anahtar}.png`;
export const kapaksizYolu = (tripId: string, anahtar: string, simdi: number) => `${tripId}/${anahtar}.kapaksiz-${Math.floor(simdi / KAPAKSIZ_SURESI_MS)}.png`;

const zamani = (n: DepoNesnesi): number => Date.parse(n.updated_at ?? n.created_at ?? '');

/** Silinecek eski görseller: yazılan dosyadan (`ad`) en az `ESKI_SILME_PAYI_MS` önce yazılmış öteki PNG'ler. */
export function silinecekler(klasor: string, liste: DepoNesnesi[], ad: string): string[] {
  const biz = liste.find((n) => n.name === ad);
  const bizimZaman = biz ? zamani(biz) : NaN;
  if (!Number.isFinite(bizimZaman)) return [];
  return liste
    .filter((n) => n.name !== ad && n.name.endsWith('.png') && zamani(n) <= bizimZaman - ESKI_SILME_PAYI_MS)
    .map((n) => `${klasor}/${n.name}`);
}

export async function davetiyeGorseli(p: {
  tripId: string;
  anahtar: string;
  /** Kart modelinde indirilebilir bir kapak adresi var. */
  kapakBekleniyor: boolean;
  depo: OnbellekDeposu;
  /** Kapağın data: adresi; inmezse null. */
  kapakIndir: () => Promise<string | null>;
  ciz: (kapak: string | null) => Promise<Uint8Array>;
  simdi: number;
}): Promise<GorselSonucu> {
  const yol = kartYolu(p.tripId, p.anahtar);
  const onbellekte = await p.depo.indir(yol);
  if (onbellekte) return { veri: onbellekte, sure: ONBELLEK_SURESI_S };
  const kapaksiz = kapaksizYolu(p.tripId, p.anahtar, p.simdi);
  if (p.kapakBekleniyor) {
    const yakinda = await p.depo.indir(kapaksiz);
    if (yakinda) return { veri: yakinda, sure: KAPAKSIZ_ONBELLEK_SURESI_S };
  }

  let kapak = p.kapakBekleniyor ? await p.kapakIndir() : null;
  let cizim: Uint8Array;
  try {
    cizim = await p.ciz(kapak);
  } catch (e) {
    // Kapak çözülemediyse (bozuk dosya) kart yer tutucuyla çizilir; görsel yine çıkar.
    if (!kapak) throw e;
    kapak = null;
    cizim = await p.ciz(null);
  }
  const kapakInmedi = p.kapakBekleniyor && !kapak;
  const hedef = kapakInmedi ? kapaksiz : yol;
  if (await p.depo.yukle(hedef, cizim)) {
    const liste = await p.depo.listele(p.tripId);
    const eskiler = silinecekler(p.tripId, liste ?? [], hedef.slice(p.tripId.length + 1));
    if (eskiler.length > 0) await p.depo.sil(eskiler);
  }
  return { veri: cizim, sure: kapakInmedi ? KAPAKSIZ_ONBELLEK_SURESI_S : ONBELLEK_SURESI_S };
}
