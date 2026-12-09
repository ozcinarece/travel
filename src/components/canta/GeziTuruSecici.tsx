// #869 madde 4 (UX önerileri kanvası `Profil_v41_BosHaller` C, Ürün yorumu 2026-12-04): Profil › Çantam'da "+ Tür"ün açtığı
// gezi türü çoklu seçicisi. Alt çekmece (`v7pCekmece` ölçüleri): başlık "Gezi türü" ve altında "Birden çok tür seçebilirsin.";
// "Her gezi" satırı, 8 pt ayraç, sonra `ETIKETLER` sırasıyla 8 tür (uzun adlar). Satır en az 48, onay kutusu 22; altta Gece dolu
// "Tamam" (en az 48, köşe 24). Değişiklik anında yazılır, "Vazgeç" yok. Seçim kuralı `geziTuruDokunus`. Satır içi haplar kısa adla kalır.
// #1197 KK3: çekmece ekranın %85'ini aşarsa (büyük yazı boyutu) tür listesi kayar; başlık ve "Tamam" sabit kalır.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Svg, { Path } from 'react-native-svg';

import { HareketliModal } from '@/components/ui/HareketliModal';
import { V7P_PERDE, v7pCekmece } from '@/components/program/SecimMenusu';
import { CekilenSayfa, modalKokuStili, SayfaKaydirici } from '@/components/ui/sayfaCekme';
import { ETIKETLER, etiketAdi, geziTuruDokunus } from '@/features/canta/canta';
import { t } from '@/i18n';
import { cantaV20, renk, yazi } from '@/theme';

type Props = { acik: boolean; secili: string[]; onDegistir: (etiketler: string[]) => void; onKapat: () => void; onKapandi?: () => void };

export function GeziTuruSecici({ acik, secili, onDegistir, onKapat, onKapandi }: Props) {
  const dokun = (e: string | null) => onDegistir(geziTuruDokunus(secili, e));
  return (
    <HareketliModal visible={acik} onRequestClose={onKapat} onDismiss={onKapandi} perde={V7P_PERDE}>
      <GestureHandlerRootView style={modalKokuStili}>
        <View style={v7pCekmece.perde}>
          {/* #898 KK3: perde seçimi geri almaz (değişiklik anında yazılır); "Vazgeç" değil "Kapat" okunur. */}
          <Pressable style={StyleSheet.absoluteFill} onPress={onKapat} accessibilityRole="button" accessibilityLabel={t('canta.listem.kapat')} testID="gezi-turu-perde" />
          <CekilenSayfa onKapat={onKapat} style={[v7pCekmece.kutu, s.sinir]}>
            <View style={v7pCekmece.tutamac} />
            <View style={s.baslikKutu}>
              <Text accessibilityRole="header" style={[v7pCekmece.baslik, s.baslik]}>
                {t('canta.listem.geziTuru')}
              </Text>
              <Text style={s.not}>{t('canta.listem.geziTuruNot')}</Text>
            </View>
            <SayfaKaydirici style={s.liste} contentContainerStyle={s.listeIci} testID="gezi-turu-liste">
              <Satir metin={t('canta.herGezi')} secili={secili.length === 0} onPress={() => dokun(null)} testID="gezi-turu-her" />
              <View style={s.ayrac} testID="gezi-turu-ayrac" />
              {ETIKETLER.map((e, i) => (
                <Satir key={e} metin={etiketAdi(e)} secili={secili.includes(e)} cizgi={i < ETIKETLER.length - 1} onPress={() => dokun(e)} testID={`gezi-turu-${e}`} />
              ))}
            </SayfaKaydirici>
            <Pressable accessibilityRole="button" onPress={onKapat} style={({ pressed }) => [s.tamam, pressed && { opacity: 0.9 }]} testID="gezi-turu-tamam">
              <Text style={s.tamamMetin}>{t('canta.listem.tamam')}</Text>
            </Pressable>
          </CekilenSayfa>
        </View>
      </GestureHandlerRootView>
    </HareketliModal>
  );
}

function Satir({ metin, secili, cizgi, onPress, testID }: { metin: string; secili: boolean; cizgi?: boolean; onPress: () => void; testID: string }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: secili }}
      accessibilityLabel={metin}
      onPress={onPress}
      style={[s.satir, cizgi && s.satirCizgi]}
      testID={testID}>
      <View style={[s.kutu, secili ? s.kutuSecili : s.kutuBos]} testID={`${testID}-kutu`}>
        {secili ? (
          <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={renk.zemin} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <Path d="M5 12.5l4.5 4.5L19 7.5" />
          </Svg>
        ) : null}
      </View>
      <Text style={[s.satirMetin, secili && s.satirMetinSecili]}>{metin}</Text>
    </Pressable>
  );
}

// Kanvas `Profil_v41_BosHaller` C: başlık bloğu aralık 2, altı 8; başlık 18/800 (-0,3); not 13 `#4A5274`. Satır en az 48, aralık 14;
// kutu 22, köşe 6, boşken 2 pt `#C3C8D4`, seçiliyken Gece zemin beyaz ✓ (14, çizgi 3); ad 16, seçiliyken 600. Türler arasında
// 1 pt `#E4E7EE`; "Her gezi"nin altında kenardan kenara 8 pt `#F1F3F8` ayraç. "Tamam": üstü 16, 48, köşe 24, Gece; 15/800 beyaz.
// #1280 KK2: "Tamam" da en az 48 ve metinle büyür; 12 dikey dolgu + Figtree 15 satırı 48'in altında kaldığından varsayılan yazıda 48.
// #1262 KK1: satır en az 48 ve metinle büyür (büyük yazı boyutunda ad kırpılmaz, alt satıra geçer). Dikey 12 dolgu: Figtree 16'nın
// metin satırı (~19–21) + 24 dolgu + 1 çizgi 48'in altında kaldığından varsayılan yazıda satır yine 48. Onay kutusu satır ortasında kalır.
const s = StyleSheet.create({
  // #1197 KK3: çekmece en çok ekranın %85'i; liste küçülüp kayar (yanlara taşan ayraç için liste kutunun iç boşluğunu kendi taşır).
  sinir: { maxHeight: '85%' },
  liste: { flexGrow: 0, flexShrink: 1, marginHorizontal: -16 },
  listeIci: { paddingHorizontal: 16 },
  baslikKutu: { gap: 2, paddingBottom: 8 },
  baslik: { letterSpacing: -0.3 },
  not: { fontFamily: yazi.normal, fontSize: 13, color: renk.ikincil },
  satir: { minHeight: 48, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 14 },
  satirCizgi: { borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi },
  kutu: { width: 22, height: 22, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  kutuBos: { borderWidth: 2, borderColor: cantaV20.bosKenar },
  kutuSecili: { backgroundColor: renk.ana },
  satirMetin: { flex: 1, fontFamily: yazi.normal, fontSize: 16, color: renk.metin },
  satirMetinSecili: { fontFamily: yazi.yari },
  ayrac: { height: 8, marginHorizontal: -16, backgroundColor: renk.haritaZemin },
  tamam: { marginTop: 16, minHeight: 48, paddingVertical: 12, borderRadius: 24, backgroundColor: renk.ana, alignItems: 'center', justifyContent: 'center' },
  tamamMetin: { fontFamily: yazi.ekstra, fontSize: 15, color: renk.zemin },
});
