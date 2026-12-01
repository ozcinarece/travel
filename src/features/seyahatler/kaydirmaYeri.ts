// #763 KK1: seçim modu ekranı tümden değiştirir (liste ekrandan kalkar). Moddan çıkınca liste eski kaydırma yerine dönsün diye
// son kaydırma yeri (kaydırma bitince) tutulur; liste yeniden çizilip içerik boyu belli olunca oraya kaydırılır (animasyonsuz).
// Silmeden sonra liste kısaldıysa yer içerik boyuyla sınırlanır (iOS programla kaydırmayı kendisi sınırlamaz).
// #794 KK4: kırpılmamış hedef saklanır. İlk içerik boyunda hedefe yetişilemediyse (kırpıldıysa) içerik büyüdükçe en çok 2 kez
// daha denenir (yalnız içerik gerçekten büyüyünce); hedefe varınca ya da kullanıcı kendisi kaydırınca denemeler biter.
import { useEffect, useRef } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native';

/** İlk deneme + içerik büyüdükçe en çok 2 deneme daha. */
const DENEME = 3;

export function useKaydirmaYeri(modAcik: boolean) {
  const ref = useRef<ScrollView>(null);
  const y = useRef(0);
  const gorunur = useRef(0);
  const hedef = useRef(0);
  const kalanDeneme = useRef(0);
  const sonBoy = useRef(0);
  useEffect(() => {
    if (!modAcik) return;
    hedef.current = y.current;
    kalanDeneme.current = y.current > 0 ? DENEME : 0;
    sonBoy.current = 0;
  }, [modAcik]);
  // Kullanıcı kendisi kaydırdı (parmakla ya da ekran okuyucuyla): kalan denemeler onun yerini ezmesin.
  const yerTut = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    kalanDeneme.current = 0;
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
      // Aynı boyla (ya da yalnız genişlik değişince) gelen olay hak yemez.
      if (kalanDeneme.current === 0 || h <= sonBoy.current) return;
      sonBoy.current = h;
      kalanDeneme.current -= 1;
      const enCok = Math.max(0, h - gorunur.current);
      if (hedef.current <= enCok) kalanDeneme.current = 0;
      ref.current?.scrollTo({ y: Math.min(hedef.current, enCok), animated: false });
    },
  };
}
