// #181 KK1 (kanvas 23 · 27): seyahat içi alt menü — Gezi · Plan · Yer ekle (#274, kanvas 29e; rota adı `kesfet`) · Harcama · Sohbet (uygulama menüsünün yerine). 86 px
// beyaz, üstte Çizgi; seçili öğe Gece (çizgi 2,4 + %18 dolgu), diğerleri gri mavi. Sekmeler aynı Tabs düzeninde (durum korunur,
// haritalar bağlı kalır). Sohbet'in okunmamış rozeti D (#184) ile gelir (`rozetler`).
// #308 KK7 (kanvas `Sayfa_v7_Seyahat_*`): ana sayfa alt menüsüyle (#405, `AltMenu`) aynı biçim — beyaz, üstte 1 px `#E4E7EE`,
// üstten 10 px; 23 px çizgi ikon (2 px) ve 11 px yazı, arada 3 px. Seçili sekmede ikon Mandalina, yazı Gece 700; diğerleri
// `#8A91A3` 500. Rozet ikonun sağ üstünde Mandalina, üstünde Lacivert 11/800.
// #1614 KK1 · KK2 (UX önerileri kanvası r58 `Bavul_v55_*`, not `nBavul55`): sıra Gezi · Plan · Yer ekle · Bavul · Harcama. Sohbet
// alt menüden çıktı (rota `sohbet` sekme olarak yaşar; giriş Gezi sayfasının sağ üstünde). Bavul ikonu kanvastaki bavul çizimi;
// rozeti Mandalina 16 pt, beyaz 10/800 (ortak listede boşta kalan eşya sayısı; 0'da yok).
// #1307 KK1 · KK3: ekrandan açılan modal bir sayfanın perdesi (`perde`, `useSekmePerdesi`) çubuğu da örter: çubuk perdenin altında
// kararır, dokunuş almaz ve ekran okuyucudan gizlenir (sekme değiştirilemez; odak sayfada kalır).
import { Pressable, StyleSheet, Text, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { SolanPerde } from '@/components/ui/sekmePerdesi';
import { t } from '@/i18n';
import { altMenuRenk, renk, yazi } from '@/theme';

export type SeyahatSekmesi = 'gezi' | 'program' | 'kesfet' | 'bavul' | 'harcama' | 'sohbet';

const OGELER: SeyahatSekmesi[] = ['gezi', 'program', 'kesfet', 'bavul', 'harcama'];

function SekmeIkonu({ sekme, renk: r }: { sekme: SeyahatSekmesi; renk: string }) {
  return (
    <Svg width={23} height={23} viewBox="0 0 24 24" fill="none" stroke={r} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {sekme === 'gezi' ? (
        <Path d="M3 11l9-7 9 7v9H3z" />
      ) : sekme === 'program' ? (
        <>
          <Rect x={4} y={5} width={16} height={15} rx={2} />
          <Path d="M4 10h16M9 3v4M15 3v4" />
        </>
      ) : sekme === 'kesfet' ? (
        <>
          <Circle cx={12} cy={10} r={3} />
          <Path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z" />
        </>
      ) : sekme === 'bavul' ? (
        <>
          <Rect x={5} y={7} width={14} height={13} rx={2} />
          <Path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M9 11v5M15 11v5" />
        </>
      ) : sekme === 'harcama' ? (
        <>
          <Rect x={3} y={6} width={18} height={13} rx={2} />
          <Path d="M3 10h18" />
        </>
      ) : (
        <Path d="M4 5h16v11H9l-5 4z" />
      )}
    </Svg>
  );
}

export function SeyahatMenusu({
  aktif,
  onSec,
  rozetler,
  perde = null,
}: {
  aktif: string;
  onSec: (ad: SeyahatSekmesi) => void;
  rozetler?: Partial<Record<SeyahatSekmesi, number>>;
  /** #1307: açık modal sayfanın perde rengi; varken çubuk perdenin altında ve kapalı. */
  perde?: ColorValue | null;
}) {
  const alt = useSafeAreaInsets().bottom;
  const kapali = perde != null;
  return (
    <View
      style={[s.kap, { paddingBottom: Math.max(alt, 8) }]}
      accessibilityRole="tablist"
      pointerEvents={kapali ? 'none' : 'auto'}
      importantForAccessibility={kapali ? 'no-hide-descendants' : 'auto'}
      accessibilityElementsHidden={kapali}
      aria-hidden={kapali || undefined}>
      {OGELER.map((ad) => {
        const secili = ad === aktif;
        // #1159 KK5: web'de seçim `aria-selected` ile DOM'a çıkar (`accessibilityState` çıkmaz).
        const rozet = rozetler?.[ad] ?? 0;
        return (
          <Pressable
            key={ad}
            accessibilityRole="tab"
            accessibilityState={{ selected: secili }}
            aria-selected={secili}
            // #1614 KK1: rozetli Bavul ekran okuyucuda "Bavul, 2 eşya boşta".
            accessibilityLabel={ad === 'bavul' && rozet > 0 ? t('canta.menuRozet', { n: rozet }) : undefined}
            onPress={() => onSec(ad)}
            style={s.oge}>
            <View>
              <SekmeIkonu sekme={ad} renk={secili ? altMenuRenk.secili : altMenuRenk.pasif} />
              {rozet > 0 ? (
                <View style={s.rozet}>
                  <Text style={s.rozetMetin}>{rozet > 99 ? '99+' : rozet}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[s.metin, secili && s.metinSecili]} numberOfLines={1}>
              {t(`seyahatMenusu.${ad}`)}
            </Text>
          </Pressable>
        );
      })}
      <SolanPerde renk={perde} style={s.perde} testID="sekme-perdesi" />
    </View>
  );
}

const s = StyleSheet.create({
  kap: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: altMenuRenk.cizgi, backgroundColor: renk.zemin, paddingTop: 10 },
  // Perde üstteki 1 px çizgiyi de örter (mutlak konum kenarlığın içinden başlar).
  perde: { top: -1 },
  oge: { flex: 1, alignItems: 'center', gap: 3, minHeight: 48 },
  metin: { fontFamily: yazi.orta, fontSize: 11, color: altMenuRenk.pasif },
  metinSecili: { fontFamily: yazi.kalin, color: renk.metin },
  // Kanvas `Bavul_v55_Benim`: ikonun ortasından 6 sağda, 3 yukarıda; 16 pt, köşe 8, yatay 4, beyaz 10/800.
  rozet: {
    position: 'absolute',
    top: -3,
    left: 17.5,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: renk.vurgu,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rozetMetin: { fontFamily: yazi.ekstra, fontSize: 10, color: renk.zemin, lineHeight: 12 },
});
