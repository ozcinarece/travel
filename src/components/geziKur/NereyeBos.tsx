// #1571 KK1 (UX önerileri kanvası r55 `Kur_v52_Nereye`, not `nKur52`): Nereye kutusu boşken altındakiler. Ölçüler kanvastan:
// - "POPÜLER ŞEHİRLER": kutunun 20 pt altında, iç 0/20/4, 13/800, harf aralığı .5, #5B6178.
// - Şehir satırı: iç 11/20, aralık 12; 40 pt kutu (köşe 12, #EEF3FF) içinde 20 pt Gece konum ikonu (çizgi 2,2); ad 16/800, alt
//   satır 13 #5B6178; sağda 18 pt #9AA0B4 ok (çizgi 2,2).
// - "Hazır geziler": üstte 8 pt #F4F6FA ayraç, iç 18; başlık 19/800, yanında "isteğe bağlı" 13 #5B6178 (8 pt), sağda "Tümü"
//   14/800 Gece. Kartlar yatay, 220 × 120 kapak (köşe 14), aralık 12, ad 15/800 (8 pt üstte), alt satır 13 #5B6178.
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { SeyahatKapagi } from '@/components/seyahatler/SeyahatKapagi';
import { Foto } from '@/components/ui/Foto';
import { populerSehirler, useIlTemalari } from '@/features/geziKur/populer';
import { t } from '@/i18n';
import type { Sehir } from '@/lib/tipler';
import { minDokunma, yazi } from '@/theme';

import { kurRenk, type Kapak } from './RotaKarti';

export type PopulerSatiri = {
  anahtar: string;
  ad: string;
  alt: string | null;
  onPress: () => void;
};
export type HazirKarti = {
  id: string;
  ad: string;
  alt: string;
  kapak: Kapak;
  onPress: () => void;
};

const KART_G = 220;
const KART_Y = 120;

/**
 * Popüler şehirler (`populerSehirler`) ve alt satırda ilin teması (`useIlTemalari`, tek istek). Tema gelene kadar ya da il
 * listesi yoksa alt satır yok.
 */
export function PopulerSehirler({ sehirler, pasif, onSec }: { sehirler: readonly Sehir[] | undefined; pasif?: boolean; onSec: (sehirId: string) => void }) {
  const populer = useMemo(() => populerSehirler(sehirler), [sehirler]);
  const iller = useMemo(() => populer.flatMap((p) => (p.il ? [p.il] : [])), [populer]);
  const temalar = useIlTemalari(iller);
  const satirlar: PopulerSatiri[] = populer.map(({ sehir, il }) => ({ anahtar: sehir.id, ad: sehir.ad, alt: il ? (temalar.data?.[il] ?? null) : null, onPress: () => onSec(sehir.id) }));
  if (!satirlar.length) return null;
  return (
    <View style={s.populer} testID="populer-sehirler">
      <Text accessibilityRole="header" style={s.ustBaslik}>
        {t('geziKur.populer')}
      </Text>
      {satirlar.map((x) => (
        <Pressable
          key={x.anahtar}
          accessibilityRole="button"
          accessibilityLabel={[x.ad, x.alt].filter(Boolean).join(', ')}
          accessibilityHint={t('geziKur.nereye.satirIpucu')}
          accessibilityState={{ disabled: !!pasif }}
          disabled={pasif}
          onPress={x.onPress}
          style={({ pressed }) => [s.satir, pressed && { opacity: 0.7 }]}
          testID={`populer-${x.anahtar}`}>
          <View style={s.ikonKutu}>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={kurRenk.lacivert} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <Path d="M12 21s-6-5.5-6-10a6 6 0 0 1 12 0c0 4.5-6 10-6 10z" />
              <Circle cx={12} cy={11} r={2.2} />
            </Svg>
          </View>
          <View style={s.metinler}>
            <Text style={s.ad} numberOfLines={1}>
              {x.ad}
            </Text>
            {x.alt ? (
              <Text style={s.alt} numberOfLines={1}>
                {x.alt}
              </Text>
            ) : null}
          </View>
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={OK_RENGI} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <Path d="M9 6l6 6-6 6" />
          </Svg>
        </Pressable>
      ))}
    </View>
  );
}

export function HazirGezilerRafi({ kartlar }: { kartlar: HazirKarti[] }) {
  if (!kartlar.length) return null;
  return (
    <View style={s.hazir} testID="hazir-geziler">
      <View style={s.hazirUst}>
        <Text accessibilityRole="header" style={s.hazirBaslik}>
          {t('geziKur.hazirGeziler')}
        </Text>
        <Text style={s.istege}>{t('geziKur.istegeBagli')}</Text>
        <Pressable accessibilityRole="link" onPress={() => router.push('/geziler')} hitSlop={{ left: 12, right: 12 }} style={s.tumu} testID="hazir-tumu">
          <Text style={s.tumuMetin}>{t('anasayfa.tumu')}</Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.raf}>
        {kartlar.map((g) => (
          <Pressable
            key={g.id}
            accessibilityRole="button"
            accessibilityLabel={`${g.ad}, ${g.alt}`}
            onPress={g.onPress}
            style={({ pressed }) => [s.kart, pressed && { opacity: 0.85 }]}
            testID={`hazir-kart-${g.id}`}>
            <View style={s.kapak}>
              {g.kapak.uri ? (
                <Foto source={{ uri: g.kapak.uri }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
              ) : (
                <SeyahatKapagi kimlik={g.id} yukseklik={KART_Y} genislik={KART_G} kose={14} />
              )}
            </View>
            <Text style={s.kartAd} numberOfLines={1}>
              {g.ad}
            </Text>
            <Text style={s.alt} numberOfLines={1}>
              {g.alt}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

/** Kanvas: satır okunun rengi. */
const OK_RENGI = '#9AA0B4';

const s = StyleSheet.create({
  // Kutunun 20 pt altı (sarmalın 4 pt alt payı dahil).
  populer: { paddingTop: 16 },
  ustBaslik: {
    paddingHorizontal: 20,
    paddingBottom: 4,
    fontFamily: yazi.ekstra,
    fontSize: 13,
    letterSpacing: 0.5,
    color: kurRenk.ikincil,
  },
  satir: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 20,
    minHeight: minDokunma,
  },
  ikonKutu: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: kurRenk.seciliSatir,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metinler: { flex: 1 },
  ad: { fontFamily: yazi.ekstra, fontSize: 16, color: kurRenk.metin },
  alt: { fontFamily: yazi.normal, fontSize: 13, color: kurRenk.ikincil },
  hazir: {
    marginTop: 22,
    paddingTop: 18,
    borderTopWidth: 8,
    borderTopColor: '#F4F6FA',
  },
  hazirUst: {
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  hazirBaslik: { fontFamily: yazi.ekstra, fontSize: 19, color: kurRenk.metin },
  istege: {
    marginLeft: 8,
    fontFamily: yazi.normal,
    fontSize: 13,
    color: kurRenk.ikincil,
  },
  tumu: { marginLeft: 'auto', minHeight: minDokunma, justifyContent: 'center', marginVertical: -12 },
  tumuMetin: { fontFamily: yazi.ekstra, fontSize: 14, color: kurRenk.lacivert },
  raf: { gap: 12, paddingTop: 12, paddingHorizontal: 20 },
  kart: { width: KART_G },
  kapak: {
    width: KART_G,
    height: KART_Y,
    borderRadius: 14,
    overflow: 'hidden',
  },
  kartAd: {
    marginTop: 8,
    fontFamily: yazi.ekstra,
    fontSize: 15,
    color: kurRenk.metin,
  },
});
