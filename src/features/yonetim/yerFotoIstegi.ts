// #1574 B2d (#1580 kararı B · Kuyruk): BO "↻ Yeni aday ara" isteğinin paneldeki görünümü. Saf; testli.
// İstek `yer_foto_istekleri`'nde; saatlik iş (yer-foto-kuyruk.yml) en geç 1 saatte çalıştırır. Aynı yer için 24 saatte bir
// istek (veritabanı `yer_foto_iste`); hatadan sonra "Tekrar dene" yeni istek açar.

export type YerFotoIstekDurumu = "istendi" | "calisiyor" | "bitti" | "hata";
export type YerFotoIstekHatasi =
  "yarida" | "arama" | "kova" | "eslesmedi" | "bilinmiyor";

export type YerFotoIstegi = {
  id: string;
  durum: YerFotoIstekDurumu;
  istendi_at: string;
  aday_sayisi: number | null;
  hata: YerFotoIstekHatasi | null;
};

export const YER_FOTO_ISTEK_ARALIGI_MS = 24 * 60 * 60 * 1000;

/**
 * Panelde ne görünür:
 * - `iste`: "↻ Yeni aday ara" (istek yok, son istek 24 saatten eski).
 * - `bekliyor`: "İstendi · en geç 1 saat" (istendi ya da çalışıyor).
 * - `hata`: kısa mesaj + "Tekrar dene".
 * - `bulunamadi` / `arandi`: son 24 saatte bitti; adayı çıkmadıysa "Aday bulunamadı", çıktıysa ve hepsi karara bağlandıysa
 *   "Bugün arandı" (ikisinde de 24 saat dolunca yeniden aranabilir).
 */
export type IstekGorunumu =
  | { tur: "iste" }
  | { tur: "bekliyor" }
  | { tur: "hata"; kod: YerFotoIstekHatasi }
  | { tur: "bulunamadi" }
  | { tur: "arandi" };

export function istekGorunumu(
  istek: YerFotoIstegi | null | undefined,
  simdi: number = Date.now(),
): IstekGorunumu {
  if (!istek) return { tur: "iste" };
  if (istek.durum === "istendi" || istek.durum === "calisiyor")
    return { tur: "bekliyor" };
  if (istek.durum === "hata")
    return { tur: "hata", kod: istek.hata ?? "bilinmiyor" };
  const zaman = Date.parse(istek.istendi_at);
  if (!Number.isFinite(zaman) || simdi - zaman >= YER_FOTO_ISTEK_ARALIGI_MS)
    return { tur: "iste" };
  return istek.aday_sayisi ? { tur: "arandi" } : { tur: "bulunamadi" };
}

/** `yer_foto_iste` reddi: fotoğrafı onaylı ya da bekleyen adayı olan yer istenemez (önce adaylara karar verilir). */
export class YerFotoIstekReddi extends Error {
  constructor(readonly kod: "bekleyen" | "fotolu") {
    super(kod);
    this.name = "YerFotoIstekReddi";
  }
}
