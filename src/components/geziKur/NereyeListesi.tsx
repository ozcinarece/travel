// #1058 Kur v39 (UX önerileri kanvası r50 `Kur_v39_Nereye`, not `nKur39`): "Nereye" kutusuna yazarken tek liste. Ölçüler kanvastan:
// - Satır: iç 10/16, aralık 12; ilk satır vurgulu (#EEF3FF). Solda 40 pt kutu (köşe 12; vurguluda beyaz, diğerlerinde #F6F7FA),
//   içinde 20 pt Gece konum ikonu (çizgi 2). Ad 16: yazılanla eşleşen parça 800, kalanı 500; alt satır 13 #5B6178. Vurgulu
//   satırın sağında "Seç ›" 13/800 Gece.
// - Kutunun altında 6 pt boşluk. "{İL} İÇİN HAZIR GEZİLER": iç 14/16/4, 13/800 #5B6178, harf aralığı 0,04 em.
// - Hazır gezi satırı: iç 8/16, aralık 12; 64 pt kapak (köşe 14), ad 16/800, alt satır 13 #5B6178 (aralık 2), sağda "Gör ›" 13/800 Gece.
// #1083: Google önerileri beklenirken ekranın yükleme çarkı (KK2); rehberli şehirler yüklenene kadar satırlar pasif (KK4); ekran
// okuyucu ipuçları (KK5).
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { SeyahatKapagi } from '@/components/seyahatler/SeyahatKapagi';
import { Foto } from '@/components/ui/Foto';
import { GoogleAtfi } from '@/components/yerler/GoogleAtfi';
import { adParcalari } from '@/features/geziKur/nereye';
import { t } from '@/i18n';
import { renk, yazi } from '@/theme';

import { kurRenk, type Kapak } from './RotaKarti';

export type ListeSatiri = { anahtar: string; ad: string; alt: string; onPress: () => void };
export type HazirSatiri = { id: string; ad: string; alt: string; kapak: Kapak; onPress: () => void };

type Props = {
  satirlar: ListeSatiri[];
  sorgu: string;
  /** Çözülmekte olan satırın anahtarı ("Seç ›" yerine çark; diğer dokunuşlar beklenir). */
  mesgul: string | null;
  /** Google satırlarının durumu ("Sonuç bulunamadı", hata); yoksa null. */
  durum: string | null;
  /** #1083 KK2: satırlar beklenirken (Google Autocomplete, rehberli şehirler) çark. */
  bekliyor?: boolean;
  /** #1083 KK4: satırlar henüz dokunulamaz (rehberli şehirler yüklenmedi). */
  pasif?: boolean;
  /** Satırlar Google Autocomplete'ten: altında "Google Maps" atfı. */
  google: boolean;
  hazirBaslik: string | null;
  hazirlar: HazirSatiri[];
  /** Hazır geziler yüklenirken çark, alınamazsa "Tekrar dene"; yoksa null. */
  hazirDurumu: ReactNode;
};

export function NereyeListesi({ satirlar, sorgu, mesgul, durum, bekliyor = false, pasif = false, google, hazirBaslik, hazirlar, hazirDurumu }: Props) {
  return (
    <View style={s.kap} testID="nereye-listesi">
      {satirlar.map((x, i) => (
        <Satir key={x.anahtar} satir={x} sorgu={sorgu} vurgulu={i === 0} mesgul={mesgul === x.anahtar} pasif={pasif || !!mesgul} testID={`nereye-satir-${i}`} />
      ))}
      {/* Ekranın yükleme deseni (hazır geziler yüklenirkenki çark, `GeziKurEkrani` `akisDurumu`). */}
      {bekliyor ? <ActivityIndicator accessibilityLabel={t('genel.yukleniyor')} color={renk.ana} style={s.cark} testID="nereye-bekliyor" /> : null}
      {google ? <GoogleAtfi stil={s.atif} /> : null}
      {durum ? <Text style={s.durum}>{durum}</Text> : null}
      {hazirDurumu ??
        (hazirBaslik && hazirlar.length > 0 ? (
          <View testID="nereye-hazirlar">
            <Text accessibilityRole="header" style={s.baslik}>
              {hazirBaslik.toLocaleUpperCase('tr')}
            </Text>
            {hazirlar.map((g) => (
              <HazirGezi key={g.id} gezi={g} />
            ))}
          </View>
        ) : null)}
    </View>
  );
}

