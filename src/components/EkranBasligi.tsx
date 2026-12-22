import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { t } from '@/i18n';
import { baslikStili, bosluk, renk, yazi } from '@/theme';

type Props = { baslik: string; alt?: string; geri?: () => void; sag?: ReactNode };

export function EkranBasligi({ baslik, alt, geri, sag }: Props) {
  return (
    <View style={stil.satir}>
      {geri ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('genel.geri')} onPress={geri} style={stil.geri}>
          <Text style={stil.geriIsaret}>‹</Text>
        </Pressable>
      ) : null}
      <View style={stil.metinler}>
        {/* #868 KK5: büyük yazı ayarında başlık en çok 1,3 kat büyür; satır yüksekliği (31) taşmaz. */}
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={stil.baslik}>
          {baslik}
        </Text>
        {alt ? <Text style={stil.alt}>{alt}</Text> : null}
      </View>
      {sag}
    </View>
  );
}

const stil = StyleSheet.create({
  satir: {
    paddingHorizontal: bosluk.kenar,
    paddingTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  geri: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: renk.yuzey,
    alignItems: 'center',
    justifyContent: 'center',
  },
  geriIsaret: { fontFamily: yazi.kalin, fontSize: 24, lineHeight: 26, color: renk.metin, marginTop: -2 },
  metinler: { flex: 1, gap: 2 },
  // #136: ekran başlığı Figtree 800 (kanvas ölçek 32; satır içi başlıkta 28).
  baslik: { ...baslikStili(28), lineHeight: 31, color: renk.metin },
  alt: { fontFamily: yazi.normal, fontSize: 13, color: renk.ikincil },
});
