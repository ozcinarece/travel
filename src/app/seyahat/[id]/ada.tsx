// #1562: 3B ada haritası (Ece 16 Aralık: normal haritaya alternatif, diğeri gitmez). Sayfa `public/ada/{il}.html`; uygulamada
// WebView, web'de iframe. Normal (Google) harita yerinde kalır; bu ekran yalnız Gezi sayfasındaki satırdan açılır.
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Ikon } from '@/components/ui/Ikon';
import { AdaGorunumu } from '@/features/ada/AdaGorunumu';
import { adaAdresi, adaIli } from '@/features/ada/adres';
import { t } from '@/i18n';
import { renk, yazi } from '@/theme';

// Ada sayfasının deniz zemini; yüklenirken beyaz parlamasın.
const DENIZ = '#1e4a58';

export default function AdaEkrani() {
  const { il } = useLocalSearchParams<{ il?: string }>();
  const ust = useSafeAreaInsets().top;
  const ada = adaIli(il);
  const adres = ada ? adaAdresi(ada, Platform.OS === 'web') : null;
  return (
    <View style={[s.ekran, { paddingTop: ust }]}>
      {/* Koyu deniz zemini: durum çubuğu simgeleri açık (kökte koyu). */}
      <StatusBar style="light" />
      <View style={s.ustBar}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('ada.geri')} hitSlop={10} onPress={() => router.back()} style={s.geri}>
          <Ikon ad="geri" boyut={22} renk={renk.zemin} />
        </Pressable>
        <Text style={s.baslik} numberOfLines={1}>
          {t('ada.baslik')}
        </Text>
      </View>
      {adres ? (
        <AdaGorunumu adres={adres} zemin={DENIZ} />
      ) : (
        <View style={s.bos}>
          <Text style={s.bosMetin}>{t('ada.yok')}</Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: DENIZ },
  ustBar: { height: 48, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 4 },
  geri: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  baslik: { flex: 1, fontFamily: yazi.kalin, fontSize: 16, color: renk.zemin },
  bos: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  bosMetin: { fontFamily: yazi.normal, fontSize: 15, color: renk.zemin, textAlign: 'center' },
});
