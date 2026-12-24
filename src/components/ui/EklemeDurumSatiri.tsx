// #388: ekleme sonucunun tek satırı. Hata: bugünkü hata satırı (uyarı rengi); bilgi (KK3): ikincil metin `#5B6178`.
// Bağlantı hatasında yanında "Tekrar dene" (KK1; Seyahatime al'daki "Tekrar dene" bağlantısıyla aynı görünüş).
import { Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';

import type { EklemeDurumu } from '@/features/ekleme/eklemeDurumu';
import { t } from '@/i18n';
import { useOlayDuyurusu, webCanliBolge } from '@/lib/duyuru';
import { anaV5, minDokunma, renk, yazi } from '@/theme';

/**
 * #388 inceleme: "Tekrar dene"nin dokunma alanı en az 44 pt. #403 (Geri al 44 pt): alan `minHeight` ile (hitSlop ebeveynin
 * dışına taşınca Android'de dokunuş gelmiyor); yatayda hitSlop kalır.
 */
export const TEKRAR_HIT_SLOP = { left: 10, right: 10 };
/** #403: "Tekrar dene" / "Geri al" yazı düğmesinin 44 pt alanı. */
export const tekrarAlani = { minHeight: minDokunma, justifyContent: 'center' } as const;
/**
 * #863 KK4: satırda 44 pt alan satırın içinde kalır (negatif boşluk yok); "Tekrar dene" görünürken satır 44 pt'ye çıkar.
 * Android ebeveynin dışına taşan dokunuşu iletmez; eski `marginVertical: -14` alanın üst ve alt 14 pt'sini ölü bırakıyordu.
 */
const satirTekrarAlani = tekrarAlani;
/** #863 KK4: satırın son öğesi; sağa taşan hitSlop da ebeveynin dışında kalırdı, yalnız soldaki (metin tarafı) kalır. */
const SATIR_HIT_SLOP = { left: TEKRAR_HIT_SLOP.left };

/**
 * `yeniden`: "Tekrar dene" satırı gösteren bileşenin kendi deneme yolundan geçsin (#388 inceleme; bekleme kilidi atlanmaz).
 * `pasif`: yeniden deneme sürerken "Tekrar dene" basılamaz (#411 inceleme; art arda basılmasın).
 */
export function EklemeDurumSatiri({ durum, metinStili, yeniden, pasif }: { durum: EklemeDurumu; metinStili?: TextStyle; yeniden?: () => void; pasif?: boolean }) {
  // #403 tek duyuru kalıbı: iki platformda da `announceForAccessibility` (#410); Android'de çift okunmasın diye canlı bölge yok.
  // Çevrimdışı hal satırı (`durumSatiri`) duyurulmaz: geçiş `baglanti.ts`'te zaten bir kez duyurulur (çapraz çift duyuru yok).
  useOlayDuyurusu(durum.durumSatiri ? null : (durum.duyuru ?? durum.metin));
  const metin = (
    <Text style={[durum.tur === 'bilgi' ? s.bilgi : s.hata, metinStili, durum.tur === 'bilgi' && { color: anaV5.ikincil }, durum.tekrar && { flex: 1 }]} {...webCanliBolge}>
      {durum.metin}
    </Text>
  );
  if (!durum.tekrar) return metin;
  return (
    <View style={s.satir}>
      {metin}
      <Pressable accessibilityRole="button" onPress={yeniden ?? durum.tekrar} disabled={pasif} accessibilityState={pasif ? { disabled: true } : undefined} hitSlop={SATIR_HIT_SLOP} style={[satirTekrarAlani, pasif && { opacity: 0.4 }]}>
        <Text style={s.tekrar}>{t('ekleme.tekrarDene')}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  satir: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hata: { fontFamily: yazi.yari, fontSize: 12, color: renk.uyari },
  bilgi: { fontFamily: yazi.yari, fontSize: 12, color: anaV5.ikincil },
  tekrar: { fontFamily: yazi.ekstra, fontSize: 12, color: renk.ana },
});
