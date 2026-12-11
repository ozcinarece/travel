// #869 KK7 (UX önerileri kanvası r39 `Profil_v28_Geziler`, not `nProf28`; not görselin önüne geçer): Profil › Geziler zaman
// çizelgesi. Üstte yıl süzgeci (Tümü, yıllar) ve sağda "N gezi"; sol kenarda kesik çizgi üzerinde tarih rozetleri (AY / YY;
// gelecek gezide kesik kenar). Kart: "Yaklaşan · N gün" (gelecek gezi), ad ve gün sayısı; açıklama = ilk 3 durak adı (görseldeki
// serbest cümle yok); 3 karo (sohbet fotoğrafları → #895 tek kapak kuralı: hazır gezi kapağı, yoksa şehrin BO kapağı → gün
// renkli boş karo; Google fotoğrafı yok); altta "N durak · tarih aralığı" ve yüzler. Karta dokununca gezi açılır (izleyen o
// gezinin üyesiyse). Kendi profilinde sağ altta turuncu "+ Yeni gezi" (Kur v11). Gezi yokken boş hal (#869 madde 2, `BosHal`). Renk ve yazı temamızdan (`renk`, `yazi`,
// Figtree).
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Line, Path, Rect } from 'react-native-svg';

import { Avatar } from '@/components/ui/Avatar';
import { Foto } from '@/components/ui/Foto';
import { Ikon } from '@/components/ui/Ikon';
import { useSehirKapaklari } from '@/features/icerik/sehirKapaklari';
import {
  cizelgeKapagi,
  cizelgeSirasi,
  durakSatiri,
  fotoBekleniyor,
  geziAltSatiri,
  geziEtiketi,
  geziBasligi,
  karolar,
  tarihRozeti,
  useDurakAdlari,
  useSohbetFotolari,
  yaklasanGun,
  yilaGore,
  yillar,
  type YilSuzgeci,
} from '@/features/profil/geziCizelgesi';
import type { ProfilGezisi } from '@/features/profil/profilV12';
import { t } from '@/i18n';
import { anaV5, cantaV20, iskelet, renk, yazi } from '@/theme';

/** Sol sütun: kenar 16 + rozet 34 + 8. */
const SOL = 58;
const ROZET = 34;
const KARO_ARA = 6;
/** Kartın üst boşluğu (rozet de bu kadar aşağıda; üstündeki çizgi parçası bu boyda). */
const UST = 16;

/** Gezideki kişi yüzleri: [zemin, harf] (Profil v12 sırası: Mandalina, açık mavi, Gece). */
const YUZLER: readonly (readonly [string, string])[] = [
  [renk.vurgu, renk.metin],
  [renk.anaAcik, renk.ana],
  [renk.ana, renk.zemin],
];

type Props = {
  geziler: ProfilGezisi[];
  kendi: boolean;
  /** Profil sahibinin adı ve fotoğrafı: yüzlerin ilki. */
  sahip: { ad: string; foto: string | null };
  cevrimdisi: boolean;
  /** Altta sabit "{Ad} ile gezi planla" ya da kenar boşluğu. */
  altBosluk: number;
  onAc: (id: string) => void;
  onYeniGezi: () => void;
};

