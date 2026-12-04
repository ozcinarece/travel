import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { kose, renk, yazi } from '@/theme';

type Secenek<T extends string> = { deger: T; etiket: string; /** #143: dilimde etiketin solunda ikon (seçiliyse Gece, değilse ikincil). */ ikon?: (secili: boolean) => ReactNode };

/**
 * #136: segment seçici — Buz kap (köşe 12, 3 px dolgu), seçili beyaz dilim + Gece yazı.
 * #143 `buyuk` (kanvas 17–18 gezi sekmeleri): köşe 14, 4 px dolgu, 40 px dilim, 14 px yazı, seçili dilimde hafif gölge.
 * #1153 `kucuk` (kanvas 25b Bölüşüm): başlığın sağında içerik genişliğinde; köşe 10, 3 px dolgu, 28 px dilim, 12 px yazı, seçili dilimde gölge.
 * #1162 KK4 `kapali`: salt-okunur; dilimler basılmaz ve ekran okuyucuya `disabled` bildirir (görünüm aynı).
 */
export function SegmentSecici<T extends string>({ secenekler, deger, onDeger, buyuk, kucuk, kapali }: { secenekler: Secenek<T>[]; deger: T; onDeger: (d: T) => void; buyuk?: boolean; kucuk?: boolean; kapali?: boolean }) {
  const kap = (
    <View style={[s.kap, buyuk && s.kapBuyuk, kucuk && s.kapKucuk]} accessibilityRole="tablist">
      {secenekler.map((o) => {
        const secili = o.deger === deger;
        return (
          <Pressable key={o.deger} accessibilityRole="tab" accessibilityState={kapali ? { selected: secili, disabled: true } : { selected: secili }} disabled={kapali} onPress={() => onDeger(o.deger)} hitSlop={kucuk ? DIKEY_PAY : undefined} style={[s.dilim, buyuk && s.dilimBuyuk, kucuk && s.dilimKucuk, secili && s.secili, secili && buyuk && s.seciliGolge, secili && kucuk && s.seciliGolgeKucuk]}>
            {o.ikon?.(secili)}
            <Text style={[s.metin, buyuk && s.metinBuyuk, kucuk && s.metinKucuk, secili && (buyuk || kucuk ? s.seciliMetinBuyuk : s.seciliMetin)]} numberOfLines={1}>
              {o.etiket}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
  // Android hitSlop'u üst görünümün sınırında keser: `kucuk`ta saydam 5'er px sarmalayıcı, görünüm yerinde kalır (negatif kenar).
  // #1162 KK5: yalnız yerleşim yapan görünüm Android'de düzleşir, pay da kaybolur; `collapsable={false}` sarmalayıcıyı tutar.
  return kucuk ? (
    <View collapsable={false} testID="segment-kucuk-pay" style={s.kucukPay}>
      {kap}
    </View>
  ) : kap;
}

/** `kucuk` dilim 28 px: dikeyde 8'er = 44 pt dokunma alanı. */
const DIKEY_PAY = { top: 8, bottom: 8 };

const s = StyleSheet.create({
  kap: { flexDirection: 'row', gap: 2, padding: 3, borderRadius: kose.alan, backgroundColor: renk.yuzey },
  kapBuyuk: { gap: 4, padding: 4, borderRadius: 14 },
  dilim: { flex: 1, height: 36, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  dilimBuyuk: { height: 40, borderRadius: 11 },
  kapKucuk: { gap: 4, borderRadius: 10 },
  kucukPay: { paddingVertical: 5, marginVertical: -5 },
  dilimKucuk: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', height: 28, paddingHorizontal: 10, borderRadius: 8 },
  seciliGolgeKucuk: { shadowColor: renk.metin, shadowOpacity: 0.1, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  metinKucuk: { fontSize: 12 },
  secili: { backgroundColor: renk.zemin },
  seciliGolge: { shadowColor: renk.metin, shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  metin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.ikincil },
  metinBuyuk: { fontSize: 14 },
  seciliMetin: { color: renk.ana },
  seciliMetinBuyuk: { color: renk.metin },
});
