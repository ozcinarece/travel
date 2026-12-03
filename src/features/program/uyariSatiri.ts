import { useCallback, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

// #1025 KK4 / #1032 KK9–KK11: Plan panelinin üstündeki satırlar (harita uyarısı, kayıt hatası, konum izni uyarısı)
// büyük yazı boyutunda birden çok satıra inebilir. Liste yüksekliğinden düşülen pay sabit değil; her satırın
// ölçülen yüksekliği, en az tek satırlık yüksekliği. Satır kesilmez (numberOfLines yok, #1032 KK9).
export const UYARI_SATIRI_MIN = 20;
export const HATA_SATIRI_MIN = 20;
/** #242: izin uyarısı 44 pt düğmeli satır + 6 üst boşluk. */
export const IZIN_UYARISI_MIN = 66;

export function olculenPay(olculen: number | null | undefined, min: number): number {
  return olculen != null && olculen > min ? Math.ceil(olculen) : min;
}

export function uyariSatiriPayi(olculen: number | null | undefined): number {
  return olculenPay(olculen, UYARI_SATIRI_MIN);
}

/** Görünen satırların toplam payı; görünmeyen satır 0, görünen satır ölçülen yüksekliği (en az kendi en küçüğü). */
export function ustUyariPayi(d: {
  uyari: boolean;
  uyariH?: number | null;
  hata: boolean;
  hataH?: number | null;
  izin: boolean;
  izinH?: number | null;
}): number {
  return (
    (d.uyari ? olculenPay(d.uyariH, UYARI_SATIRI_MIN) : 0) +
    (d.hata ? olculenPay(d.hataH, HATA_SATIRI_MIN) : 0) +
    (d.izin ? olculenPay(d.izinH, IZIN_UYARISI_MIN) : 0)
  );
}

/**
 * #1032 KK11: satırın ölçülen yüksekliği. Satır kaybolunca ölçüm en küçüğe döner; yeniden göründüğünde
 * ilk çizimde eski (büyük) ölçüm kullanılmaz.
 */
export function useOlculenYukseklik(gorunur: boolean, min: number): [number, (e: LayoutChangeEvent) => void] {
  const [h, setH] = useState(min);
  // Görünürlük değişince ölçüm render sırasında sıfırlanır (effect'te değil; React'in "önceki prop" kalıbı).
  const [oncekiGorunur, setOncekiGorunur] = useState(gorunur);
  if (oncekiGorunur !== gorunur) {
    setOncekiGorunur(gorunur);
    if (!gorunur) setH(min);
  }
  const onLayout = useCallback((e: LayoutChangeEvent) => setH(e.nativeEvent.layout.height), []);
  return [h, onLayout];
}

export type HaritaUyarisiAnahtari =
  | 'program.yuruyusYolSinir'
  | 'program.yuruyusYolHata'
  | 'program.yuruyusSinir'
  | 'program.yuruyusHata'
  | 'program.yolCizgisiHata';

/** #926 KK4 / #1025 KK3 / #1032 KK7: Plan haritası uyarı satırının metin anahtarı (yoksa null). */
export function haritaUyarisiAnahtari(d: { matrisHata: boolean; matrisSiniri: boolean; yolCizgisiHata: boolean }): HaritaUyarisiAnahtari | null {
  if (d.matrisHata && d.yolCizgisiHata) return d.matrisSiniri ? 'program.yuruyusYolSinir' : 'program.yuruyusYolHata';
  if (d.matrisHata) return d.matrisSiniri ? 'program.yuruyusSinir' : 'program.yuruyusHata';
  return d.yolCizgisiHata ? 'program.yolCizgisiHata' : null;
}
