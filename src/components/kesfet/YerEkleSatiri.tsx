// #758 KK6 (UX önerileri kanvası `YerEkle_v18_Acilis`): Yer ekle v18 çekmece satırı — 56 pt foto (köşe 12) ya da kamera,
// "N · ad" (16/800 Lacivert), "kategori · otele X km" (13, #5B6178); sağda 34 pt hap: "+ Ekle" (1,5 pt Gece kenar, Gece metin)
// ya da "✓ Eklendi" (açık Mandalina zemin, #B4520A). Satır 10 pt üst/alt, altında 1 pt #E4E7EE çizgi, aralık 12.
// Erişilebilirlik `YerSatiri` gibi (#443 inceleme 2): satır düğme, ekle/çıkar satırın eylemi; düğme ayrı da dokunulur.
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type AccessibilityActionEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Kamera, yerSatiriEtiketi } from '@/components/ortak/YerSatiri';
import { Foto } from '@/components/ui/Foto';
import { t } from '@/i18n';
import { anaV5, renk, yazi, yerEkleV18 } from '@/theme';

const EKLENDI_METIN = yerEkleV18.eklendiMetin;

type Props = {
  no: number;
  ad: string;
  alt: string;
  foto: string | null | undefined;
  /** Verilmezse sağda düğme yok (yer eklenemez: kimlik ya da konum yok). */
  ekle?: { listede: boolean; mesgul: boolean; onPress: () => void; bekliyor?: boolean; pasif?: boolean };
  onPress?: () => void;
  ayrac?: boolean;
};

export function YerEkleSatiri({ no, ad, alt, foto, ekle, onPress, ayrac }: Props) {
  const baslik = t('kesfet.v18.satir', { n: no, ad });
  const etiket = yerSatiriEtiketi(baslik, alt);
  const dugmeEtiketi = ekle ? v18EkleEtiketi(ad, ekle) : '';
  const icerik = (
    <>
      <View style={s.foto}>{foto ? <Foto source={{ uri: foto }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Kamera />}</View>
      <View style={s.metin}>
        <Text style={s.ad} numberOfLines={1}>
          {baslik}
        </Text>
        {alt ? (
          <Text style={s.alt} numberOfLines={1}>
            {alt}
          </Text>
        ) : null}
      </View>
      {ekle ? <V18EkleDugmesi ekle={ekle} etiket={dugmeEtiketi} /> : null}
    </>
  );
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={etiket} style={[s.satir, ayrac && s.ayrac]}>
        {icerik}
      </View>
    );
  }
  const eylemler = ekle && !ekle.mesgul ? [{ name: 'ekle', label: ekle.listede ? (ekle.bekliyor ? t('ilOneri.eylemGuneTekrar') : t('ilOneri.eylemCikar')) : t('ilOneri.eylemEkle') }] : undefined;
  const eylem = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'ekle') ekle?.onPress();
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiket}
      accessibilityState={ekle ? { selected: ekle.listede, busy: ekle.mesgul } : undefined}
      accessibilityActions={eylemler}
      onAccessibilityAction={eylem}
      onPress={onPress}
      style={({ pressed }) => [s.satir, ayrac && s.ayrac, pressed && { opacity: 0.85 }]}>
      {icerik}
    </Pressable>
  );
}

/** #758 KK6 · KK10: satırın ve yüzen kartın "+ Ekle" / "✓ Eklendi" hapı (34 pt). #874 KK2: `pasif` — dokunuş bir şey yapmaz
 *  (seçili günde zaten olan yer); görünüm aynı, ekran okuyucu düğmeyi devre dışı okur. */
export function V18EkleDugmesi({ ekle, etiket }: { ekle: NonNullable<Props['ekle']>; etiket: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiket}
      accessibilityState={{ selected: ekle.listede, busy: ekle.mesgul, disabled: ekle.mesgul || !!ekle.pasif }}
      // Pressable `disabled` verilince erişilebilirlik durumunu ezer; yalnız meşgulken verilir (pasif ✓ dokunuşu yutar, satıra geçmez).
      disabled={ekle.mesgul || undefined}
      onPress={ekle.onPress}
      hitSlop={5}
      style={({ pressed }) => [s.dugme, ekle.listede ? s.eklendi : s.ekle, pressed && { opacity: 0.7 }]}>
      {ekle.mesgul ? (
        <ActivityIndicator size="small" color={renk.ana} />
      ) : (
        <>
          <Svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke={ekle.listede ? EKLENDI_METIN : renk.ana} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
            <Path d={ekle.listede ? 'M5 12.5l4.5 4.5L19 7.5' : 'M12 5v14M5 12h14'} />
          </Svg>
          <Text style={[s.dugmeMetin, { color: ekle.listede ? EKLENDI_METIN : renk.ana }]}>{t(ekle.listede ? 'kesfet.v18.eklendi' : 'kesfet.v18.ekle')}</Text>
        </>
      )}
    </Pressable>
  );
}

/** Ekle düğmesinin ekran okuyucu etiketi (satır ve yüzen kart aynı). */
export function v18EkleEtiketi(ad: string, ekle: NonNullable<Props['ekle']>): string {
  return ekle.listede ? (ekle.bekliyor ? t('seyahatV7.guneEklenemediTekrar', { ad }) : t('ilOneri.listende', { ad })) : t('ilOneri.ekle', { ad });
}

const s = StyleSheet.create({
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  ayrac: { borderBottomWidth: 1, borderBottomColor: anaV5.cizgi },
  foto: { width: 56, height: 56, borderRadius: 12, overflow: 'hidden', backgroundColor: anaV5.fotoYok },
  metin: { flex: 1, minWidth: 0, gap: 2 },
  ad: { fontFamily: yazi.ekstra, fontSize: 16, color: renk.metin },
  alt: { fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil },
  dugme: { height: 34, paddingHorizontal: 12, borderRadius: 17, flexDirection: 'row', alignItems: 'center', gap: 4 },
  ekle: { borderWidth: 1.5, borderColor: renk.ana },
  eklendi: { backgroundColor: renk.vurguZemin },
  dugmeMetin: { fontFamily: yazi.ekstra, fontSize: 13 },
});
