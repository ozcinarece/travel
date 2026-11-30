// #361 KK6 → #395 (UX önerileri kanvası, `Ana_v5_Var` · `Sayfa_v5_Kaydettiklerim`): altı çizili sekmeler. Seçili 700 Lacivert
// ve 2 px alt çizgi; değilse 500 ikincil. Satırın altında 1 px ince çizgi. Ana sayfada 14 px / 20 aralık, Kaydettiklerim'de
// 15 px / 24 aralık (kanvas). Dokunma alanı 44 px.
import { Children, isValidElement, useEffect, useRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { anaV5, minDokunma, renk, yazi } from '@/theme';

type Props = {
  baslik: string;
  /** Ekran okuyucu için uzun ad (#386 onay notu 1). */
  etiket?: string;
  secili: boolean;
  onPress: () => void;
  /** Yazı boyutu (px); varsayılan 14 (ana sayfa). */
  boyut?: number;
  /** #758: seçili alt çizginin kalınlığı (px); varsayılan 2. */
  cizgi?: number;
};

export function Sekme({ baslik, etiket, secili, onPress, boyut = 14, cizgi }: Props) {
  return (
    <Pressable accessibilityRole="tab" accessibilityLabel={etiket ?? baslik} accessibilityState={{ selected: secili }} onPress={onPress} style={[s.sekme, secili && s.sekmeSecili, cizgi !== undefined && { borderBottomWidth: cizgi }]}>
      <Text style={[s.metin, { fontSize: boyut }, secili && s.metinSecili]} numberOfLines={1}>
        {baslik}
      </Text>
    </Pressable>
  );
}

/** Satır kenarı (px): seçili sekme görünür alana getirilirken kenarla birlikte gelir. */
const KENAR = 16;

/**
 * #421: seçili sekmeyi görünür alana getiren kaydırma (x). Sekme zaten tümüyle görünüyorsa `null` (kaydırma yok).
 * `x`/`genislik` sekmenin içerikteki yeri, `kaydirma` satırın şimdiki kaydırması, `gorunen` satırın genişliği.
 */
export function seciliKaydirma(x: number, genislik: number, kaydirma: number, gorunen: number): number | null {
  if (gorunen <= 0) return null;
  if (x - KENAR < kaydirma) return Math.max(0, x - KENAR);
  if (x + genislik + KENAR > kaydirma + gorunen) return x + genislik + KENAR - gorunen;
  return null;
}

/**
 * Sekmelerin satırı: 16 px kenar, altında 1 px çizgi. #421 KK3: sekmeler sığmazsa "…" ile kesilmez, satır yatay kayar
 * (kaydırma çubuğu gizli); sığıyorsa görünüm aynı. Seçili sekme (`secili` prop'u) ilk açılışta ve değişince görünür alana
 * kaydırılır. `etiket`: sekme listesinin ekran okuyucu adı.
 */
export function SekmeSatiri({ children, aralik = 20, etiket }: { children: ReactNode; aralik?: number; etiket?: string }) {
  const ref = useRef<ScrollView>(null);
  const yerler = useRef<Record<number, { x: number; w: number }>>({});
  const kaydirma = useRef(0);
  const gorunen = useRef(0);
  const ogeler = Children.toArray(children);
  const secili = ogeler.findIndex((o) => isValidElement<{ secili?: boolean }>(o) && o.props.secili === true);

  const getir = () => {
    const yer = yerler.current[secili];
    if (!yer) return;
    const hedef = seciliKaydirma(yer.x, yer.w, kaydirma.current, gorunen.current);
    if (hedef !== null) ref.current?.scrollTo({ x: hedef, animated: true });
  };
  // Yalnız seçim değişince; yerleşim gelince onLayout çağırır.
  useEffect(getir, [secili]);

  return (
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={false}
      scrollEventThrottle={64}
      onScroll={(e) => (kaydirma.current = e.nativeEvent.contentOffset.x)}
      onLayout={(e) => {
        gorunen.current = e.nativeEvent.layout.width;
        getir();
      }}
      style={s.satir}
      contentContainerStyle={[s.satirIc, { gap: aralik }]}
      accessibilityRole="tablist"
      accessibilityLabel={etiket}>
      {ogeler.map((o, i) => (
        <View
          key={isValidElement(o) && o.key != null ? o.key : i}
          onLayout={(e) => {
            yerler.current[i] = { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width };
            if (i === secili) getir();
          }}>
          {o}
        </View>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  // Yatay ScrollView varsayılanı flexGrow 1: dikey yerleşimde satır uzamasın.
  satir: { flexGrow: 0, flexShrink: 0, borderBottomWidth: 1, borderBottomColor: anaV5.cizgi },
  satirIc: { paddingHorizontal: 16, flexDirection: 'row' },
  sekme: { height: minDokunma, minWidth: 44, justifyContent: 'center', alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent', flexShrink: 0 },
  sekmeSecili: { borderBottomColor: renk.metin },
  metin: { fontFamily: yazi.orta, color: anaV5.ikincil },
  metinSecili: { fontFamily: yazi.kalin, color: renk.metin },
});
