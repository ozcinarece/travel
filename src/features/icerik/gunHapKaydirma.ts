// #702 (#704 incelemesi): hazır gezide gün hapının kaydırma hedefi. Saf; ölçüler ekrandan gelir.
// Günün başlığı zaten görünür alandaysa (sabit üst satırın altında, ekranın içinde) kaydırma yok: null döner.
// Değilse başlığı sabit satırın hemen altına getiren y; kısa son günde kaydırılabilecek en alt noktayı geçmez.

/** Gün başlığı satırının yüksekliği (GeziPlani `gunBaslik`: 16 üst boşluk + satır). Görünürlük için yeterli pay. */
export const GUN_BASLIK_H = 40;

export function gunHapKaydirmaY(p: {
  /** Plan bölümünün ScrollView içindeki y'si. */
  planY: number;
  /** Günün plan bölümü içindeki y'si. */
  gunY: number;
  /** Kaydırınca üstte duran satırların (ve sekmelerin) yüksekliği. */
  ustOrtu: number;
  icerikH: number;
  gorunurH: number;
  /** Şu anki kaydırma konumu. */
  kaydirmaY: number;
  /** Altta listenin üstüne binen çubuğun yüksekliği (ör. "Seyahatime al"); arkasında kalan başlık görünmez sayılır. */
  altOrtu?: number;
}): number | null {
  const basUst = p.planY + p.gunY - p.kaydirmaY;
  if (p.gorunurH > 0 && basUst >= p.ustOrtu && basUst + GUN_BASLIK_H <= p.gorunurH - (p.altOrtu ?? 0)) return null;
  const enAlt = p.icerikH > 0 && p.gorunurH > 0 ? Math.max(0, p.icerikH - p.gorunurH) : Infinity;
  const hedef = Math.max(0, Math.min(enAlt, p.planY + p.gunY - p.ustOrtu));
  // Hedef bulunulan yerse (ör. en alttayken) kaydırma yok.
  return Math.abs(hedef - p.kaydirmaY) < 1 ? null : hedef;
}
