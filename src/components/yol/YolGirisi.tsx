// #737 KK1: seyahat sayfasında "Nasıl gidelim?" girişi. Girişin kendi görünümü kanvasta yok (tasarım bekliyor); aynı sayfadaki
// "Listem" satırının biçimiyle (`ListemSatiriV7`: 44 pt satır, alt çizgi, sağda ›) ve kanvastaki araba ikonuyla kuruldu.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Ikon } from '@/components/ui/Ikon';
import { t } from '@/i18n';
import { anaV5, renk, yazi } from '@/theme';

export function YolGirisSatiri({ alt, onPress }: { alt: string | null; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={s.satir}>
      <Ikon ad="arabaV7p" boyut={20} renk={renk.ana} kalinlik={2} />
      <View style={s.metin}>
        <Text style={s.baslik}>{t('yol.baslik')}</Text>
        {alt ? (
          <Text style={s.alt} numberOfLines={1}>
            {alt}
          </Text>
        ) : null}
      </View>
      <Ikon ad="ileri" boyut={18} renk={anaV5.ok} kalinlik={2.4} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 44, borderBottomWidth: 1, borderBottomColor: anaV5.cizgi },
  metin: { flex: 1, gap: 1 },
  baslik: { fontFamily: yazi.kalin, fontSize: 15, color: renk.metin },
  alt: { fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil },
});
