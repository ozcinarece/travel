// #1572 Kur v52 P2 (kanvas `Kur_v52_IlTanitim`, not `nKur52`): şehir seçilince "Ne zaman"dan önce ilin tanıtımı.
// Kapak 250 pt (şehrin BO kapağı; yoksa kanvasın gök-göl tonu), altta %55 Gece kararma; sol üstte 40 pt beyaz %92 geri; sol altta
// il adı 34/800 beyaz ve bölge 14/600; sağ altta kapak atfı. Altında tema etiketleri (30 pt, köşe 15, #FFF4EB, 13/800 #B3500A) ve
// satırlar (36 pt #EEF3FF ikon kutusu köşe 10, etiket 13/700 #5B6178 büyük harf, değer 15/700; ara çizgi #E4E7EE). Altta iki düğme:
// "Planımı Tripmate hazırlasın" (56 pt Mandalina, köşe 16, 17/800 + 12/600 alt satır; #1575 inceleme: Mandalina üstünde koyu yazı)
// ve "Planımı kendim yapacağım" (52 pt, 2 pt Gece çerçeve, 16/800 Gece). Alan boşsa satırı çıkmaz (KK2).
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { KapakAtfi } from '@/components/icerik/KapakAtfi';
import { Foto } from '@/components/ui/Foto';
import { useIlTanitimi, type TanitimSatirlari } from '@/features/geziKur/ilTanitimi';
import { ILLER } from '@/features/icerik/ilTablosu';
import { kapakAtfiOku } from '@/features/icerik/kapakAtfi';
import { useSehirKapaklari, type Kapak } from '@/features/icerik/sehirKapaklari';
import { t } from '@/i18n';
import { renk, yazi } from '@/theme';

const R = {
  metin: '#0E1430',
  gece: '#152A6B',
  ikincil: '#5B6178',
  cizgi: '#E4E7EE',
  ikonZemin: '#EEF3FF',
  etiketZemin: '#FFF4EB',
  etiketMetin: '#B3500A',
  mandalina: '#FF7A1A',
  beyaz: '#FFFFFF',
} as const;

const KAPAK_BOY = 250;

type Props = {
  ilAdi: string;
  tanitim: TanitimSatirlari;
  kapak: Kapak | null;
  onGeri: () => void;
  /** KK3: "Planımı Tripmate hazırlasın" → sorular (P3). */
  onTripmate: () => void;
  /** KK3: "Planımı kendim yapacağım" → Ne zaman → öneriler (P1). */
  onKendim: () => void;
};

