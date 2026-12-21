// #345 KK4 (kanvas 29i · E): kapak atfına dokununca açılan "Fotoğraf hakkında" penceresi (KapakAtfi'den ayrıldı; görünüm
// aynı). #667 KK2: ayrı dosyada, çünkü web davet sayfasının küçük paketi pencereyi (AltPencere, gesture-handler) ancak atfa
// dokunulunca indirir (`KapakAtfiPenceresi.web.tsx`); uygulamada doğrudan içe aktarılır (`KapakAtfiPenceresi.tsx`).
import * as WebBrowser from 'expo-web-browser';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AltPencere } from '@/components/ui/AltPencere';
import { kaynakSatiriAnahtari, type KapakAtfi as Atif } from '@/features/icerik/kapakAtfi';
import { t } from '@/i18n';
import { renk, yazi } from '@/theme';

export type KapakAtfiPenceresiProps = { atif: Atif; acik: boolean; onKapat: () => void };

export default function KapakAtfiPenceresiIcerik({ atif, acik, onKapat }: KapakAtfiPenceresiProps) {
  // #1574 B2c: Commons ve Flickr fotoğrafında "<kaynak>'tan, küçültülerek kullanıldı".
  const kaynakSatiri = kaynakSatiriAnahtari(atif);
  return (
    <AltPencere acik={acik} onKapat={onKapat} kapatEtiketi={t('kapak.kapat')}>
      <View style={{ gap: 10 }}>
        <Text accessibilityRole="header" style={s.pencereBaslik}>
          {t('kapak.pencereBaslik')}
        </Text>
        <Text style={s.pencereMetin}>
          {atif.yazar}
          {atif.lisans ? (
            <>
              {' · '}
              <Text style={{ fontFamily: yazi.kalin }}>{atif.lisans}</Text>
            </>
          ) : null}
          {kaynakSatiri ? `\n${t(kaynakSatiri)}` : null}
        </Text>
      </View>
      <Pressable
        accessibilityRole="link"
        onPress={() => {
          onKapat();
          if (atif.kaynak_url) WebBrowser.openBrowserAsync(atif.kaynak_url).catch(() => {});
        }}
        style={({ pressed }) => [s.kaynak, pressed && { opacity: 0.85 }]}>
        <Text style={s.kaynakMetin}>{t('kapak.kaynakAc')}</Text>
        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={renk.ana} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <Path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />
        </Svg>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onKapat} style={s.kapat}>
        <Text style={s.kapatMetin}>{t('kapak.kapat')}</Text>
      </Pressable>
    </AltPencere>
  );
}

const s = StyleSheet.create({
  pencereBaslik: { fontFamily: yazi.ekstra, fontSize: 18, color: renk.metin },
  pencereMetin: { fontFamily: yazi.normal, fontSize: 14, lineHeight: 21, color: renk.govde },
  kaynak: { height: 48, borderRadius: 14, backgroundColor: renk.yuzey, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  kaynakMetin: { fontFamily: yazi.ekstra, fontSize: 15, color: renk.ana },
  kapat: { height: 44, alignItems: 'center', justifyContent: 'center' },
  kapatMetin: { fontFamily: yazi.ekstra, fontSize: 15, color: renk.ikincil },
});
