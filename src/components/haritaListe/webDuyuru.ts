// #1376 KK5: web'in görünmez canlı bölgesi (`aria-live`) yalnız metni değişince okur; aynı metin art arda gelince (iki "Açılıyor")
// okunmaz. Her duyuruda bölge önce boşaltılır, kısa bir süre sonra metin yazılır: ekran okuyucu aynı metni de yeniden okur.
// Ayrı dosya: yalnız `HaritaListe` kullanır (davet girişi paketine girmez, #550 KK2).
import { useCallback, useEffect, useRef, useState } from 'react';

/** Boşaltma ile yazma arası (ekran okuyucu boş bölgeyi ayrı değişiklik olarak görsün). */
export const YENIDEN_YAZMA_MS = 100;

/** [bölgedeki metin, duyur]. `duyur` sabit; yalnız web'de çağrılır. */
export function useWebCanliBolge(): [string, (metin: string) => void] {
  const [metin, setMetin] = useState('');
  const zaman = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(zaman.current), []);
  const duyur = useCallback((yeni: string) => {
    clearTimeout(zaman.current);
    setMetin('');
    zaman.current = setTimeout(() => setMetin(yeni), YENIDEN_YAZMA_MS);
  }, []);
  return [metin, duyur];
}
