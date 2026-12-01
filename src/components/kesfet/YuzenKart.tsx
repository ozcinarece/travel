// #758 KK10–KK11 (UX önerileri kanvası `YerEkle_v18_Secili`): pine dokununca çekmecenin yerine açılan yüzen kart. Kenarlardan 12,
// sekme çubuğunun 12 pt üstünde; beyaz, köşe 20, gölge 0 4 18 %18, dolgu 12, aralık 10. Üstte 64 pt foto (köşe 14), ad (17/800),
// "kategori · otele X km" (13, #5B6178), varsa 18 pt avatar + "{ad} ekledi" (KK9); sağda "+ Ekle" / "✓ Eklendi" (satırla aynı).
// Altında 1 pt #E4E7EE çizgi ve "Yakınında:" (13/700, #5B6178) + 34 pt çerçeveli çipler (1 pt #E4E7EE, 13/700 Lacivert).
// #776 KK2–KK3 (kanvas `YerEkle_v18_Haller` 1–2): seçili çip Lacivert dolgu, beyaz metin; istek sürerken çipte 14 pt beyaz
// halka döner. Kartın altında 13 px gri satır (0 sonuç ya da istek hatası, `bilgi`).
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { V18EkleDugmesi, v18EkleEtiketi } from '@/components/kesfet/YerEkleSatiri';
import { Kamera, yerSatiriEtiketi } from '@/components/ortak/YerSatiri';
import { Foto } from '@/components/ui/Foto';
import type { Ekleyen } from '@/features/yerler/yerEkleV18';
import { t } from '@/i18n';
import { useOlayDuyurusu, webCanliBolge } from '@/lib/duyuru';
import { anaV5, renk, yazi } from '@/theme';

export type YakinindaCipi = { id: string; metin: string; secili: boolean; mesgul: boolean; onPress: () => void };

type Props = {
  ad: string;
  alt: string;
  foto: string | null | undefined;
  ekleyen: Ekleyen | null;
  /** Verilmezse düğme yok (yer eklenemez). */
  ekle?: { listede: boolean; mesgul: boolean; onPress: () => void; bekliyor?: boolean };
  /** Kartın üst bölümüne dokunma (yerin ayrıntıları: mekan paneli). */
  onAyrinti: () => void;
  /** KK11: "Yakınında" çipleri; boşsa satır çizilmez. */
  yakininda: YakinindaCipi[];
  /** #776 KK3: kartın altındaki 13 px gri satır ("1,5 km içinde … yok." ya da istek hatası); yoksa çizilmez. */
  bilgi?: string | null;
  /** #776 KK3: kartın ölçülen yüksekliği (bilgi satırı çıkınca uzar); bant ve kamera hesabı bunu kullanır. */
  onYukseklik?: (pt: number) => void;
};

