import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Ellipse, Path } from 'react-native-svg';

import { yRenk } from '@/components/yonetim/tema';
import { adaAdresi, adaIli } from '@/features/ada/adres';
import { adaDosyasiHatasi, adaTaslakYukle, adaYayinla, ilAdasiAnahtari, useAdaMetni, useIlAdasi } from '@/features/yonetim/adaSorgulari';
import { ty } from '@/features/yonetim/metin';
import { yazi } from '@/theme';

import { AdaDosyaSec } from './AdaDosyaSec';
import { IlAdaSayfasi } from './IlAdaSayfasi';
import { IlDugme, Rozet, yCalisma, type RozetRengi } from './IlCalismaOrtak';

type Props = { ilAdi: string; slug: string };

/** Kanvas `BO_v53_3B` sahne zemini (yukarıdan aşağı #2B5E6E → #1E4A58). BO yalnız web'de açılır. */
const SAHNE = { ust: '#2B5E6E', alt: '#1E4A58' } as const;
const sahneZemini = Platform.OS === 'web' ? ({ backgroundImage: `linear-gradient(180deg, ${SAHNE.ust}, ${SAHNE.alt})` } as object) : null;

/**
 * #1574 B6 (kanvas UX önerileri r56 `BO_v53_3B`, not `nBO53`: "3B ada: il başına ada sayfası, tabelalar, mevsim; şimdilik
 * elle yükleme, yavaş yavaş"). Sol: 520 px sahne (16 köşe). Adası olmayan ilde kanvastaki yer tutucu ada çizimi ve "{il} adası
 * henüz yok"; adası olan ilde (#1562, `public/ada/{il}.html`; #1574 B6b: BO'dan yüklenen `ada` kovası) sayfanın kendisi yalıtılmış iframe'de (`IlAdaSayfasi`) açılır. Sağ 360 px: Durum, Ekle ve
 * Yakında kutuları (14 köşe, 14/16 boşluk). Ada yalnız kendi içeriğimizi gösterir; Google verisi yok, ağ isteği yok.
 */
