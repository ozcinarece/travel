// #1285 KK8 · KK8a–c (UX önerileri kanvası r52 `Harita_v40_Genel` · `_Kategori` · `_BolgeSecici`, not `nHarita40b`): harita
// ekranının üst alanı — arama kutusunun sağındaki bölge seçici hapı, altında ikonlu kategori çipleri ve hapa dokununca açılan
// "Bölge seç" alt sayfası. Satırlar ve sayılar bugünkü bölge haplarıyla aynı kaynaktan (`bolgeSeciciSatirlari`, #1049).
// Google isteği yok; hepsi eldeki listeden.
import { useContext, type Ref } from 'react';
import { ScrollView, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { HareketliModal } from '@/components/ui/HareketliModal';
import { CekilenSayfa, modalKokuStili, SayfaKaydirici } from '@/components/ui/sayfaCekme';
import type { IlSekmesi } from '@/features/icerik/ilOnerileri';
import { V37_GLIFLER } from '@/features/yerler/haritaV37';
import { v40Gorunumu, type BolgeSeciciSatiri, type V40CipKategori } from '@/features/yerler/haritaV40';
import { t } from '@/i18n';
import { haritaV40, ustAlanV40 as u } from '@/theme';

/**
 * KK8 · KK8a: bölge hapı — kapalıyken `#F1F3F4` zemin, Lacivert yazı, ok aşağı; açıkken Lacivert zemin, beyaz yazı, ok yukarı.
 * #1307 KK3: seçici kapanınca ekran okuyucu odağı `ref` ile hapa döner.
 */
export function BolgeHapi({ ad, acik, onPress, ref }: { ad: string; acik: boolean; onPress: () => void; ref?: Ref<View> }) {
  const yazi = acik ? u.hapAcikYazi : u.yazi;
  return (
    <Pressable
      ref={ref}
      testID="v40-bolge-hapi"
      accessibilityRole="button"
      accessibilityLabel={t('kesfet.v40.bolgeSecEtiket', { ad })}
      accessibilityHint={t('kesfet.v40.bolgeSecIpucu')}
      accessibilityState={{ expanded: acik }}
      hitSlop={{ top: 5, bottom: 5 }}
      onPress={onPress}
      style={({ pressed }) => [s.hap, acik && s.hapAcik, pressed && { opacity: 0.85 }]}>
      <Text style={[s.hapMetin, { color: yazi }]} numberOfLines={1}>
        {ad}
      </Text>
      <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={yazi} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
        <Path d={acik ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} />
      </Svg>
    </Pressable>
  );
}

/** KK8 (kanvas `Harita_v40_Genel` · `_Kategori`): ikonlu kategori çipleri — 34 pt, köşe 17, beyaz + gölge; seçili Lacivert. */
export function KategoriCipleri({ kategoriler, secili, onSec }: { kategoriler: readonly V40CipKategori[]; secili: IlSekmesi; onSec: (k: IlSekmesi) => void }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={t('kesfet.v40.cipler')}
      style={s.cipKaydir}
      contentContainerStyle={s.cipSatir}
      keyboardShouldPersistTaps="handled">
      <Cip id="hepsi" baslik={t('ilOneri.hepsi')} secili={secili === null} onPress={() => onSec(null)} />
      {kategoriler.map((k) => (
        <Cip key={k} id={k} kategori={k} baslik={t(`kesfet.v40.cip.${k}`)} secili={secili === k} onPress={() => onSec(k)} />
      ))}
    </ScrollView>
  );
}

function Cip({ id, kategori, baslik, secili, onPress }: { id: string; kategori?: V40CipKategori; baslik: string; secili: boolean; onPress: () => void }) {
  const g = kategori ? v40Gorunumu(kategori) : null;
  const ikonlu = !!g;
  return (
    <Pressable
      testID={`v40-cip-${id}`}
      accessibilityRole="button"
      accessibilityState={{ selected: secili }}
      hitSlop={{ top: 5, bottom: 5 }}
      onPress={onPress}
      style={({ pressed }) => [s.cip, ikonlu && s.cipIkonlu, secili && s.cipSecili, pressed && { opacity: 0.85 }]}>
      {ikonlu && g ? (
        <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={secili ? u.hapAcikYazi : g.renk} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          {V37_GLIFLER[g.glif].map((d) => (
            <Path key={d} d={d} />
          ))}
        </Svg>
      ) : null}
      <Text style={[s.cipMetin, secili && s.cipMetinSecili]} numberOfLines={1}>
        {baslik}
      </Text>
    </Pressable>
  );
}

