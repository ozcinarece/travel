// #310 KK4 · KK6 (UX önerileri kanvası `Harita_GeziGunu`): gezi günü haritasının alt kartı ve "Konumum" düğmesi.
// Kart: kenarlardan 12, köşe 24, beyaz, iç boşluk 16, aralık 12, gölge 0 10 30 %20. Üst satır "SIRADAKİ · 14:10–15:00" (12/800,
// harf aralığı %6, #C25200) ve sağda kalan yol (13/700, #4A5274); ad 24/800 (−%1) ve sağda "Açık" (13/800, #4A5274 — yeşil yalnız "gezildi", KK8); 56 pt
// Mandalina "Yol tarifi" (köşe 16, Lacivert 17/800, 20 pt ikon); 44 pt "Mekan rehberi" + 44 pt ⋯ (1,5 pt #DDE3F6 kenar, köşe 14);
// "Sonra · 15:20 Hayvanat Bahçesi" (14, #4A5274; "Sonra" 700 Lacivert). Kartın üstünde sağda 52 pt beyaz "Konumum" düğmesi.
// Kalkanlar (#310 20:51): küçük fotoğraf, "45 dk planlı", yana kaydırılan durak kartları.
import { useMemo } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import type { Konum } from '@/components/harita/tipler';
import { Ikon } from '@/components/ui/Ikon';
import type { DurakKarti } from '@/features/program/durakKarti';
import { geziKartiVerisi } from '@/features/program/geziKarti';
import { t } from '@/i18n';
import { geziHaritasi as g, renk, yazi } from '@/theme';

/** Konumum düğmesinin alt kenarı ile kartın üst kenarı arası (kanvas: düğme ekran altından 318, kart üstü ≈ 276). */
export const KONUMUM_KART_ARASI = 40;
export const KONUMUM_BOYUT = 52;
/** Ölçülmeden önce kamera payı için kart + Konumum yüksekliği tahmini (kanvas: kart ≈ 250, düğme 52 + 40 aralık). */
export const GEZI_KARTI_TAHMINI = 250 + KONUMUM_BOYUT + KONUMUM_KART_ARASI;
/** Kartın ekran altından uzaklığı (`s.kap.bottom`). */
export const GEZI_KARTI_ALT = 12;
/** Ölçülmeden önce yalnız kartın (Konumum hariç) yükseklik tahmini. */
export const GEZI_KARTI_YALNIZ_TAHMINI = 250;

/**
 * #871 (Ürün): kart açıkken harita alt dolgusu kartın üst kenarına kadar (Google logosu kartın altında kalmasın). Konumum
 * düğmesi sağda olduğu için dolguya katılmaz; `kartYukseklik` 0 ise (ölçülmedi) tahmin kullanılır.
 */
export function geziKartiAltBoslugu(kartYukseklik: number): number {
  return (kartYukseklik > 0 ? kartYukseklik : GEZI_KARTI_YALNIZ_TAHMINI) + GEZI_KARTI_ALT;
}

type Props = {
  kart: DurakKarti;
  kartlar: DurakKarti[];
  konum: Konum | null;
  onYolTarifi: () => void;
  onRehber: () => void;
  onMenu: () => void;
  /** Aşağı çekince kart kapanır (harita boş dokunuşuyla da kapanır); vurgu haritada kalır (KK1). */
  onKapat: () => void;
  /** Kartın üstündeki Konumum düğmesi (gezi gününde). */
  konumum: { onPress: () => void; izinYok: boolean } | null;
  onLayout?: (e: LayoutChangeEvent) => void;
  /** Yalnız kartın (Konumum düğmesi hariç) ölçüsü: harita alt dolgusu için. */
  onKartLayout?: (e: LayoutChangeEvent) => void;
};

