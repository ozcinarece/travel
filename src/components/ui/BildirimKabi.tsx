// #921 KK1 · KK3 · KK5: bildirimlerin (toast, geri al bandı, güne yerleştir, çanta bandı) ortak kabı. Alttan 220 ms'de
// solarak girer, 180 ms'de solarak çıkar (Reanimated düzen animasyonu, UI iş parçacığında; değerler `@/lib/hareket`).
// Hareketi azalt açıksa kayma yok, kısa solma.
import type { ComponentProps } from 'react';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';

import { BILDIRIM_KAYMA, SURE, ZAMAN, useHareketiAzalt } from '@/lib/hareket';

/** Bildirimin girişi: alttan `BILDIRIM_KAYMA` pt, saydamdan; hareketi azaltta yalnız solma. */
export function bildirimGirisi(azalt: boolean) {
  if (azalt) return FadeIn.duration(SURE.azaltilmis);
  return FadeInDown.duration(ZAMAN.bildirimGiris.duration)
    .easing(ZAMAN.bildirimGiris.easing)
    .withInitialValues({ opacity: 0, transform: [{ translateY: BILDIRIM_KAYMA }] });
}

/** Bildirimin çıkışı: solarak. */
export function bildirimCikisi(azalt: boolean) {
  return azalt ? FadeOut.duration(SURE.azaltilmis) : FadeOut.duration(ZAMAN.bildirimCikis.duration).easing(ZAMAN.bildirimCikis.easing);
}

export function BildirimKabi(p: Omit<ComponentProps<typeof Animated.View>, 'entering' | 'exiting'>) {
  const azalt = useHareketiAzalt();
  return <Animated.View {...p} entering={bildirimGirisi(azalt)} exiting={bildirimCikisi(azalt)} />;
}
