// #763 KK1: seçim modu ekranı tümden değiştirir (liste ekrandan kalkar). Moddan çıkınca liste eski kaydırma yerine dönsün diye
// son kaydırma yeri tutulur; liste yeniden çizilip içerik boyu belli olunca oraya kaydırılır (animasyonsuz).
import { useEffect, useRef } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native';

export function useKaydirmaYeri(modAcik: boolean) {
  const ref = useRef<ScrollView>(null);
  const y = useRef(0);
  const donulecek = useRef(false);
  useEffect(() => {
    if (modAcik) donulecek.current = y.current > 0;
  }, [modAcik]);
  return {
    ref,
    scrollEventThrottle: 16,
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      y.current = e.nativeEvent.contentOffset.y;
    },
    onContentSizeChange: () => {
      if (!donulecek.current) return;
      donulecek.current = false;
      ref.current?.scrollTo({ y: y.current, animated: false });
    },
  };
}
