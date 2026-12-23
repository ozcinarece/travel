// #687 Gezilerim v14 (UX önerileri kanvası › "Gezilerim v14 · ONAYLI": `Gezilerim_v14_Dolu` · `Gezilerim_v14_Bos`, not
// `nGez14`): ekranın parçaları. Ölçüler kanvastan: davet kartı (#F6F7FA, köşe 16, iç 14, aralık 10; 15/700 başlık, 13 ikincil
// alt satır; 28 pt yüzler; "Şimdi değil" 14/700 ikincil, Gece "Katıl" 36 pt); süren gezi 168 pt (köşe 20; yeşil "Şimdi" 26 pt,
// 22/800 "{şehir} · N. gün", 28 pt yüzler, beyaz "Aç" 36 pt); yaklaşan ikili ızgara 176 pt (köşe 18, aralık 10; 17/800 ad, 13/600
// alt satır, 24 pt yüzler); geçmiş satırı (60 pt foto köşe 14, 16/700 ad, 22 pt yüzler, 13 ikincil "ay · N gün", sağda 14/700
// Gece eylem). Kapak: şehrin BO kapağı (yoksa kanvastaki yer tutucu); atıf büyük kartlarda sağ üstte. Google fotoğrafı yok.
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { KapakAtfi } from '@/components/icerik/KapakAtfi';
import { SeyahatKapagi } from '@/components/seyahatler/SeyahatKapagi';
import { Avatar } from '@/components/ui/Avatar';
import { Foto } from '@/components/ui/Foto';
import type { Kapak } from '@/features/anasayfa/v9';
import { erisimEylemi, erisimEylemleri, type Eylem } from '@/features/seyahatler/eylemler';
import { kisiRengi, type ArkadasNerede, type Yuz } from '@/features/seyahatler/gezilerim';
import { t } from '@/i18n';
import { minDokunma, renk, yazi, gezilerimV14 as v14 } from '@/theme';

type YuzRengi = { readonly zemin: string; readonly harf: string };

/** Metin bağlantılarının dokunma alanı ≥ 44 pt (14 pt yazı + üstte ve altta 14). */
const BAG_PAYI = { top: 14, bottom: 14, left: 8, right: 8 } as const;

/** Kanvas: davet kartında davet eden yeşil (D), sonra açık mavi (M) ve Gece (A). */
const DAVET_YUZ_RENKLERI = [v14.yuzler[3], v14.yuzler[1], v14.yuzler[2]] as const;

/**
 * Kanvas: yüz dairesi `cap` (+ 2 px beyaz kenar), üst üste 8 binme, baş harf 11/800. Renk kişiye sabit (`kisiRengi`, #692);
 * `renkler` verilirse kanvastaki sabit sıra kullanılır (davet kartı, arkadaş satırı).
 */
export function Yuzler({ yuzler, cap, renkler }: { yuzler: readonly Yuz[]; cap: number; renkler?: readonly YuzRengi[] }) {
  if (yuzler.length === 0) return null;
  return (
    <View style={s.yuzler} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {yuzler.map((y, i) => {
        const r = renkler ? renkler[i % renkler.length] : kisiRengi(y.id, v14.yuzler);
        return (
          <View key={y.id} style={[s.yuzKenar, { width: cap + 4, height: cap + 4, borderRadius: (cap + 4) / 2 }, i > 0 && s.yuzBinme]}>
            <Avatar ad={y.ad} url={y.foto} boyut={cap} arkaPlan={r.zemin} harfRengi={r.harf} yuvarlak harfBoyutu={11} />
          </View>
        );
      })}
    </View>
  );
}

/** Fotoğraflı kartın zemini: BO kapağı ya da yer tutucu, alttan koyulaşan geçiş. */
function KartZemini({ kimlik, kapak, yukseklik, kose, gecisBasi, gecisSonu }: { kimlik: string; kapak: Kapak | null; yukseklik: number; kose: number; gecisBasi: number; gecisSonu: number }) {
  const id = `v14Gecis${yukseklik}`;
  return (
    <>
      {kapak ? (
        <Foto source={{ uri: kapak.url }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} testID="gezilerim-kapak" />
      ) : (
        <SeyahatKapagi kimlik={kimlik} yukseklik={yukseklik} kose={kose} stil={StyleSheet.absoluteFill} />
      )}
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden pointerEvents="none">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset={gecisBasi} stopColor={v14.gecis} stopOpacity={0} />
            <Stop offset="1" stopColor={v14.gecis} stopOpacity={gecisSonu} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="1" height="1" fill={`url(#${id})`} />
      </Svg>
    </>
  );
}

