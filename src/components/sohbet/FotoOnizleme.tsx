// #227 KK1 (kanvas 26b-A): galeride seçilen fotoğraf hemen gönderilmez. Tam ekran önizleme: zemin #0E1430, solda üstte Vazgeç (X),
// ortada "{seyahat}'ne gönder"; altta "Not ekle…" ve Mandalina "Gönder". Vazgeç (ya da geri tuşu) hiçbir şey yüklemez; yükleme
// yalnız Gönder'e basılınca, çağıran tarafta başlar.
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HareketliModal } from '@/components/ui/HareketliModal';
import { Foto } from '@/components/ui/Foto';
import { Ikon } from '@/components/ui/Ikon';
import { BildirimKatmani } from '@/components/ui/KisaBildirim';
import type { SecilenFoto } from '@/features/sohbet/sorgular';
import { t } from '@/i18n';
import { yonelmeEkli } from '@/lib/ek';
import { renk, yazi } from '@/theme';

type Props = {
  /** #921: üst bileşen kapanış hareketi için sayfayı çizili tutar; `false` iken solarak kapanır. */
  acik?: boolean;
  foto: SecilenFoto;
  seyahatAdi: string;
  /** Önizleme açılırken nota yazılacak metin (ana giriş kutusunda yazılmış olan). */
  ilkNot: string;
  /** Yükleme sürerken Gönder ve Vazgeç pasif. */
  gonderiliyor: boolean;
  cevrimdisi: boolean;
  /** Önizleme açıkken çıkan hata (yükleme ya da mesaj yazılamadı) burada gösterilir; ekranın bildirimi Modal'ın arkasında kalır. */
  bildirim: string | null;
  /** #785 KK2: o anki not da verilir; yazma hatasından sonra çağıran onu ana kutuya aktarabilir. */
  onVazgec: (not: string) => void;
  onGonder: (not: string) => void;
};

const YARI_SEFFAF = 'rgba(255,255,255,0.14)';

export function FotoOnizleme({ acik = true, foto, seyahatAdi, ilkNot, gonderiliyor, cevrimdisi, bildirim, onVazgec, onGonder }: Props) {
  const kenar = useSafeAreaInsets();
  // Çağıran her seçimde yeniden kurar: not, ana kutuda yazılmış olanla başlar.
  const [not, setNot] = useState(ilkNot);
  const hedef = yonelmeEkli(seyahatAdi);
  const pasif = gonderiliyor || cevrimdisi;
  const gonderBas = () => {
    if (!pasif) onGonder(not.trim());
  };
  const vazgec = () => onVazgec(not);
  const baslik = hedef ? t('sohbet.foto.onizlemeBaslik', { hedef }) : t('sohbet.foto.onizlemeBaslikEksiz');

  return (
    <HareketliModal visible={acik} onRequestClose={vazgec} statusBarTranslucent tur="solma">
      {/* #775 KK4: Android'de de klavye kadar kalk (#117: Modal içinde pencere yeniden boyutlanmaz); "Not ekle…" ve Gönder klavyenin üstünde. */}
      <KeyboardAvoidingView style={s.ekran} behavior="padding">
        <View style={[s.ust, { paddingTop: kenar.top + 8 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('sohbet.foto.vazgec')} accessibilityState={{ disabled: gonderiliyor }} disabled={gonderiliyor} onPress={vazgec} style={({ pressed }) => [s.vazgec, pressed && { opacity: 0.8 }]}>
            <Ikon ad="kapat" boyut={18} renk={renk.zemin} kalinlik={2.3} />
          </Pressable>
          <Text style={s.baslik} numberOfLines={1} accessibilityRole="header">
            {baslik}
          </Text>
          <View style={{ width: 44 }} />
        </View>

        <View style={s.fotoAlani}>
          <Foto source={{ uri: foto.uri }} style={StyleSheet.absoluteFill} contentFit="contain" accessibilityLabel={t('sohbet.foto.secilen')} />
        </View>

        {bildirim ? (
          <BildirimKatmani style={s.bildirim} pointerEvents="none" accessibilityLiveRegion="polite">
            <Text style={s.bildirimMetin}>{bildirim}</Text>
          </BildirimKatmani>
        ) : null}

        <View style={[s.alt, { paddingBottom: Math.max(kenar.bottom, 12) }]}>
          <TextInput
            value={not}
            onChangeText={setNot}
            placeholder={t('sohbet.foto.notEkle')}
            placeholderTextColor="rgba(255,255,255,0.6)"
            maxLength={2000}
            accessibilityLabel={t('sohbet.foto.not')}
            style={s.not}
            returnKeyType="send"
            onSubmitEditing={gonderBas}
          />
          <Pressable
            testID="foto-gonder"
            accessibilityRole="button"
            accessibilityLabel={t('sohbet.foto.gonder')}
            accessibilityState={{ disabled: pasif, busy: gonderiliyor }}
            accessibilityHint={cevrimdisi ? t('geziSayfasi.cevrimdisi.baglantiYok') : undefined}
            disabled={pasif}
            onPress={gonderBas}
            style={({ pressed }) => [s.gonder, cevrimdisi && { opacity: 0.4 }, pressed && { opacity: 0.85 }]}
          >
            {gonderiliyor ? <ActivityIndicator size="small" color={renk.metin} /> : <Ikon ad="gonder" boyut={16} renk={renk.metin} kalinlik={2.3} />}
            <Text style={s.gonderMetin}>{t('sohbet.foto.gonder')}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </HareketliModal>
  );
}

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.metin },
  ust: { paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  vazgec: { width: 44, height: 44, borderRadius: 12, backgroundColor: YARI_SEFFAF, alignItems: 'center', justifyContent: 'center' },
  baslik: { flexShrink: 1, fontFamily: yazi.ekstra, fontSize: 14, color: renk.zemin, textAlign: 'center' },
  // Kanvas: fotoğraf üst çubuğun 24 px altından başlar, tam genişlik.
  fotoAlani: { flex: 1, marginTop: 24, marginBottom: 12 },
  alt: { paddingTop: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 },
  not: { flex: 1, height: 46, paddingHorizontal: 14, borderRadius: 14, backgroundColor: YARI_SEFFAF, color: renk.zemin, fontFamily: yazi.normal, fontSize: 15 },
  gonder: { height: 46, paddingHorizontal: 16, borderRadius: 12, backgroundColor: renk.vurgu, flexDirection: 'row', alignItems: 'center', gap: 6 },
  // Sohbet ekranındaki kısa bildirimle aynı görünüm (Modal'ın içinde).
  bildirim: { marginHorizontal: 20, marginBottom: 4, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14, backgroundColor: renk.zemin },
  bildirimMetin: { fontFamily: yazi.yari, fontSize: 14, color: renk.metin, textAlign: 'center' },
  gonderMetin: { fontFamily: yazi.ekstra, fontSize: 15, color: renk.metin },
});
