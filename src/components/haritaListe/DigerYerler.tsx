// #1020 Harita v38 (UX önerileri kanvası r48 `Harita_v38_Liste`, not `nHarita38`): Yer ekle ve sihirbaz listesinde önerilerimizin
// altındaki "Yakındaki diğer yerler" bölümü — gri ayraç "YAKINDAKİ DİĞER YERLER · Google Maps" (KK5, KK10) ve Google yerlerinin
// satırları: #1285 KK14'te 56 pt #F1F3F4 düz kutu + 24 pt #80868B ikon (önceden 28 pt gri daire; kanvas `Harita_v40_FotoAtif` C), ad 15/800, "tür · otele km" 13 #5B6178, ince çerçeveli "+ Ekle" (KK5). Satıra dokunmak
// küçük yer kartını açar (KK4, #909). Yerler yalnız ekranda (PRD §7); bu bileşen yalnız çizer, istek ve süzgeç HaritaListe'de.
import { memo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type AccessibilityActionEvent, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { DigerYer } from '@/features/yerler/api';
import { v40Gorunumu } from '@/features/yerler/haritaV40';
import { t } from '@/i18n';
import { anaV5, haritaV38, haritaV40, renk, yazi } from '@/theme';

import { v18EkleEtiketi } from '../kesfet/YerEkleSatiri';
import { ListeFotoKutusu } from './ListeFotoKutusu';

/** Bölümün hali: `bekliyor` (henüz görünmedi ya da istek yolda) · `hata` (günlük sınır ya da başka hata) · `hazir`. */
export type DigerDurumu = 'bekliyor' | 'hata' | 'hazir';

export type DigerSatiri = DigerYer & { alt: string };

type Props = {
  durum: DigerDurumu;
  satirlar: readonly DigerSatiri[];
  /** Ekleme sürerken düğmesi çarklı satırlar. */
  mesgul: ReadonlySet<string>;
  /** Bölümün yüksekliği: ayracın listedeki yeri içerik boyundan bununla bulunur (KK7 tembel yükleme eşiği). */
  onYukseklik: (h: number) => void;
  onSatirBas: (y: DigerYer) => void;
  onEkle: (y: DigerYer) => void;
};

/**
 * KK5 · KK7 · KK9: bölüm. Hazır ve boşsa hiç çizilmez (yalnız ayraç kalmasın). Günlük Google sınırı ya da başka hata: ayraç
 * altında "Şu an gösterilemiyor" (kanvasta çizimi yok: listenin boş metni biçimi). Yüklenirken listenin çarkı.
 */
export const DigerYerlerBolumu = memo(function DigerYerlerBolumu({ durum, satirlar, mesgul, onYukseklik, onSatirBas, onEkle }: Props) {
  if (durum === 'hazir' && satirlar.length === 0) return null;
  return (
    <View testID="diger-bolum" onLayout={(e: LayoutChangeEvent) => onYukseklik(e.nativeEvent.layout.height)}>
      <View testID="diger-ayrac" accessible accessibilityRole="header" accessibilityLabel={t('kesfet.v38.digerBaslikEtiket', { atif: t('yerler.atif') })} style={s.ayrac}>
        <Text style={s.ayracMetin} numberOfLines={1}>
          {t('kesfet.v38.digerBaslik')}
        </Text>
        {/* KK10 (Ürün değişiklik isteği 4): harita dışındaki Places içeriğinin atfı "Google Maps" — uygulamanın geri kalanıyla aynı
            metin (`yerler.atif`, çevrilmez, tek satır); ayraçta kanvas biçimiyle (11 #5B6178). */}
        <Text testID="diger-atif" style={s.atif} numberOfLines={1} {...({ translate: 'no' } as object)}>
          {t('yerler.atif')}
        </Text>
      </View>
      {durum === 'bekliyor' ? (
        <ActivityIndicator testID="diger-yukleniyor" accessibilityLabel={t('kesfet.v38.yukleniyor')} color={renk.ana} style={s.cark} />
      ) : durum === 'hata' ? (
        <Text testID="diger-gosterilemiyor" style={s.bos}>
          {t('kesfet.v38.gosterilemiyor')}
        </Text>
      ) : (
        satirlar.map((y) => <DigerSatir key={y.place_id} yer={y} mesgul={mesgul.has(y.place_id)} onPress={onSatirBas} onEkle={onEkle} />)
      )}
    </View>
  );
});

const DigerSatir = memo(function DigerSatir({ yer, mesgul, onPress, onEkle }: { yer: DigerSatiri; mesgul: boolean; onPress: (y: DigerYer) => void; onEkle: (y: DigerYer) => void }) {
  const ekleEtiketi = v18EkleEtiketi(yer.ad, { listede: false, mesgul, onPress: () => onEkle(yer) });
  const eylem = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'ekle' && !mesgul) onEkle(yer);
  };
  return (
    <Pressable
      testID={`diger-${yer.place_id}`}
      accessibilityRole="button"
      accessibilityLabel={[yer.ad, yer.alt].filter(Boolean).join(', ')}
      accessibilityHint={t('kesfet.v37.satirIpucu')}
      accessibilityActions={mesgul ? [] : [{ name: 'ekle', label: t('ilOneri.eylemEkle') }]}
      onAccessibilityAction={eylem}
      onPress={() => onPress(yer)}
      style={({ pressed }) => [s.satir, pressed && { opacity: 0.85 }]}>
      {/* #1285 KK14 (kanvas `Harita_v40_FotoAtif` C): öneri satırıyla aynı 56 pt kutu — #F1F3F4 düz zemin, ortada 24 pt #80868B
          kategori ikonu, rozet yok. Google fotoğrafı yok (KK15–KK16 ayrı iş; ek istek 0). */}
      <ListeFotoKutusu id={yer.place_id} onek="google-foto" zemin={haritaV40.googleKutu} ikonRengi={haritaV40.googleKutuIkon} glif={v40Gorunumu(null, yer.primary_type).glif} />
      <View style={s.metin}>
        <Text testID={`diger-ad-${yer.place_id}`} style={s.ad} numberOfLines={1}>
          {yer.ad}
        </Text>
        {yer.alt ? (
          <Text style={s.alt} numberOfLines={1}>
            {yer.alt}
          </Text>
        ) : null}
      </View>
      {/* Kanvas: 32 pt, köşe 16, 1,5 pt #C3C8D4 çerçeve, "+ Ekle" 13/800 Lacivert, 12 pt artı (3 çizgi). */}
      <Pressable
        testID={`diger-ekle-${yer.place_id}`}
        accessibilityRole="button"
        accessibilityLabel={ekleEtiketi}
        accessibilityState={{ busy: mesgul }}
        disabled={mesgul}
        hitSlop={6}
        onPress={() => onEkle(yer)}
        style={({ pressed }) => [s.ekle, pressed && { opacity: 0.7 }]}>
        {mesgul ? (
          <ActivityIndicator size="small" color={renk.ana} />
        ) : (
          <>
            <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={renk.ana} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M12 5v14M5 12h14" />
            </Svg>
            <Text style={s.ekleMetin}>{t('kesfet.v18.ekle')}</Text>
          </>
        )}
      </Pressable>
    </Pressable>
  );
});

