// #869 KK7 (UX önerileri kanvası r39 `Profil_v28_Geziler`, not `nProf28`; not görselin önüne geçer): Profil › Geziler zaman
// çizelgesi. Üstte yıl süzgeci (Tümü, yıllar) ve sağda "N gezi"; altında ince çizgi. Sol kenarda kesik çizgi üzerinde tarih
// rozetleri (AY / YY; yaklaşan gezide kesik Gece kenar). Kart: "Yaklaşan · N gün" (gelecek gezi), ad ve sağda gün sayısı, ilk 3
// durak adı (görseldeki serbest cümle yok), 3 fotoğraf karosu (sohbet fotoğrafı → hazır gezi kapağı → gün renkli boş karo;
// Google fotoğrafı yok), altta pin "N durak · tarih aralığı" ve üye yüzleri. Karta dokununca gezi açılır (arkadaşın gezisinde
// yalnız izleyen de üyeyse). Kendi profilinde sağ altta turuncu "+ Yeni gezi" (Kur v11). Renk, yazı ve boşluk temadan.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Line } from 'react-native-svg';

import { FotoKutusu } from '@/components/gezi/GeziParcalari';
import { Avatar } from '@/components/ui/Avatar';
import { Ikon } from '@/components/ui/Ikon';
import { useDurakAdlari, useSohbetFotoAdresleri } from '@/features/profil/cizelgeSorgulari';
import {
  cizelgeSirasi,
  fotoKarolari,
  gecerliYil,
  gezilerYillari,
  ilkDuraklar,
  kisaAralik,
  tarihRozeti,
  yaklasanGun,
  yilaGoreSuz,
  type Karo,
  type YilSuzgeci,
} from '@/features/profil/geziCizelgesi';
import type { ProfilGezisi, ProfilOzeti } from '@/features/profil/profilV12';
import { t } from '@/i18n';
import { useCevrimdisi } from '@/lib/baglanti';
import { cantaV20, renk, yazi } from '@/theme';

/** Gezideki kişi yüzleri: [zemin, harf]; sunucu kişiye bağlı sabit sırayı (`renk`, 0–2) verir (#578). */
const YUZLER: readonly (readonly [string, string])[] = [
  [renk.vurgu, renk.metin],
  [renk.anaAcik, renk.ana],
  [renk.ana, renk.zemin],
];
/** Kartın altında en çok bu kadar yüz: profil sahibi ve ilk 3 kişi (kanvas: EC HR SL KR). */
const YUZ_SAYISI = 4;

type Props = {
  o: ProfilOzeti;
  altBosluk: number;
  onAc: (g: ProfilGezisi) => void;
  onYeniGezi: () => void;
};

