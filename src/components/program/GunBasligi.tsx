import { useState } from 'react';
import { Platform, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { t } from '@/i18n';
import type { Gun } from '@/lib/tipler';
import { baslikStili, renk, yazi } from '@/theme';

import { gunEtiketBaslik, gunEtiketKisa, gunEtiketOkunur } from './GunKartlari';

type Props = {
  gun: Gun | undefined;
  /**
   * #1439 KK3: alt satırın uzundan kısaya halleri, ör. ["09:00 – 13:28 · 3 durak · 25 dk yol", "09:00 – 13:28 · 3 durak",
   * "09:00 – 13:28"]. Sütuna tek satırda sığan ilki gösterilir; hiçbiri sığmazsa sonuncusu. #1463 KK2: boş gün ve hesaplanıyor
   * metninin de kısa adayı var ("Henüz durak yok", "Hesaplanıyor…").
   */
  ozetler: readonly string[];
};

/** #1439: ölçüm kopyası tek satırlık yüksekliğin belirgin üstüne çıkıyorsa (ikinci satıra kayıyorsa) metin sığmıyor. */
export function tekSatiraSigiyor(tekSatirH: number, olcumH: number | undefined): boolean {
  return !(tekSatirH > 0 && (olcumH ?? 0) > tekSatirH * 1.5);
}

/**
 * #1463 KK3: ölçüm kopyasının kabı. Sütun genişliğinde (left/right 0; ölçüm buna dayanır) ama yüksekliği 0 ve taşanı kırpılır:
 * iki satıra kayan kopya başlık satırının dışına taşmaz. Web'de ayrıca `visibility: hidden` (yerleşim ve `onLayout` sürer, tarayıcının
 * sayfada bul'u ve erişilebilirlik ağacı görmez) ve seçilemez. Görsel değişiklik yok.
 */
export function olcumStili(os: string = Platform.OS): ViewStyle[] {
  return os === 'web' ? [s.olcum, WEB_GIZLI] : [s.olcum];
}
// `visibility` RN tiplerinde yok; react-native-web CSS'e olduğu gibi geçirir.
const WEB_GIZLI = { visibility: 'hidden', userSelect: 'none' } as unknown as ViewStyle;

/** Alt satırın değerleri (`program.liste.ozet*` metinleri için). */
export type GunOzetiDegerleri = { bas: string; bit: string; n: number; yol: number };

/**
 * #1439 KK3 · #1463 KK2: başlığın alt satır adayları, uzundan kısaya. Duraklı günde saatli üç aday; bitiş hesaplanırken
 * "09:00 – hesaplanıyor… · 3 durak" / "Hesaplanıyor…"; duraksız günde (ve `prog` yokken) boş gün metni. #1480 KK2 Ürün kararı (a):
 * `prog` null (seyahatin hiç günü yok) iken de boş gün metni ("Bu güne henüz durak eklenmedi", dar sütunda "Henüz durak yok");
 * yüklenme anı bu ekranda yok (veri gelmeden ekran çizilmez).
 */
export function gunOzetAdaylari(degerler: GunOzetiDegerleri | null, bitisBekleniyor: boolean): string[] {
  if (!degerler || degerler.n === 0) return [t('program.liste.ozetBos'), t('program.liste.ozetBosKisa')];
  if (bitisBekleniyor) return [t('program.liste.ozetHesaplaniyor', degerler), t('program.liste.ozetHesaplaniyorKisa')];
  return [t('program.liste.ozet', degerler), t('program.liste.ozetKisa', degerler), t('program.liste.ozetSaat', degerler)];
}

/** #1439: adaylardan (uzundan kısaya) sütuna sığan ilkinin sırası; ölçülmemiş aday sığıyor sayılır, hiçbiri sığmazsa sonuncusu. */
export function siganAday(adaySayisi: number, tekSatirH: number, olcumH: readonly (number | undefined)[]): number {
  for (let i = 0; i < adaySayisi - 1; i++) if (tekSatiraSigiyor(tekSatirH, olcumH[i])) return i;
  return Math.max(0, adaySayisi - 1);
}

/**
 * #140 (kanvas 11) → #1439: Program gün haritası alt sayfasının başlık sütunu (gün karesi ile ⋯ arası).
 * Üst satır kısa gün adıyla "Cmt 26 Aralık" (KK1); sütuna sığmazsa üç harfli ay "Cmt 26 Ara" (KK2). Ekran okuyucu her durumda
 * "Cumartesi 26 Aralık" okur (KK4). Alt satır tek satır; sığmayan parçalar sondan düşer (KK3). Sığma ekran genişliğine göre
 * değil, görünmez kopyaların bu sütunun genişliğinde kaç satır tuttuğuyla ölçülür (web ve native'de aynı: `onLayout`).
 */
export function GunBasligi({ gun, ozetler }: Props) {
  const [baslikH, setBaslikH] = useState(0);
  const [baslikOlcumH, setBaslikOlcumH] = useState<number>();
  const [ozetH, setOzetH] = useState(0);
  const [ozetOlcumH, setOzetOlcumH] = useState<(number | undefined)[]>([]);

  const baslikTam = gun ? gunEtiketBaslik(gun) : '';
  const baslikKisa = gun?.date ? gunEtiketKisa(gun) : null;
  const baslik = baslikKisa && !tekSatiraSigiyor(baslikH, baslikOlcumH) ? baslikKisa : baslikTam;
  const olculecekOzetler = ozetler.slice(0, -1);
  const ozet = ozetler[siganAday(ozetler.length, ozetH, ozetOlcumH)] ?? '';
  const olcum = !!baslikKisa || olculecekOzetler.length > 0;

  return (
    <View style={s.kolon}>
      <Text
        style={s.gun}
        numberOfLines={1}
        accessibilityRole="header"
        accessibilityLabel={gun ? gunEtiketOkunur(gun) : undefined}
        onLayout={(e) => setBaslikH(e.nativeEvent.layout.height)}>
        {baslik}
      </Text>
      <Text style={s.ozet} numberOfLines={1} onLayout={(e) => setOzetH(e.nativeEvent.layout.height)}>
        {ozet}
      </Text>
      {olcum ? (
        <View
          testID="gunBasligiOlcum"
          pointerEvents="none"
          style={olcumStili()}
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants">
          {baslikKisa ? (
            <Text testID="gunBasligiOlcumBaslik" style={s.gun} onLayout={(e) => setBaslikOlcumH(e.nativeEvent.layout.height)}>
              {baslikTam}
            </Text>
          ) : null}
          {olculecekOzetler.map((metin, i) => (
            <Text
              key={i}
              testID={`gunBasligiOlcumOzet${i}`}
              style={s.ozet}
              onLayout={(e) => {
                const h = e.nativeEvent.layout.height;
                setOzetOlcumH((onceki) => {
                  const yeni = [...onceki];
                  yeni[i] = h;
                  return yeni;
                });
              }}>
              {metin}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  kolon: { flex: 1, minWidth: 0 },
  gun: { ...baslikStili(19), color: renk.metin },
  ozet: { fontFamily: yazi.normal, fontSize: 13, color: renk.ikincil },
  olcum: { position: 'absolute', left: 0, right: 0, top: 0, height: 0, overflow: 'hidden', opacity: 0 },
});
