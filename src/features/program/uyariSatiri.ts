// #1025 KK4: Plan haritasındaki uyarı satırı (yürüyüş süreleri / yol çizgisi) büyük yazı boyutunda iki satıra inebilir.
// Liste yüksekliğinden düşülen pay sabit 20 pt değil; satırın ölçülen yüksekliği, en az 20 pt.
export const UYARI_SATIRI_MIN = 20;
export const UYARI_SATIRI_EN_COK_SATIR = 2;

export function uyariSatiriPayi(olculen: number | null | undefined): number {
  return olculen != null && olculen > UYARI_SATIRI_MIN ? Math.ceil(olculen) : UYARI_SATIRI_MIN;
}

export type HaritaUyarisiAnahtari = 'program.yuruyusYolSinir' | 'program.yuruyusYolHata' | 'yerler.gunlukSinir' | 'program.yuruyusHata' | 'program.yolCizgisiHata';

/** #926 KK4 / #1025 KK3: Plan haritası uyarı satırının metin anahtarı (yoksa null). */
export function haritaUyarisiAnahtari(d: { matrisHata: boolean; matrisSiniri: boolean; yolCizgisiHata: boolean }): HaritaUyarisiAnahtari | null {
  if (d.matrisHata && d.yolCizgisiHata) return d.matrisSiniri ? 'program.yuruyusYolSinir' : 'program.yuruyusYolHata';
  if (d.matrisHata) return d.matrisSiniri ? 'yerler.gunlukSinir' : 'program.yuruyusHata';
  return d.yolCizgisiHata ? 'program.yolCizgisiHata' : null;
}