export function GeziKarti({ kart, kartlar, konum, onYolTarifi, onRehber, onMenu, onKapat, konumum, onLayout, onKartLayout }: Props) {
  const v = geziKartiVerisi(kart, { kartlar, konum });
  const cekme = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, h) => h.dy > 12 && Math.abs(h.dy) > Math.abs(h.dx) * 1.5,
        onPanResponderRelease: (_e, h) => {
          if (h.dy > 40) onKapat();
        },
      }),
    [onKapat],
  );
  return (
    <View style={s.kap} pointerEvents="box-none" onLayout={onLayout}>
      {konumum ? (
        <View style={s.konumumSatir} pointerEvents="box-none">
          <KonumumDugmesi onPress={konumum.onPress} izinYok={konumum.izinYok} />
        </View>
      ) : null}
      <View testID="gezi-karti" style={[s.kart, s.kartGolge]} onLayout={onKartLayout} {...cekme.panHandlers}>
        <View style={s.satir}>
          <Text style={s.etiket} numberOfLines={1}>
            {v.etiket}
          </Text>
          {v.yol ? (
            <Text style={s.yol} numberOfLines={1}>
              {v.yol}
            </Text>
          ) : null}
        </View>
        <View style={s.adSatir}>
          <Text style={s.ad} numberOfLines={2} accessibilityRole="header">
            {kart.ad}
          </Text>
          {v.acik !== null ? <Text style={[s.acik, !v.acik && { color: renk.uyari }]}>{t(v.acik ? 'program.kart.acik' : 'program.kart.kapali')}</Text> : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('program.kart.yolTarifiEtiket', { ad: kart.ad })}
          onPress={onYolTarifi}
          style={({ pressed }) => [s.yolTarifi, pressed && { opacity: 0.85 }]}>
          <Ikon ad="yolTarifiV7" boyut={20} renk={renk.metin} kalinlik={2.6} />
          <Text style={s.yolTarifiMetin}>{t('program.yolTarifi')}</Text>
        </Pressable>
        <View style={s.ikincilSatir}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('program.kart.mekanRehberiEtiket', { ad: kart.ad })}
            onPress={onRehber}
            style={({ pressed }) => [s.ikincil, s.rehber, pressed && { opacity: 0.85 }]}>
            <Text style={s.ikincilMetin} numberOfLines={1}>
              {t('program.kart.mekanRehberi')}
            </Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('program.kart.diger', { ad: kart.ad })} onPress={onMenu} style={({ pressed }) => [s.ikincil, s.daha, pressed && { opacity: 0.85 }]}>
            <Ikon ad="daha" boyut={18} renk={renk.ana} kalinlik={1.4} />
          </Pressable>
        </View>
        {v.sonra ? (
          <Text style={s.sonra} numberOfLines={1}>
            <Text style={s.sonraEtiket}>{t('geziKarti.sonra')}</Text>
            {v.sonra}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** #310 KK4: 52 pt beyaz daire, gölge 0 4 14 %18, 24 pt Gece konum ikonu. İzin yoksa #242 izin akışına gider (çağıran karar verir). */
export function KonumumDugmesi({ onPress, izinYok }: { onPress: () => void; izinYok: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('geziKarti.konumum')}
      accessibilityHint={izinYok ? t('geziKarti.konumumIzinIpucu') : undefined}
      onPress={onPress}
      style={({ pressed }) => [s.konumum, pressed && { opacity: 0.85 }]}>
      <Ikon ad="konumum" boyut={24} renk={renk.metin} kalinlik={2.4} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  kap: { position: 'absolute', left: 12, right: 12, bottom: GEZI_KARTI_ALT },
  konumumSatir: { alignItems: 'flex-end', paddingRight: 4, marginBottom: KONUMUM_KART_ARASI },
  konumum: {
    width: KONUMUM_BOYUT,
    height: KONUMUM_BOYUT,
    borderRadius: KONUMUM_BOYUT / 2,
    backgroundColor: renk.zemin,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: renk.metin,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 6,
  },
  kart: { borderRadius: 24, backgroundColor: renk.zemin, padding: 16, gap: 12 },
  kartGolge: { shadowColor: renk.metin, shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.2, shadowRadius: 30, elevation: 12 },
  satir: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  etiket: { flexShrink: 1, fontFamily: yazi.ekstra, fontSize: 12, letterSpacing: 0.72, color: g.etiket },
  yol: { flexShrink: 0, fontFamily: yazi.kalin, fontSize: 13, color: g.ikincil },
  adSatir: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  ad: { flex: 1, fontFamily: yazi.ekstra, fontSize: 24, letterSpacing: -0.24, color: renk.metin },
  acik: { fontFamily: yazi.ekstra, fontSize: 13, color: g.ikincil },
  yolTarifi: { height: 56, borderRadius: 16, backgroundColor: renk.vurgu, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  yolTarifiMetin: { fontFamily: yazi.ekstra, fontSize: 17, color: renk.metin },
  ikincilSatir: { flexDirection: 'row', gap: 8 },
  ikincil: { height: 44, borderRadius: 14, borderWidth: 1.5, borderColor: g.kenar, backgroundColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  rehber: { flex: 1, paddingHorizontal: 12 },
  daha: { width: 44 },
  ikincilMetin: { fontFamily: yazi.ekstra, fontSize: 15, color: renk.ana },
  sonra: { fontFamily: yazi.normal, fontSize: 14, color: g.ikincil },
  sonraEtiket: { fontFamily: yazi.kalin, color: renk.metin },
});
