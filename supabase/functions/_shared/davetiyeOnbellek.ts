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

/** #702 (#696 incelemesi): Storage `list` sayfası; eski görsel silme bütün klasörü görsün (100'ün ötesi de). */
export const LISTE_SAYFASI = 100;
/** Bir istekte en çok bu kadar sayfa (2000 nesne); klasör bundan büyükse kalanı sonraki çizimde silinir. */
export const LISTE_EN_COK_SAYFA = 20;

/** Klasörü sayfa sayfa okur; ilk sayfa alınamazsa null, sonraki bir sayfa alınamazsa o ana kadar okunanlar. */
export async function sayfaliListele(sayfa: (offset: number, limit: number) => Promise<DepoNesnesi[] | null>): Promise<DepoNesnesi[] | null> {
  const hepsi: DepoNesnesi[] = [];
  for (let i = 0; i < LISTE_EN_COK_SAYFA; i++) {
    const parca = await sayfa(i * LISTE_SAYFASI, LISTE_SAYFASI);
    if (!parca) return i === 0 ? null : hepsi;
    hepsi.push(...parca);
    if (parca.length < LISTE_SAYFASI) break;
  }
  return hepsi;
}

/**
 * #702 (#696 incelemesi): kapak fotoğrafının piksel boyutu, dosyanın başlığından (çözmeden). PNG'de IHDR, JPEG'de ilk SOF
 * işareti. Okunamazsa null. Bayt sınırı (4 MB) küçük ama çok yüksek çözünürlüklü bir görselin çözümde belleği taşırmasını önler.
 */
export function gorselBoyutu(v: Uint8Array): { en: number; boy: number } | null {
  const u32 = (i: number) => ((v[i] << 24) | (v[i + 1] << 16) | (v[i + 2] << 8) | v[i + 3]) >>> 0;
  const u16 = (i: number) => (v[i] << 8) | v[i + 1];
  // PNG: 8 bayt imza, sonra IHDR (uzunluk 4 + tür 4 + en 4 + boy 4).
  if (v.length >= 24 && v[0] === 0x89 && v[1] === 0x50 && v[2] === 0x4e && v[3] === 0x47) {
    if (v[12] !== 0x49 || v[13] !== 0x48 || v[14] !== 0x44 || v[15] !== 0x52) return null;
    return { en: u32(16), boy: u32(20) };
  }
  // JPEG: FFD8, sonra işaret blokları; SOF0–SOF15 (C4, C8, CC hariç) boyutu taşır.
  if (v.length >= 4 && v[0] === 0xff && v[1] === 0xd8) {
    let i = 2;
    while (i + 9 < v.length) {
      if (v[i] !== 0xff) return null;
      const isaret = v[i + 1];
      if (isaret === 0xff) {
        i += 1;
        continue;
      }
      if (isaret >= 0xc0 && isaret <= 0xcf && isaret !== 0xc4 && isaret !== 0xc8 && isaret !== 0xcc) {
        return { boy: u16(i + 5), en: u16(i + 7) };
      }
      if (isaret === 0xd9 || isaret === 0xda) return null;
      i += 2 + u16(i + 2);
    }
  }
  return null;
}

/** Kapağın en çok piksel sayısı (≈ 24 MP; ör. 6000×4000). Kart 1080 px genişlikte çizilir; fazlası yalnız bellek yer. */
export const KAPAK_EN_COK_PIKSEL = 24_000_000;

/** Boyutu okunabilir ve sınırın içindeyse true. Okunamayan dosya çizime gitmez (yer tutucu). */
export function kapakBoyutuUygun(v: Uint8Array): boolean {
  const b = gorselBoyutu(v);
  return !!b && b.en > 0 && b.boy > 0 && b.en * b.boy <= KAPAK_EN_COK_PIKSEL;
}
