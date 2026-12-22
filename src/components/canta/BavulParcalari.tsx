// #1614 Bavul v55 (UX önerileri kanvası r58 `Bavul_v55_Benim` · `Bavul_v55_Ortak` · `Bavul_v55_SatirMenu`, not `nBavul55`):
// bavul ekranının ortak parçaları — başlık ("Bavul", alt satır, sağda sayaç), iki bölümlü seçici ("Benim bavulum · n" | "Ortak ·
// n" + "k boşta"), "+ Eşya ekle" girişi, kategori grup başlığı, yuvarlak onay, ⋯ düğmesi, alttaki koyu bildirim. Ölçüler kanvastan.
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { trBuyuk } from '@/features/canta/canta';
import { t } from '@/i18n';
import { useOlayDuyurusu } from '@/lib/duyuru';
import { bavulV55, renk, yazi } from '@/theme';

/** Başlık: üstten güvenli alan + 10 (kanvas 54), kenar 16; "Bavul" 26/800, altında 13 `#5B6178`; sağda sayaç 14/800 Lacivert. */
export function BavulBasligi({ alt, sayac }: { alt: string; sayac: string }) {
  const ust = useSafeAreaInsets().top;
  return (
    <View style={[s.baslik, { paddingTop: ust + 10 }]}>
      <View style={s.baslikSol}>
        <Text accessibilityRole="header" style={s.baslikMetin}>
          {t('bavul.baslik')}
        </Text>
        <Text style={s.baslikAlt} numberOfLines={1}>
          {alt}
        </Text>
      </View>
      <Text style={s.sayac}>{sayac}</Text>
    </View>
  );
}

export type BavulKipi = 'benim' | 'ortak';

/**
 * İki bölümlü seçici: `#F6F7FA` zemin, köşe 14, iç 4, aralık 4; yarılar 38 pt, köşe 10. Seçili yarı beyaz + gölge (0 1 3 Lacivert
 * %12), 15/800 Gece; diğeri 15/600 `#5B6178`. Ortak yarısında boşta eşya varsa Mandalina rozet "k boşta" (11/800 beyaz).
 */