/** KK1: sağ üstte lacivert çerçeveli "+ Yeni gezi" (38 pt, köşe 19, 1,5 px kenar, 16 pt artı 2,4). */
export function YeniGeziDugmesi({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('gezilerimV14.yeniGezi')} onPress={onPress} hitSlop={4} style={({ pressed }) => [s.yeniDugme, pressed && s.basili]} testID="gezilerim-yeni">
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={renk.ana} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <Path d="M12 5v14M5 12h14" />
      </Svg>
      <Text style={s.yeniMetin}>{t('gezilerimV14.yeniGezi')}</Text>
    </Pressable>
  );
}

/** KK2: bekleyen davet kartı. */
export function DavetKartiV14({ baslik, alt, yuzler, etiket, ipucu, mesgul, onSimdiDegil, onKatil, testID }: {
  baslik: string;
  alt: string;
  yuzler: Yuz[];
  etiket: string;
  ipucu: { hayir: string; katil: string };
  mesgul: boolean;
  onSimdiDegil: () => void;
  onKatil: () => void;
  testID?: string;
}) {
  return (
    <View style={s.davet} testID={testID}>
      <View style={s.davetMetinler}>
        <Text style={s.davetBaslik} accessibilityLabel={etiket}>
          {baslik}
        </Text>
        {alt ? <Text style={s.davetAlt}>{alt}</Text> : null}
      </View>
      <View style={s.davetAltSira}>
        <Yuzler yuzler={yuzler} cap={28} renkler={DAVET_YUZ_RENKLERI} />
        <View style={s.davetDugmeler}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('gezilerimV14.simdiDegil')} accessibilityHint={ipucu.hayir} accessibilityState={{ disabled: mesgul }} onPress={onSimdiDegil} disabled={mesgul} hitSlop={10} style={({ pressed }) => pressed && s.basili} testID="davet-hayir">
            <Text style={s.simdiDegil}>{t('gezilerimV14.simdiDegil')}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('gezilerimV14.katil')}
            accessibilityHint={ipucu.katil}
            accessibilityState={{ busy: mesgul, disabled: mesgul }}
            onPress={onKatil}
            disabled={mesgul}
            hitSlop={4}
            style={({ pressed }) => [s.katil, (pressed || mesgul) && s.basili]}
            testID="davet-katil">
            <Text style={s.katilMetin}>{t('gezilerimV14.katil')}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

/** Kartlarda ortak: dokunuş açar, uzun basış gizli eylem menüsü (KK8), ekran okuyucuya aynı eylemler. */
type KartOrtak = {
  kimlik: string;
  kapak: Kapak | null;
  yuzler: Yuz[];
  eylemler: Eylem[];
  onAc: () => void;
  onUzunBas: () => void;
  /** #840 KK4: seçim modundan çıkınca ekran okuyucu odağı bu karta dönebilsin diye. */
  odakRef?: (v: View | null) => void;
};

/** KK3: süren gezi (168 pt). "Aç" görsel; kartın tamamı açar (iç içe düğme yok). */
export function SimdiKarti({ kimlik, kapak, yuzler, eylemler, onAc, onUzunBas, odakRef, baslik }: KartOrtak & { baslik: string }) {
  return (
    <Pressable
      ref={odakRef}
      accessibilityRole="button"
      accessibilityLabel={t('gezilerimV14.simdiEtiket', { baslik })}
      accessibilityActions={erisimEylemleri(eylemler)}
      onAccessibilityAction={erisimEylemi(eylemler)}
      onPress={onAc}
      onLongPress={onUzunBas}
      style={({ pressed }) => [s.simdiKart, pressed && s.basili]}
      testID="gezilerim-simdi">
      <KartZemini kimlik={kimlik} kapak={kapak} yukseklik={168} kose={20} gecisBasi={0.2} gecisSonu={0.72} />
      <View style={s.simdiRozet}>
        <Text style={s.simdiRozetMetin}>{t('gezilerimV14.simdi')}</Text>
      </View>
      {kapak?.atif ? <KapakAtfi atif={kapak.atif} sade /> : null}
      <View style={s.simdiAlt}>
        <View style={s.simdiSol}>
          <Text style={s.simdiBaslik} numberOfLines={1}>
            {baslik}
          </Text>
          <Yuzler yuzler={yuzler} cap={28} />
        </View>
        <View style={s.acDugme}>
          <Text style={s.acMetin}>{t('gezilerimV14.ac')}</Text>
        </View>
      </View>
    </Pressable>
  );
}

