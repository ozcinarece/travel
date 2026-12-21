// #1440 KK1: web'de alt sayfa sürüklenip bırakılınca tarayıcı, işaretçinin basıldığı öğeye bir `click` daha gönderir (fare her
// zaman; Gesture Handler işaretçiyi o öğeye yakaladığı için bırakma yeri fark etmez). react-native-web `Pressable` `onPress`'i bu
// `click`ten çağırır: tutamaktan kısa → tam sürüklenen sayfa bırakılınca tutamağın dokunma eylemi (`basliktaDokun`) çalışıp sayfayı
// tam → yarım geri indiriyordu; satırdan sürüklemede kart açılıyor, karttan sürüklemede "Ekle" basılıyordu. Sürükleme
// etkinleştiyse (Gesture Handler `onStart`) ardından gelen `click` sayfanın kabında, yakalama evresinde durdurulur; dokunma
// (sürükleme etkinleşmeden bırakma) ve klavye / ekran okuyucu etkinleştirmesi (`detail` 0) olduğu gibi geçer.
// Native'de etkinleşen jest dokunuşu zaten iptal eder (Pressable `onPress` gelmez); orada dinleyici kurulmaz.
// #1459 KK1: parmakla sürüklemede tarayıcı bırakıştan sonra `click` göndermez; bayrak açık kalınca işaretçisiz gelen ilk
// etkinleştirme (ekran okuyucu `detail` ≥ 1) yutuluyordu. Bırakıştan (`pointerup` / `pointercancel`) `BIRAKIS_TIK_MS` sonra
// bayrak kendiliğinden iner. Fareyle `click`, `pointerup` → `mouseup` ile aynı görevde gönderilir; zamanlayıcı ondan önce çalışamaz. Yeni basış bekleyen
// indirmeyi iptal eder (sıradaki sürüklemenin bayrağını o indirmesin).
import { useEffect, type RefObject } from 'react';
import { Platform } from 'react-native';

/** Sürüklemenin etkinleşip etkinleşmediği (Reanimated paylaşılan değeri ya da eşdeğeri). */
export type SurukleBayragi = { get(): boolean; set(v: boolean): void };

/** #1459 KK1: bırakıştan sonra sürükleme bayrağının açık kaldığı en uzun süre (ms); tarayıcının `click`i bunun çok içinde gelir. */
export const BIRAKIS_TIK_MS = 300;

/** `dugum`e sürükleme sonrası `click`i yutan yakalama dinleyicisi kurar; kaldırma işlevini döndürür. */
export function surukleTiklamasiniYut(dugum: EventTarget, suruklendi: SurukleBayragi): () => void {
  let indir: ReturnType<typeof setTimeout> | null = null;
  const bekleyeniIptal = () => {
    if (indir !== null) clearTimeout(indir);
    indir = null;
  };
  const dinle = (e: Event) => {
    const sonra = suruklendi.get();
    suruklendi.set(false);
    if (!sonra || (e as MouseEvent).detail === 0) return;
    e.stopPropagation();
    e.preventDefault();
  };
  const birakti = () => {
    bekleyeniIptal();
    indir = setTimeout(() => {
      indir = null;
      suruklendi.set(false);
    }, BIRAKIS_TIK_MS);
  };
  dugum.addEventListener('click', dinle, true);
  dugum.addEventListener('pointerdown', bekleyeniIptal, true);
  dugum.addEventListener('pointerup', birakti, true);
  dugum.addEventListener('pointercancel', birakti, true);
  return () => {
    bekleyeniIptal();
    dugum.removeEventListener('click', dinle, true);
    dugum.removeEventListener('pointerdown', bekleyeniIptal, true);
    dugum.removeEventListener('pointerup', birakti, true);
    dugum.removeEventListener('pointercancel', birakti, true);
  };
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
