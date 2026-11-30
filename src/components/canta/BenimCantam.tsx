// #800 KK6 (UX önerileri kanvası `Canta_v20_Benim`): Benim çantam — "Çanta" ve "Gezi · türler", ilerleme "N/M çantada" ve çubuk,
// kategori grupları (x/y) ve onay daireleri (işaretli madde üstü çizili). Kaydırınca "Bu geziden çıkar". Altta "+ Eşya ekle".
// Başlık menüsünde "Listelerimden doldur" (⋯ düğmesi kanvasta yok: tasarım bekliyor).
// Parça 2: "Benim çantam / Ortak" seçici ve "Üstlendiğin ortak eşyalar" grubu ortak liste ile gelir.
import { ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KaydirilirSatir } from '@/components/listem/KaydirilirSatir';
import { cantaAltSatiri, ilerleme, kategoriGruplari, type CantaMaddesi, type OzelKategori } from '@/features/canta/canta';
import { t } from '@/i18n';
import { cantaV20, renk, yazi } from '@/theme';

import { AltAlan, cantaStil, GeriDugmesi, GrupBasligi, MenuDugmesi, OnayDairesi, TuruncuDugme } from './CantaParcalari';

type Props = {
  geziAdi: string;
  turler: string[];
  maddeler: CantaMaddesi[];
  ozelKategoriler: OzelKategori[];
  hata?: string | null;
  onGeri: () => void;
  onMenu: () => void;
  onIsaretle: (m: CantaMaddesi) => void;
  onCikar: (m: CantaMaddesi) => void;
  onEsyaEkle: () => void;
};

export function BenimCantam({ geziAdi, turler, maddeler, ozelKategoriler, hata, onGeri, onMenu, onIsaretle, onCikar, onEsyaEkle }: Props) {
  const kenar = useSafeAreaInsets();
  const ilk = ilerleme(maddeler);
  const gruplar = kategoriGruplari(maddeler, ozelKategoriler);
  return (
    <View style={cantaStil.ekran}>
      <View style={[s.ust, { paddingTop: kenar.top + 8 }]}>
        <GeriDugmesi onPress={onGeri} />
        <View style={s.baslikKutu}>
          <Text accessibilityRole="header" style={s.baslik}>
            {t('canta.benim.baslik')}
          </Text>
          <Text style={s.alt} numberOfLines={1}>
            {cantaAltSatiri(geziAdi, turler)}
          </Text>
        </View>
        <MenuDugmesi etiket={t('canta.benim.menu')} onPress={onMenu} />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
        <View style={s.ilerleme}>
          <Text style={s.ilerlemeMetin}>{t('canta.benim.ilerleme', { n: ilk.cantada, m: ilk.toplam })}</Text>
          <View
            style={s.cubuk}
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: Math.max(ilk.toplam, 1), now: ilk.cantada }}
            accessibilityLabel={t('canta.benim.ilerleme', { n: ilk.cantada, m: ilk.toplam })}>
            <View style={[s.dolu, { width: `${Math.round(ilk.oran * 100)}%` }]} />
          </View>
        </View>

        {gruplar.map((g) => (
          <View key={g.anahtar}>
            <GrupBasligi baslik={g.baslik} sayi={t('canta.benim.grupSayi', { n: g.ogeler.filter((m) => m.cantada).length, m: g.ogeler.length })} />
            {g.ogeler.map((m) => (
              <KaydirilirSatir key={m.id} etiket={m.ad} metin={t('canta.benim.cikar')} genislik={104} kose={0} onCikar={() => onCikar(m)}>
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: m.cantada }} accessibilityLabel={m.ad} onPress={() => onIsaretle(m)} style={s.satir}>
                  <OnayDairesi isaretli={m.cantada} />
                  <Text style={[s.ad, m.cantada && s.adCantada]}>{m.ad}</Text>
                </Pressable>
              </KaydirilirSatir>
            ))}
          </View>
        ))}
        {hata ? <Text style={s.hata}>{hata}</Text> : null}
      </ScrollView>

      <AltAlan>
        <TuruncuDugme metin={t('canta.esyaEkle')} arti onPress={onEsyaEkle} />
      </AltAlan>
    </View>
  );
}

const s = StyleSheet.create({
  ust: { paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  baslikKutu: { flex: 1 },
  baslik: { fontFamily: yazi.ekstra, fontSize: 22, color: renk.metin },
  alt: { fontFamily: yazi.normal, fontSize: 13, color: cantaV20.ikincil },
  ilerleme: { paddingTop: 14, paddingHorizontal: 16, paddingBottom: 4 },
  ilerlemeMetin: { fontFamily: yazi.kalin, fontSize: 14, color: renk.metin },
  cubuk: { marginTop: 8, height: 6, borderRadius: 3, backgroundColor: cantaV20.hapZemin, overflow: 'hidden' },
  dolu: { height: 6, borderRadius: 3, backgroundColor: renk.ana },
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi, backgroundColor: renk.zemin },
  ad: { flex: 1, fontFamily: yazi.normal, fontSize: 16, color: renk.metin },
  adCantada: { textDecorationLine: 'line-through', color: cantaV20.ikincil },
  hata: { paddingTop: 12, paddingHorizontal: 16, fontFamily: yazi.yari, fontSize: 13, color: renk.uyari },
});
