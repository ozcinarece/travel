// #1307 KK1 · KK3 · KK4: ekran içinden açılan modal bir sayfanın perdesi seyahat sekmelerinin alt çubuğunu (`SeyahatMenusu`) da
// örter. Sekme çubuğu ekranın dışında (`Tabs`'ın `tabBar`'ı); ekran perdenin rengini bu bağlamla sekme düzenine bildirir, düzen
// çubuğun üstüne aynı perdeyi çizer ve çubuğu dokunuşa / ekran okuyucuya kapatır. Sekme düzeni dışında (ör. sihirbaz) bağlam yok:
// bildirim bir şey yapmaz.
import { createContext, memo, useContext, useEffect, useState } from 'react';
import { StyleSheet, type ColorValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { SURE, useHareketiAzalt, zamanlama } from '@/ui/hareket';

type Bildir = (perde: ColorValue | null) => void;

const SekmePerdesiBaglami = createContext<Bildir | null>(null);

export const SekmePerdesiSaglayici = SekmePerdesiBaglami.Provider;

/** Ekran: perde açıkken rengi (`null`: kapalı). Ekran kalkınca perde kapanır. */
export function useSekmePerdesi(perde: ColorValue | null) {
  const bildir = useContext(SekmePerdesiBaglami);
  useEffect(() => {
    if (!bildir) return;
    bildir(perde);
    return () => bildir(null);
  }, [bildir, perde]);
}

/**
 * Solarak gelen / giden perde (dokunuş almaz). #921: `HareketliModal`'ın perdesiyle aynı süre ve eğri — 200 ms solarak gelir
 * (hareketi azaltta `CekilenSayfa`'nın solmasıyla aynı 150 ms), kapanırken modalla birlikte 200 ms solar; kapanış bitince kalkar.
 * `memo`: üst ekran (harita, sekme çubuğu) her çizildiğinde yeniden çizilmez (#965). `onKapandi`: kapanış solması bitip perde
 * kalkınca (üstünde kalması gereken katman o zamana kadar üstte tutulur); sabit bir işlev verilmeli.
 */
export const SolanPerde = memo(function SolanPerde({
  renk,
  style,
  testID,
  onKapandi,
}: {
  renk: ColorValue | null;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  onKapandi?: () => void;
}) {
  const azalt = useHareketiAzalt();
  const acik = renk != null;
  // Kapanırken son renk tutulur (solma bitene kadar).
  const [son, setSon] = useState<ColorValue | null>(renk);
  const [onceki, setOnceki] = useState(renk);
  if (renk !== onceki) {
    setOnceki(renk);
    if (renk != null) setSon(renk);
  }
  const deger = useSharedValue(0);
  useEffect(() => {
    if (acik) {
      deger.set(withTiming(1, zamanlama(azalt ? SURE.azalt : SURE.karartma, 'solma')));
      return;
    }
    const kaldir = () => {
      setSon(null);
      onKapandi?.();
    };
    deger.set(
      withTiming(0, zamanlama(SURE.kapanis, 'solma'), (bitti) => {
        // `runOnJS` (Reanimated): jest taklidinde eşzamanlı (`HareketliModal` ile aynı).
        if (bitti) runOnJS(kaldir)();
      }),
    );
    // `azalt` yalnız açılışta okunur: ayar perde açıkken değişirse perde yeniden solmaz.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acik, deger, onKapandi]);
  const stil = useAnimatedStyle(() => ({ opacity: deger.value }));
  const gorunen = acik ? renk : son;
  if (gorunen == null) return null;
  return <Animated.View testID={testID} style={[StyleSheet.absoluteFill, { backgroundColor: gorunen, pointerEvents: 'none' }, style, stil]} />;
});
