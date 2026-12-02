import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { yazi } from '@/theme';

import { yRenk } from './tema';

type Tur = 'birincil' | 'vurgu' | 'ikincil' | 'tehlikeMetin';

type Props = {
  baslik: string;
  onPress: () => void;
  tur?: Tur;
  /** Satır içi (34 px, kanvas bildirimdeki "Geri al" ölçüsü). */
  kucuk?: boolean;
  yukleniyor?: boolean;
  /** #882: başka bir işlem sürerken basılamaz (soluk). */
  devreDisi?: boolean;
  /** Metnin solunda 14 px ikon (kanvas: Önizle). */
  ikon?: ReactNode;
  /** #944 KK2: ekran okuyucunun okuduğu ad görünen yazıdan farklıysa (ör. "Hiçbiri" → bağlamlı ad). Yoksa görünen yazı. */
  erisimEtiketi?: string;
};

const RENK: Record<Tur, { zemin: string; metin: string; cerceve: string }> = {
  birincil: { zemin: yRenk.ana, metin: yRenk.zemin, cerceve: yRenk.ana },
  vurgu: { zemin: yRenk.vurgu, metin: yRenk.metin, cerceve: yRenk.vurgu },
  ikincil: { zemin: yRenk.zemin, metin: yRenk.ana, cerceve: yRenk.cerceve },
  // #933 KK3: çerçevesiz, zeminsiz metin düğmesi; yazı BO tehlike rengi (Hiçbiri gibi geri dönüşsüz ret).
  tehlikeMetin: { zemin: 'transparent', metin: yRenk.hata, cerceve: 'transparent' },
};

/**
 * #155 Düğme (kanvas BO-1 üst çubuk): 40 px, 12 köşe, 800. Vurgu = Mandalina + Lacivert yazı (Yayınla, 14 px, 18 yan);
 * ikincil = beyaz + 1,5 px Çizgi çerçeve + Gece yazı (Geçmiş, 13 px, 14 yan); birincil = Gece + beyaz yazı;
 * tehlikeMetin = zeminsiz, çerçevesiz kırmızı metin (#933, 40 px dokunma alanı korunur, 8 yan).
 */
export function Hap({ baslik, onPress, tur = 'ikincil', kucuk, yukleniyor, devreDisi, ikon, erisimEtiketi }: Props) {
  const r = RENK[tur];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={erisimEtiketi}
      accessibilityState={{ disabled: !!yukleniyor || !!devreDisi, busy: !!yukleniyor }}
      disabled={yukleniyor || devreDisi}
      onPress={onPress}
      style={({ pressed }) => [
        s.kap,
        kucuk ? s.kucuk : tur === 'tehlikeMetin' ? s.metinDugme : tur === 'ikincil' ? s.ikincil : s.dolu,
        { backgroundColor: r.zemin, borderColor: r.cerceve },
        (pressed || yukleniyor || devreDisi) && s.basili,
        // #944 KK1: zeminsiz, çerçevesiz kırmızı metin kapalıyken 0,7'de açık halinden ayırt edilmiyor; kapalıyken 0,45
        // (basılı an ve yükleniyor 0,7 kalır).
        devreDisi && !yukleniyor && tur === 'tehlikeMetin' && s.kapaliMetin,
      ]}>
      {yukleniyor ? <ActivityIndicator size="small" color={r.metin} /> : ikon}
      <Text style={[s.metin, !kucuk && (tur === 'birincil' || tur === 'vurgu') && s.metinBuyuk, { color: r.metin }]}>{baslik}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  kap: { height: 40, borderRadius: 12, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  ikincil: { paddingHorizontal: 14 },
  dolu: { paddingHorizontal: 18 },
  metinDugme: { paddingHorizontal: 8 },
  kucuk: { height: 34, paddingHorizontal: 12, borderRadius: 10 },
  basili: { opacity: 0.7 },
  kapaliMetin: { opacity: 0.45 },
  metin: { fontFamily: yazi.ekstra, fontSize: 13 },
  metinBuyuk: { fontSize: 14 },
});
