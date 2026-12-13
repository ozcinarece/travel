import { StyleSheet, Text, type LayoutChangeEvent, type StyleProp, type TextStyle } from 'react-native';

import { UYARI_SATIRI_MIN } from '@/features/program/uyariSatiri';
import { useOlayDuyurusu, webCanliBolge } from '@/lib/duyuru';
import { renk, yazi } from '@/theme';

/**
 * #1025 KK4 / #1032 KK9: Plan haritası uyarı satırı (yürüyüş süreleri / yol çizgisi). Büyük yazı boyutunda
 * birden çok satıra inebilir ve kesilmez (numberOfLines yok); en az 20 pt. Yüksekliği onLayout ile bildirir,
 * liste payı bu ölçümden hesaplanır.
 * #1297 KK1: satır görünür olunca ve metni değişince ekran okuyucuya bir kez duyurulur (#403 kalıbı): native'de
 * `useOlayDuyurusu`, web'de `aria-live="polite"`. Satır yalnız gövde açıkken çizilir; görünmeyen satır duyurulmaz.
 */
export function HaritaUyariSatiri({ metin, onLayout, style }: { metin: string; onLayout?: (e: LayoutChangeEvent) => void; style?: StyleProp<TextStyle> }) {
  useOlayDuyurusu(metin);
  return (
    <Text testID="harita-uyari-satiri" style={[s.metin, style]} onLayout={onLayout} {...webCanliBolge}>
      {metin}
    </Text>
  );
}

const s = StyleSheet.create({
  metin: { fontFamily: yazi.normal, fontSize: 11, color: renk.ikincil, paddingTop: 6, minHeight: UYARI_SATIRI_MIN },
});
