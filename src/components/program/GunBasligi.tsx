import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Gun } from '@/lib/tipler';
import { baslikStili, renk, yazi } from '@/theme';

import { gunEtiketBaslik, gunEtiketOkunur } from './GunKartlari';

type Props = {
  gun: Gun | undefined;
  /** Alt satırın tam hali ("09:00 – 13:28 · 3 durak · 25 dk yol"). */
  ozet: string;
  /** #1439 KK3: tam hali tek satıra sığmazsa gösterilen kısa hali ("09:00 – 13:28 · 3 durak"); yoksa hep tam hali. */
  ozetKisa?: string | null;
};

/** #1439 KK3: tam alt satır, tek satırlık yüksekliğin belirgin üstüne çıkıyorsa (ikinci satıra kayıyorsa) sığmıyor. */
export function ozetSigiyor(tekSatirH: number, tamH: number): boolean {
  return !(tekSatirH > 0 && tamH > tekSatirH * 1.5);
}

/**
 * #140 (kanvas 11) → #1439: Program gün haritası alt sayfasının başlık sütunu (gün karesi ile ⋯ arası).
 * Üst satır kısa gün adıyla "Cmt 26 Aralık" (KK1), ekran okuyucu "Cumartesi 26 Aralık" okur (KK4). Alt satır tek satır; tam
 * hali sütuna sığmıyorsa son "· {yol} dk yol" parçası düşer (KK3). Sığma, görünmez bir kopyanın sütun genişliğinde kaç satır
 * tuttuğuyla ölçülür (web ve native'de aynı: `onLayout`).
 */
export function GunBasligi({ gun, ozet, ozetKisa }: Props) {
  const [tekSatirH, setTekSatirH] = useState(0);
  const [tamH, setTamH] = useState(0);
  const kisa = !!ozetKisa && !ozetSigiyor(tekSatirH, tamH);
  return (
    <View style={s.kolon}>
      <Text
        style={s.gun}
        numberOfLines={1}
        accessibilityRole="header"
        accessibilityLabel={gun ? gunEtiketOkunur(gun) : undefined}>
        {gun ? gunEtiketBaslik(gun) : ''}
      </Text>
      <Text style={s.ozet} numberOfLines={1} onLayout={(e) => setTekSatirH(e.nativeEvent.layout.height)}>
        {kisa ? ozetKisa : ozet}
      </Text>
      {ozetKisa ? (
        <View
          testID="gunBasligiOzetOlcum"
          pointerEvents="none"
          style={s.olcum}
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants">
          <Text style={s.ozet} onLayout={(e) => setTamH(e.nativeEvent.layout.height)}>
            {ozet}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  kolon: { flex: 1, minWidth: 0 },
  gun: { ...baslikStili(19), color: renk.metin },
  ozet: { fontFamily: yazi.normal, fontSize: 13, color: renk.ikincil },
  olcum: { position: 'absolute', left: 0, right: 0, top: 0, opacity: 0 },
});
