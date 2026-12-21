import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Foto } from '@/components/ui/Foto';
import { fotoDurumu, type FotoDurumu, type IlYeri, type YerDurumu } from '@/features/yonetim/ilCalisma';
import { ty } from '@/features/yonetim/metin';
import { yazi } from '@/theme';

import { KATEGORI_RENGI, Rozet, yCalisma, type RozetRengi } from './IlCalismaOrtak';

/** Durum rozeti rengi (kanvas `BO_v54_Yerler`): Öneri yeşil, Aday mavi, Yeni turuncu ("Yeni · onayla"), Elendi gri. */
export const DURUM_RENGI: Record<YerDurumu, RozetRengi> = { oneri: 'yesil', aday: 'mavi', yeni: 'turuncu', elendi: 'gri' };
const FOTO_RENGI: Record<FotoDurumu, RozetRengi> = { onayli: 'yesil', aday: 'mavi', yok: 'gri' };

type Props = {
  yerler: IlYeri[];
  /** Yer id → bekleyen fotoğraf adayı sayısı. */
  adaylar: ReadonlyMap<string, number>;
  /** Yer id → küçük resim adresi (onaylı fotoğraf ya da ilk adayın imzalı önizlemesi). */
  kucukResim: (y: IlYeri) => string | null;
  seciliId: string | null;
  onSec: (id: string) => void;
};

/**
 * #1574 B2a (kanvas `BO_v54_Yerler`): ilin bütün yerleri. 14 köşe, 1 px çizgi; sütunlar 2.2 · .9 · .8 · .9 · 1 (YER, KATEGORİ,
 * İLÇE, FOTOĞRAF, DURUM). Başlık #F6F7FA, 10/16 boşluk, 12 px 800 .4 aralık. Satır 11/16, 14 px; YER 44 × 32 küçük resim
 * (6 köşe; yoksa #F1F3F6) + kalın ad. Seçili satır #FFFAF5; satıra basınca sağ panel o yere geçer.
 */
export function IlYerTablosu({ yerler, adaylar, kucukResim, seciliId, onSec }: Props) {
  return (
    <View style={s.tablo} testID="il-yer-tablosu">
      <View style={[s.satir, s.baslik]}>
        {(['yer', 'kategori', 'ilce', 'foto', 'durum'] as const).map((k, i) => (
          <Text key={k} style={[s.baslikMetin, SUTUN[i]]}>
            {ty(`ilCalisma.yerler.sutun.${k}`)}
          </Text>
        ))}
      </View>
      {yerler.map((y) => {
        const n = adaylar.get(y.id) ?? 0;
        const foto = fotoDurumu(y, n);
        const resim = kucukResim(y);
        const secili = y.id === seciliId;
        const renk = KATEGORI_RENGI[y.kategori];
        return (
          <Pressable
            key={y.id}
            accessibilityRole="button"
            accessibilityState={{ selected: secili }}
            accessibilityLabel={ty('ilCalisma.yerler.satirEtiket', {
              ad: y.ad,
              durum: ty(`ilCalisma.durum.${y.durum}`),
              foto: ty(`ilCalisma.foto.${foto}`, { n }),
            })}
            onPress={() => onSec(y.id)}
            style={[s.satir, s.govdeSatir, secili && s.secili]}>
            <View style={[s.adHucre, SUTUN[0]]}>
              <View style={s.kucuk}>{resim ? <Foto source={{ uri: resim }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} /> : null}</View>
              <Text style={s.ad} numberOfLines={2}>
                {y.ad}
              </Text>
            </View>
            <View style={SUTUN[1]}>
              <View style={[s.kategori, { backgroundColor: renk.zemin }]}>
                <Text numberOfLines={1} style={[s.kategoriMetin, { color: renk.metin }]}>
                  {ty(`ilOneri.kategori.${y.kategori}`)}
                </Text>
              </View>
            </View>
            <Text style={[s.metin, SUTUN[2]]} numberOfLines={1}>
              {y.ilce ?? ''}
            </Text>
            <View style={SUTUN[3]}>
              <Rozet metin={ty(`ilCalisma.foto.${foto}`, { n })} renk={FOTO_RENGI[foto]} />
            </View>
            <View style={SUTUN[4]}>
              <Rozet metin={ty(`ilCalisma.durumRozet.${y.durum}`)} renk={DURUM_RENGI[y.durum]} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const SUTUN = [2.2, 0.9, 0.8, 0.9, 1].map((flex) => ({ flex, minWidth: 0 }));

const s = StyleSheet.create({
  tablo: { borderWidth: 1, borderColor: yCalisma.cizgi, borderRadius: 14, overflow: 'hidden', backgroundColor: '#FFFFFF' },
  satir: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 },
  baslik: { backgroundColor: yCalisma.baslikZemin, paddingVertical: 10 },
  baslikMetin: { fontFamily: yazi.ekstra, fontSize: 12, letterSpacing: 0.4, color: yCalisma.ikincil },
  govdeSatir: { paddingVertical: 11, borderTopWidth: 1, borderTopColor: yCalisma.cizgi },
  secili: { backgroundColor: yCalisma.seciliSatir },
  adHucre: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 8 },
  kucuk: { width: 44, height: 32, borderRadius: 6, backgroundColor: yCalisma.notr, overflow: 'hidden', flexShrink: 0 },
  ad: { fontFamily: yazi.kalin, fontSize: 14, color: yCalisma.metin, flexShrink: 1 },
  kategori: { height: 26, paddingHorizontal: 10, borderRadius: 13, alignSelf: 'flex-start', justifyContent: 'center' },
  kategoriMetin: { fontFamily: yazi.ekstra, fontSize: 13 },
  metin: { fontFamily: yazi.normal, fontSize: 14, color: yCalisma.metin },
});
