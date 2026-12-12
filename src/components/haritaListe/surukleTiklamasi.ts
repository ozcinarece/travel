// #1440 KK1: web'de alt sayfa sürüklenip bırakılınca tarayıcı, işaretçinin basıldığı öğeye bir `click` daha gönderir (fare her
// zaman; Gesture Handler işaretçiyi o öğeye yakaladığı için bırakma yeri fark etmez). react-native-web `Pressable` `onPress`'i bu
// `click`ten çağırır: tutamaktan kısa → tam sürüklenen sayfa bırakılınca tutamağın dokunma eylemi (`basliktaDokun`) çalışıp sayfayı
// tam → yarım geri indiriyordu; satırdan sürüklemede kart açılıyor, karttan sürüklemede "Ekle" basılıyordu. Sürükleme
// etkinleştiyse (Gesture Handler `onStart`) ardından gelen `click` sayfanın kabında, yakalama evresinde durdurulur; dokunma
// (sürükleme etkinleşmeden bırakma) ve klavye / ekran okuyucu etkinleştirmesi (`detail` 0) olduğu gibi geçer.
// Native'de etkinleşen jest dokunuşu zaten iptal eder (Pressable `onPress` gelmez); orada dinleyici kurulmaz.
import { useEffect, type RefObject } from 'react';
import { Platform } from 'react-native';

/** Sürüklemenin etkinleşip etkinleşmediği (Reanimated paylaşılan değeri ya da eşdeğeri). */
export type SurukleBayragi = { get(): boolean; set(v: boolean): void };

/** `dugum`e sürükleme sonrası `click`i yutan yakalama dinleyicisi kurar; kaldırma işlevini döndürür. */
export function surukleTiklamasiniYut(dugum: EventTarget, suruklendi: SurukleBayragi): () => void {
  const dinle = (e: Event) => {
    const sonra = suruklendi.get();
    suruklendi.set(false);
    if (!sonra || (e as MouseEvent).detail === 0) return;
    e.stopPropagation();
    e.preventDefault();
  };
  dugum.addEventListener('click', dinle, true);
  return () => dugum.removeEventListener('click', dinle, true);
}

/** Yalnız web: `ref`in DOM düğümüne `surukleTiklamasiniYut` kurar. */
export function useSurukleTiklamasiniYut(ref: RefObject<unknown>, suruklendi: SurukleBayragi) {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const dugum = ref.current as EventTarget | null;
    if (!dugum || typeof dugum.addEventListener !== 'function') return;
    return surukleTiklamasiniYut(dugum, suruklendi);
  }, [ref, suruklendi]);
}
