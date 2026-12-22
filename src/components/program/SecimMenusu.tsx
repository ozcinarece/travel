import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { HareketliModal } from '@/components/ui/HareketliModal';
import { CekilenSayfa, modalKokuStili } from '@/components/ui/sayfaCekme';
import { t } from '@/i18n';
import { minDokunma, renk, yazi } from '@/theme';

/** `ayrac`: satırın üstünde ince çizgi (#554 KK4: ⋯ menüsünde "Günü kaldır"). `ipucu`: ekran okuyucu ipucu (#570: pasif satırın sebebi). */
/** `rozet` (#817 KK7, kanvas r40 `Canta_v21_Ver` 7): etiketin 8 px sağında Mandalina sayı rozeti; `rozet.etiket` ekran okuyucu etiketi. */
/** `secili` (#898 KK7): şu anki seçim; ekran okuyucu "seçili" okur (görsel işaret kanvasta yok, eklenmez). */
export type SecimSecenegi = {
  etiket: string;
  onPress: () => void;
  tehlike?: boolean;
  pasif?: boolean;
  ayrac?: boolean;
  ipucu?: string;
  rozet?: { sayi: number; etiket: string };
  secili?: boolean;
  /** Ekran okuyucu etiketi, görünen metinden farklıysa (#898 KK7: görünen "✓" seçili durumla çift okunmasın). */
  erisimEtiketi?: string;
};

/** Satırın erişilebilirlik durumu: pasif ve seçili; ikisi de yoksa undefined. */
export function secenekDurumu(o: Pick<SecimSecenegi, 'pasif' | 'secili'>): { disabled?: boolean; selected?: boolean } | undefined {
  if (!o.pasif && !o.secili) return undefined;
  return { ...(o.pasif ? { disabled: true } : null), ...(o.secili ? { selected: true } : null) };
}

/** `v7p` (#554, kanvas `Plan_v7p_Haller` 4a): Plan çekmecesi — perde %38, 22 köşe, tutamak, 18/800 başlık, 48 px satırlar. */
/** `onKapandi`: Modal tamamen kapandıktan sonra (iOS `onDismiss`; diğerlerinde kapanır kapanmaz) — #570 KK8: kapanan Modal'ın
 * üstüne ikinci Modal açmak için. */
type Props = { acik: boolean; baslik?: string; secenekler: SecimSecenegi[]; onKapat: () => void; gorunus?: 'v7p'; onKapandi?: () => void };

/** Kanvas `Plan_v7p_Haller` 4a–4b ortak çekmece ölçüleri (`GunSilSayfasi` da kullanır). */
/** #921: perde rengi `HareketliModal`'a verilir (200 ms'de solar, sayfayla kaymaz); `perde` stili yalnız düzen. */
export const V7P_PERDE = 'rgba(14,20,48,0.38)';
const ESKI_PERDE = 'rgba(15,15,15,0.35)';

export const v7pCekmece = StyleSheet.create({
  perde: { flex: 1, justifyContent: 'flex-end' },
  kutu: { backgroundColor: renk.zemin, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 10, paddingHorizontal: 16, paddingBottom: 30 },
  tutamac: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#D5DAE5', marginBottom: 14 },
  baslik: { fontFamily: yazi.ekstra, fontSize: 18, color: renk.metin },
  vazgec: { height: 48, borderRadius: 24, backgroundColor: '#F2F4F8', alignItems: 'center', justifyContent: 'center' },
  vazgecMetin: { fontFamily: yazi.kalin, fontSize: 14, color: renk.metin },
});

/** Alttan açılan seçenek menüsü (3.7 KK4 uzun basma menüsü, gün seçimi). Web ve mobilde aynı. #164: aşağı çekilerek kapanır. */
export function SecimMenusu({ acik, baslik, secenekler, onKapat, gorunus, onKapandi }: Props) {
  const v = gorunus === 'v7p';
  return (
    <HareketliModal visible={acik} onRequestClose={onKapat} onDismiss={onKapandi} perde={v ? V7P_PERDE : ESKI_PERDE}>
      <GestureHandlerRootView style={modalKokuStili}>
        <View style={v ? v7pCekmece.perde : s.perde}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onKapat} accessibilityLabel={t('genel.vazgec')} />
          <CekilenSayfa onKapat={onKapat} style={v ? v7pCekmece.kutu : s.kutu}>
            {v ? <View style={v7pCekmece.tutamac} /> : null}
            {baslik ? (
              <Text accessibilityRole={v ? 'header' : undefined} style={v ? [v7pCekmece.baslik, { paddingBottom: 6 }] : s.baslik} numberOfLines={2}>
                {baslik}
              </Text>
            ) : null}
            {secenekler.map((o) => (
              <Pressable
                key={o.etiket}
                accessibilityRole="button"
                disabled={o.pasif}
                // #570 KK4: pasif satır "…, devre dışı" okunur. #898 KK7: seçili satır "seçili" okunur.
                accessibilityState={secenekDurumu(o)}
                accessibilityHint={o.ipucu}
                accessibilityLabel={o.erisimEtiketi ?? o.rozet?.etiket}
                onPress={() => {
                  onKapat();
                  o.onPress();
                }}
                style={({ pressed }) => [s.satir, v && s.satirV7p, o.ayrac && s.ayrac, o.rozet && s.satirRozetli, pressed && { backgroundColor: renk.yuzey }, o.pasif && { opacity: 0.4 }]}>
                <Text style={[s.satirMetin, o.tehlike && { color: renk.uyari }]}>{o.etiket}</Text>
                {o.rozet ? (
                  <View style={s.rozet} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                    <Text style={s.rozetMetin}>{o.rozet.sayi}</Text>
                  </View>
                ) : null}
              </Pressable>
            ))}
            <Pressable accessibilityRole="button" onPress={onKapat} style={v ? [v7pCekmece.vazgec, { marginTop: 8 }] : s.vazgec}>
              <Text style={v ? v7pCekmece.vazgecMetin : s.vazgecMetin}>{t('genel.vazgec')}</Text>
            </Pressable>
          </CekilenSayfa>
        </View>
      </GestureHandlerRootView>
    </HareketliModal>
  );
}

const s = StyleSheet.create({
  perde: { flex: 1, justifyContent: 'flex-end' },
  kutu: { backgroundColor: renk.zemin, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 12, paddingBottom: 28, gap: 2 },
  baslik: { fontFamily: yazi.ekstra, fontSize: 16, color: renk.metin, paddingHorizontal: 12, paddingVertical: 10 },
  satir: { minHeight: minDokunma, paddingHorizontal: 12, borderRadius: 12, justifyContent: 'center' },
  satirV7p: { minHeight: 48, paddingHorizontal: 0, borderRadius: 0 },
  ayrac: { borderTopWidth: 1, borderTopColor: '#E4E7EE', marginTop: 4 },
  satirMetin: { fontFamily: yazi.kalin, fontSize: 15, color: renk.metin },
  satirRozetli: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 8 },
  // Kanvas: en az 22 × 22, köşe 11, yatay 6, Mandalina; rakam 12/800 Gece.
  rozet: { minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, backgroundColor: renk.vurgu, alignItems: 'center', justifyContent: 'center' },
  rozetMetin: { fontFamily: yazi.ekstra, fontSize: 12, color: renk.ana },
  vazgec: { marginTop: 6, height: 48, borderRadius: 999, backgroundColor: renk.yuzey, alignItems: 'center', justifyContent: 'center' },
  vazgecMetin: { fontFamily: yazi.kalin, fontSize: 14, color: renk.metin },
});
