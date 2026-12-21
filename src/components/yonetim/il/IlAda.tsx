import { Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Ellipse, Path } from 'react-native-svg';

import { adaAdresi, adaIli } from '@/features/ada/adres';
import { ty } from '@/features/yonetim/metin';
import { yazi } from '@/theme';

import { IlAdaSayfasi } from './IlAdaSayfasi';
import { Rozet, yCalisma, type RozetRengi } from './IlCalismaOrtak';

type Props = { ilAdi: string; slug: string };

/** Kanvas `BO_v53_3B` sahne zemini (yukarıdan aşağı #2B5E6E → #1E4A58). BO yalnız web'de açılır. */
const SAHNE = { ust: '#2B5E6E', alt: '#1E4A58' } as const;
const sahneZemini = Platform.OS === 'web' ? ({ backgroundImage: `linear-gradient(180deg, ${SAHNE.ust}, ${SAHNE.alt})` } as object) : null;

/**
 * #1574 B6 (kanvas UX önerileri r56 `BO_v53_3B`, not `nBO53`: "3B ada: il başına ada sayfası, tabelalar, mevsim; şimdilik
 * elle yükleme, yavaş yavaş"). Sol: 520 px sahne (16 köşe). Adası olmayan ilde kanvastaki yer tutucu ada çizimi ve "{il} adası
 * henüz yok"; adası olan ilde (#1562, `public/ada/{il}.html`) sayfanın kendisi yalıtılmış iframe'de (`IlAdaSayfasi`) açılır. Sağ 360 px: Durum, Ekle ve
 * Yakında kutuları (14 köşe, 14/16 boşluk). Ada yalnız kendi içeriğimizi gösterir; Google verisi yok, ağ isteği yok.
 */
export function IlAda({ ilAdi, slug }: Props) {
  const il = adaIli(slug);
  // BO web'de: göreli yol (aynı yayın).
  const adres = il ? adaAdresi(il, true) : null;
  const satirlar: { anahtar: 'sayfa' | 'tabela' | 'mevsim' | 'uygulama'; metin: string; renk: RozetRengi }[] = [
    { anahtar: 'sayfa', metin: ty(il ? 'ilCalisma.ada.var' : 'ilCalisma.ada.yok'), renk: il ? 'yesil' : 'gri' },
    { anahtar: 'tabela', metin: ty(il ? 'ilCalisma.ada.sayfada' : 'ilCalisma.ada.yok'), renk: il ? 'mavi' : 'gri' },
    { anahtar: 'mevsim', metin: ty(il ? 'ilCalisma.ada.sayfada' : 'ilCalisma.ada.yok'), renk: il ? 'mavi' : 'gri' },
    { anahtar: 'uygulama', metin: ty(il ? 'ilCalisma.ada.acik' : 'ilCalisma.ada.kapali'), renk: il ? 'yesil' : 'gri' },
  ];

  return (
    <View style={s.izgara}>
      <View style={[s.sahne, sahneZemini]} testID="il-ada-sahne">
        {il && adres ? (
          <IlAdaSayfasi adres={adres} baslik={ty('ilCalisma.ada.sayfaBasligi', { il: ilAdi })} zemin={SAHNE.alt} />
        ) : (
          <>
            <Svg width={520} height={300} viewBox="0 0 520 300" accessible={false}>
              <Path d="M60 170 Q120 90 210 110 T380 95 Q470 120 470 175 Q440 220 330 225 T140 230 Q70 215 60 170Z" fill="#E9EEF2" stroke="#CBD5DC" strokeWidth={2} />
              <Path d="M60 170 Q70 215 140 230 T330 225 Q440 220 470 175 L470 200 Q440 248 330 252 T140 256 Q70 242 60 200Z" fill="#8C5E38" />
              <Ellipse cx={300} cy={165} rx={70} ry={30} fill="#8FD6DF" />
            </Svg>
            <View style={s.sahneMetin}>
              <Text style={s.sahneBaslik} accessibilityRole="header">
                {ty('ilCalisma.ada.henuzYok', { il: ilAdi })}
              </Text>
              <Text style={s.sahneAlt}>{ty('ilCalisma.ada.ornek')}</Text>
            </View>
          </>
        )}
      </View>

      <View style={s.sagSutun}>
        <View style={s.kutu} testID="il-ada-durum">
          <Text style={s.kutuBaslik}>{ty('ilCalisma.ada.durum').toLocaleUpperCase('tr-TR')}</Text>
          <View style={s.satirlar}>
            {satirlar.map((r) => (
              <View key={r.anahtar} style={s.satir}>
                <Text style={s.satirMetin}>{ty(`ilCalisma.ada.satir.${r.anahtar}`)}</Text>
                <Rozet metin={r.metin} renk={r.renk} />
              </View>
            ))}
          </View>
        </View>
        <View style={s.kutu} testID="il-ada-ekle">
          <Text style={s.kutuBaslik}>{ty('ilCalisma.ada.ekle').toLocaleUpperCase('tr-TR')}</Text>
          <Text style={s.metin}>{ty('ilCalisma.ada.elle', { slug })}</Text>
          <Text style={s.not}>{ty('ilCalisma.ada.ekleNot')}</Text>
        </View>
        <View style={s.kutu}>
          <Text style={s.kutuBaslik}>{ty('ilCalisma.ada.yakinda').toLocaleUpperCase('tr-TR')}</Text>
          <Text style={s.metin}>{ty('ilCalisma.ada.yakindaMetin')}</Text>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  izgara: { flexDirection: 'row', alignItems: 'flex-start', gap: 18 },
  sahne: {
    flex: 1,
    minWidth: 0,
    height: 520,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: SAHNE.alt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sahneMetin: { position: 'absolute', left: 20, top: 18 },
  sahneBaslik: { fontFamily: yazi.ekstra, fontSize: 20, color: '#FFFFFF' },
  sahneAlt: { fontFamily: yazi.normal, fontSize: 13, color: '#FFFFFF', opacity: 0.85, marginTop: 4 },
  sagSutun: { width: 360, flexShrink: 0, gap: 14 },
  kutu: { borderWidth: 1, borderColor: yCalisma.cizgi, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16 },
  kutuBaslik: { fontFamily: yazi.ekstra, fontSize: 13, letterSpacing: 0.4, color: yCalisma.ikincil, marginBottom: 10 },
  satirlar: { gap: 8 },
  satir: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  satirMetin: { fontFamily: yazi.normal, fontSize: 14, color: yCalisma.metin },
  metin: { fontFamily: yazi.normal, fontSize: 14, lineHeight: 21, color: yCalisma.metin },
  not: { fontFamily: yazi.normal, fontSize: 12, color: yCalisma.ikincil, marginTop: 8 },
});