export function GezilerSekmesi({ geziler, kendi, sahip, cevrimdisi, altBosluk, onAc, onYeniGezi }: Props) {
  const kenar = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [secilen, setSecilen] = useState<YilSuzgeci>('tumu');
  const yilListesi = yillar(geziler);
  // Seçilen yıl listeden kalktıysa Tümü.
  const suzgec = secilen === 'tumu' || yilListesi.includes(secilen) ? secilen : 'tumu';
  const tumSirali = cizelgeSirasi(geziler);
  const sirali = yilaGore(tumSirali, suzgec);
  // Durak adları istek atılmadan (bizim içeriğimiz + oturum önbelleği); yıl değişince yeniden sorulmaz.
  const durakAdi = useDurakAdlari(tumSirali, cevrimdisi);
  const fotoAdresi = useSohbetFotolari(geziler.flatMap((g) => g.fotolar ?? []));
  // #895 KK2 · KK3: şehir kapakları (taslak şehir dahil, yalnız kapak alanları); diğer ekranlarla aynı tek istek.
  const sehirKapaklari = useSehirKapaklari();
  const icerikGenislik = width - SOL - 16;
  const karo = Math.floor((icerikGenislik - 2 * KARO_ARA) / 3);
  // "+ Yeni gezi" (48 pt) son kartın üstüne binmesin.
  const fabAlt = Math.max(24, kenar.bottom + 16);
  const alt = kendi ? Math.max(altBosluk, fabAlt + 48 + 16) : altBosluk;
  const suzgecler: { k: YilSuzgeci; metin: string }[] = [{ k: 'tumu', metin: t('profilV12.cizelge.tumu') }, ...yilListesi.map((y) => ({ k: y, metin: String(y) }))];

  if (geziler.length === 0) return <BosHal kendi={kendi} altBosluk={altBosluk} onYeniGezi={onYeniGezi} />;

  return (
    <View style={s.govde} testID="profil-geziler">
      <View style={s.ust}>
        <View style={s.yillar} accessibilityRole="radiogroup" accessibilityLabel={t('profilV12.cizelge.yilEtiket')}>
          {suzgecler.map(({ k, metin }) => {
            const se = k === suzgec;
            return (
              <Pressable
                key={String(k)}
                accessibilityRole="radio"
                accessibilityState={{ checked: se }}
                onPress={() => setSecilen(k)}
                hitSlop={{ top: 7, bottom: 7 }}
                style={[s.yil, se ? s.yilSecili : s.yilBos]}
                testID={`gezi-yil-${k}`}>
                <Text style={[s.yilMetin, se && s.yilMetinSecili]}>{metin}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={s.sayi}>{t('profilV12.cizelge.sayi', { n: sirali.length })}</Text>
      </View>
      <ScrollView style={s.govde} contentContainerStyle={{ paddingBottom: alt }}>
        {sirali.map((g, i) => (
          <GeziGirisi
            key={g.id}
            g={g}
            ilk={i === 0}
            son={i === sirali.length - 1}
            karo={karo}
            sahip={sahip}
            kendi={kendi}
            aciklama={durakSatiri(g.duraklar, durakAdi)}
            fotolar={(g.fotolar ?? []).map(fotoAdresi).filter((x): x is string => !!x)}
            kapak={fotoBekleniyor(g.fotolar, fotoAdresi) ? null : cizelgeKapagi(g, sehirKapaklari.data)}
            kapakBekleniyor={sehirKapaklari.isLoading}
            onAc={kendi || g.uyesiyim ? () => onAc(g.id) : undefined}
          />
        ))}
      </ScrollView>
      {kendi ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('profilV12.cizelge.yeniGezi')} onPress={onYeniGezi} style={({ pressed }) => [s.fab, { bottom: fabAlt }, pressed && { opacity: 0.9 }]} testID="profil-yeni-gezi">
          <Ikon ad="arti" boyut={18} renk={renk.metin} kalinlik={2.6} />
          <Text style={s.fabMetin}>{t('profilV12.cizelge.yeniGezi')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * #869 madde 2 (kanvas `Profil_v41_BosHaller` B · B2): gezi yokken. Kendi profilinde ikon dairesi, "Henüz gezin yok" ve açıklama,
 * altında tam genişlik turuncu "Yeni gezi" (Kur v11; FAB ile aynı yol); FAB ve yıl süzgeci yok. Arkadaşta yalnız "Henüz gezi yok".
 */
function BosHal({ kendi, altBosluk, onYeniGezi }: { kendi: boolean; altBosluk: number; onYeniGezi: () => void }) {
  if (!kendi) {
    return (
      <View style={s.govde} testID="profil-geziler-bos">
        <Text style={s.bosArkadas}>{t('profilV12.cizelge.bosArkadas')}</Text>
      </View>
    );
  }
  return (
    <ScrollView style={s.govde} contentContainerStyle={{ paddingBottom: altBosluk }} testID="profil-geziler-bos">
      <View style={s.bosUst}>
        <View style={s.bosIkon}>
          <Svg width={28} height={28} viewBox="0 0 24 24" fill="none" stroke={renk.ana} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <Rect x={4} y={7} width={16} height={13} rx={2} />
            <Path d="M9 7V5h6v2M4 12h16" />
          </Svg>
        </View>
        <Text accessibilityRole="header" style={s.bosBaslik}>
          {t('profilV12.cizelge.bosBaslik')}
        </Text>
        <Text style={s.bosMetin}>{t('profilV12.cizelge.bosMetin')}</Text>
      </View>
      <View style={s.bosDugmeKap}>
        <Pressable accessibilityRole="button" onPress={onYeniGezi} style={({ pressed }) => [s.bosDugme, pressed && { opacity: 0.9 }]} testID="profil-yeni-gezi-bos">
          <Ikon ad="arti" boyut={18} renk={renk.metin} kalinlik={2.6} />
          <Text style={s.bosDugmeMetin}>{t('profilV12.cizelge.yeniGezi')}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

function GeziGirisi({
  g,
  ilk,
  son,
  karo,
  sahip,
  kendi,
  aciklama,
  fotolar,
  kapak,
  kapakBekleniyor,
  onAc,
}: {
  g: ProfilGezisi;
  ilk: boolean;
  son: boolean;
  karo: number;
  sahip: { ad: string; foto: string | null };
  kendi: boolean;
  aciklama: string | null;
  fotolar: string[];
  /** #895: hazır gezi kapağı, yoksa şehrin BO kapağı; yoksa null. */
  kapak: string | null;
  /** #1050 KK3: şehir kapakları listesi yükleniyor; kapağın karosu ton yerine nötr zeminde bekler. */
  kapakBekleniyor: boolean;
  onAc?: () => void;
}) {
  const rozet = tarihRozeti(g.start_date);
  const kalan = yaklasanGun(g);
  const baslik = geziBasligi(g);
  const gun = t('profilV12.cizelge.gun', { n: g.gun_sayisi });
  const alt = geziAltSatiri(g);
  // #898 KK2: süren gezide aynı hapta "Bugün · N. gün" (gezi geçmiş gibi görünmesin).
  const yaklasan = geziEtiketi(g);
  const etiket = [yaklasan, baslik, gun, aciklama, alt].filter(Boolean).join(', ');
  const yuzler: { ad: string; foto: string | null; zemin: string; harf: string }[] = [
    { ad: sahip.ad, foto: sahip.foto, zemin: kendi ? renk.vurgu : cantaV20.yesilZemin, harf: kendi ? renk.metin : cantaV20.yesil },
    ...g.kisiler.map((k) => ({ ad: k.harf, foto: k.foto, zemin: YUZLER[k.renk % YUZLER.length][0], harf: YUZLER[k.renk % YUZLER.length][1] })),
  ];
  const kart = (
    <>
      {yaklasan ? (
        <View style={s.yaklasan}>
          <View style={s.nokta} />
          <Text style={s.yaklasanMetin}>{yaklasan}</Text>
        </View>
      ) : null}
      <View style={s.baslikSatiri}>
        <Text style={s.baslik} numberOfLines={1}>
          {baslik}
        </Text>
        <Text style={s.gun}>{gun}</Text>
      </View>
      {aciklama ? (
        <Text style={s.aciklama} numberOfLines={1} testID={`gezi-aciklama-${g.id}`}>
          {aciklama}
        </Text>
      ) : null}
      <View style={s.karolar}>
        {karolar(fotolar, kapak, kapakBekleniyor).map((k, i) => (
          <View key={i} style={[s.karo, { width: karo, height: Math.round(karo * 0.62) }, k.tur === 'bos' && { backgroundColor: k.renk, opacity: 0.16 }, k.tur === 'bekliyor' && { backgroundColor: iskelet.zemin }]} testID={`gezi-karo-${g.id}-${k.tur}`}>
            {k.tur === 'bos' || k.tur === 'bekliyor' ? null : <Foto source={{ uri: k.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />}
          </View>
        ))}
      </View>
      <View style={s.altSatir}>
        <Ikon ad="pin" boyut={14} renk={anaV5.ikincil} kalinlik={2} />
        <Text style={s.altMetin} numberOfLines={1}>
          {alt}
        </Text>
        <View style={s.yuzler}>
          {yuzler.slice(0, 4).map((y, i) => (
            <View key={i} style={[s.yuz, i > 0 && { marginLeft: -6 }]}>
              <Avatar ad={y.ad} url={y.foto} boyut={22} yuvarlak harfBoyutu={10} arkaPlan={y.zemin} harfRengi={y.harf} />
            </View>
          ))}
        </View>
      </View>
    </>
  );
  return (
    <View style={s.giris} testID={`gezi-${g.id}`}>
      <View style={s.sol}>
        <View style={s.solSutun}>
          <View style={{ height: UST }}>{ilk ? null : <KesikCizgi yukseklik={UST} />}</View>
          <View style={[s.rozet, kalan !== null ? s.rozetGelecek : s.rozetGecmis]} testID={`gezi-rozet-${g.id}`}>
            <Text style={s.rozetAy}>{rozet.ay}</Text>
            <Text style={s.rozetYil}>{rozet.yil}</Text>
          </View>
          {son ? null : <KesikCizgi />}
        </View>
      </View>
      {onAc ? (
        <Pressable accessibilityRole="button" accessibilityLabel={etiket} onPress={onAc} style={({ pressed }) => [s.kart, !son && s.kartCizgi, pressed && { opacity: 0.85 }]}>
          {kart}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={etiket} style={[s.kart, !son && s.kartCizgi]}>
          {kart}
        </View>
      )}
    </View>
  );
}

/** Rozetleri bağlayan kesik çizgi: 1,5 pt açık mavi, 4/4 kesik. `yukseklik` yoksa kalan yüksekliği doldurur. */
function KesikCizgi({ yukseklik }: { yukseklik?: number }) {
  const [olcu, setOlcu] = useState(yukseklik ?? 0);
  return (
    <View style={yukseklik ? { height: yukseklik } : s.cizgiDolu} onLayout={yukseklik ? undefined : (e) => setOlcu(e.nativeEvent.layout.height)} pointerEvents="none">
      {olcu > 0 ? (
        <Svg width={2} height={olcu} aria-hidden>
          <Line x1={1} y1={0} x2={1} y2={olcu} stroke={renk.anaAcik} strokeWidth={1.5} strokeDasharray="4 4" />
        </Svg>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  govde: { flex: 1 },
  ust: { paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderBottomWidth: 1, borderBottomColor: anaV5.cizgi },
  yillar: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  yil: { height: 30, paddingHorizontal: 14, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  yilSecili: { backgroundColor: renk.ana },
  yilBos: { backgroundColor: anaV5.satirZemin },
  yilMetin: { fontFamily: yazi.yari, fontSize: 13, color: anaV5.ikincil },
  yilMetinSecili: { fontFamily: yazi.kalin, color: renk.zemin },
  sayi: { fontFamily: yazi.normal, fontSize: 12, color: anaV5.ikincil },
  giris: { flexDirection: 'row', alignItems: 'stretch' },
  sol: { width: SOL, paddingLeft: 16 },
  solSutun: { width: ROZET, flex: 1, alignItems: 'center' },
  cizgiDolu: { flex: 1 },
  rozet: { width: ROZET, height: 32, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  rozetGecmis: { backgroundColor: anaV5.satirZemin, borderWidth: 1, borderColor: anaV5.cizgi },
  rozetGelecek: { backgroundColor: renk.zemin, borderWidth: 1, borderStyle: 'dashed', borderColor: renk.ana },
  rozetAy: { fontFamily: yazi.ekstra, fontSize: 10, color: renk.ana, lineHeight: 12 },
  rozetYil: { fontFamily: yazi.yari, fontSize: 10, color: anaV5.ikincil, lineHeight: 12 },
  kart: { flex: 1, minWidth: 0, paddingTop: UST, paddingBottom: 16, paddingRight: 16 },
  kartCizgi: { borderBottomWidth: 1, borderBottomColor: anaV5.cizgi },
  yaklasan: { alignSelf: 'flex-start', height: 22, paddingHorizontal: 8, borderRadius: 11, backgroundColor: renk.yuzey, flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 6 },
  nokta: { width: 6, height: 6, borderRadius: 3, backgroundColor: renk.ana },
  yaklasanMetin: { fontFamily: yazi.ekstra, fontSize: 11, color: renk.ana },
  baslikSatiri: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  baslik: { flex: 1, fontFamily: yazi.ekstra, fontSize: 16, color: renk.metin },
  gun: { fontFamily: yazi.yari, fontSize: 12, color: anaV5.ikincil },
  aciklama: { marginTop: 3, fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil },
  karolar: { marginTop: 10, flexDirection: 'row', gap: KARO_ARA },
  karo: { borderRadius: 6, overflow: 'hidden', backgroundColor: anaV5.fotoYok },
  altSatir: { marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 5 },
  altMetin: { flex: 1, fontFamily: yazi.normal, fontSize: 12, color: anaV5.ikincil },
  yuzler: { flexDirection: 'row' },
  yuz: { width: 25, height: 25, borderRadius: 12.5, borderWidth: 1.5, borderColor: renk.zemin, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  fab: {
    position: 'absolute',
    right: 16,
    height: 48,
    paddingHorizontal: 20,
    borderRadius: 24,
    backgroundColor: renk.vurgu,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    shadowColor: renk.metin,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 4,
  },
  fabMetin: { fontFamily: yazi.ekstra, fontSize: 15, color: renk.metin },
  // Kanvas `Profil_v41_BosHaller` B: üst 48, yan 24, ortalı; ikon dairesi 64 `#EEF2FF`, ikon 28 Gece; başlık 16 altta 20/800
  // (-0,3); metin 6 altta 15/21 `#4A5274`. Düğme 24 altta, yan 16: 52, köşe 26, Mandalina; artı 18 (2,6) ve 16/800 Lacivert, aralık 8.
  bosUst: { paddingTop: 48, paddingHorizontal: 24, alignItems: 'center' },
  bosIkon: { width: 64, height: 64, borderRadius: 32, backgroundColor: renk.yuzey, alignItems: 'center', justifyContent: 'center' },
  bosBaslik: { marginTop: 16, fontFamily: yazi.ekstra, fontSize: 20, letterSpacing: -0.3, color: renk.metin, textAlign: 'center' },
  bosMetin: { marginTop: 6, fontFamily: yazi.normal, fontSize: 15, lineHeight: 21, color: renk.ikincil, textAlign: 'center' },
  bosDugmeKap: { paddingTop: 24, paddingHorizontal: 16 },
  bosDugme: { height: 52, borderRadius: 26, backgroundColor: renk.vurgu, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  bosDugmeMetin: { fontFamily: yazi.ekstra, fontSize: 16, color: renk.metin },
  // B2: üst 28, yan 16, alt 32; ortalı 15 `#4A5274`.
  bosArkadas: { paddingTop: 28, paddingHorizontal: 16, paddingBottom: 32, textAlign: 'center', fontFamily: yazi.normal, fontSize: 15, color: renk.ikincil },
});