function Satir({ satir, sorgu, vurgulu, mesgul, pasif, testID }: { satir: ListeSatiri; sorgu: string; vurgulu: boolean; mesgul: boolean; pasif: boolean; testID: string }) {
  const [kalin, kalan] = adParcalari(satir.ad, sorgu);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[satir.ad, satir.alt].filter(Boolean).join(', ')}
      accessibilityHint={t('geziKur.nereye.satirIpucu')}
      accessibilityState={{ busy: mesgul, disabled: pasif }}
      disabled={pasif}
      onPress={satir.onPress}
      style={({ pressed }) => [s.satir, vurgulu && s.satirVurgulu, pressed && { opacity: 0.7 }]}
      testID={testID}>
      <View style={[s.ikonKutu, vurgulu && s.ikonKutuVurgulu]}>
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={kurRenk.lacivert} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <Path d="M12 21s-6-5.5-6-10a6 6 0 0 1 12 0c0 4.5-6 10-6 10z" />
          <Circle cx={12} cy={11} r={2.2} />
        </Svg>
      </View>
      <View style={s.metinler}>
        <Text style={s.ad} numberOfLines={1}>
          <Text style={s.adKalin}>{kalin}</Text>
          {kalan}
        </Text>
        {satir.alt ? (
          <Text style={s.alt} numberOfLines={1}>
            {satir.alt}
          </Text>
        ) : null}
      </View>
      {mesgul ? <ActivityIndicator color={kurRenk.lacivert} /> : vurgulu ? <Text style={s.sag}>{t('geziKur.nereye.sec')}</Text> : null}
    </Pressable>
  );
}

function HazirGezi({ gezi }: { gezi: HazirSatiri }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${gezi.ad}, ${gezi.alt}`} accessibilityHint={t('geziKur.nereye.geziIpucu')} onPress={gezi.onPress} style={({ pressed }) => [s.gezi, pressed && { opacity: 0.7 }]} testID={`nereye-gezi-${gezi.id}`}>
      <View style={s.kapak}>
        {gezi.kapak.uri ? (
          <Foto source={{ uri: gezi.kapak.uri }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
        ) : (
          <SeyahatKapagi kimlik={gezi.id} yukseklik={KAPAK} genislik={KAPAK} kose={14} />
        )}
      </View>
      <View style={s.geziMetin}>
        <Text style={s.geziAd} numberOfLines={2}>
          {gezi.ad}
        </Text>
        <Text style={s.alt} numberOfLines={1}>
          {gezi.alt}
        </Text>
      </View>
      <Text style={s.sag}>{t('geziKur.nereye.gor')}</Text>
    </Pressable>
  );
}

const KAPAK = 64;

const s = StyleSheet.create({
  kap: { paddingTop: 6 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 16 },
  satirVurgulu: { backgroundColor: kurRenk.seciliSatir },
  ikonKutu: { width: 40, height: 40, borderRadius: 12, backgroundColor: kurRenk.kutuZemin, alignItems: 'center', justifyContent: 'center' },
  ikonKutuVurgulu: { backgroundColor: kurRenk.beyaz },
  metinler: { flex: 1 },
  ad: { fontFamily: yazi.orta, fontSize: 16, color: kurRenk.metin },
  adKalin: { fontFamily: yazi.ekstra },
  alt: { fontFamily: yazi.normal, fontSize: 13, color: kurRenk.ikincil },
  sag: { fontFamily: yazi.ekstra, fontSize: 13, color: kurRenk.lacivert },
  atif: { paddingHorizontal: 16 },
  cark: { marginTop: 24 },
  durum: { paddingTop: 12, paddingHorizontal: 16, fontFamily: yazi.normal, fontSize: 15, lineHeight: 21, color: kurRenk.ikincil },
  baslik: { paddingTop: 14, paddingHorizontal: 16, paddingBottom: 4, fontFamily: yazi.ekstra, fontSize: 13, letterSpacing: 0.52, color: kurRenk.ikincil },
  gezi: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 16 },
  kapak: { width: KAPAK, height: KAPAK, borderRadius: 14, overflow: 'hidden' },
  geziMetin: { flex: 1, gap: 2 },
  geziAd: { fontFamily: yazi.ekstra, fontSize: 16, color: kurRenk.metin },
});
