// #1614 KK5 (UX önerileri kanvası r58 `Bavul_v55_SatirMenu`): satırdaki ⋯ ya da uzun basma — eşyanın adı (20/800) ve üç seçenek:
// "Ortak listeye taşı" (boşta; isteyen "Ben getiririm" der) · "Birine ver…" (o kişinin adıyla ortak listeye; gezide başka üye
// yoksa yok) · "Bu geziden çıkar" (kırmızı). Satırlar 60 pt; solda 40 pt `#F6F7FA` daire içinde 20 pt simge; ad 16/700, altında 13
// `#5B6178` açıklama.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { AltPencere } from '@/components/ui/AltPencere';
import { t } from '@/i18n';
import { bavulV55, renk, yazi } from '@/theme';

type Secenek = { tur: 'ortaga' | 'ver' | 'cikar'; baslik: string; alt?: string; onPress: () => void };

export function SatirMenusu({ ad, acik, onKapat, onOrtaga, onVer, onCikar }: { ad: string; acik: boolean; onKapat: () => void; onOrtaga: () => void; onVer?: () => void; onCikar: () => void }) {
  const secenekler: Secenek[] = [
    { tur: 'ortaga', baslik: t('bavul.menu.ortaga'), alt: t('bavul.menu.ortagaAlt'), onPress: onOrtaga },
    ...(onVer ? [{ tur: 'ver' as const, baslik: t('bavul.menu.ver'), alt: t('bavul.menu.verAlt'), onPress: onVer }] : []),
    { tur: 'cikar', baslik: t('bavul.menu.cikar'), onPress: onCikar },
  ];
  return (
    <AltPencere acik={acik} onKapat={onKapat} kapatEtiketi={t('bavul.menu.kapat')} gorunus="davet" stil={s.icerik}>
      <Text accessibilityRole="header" style={s.baslik} numberOfLines={2}>
        {ad}
      </Text>
      {secenekler.map((o) => (
        <Pressable key={o.tur} accessibilityRole="button" accessibilityLabel={o.alt ? `${o.baslik}. ${o.alt}` : o.baslik} onPress={o.onPress} style={({ pressed }) => [s.satir, pressed && { backgroundColor: bavulV55.seciciZemin }]}>
          <View style={s.simge}>
            <Simge tur={o.tur} />
          </View>
          <View style={s.metinler}>
            <Text style={[s.ad, o.tur === 'cikar' && { color: bavulV55.tehlike }]}>{o.baslik}</Text>
            {o.alt ? <Text style={s.alt}>{o.alt}</Text> : null}
          </View>
        </Pressable>
      ))}
    </AltPencere>
  );
}

function Simge({ tur }: { tur: Secenek['tur'] }) {
  const r = tur === 'cikar' ? bavulV55.tehlike : renk.metin;
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={r} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {tur === 'ortaga' ? (
        <Path d="M7 7h10v10M7 17L17 7" />
      ) : tur === 'ver' ? (
        <>
          <Circle cx={12} cy={8} r={3.5} />
          <Path d="M5 20c1-4 4-6 7-6s6 2 7 6" />
        </>
      ) : (
        <Path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
      )}
    </Svg>
  );
}

const s = StyleSheet.create({
  icerik: { paddingHorizontal: 16, paddingBottom: 30 },
  baslik: { fontFamily: yazi.ekstra, fontSize: 20, color: renk.metin, marginTop: -4, marginBottom: 6 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: bavulV55.cizgi },
  simge: { width: 40, height: 40, borderRadius: 20, backgroundColor: bavulV55.seciciZemin, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  metinler: { flex: 1 },
  ad: { fontFamily: yazi.kalin, fontSize: 16, color: renk.metin },
  alt: { fontFamily: yazi.normal, fontSize: 13, color: bavulV55.ikincil },
});
