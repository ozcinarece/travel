// #737 (UX önerileri kanvası `Yol_v15_Karsilastir`): "Nasıl gidelim?" parçaları — şehir çipi, kişi stepper'ı, Gidiş-dönüş /
// Tek yön segmenti, seçenek kartı (ikon, ad, süre, kişi başı aralık, alt satır, oy yüzleri, "Oy ver" / "Oy verdin"), oy yüzü.
// Ölçüler kanvastan birebir; renkler `yolV15` ve `renk`.
import { Pressable, StyleSheet, Text, View, type AccessibilityActionEvent } from 'react-native';

import { Ikon, type IkonAdi } from '@/components/ui/Ikon';
import type { Yon, YolSecenegi } from '@/features/yol/hesap';
import { t } from '@/i18n';
import { renk, yazi, yolV15 } from '@/theme';

export type YuzRengi = (typeof yolV15.yuzler)[number];

/** Oy yüzü: 24 pt daire, 2 pt beyaz halka (kanvas box-shadow), baş harf 11/800. */
export function OyYuzu({ ad, r, ilk }: { ad: string; r: YuzRengi; ilk: boolean }) {
  return (
    <View style={[s.oyYuzu, { backgroundColor: r.zemin }, !ilk && s.oyYuzuUst]}>
      <Text style={[s.oyHarf, { color: r.harf }]}>{ad.trim().charAt(0).toLocaleUpperCase('tr') || '?'}</Text>
    </View>
  );
}

export function SehirCipi({ metin, onPress, pasif }: { metin: string; onPress: () => void; pasif?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityHint={t('yol.kalkisDegistir')} onPress={onPress} disabled={pasif} hitSlop={4} style={({ pressed }) => [s.cip, pressed && { opacity: 0.8 }]}>
      <Text style={s.cipMetin} numberOfLines={1}>
        {metin}
      </Text>
    </Pressable>
  );
}

/** −/+ işaretleri 15 pt; çevresiyle birlikte en az 44 pt dokunma alanı (PRD §11). */
const ADIM_PAYI = { top: 14, bottom: 14, left: 16, right: 16 } as const;

export function KisiStepper({ n, onDegis, enAz, enCok }: { n: number; onDegis: (n: number) => void; enAz: number; enCok: number }) {
  return (
    <View style={s.stepper}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('yol.kisiAzalt')} disabled={n <= enAz} onPress={() => onDegis(n - 1)} hitSlop={ADIM_PAYI}>
        <Text style={[s.stepIsaret, n <= enAz && s.soluk]}>−</Text>
      </Pressable>
      <Text style={s.stepMetin}>{t('yol.kisi', { n })}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t('yol.kisiArtir')} disabled={n >= enCok} onPress={() => onDegis(n + 1)} hitSlop={ADIM_PAYI}>
        <Text style={[s.stepIsaret, n >= enCok && s.soluk]}>+</Text>
      </Pressable>
    </View>
  );
}

export function YonSegmenti({ yon, onYon }: { yon: Yon; onYon: (y: Yon) => void }) {
  const parca = (deger: Yon, etiket: string) => {
    const secili = yon === deger;
    return (
      <Pressable accessibilityRole="tab" accessibilityState={{ selected: secili }} onPress={() => onYon(deger)} style={[s.segment, secili && s.segmentSecili]}>
        <Text style={[s.segmentMetin, secili && s.segmentMetinSecili]}>{etiket}</Text>
      </Pressable>
    );
  };
  return (
    <View accessibilityRole="tablist" style={s.segmentKap}>
      {parca('gidisDonus', t('yol.gidisDonus'))}
      {parca('tekYon', t('yol.tekYon'))}
    </View>
  );
}

/** Seçenek ikonları; sohbetteki yol kartı da kullanır (#780). */
export const YOL_IKONU: Record<YolSecenegi, IkonAdi> = {
  araba: 'arabaV7p',
  tren: 'trenV15',
  otobus: 'otobusV15',
  // #780 KK6: kanvas `Yol_v15_SohbetKarti` hal 3.
  ucak: 'ucakV15',
};

export type KartOyu = { ad: string; r: YuzRengi };

