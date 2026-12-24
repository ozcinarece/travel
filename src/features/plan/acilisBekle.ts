// #689 KK3: "Planın hazır" kartı açılışta zıplamasın. Davet satırı üye listesine, kapak şehir kapakları listesine bağlı; biri
// sonradan gelirse kartın boyu değişiyor ya da kapak yer tutucudan fotoğrafa atlıyor. Ekran, ikisi de hazır olunca açılır; en çok
// `ACILIS_BEKLEME_MS` beklenir, sonra mevcut halle açılır. Bir kez açılan ekran veri yeniden yüklenince kapanmaz.
import { useEffect, useState } from 'react';

export const ACILIS_BEKLEME_MS = 1000;

/** `istek` (ekran açılmak isteniyor) varken veri hazırsa ya da süre dolduysa true; istek kalkınca sıfırlanır. */
export function useAcilisBekle(istek: boolean, hazir: boolean, ms = ACILIS_BEKLEME_MS): boolean {
  // Açılan istek: süre dolduğunda ya da veri geldiğinde kilitlenir; istek kalkınca (ekran kapandı) bırakılır.
  const [acilan, setAcilan] = useState<boolean>(istek && hazir);
  const [oncekiIstek, setOncekiIstek] = useState(istek);
  if (istek !== oncekiIstek) {
    setOncekiIstek(istek);
    setAcilan(istek && hazir);
  } else if (istek && hazir && !acilan) setAcilan(true);
  useEffect(() => {
    if (!istek || acilan) return;
    const z = setTimeout(() => setAcilan(true), ms);
    return () => clearTimeout(z);
  }, [istek, acilan, ms]);
  return istek && acilan;
}
