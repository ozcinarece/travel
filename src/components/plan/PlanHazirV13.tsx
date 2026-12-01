// #667 KK1 (UX önerileri kanvası › "Plan v13 · ONAYLI": `Plan_v13_Hazir`): "Planın hazır" tam ekran (eski #396 çekmecesinin
// yerine). Sol üstte X (22 px, çizgi 2,4); ortada 44 pt yeşil tik dairesi ve "Planın hazır" 26/800. Davetiye kartı (kenar 24;
// kartın kendisi `DavetiyeKarti`, KK2'de web davet sayfasıyla ortak). Kartın altında "Arkadaşların bu kartı görecek" 13;
// turuncu "Davetiyeyi gönder" (52 pt) ve altında "Plana geç" 15/700 Gece.
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { HareketliModal } from '@/components/ui/HareketliModal';
import { TuruncuDugme } from '@/components/gezi/SeyahatV7';
import { DavetiyeKarti, type DavetEden } from '@/components/plan/DavetiyeKarti';
import { Ikon } from '@/components/ui/Ikon';
import { BildirimKatmani } from '@/components/ui/KisaBildirim';
import type { KapakAtfi as Atif } from '@/features/icerik/kapakAtfi';
import type { HazirCubugu } from '@/features/plan/planHazir';
import { t } from '@/i18n';
import { anaV5, minDokunma, planV13, renk, yazi } from '@/theme';

export type { DavetEden };

type Props = {
  acik: boolean;
  /** Kapak: şehrin Commons kapağı ve atfı; `uri` yoksa seyahat kimliğinden yer tutucu tonu. */
  kapak: { uri: string | null; atif: Atif | null };
  kapakKimlik: string;
  ad: string;
  tarih: string;
  cubuklar: HazirCubugu[];
  /** Davet eden (oturumdaki üye); adı bilinmiyorsa satır yok. */
  davetEden: DavetEden | null;
  /** "3. günü birlikte dolduralım"; boş gün yoksa null. */
  bosMetni: string | null;
  onGonder: () => void;
  onPlanaGec: () => void;
  /** X (ve Android geri): Plan genel bakış. */
  onKapat: () => void;
  /** Modal göründü (`onShow`; iOS'ta kayma animasyonu bitti). Otomatik paylaşım bundan sonra açılır. */
  onGorundu?: () => void;
  /** Ekranın altında kısa bildirim (web'de "Link kopyalandı"). */
  bildirim?: string | null;
  /** Ekranın üstünde açılacak çekmeceler (profil onayı): tam ekran modalın içinde çizilir. */
  children?: ReactNode;
};

export function PlanHazirV13(p: Props) {
  const kenar = useSafeAreaInsets();
  return (
    <HareketliModal visible={p.acik} onRequestClose={p.onKapat} onShow={p.onGorundu} tur="tamEkran">
      <View style={s.ekran} testID="plan-hazir">
        {/* Kanvas: X ikonunun üstü durum çubuğunun 5 altında, başlık bloğu 6 altında; 44'lük kutu dikeyde negatif boşlukla. */}
        <View style={[s.ust, { paddingTop: kenar.top + 5 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('planV13.hazir.kapat')} onPress={p.onKapat} style={({ pressed }) => [s.kapat, pressed && { opacity: 0.6 }]}>
            <Ikon ad="kapat" boyut={22} renk={renk.metin} kalinlik={2.4} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: Math.max(kenar.bottom, 16) + 16 }} showsVerticalScrollIndicator={false}>
          <View style={s.baslikBlok}>
            <View style={s.tikDaire}>
              <Svg width={22} height={22} viewBox="0 0 24 24" aria-hidden>
                <Path d="M5 12l4 4 10-10" stroke={planV13.hazir.tik} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </Svg>
            </View>
            <Text accessibilityRole="header" style={s.baslik}>
              {t('planV13.hazir.baslik')}
            </Text>
          </View>

          <View style={s.kartKenar}>
            <DavetiyeKarti kapak={p.kapak} kapakKimlik={p.kapakKimlik} ad={p.ad} tarih={p.tarih} cubuklar={p.cubuklar} davetEden={p.davetEden} bosMetni={p.bosMetni} />
          </View>
          <Text style={s.gorecek}>{t('planV13.hazir.gorecek')}</Text>

          <View style={s.eylemler}>
            <View style={s.tamGenislik}>
              <TuruncuDugme metin={t('planV13.hazir.gonder')} onPress={p.onGonder} />
            </View>
            <Pressable accessibilityRole="button" onPress={p.onPlanaGec} style={({ pressed }) => [s.planaGec, pressed && { opacity: 0.6 }]}>
              <Text style={s.planaGecMetin}>{t('planV13.hazir.planaGec')}</Text>
            </Pressable>
          </View>
        </ScrollView>
        {p.bildirim ? (
          <BildirimKatmani style={[s.bildirim, { bottom: Math.max(kenar.bottom, 16) }]} pointerEvents="none" accessibilityLiveRegion="polite">
            <Text style={s.bildirimMetin}>{p.bildirim}</Text>
          </BildirimKatmani>
        ) : null}
        {p.children}
      </View>
    </HareketliModal>
  );
}

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.zemin },
  // Kanvas: X sol 16'da; 44 pt dokunma alanı (ikon ortada) için kutu sola kayar.
  ust: { paddingHorizontal: 5, flexDirection: 'row', zIndex: 1 },
  // 22'lik ikon 44'lük kutunun ortasında: kutu dikeyde 11 taşar, satır kanvastaki gibi 22 yer kaplar.
  kapat: { width: minDokunma, height: minDokunma, marginVertical: -(minDokunma - 22) / 2, alignItems: 'center', justifyContent: 'center' },
  baslikBlok: { alignItems: 'center', gap: 10, paddingTop: 6 },
  tikDaire: { width: 44, height: 44, borderRadius: 22, backgroundColor: planV13.hazir.tikZemin, alignItems: 'center', justifyContent: 'center' },
  baslik: { fontFamily: yazi.ekstra, fontSize: 26, letterSpacing: -0.26, color: renk.metin },
  kartKenar: { marginTop: 18, marginHorizontal: 24 },
  gorecek: { textAlign: 'center', paddingTop: 12, fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil },
  eylemler: { paddingTop: 28, paddingHorizontal: 16, gap: 14, alignItems: 'center' },
  tamGenislik: { alignSelf: 'stretch' },
  // "Plana geç": yazı bağlantısı; dokunma alanı 44 (kanvasta 14 boşluk + satır).
  planaGec: { minHeight: minDokunma, minWidth: minDokunma, paddingHorizontal: 8, marginTop: -12, justifyContent: 'center', alignItems: 'center' },
  planaGecMetin: { fontFamily: yazi.kalin, fontSize: 15, color: renk.ana },
  // Gezi sayfasının bildirimiyle aynı (Lacivert zemin, beyaz 14/600).
  bildirim: { position: 'absolute', left: 20, right: 20, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14, backgroundColor: renk.metin },
  bildirimMetin: { fontFamily: yazi.yari, fontSize: 14, color: renk.zemin, textAlign: 'center' },
});