export function SecenekKarti(p: {
  tur: YolSecenegi;
  sure: string;
  fiyat: string;
  alt: string | null;
  oylar: KartOyu[];
  benimOyum: boolean;
  /** KK9: yalnız tek lider kartta lacivert çerçeve. */
  cerceve: boolean;
  /** Turuncu düğmenin söylediği kart (ekran okuyucuda "seçili"). */
  secili: boolean;
  /** #771 KK7: tek lider varken turuncu düğme hep onu söyler; kart bilgisine dokunmak bir şey değiştirmez, düğme okunmaz. */
  secilebilir: boolean;
  pasif?: boolean;
  onSec: () => void;
  onOy: () => void;
}) {
  const ikon = YOL_IKONU[p.tur];
  return (
    // KK8 erişilebilirlik: dış sarmalayıcı yalnız dokunmayla seçer (ekran okuyucuya tek düğme olarak görünmez); kartın bilgi
    // kısmı ayrı bir seçim düğmesi, "Oy ver" ayrı düğme — ekran okuyucu ikisine de ayrı ayrı odaklanır.
    <Pressable accessible={false} testID={`yol-kart-${p.tur}`} onPress={p.secilebilir ? p.onSec : undefined} style={[s.kart, p.cerceve && s.kartCerceve]}>
      <View
        accessible
        {...(p.secilebilir
          ? {
              accessibilityRole: 'button' as const,
              accessibilityState: { selected: p.secili },
              accessibilityActions: [{ name: 'activate' }],
              onAccessibilityAction: (e: AccessibilityActionEvent) => {
                if (e.nativeEvent.actionName === 'activate') p.onSec();
              },
            }
          : { accessibilityState: { selected: p.secili } })}
        style={s.kartBilgi}>
        <View style={s.kartUst}>
          <View style={s.ikonDaire}><Ikon ad={ikon} boyut={22} renk={renk.ana} kalinlik={2} /></View>
          <View style={s.kartAd}>
            <Text style={s.kartBaslik}>{t(`yol.ad.${p.tur}`)}</Text>
            <Text style={s.ikincil}>{p.sure}</Text>
          </View>
          <Text style={s.kartFiyat}>{p.fiyat}</Text>
        </View>
        {p.alt ? <Text style={[s.ikincil, s.girintili]}>{p.alt}</Text> : null}
      </View>
      <View style={s.oySatiri}>
        <View style={s.oyYuzler}>
          {p.oylar.length > 0 ? (
            <>
              {p.oylar.map((o, i) => (
                <OyYuzu key={`${o.ad}-${i}`} ad={o.ad} r={o.r} ilk={i === 0} />
              ))}
              <Text style={[s.ikincil, s.oySayisi]}>{t('yol.oy', { n: p.oylar.length })}</Text>
            </>
          ) : (
            <Text style={s.ikincil}>{t('yol.oyYok')}</Text>
          )}
        </View>
        {p.benimOyum ? (
          <View accessibilityRole="text" style={s.oyVerdin}>
            <Ikon ad="tik" boyut={12} renk={renk.zemin} kalinlik={3} />
            <Text style={s.oyVerdinMetin}>{t('yol.oyVerdin')}</Text>
          </View>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel={t('yol.oyVerEtiket', { secenek: t(`yol.ad.${p.tur}`) })} disabled={p.pasif} onPress={p.onOy} hitSlop={6} style={[s.oyVer, p.pasif && s.soluk]}>
            <Text style={s.oyVerMetin}>{t('yol.oyVer')}</Text>
          </Pressable>
        )}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  oyYuzu: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  oyYuzuUst: { marginLeft: -10 },
  oyHarf: { fontFamily: yazi.ekstra, fontSize: 11 },
  cip: { height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: yolV15.zemin, justifyContent: 'center', flexShrink: 1 },
  cipMetin: { fontFamily: yazi.kalin, fontSize: 15, color: renk.metin },
  stepper: { height: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: yolV15.cizgi, flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepIsaret: { fontFamily: yazi.kalin, fontSize: 15, color: renk.ana },
  stepMetin: { fontFamily: yazi.kalin, fontSize: 15, color: renk.metin },
  soluk: { opacity: 0.4 },
  segmentKap: { marginTop: 14, marginHorizontal: 16, height: 36, borderRadius: 18, backgroundColor: yolV15.zemin, flexDirection: 'row', padding: 3 },
  segment: { flex: 1, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  segmentSecili: { backgroundColor: renk.zemin, shadowColor: renk.metin, shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segmentMetin: { fontFamily: yazi.kalin, fontSize: 14, color: yolV15.ikincil },
  segmentMetinSecili: { fontFamily: yazi.ekstra, color: renk.metin },
  kart: { marginTop: 10, marginHorizontal: 16, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, borderColor: yolV15.cizgi, gap: 6 },
  kartCerceve: { borderWidth: 2, borderColor: renk.ana, paddingVertical: 11, paddingHorizontal: 13 },
  kartBilgi: { gap: 6 },
  kartUst: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ikonDaire: { width: 40, height: 40, borderRadius: 20, backgroundColor: yolV15.zemin, alignItems: 'center', justifyContent: 'center' },
  kartAd: { flex: 1 },
  kartBaslik: { fontFamily: yazi.ekstra, fontSize: 17, color: renk.metin },
  kartFiyat: { fontFamily: yazi.ekstra, fontSize: 17, color: renk.metin },
  ikincil: { fontFamily: yazi.normal, fontSize: 13, color: yolV15.ikincil },
  girintili: { paddingLeft: 52 },
  oySatiri: { paddingTop: 4, paddingLeft: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  oyYuzler: { flexDirection: 'row', alignItems: 'center' },
  // Kanvas: 24 pt yüzün kenarından 8; yüzün 2 pt halkası burada kutunun içinde olduğundan 6.
  oySayisi: { paddingLeft: 6 },
  oyVerdin: { height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: renk.ana, flexDirection: 'row', alignItems: 'center', gap: 4 },
  oyVerdinMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.zemin },
  oyVer: { height: 32, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1.5, borderColor: renk.ana, alignItems: 'center', justifyContent: 'center' },
  oyVerMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.ana },
});