/** KK4: yaklaşan gezi kartı (176 pt, ızgarada yarım genişlik). */
export function YaklasanKarti({ kimlik, kapak, yuzler, eylemler, onAc, onUzunBas, odakRef, ad, alt }: KartOrtak & { ad: string; alt: string }) {
  return (
    <Pressable
      ref={odakRef}
      accessibilityRole="button"
      accessibilityLabel={`${ad}, ${alt}`}
      accessibilityActions={erisimEylemleri(eylemler)}
      onAccessibilityAction={erisimEylemi(eylemler)}
      onPress={onAc}
      onLongPress={onUzunBas}
      style={({ pressed }) => [s.yaklasanKart, pressed && s.basili]}
      testID={`gezilerim-yaklasan-${kimlik}`}>
      <KartZemini kimlik={kimlik} kapak={kapak} yukseklik={176} kose={18} gecisBasi={0.3} gecisSonu={0.7} />
      {kapak?.atif ? <KapakAtfi atif={kapak.atif} sade /> : null}
      <View style={s.yaklasanAlt}>
        <View>
          <Text style={s.yaklasanAd} numberOfLines={1}>
            {ad}
          </Text>
          <Text style={s.yaklasanBilgi} numberOfLines={1}>
            {alt}
          </Text>
        </View>
        <Yuzler yuzler={yuzler} cap={24} />
      </View>
    </Pressable>
  );
}

/** KK4: ikili ızgara; tek kalan kart yarım genişlikte (yanı boş). */
export function Izgara({ children }: { children: ReactNode[] }) {
  const satirlar: ReactNode[][] = [];
  children.forEach((c, i) => (i % 2 === 0 ? satirlar.push([c]) : satirlar[satirlar.length - 1].push(c)));
  return (
    <View style={s.izgara}>
      {satirlar.map((satir, i) => (
        <View key={i} style={s.izgaraSatir}>
          {satir}
          {satir.length === 1 ? <View style={s.izgaraBos} /> : null}
        </View>
      ))}
    </View>
  );
}

/** KK5: geçmiş satırı. Satır açar; sağdaki eylem ("Bu ekiple yine git" ya da "Paylaş") ayrı düğme. */
export function GecmisSatiriV14({ kimlik, kapak, yuzler, eylemler, onAc, onUzunBas, odakRef, ad, alt, eylem }: KartOrtak & { ad: string; alt: string; eylem: { metin: string; ipucu: string; onPress: () => void } }) {
  return (
    <View style={s.gecmis} testID={`gezilerim-gecmis-${kimlik}`}>
      <Pressable
        ref={odakRef}
        accessibilityRole="button"
        accessibilityLabel={`${ad}, ${alt}`}
        accessibilityActions={erisimEylemleri(eylemler)}
        onAccessibilityAction={erisimEylemi(eylemler)}
        onPress={onAc}
        onLongPress={onUzunBas}
        style={({ pressed }) => [s.gecmisAna, pressed && s.basili]}>
        <View style={s.gecmisFoto}>
          {kapak ? <Foto source={{ uri: kapak.url }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} testID="gezilerim-kapak" /> : <SeyahatKapagi kimlik={kimlik} yukseklik={60} genislik={60} kose={14} />}
        </View>
        <View style={s.gecmisMetinler}>
          <Text style={s.gecmisAd} numberOfLines={1}>
            {ad}
          </Text>
          <View style={s.gecmisBilgiSira}>
            <Yuzler yuzler={yuzler} cap={22} />
            <Text style={s.gecmisBilgi} numberOfLines={1}>
              {alt}
            </Text>
          </View>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={eylem.metin} accessibilityHint={eylem.ipucu} onPress={eylem.onPress} hitSlop={8} style={({ pressed }) => [s.gecmisEylemKutu, pressed && s.basili]}>
        <Text style={s.gecmisEylem}>{eylem.metin}</Text>
      </Pressable>
    </View>
  );
}

