// #361 KK6 → #395 (UX önerileri kanvası, `Ana_v5_Var` · `Sayfa_v5_Kaydettiklerim`): altı çizili sekmeler. Seçili 700 Lacivert
// ve 2 px alt çizgi; değilse 500 ikincil. Satırın altında 1 px ince çizgi. Ana sayfada 14 px / 20 aralık, Kaydettiklerim'de
// 15 px / 24 aralık (kanvas). Dokunma alanı 44 px.
import { Children, isValidElement, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { anaV5, minDokunma, renk, yazi } from '@/theme';

type Props = {
  baslik: string;
  /** Ekran okuyucu için uzun ad (#386 onay notu 1). */
  etiket?: string;
  secili: boolean;
  onPress: () => void;
  /** Yazı boyutu (px); varsayılan 14 (ana sayfa). */
  boyut?: number;
  /** #758: seçili alt çizginin kalınlığı (px); varsayılan 2. */
  cizgi?: number;
};

export function Sekme({ baslik, etiket, secili, onPress, boyut = 14, cizgi }: Props) {
  return (
    <Pressable accessibilityRole="tab" accessibilityLabel={etiket ?? baslik} accessibilityState={{ selected: secili }} onPress={onPress} style={[s.sekme, secili && s.sekmeSecili, cizgi !== undefined && { borderBottomWidth: cizgi }]}>
      <Text style={[s.metin, { fontSize: boyut }, secili && s.metinSecili]} numberOfLines={1}>
        {baslik}
      </Text>
    </Pressable>
  );
}

/** Satır kenarı (px): seçili sekme görünür alana getirilirken kenarla birlikte gelir. */
const KENAR = 16;

/**
 * #421: seçili sekmeyi görünür alana getiren kaydırma (x). Sekme zaten tümüyle görünüyorsa `null` (kaydırma yok).
 * `x`/`genislik` sekmenin içerikteki yeri, `kaydirma` satırın şimdiki kaydırması, `gorunen` satırın genişliği.
 */
export function seciliKaydirma(x: number, genislik: number, kaydirma: number, gorunen: number): number | null {
  if (gorunen <= 0) return null;
  if (x - KENAR < kaydirma) return Math.max(0, x - KENAR);
  if (x + genislik + KENAR > kaydirma + gorunen) return x + genislik + KENAR - gorunen;
  return null;
}

/** #818 KK1: kenar solmasının genişliği (px; kanvas `Rehber_v21_Sekmeler` A–B). */
export const SOLMA = 24;

/**
 * #818 KK1: hangi kenarda solma var. Satır sığıyorsa hiç yok; başta değilse solda, sonda değilse sağda (ortadayken iki yanda).
 * `icerik` satırın içerik genişliği, `gorunen` satırın genişliği, `kaydirma` şimdiki yatay kaydırma. 1 px'lik yuvarlama farkı
 * taşma sayılmaz.
 */
export function solmaDurumu(icerik: number, gorunen: number, kaydirma: number): { sol: boolean; sag: boolean } {
  if (gorunen <= 0 || icerik <= gorunen + 1) return { sol: false, sag: false };
  return { sol: kaydirma > 1, sag: kaydirma + gorunen < icerik - 1 };
}

/** #818 KK1: `renk.zemin`'den saydama 24 px solma; dokunmayı geçirir. */
function Solma({ yan }: { yan: 'sol' | 'sag' }) {
  const id = `sekmeSolma${useId().replace(/[^A-Za-z0-9]/g, '')}${yan}`;
  return (
    <View pointerEvents="none" style={[s.solma, yan === 'sol' ? s.solmaSol : s.solmaSag]} testID={`sekme-solma-${yan}`}>
      <Svg width="100%" height="100%" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
        <Defs>
          <LinearGradient id={id} x1={yan === 'sol' ? '1' : '0'} y1="0" x2={yan === 'sol' ? '0' : '1'} y2="0">
            <Stop offset="0" stopColor={renk.zemin} stopOpacity={0} />
            <Stop offset="1" stopColor={renk.zemin} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="1" height="1" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/**
 * Sekmelerin satırı: 16 px kenar, altında 1 px çizgi. #421 KK3: sekmeler sığmazsa "…" ile kesilmez, satır yatay kayar
 * (kaydırma çubuğu gizli); sığıyorsa görünüm aynı. Seçili sekme (`secili` prop'u) ilk açılışta ve değişince görünür alana
 * kaydırılır. `etiket`: sekme listesinin ekran okuyucu adı. #818 KK1: taşan satırın kenarlarında 24 px solma (`solmaDurumu`).
 */
export function SekmeSatiri({ children, aralik = 20, etiket }: { children: ReactNode; aralik?: number; etiket?: string }) {
  const ref = useRef<ScrollView>(null);
  const yerler = useRef<Record<number, { x: number; w: number }>>({});
  const kaydirma = useRef(0);
  const gorunen = useRef(0);
  const icerik = useRef(0);
  const [solma, setSolma] = useState({ sol: false, sag: false });
  const solmaGuncelle = () => {
    const yeni = solmaDurumu(icerik.current, gorunen.current, kaydirma.current);
    setSolma((o) => (o.sol === yeni.sol && o.sag === yeni.sag ? o : yeni));
  };
  const ogeler = Children.toArray(children);
  const secili = ogeler.findIndex((o) => isValidElement<{ secili?: boolean }>(o) && o.props.secili === true);

  const getir = () => {
    const yer = yerler.current[secili];
    if (!yer) return;
    const hedef = seciliKaydirma(yer.x, yer.w, kaydirma.current, gorunen.current);
    if (hedef !== null) ref.current?.scrollTo({ x: hedef, animated: true });
  };
  // Yalnız seçim değişince; yerleşim gelince onLayout çağırır.
  useEffect(getir, [secili]);

  // #818 KK1: çizgi dış kutuda; solmalar satırın üstünde, çizginin içinde kalır (kanvas A–B).
  return (
    <View style={s.satir}>
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={64}
        onScroll={(e) => {
          kaydirma.current = e.nativeEvent.contentOffset.x;
          solmaGuncelle();
        }}
        // Hızlı fırlatmada son onScroll kısılabilir: bitişte de güncellenir (sonda sağ solma kalmasın).
        onMomentumScrollEnd={(e) => {
          kaydirma.current = e.nativeEvent.contentOffset.x;
          solmaGuncelle();
        }}
        onScrollEndDrag={(e) => {
          kaydirma.current = e.nativeEvent.contentOffset.x;
          solmaGuncelle();
        }}
        onContentSizeChange={(w) => {
          icerik.current = w;
          solmaGuncelle();
        }}
        onLayout={(e) => {
          gorunen.current = e.nativeEvent.layout.width;
          solmaGuncelle();
          getir();
        }}
        style={s.kaydirici}
        contentContainerStyle={[s.satirIc, { gap: aralik }]}
        accessibilityRole="tablist"
        accessibilityLabel={etiket}>
        {ogeler.map((o, i) => (
          <View
            key={isValidElement(o) && o.key != null ? o.key : i}
            onLayout={(e) => {
              yerler.current[i] = { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width };
              if (i === secili) getir();
            }}>
            {o}
          </View>
        ))}
      </ScrollView>
      {solma.sol ? <Solma yan="sol" /> : null}
      {solma.sag ? <Solma yan="sag" /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  // Yatay ScrollView varsayılanı flexGrow 1: dikey yerleşimde satır uzamasın.
  satir: { flexGrow: 0, flexShrink: 0, borderBottomWidth: 1, borderBottomColor: anaV5.cizgi },
  kaydirici: { flexGrow: 0, flexShrink: 0 },
  solma: { position: 'absolute', top: 0, bottom: 0, width: SOLMA },
  solmaSol: { left: 0 },
  solmaSag: { right: 0 },
  satirIc: { paddingHorizontal: 16, flexDirection: 'row' },
  // #818 KK2: uzun serbest başlık en çok 200 px, tek satır, sonda üç nokta (`numberOfLines={1}`).
  sekme: { height: minDokunma, minWidth: 44, maxWidth: 200, justifyContent: 'center', alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent', flexShrink: 0 },
  sekmeSecili: { borderBottomColor: renk.metin },
  metin: { fontFamily: yazi.orta, color: anaV5.ikincil },
  metinSecili: { fontFamily: yazi.kalin, color: renk.metin },
});
