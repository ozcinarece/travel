import { useState } from 'react';
import { Platform, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { t } from '@/i18n';
import { AYLAR_KISA, parcala } from '@/lib/takvim';
import type { Gun } from '@/lib/tipler';
import { renk, yazi } from '@/theme';

import { gunEtiketBaslik, gunEtiketKisa, gunEtiketOkunur } from './GunKartlari';

type Props = {
  gun: Gun | undefined;
  /**
   * #1439 KK3: alt satırın uzundan kısaya halleri, ör. ["09:00 – 13:28 · 3 durak · 25 dk yol", "09:00 – 13:28 · 3 durak",
   * "09:00 – 13:28"]. Sütuna tek satırda sığan ilki gösterilir; hiçbiri sığmazsa sonuncusu. #1463 KK2: boş gün ve hesaplanıyor
   * metninin de kısa adayı var ("Henüz durak yok", "Hesaplanıyor…").
   */
  ozetler: readonly string[];
  /** #1577 KK2: "Kaydedildi ✓" alt satırda özetin yerinde (başlık satırı 44 pt'yi aşmasın; önce hapın altındaydı). */
  kaydedildi?: boolean;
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
 * #1577 KK2: başlığın uzundan kısaya halleri — "1. gün · Cmt 26 Aralık", sığmazsa üç harfli ay "1. gün · Cmt 26 Ara", o da
 * sığmazsa gün adı düşer "1. gün · 26 Ara" (#1463 kuralı: kesilmez, kısalır). Tarihsiz gün tek hal: "1. gün".
 */
export function gunBaslikAdaylari(gun: Gun): string[] {
  if (!gun.date) return [gunEtiketBaslik(gun)];
  const { ay, gun: g } = parcala(gun.date);
  const n = gun.index;
  return [
    t('program.liste.gunBaslik', { n, tarih: gunEtiketBaslik(gun) }),
    t('program.liste.gunBaslik', { n, tarih: gunEtiketKisa(gun) }),
    t('program.liste.gunBaslik', { n, tarih: `${g} ${AYLAR_KISA[ay - 1]}` }),
  ];
}
/** #1577 KK2: ekran okuyucu "1. gün, Cumartesi 26 Aralık"; tarihsiz "1. gün". */
export function gunBaslikOkunur(gun: Gun): string {
  return gun.date ? t('program.liste.gunBaslikOkunur', { n: gun.index, tarih: gunEtiketOkunur(gun) }) : gunEtiketOkunur(gun);
}

/**
 * #140 (kanvas 11) → #1439: Program gün haritası alt sayfasının başlık sütunu (gün noktası ile ⋯ arası).
 * Üst satır kısa gün adıyla "Cmt 26 Aralık" (KK1); sütuna sığmazsa üç harfli ay "Cmt 26 Ara" (KK2). Ekran okuyucu her durumda
 * "Cumartesi 26 Aralık" okur (KK4). Alt satır tek satır; sığmayan parçalar sondan düşer (KK3). Sığma ekran genişliğine göre
 * değil, görünmez kopyaların bu sütunun genişliğinde kaç satır tuttuğuyla ölçülür (web ve native'de aynı: `onLayout`).
 * #1577 KK2: 15/700 başlık "1. gün · Cmt 26 Aralık" (adaylar `gunBaslikAdaylari`), satır ≤ 44 pt.
 */
export function GunBasligi({ gun, ozetler, kaydedildi = false }: Props) {
  const [baslikH, setBaslikH] = useState(0);
  const [baslikOlcumH, setBaslikOlcumH] = useState<(number | undefined)[]>([]);
  const [ozetH, setOzetH] = useState(0);
  const [ozetOlcumH, setOzetOlcumH] = useState<(number | undefined)[]>([]);

  const basliklar = gun ? gunBaslikAdaylari(gun) : [''];
  const olculecekBasliklar = basliklar.slice(0, -1);
  const baslik = basliklar[siganAday(basliklar.length, baslikH, baslikOlcumH)] ?? '';
  const olculecekOzetler = ozetler.slice(0, -1);
  const ozet = ozetler[siganAday(ozetler.length, ozetH, ozetOlcumH)] ?? '';
  const olcum = olculecekBasliklar.length > 0 || olculecekOzetler.length > 0;

  return (
    <View style={s.kolon}>
      <Text
        style={s.gun}
        numberOfLines={1}
        accessibilityRole="header"
        accessibilityLabel={gun ? gunBaslikOkunur(gun) : undefined}
        onLayout={(e) => setBaslikH(e.nativeEvent.layout.height)}>
        {baslik}
      </Text>
      {kaydedildi ? (
        <Text testID="gunBasligiKaydedildi" style={[s.ozet, s.kaydedildi]} numberOfLines={1} accessibilityLiveRegion="polite">
          {t('program.liste.kaydedildi')}
        </Text>
      ) : (
        <Text style={s.ozet} numberOfLines={1} onLayout={(e) => setOzetH(e.nativeEvent.layout.height)}>
          {ozet}
        </Text>
      )}
      {olcum ? (
        <View
          testID="gunBasligiOlcum"
          pointerEvents="none"
          style={olcumStili()}
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants">
          {olculecekBasliklar.map((metin, i) => (
            <Text
              key={`b${i}`}
              testID={i === 0 ? 'gunBasligiOlcumBaslik' : `gunBasligiOlcumBaslik${i}`}
              style={s.gun}
              onLayout={(e) => {
                const h = e.nativeEvent.layout.height;
                setBaslikOlcumH((onceki) => {
                  const yeni = [...onceki];
                  yeni[i] = h;
                  return yeni;
                });
              }}>
              {metin}
            </Text>
          ))}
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
  // #1577 KK2: gün adı 15/700, özet 13 (önce 19 başlık yazısı); iki satır 20 + 17 = 37 ≤ 44 pt.
  gun: { fontFamily: yazi.kalin, fontSize: 15, lineHeight: 20, color: renk.metin },
  ozet: { fontFamily: yazi.normal, fontSize: 13, lineHeight: 17, color: renk.ikincil },
  kaydedildi: { fontFamily: yazi.ekstra, color: renk.basariMetin },
  olcum: { position: 'absolute', left: 0, right: 0, top: 0, height: 0, overflow: 'hidden', opacity: 0 },
});
