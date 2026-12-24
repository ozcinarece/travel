import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { SekmeIpucuGizli } from '@/components/ortak/Sekme';
import { Ikon } from '@/components/ui/Ikon';

import { AltSayfa, type SayfaHali } from './AltSayfa';

import { t } from '@/i18n';
import { baslikStili, bosluk, dikeyDokunmaPayi, renk, yazi } from '@/theme';

import { HaritaCekirdegi, type HaritaCekirdegiProps } from './HaritaCekirdegi';

type Props = {
  /** Sol üstteki beyaz hapta geri okunun yanındaki metin. */
  baslik: string;
  geri: () => void;
  /** #274 (kanvas 29e): sekme ekranında geri oku yok; beyaz hapta yalnız ekran başlığı ("Yer ekle"). */
  baslikHapi?: boolean;
  /** Sağ üst: bilgi hapı (otel: "Roma · 2/2") ya da üye avatarları (3.4). */
  sagUst?: ReactNode;
  /** Arama kutusu (beyaz, 48 yüksek) — kabuk gölgeli kabı sağlar. */
  arama?: ReactNode;
  /** #69: aramanın sağında kare düğme (filtre); kabuk yan yana dizer. */
  aramaSag?: ReactNode;
  /** Aramanın altı: öneri listesi, çipler, "Bu bölgede ara" hapı. */
  ustEk?: ReactNode;
  /** Alt panelin hemen üstünde küçük sağa yaslı not (ör. "Otel verisi: Google"). */
  altNot?: string;
  /** Alt katmanda serbest içerik (ör. 3.4 yatay kartlar + liste çubuğu); panel zemini yok. */
  altSerbest?: ReactNode;
  /** Alttaki beyaz, üstten yuvarlak panel (kart + düğmeler). Yoksa panel çizilmez. */
  altPanel?: ReactNode;
  /** #45: üst katmanın (geri hapı + ustEk) yüksekliği; tam ekran panel bunun altından başlar. */
  onUstYukseklik?: (yukseklik: number) => void;
  /** #47 A1: ekranın altında uygulama alt menüsü var — panel menüye yapışık (alt güvenli alanı menü karşılar). */
  altMenuVar?: boolean;
  /** #47 A2: panel tam ekran — üst katmanın (gün kartları) hemen altından başlar, köşesiz; arkada harita görünmez. */
  panelTam?: boolean;
  /**
   * #53 §3: büyük başlık — solda 36 px yuvarlak geri, yanında büyük `baslik` (şehir), altında bu satır (gün özeti);
   * haritanın üstünde 250 px yumuşak geçiş. Verilmezse eski "‹ Şehir" hapı.
   */
  altBaslik?: string;
  /**
   * #55 §B7: alt panel yerine üç durma noktalı alt sayfa. `govde(yukseklik)` sayfanın görünür gövde yüksekliğini alır.
   * `ustunde`: sayfanın hemen üstünde yüzen içerik (sayfayla hareket eder). #165: `yariOran` yarım halin alana oranı
   * (varsayılan %45); `tamGuvenli` tam hal üst katmanı (başlık, arama) da örter, durum çubuğunun altına kadar çıkar.
   */
  altSayfa?: { hal: SayfaHali; onHal: (h: SayfaHali) => void; ust: ReactNode; govde: (yukseklik: number) => ReactNode; ustunde?: ReactNode; yariOran?: number; tamGuvenli?: boolean; /** #1577 KK4: `AltSayfa` `govdeYalnizUstten`. */ govdeYalnizUstten?: boolean };
  /**
   * #98 B KK4: alt sayfa görünmez ve dokunulmaz (mekan paneli açıkken çekmece gizlenir) — harita dolgusu DEĞİŞMEZ (kamera
   * yerinde kalır, #80 KK1); panel kapanınca sayfa aynı halde geri gelir.
   */
  altSayfaGizli?: boolean;
  /**
   * #80: en üst katman (mekan paneli) — harita dolgusunu DEĞİŞTİRMEZ (kamera yerinde kalır, KK1); kendi konumunu kendi
   * belirler (absoluteFill içinde alt sayfa). Dokunuşlar yalnız kendi alanında yakalanır.
   */
  ustKatman?: ReactNode;
  /**
   * #317 KK1: hata ve bağlantı uyarıları — her katmanın (alt sayfa her halde, mekan paneli) üstünde, arama satırının hemen
   * altında yüzer; dokunuşu geçirir. Alt sayfa tam halde ya da panel açıkken de görünür.
   */
  hata?: ReactNode;
  /** #907: harita çekirdeği — ekran yalnız katmanları ve kadrajı seçer. */
  harita: HaritaCekirdegiProps;
  /**
   * #758 KK2 (UX önerileri kanvası `YerEkle_v18_Acilis`): üst satır (başlık hapı) yok, arama 48 pt tam yuvarlak (köşe 24),
   * hafif gölge (0 2 8 %14). Altında `ustEk` (bölge hapları) 10 pt aralıkla.
   */
  v18?: boolean;
};