const s = StyleSheet.create({
  // Kanvas: 14/16/6 dolgu, #F6F7F9 zemin, altta 1 pt #E4E7EE; "YAKINDAKİ DİĞER YERLER" 12/800 #5B6178 (0,05 em), sağda "Google" 11.
  ayrac: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: 14, paddingBottom: 6, paddingHorizontal: 16, backgroundColor: haritaV38.ayracZemin, borderBottomWidth: 1, borderBottomColor: anaV5.cizgi },
  ayracMetin: { flexShrink: 1, fontFamily: yazi.ekstra, fontSize: 12, letterSpacing: 0.6, color: anaV5.ikincil },
  atif: { flexShrink: 0, fontFamily: yazi.normal, fontSize: 11, color: anaV5.ikincil },
  cark: { paddingVertical: 24 },
  bos: { fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil, textAlign: 'center', paddingVertical: 24, paddingHorizontal: 16 },
  // Kanvas (#1285 KK14, `Harita_v40_Kategori`): 8/16 dolgu, aralık 12, altta 1 pt #E4E7EE.
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: anaV5.cizgi, backgroundColor: renk.zemin },
  metin: { flex: 1, minWidth: 0, gap: 1 },
  // #1285 KK14 (kanvas `Harita_v40_FotoAtif` C): ad 15/800 (önceden 700), öneri satırıyla aynı.
  ad: { fontFamily: yazi.ekstra, fontSize: 15, color: renk.metin },
  alt: { fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil },
  ekle: { height: 32, minWidth: 44, paddingHorizontal: 11, borderRadius: 16, borderWidth: 1.5, borderColor: haritaV38.inceCerceve, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  ekleMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.ana },
});