/**
 * KK8a–c (kanvas `Harita_v40_BolgeSecici`): "Bölge seç" alt sayfası. Satıra dokununca seçilir (sayfa kapanır, harita bölgeye
 * yakınlaşır); ✕, perdeye dokunma ya da aşağı çekme kapatır (#1312: perde ekran okuyucuda yok, orada ✕ tek "Kapat").
 * #1307: sayfa ekran düzeyinde bir `Modal`'da (`HareketliModal`, #921 hareketi): sekme çubuğu dahil bütün ekranın üstünde, ekranın
 * alt kenarına oturur (alt güvenli alan payı sayfanın içinde). Modal saydam; Gece %32 perdesi kanvastaki sırayla çizilir: ekranda
 * haritanın ve liste sayfasının üstünde, üst alanın (arama, açık hap, çipler) altında (`HaritaListe`), sekme çubuğunun da üstünde
 * (`useSekmePerdesi`). Modal'ın dokunma katmanı (`v40-secici-perde`) sayfa dışındaki her dokunuşu alır ve seçiciyi kapatır; sekmeye
 * geçilemez. Android geri ve web Esc (`onRequestClose`) önce seçiciyi kapatır; web'de `aria-modal` ve odak tuzağı Modal'dan.
 */
export function BolgeSeciciSayfa({
  acik,
  tum,
  bolgeler,
  secili,
  onSec,
  onKapat,
}: {
  acik: boolean;
  tum: BolgeSeciciSatiri | null;
  bolgeler: readonly BolgeSeciciSatiri[];
  secili: string | null;
  onSec: (s: BolgeSeciciSatiri) => void;
  onKapat: () => void;
}) {
  // Sağlayıcısız (testler) pay 0.
  const alt = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  return (
    <HareketliModal visible={acik} onRequestClose={onKapat} statusBarTranslucent navigationBarTranslucent>
      <GestureHandlerRootView style={modalKokuStili}>
        <View style={s.kok} testID="v40-bolge-secici">
          {/* #1307: rengi yok; perdenin rengi ekranda ve sekme çubuğunda (üst alan perdenin üstünde kalsın diye). #1312 KK1: perde
              erişilebilirlik ağacında yok (TalkBack/VoiceOver tek "Kapat" okur: ✕); dokununca kapatma sürer, ekran okuyucuda kapatma
              ✕, Android geri ve aşağı çekme. */}
          <Pressable
            testID="v40-secici-perde"
            style={s.perde}
            onPress={onKapat}
            accessible={false}
            importantForAccessibility="no"
            accessibilityElementsHidden
          />
          <CekilenSayfa onKapat={onKapat} style={[s.sayfa, { paddingBottom: alt }]} accessibilityViewIsModal>
            <View style={s.tutamak} />
            <View style={s.baslikSatir}>
              <Text style={s.baslik} accessibilityRole="header">
                {t('kesfet.v40.bolgeSec')}
              </Text>
              <Pressable testID="v40-secici-kapat" accessibilityRole="button" accessibilityLabel={t('kesfet.v40.kapat')} onPress={onKapat} style={s.kapat}>
                <View style={s.kapatDaire}>
                  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={u.yazi} strokeWidth={2.6} strokeLinecap="round">
                    <Path d="M6 6l12 12M18 6L6 18" />
                  </Svg>
                </View>
              </Pressable>
            </View>
            <SayfaKaydirici showsVerticalScrollIndicator={false} contentContainerStyle={s.liste}>
              {tum ? <Satir satir={tum} secili={secili === 'tum'} onPress={() => onSec(tum)} tum /> : null}
              {bolgeler.map((b, i) => (
                <Satir key={b.id} satir={b} secili={secili === b.id} onPress={() => onSec(b)} cizgi={i === 0 && !!tum} />
              ))}
            </SayfaKaydirici>
          </CekilenSayfa>
        </View>
      </GestureHandlerRootView>
    </HareketliModal>
  );
}