/** #55 §B7: yarı açık sayfa ekranın ~%45'i. */
const YARI_ORAN = 0.45;
const SAYFA_UST_DOLGU = 10;

/** #53 §3: haritanın üstündeki yumuşak geçiş (#f6f6f4 %98 → %0). */
const GECIS_YUKSEKLIK = 250;
/** #317: hata katmanının zIndex / elevation değeri (alt sayfa 12). */
export const HATA_KATMANI = 16;

/**
 * #17 KK2: tam ekran harita kabuğu — 3.3 Otel, 3.4 Keşfet ve 3.5 bunu paylaşır. #907: harita tek çekirdekten (`HaritaCekirdegi`);
 * v33 (#920) tam ekran harita + alt sayfa düzeni bu kabuğun `altSayfa`'sıyla kurulur (harita dolgusu sayfa yüksekliği).
 * Harita ekranın tamamını kaplar; üstte ve altta yüzen katmanlar dokunuşu yalnız kendi alanlarında yakalar.
 */
export function HaritaEkrani({ baslik, geri, baslikHapi, sagUst, arama, aramaSag, ustEk, altNot, altSerbest, altPanel, onUstYukseklik, altMenuVar, panelTam, altBaslik, altSayfa, altSayfaGizli, ustKatman, hata, harita, v18 }: Props) {
  const kenar = useSafeAreaInsets();
  const [ustY, setUstY] = useState(0);
  const [panelY, setPanelY] = useState(0);
  const [ekranH, setEkranH] = useState(0);
  const [seritH, setSeritH] = useState(52);
  // #317 KK1: hata katmanı başlık / arama satırının altından başlar (üst katmana göre ölçülür).
  const [baslikAlt, setBaslikAlt] = useState(0);
  const [aramaAlt, setAramaAlt] = useState(0);
  const altDolgu = altMenuVar ? 0 : altPanel ? Math.max(kenar.bottom, 14) : kenar.bottom;
  // #55 §B7: sayfa yükseklikleri — katlı = üst şerit, yarı ≈ %45, tam = başlık alanının altından alta.
  const sayfaAlt = altMenuVar ? 0 : kenar.bottom;
  const yukseklik = {
    katli: SAYFA_UST_DOLGU + seritH + sayfaAlt,
    yari: Math.max(SAYFA_UST_DOLGU + seritH + 160, Math.round(ekranH * (altSayfa?.yariOran ?? YARI_ORAN))),
    tam: Math.max(SAYFA_UST_DOLGU + seritH + 200, ekranH - (altSayfa?.tamGuvenli ? kenar.top : ustY)),
  };
  const sayfaAcik = !!altSayfa && !altPanel;
  // #164 KK6: gizli sayfa kendi halini (yarım / tam) ve kaydırmasını korur; harita onu katlı sayar (beyaz zemin yok).
  const gorunenHal: SayfaHali | null = sayfaAcik ? (altSayfaGizli ? 'katli' : altSayfa!.hal) : null;
  const haritaAlt = gorunenHal ? (gorunenHal === 'tam' ? 0 : yukseklik[gorunenHal]) : altPanel && !panelTam ? panelY : 0;
  const altOlculdu = harita.altBosluk !== undefined || (gorunenHal ? gorunenHal !== 'yari' || ekranH > 0 : altPanel && !panelTam ? panelY > 0 : true);
  return (
    <View style={s.ekran} onLayout={(e) => setEkranH(e.nativeEvent.layout.height)}>
      {/* #71 KK5: ekran kendi üst katman yüksekliğini vermezse ölçülen üst katman (başlık + arama + çipler) kullanılır. */}
      {/* #871: ekran kendi alt dolgusunu verirse (gezi günü kartı açıkken) o kullanılır. */}
      {/* #1269 KK2: sayfa yüksekliği ekran ölçülünce (yarım / tam), panel yüksekliği panel ölçülünce gerçektir. */}
      <HaritaCekirdegi {...harita} altBosluk={harita.altBosluk ?? haritaAlt} altOlculdu={harita.altOlculdu ?? altOlculdu} ustBosluk={harita.ustBosluk ?? ustY} />
      {/* #47 A2: tam ekranda harita şeridi görünmez (beyaz arka plan). */}
      {panelTam || gorunenHal === 'tam' ? <View style={[StyleSheet.absoluteFill, { backgroundColor: renk.zemin }]} /> : null}
      {altBaslik !== undefined && !panelTam ? (
        <View style={s.gecis} pointerEvents="none">
          <Svg width="100%" height={GECIS_YUKSEKLIK}>
            <Defs>
              <LinearGradient id="ustGecis" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#f6f6f4" stopOpacity={0.98} />
                <Stop offset="0.55" stopColor="#f6f6f4" stopOpacity={0.75} />
                <Stop offset="1" stopColor="#f6f6f4" stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height={GECIS_YUKSEKLIK} fill="url(#ustGecis)" />
          </Svg>
        </View>
      ) : null}

      <View
        style={[s.ust, { paddingTop: kenar.top + 12 }]}
        pointerEvents="box-none"
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          setUstY(h);
          onUstYukseklik?.(h);
        }}>
        {v18 ? (
          // #758: görünür başlık yok; ekran okuyucu yine ekranın adını başlık olarak okur.
          <Text accessibilityRole="header" style={s.gizliBaslik}>
            {baslik}
          </Text>
        ) : (
          <View style={s.ustSatir} pointerEvents="box-none" onLayout={(e) => setBaslikAlt(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
            {altBaslik !== undefined ? <BuyukBaslik baslik={baslik} alt={altBaslik} onGeri={geri} /> : baslikHapi ? <BaslikHapi baslik={baslik} /> : <GeriHapi baslik={baslik} onPress={geri} />}
            {sagUst}
          </View>
        )}
        {arama ? (
          <View style={[s.aramaSatir, v18 && { gap: 10 }]} pointerEvents="box-none" onLayout={(e) => setAramaAlt(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
            <View style={[s.arama, v18 ? s.aramaV18 : s.golge, { flex: 1 }]}>{arama}</View>
            {aramaSag}
          </View>
        ) : null}
        {ustEk}
      </View>

      {sayfaAcik && ekranH > 0 ? (
        <View style={[StyleSheet.absoluteFill, altSayfaGizli && s.gizli]} pointerEvents={altSayfaGizli ? 'none' : 'box-none'}>
        {/* #838 KK5: gizli sayfadaki sekme satırları kaydırma ipucunu göstermez ve "gösterildi" saymaz. */}
        <SekmeIpucuGizli.Provider value={!!altSayfaGizli}>
        <AltSayfa
          hal={altSayfa!.hal}
          onHal={altSayfa!.onHal}
          yukseklik={yukseklik}
          ust={altSayfa!.ust}
          onUstYukseklik={setSeritH}
          ustunde={
            altSayfa!.hal !== 'tam' && (altSerbest || altSayfa!.ustunde) ? (
              <>
                {altSerbest}
                {altSayfa!.ustunde}
              </>
            ) : undefined
          }
          altDolgu={sayfaAlt}
          govdeYalnizUstten={altSayfa!.govdeYalnizUstten}>
          {altSayfa!.govde(yukseklik[altSayfa!.hal] - SAYFA_UST_DOLGU - seritH - sayfaAlt)}
        </AltSayfa>
        </SekmeIpucuGizli.Provider>
        </View>
      ) : panelTam && altPanel ? (
        <View style={[s.panel, s.panelTam, { top: ustY, paddingBottom: altMenuVar ? 10 : Math.max(kenar.bottom, 14) }]}>{altPanel}</View>
      ) : (
        <View style={[s.alt, { paddingBottom: altPanel ? 0 : altDolgu }]} pointerEvents="box-none">
          {altSerbest}
          {altNot ? <Text style={s.altNot}>{altNot}</Text> : null}
          {altPanel ? (
            // #47 A1: panel alt menüye yapışık; harita dolgusu panel yüksekliği kadar (logo panelin üstünde).
            <View style={[s.panel, s.panelGolge, { paddingBottom: altMenuVar ? 12 : altDolgu }]} onLayout={(e) => setPanelY(e.nativeEvent.layout.height)}>
              {altPanel}
            </View>
          ) : null}
        </View>
      )}
      {ustKatman ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          {ustKatman}
        </View>
      ) : null}
      {hata ? (
        <View testID="harita-hata" style={[s.hata, { top: Math.max(arama ? aramaAlt : baslikAlt, kenar.top) + 10 }]} pointerEvents="none">
          {hata}
        </View>
      ) : null}
    </View>
  );
}

/** Sol üst beyaz geri hapı ("‹ Eskişehir Gezisi"); #140 (kanvas 10): 40 px, Gece ok, Figtree 800 15. */
export function GeriHapi({ baslik, onPress, duz }: { baslik: string; onPress: () => void; /** Beyaz sayfada (Listem): Buz zemin, gölgesiz. */ duz?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('genel.geri')}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [s.geriHap, duz ? { backgroundColor: renk.yuzey } : s.golge, pressed && { opacity: 0.8 }]}>
      <Ikon ad="geri" boyut={20} renk={renk.ana} kalinlik={2.6} />
      <Text style={s.geriMetin} numberOfLines={1}>
        {baslik}
      </Text>
    </Pressable>
  );
}

