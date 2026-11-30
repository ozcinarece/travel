// #776 KK1 (#758 KK12; UX önerileri kanvası `YerEkle_v18_Listende`, not `nYer18b`): "Listende N ›"e dokununca çekmece
// "Listendekiler · N" olur. Şerit: tutamak 40 × 5 #D5DAE5 (altında 10), başlık 18/800 ve sağda 36 pt ✕ (#F6F7FA daire, 16 pt
// 2,6 çizgi), altında 10 pt boşluk ve 1 pt #E4E7EE çizgi. Satır: 56 pt foto (köşe 12) ya da kamera, ad (16/800 Lacivert), alt
// satırda 10 pt gün rengi noktası (güne atanmamışsa gri #C4C9D4) + "N. gün · kategori · {ad} ekledi" (13, #5B6178); sağda
// 34 pt "Çıkar" (1,5 pt #D5DAE5 çerçeve, 13/800 Lacivert). Satır 10 pt üst/alt, altında 1 pt #E4E7EE çizgi, aralık 12, kenar 16.
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { SayfaHali } from '@/components/harita/AltSayfa';
import { Kamera } from '@/components/ortak/YerSatiri';
import { Foto } from '@/components/ui/Foto';
import { SayfaKaydirmasi, useSayfaKaydirma } from '@/components/ui/sayfaCekme';
import { t } from '@/i18n';
import { anaV5, renk, yazi, yerEkleV18 } from '@/theme';

export type ListendekiSatir = {
  placeId: string;
  ad: string;
  /** "N. gün · kategori · {ad} ekledi" (`listendeAltSatir`). */
  alt: string;
  /** Noktanın rengi (`listendeNoktaRengi`). */
  nokta: string;
  foto: string | null | undefined;
  /** Verilmezse "Çıkar" yok (iyimser satır henüz sunucuda değil). */
  onCikar?: () => void;
};

const KENAR = 16;

/** Şerit; tutamağa dokunmak çekmeceyi `IlCekmeceSeridi` gibi açar / indirir (✕ değil: Listendekiler açık kalır). */
export function ListendekilerSeridi({ sayi, hal, onHal, onKapat }: { sayi: number; hal: SayfaHali; onHal: (h: SayfaHali) => void; onKapat: () => void }) {
  const katli = hal === 'katli';
  return (
    <View style={s.serit}>
      <Pressable accessibilityRole="button" accessibilityLabel={t(katli ? 'kesfet.cekmece.ac' : 'kesfet.cekmece.kapat')} onPress={() => onHal(katli ? 'yari' : 'katli')} hitSlop={8} style={s.tutamakDokunma}>
        <View style={s.tutamak} />
      </Pressable>
      <View style={s.baslikSatir}>
        <Text style={s.baslik} accessibilityRole="header" numberOfLines={1}>
          {t('kesfet.v18.listendekiler', { n: sayi })}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('kesfet.v18.listendekilerKapat')} onPress={onKapat} hitSlop={4} style={({ pressed }) => [s.kapat, pressed && { opacity: 0.7 }]}>
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={renk.metin} strokeWidth={2.6} strokeLinecap="round">
            <Path d="M6 6l12 12M18 6L6 18" />
          </Svg>
        </Pressable>
      </View>
    </View>
  );
}

export function ListendekilerGovdesi({ yukseklik, satirlar }: { yukseklik: number; satirlar: readonly ListendekiSatir[] }) {
  const kaydirma = useSayfaKaydirma();
  return (
    <SayfaKaydirmasi>
      <FlatList
        data={satirlar}
        keyExtractor={(x) => x.placeId}
        style={{ height: yukseklik }}
        contentContainerStyle={s.liste}
        onScroll={kaydirma}
        scrollEventThrottle={16}
        bounces={false}
        overScrollMode="never"
        renderItem={({ item }) => <ListendekiSatiri satir={item} />}
      />
    </SayfaKaydirmasi>
  );
}

function ListendekiSatiri({ satir }: { satir: ListendekiSatir }) {
  return (
    <View style={s.satir} testID={`listende-${satir.placeId}`}>
      <View style={s.bilgi} accessible accessibilityLabel={[satir.ad, satir.alt].filter(Boolean).join(', ')}>
        <View style={s.foto}>{satir.foto ? <Foto source={{ uri: satir.foto }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : <Kamera />}</View>
        <View style={s.metin}>
          <Text style={s.ad} numberOfLines={1}>
            {satir.ad}
          </Text>
          <View style={s.altSatir}>
            <View style={[s.nokta, { backgroundColor: satir.nokta }]} />
            <Text style={s.alt} numberOfLines={1}>
              {satir.alt}
            </Text>
          </View>
        </View>
      </View>
      {satir.onCikar ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('kesfet.v18.cikarEtiket', { ad: satir.ad })} onPress={satir.onCikar} hitSlop={5} style={({ pressed }) => [s.cikar, pressed && { opacity: 0.7 }]}>
          <Text style={s.cikarMetin}>{t('kesfet.v18.cikar')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  serit: { paddingTop: 8, paddingHorizontal: KENAR },
  tutamakDokunma: { alignSelf: 'center', paddingHorizontal: 30, paddingBottom: 10 },
  tutamak: { width: 40, height: 5, borderRadius: 3, backgroundColor: yerEkleV18.tutamak },
  baslikSatir: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: anaV5.cizgi },
  baslik: { flex: 1, minWidth: 0, fontFamily: yazi.ekstra, fontSize: 18, color: renk.metin },
  kapat: { width: 36, height: 36, borderRadius: 18, backgroundColor: anaV5.satirZemin, alignItems: 'center', justifyContent: 'center' },
  liste: { paddingHorizontal: KENAR, paddingBottom: 16 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: anaV5.cizgi },
  bilgi: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  foto: { width: 56, height: 56, borderRadius: 12, overflow: 'hidden', backgroundColor: anaV5.fotoYok },
  metin: { flex: 1, minWidth: 0, gap: 2 },
  ad: { fontFamily: yazi.ekstra, fontSize: 16, color: renk.metin },
  altSatir: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nokta: { width: 10, height: 10, borderRadius: 5 },
  alt: { flexShrink: 1, fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil },
  cikar: { height: 34, paddingHorizontal: 12, borderRadius: 17, borderWidth: 1.5, borderColor: yerEkleV18.cikarKenar, justifyContent: 'center' },
  cikarMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.metin },
});
