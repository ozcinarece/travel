// #91 B (kanvas OtherDayRoute10): diğer gün noktasının üstündeki siyah gün hapı — görünüm; yerleşim hap.ts'te.
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { renk, yazi } from '@/theme';

import { HAP_NOKTA_BOSLUGU_PX, HAP_UCGEN, HAP_YUKSEKLIK } from './hap';
import type { GunHapi } from './tipler';

type Props = {
  hap: GunHapi;
  /**
   * Üçgenin hap içindeki x'i (sol kenardan, px) — hapYerlesimi. Verilmezse üçgen çizilmez (native: üçgen ayrı işaretçi,
   * `GunHapiUcgeni`; #997 KK2).
   */
  uc?: number;
  onLayout?: (e: LayoutChangeEvent) => void;
};

/**
 * Hap 30 px, siyah, 999 köşe; solda gün rengi 7 px nokta, "Cum 16 · Odunpazarı Evleri" 11 px / 700 beyaz, sağda beyaz
 * "Güne git" düğmesi (22 px, 10,5 px / 800). Altında 8 px üçgen (45° döndürülmüş kare). Gölge 0 4 12 %25. Görünüm altta
 * HAP_NOKTA_BOSLUGU_PX boşluk taşır: işaretçi çapası y = 1 → hapın altı nokta merkezinin 18 px üstünde kalır.
 * Düğme ayrı dokunma hedefi değildir: Android'de işaretçi bitmap'tir; hapın tamamına dokunmak "Güne git" sayılır.
 */
export function GunHapiIcerigi({ hap, uc, onLayout }: Props) {
  return (
    <View style={s.kap} collapsable={false}>
      <View style={[s.hap, s.golge]} onLayout={onLayout}>
        <View style={[s.nokta, { backgroundColor: hap.renk }]} />
        <Text style={s.metin} numberOfLines={1}>
          {hap.metin}
        </Text>
        <View style={s.dugme}>
          <Text style={s.dugmeMetin}>{hap.dugme}</Text>
        </View>
      </View>
      {uc === undefined ? null : <View style={[s.ucgen, { left: uc - HAP_UCGEN / 2 }]} />}
    </View>
  );
}

/** Üçgenin döndürülünce taşan köşesi için üstte bırakılan pay (px; 8 px karenin köşegeni ~11,3). */
const UCGEN_PAYI = 2;

/**
 * #997 KK2 (native): hapın üçgeni ayrı işaretçi — çapası (0,5; 1) noktanın kendisi. Hapta üçgen hep noktanın üstündedir
 * (hap çapası = üçgenin hap içindeki x'i), bu yüzden üçgen ayrı çizilince hap bitmap'i ekrandaki x'e bağlı kalmaz. Ölçüler
 * `GunHapiIcerigi`'ndekiyle aynı: kare noktanın HAP_NOKTA_BOSLUGU_PX + HAP_UCGEN / 2 üstünden başlar (hapın alt kenarının
 * 4 px üstü), 45° döndürülmüş.
 */
export function GunHapiUcgeni() {
  return (
    // Süs: ekran okuyucuda gizli (hap zaten okunur); dokunuş işaretçinin konumuna düşer, görünümden etkilenmez.
    <View style={s.ucgenKap} collapsable={false} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[s.ucgen, s.ucgenAyri]} />
    </View>
  );
}

const s = StyleSheet.create({
  kap: { paddingBottom: HAP_NOKTA_BOSLUGU_PX, alignItems: 'flex-start' },
  hap: {
    height: HAP_YUKSEKLIK,
    borderRadius: 999,
    backgroundColor: renk.metin,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 10,
    paddingRight: 6,
    gap: 8,
    maxWidth: 320,
  },
  golge: { shadowColor: '#0f0f0f', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  nokta: { width: 7, height: 7, borderRadius: 4 },
  metin: { color: renk.zemin, fontSize: 11, fontFamily: yazi.kalin, flexShrink: 1 },
  dugme: { height: 22, paddingHorizontal: 9, borderRadius: 999, backgroundColor: renk.zemin, justifyContent: 'center' },
  dugmeMetin: { color: renk.metin, fontSize: 10.5, fontFamily: yazi.ekstra },
  // Üçgen: hapın alt kenarının 4 px üstünden başlayan 45° kare; görünen ucu ~6 px aşağıda.
  ucgen: { position: 'absolute', top: HAP_YUKSEKLIK - HAP_UCGEN / 2, width: HAP_UCGEN, height: HAP_UCGEN, backgroundColor: renk.metin, transform: [{ rotate: '45deg' }] },
  // #997 KK2: ayrı üçgen işaretçisi — genişlik 2 × kare (döndürülmüş köşegen sığar), alt kenar = nokta.
  ucgenKap: { width: HAP_UCGEN * 2, height: UCGEN_PAYI + HAP_UCGEN + HAP_NOKTA_BOSLUGU_PX - HAP_UCGEN / 2 },
  ucgenAyri: { top: UCGEN_PAYI, left: HAP_UCGEN / 2 },
});
