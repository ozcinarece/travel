// #763 KK1: seçim modu ekranı tümden değiştirir (liste ekrandan kalkar). Moddan çıkınca liste eski kaydırma yerine dönsün diye
// son kaydırma yeri (kaydırma bitince) tutulur; liste yeniden çizilip içerik boyu belli olunca oraya kaydırılır (animasyonsuz).
// Silmeden sonra liste kısaldıysa yer içerik boyuyla sınırlanır (iOS programla kaydırmayı kendisi sınırlamaz).
import { useEffect, useRef } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native';

export function useKaydirmaYeri(modAcik: boolean) {
  const ref = useRef<ScrollView>(null);
  const y = useRef(0);
  const gorunur = useRef(0);
  const donulecek = useRef(false);
  useEffect(() => {
    if (modAcik) donulecek.current = y.current > 0;
  }, [modAcik]);
  const yerTut = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    y.current = e.nativeEvent.contentOffset.y;
  };
  return {
    ref,
    onScrollEndDrag: yerTut,
    onMomentumScrollEnd: yerTut,
    onLayout: (e: LayoutChangeEvent) => {
      gorunur.current = e.nativeEvent.layout.height;
    },
    onContentSizeChange: (_w: number, h: number) => {
      if (!donulecek.current) return;
      donulecek.current = false;
      ref.current?.scrollTo({ y: Math.max(0, Math.min(y.current, h - gorunur.current)), animated: false });
    },
  };
}
