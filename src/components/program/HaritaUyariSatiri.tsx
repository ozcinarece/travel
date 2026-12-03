import { StyleSheet, Text, type LayoutChangeEvent } from 'react-native';

import { UYARI_SATIRI_MIN } from '@/features/program/uyariSatiri';
import { renk, yazi } from '@/theme';

/**
 * #1025 KK4 / #1032 KK9: Plan haritası uyarı satırı (yürüyüş süreleri / yol çizgisi). Büyük yazı boyutunda
 * birden çok satıra inebilir ve kesilmez (numberOfLines yok); en az 20 pt. Yüksekliği onLayout ile bildirir,
 * liste payı bu ölçümden hesaplanır.
 */
export function HaritaUyariSatiri({ metin, onLayout }: { metin: string; onLayout?: (e: LayoutChangeEvent) => void }) {
  return (
    <Text testID="harita-uyari-satiri" style={s.metin} onLayout={onLayout}>
      {metin}
    </Text>
  );
}

const s = StyleSheet.create({
  metin: { fontFamily: yazi.normal, fontSize: 11, color: renk.ikincil, paddingTop: 6, minHeight: UYARI_SATIRI_MIN },
});