function Satir({ satir, secili, onPress, tum = false, cizgi = false }: { satir: BolgeSeciciSatiri; secili: boolean; onPress: () => void; tum?: boolean; cizgi?: boolean }) {
  return (
    <Pressable
      testID={`v40-secici-${satir.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${satir.ad}, ${satir.alt.split(' · ').join(', ')}`}
      accessibilityState={{ selected: secili }}
      onPress={onPress}
      style={({ pressed }) => [s.satir, cizgi && s.satirCizgi, pressed && { opacity: 0.85 }]}>
      {tum ? (
        <View style={s.haritaDaire}>
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={haritaV40.otel} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z" />
            <Path d="M9 4v14M15 6v14" />
          </Svg>
        </View>
      ) : null}
      <View style={s.satirMetin}>
        <Text style={[s.satirAd, secili && s.satirAdSecili]} numberOfLines={1}>
          {satir.ad}
        </Text>
        <Text style={s.satirAlt} numberOfLines={1}>
          {satir.alt}
        </Text>
      </View>
      {secili ? (
        <Svg testID="v40-secici-tik" width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={haritaV40.otel} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" accessibilityLabel={t('kesfet.v40.secili')}>
          <Path d="M5 12.5l4.5 4.5L19 7.5" />
        </Svg>
      ) : null}
    </Pressable>
  );
}

const golge = { shadowColor: haritaV40.golge, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.3, shadowRadius: 3, elevation: 2 } as const;

const s = StyleSheet.create({
  // Hap: 34 pt, köşe 17, yatay 12, 13/700, ok 12 pt (2,6), aralık 4.
  hap: { height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: haritaV40.seciciZemin, flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1, maxWidth: 180 },
  hapAcik: { backgroundColor: haritaV40.otel },
  hapMetin: { fontSize: 13, fontWeight: '700', flexShrink: 1 },
  // Çipler: aralık 8; 34 pt, köşe 17, sol 13 (ikonlu 10) sağ 13, ikon 15 + aralık 6, 14/600; seçili Lacivert 800 beyaz.
  cipKaydir: { flexGrow: 0, flexShrink: 0, marginHorizontal: -12 },
  cipSatir: { gap: 8, paddingHorizontal: 12, paddingBottom: 4 },
  cip: { height: 34, paddingLeft: 13, paddingRight: 13, borderRadius: 17, backgroundColor: u.zemin, flexDirection: 'row', alignItems: 'center', gap: 6, ...golge },
  cipIkonlu: { paddingLeft: 10 },
  cipSecili: { backgroundColor: haritaV40.otel },
  cipMetin: { fontSize: 14, fontWeight: '600', color: u.yazi },
  cipMetinSecili: { fontWeight: '800', color: u.hapAcikYazi },
  // Seçici: sayfa köşe 22, gölge 0 -4 18 %14; #1324 KK1: en çok pencerenin %55'i (844 pt'de ≈ 464 pt, kanvas `top: 380`);
  // tutamak 40 × 5 #D5DAE5 (üstte 8). #1307: perde (Gece %32) `HaritaListe`'de ve sekme çubuğunda; Modal'daki katman yalnız
  // dokunuşu alır.
  kok: { flex: 1, justifyContent: 'flex-end' },
  perde: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  sayfa: { backgroundColor: u.zemin, borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '55%', shadowColor: u.yazi, shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.14, shadowRadius: 18, elevation: 12, overflow: 'hidden' },
  tutamak: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: u.tutamak, marginTop: 8 },
  // Başlık satırı: 8 12 8 16; "Bölge seç" 18/800; ✕ 44 pt dokunma, 32 pt #F1F3F4 daire, 14 pt çarpı (2,6).
  baslikSatir: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, paddingBottom: 8, paddingLeft: 16, paddingRight: 12 },
  baslik: { fontSize: 18, fontWeight: '800', color: u.yazi },
  kapat: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  kapatDaire: { width: 32, height: 32, borderRadius: 16, backgroundColor: haritaV40.kapatZemin, alignItems: 'center', justifyContent: 'center' },
  liste: { paddingBottom: 16 },
  // Satır: 60 pt, yatay 16, aralık 12; ad 16/600 (seçili 800) satır 20; alt 13 #5B6178 satır 17; ikisi arası 2.
  satir: { height: 60, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  satirCizgi: { borderTopWidth: 1, borderTopColor: u.cizgi },
  haritaDaire: { width: 36, height: 36, borderRadius: 18, backgroundColor: haritaV40.kapatZemin, alignItems: 'center', justifyContent: 'center' },
  satirMetin: { flex: 1, gap: 2 },
  satirAd: { fontSize: 16, fontWeight: '600', lineHeight: 20, color: u.yazi },
  satirAdSecili: { fontWeight: '800' },
  satirAlt: { fontSize: 13, lineHeight: 17, color: u.ikincil },
});
