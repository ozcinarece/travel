// #141 KK4 (kanvas 13): satırı sola kaydır → altta kırmızı "Çıkar" (92 px). Yarıdan fazla çekilirse açık kalır; dokununca
// kapanır. Dikey kaydırmayla çakışmasın diye yalnız belirgin yatay hareket yakalanır.
// #800 KK3/KK6: Çanta satırları da kullanır — düğme metni ("Sil", "Bu geziden çıkar"), genişliği ve köşesi verilebilir.
// #817 (kanvas r40 `Canta_v21_Ver` 2 · `Canta_v21_Ortak` 6a): `ek` — çıkar düğmesinin soluna ikinci düğme ("Ver", 92 px Gece,
// yalnız yazı); `ikon` false: çöp ikonsuz yalnız yazı (ortak satırda "Sil").
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Ikon } from '@/components/ui/Ikon';
import { useHareketiAzalt, YAY } from '@/lib/hareket';
import { t } from '@/i18n';
import { renk, yazi } from '@/theme';

const GENISLIK = 92;

/** Çıkar düğmesinin solundaki ikinci düğme: yalnız yazı (13/800 beyaz), verilen zemin ve genişlikte. */
export type KaydirmaEki = { metin: string; zemin: string; genislik: number; onPress: () => void };

type Props = { children: ReactNode; onCikar: () => void; etiket: string; metin?: string; genislik?: number; kose?: number; ek?: KaydirmaEki; ikon?: boolean };

export function KaydirilirSatir({ children, onCikar, etiket, metin = t('listem.cikar'), genislik: cikarGenislik = GENISLIK, kose = 14, ek, ikon = true }: Props) {
  // #921: yerleşme hareket dosyasının sekmeyen yayıyla, UI iş parçacığında; hareketi azaltta anında.
  const x = useSharedValue(0);
  const azalt = useHareketiAzalt();
  // Kaydırma işleyicisi bir kez kurulur; ayarın son hali buradan okunur.
  const azaltRef = useRef(azalt);
  useEffect(() => {
    azaltRef.current = azalt;
  }, [azalt]);
  const kayma = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const acik = useRef(false);
  // Açıkken satırın kaydığı toplam genişlik (ek varsa iki düğme).
  const genislik = cikarGenislik + (ek?.genislik ?? 0);
  const yerles = (ac: boolean) => {
    acik.current = ac;
    const hedef = ac ? -genislik : 0;
    x.set(azaltRef.current ? hedef : withSpring(hedef, YAY.sayfa));
  };
  // Ref yalnız jest işleyicilerinin içinde okunur (render sırasında değil).
  const pan = useMemo(
    () =>
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderMove: (_e, g) => x.set(Math.min(0, Math.max(-genislik * 1.4, (acik.current ? -genislik : 0) + g.dx))),
        onPanResponderRelease: (_e, g) => yerles((acik.current ? -genislik : 0) + g.dx < -genislik / 2),
        onPanResponderTerminate: () => yerles(acik.current),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [x, genislik],
  );
  return (
    <View style={[s.kap, { borderRadius: kose }, ek ? { backgroundColor: ek.zemin } : null]}>
      {ek ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${ek.metin} · ${etiket}`}
          onPress={() => {
            yerles(false);
            ek.onPress();
          }}
          style={[s.cikar, { right: cikarGenislik, width: ek.genislik, backgroundColor: ek.zemin }]}>
          <Text style={s.cikarMetin} numberOfLines={2}>
            {ek.metin}
          </Text>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${metin} · ${etiket}`}
        onPress={() => {
          yerles(false);
          onCikar();
        }}
        style={[s.cikar, s.cikarZemin, { width: cikarGenislik }]}>
        {ikon ? <Ikon ad="cop" boyut={18} renk={renk.zemin} kalinlik={2.4} /> : null}
        <Text style={s.cikarMetin} numberOfLines={2}>
          {metin}
        </Text>
      </Pressable>
      <Animated.View style={[s.on, kayma]} {...pan.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  kap: { backgroundColor: renk.uyari, overflow: 'hidden' },
  cikar: { position: 'absolute', right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 6 },
  cikarZemin: { backgroundColor: renk.uyari },
  cikarMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.zemin, textAlign: 'center' },
  on: { backgroundColor: renk.zemin },
});
