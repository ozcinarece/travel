import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Ikon } from '@/components/ui/Ikon';
import type { SeciciSecenegi } from '@/features/program/bacakSecimi';
import { t } from '@/i18n';
import { ekstraGenislik } from '@/lib/figtreeEkstraGenislik';
import { okunurSure } from '@/lib/okunur';
import type { BacakSecimi } from '@/schedule/tempo';
import { renk, yazi } from '@/theme';

type Ortak = { secenekler: SeciciSecenegi[]; onSec: (mod: BacakSecimi) => void };

/** Seçici genişliği (kanvas: 200 px). */
export const SECICI_GENISLIK = 200;

/** #1511 KK2: segmentin iç payları (dolgu 2×3 + 2 aralık × 4) ve parçanın yatay dolgusu (2×4). */
const SEGMENT_PAYI = 2 * 3 + 2 * 4;
const PARCA_DOLGU = 2 * 4;

/** #1511 KK2: segment genişliğinde (kutu dolgusu hariç) bir parçanın metne kalan genişliği. */
export function parcaMetinGenisligi(segmentGenislik: number): number {
  return (segmentGenislik - SEGMENT_PAYI) / 3 - PARCA_DOLGU;
}

/**
 * #1511 KK2: web'de `adjustsFontSizeToFit` yok; dar panelde (360 pt) "Yürüme · 12 dk" 13 pt'de parçaya sığmaz ve kesilir. Kanvastaki
 * tek satır korunur, yazı native'deki `adjustsFontSizeToFit` gibi parçaya sığacak kadar küçülür (en çok 13 pt). Genişlik
 * bilinmiyorsa 13.
 */
export function sigacakBoyut(metin: string, segmentGenislik: number | null): number {
  if (segmentGenislik === null || !metin.length) return 13;
  // #1511 (Ürün değişiklik isteği): genişlik ölçülmüş harf tablosundan (Figtree 800 `hmtx`, `figtreeEkstraGenislik.ts`);
  // sabit katsayı (13 × 0,62) "Yürüme · 12 dk"yı 87,5 yerine 112,8 pt sayıp yazıyı gereksiz küçültüyordu. Sığan parça 13 pt kalır.
  const genislik13 = ekstraGenislik(metin, 13);
  const sinir = parcaMetinGenisligi(segmentGenislik);
  if (genislik13 <= sinir) return 13;
  return Math.floor(((13 * sinir) / genislik13) * 2) / 2;
}

const etiket = (mod: SeciciSecenegi['mod']) => (mod === 'yurume' ? t('program.bacak.yurume') : mod === 'araba' ? t('program.bacak.araba') : t('program.bacak.toplu'));
const sure = (o: SeciciSecenegi) => (o.pasif ? t('program.bacak.yakinda') : o.dk === null ? null : `${o.kestirim ? '~' : ''}${o.dk} dk`);
/** #725 KK2: seçeneğin ekran okuyucu metni — "Yürüme, yaklaşık 12 dakika" ("~" okunmaz); süre gelirken "hesaplanıyor…". */
const okunus = (o: SeciciSecenegi) => {
  const metin = sure(o);
  return `${etiket(o.mod)}, ${metin === null ? t('program.liste.hesaplaniyor') : okunurSure(metin)}`;
};

/**
 * #101 KK2 (kanvas LegMode17 ekran 1): haritada hapın üstünde 200 px seçici — başlık "4 → 5 · SAZOVA → PORSUK KAFE",
 * dikey seçenekler Yürüme · Araba · Toplu taşıma (yakında, soluk); her seçenekte kendi süresi; seçili siyah.
 */
