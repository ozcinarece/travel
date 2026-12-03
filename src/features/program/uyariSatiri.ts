// #1025 KK4: Plan haritasındaki uyarı satırı (yürüyüş süreleri / yol çizgisi) büyük yazı boyutunda iki satıra inebilir.
// Liste yüksekliğinden düşülen pay sabit 20 pt değil; satırın ölçülen yüksekliği, en az 20 pt.
export const UYARI_SATIRI_MIN = 20;
export const UYARI_SATIRI_EN_COK_SATIR = 2;

export function uyariSatiriPayi(olculen: number | null | undefined): number {
  return olculen != null && olculen > UYARI_SATIRI_MIN ? Math.ceil(olculen) : UYARI_SATIRI_MIN;
}