export function BavulSecici({ kip, benimSayi, ortakSayi, bosta, onSec }: { kip: BavulKipi; benimSayi: number; ortakSayi: number; bosta: number; onSec: (k: BavulKipi) => void }) {
  const yarilar: { k: BavulKipi; metin: string; rozet?: string }[] = [
    { k: 'benim', metin: t('bavul.sekmeBenim', { n: benimSayi }) },
    { k: 'ortak', metin: t('bavul.sekmeOrtak', { n: ortakSayi }), rozet: bosta > 0 ? t('bavul.bosta', { n: bosta }) : undefined },
  ];
  return (
    <View style={s.secici} accessibilityRole="tablist">
      {yarilar.map(({ k, metin, rozet }) => {
        const secili = kip === k;
        return (
          <Pressable
            key={k}
            accessibilityRole="tab"
            accessibilityState={{ selected: secili }}
            aria-selected={secili}
            accessibilityLabel={rozet ? `${metin}, ${rozet}` : metin}
            onPress={() => onSec(k)}
            style={[s.yari, secili && s.yariSecili]}>
            <Text style={[s.yariMetin, secili && s.yariMetinSecili]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              {metin}
            </Text>
            {rozet ? (
              <View style={s.bostaRozet}>
                <Text style={s.bostaRozetMetin} numberOfLines={1}>
                  {rozet}
                </Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** "+ Eşya ekle" girişi: 48 pt, köşe 14, 1,5 `#E4E7EE` kenar, iç 14; Mandalina + (20, çizgi 2,4) ve 16 `#8A91A3` yazı. */
export function EsyaEkleGirisi({ metin, onPress }: { metin: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={metin} onPress={onPress} style={({ pressed }) => [s.giris, pressed && { backgroundColor: bavulV55.seciciZemin }]} testID="bavul-esya-ekle">
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={renk.vurgu} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M12 5v14M5 12h14" />
      </Svg>
      <Text style={s.girisMetin}>{metin}</Text>
    </Pressable>
  );
}

/** Kategori grup başlığı: üst 16, alt 6; Türkçe büyük harf 12/800 (aralık 0,5) `#5B6178`, sağda sayı 12/700. */
export function BavulGrupBasligi({ baslik, sayi, etiket }: { baslik: string; sayi: string; etiket?: string }) {
  return (
    <View style={s.grup} accessible accessibilityRole="header" accessibilityLabel={etiket ?? `${baslik}, ${sayi}`}>
      <Text style={s.grupBaslik} numberOfLines={1}>
        {trBuyuk(baslik)}
      </Text>
      <Text style={s.grupSayi}>{sayi}</Text>
    </View>
  );
}

/** Yuvarlak onay (yalnız görünüm): 24 pt; işaretli Lacivert dolgu + beyaz ✓ 16 (çizgi 3), boş 2 pt `#C9CEDA` kenar. */
export function YuvarlakOnay({ isaretli }: { isaretli: boolean }) {
  return isaretli ? (
    <View style={[s.daire, s.daireDolu]}>
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={renk.zemin} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M5 12l4 4 10-10" />
      </Svg>
    </View>
  ) : (
    <View style={[s.daire, s.daireBos]} />
  );
}

/** Satır sonundaki ⋯ (20 pt, `#8A91A3`, çizgi 2); dokunma alanı 44. */
export function DahaDugmesi({ etiket, onPress }: { etiket: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={etiket} onPress={onPress} hitSlop={8} style={({ pressed }) => [s.daha, pressed && { opacity: 0.6 }]}>
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={bavulV55.soluk} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <Circle cx={5} cy={12} r={1.4} />
        <Circle cx={12} cy={12} r={1.4} />
        <Circle cx={19} cy={12} r={1.4} />
      </Svg>
    </Pressable>
  );
}

/**
 * Alttaki koyu bildirim (kanvas `Bavul_v55_Ortak`): kenarlarda 12, alttan 12 (alt menünün üstünde); 52 pt, köşe 14, Gece zemin, iç
 * 16, aralık 10; metin 14 beyaz, eylem 14/800 `#FFB27A` ("Geri al", "Tekrar dene"). Ekran okuyucu her açılışta (`olay`) duyurur.
 */
export function BavulBildirimi({ metin, eylem, olay }: { metin: string; eylem?: { metin: string; onPress: () => void }; olay?: unknown }) {
  useOlayDuyurusu(eylem ? `${metin}. ${eylem.metin}` : metin, olay);
  return (
    <View style={s.bildirimYeri} pointerEvents="box-none">
      <View style={s.bildirim} testID="canta-bandi" accessibilityLiveRegion="polite">
        <Text style={s.bildirimMetin}>{metin}</Text>
        {eylem ? (
          <Pressable accessibilityRole="button" accessibilityLabel={eylem.metin} onPress={eylem.onPress} hitSlop={8} style={s.bildirimDugme}>
            <Text style={s.bildirimEylem}>{eylem.metin}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** Bildirim açıkken listenin alt boşluğu (son satır bildirimin altında kalmasın): 12 + 52 + 12. */
export const BILDIRIM_BOSLUGU = 76;

/** Boş hal: ortada başlık 20/800 ve açıklama 15 `#5B6178`. */
export function BavulBos({ baslik, metin, children }: { baslik?: string; metin: string; children?: ReactNode }) {
  return (
    <View style={s.bos}>
      {baslik ? (
        <Text accessibilityRole="header" style={s.bosBaslik}>
          {baslik}
        </Text>
      ) : null}
      <Text style={s.bosMetin}>{metin}</Text>
      {children}
    </View>
  );
}

export const bavulStil = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.zemin },
  liste: { paddingHorizontal: 16 },
  // Kanvas: satır en az 48, aralık 12, altta 1 `#E4E7EE`.
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, borderBottomWidth: 1, borderBottomColor: bavulV55.cizgi, backgroundColor: renk.zemin },
  // Krem vurgu satırı kenara kadar boyar (kanvas `margin: 0 -16px; padding: 0 16px`).
  kremSatir: { backgroundColor: bavulV55.krem, marginHorizontal: -16, paddingHorizontal: 16 },
  ad: { fontFamily: yazi.yari, fontSize: 16, color: renk.metin },
  adBavulda: { color: bavulV55.ikincil, textDecorationLine: 'line-through' },
  altMetin: { fontFamily: yazi.normal, fontSize: 12.5, color: bavulV55.ikincil },
});

const s = StyleSheet.create({
  baslik: { paddingHorizontal: 16, flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  baslikSol: { flex: 1 },
  baslikMetin: { fontFamily: yazi.ekstra, fontSize: 26, color: renk.metin },
  baslikAlt: { fontFamily: yazi.normal, fontSize: 13, color: bavulV55.ikincil },
  sayac: { fontFamily: yazi.ekstra, fontSize: 14, color: renk.ana },
  secici: { marginTop: 12, marginHorizontal: 16, padding: 4, borderRadius: 14, backgroundColor: bavulV55.seciciZemin, flexDirection: 'row', gap: 4 },
  yari: { flex: 1, height: 38, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  yariSecili: { backgroundColor: renk.zemin, shadowColor: renk.metin, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.12, shadowRadius: 3, elevation: 1 },
  yariMetin: { flexShrink: 1, fontFamily: yazi.yari, fontSize: 15, color: bavulV55.ikincil },
  yariMetinSecili: { fontFamily: yazi.ekstra, color: renk.metin },
  bostaRozet: { marginLeft: 4, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 1, backgroundColor: renk.vurgu },
  bostaRozetMetin: { fontFamily: yazi.ekstra, fontSize: 11, color: renk.zemin },
  giris: { marginTop: 14, marginHorizontal: 16, height: 48, borderRadius: 14, borderWidth: 1.5, borderColor: bavulV55.cizgi, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  girisMetin: { fontFamily: yazi.normal, fontSize: 16, color: bavulV55.soluk },
  grup: { flexDirection: 'row', alignItems: 'center', paddingTop: 16, paddingBottom: 6 },
  grupBaslik: { flex: 1, fontFamily: yazi.ekstra, fontSize: 12, letterSpacing: 0.5, color: bavulV55.ikincil },
  grupSayi: { marginLeft: 8, fontFamily: yazi.kalin, fontSize: 12, color: bavulV55.ikincil },
  daire: { width: 24, height: 24, borderRadius: 12, flexShrink: 0 },
  daireDolu: { backgroundColor: renk.ana, alignItems: 'center', justifyContent: 'center' },
  daireBos: { borderWidth: 2, borderColor: bavulV55.bosKenar },
  daha: { width: 32, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -6 },
  bildirimYeri: { position: 'absolute', left: 12, right: 12, bottom: 12 },
  bildirim: { minHeight: 52, borderRadius: 14, backgroundColor: renk.metin, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 8 },
  bildirimMetin: { flex: 1, fontFamily: yazi.normal, fontSize: 14, color: renk.zemin },
  bildirimDugme: { minHeight: 44, justifyContent: 'center' },
  bildirimEylem: { fontFamily: yazi.ekstra, fontSize: 14, color: bavulV55.bildirimEylem },
  bos: { paddingTop: 72, paddingHorizontal: 32, alignItems: 'center', gap: 8 },
  bosBaslik: { fontFamily: yazi.ekstra, fontSize: 20, color: renk.metin, textAlign: 'center' },
  bosMetin: { fontFamily: yazi.normal, fontSize: 15, lineHeight: 21, color: bavulV55.ikincil, textAlign: 'center' },
});
