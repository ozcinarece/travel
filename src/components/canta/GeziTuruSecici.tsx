// #869 KK5 (nProf28: "gezi türü çoklu"): Profil › Çantam'daki "Gezi türü ▾" seçicisinin açılan çekmecesi. Kanvasta açık hali
// çizili değil (tasarım bekliyor); mevcut parçalarla kuruldu: Plan çekmecesi (`v7pCekmece`, kanvas `Plan_v7p_Haller` 4a) ve
// Eşya ekle'nin "Hangi gezilerde?" hapları (`Canta_v20_EsyaEkle`, ✓'li çoklu seçim). "Her gezi" hiçbir türün seçili olmadığı hal.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { HareketliModal } from '@/components/ui/HareketliModal';
import { V7P_PERDE, v7pCekmece } from '@/components/program/SecimMenusu';
import { CekilenSayfa, modalKokuStili } from '@/components/ui/sayfaCekme';
import { ETIKETLER, etiketAdi } from '@/features/canta/canta';
import { t } from '@/i18n';

import { Hap } from './CantaParcalari';

type Props = { acik: boolean; secili: string[]; onDegistir: (etiketler: string[]) => void; onKapat: () => void; onKapandi?: () => void };

export function GeziTuruSecici({ acik, secili, onDegistir, onKapat, onKapandi }: Props) {
  const degistir = (e: string) => onDegistir(secili.includes(e) ? secili.filter((x) => x !== e) : ETIKETLER.filter((x) => x === e || secili.includes(x)));
  return (
    <HareketliModal visible={acik} onRequestClose={onKapat} onDismiss={onKapandi} perde={V7P_PERDE}>
      <GestureHandlerRootView style={modalKokuStili}>
        <View style={v7pCekmece.perde}>
          {/* #898 KK3: perde seçimi geri almaz (değişiklik anında yazılır); "Vazgeç" değil "Kapat" okunur. */}
          <Pressable style={StyleSheet.absoluteFill} onPress={onKapat} accessibilityRole="button" accessibilityLabel={t('canta.listem.kapat')} testID="gezi-turu-perde" />
          <CekilenSayfa onKapat={onKapat} style={v7pCekmece.kutu}>
            <View style={v7pCekmece.tutamac} />
            <Text accessibilityRole="header" style={[v7pCekmece.baslik, { paddingBottom: 12 }]}>
              {t('canta.listem.geziTuru')}
            </Text>
            <View style={s.haplar}>
              <Hap rol="checkbox" tikli metin={t('canta.herGezi')} secili={secili.length === 0} onPress={() => onDegistir([])} />
              {ETIKETLER.map((e) => (
                <Hap key={e} rol="checkbox" tikli metin={etiketAdi(e)} secili={secili.includes(e)} onPress={() => degistir(e)} />
              ))}
            </View>
            <Pressable accessibilityRole="button" onPress={onKapat} style={[v7pCekmece.vazgec, { marginTop: 18 }]} testID="gezi-turu-tamam">
              <Text style={v7pCekmece.vazgecMetin}>{t('canta.listem.tamam')}</Text>
            </Pressable>
          </CekilenSayfa>
        </View>
      </GestureHandlerRootView>
    </HareketliModal>
  );
}

const s = StyleSheet.create({
  haplar: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