export function IlAda({ ilAdi, slug }: Props) {
  const qc = useQueryClient();
  // #1574 B6b: BO'dan yüklenen sayfa (`ada` kovası). Taslak varsa önizleme taslağı, yoksa yayındakini gösterir.
  const kayit = useIlAdasi(slug).data ?? null;
  const onizlemeYol = kayit?.taslak_yol ?? kayit?.yayin_yol ?? null;
  const metin = useAdaMetni(onizlemeYol);
  // #1562: repodaki sayfa (`public/ada/{il}.html`); BO web'de göreli yol (aynı yayın). Kovadaki yayın onun yerine geçer.
  const statik = adaIli(slug);
  const adres = statik ? adaAdresi(statik, true) : null;
  const [isleniyor, setIsleniyor] = useState<'yukle' | 'yayinla' | null>(null);
  const [hata, setHata] = useState<string | null>(null);

  const sayfaVar = !!onizlemeYol || !!statik;
  // Uygulama bugün yalnız repodaki listeyi (`ADALAR`) açıyor; kovadan okuma Geliştirici 1'in işi (#1599). O gelince bu satır
  // `kayit.yayin_yol`u da sayacak. O zamana kadar kovada yayında olan ada "Uygulamada: Kapalı" görünür.
  const uygulamada = !!statik;
  const sayfaRozeti: { metin: string; renk: RozetRengi } = kayit?.taslak_yol
    ? { metin: ty('ilCalisma.ada.taslak'), renk: 'turuncu' }
    : kayit?.yayin_yol
      ? { metin: ty('ilCalisma.ada.yayinda'), renk: 'yesil' }
      : { metin: ty(statik ? 'ilCalisma.ada.var' : 'ilCalisma.ada.yok'), renk: statik ? 'yesil' : 'gri' };
  const satirlar: { anahtar: 'sayfa' | 'tabela' | 'mevsim' | 'uygulama'; metin: string; renk: RozetRengi }[] = [
    { anahtar: 'sayfa', ...sayfaRozeti },
    { anahtar: 'tabela', metin: ty(sayfaVar ? 'ilCalisma.ada.sayfada' : 'ilCalisma.ada.yok'), renk: sayfaVar ? 'mavi' : 'gri' },
    { anahtar: 'mevsim', metin: ty(sayfaVar ? 'ilCalisma.ada.sayfada' : 'ilCalisma.ada.yok'), renk: sayfaVar ? 'mavi' : 'gri' },
    { anahtar: 'uygulama', metin: ty(uygulamada ? 'ilCalisma.ada.acik' : 'ilCalisma.ada.kapali'), renk: uygulamada ? 'yesil' : 'gri' },
  ];
  const baslik = ty('ilCalisma.ada.sayfaBasligi', { il: ilAdi });

  async function yukle(d: { ad: string; boyut: number; veri: Blob }) {
    if (isleniyor) return;
    const kural = adaDosyasiHatasi(d.ad, d.boyut);
    if (kural) {
      setHata(ty(`ilCalisma.ada.dosyaHatasi.${kural}`));
      return;
    }
    setHata(null);
    setIsleniyor('yukle');
    try {
      await adaTaslakYukle(slug, d.veri, d.boyut);
    } catch {
      setHata(ty('ilCalisma.ada.yuklenemedi'));
    } finally {
      await qc.invalidateQueries({ queryKey: ilAdasiAnahtari(slug) });
      setIsleniyor(null);
    }
  }

  async function yayinla() {
    if (isleniyor) return;
    if (Platform.OS === 'web' && !window.confirm(ty('ilCalisma.ada.yayinlaOnay', { il: ilAdi }))) return;
    setHata(null);
    setIsleniyor('yayinla');
    try {
      await adaYayinla(slug);
    } catch {
      setHata(ty('ilCalisma.ada.yayinlanamadi'));
    } finally {
      await qc.invalidateQueries({ queryKey: ilAdasiAnahtari(slug) });
      setIsleniyor(null);
    }
  }

  return (
    <View style={s.izgara}>
      <View style={[s.sahne, sahneZemini]} testID="il-ada-sahne">
        {onizlemeYol ? (
          metin.data !== undefined ? (
            <IlAdaSayfasi html={metin.data} baslik={baslik} zemin={SAHNE.alt} />
          ) : metin.isError ? (
            <Text style={s.sahneAlt}>{ty('ilCalisma.ada.onizlemeYok')}</Text>
          ) : (
            <ActivityIndicator color="#FFFFFF" accessibilityLabel={ty('ilCalisma.ada.onizlemeYukleniyor')} />
          )
        ) : statik && adres ? (
          <IlAdaSayfasi adres={adres} baslik={baslik} zemin={SAHNE.alt} />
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
          <View style={s.dugmeler}>
            <AdaDosyaSec
              baslik={ty('ilCalisma.ada.yukle')}
              yukleniyor={isleniyor === 'yukle'}
              devreDisi={isleniyor === 'yayinla'}
              onSec={yukle}
            />
            {kayit?.taslak_yol ? (
              <IlDugme
                baslik={ty('ilCalisma.ada.yayinla')}
                buyuk
                yukleniyor={isleniyor === 'yayinla'}
                devreDisi={isleniyor === 'yukle'}
                onPress={yayinla}
              />
            ) : null}
          </View>
          {kayit?.taslak_yol ? <Text style={s.not}>{ty('ilCalisma.ada.taslakNot')}</Text> : null}
          {hata ? (
            <Text style={s.hata} accessibilityRole="alert">
              {hata}
            </Text>
          ) : null}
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
  dugmeler: { gap: 8 },
  hata: { fontFamily: yazi.kalin, fontSize: 13, color: yRenk.hata, marginTop: 8 },
  not: { fontFamily: yazi.normal, fontSize: 12, color: yCalisma.ikincil, marginTop: 8 },
});
