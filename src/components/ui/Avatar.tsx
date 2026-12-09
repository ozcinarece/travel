import { Foto } from '@/components/ui/Foto';
import { StyleSheet, Text, View } from 'react-native';

import { renk, yazi } from '@/theme';

type Props = {
  ad: string;
  url?: string | null;
  boyut?: number;
  arkaPlan?: string;
  /** #407 (`Ana_v6_Arkadaslar`): tam daire. */
  yuvarlak?: boolean;
  /** Baş harfin punto boyutu (verilmezse `harfBoyu(boyut)`). */
  harfBoyutu?: number;
  /** #578 (`Profil_v12_*`): baş harf rengi (verilmezse zemine göre Gece ya da beyaz). */
  harfRengi?: string;
  /** #1234 KK2: tek öğe okunan bir satırın içinde ekran okuyucudan gizli (web dahil: `aria-hidden`). */
  gizli?: boolean;
};

/** Açık zeminlerde (Mandalina, Buz, açık mavi) baş harf Gece; koyularda beyaz. */
const ACIK_ZEMINLER = new Set<string>([renk.vurgu, renk.yuzey, renk.anaAcik, renk.zemin, renk.basariZemin, '#f5a524']);

/** #298 KK1 (kanvas 16 · 03c · 25c): kutu boyuna göre harf boyu; kanvastaki boylar birebir, ara boylar ≈ boyut × 0,37. */
const KANVAS_HARF_BOYU: Record<number, number> = { 44: 16, 36: 14, 32: 12, 28: 12 };
export function harfBoyu(boyut: number): number {
  return KANVAS_HARF_BOYU[boyut] ?? Math.round(boyut * 0.37);
}

/**
 * #298 KK2 (kanvas 03c): "+N" sayaç avatarında metnin tamamı; adlarda yalnız ilk harf (büyük, Türkçe kurallı).
 * Sayaç yalnız "+" ve rakamlar: "+90 532…" gibi bir görünen ad kutudan taşmasın diye ilk karakteriyle kalır.
 */
export function avatarHarfi(ad: string): string {
  const temiz = ad.trim();
  if (/^\+\d+$/.test(temiz)) return temiz;
  return temiz.charAt(0).toLocaleUpperCase('tr') || '?';
}

/** #136 (kanvas): köşeli yuvarlak kare avatar (köşe ≈ %32), Figtree 800 baş harf; fotoğraf varsa o. Varsayılan zemin Gece. */
export function Avatar({ ad, url, boyut = 30, arkaPlan = renk.ana, yuvarlak = false, harfBoyutu, harfRengi, gizli }: Props) {
  const kutu = { width: boyut, height: boyut, borderRadius: yuvarlak ? boyut / 2 : Math.round(boyut * 0.32) };
  if (url) {
    return <Foto source={{ uri: url }} style={kutu} contentFit="cover" accessibilityLabel={ad} aria-hidden={gizli || undefined} />;
  }
  const harf = avatarHarfi(ad);
  const zemin = arkaPlan.toLowerCase();
  // #290 KK8 (25c · 29c): açık mavi (#C9D2F2) zeminde harf Lacivert (#152A6B).
  const metin = harfRengi ?? (zemin === renk.anaAcik ? renk.ana : ACIK_ZEMINLER.has(zemin) ? renk.metin : renk.zemin);
  return (
    <View style={[s.kap, kutu, { backgroundColor: arkaPlan }]} accessibilityLabel={ad} aria-hidden={gizli || undefined}>
      {/* #298 KK3: kutu sabit boyda; büyük yazı ayarı harfi büyütüp kutudan taşırmasın. Etiket (`ad`) aynı kalır. */}
      <Text maxFontSizeMultiplier={1} style={[s.harf, { fontSize: harfBoyutu ?? harfBoyu(boyut), color: metin }]}>
        {harf}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  kap: { alignItems: 'center', justifyContent: 'center' },
  // #298 KK1: kanvasta bütün avatar harfleri Figtree 800 (#307'den beri başlık fontu da Figtree 800; burada açıkça `ekstra`).
  harf: { fontFamily: yazi.ekstra },
});