export function GeziCizelgesi({ o, altBosluk, onAc, onYeniGezi }: Props) {
  const kenar = useSafeAreaInsets();
  const cevrimdisi = useCevrimdisi();
  const [secili, setSecili] = useState<YilSuzgeci>('tumu');
  const yillar = gezilerYillari(o.geziler);
  const yil = gecerliYil(secili, yillar);
  const geziler = cizelgeSirasi(yilaGoreSuz(o.geziler, yil));
  const adi = useDurakAdlari(
    o.geziler.flatMap((g) => (g.duraklar ?? []).map((d) => d.place_id)),
    true,
    cevrimdisi,
  );
  const imzali = useSohbetFotoAdresleri(
    o.geziler.flatMap((g) => g.fotolar ?? []),
    !cevrimdisi,
  );
  const sahip = { ad: o.ad, foto: o.foto, zemin: o.kendi ? renk.vurgu : cantaV20.yesilZemin, harf: o.kendi ? renk.metin : renk.basariMetin };
  const secenekler: { k: YilSuzgeci; metin: string }[] = [{ k: 'tumu', metin: t('profilV12.cizelge.tumu') }, ...yillar.map((y) => ({ k: y, metin: String(y) }))];

  return (
    <View style={s.kap} testID="profil-geziler">
      <View style={s.suzgecSatiri}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.suzgecKap} contentContainerStyle={s.suzgecler} accessibilityRole="radiogroup" accessibilityLabel={t('profilV12.cizelge.yilEtiket')}>
          {secenekler.map(({ k, metin }) => {
            const se = k === yil;
            return (
              <Pressable
                key={String(k)}
                accessibilityRole="radio"
                accessibilityState={{ checked: se }}
                onPress={() => setSecili(k)}
                hitSlop={{ top: 7, bottom: 7 }}
                style={[s.yil, se ? s.yilSecili : s.yilBos]}
                testID={`cizelge-yil-${k}`}>
                <Text style={[s.yilMetin, se && s.yilMetinSecili]}>{metin}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <Text style={s.sayi} testID="cizelge-sayi">
          {t('profilV12.cizelge.sayi', { n: geziler.length })}
        </Text>
      </View>
      <ScrollView style={s.kap} contentContainerStyle={{ paddingBottom: altBosluk + (o.kendi ? 64 : 0) }}>
        {geziler.map((g, i) => (
          <GeziOgesi
            key={g.id}
            g={g}
            son={i === geziler.length - 1}
            sahip={sahip}
            aciklama={ilkDuraklar(g.duraklar, adi)}
            karolar={fotoKarolari(g, imzali)}
            onAc={o.kendi || g.uyesiyim ? () => onAc(g) : undefined}
          />
        ))}
      </ScrollView>
      {o.kendi ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profilV12.cizelge.yeniGezi')}
          onPress={onYeniGezi}
          style={({ pressed }) => [s.yeni, { bottom: Math.max(24, kenar.bottom + 16) }, pressed && { opacity: 0.9 }]}
          testID="cizelge-yeni-gezi">
          <Ikon ad="arti" boyut={18} renk={renk.metin} kalinlik={2.6} />
          <Text style={s.yeniMetin}>{t('profilV12.cizelge.yeniGezi')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

type Sahip = { ad: string; foto: string | null; zemin: string; harf: string };

function GeziOgesi({ g, son, sahip, aciklama, karolar, onAc }: { g: ProfilGezisi; son: boolean; sahip: Sahip; aciklama: string | null; karolar: Karo[]; onAc?: () => void }) {
  const rozet = tarihRozeti(g.start_date);
  const kalan = yaklasanGun(g);
  const ad = g.ad ?? g.sehir;
  const gun = t('profilV12.cizelge.gun', { n: g.gun_sayisi });
  const alt = t('profilV12.cizelge.alt', { n: g.durak_sayisi, aralik: kisaAralik(g.start_date, g.end_date) });
  const yaklasan = kalan !== null ? t('profilV12.cizelge.yaklasan', { n: kalan }) : null;
  const etiket = [ad, yaklasan, gun, aciklama, alt].filter(Boolean).join(', ');
  const kisiler = g.kisiler.slice(0, YUZ_SAYISI - 1);

  const kart = (
    <>
      {yaklasan ? (
        <View style={s.yaklasan} testID={`cizelge-yaklasan-${g.id}`}>
          <View style={s.nokta} />
          <Text style={s.yaklasanMetin}>{yaklasan}</Text>
        </View>
      ) : null}
      <View style={s.baslikSatiri}>
        <Text style={s.ad} numberOfLines={1}>
          {ad}
        </Text>
        <Text style={s.gun}>{gun}</Text>
      </View>
      {aciklama ? (
        <Text style={s.aciklama} numberOfLines={1} testID={`cizelge-duraklar-${g.id}`}>
          {aciklama}
        </Text>
      ) : null}
      <View style={s.karolar}>
        {karolar.map((k, i) =>
          k.tur === 'bos' ? (
            <View key={i} style={[s.karo, { backgroundColor: `${k.renk}24` }]} testID={`cizelge-karo-${g.id}-bos`} />
          ) : (
            <View key={i} style={s.karo} testID={`cizelge-karo-${g.id}-${k.tur}`}>
              <FotoKutusu uri={k.uri} tip={null} kose={8} stil={StyleSheet.absoluteFill} />
            </View>
          ),
        )}
      </View>
      <View style={s.altSatir}>
        <View style={s.altSol}>
          <Ikon ad="pin" boyut={14} renk={cantaV20.ikincil} kalinlik={2} />
          <Text style={s.altMetin} numberOfLines={1}>
            {alt}
          </Text>
        </View>
        <View style={s.yuzler}>
          <View style={s.yuz}>
            <Avatar ad={sahip.ad} url={sahip.foto} boyut={24} yuvarlak harfBoyutu={10} arkaPlan={sahip.zemin} harfRengi={sahip.harf} />
          </View>
          {kisiler.map((k, i) => (
            <View key={i} style={[s.yuz, { marginLeft: -6 }]}>
              <Avatar ad={k.harf} url={k.foto} boyut={24} yuvarlak harfBoyutu={10} arkaPlan={YUZLER[k.renk % YUZLER.length][0]} harfRengi={YUZLER[k.renk % YUZLER.length][1]} />
            </View>
          ))}
        </View>
      </View>
    </>
  );

  return (
    <View style={s.oge} testID={`gezi-${g.id}`}>
      <View style={s.sol}>
        <View style={[s.rozet, yaklasan ? s.rozetYaklasan : s.rozetGecmis]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Text style={s.rozetAy}>{rozet.ay}</Text>
          <Text style={s.rozetYil}>{rozet.yil}</Text>
        </View>
        {son ? null : (
          <View style={s.cizgiKap} pointerEvents="none">
            <Svg width={2} height="100%" aria-hidden>
              <Line x1={1} y1={0} x2={1} y2="100%" stroke={cantaV20.bosKenar} strokeWidth={1.5} strokeDasharray="4 4" />
            </Svg>
          </View>
        )}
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

const s = StyleSheet.create({
  kap: { flex: 1 },
  // Yıl süzgeci: 30 pt hap; seçili Gece zemin beyaz 13/700, değilse `#F6F7FA` zemin ikincil 13/600. Sağda "N gezi" 13 ikincil.
  suzgecSatiri: { flexDirection: 'row', alignItems: 'center', paddingRight: 16, borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi },
  suzgecKap: { flexGrow: 1, flexShrink: 1 },
  suzgecler: { gap: 8, paddingVertical: 12, paddingLeft: 16, paddingRight: 8 },
  yil: { height: 30, paddingHorizontal: 14, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  yilSecili: { backgroundColor: renk.ana },
  yilBos: { backgroundColor: cantaV20.hapZemin },
  yilMetin: { fontFamily: yazi.yari, fontSize: 13, color: cantaV20.ikincil },
  yilMetinSecili: { fontFamily: yazi.kalin, color: renk.zemin },
  sayi: { fontFamily: yazi.normal, fontSize: 13, color: cantaV20.ikincil },
  oge: { flexDirection: 'row', paddingLeft: 16 },
  // Sol kenar: 40 pt rozet, altında kesik çizgi (sonraki rozete kadar).
  sol: { width: 40, alignItems: 'center', paddingTop: 16 },
  rozet: { width: 40, height: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  rozetYaklasan: { borderStyle: 'dashed', borderColor: renk.ana, backgroundColor: renk.zemin },
  rozetGecmis: { borderColor: cantaV20.cizgi, backgroundColor: cantaV20.hapZemin },
  rozetAy: { fontFamily: yazi.ekstra, fontSize: 10, letterSpacing: 0.4, color: renk.ana },
  rozetYil: { fontFamily: yazi.yari, fontSize: 10, color: cantaV20.ikincil },
  cizgiKap: { flex: 1, width: 2, marginTop: 4 },
  kart: { flex: 1, minWidth: 0, marginLeft: 12, paddingTop: 16, paddingBottom: 16, paddingRight: 16, gap: 8 },
  kartCizgi: { borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi },
  // "Yaklaşan · N gün": 22 pt hap, Buz zemin, 6 pt Gece nokta, Gece 12/700.
  yaklasan: { alignSelf: 'flex-start', height: 22, paddingHorizontal: 8, borderRadius: 11, backgroundColor: renk.yuzey, flexDirection: 'row', alignItems: 'center', gap: 5 },
  nokta: { width: 6, height: 6, borderRadius: 3, backgroundColor: renk.ana },
  yaklasanMetin: { fontFamily: yazi.kalin, fontSize: 12, color: renk.ana },
  baslikSatiri: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  ad: { flex: 1, fontFamily: yazi.ekstra, fontSize: 17, color: renk.metin },
  gun: { fontFamily: yazi.yari, fontSize: 13, color: cantaV20.ikincil },
  aciklama: { fontFamily: yazi.normal, fontSize: 13, color: cantaV20.ikincil, marginTop: -4 },
  karolar: { flexDirection: 'row', gap: 6 },
  karo: { flex: 1, aspectRatio: 1.6, borderRadius: 8, overflow: 'hidden' },
  altSatir: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  altSol: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 4 },
  altMetin: { flexShrink: 1, fontFamily: yazi.normal, fontSize: 13, color: cantaV20.ikincil },
  yuzler: { flexDirection: 'row' },
  yuz: { width: 27, height: 27, borderRadius: 13.5, borderWidth: 1.5, borderColor: renk.zemin, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  // "+ Yeni gezi": sağ altta 48 pt turuncu hap, Lacivert 15/700 (temada turuncu üstüne Lacivert).
  yeni: {
    position: 'absolute',
    right: 16,
    height: 48,
    paddingHorizontal: 18,
    borderRadius: 24,
    backgroundColor: renk.vurgu,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    shadowColor: renk.metin,
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  yeniMetin: { fontFamily: yazi.kalin, fontSize: 15, color: renk.metin },
});