/** #274 (kanvas 29e): ekran başlığı hapı — 40 px beyaz, gölgeli, Figtree 800 17; geri oku yok. */
function BaslikHapi({ baslik }: { baslik: string }) {
  return (
    <View style={[s.baslikHap, s.golge]}>
      <Text accessibilityRole="header" style={s.baslikMetin} numberOfLines={1}>
        {baslik}
      </Text>
    </View>
  );
}

/** #53 §3: 36 px yuvarlak geri + büyük şehir adı + altında gün özeti. #325 KK2: ad kart ölçeğinde (24 / −0,5; eski 22). */
function BuyukBaslik({ baslik, alt, onGeri }: { baslik: string; alt: string; onGeri: () => void }) {
  return (
    <View style={s.buyukBaslik}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('genel.geri')} onPress={onGeri} hitSlop={8} style={({ pressed }) => [s.geriDaire, s.golge, pressed && { opacity: 0.8 }]}>
        <Ikon ad="geri" boyut={20} renk={renk.metin} kalinlik={2.4} />
      </Pressable>
      <View style={{ flexShrink: 1 }}>
        <Text style={s.sehir} numberOfLines={1} accessibilityRole="header">
          {baslik}
        </Text>
        {alt ? (
          <Text style={s.sehirAlt} numberOfLines={1}>
            {alt}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** Sağ üst bilgi hapı (kanvas: "Roma · 2/2"). */
export function BilgiHapi({ metin }: { metin: string }) {
  return (
    <View style={[s.bilgiHap, s.golge]}>
      <Text style={s.bilgiMetin} numberOfLines={1}>
        {metin}
      </Text>
    </View>
  );
}

/** Aramanın altında ortalanmış siyah eylem hapı (kanvas: "Bu bölgede ara"). */
export function EylemHapi({ metin, onPress, yukleniyor }: { metin: string; onPress: () => void; yukleniyor?: boolean }) {
  return (
    <View style={s.eylemSatir} pointerEvents="box-none">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ busy: !!yukleniyor, disabled: !!yukleniyor }}
        disabled={yukleniyor}
        onPress={onPress}
        // #312 KK3: hap 34 pt görünür kalır, dokunma alanı 44 pt (pay satırın içinde; Android üst kabın dışını kesmez).
        hitSlop={EYLEM_HAP_PAYI}
        style={({ pressed }) => [s.eylemHap, s.golge, pressed && { opacity: 0.85 }]}>
        <Text style={s.eylemMetin}>{yukleniyor ? t('genel.yukleniyor') : `⌕ ${metin}`}</Text>
      </Pressable>
    </View>
  );
}

/** "Bu bölgede ara" hapının görünen yüksekliği (kanvas) ve 44 pt'ye tamamlayan dokunma payı (#312 KK3). */
const EYLEM_HAP_H = 34;
const EYLEM_HAP_PAYI = dikeyDokunmaPayi(EYLEM_HAP_H);

const s = StyleSheet.create({
  gizli: { opacity: 0 },
  // #317 inceleme 4: alt sayfanın (elevation 12) ve panelin (4) üstünde; Android'de katman sırası elevation'la belirlenir.
  hata: { position: 'absolute', left: 0, right: 0, gap: 8, zIndex: HATA_KATMANI, elevation: HATA_KATMANI },
  ekran: { flex: 1, backgroundColor: renk.yuzey },
  gecis: { position: 'absolute', left: 0, right: 0, top: 0, height: GECIS_YUKSEKLIK },
  buyukBaslik: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  geriDaire: { width: 36, height: 36, borderRadius: 18, backgroundColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  sehir: { ...baslikStili(24), lineHeight: 28, color: renk.metin },
  sehirAlt: { fontFamily: yazi.yari, fontSize: 12, color: renk.ikincil },
  golge: {
    shadowColor: renk.metin,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 4,
  },
  ust: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: bosluk.kenar, gap: 10 },
  ustSatir: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  geriHap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 40,
    minHeight: 40,
    paddingLeft: 8,
    paddingRight: 14,
    borderRadius: 999,
    backgroundColor: renk.zemin,
    maxWidth: '62%',
  },
  geriMetin: { ...baslikStili(15), color: renk.metin, flexShrink: 1 },
  baslikHap: { height: 40, paddingHorizontal: 16, borderRadius: 999, backgroundColor: renk.zemin, justifyContent: 'center', maxWidth: '62%' },
  baslikMetin: { ...baslikStili(17), color: renk.metin },
  bilgiHap: { height: 36, paddingHorizontal: 12, borderRadius: 999, backgroundColor: renk.zemin, justifyContent: 'center' },
  bilgiMetin: { fontFamily: yazi.kalin, fontSize: 12, color: renk.ikincil },
  aramaSatir: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  arama: {
    height: 48,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: renk.zemin,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  // Görünmez ama erişilebilir (opacity 0 iOS'ta ekran okuyucudan da gizler): 1 px kutu, saydam metin.
  gizliBaslik: { position: 'absolute', left: 0, top: 0, width: 1, height: 1, overflow: 'hidden', color: 'transparent' },
  aramaV18: { borderRadius: 24, shadowColor: renk.metin, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.14, shadowRadius: 4, elevation: 3 },
  // #312 KK3: satır hapın dokunma payı kadar yukarı ve aşağı uzar; üstte eşit negatif kenar, hap yerinde kalır.
  eylemSatir: { alignItems: 'center', paddingVertical: EYLEM_HAP_PAYI.top, marginTop: -EYLEM_HAP_PAYI.top },
  eylemHap: { height: EYLEM_HAP_H, minHeight: EYLEM_HAP_H, paddingHorizontal: 14, borderRadius: 999, backgroundColor: renk.metin, justifyContent: 'center' },
  eylemMetin: { fontFamily: yazi.kalin, fontSize: 12, color: renk.zemin },
  alt: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  altNot: { fontFamily: yazi.normal, fontSize: 10, color: renk.ikincil, textAlign: 'right', paddingHorizontal: bosluk.kenar, paddingBottom: 8 },
  panel: {
    marginHorizontal: 0,
    paddingHorizontal: bosluk.kenar,
    paddingTop: 14,
    paddingBottom: 14,
    gap: 10,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: renk.zemin,
  },
  panelTam: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  panelGolge: {
    shadowColor: renk.metin,
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.1,
    shadowRadius: 26,
    elevation: 12,
  },
});