export function BacakSecici({ baslik, secenekler, onSec }: Ortak & { baslik: string }) {
  return (
    <View style={[s.kap, s.golge]}>
      <Text style={s.baslik} numberOfLines={1}>
        {baslik}
      </Text>
      {secenekler.map((o) => (
        <Pressable
          key={o.mod}
          accessibilityRole="button"
          accessibilityLabel={okunus(o)}
          accessibilityState={{ selected: o.secili, disabled: o.pasif }}
          disabled={o.pasif}
          onPress={() => o.mod !== 'toplu' && onSec(o.mod)}
          style={({ pressed }) => [s.satir, o.secili && s.satirSecili, o.pasif && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}>
          <Ikon ad={o.mod === 'yurume' ? 'yurume' : o.mod === 'araba' ? 'araba' : 'grup'} boyut={16} renk={o.secili ? renk.zemin : renk.metin} kalinlik={2.2} />
          <Text style={[s.satirMetin, o.secili && { color: renk.zemin }]}>{etiket(o.mod)}</Text>
          {sure(o) !== null ? <Text style={[s.satirSure, o.secili && { color: 'rgba(255,255,255,0.8)' }]}>{sure(o)}</Text> : <ActivityIndicator size="small" color={o.secili ? renk.zemin : renk.ikincil} />}
        </Pressable>
      ))}
    </View>
  );
}

/**
 * #101 KK3 → #140 (kanvas 11): panelde bacak hapı açılınca Buz kutu — "NASIL GİDİLİR · 900 m" + beyaz zeminde üçlü segment
 * "Yürüme · 12 dk" · "Araba · 5 dk" · "Toplu taşıma yakında" (soluk). Seçili Gece dolu.
 */
export function BacakSegmenti({ mesafe, secenekler, onSec }: Ortak & { mesafe: string | null }) {
  // #1511 KK2: yalnız web ölçer (native'de `adjustsFontSizeToFit` küçültür, görünüm değişmez).
  const [segmentGenislik, setSegmentGenislik] = useState<number | null>(null);
  const web = Platform.OS === 'web';
  return (
    <View style={s.segmentKutu}>
      <Text style={s.segmentBaslik}>{mesafe ? t('program.bacak.baslik', { mesafe }) : t('program.bacak.baslikKisa')}</Text>
      <View testID="bacakSegmenti" style={s.segment} onLayout={web ? (e) => setSegmentGenislik(e.nativeEvent.layout.width) : undefined}>
        {secenekler.map((o) => (
          <Pressable
            key={o.mod}
            accessibilityRole="button"
            accessibilityLabel={okunus(o)}
            accessibilityState={{ selected: o.secili, disabled: o.pasif }}
            disabled={o.pasif}
            onPress={() => o.mod !== 'toplu' && onSec(o.mod)}
            style={({ pressed }) => [s.parca, o.secili && s.parcaSecili, pressed && { opacity: 0.8 }]}>
            {o.pasif ? (
              <Text style={[s.parcaMetin, s.parcaPasif]} numberOfLines={2}>{`${etiket(o.mod)}\n${t('program.bacak.yakinda')}`}</Text>
            ) : sure(o) !== null ? (
              <Text
                testID={`bacakParca:${o.mod}`}
                style={[s.parcaMetin, web && { fontSize: sigacakBoyut(`${etiket(o.mod)} · ${sure(o)}`, segmentGenislik) }, o.secili && { color: renk.zemin }]}
                numberOfLines={1}
                adjustsFontSizeToFit>{`${etiket(o.mod)} · ${sure(o)}`}</Text>
            ) : (
              <ActivityIndicator size="small" color={o.secili ? renk.zemin : renk.ikincil} />
            )}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  kap: { width: SECICI_GENISLIK, padding: 6, borderRadius: 16, backgroundColor: renk.zemin },
  golge: { shadowColor: renk.metin, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.18, shadowRadius: 14, elevation: 8 },
  baslik: { fontFamily: yazi.ekstra, fontSize: 10.5, letterSpacing: 0.6, color: renk.ikincil, paddingHorizontal: 10, paddingTop: 6, paddingBottom: 4 },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, paddingHorizontal: 10, borderRadius: 12 },
  satirSecili: { backgroundColor: renk.ana },
  satirMetin: { flex: 1, fontFamily: yazi.ekstra, fontSize: 13, color: renk.metin },
  satirSure: { fontFamily: yazi.kalin, fontSize: 12, color: renk.ikincil },
  segmentKutu: { padding: 10, gap: 8, borderRadius: 16, backgroundColor: renk.yuzey },
  segmentBaslik: { fontFamily: yazi.ekstra, fontSize: 11, letterSpacing: 0.66, color: renk.ikincil },
  segment: { flexDirection: 'row', gap: 4, padding: 3, borderRadius: 12, backgroundColor: renk.zemin },
  parca: { flex: 1, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  parcaSecili: { backgroundColor: renk.ana },
  parcaMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.ana, textAlign: 'center' },
  parcaPasif: { fontSize: 11, lineHeight: 13, color: '#8a91ad' },
});
