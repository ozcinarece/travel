// #835 KK7: arama satırındaki süzgeç menüsü — "Bütün öneriler" / "Yalnız listemdekiler" (#141 / #783 davranışı: liste
// "Listendekiler" olur, Çıkar düğmeleriyle). Kanvasta menünün çizimi yok: uygulamanın mevcut alt penceresi (`AltPencere`, v6) ve
// seçim satırı dili kullanıldı (tasarım bekliyor).
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AltPencere } from '@/components/ui/AltPencere';
import { t } from '@/i18n';
import { anaV5, minDokunma, renk, yazi } from '@/theme';

type Props = { acik: boolean; yalnizListe: boolean; onSec: (yalnizListe: boolean) => void; onKapat: () => void };

export function SuzgecMenusu({ acik, yalnizListe, onSec, onKapat }: Props) {
  const secenek = (deger: boolean, metin: string) => {
    const secili = yalnizListe === deger;
    return (
      <Pressable
        key={metin}
        testID={deger ? 'suzgec-listem' : 'suzgec-hepsi'}
        accessibilityRole="radio"
        accessibilityState={{ checked: secili }}
        onPress={() => {
          onSec(deger);
          onKapat();
        }}
        style={({ pressed }) => [s.satir, pressed && { opacity: 0.7 }]}>
        <Text style={[s.metin, secili && s.metinSecili]}>{metin}</Text>
        {secili ? (
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={renk.ana} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M5 12.5l4.5 4.5L19 7.5" />
          </Svg>
        ) : null}
      </Pressable>
    );
  };
  return (
    <AltPencere acik={acik} onKapat={onKapat} kapatEtiketi={t('genel.vazgec')} gorunus="v6">
      <View accessibilityRole="radiogroup" style={s.kap}>
        <Text accessibilityRole="header" style={s.baslik}>
          {t('kesfet.v24.suzgecBaslik')}
        </Text>
        {secenek(false, t('kesfet.v24.hepsiniGoster'))}
        {secenek(true, t('kesfet.v24.yalnizListem'))}
      </View>
    </AltPencere>
  );
}

const s = StyleSheet.create({
  kap: { gap: 4 },
  baslik: { fontFamily: yazi.ekstra, fontSize: 18, color: renk.metin, marginBottom: 6 },
  satir: { minHeight: minDokunma + 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: anaV5.cizgi },
  metin: { fontFamily: yazi.kalin, fontSize: 16, color: renk.metin },
  metinSecili: { fontFamily: yazi.ekstra },
});