export function IlTanitimSayfasi({ ilAdi, tanitim, kapak, onGeri, onTripmate, onKendim }: Props) {
  const ic = useSafeAreaInsets();
  // Kanvas: alt düğme ekran kenarından 28; ev çubuğu daha büyükse onun üstünde.
  const altBosluk = Math.max(28, ic.bottom);
  const mevsim = tanitim.mevsimler.map((m) => t(`sihirbaz.ilTanitim.mevsim.${m}`)).join(' · ');
  const gun = tanitim.idealGun !== null ? [t('sihirbaz.ilTanitim.gun', { n: tanitim.idealGun }), tanitim.idealNot].filter(Boolean).join(' · ') : null;
  return (
    <View style={s.ekran} testID="il-tanitim">
      <ScrollView contentContainerStyle={{ paddingBottom: altBosluk + 52 + 12 + 56 + 16 }} bounces={false}>
        {/* Kanvasta 250 pt durum çubuğunu içerir (geri üstten 52); çentikli ekranda geri durum çubuğunun altında kalır. */}
        <View style={[s.kapak, { height: KAPAK_BOY }]}>
          {kapak ? <Foto source={{ uri: kapak.url }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} /> : <TonKapak />}
          <Svg style={s.kararma} width="100%" height={90} aria-hidden>
            <Defs>
              <LinearGradient id="kararma" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#0E1430" stopOpacity={0} />
                <Stop offset="1" stopColor="#0E1430" stopOpacity={0.55} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="90" fill="url(#kararma)" />
          </Svg>
          <View style={[s.basliklar, kapak?.atif ? { right: 120 } : null]}>
            <Text accessibilityRole="header" style={s.ilAdi} numberOfLines={2}>
              {ilAdi}
            </Text>
            {tanitim.bolge ? <Text style={s.bolge}>{tanitim.bolge}</Text> : null}
          </View>
          {kapak?.atif ? <KapakAtfi atif={kapak.atif} sade stil={s.atif} /> : null}
          <Pressable accessibilityRole="button" accessibilityLabel={t('sihirbaz.geri')} onPress={onGeri} hitSlop={8} style={[s.geri, { top: Math.max(ic.top + 8, 52) }]}>
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={R.metin} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <Path d="M15 5l-7 7 7 7" />
            </Svg>
          </Pressable>
        </View>
        <View style={s.govde}>
          {tanitim.tema.length ? (
            <View style={s.etiketler}>
              {tanitim.tema.map((x) => (
                <View key={x} style={s.etiket}>
                  <Text style={s.etiketMetin}>{x}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {gun ? <Satir ikon={<TakvimIkonu />} etiket={t('sihirbaz.ilTanitim.idealSure')} deger={gun} /> : null}
          {mevsim ? <Satir ikon={<GunesIkonu />} etiket={t('sihirbaz.ilTanitim.mevsimBaslik')} deger={mevsim} /> : null}
          {tanitim.havalimani ? <Satir ikon={<UcakIkonu />} etiket={t('sihirbaz.ilTanitim.havalimani')} deger={tanitim.havalimani} /> : null}
          {tanitim.oneCikan.length ? <Satir ikon={<YildizIkonu />} etiket={t('sihirbaz.ilTanitim.oneCikanlar')} deger={tanitim.oneCikan.join(' · ')} /> : null}
        </View>
      </ScrollView>
      <View style={[s.alt, { paddingBottom: altBosluk }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${t('sihirbaz.ilTanitim.tripmate')}, ${t('sihirbaz.ilTanitim.tripmateAlt')}`} onPress={onTripmate} style={({ pressed }) => [s.tripmate, pressed && s.basili]} testID="tanitim-tripmate">
          <Text style={s.tripmateMetin}>{t('sihirbaz.ilTanitim.tripmate')}</Text>
          <Text style={s.tripmateAlt}>{t('sihirbaz.ilTanitim.tripmateAlt')}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onKendim} style={({ pressed }) => [s.kendim, pressed && s.basili]} testID="tanitim-kendim">
          <Text style={s.kendimMetin}>{t('sihirbaz.ilTanitim.kendim')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * KK2: tanıtım verisi gelene kadar kısa bekleme (Nereye'de önceden istendiği için çoğunlukla hiç görünmez); veri yoksa, boşsa ya
 * da alınamazsa sayfa atlanır (`onAtla`, bugünkü akış). Kapak şehrin BO kapağı (slug ile; taslak şehir dahil, #895).
 */
export function IlTanitimKapisi({ il, onGeri, onTripmate, onKendim, onAtla }: { il: string } & Omit<Props, 'ilAdi' | 'tanitim' | 'kapak'> & { onAtla: () => void }) {
  const tanitim = useIlTanitimi(il);
  // Kapaklar tanıtımla birlikte istenir (aynı anahtar; başka ekranlar zaten yüklemiş olabilir).
  const kapaklar = useSehirKapaklari();
  // İstek asılı kalırsa (supabase-js'te süre yok) 4 sn sonra sayfa atlanır; bekleme çıkmaz olmasın.
  const [sureDoldu, setSureDoldu] = useState(false);
  useEffect(() => {
    const z = setTimeout(() => setSureDoldu(true), BEKLEME_MS);
    return () => clearTimeout(z);
  }, []);
  const atla = !tanitim.data && (!tanitim.isPending || sureDoldu);
  useEffect(() => {
    if (atla) onAtla();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atla]);
  // Android geri tuşu Nereye'ye döner (bekleme sırasında da).
  useFocusEffect(
    useCallback(() => {
      const abonelik = BackHandler.addEventListener('hardwareBackPress', () => {
        onGeri();
        return true;
      });
      return () => abonelik.remove();
    }, [onGeri]),
  );
  if (atla) return null;
  if (!tanitim.data) {
    return (
      <View style={[s.ekran, s.bekleme]}>
        <ActivityIndicator color={renk.ana} accessibilityLabel={t('sihirbaz.ilTanitim.yukleniyor')} />
      </View>
    );
  }
  const sehir = kapaklar.data?.find((k) => k.slug === il);
  const kapak: Kapak | null = sehir?.kapak_url ? { url: sehir.kapak_url, atif: kapakAtfiOku(sehir.kapak_atif) } : null;
  return <IlTanitimSayfasi ilAdi={ILLER[il] ?? sehir?.ad ?? il} tanitim={tanitim.data} kapak={kapak} onGeri={onGeri} onTripmate={onTripmate} onKendim={onKendim} />;
}

const BEKLEME_MS = 4000;

function Satir({ ikon, etiket, deger }: { ikon: ReactNode; etiket: string; deger: string }) {
  return (
    <View style={s.satir} accessible accessibilityLabel={`${etiket}: ${deger}`}>
      <View style={s.ikonKutu}>{ikon}</View>
      <View style={{ flex: 1 }}>
        <Text style={s.satirEtiket}>{etiket}</Text>
        <Text style={s.satirDeger}>{deger}</Text>
      </View>
    </View>
  );
}

const ikonOz = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: R.gece, strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

function TakvimIkonu() {
  return (
    <Svg {...ikonOz} aria-hidden>
      <Rect x="4" y="5" width="16" height="15" rx="2" />
      <Path d="M4 10h16M9 3v4M15 3v4" />
    </Svg>
  );
}
function GunesIkonu() {
  return (
    <Svg {...ikonOz} aria-hidden>
      <Circle cx="12" cy="12" r="4" />
      <Path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5" />
    </Svg>
  );
}
function UcakIkonu() {
  return (
    <Svg {...ikonOz} aria-hidden>
      <Path d="M10.5 3.5l1.5-1 1.5 1V9l7 4v2l-7-2v4.5l2 1.5v1.5l-3.5-1-3.5 1V19l2-1.5V13l-7 2v-2l7-4z" />
    </Svg>
  );
}
function YildizIkonu() {
  return (
    <Svg {...ikonOz} aria-hidden>
      <Path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z" />
    </Svg>
  );
}

/** Kapak yoksa kanvasın ton çizimi (gök, dağ, göl); fotoğraf değil. */
function TonKapak() {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 390 250" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <Defs>
        <LinearGradient id="gok" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#8EC5E8" />
          <Stop offset="0.55" stopColor="#C9E3F2" />
          <Stop offset="1" stopColor="#E9D9B8" />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="-400" width="390" height="650" fill="url(#gok)" />
      <Path d="M0 170 L70 110 L120 140 L190 70 L250 125 L300 95 L390 150 L390 250 L0 250Z" fill="#6E7F92" />
      <Path d="M190 70 L205 84 L212 78 L226 92 L250 125 L170 95Z" fill="#F4F7FA" />
      <Path d="M0 200 Q120 160 250 185 T390 178 L390 250 L0 250Z" fill="#4C8C77" />
      <Ellipse cx="205" cy="212" rx="95" ry="20" fill="#3E8FB0" />
      <Ellipse cx="205" cy="208" rx="70" ry="11" fill="#5FB3D0" />
    </Svg>
  );
}

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: R.beyaz },
  bekleme: { alignItems: 'center', justifyContent: 'center' },
  kapak: { overflow: 'hidden', backgroundColor: '#C9E3F2' },
  kararma: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  geri: { position: 'absolute', left: 16, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' },
  basliklar: { position: 'absolute', left: 20, right: 20, bottom: 16 },
  ilAdi: { fontFamily: yazi.ekstra, fontSize: 34, lineHeight: 34, color: R.beyaz },
  bolge: { fontFamily: yazi.yari, fontSize: 14, marginTop: 4, color: R.beyaz, opacity: 0.95 },
  // Kanvas: sağdan 12, alttan 12 (10 px beyaz yazı); dokunma alanı 44 pt korunur.
  atif: { top: undefined, bottom: 0, right: 0, paddingTop: 0, paddingBottom: 12, justifyContent: 'flex-end' },
  govde: { paddingHorizontal: 20, paddingTop: 16 },
  etiketler: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  etiket: { height: 30, paddingHorizontal: 12, borderRadius: 15, backgroundColor: R.etiketZemin, justifyContent: 'center' },
  etiketMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: R.etiketMetin },
  satir: { flexDirection: 'row', gap: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: R.cizgi },
  ikonKutu: { width: 36, height: 36, borderRadius: 10, backgroundColor: R.ikonZemin, alignItems: 'center', justifyContent: 'center' },
  satirEtiket: { fontFamily: yazi.kalin, fontSize: 13, color: R.ikincil },
  satirDeger: { fontFamily: yazi.kalin, fontSize: 15, marginTop: 1, color: R.metin },
  alt: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 16, gap: 12, backgroundColor: R.beyaz },
  tripmate: { height: 56, borderRadius: 16, backgroundColor: R.mandalina, alignItems: 'center', justifyContent: 'center' },
  tripmateMetin: { fontFamily: yazi.ekstra, fontSize: 17, color: renk.metin },
  tripmateAlt: { fontFamily: yazi.yari, fontSize: 12, color: renk.metin, opacity: 0.9 },
  kendim: { height: 52, borderRadius: 16, borderWidth: 2, borderColor: R.gece, alignItems: 'center', justifyContent: 'center' },
  kendimMetin: { fontFamily: yazi.ekstra, fontSize: 16, color: R.gece },
  basili: { opacity: 0.85 },
});
