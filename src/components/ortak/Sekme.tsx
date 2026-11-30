// #361 KK6 → #395 (UX önerileri kanvası, `Ana_v5_Var` · `Sayfa_v5_Kaydettiklerim`): altı çizili sekmeler. Seçili 700 Lacivert
// ve 2 px alt çizgi; değilse 500 ikincil. Satırın altında 1 px ince çizgi. Ana sayfada 14 px / 20 aralık, Kaydettiklerim'de
// 15 px / 24 aralık (kanvas). Dokunma alanı 44 px.
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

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

/**
 * Sekmelerin satırı: 16 px kenar, altında 1 px çizgi. #421 KK3: sekmeler sığmazsa "…" ile kesilmez, satır yatay kayar
 * (kaydırma çubuğu gizli); sığıyorsa görünüm aynı.
 */
export function SekmeSatiri({ children, aralik = 20 }: { children: ReactNode; aralik?: number }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.satir} contentContainerStyle={[s.satirIc, { gap: aralik }]} accessibilityRole="tablist">
      {children}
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
