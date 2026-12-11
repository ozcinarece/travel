// #183 KK7: gezi bitti hatırlatması (uygulama içi). Son günün akşamı 20:00'den (seyahat saat dilimi) sonra, açık borcu ya da
// alacağı olan kişiye Gezi ve Harcamalar sayfasında "Kim kime ne borçlu" satırı; borçluya alacaklının IBAN'ı (eklediyse) yazılır.
// #230 (kanvas 25e): tek alacaklıya borçluysa IBAN gri kutuda "Paylaş" ile; IBAN yoksa "Sohbette iste".
// Yerel bildirim expo-notifications ister (yerel modül → yeni build); o gelene kadar bu satır bildirimin yerini tutar.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IbanKutusu } from '@/components/harcama/IbanKutusu';
import { sayiBicimi, type HarcamaOzeti } from '@/features/harcama/hesap';
import type { Kisiler } from '@/features/harcama/metin';
import { kisiYonelmeEki } from '@/features/davet/katilim';
import { t } from '@/i18n';
import { renk, yazi } from '@/theme';

/** `kenarsiz`: seyahat sayfası v7'de (#308 kanvas) turuncu sol kenar yok (#522 2. inceleme 5). */
export function HatirlatmaSatiri({
  ozet,
  k,
  ibanlar,
  onBakiyeler,
  seyahatId,
  kenarsiz = false,
}: {
  ozet: HarcamaOzeti;
  k: Kisiler;
  ibanlar: Map<string, string> | undefined;
  onBakiyeler: () => void;
  seyahatId: string;
  kenarsiz?: boolean;
}) {
  if (ozet.karsilar.length === 0) return null;
  const borclu = ozet.benimNet < 0;
  const satir = ozet.karsilar.map((x) => (borclu ? `${kisiYonelmeEki(k.ad(x.id))} ${sayiBicimi(x.tutar)} ₺` : `${k.ad(x.id)} ${sayiBicimi(x.tutar)} ₺`)).join(' · ');
  // Tek alacaklı varsa onun kutusu; IBAN sorgusu yanıt vermeden "eklemedi" gösterilmez.
  const alacakli = borclu && ozet.karsilar.length === 1 && ibanlar ? ozet.karsilar[0] : null;
  return (
    <View style={[s.kap, kenarsiz && s.kenarsiz]}>
      <View style={s.ust}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={s.baslik}>{t('harcama.hatirlatma.baslik')}</Text>
          <Text style={s.metin}>{borclu ? t('harcama.hatirlatma.borcun', { liste: satir }) : t('harcama.hatirlatma.alacagin', { liste: satir })}</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={onBakiyeler} hitSlop={6} style={({ pressed }) => [s.dugme, pressed && { opacity: 0.85 }]}>
          <Text style={s.dugmeMetin}>{t('harcama.bakiyeler')}</Text>
        </Pressable>
      </View>
      {alacakli ? <IbanKutusu ad={k.ad(alacakli.id)} iban={ibanlar?.get(alacakli.id)} tutar={alacakli.tutar} seyahatId={seyahatId} ayrildi={!k.uyeIdleri.includes(alacakli.id)} /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  kap: { gap: 10, paddingVertical: 12, paddingRight: 12, paddingLeft: 14, borderRadius: 14, backgroundColor: renk.zemin, borderLeftWidth: 3, borderLeftColor: renk.vurgu },
  kenarsiz: { borderLeftWidth: 0, paddingLeft: 12 },
  baslik: { fontFamily: yazi.ekstra, fontSize: 14, color: renk.metin },
  metin: { fontFamily: yazi.normal, fontSize: 13, lineHeight: 18, color: renk.ikincil },
  ust: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dugme: { height: 32, paddingHorizontal: 12, borderRadius: 10, backgroundColor: renk.yuzey, justifyContent: 'center' },
  dugmeMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.ana },
});