export function YuzenKart({ ad, alt, foto, ekleyen, ekle, onAyrinti, yakininda, bilgi, onYukseklik }: Props) {
  // #776 KK3: iOS'ta canlı bölge yok; bilgi / hata satırı değişince bir kez duyurulur.
  // #403 tek duyuru kalıbı: iki platformda da (canlı bölge yok, Android'de çift okunmasın).
  useOlayDuyurusu(bilgi);
  return (
    <View style={s.kart} testID="yuzen-kart" onLayout={onYukseklik ? (e) => onYukseklik(Math.round(e.nativeEvent.layout.height)) : undefined}>
      <View style={s.ust}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={yerSatiriEtiketi(ad, alt, ekleyen?.metin)}
          accessibilityHint={t('kesfet.v18.kartAyrinti')}
          onPress={onAyrinti}
          style={({ pressed }) => [s.bilgi, pressed && { opacity: 0.85 }]}>
          <View style={s.foto}>{foto ? <Foto source={{ uri: foto }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : <Kamera />}</View>
          <View style={s.metin}>
            <Text style={s.ad} numberOfLines={1}>
              {ad}
            </Text>
            {alt ? (
              <Text style={s.alt} numberOfLines={1}>
                {alt}
              </Text>
            ) : null}
            {ekleyen ? (
              <View style={s.ekleyen}>
                <View style={[s.avatar, !ekleyen.harf && s.avatarGizli]}>{ekleyen.harf ? <Text style={s.avatarMetin}>{ekleyen.harf}</Text> : null}</View>
                <Text style={s.alt} numberOfLines={1}>
                  {ekleyen.metin}
                </Text>
              </View>
            ) : null}
          </View>
        </Pressable>
        {ekle ? <V18EkleDugmesi ekle={ekle} etiket={v18EkleEtiketi(ad, ekle)} /> : null}
      </View>
      {yakininda.length > 0 ? (
        <View style={s.yakin}>
          <Text style={s.yakinBaslik}>{t('kesfet.v18.yakininda')}</Text>
          {yakininda.map((c) => (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityLabel={t('kesfet.v18.yakinindaEtiket', { yer: ad, kategori: c.metin })}
              accessibilityState={{ selected: c.secili, busy: c.mesgul }}
              onPress={c.onPress}
              hitSlop={5}
              style={({ pressed }) => [s.cip, c.secili && s.cipSecili, pressed && { opacity: 0.7 }]}>
              <Text style={[s.cipMetin, c.secili && s.cipMetinSecili]}>{c.metin}</Text>
              {c.secili && c.mesgul ? <YukleniyorHalkasi /> : null}
            </Pressable>
          ))}
        </View>
      ) : null}
      {bilgi ? (
        <Text style={s.bilgiSatiri} {...webCanliBolge}>
          {bilgi}
        </Text>
      ) : null}
    </View>
  );
}

/** #776 KK2 (kanvas `YerEkle_v18_Haller` 1): 14 pt halka — %35 beyaz iz, üstünde dönen çeyrek beyaz yay (3 pt). */
function YukleniyorHalkasi() {
  const [donus] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const dongu = Animated.loop(Animated.timing(donus, { toValue: 1, duration: 800, easing: Easing.linear, useNativeDriver: true }));
    dongu.start();
    return () => dongu.stop();
  }, [donus]);
  const rotate = donus.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <Animated.View testID="yakininda-halka" style={{ width: 14, height: 14, transform: [{ rotate }] }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
        <Circle cx={12} cy={12} r={9} stroke="rgba(255,255,255,0.35)" strokeWidth={3} />
        <Path d="M12 3a9 9 0 0 1 9 9" stroke={renk.zemin} strokeWidth={3} strokeLinecap="round" />
      </Svg>
    </Animated.View>
  );
}

/** Kartın kamera hesabındaki yaklaşık yüksekliği (ölçüm gelmeden; #776 KK3: ölçülünce `onYukseklik`) (64 foto + 2 × 12 dolgu + 10 aralık + 1 + 10 + 34 çip satırı). */
export const YUZEN_KART_YUKSEKLIK = 143;
/** Kartın sekme çubuğuna uzaklığı (kanvas: alt 96 = 84 sekme çubuğu + 12). */
export const YUZEN_KART_ALT = 12;

const s = StyleSheet.create({
  kart: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: YUZEN_KART_ALT,
    padding: 12,
    gap: 10,
    borderRadius: 20,
    backgroundColor: renk.zemin,
    shadowColor: renk.metin,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 9,
    elevation: 8,
  },
  ust: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bilgi: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  foto: { width: 64, height: 64, borderRadius: 14, overflow: 'hidden', backgroundColor: anaV5.fotoYok },
  metin: { flex: 1, minWidth: 0, gap: 2 },
  ad: { fontFamily: yazi.ekstra, fontSize: 17, color: renk.metin },
  alt: { flexShrink: 1, fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil },
  ekleyen: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  avatar: { width: 18, height: 18, borderRadius: 9, backgroundColor: renk.ana, alignItems: 'center', justifyContent: 'center' },
  avatarGizli: { backgroundColor: anaV5.fotoYok },
  avatarMetin: { fontFamily: yazi.ekstra, fontSize: 10, color: renk.zemin },
  yakin: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: anaV5.cizgi, paddingTop: 10 },
  yakinBaslik: { fontFamily: yazi.kalin, fontSize: 13, color: anaV5.ikincil },
  cip: { height: 34, paddingHorizontal: 12, borderRadius: 17, borderWidth: 1, borderColor: anaV5.cizgi, flexDirection: 'row', alignItems: 'center', gap: 6 },
  // #776 KK2: seçili çip Lacivert dolgu (kanvasta çerçevesiz; kenar dolguyla aynı renk, ölçü değişmez).
  cipSecili: { backgroundColor: renk.ana, borderColor: renk.ana },
  cipMetin: { fontFamily: yazi.kalin, fontSize: 13, color: renk.metin },
  cipMetinSecili: { color: renk.zemin },
  // #776 KK3: 13 px #5B6178, çip satırının 8 pt altında (kanvas: aralık 10, −2).
  bilgiSatiri: { marginTop: -2, fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil },
});