/** Bölüm başlığı: 19/800; sağda 14/700 Gece bağlantı. */
export function BolumBasligi({ baslik, sag, sagEtiket, onSag }: { baslik: string; sag?: string; sagEtiket?: string; onSag?: () => void }) {
  return (
    <View style={s.bolum}>
      <Text accessibilityRole="header" style={s.bolumBaslik}>
        {baslik}
      </Text>
      {sag && onSag ? (
        <Pressable accessibilityRole="link" accessibilityLabel={sagEtiket ?? sag} onPress={onSag} hitSlop={BAG_PAYI}>
          <Text style={s.bag}>{sag}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** KK2: "Tüm davetler" — kanvasta karşılığı yok (tasarım bekliyor): bölüm bağlantısı biçiminde, kartların altında sağda. */
export function TumDavetlerBag({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={t('gezilerimV14.tumDavetler')} onPress={onPress} hitSlop={8} style={s.tumDavetler} testID="gezilerim-tum-davetler">
      <Text style={s.bag}>{t('gezilerimV14.tumDavetler')}</Text>
    </Pressable>
  );
}

/** KK6: boş hal — karşılama görseli (220 pt), başlık, alt metin, turuncu "+ Yeni gezi başlat", "Geziye katıl" bağlantısı. */
export function BosHal({ kapak, onYeni, onKatilAc, katilAcik, katilAlani, arkadaslar, arkadasMetni, onArkadaslar }: {
  kapak: Kapak | null;
  onYeni: () => void;
  onKatilAc: () => void;
  katilAcik: boolean;
  /** "Geziye katıl"a dokununca açılan link / kod alanı. */
  katilAlani: ReactNode;
  arkadaslar: ArkadasNerede[];
  arkadasMetni: string;
  onArkadaslar: () => void;
}) {
  return (
    <View testID="gezilerim-bos">
      <View style={s.bosGorsel}>
        {kapak ? <Foto source={{ uri: kapak.url }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} testID="gezilerim-karsilama" /> : <SeyahatKapagi kimlik="karsilama" yukseklik={220} kose={20} />}
        {kapak?.atif ? <KapakAtfi atif={kapak.atif} sade /> : null}
      </View>
      <View style={s.bosMetinler}>
        <Text accessibilityRole="header" style={s.bosBaslik}>
          {t('gezilerimV14.bosBaslik')}
        </Text>
        <Text style={s.bosAlt}>{t('gezilerimV14.bosAlt')}</Text>
      </View>
      <View style={s.bosDugmeler}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('gezilerimV14.yeniBaslatEtiket')} onPress={onYeni} style={({ pressed }) => [s.bosYeni, pressed && s.basili]} testID="gezilerim-yeni-baslat">
          <Text style={s.bosYeniMetin}>{t('gezilerimV14.yeniBaslat')}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('gezilerimV14.katilBag')} accessibilityState={{ expanded: katilAcik }} onPress={onKatilAc} hitSlop={BAG_PAYI} testID="gezilerim-katil-bag">
          <Text style={s.bosKatil}>{t('gezilerimV14.katilBag')}</Text>
        </Pressable>
      </View>
      {katilAlani ? <View style={s.katilAlani}>{katilAlani}</View> : null}
      {arkadaslar.length > 0 ? <ArkadaslarSatiri arkadaslar={arkadaslar} metin={arkadasMetni} onPress={onArkadaslar} /> : null}
    </View>
  );
}

/** KK6: "Arkadaşların nereye gitti" — 30 pt yüzler, 15/700 başlık, 13 ikincil "Ayşe Mardin'de, …", sağda ›. */
function ArkadaslarSatiri({ arkadaslar, metin, onPress }: { arkadaslar: ArkadasNerede[]; metin: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${t('gezilerimV14.arkadaslarBaslik')}, ${metin}`} onPress={onPress} style={({ pressed }) => [s.arkadas, pressed && s.basili]} testID="gezilerim-arkadaslar">
      <Yuzler yuzler={arkadaslar} cap={30} renkler={v14.arkadasYuzleri} />
      <View style={s.arkadasMetinler}>
        <Text style={s.arkadasBaslik}>{t('gezilerimV14.arkadaslarBaslik')}</Text>
        <Text style={s.arkadasAlt} numberOfLines={1}>
          {metin}
        </Text>
      </View>
      <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={v14.ok} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <Path d="M9 6l6 6-6 6" />
      </Svg>
    </Pressable>
  );
}

const s = StyleSheet.create({
  basili: { opacity: 0.85 },
  yuzler: { flexDirection: 'row' },
  yuzKenar: { borderWidth: 2, borderColor: renk.zemin, overflow: 'hidden' },
  yuzBinme: { marginLeft: -8 },
  yeniDugme: { height: 38, paddingHorizontal: 14, borderRadius: 19, borderWidth: 1.5, borderColor: renk.ana, flexDirection: 'row', alignItems: 'center', gap: 6 },
  yeniMetin: { fontFamily: yazi.kalin, fontSize: 14, color: renk.ana },
  davet: { marginTop: 10, padding: 14, borderRadius: 16, backgroundColor: v14.kutuZemin, gap: 10 },
  davetMetinler: { gap: 4 },
  davetBaslik: { fontFamily: yazi.kalin, fontSize: 15, color: renk.metin },
  davetAlt: { fontFamily: yazi.normal, fontSize: 13, color: v14.ikincil },
  davetAltSira: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  davetDugmeler: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  simdiDegil: { fontFamily: yazi.kalin, fontSize: 14, color: v14.ikincil },
  katil: { height: 36, paddingHorizontal: 18, borderRadius: 18, backgroundColor: renk.ana, justifyContent: 'center' },
  katilMetin: { fontFamily: yazi.kalin, fontSize: 14, color: renk.zemin },
  simdiKart: { marginTop: 14, height: 168, borderRadius: 20, overflow: 'hidden', backgroundColor: renk.yuzey },
  simdiRozet: { position: 'absolute', left: 14, top: 14, height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: v14.simdi, justifyContent: 'center' },
  simdiRozetMetin: { fontFamily: yazi.ekstra, fontSize: 12, color: renk.zemin },
  simdiAlt: { position: 'absolute', left: 16, right: 16, bottom: 14, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  simdiSol: { flex: 1, minWidth: 0, gap: 6 },
  simdiBaslik: { fontFamily: yazi.ekstra, fontSize: 22, color: renk.zemin },
  acDugme: { height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: renk.zemin, justifyContent: 'center' },
  acMetin: { fontFamily: yazi.kalin, fontSize: 14, color: renk.metin },
  // #1000 KK5: en az iskeletteki başlık yeri kadar (22 + 24 satır + 10 = 56; Figtree 19'un satırı 22,8): içerik iskeletten kısa kalmaz.
  bolum: { minHeight: 56, paddingTop: 22, paddingBottom: 10, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  bolumBaslik: { fontFamily: yazi.ekstra, fontSize: 19, color: renk.metin },
  bag: { fontFamily: yazi.kalin, fontSize: 14, color: renk.ana },
  tumDavetler: { alignSelf: 'flex-end', minHeight: minDokunma, justifyContent: 'center' },
  izgara: { gap: 10 },
  izgaraSatir: { flexDirection: 'row', gap: 10 },
  izgaraBos: { flex: 1 },
  yaklasanKart: { flex: 1, height: 176, borderRadius: 18, overflow: 'hidden', backgroundColor: renk.yuzey },
  yaklasanAlt: { position: 'absolute', left: 12, right: 12, bottom: 12, gap: 6 },
  yaklasanAd: { fontFamily: yazi.ekstra, fontSize: 17, color: renk.zemin },
  yaklasanBilgi: { fontFamily: yazi.yari, fontSize: 13, color: renk.zemin },
  gecmis: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, minHeight: minDokunma },
  gecmisAna: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  gecmisFoto: { width: 60, height: 60, borderRadius: 14, overflow: 'hidden' },
  gecmisMetinler: { flex: 1, minWidth: 0, gap: 4 },
  gecmisAd: { fontFamily: yazi.kalin, fontSize: 16, color: renk.metin },
  gecmisBilgiSira: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  gecmisBilgi: { flexShrink: 1, fontFamily: yazi.normal, fontSize: 13, color: v14.ikincil },
  gecmisEylemKutu: { minHeight: minDokunma, justifyContent: 'center' },
  gecmisEylem: { fontFamily: yazi.kalin, fontSize: 14, color: renk.ana },
  bosGorsel: { marginTop: 12, height: 220, borderRadius: 20, overflow: 'hidden', backgroundColor: renk.yuzey },
  bosMetinler: { paddingTop: 20, paddingHorizontal: 8, alignItems: 'center', gap: 6 },
  bosBaslik: { fontFamily: yazi.ekstra, fontSize: 22, color: renk.metin, textAlign: 'center' },
  bosAlt: { fontFamily: yazi.normal, fontSize: 15, color: v14.ikincil, textAlign: 'center' },
  bosDugmeler: { paddingTop: 20, gap: 14, alignItems: 'center' },
  bosYeni: { alignSelf: 'stretch', height: 52, borderRadius: 26, backgroundColor: renk.vurgu, alignItems: 'center', justifyContent: 'center' },
  bosYeniMetin: { fontFamily: yazi.kalin, fontSize: 16, color: renk.metin },
  bosKatil: { fontFamily: yazi.kalin, fontSize: 15, color: renk.ana },
  katilAlani: { paddingTop: 14 },
  arkadas: { marginTop: 24, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: v14.kutuZemin, flexDirection: 'row', alignItems: 'center', gap: 12 },
  arkadasMetinler: { flex: 1, minWidth: 0 },
  arkadasBaslik: { fontFamily: yazi.kalin, fontSize: 15, color: renk.metin },
  arkadasAlt: { fontFamily: yazi.normal, fontSize: 13, color: v14.ikincil },
});
