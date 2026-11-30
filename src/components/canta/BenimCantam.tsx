// #800 KK6 (UX önerileri kanvası `Canta_v20_Benim`): Benim çantam — "Çanta" ve "Gezi · türler", "Benim çantam / Ortak" seçici
// (Parça 2), ilerleme "N/M çantada" ve çubuk, en üstte "Üstlendiğin ortak eşyalar" (KK9; işaret ortak listedekiyle aynı), sonra
// kategori grupları (x/y) ve onay daireleri (işaretli madde üstü çizili). Kaydırınca "Bu geziden çıkar"; uzun basınca "Başkasına
// ver" (KK9). Altta "+ Eşya ekle". Başlık menüsünde "Listelerimden doldur" (⋯ düğmesi kanvasta yok: tasarım bekliyor).
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { KaydirilirSatir } from '@/components/listem/KaydirilirSatir';
import { ilerleme, kategoriGruplari, type CantaMaddesi, type OzelKategori } from '@/features/canta/canta';
import { t } from '@/i18n';
import { cantaV20, renk, yazi } from '@/theme';

import { AltAlan, CantaBasligi, cantaStil, GrupBasligi, IlerlemeCubugu, OnayDairesi, TuruncuDugme } from './CantaParcalari';

type Props = {
  geziAdi: string;
  turler: string[];
  maddeler: CantaMaddesi[];
  /** KK9: getireni ben olan ortak maddeler ("Üstlendiğin ortak eşyalar"). */
  ustlendiklerim?: CantaMaddesi[];
  ozelKategoriler: OzelKategori[];
  /** Başlığın altındaki "Benim çantam / Ortak" seçici. */
  secici?: ReactNode;
  hata?: string | null;
  onGeri: () => void;
  onMenu: () => void;
  onIsaretle: (m: CantaMaddesi) => void;
  onCikar: (m: CantaMaddesi) => void;
  /** KK9: uzun bas → "Başkasına ver". */
  onVer?: (m: CantaMaddesi) => void;
  onEsyaEkle: () => void;
};

export function BenimCantam({ geziAdi, turler, maddeler, ustlendiklerim = [], ozelKategoriler, secici, hata, onGeri, onMenu, onIsaretle, onCikar, onVer, onEsyaEkle }: Props) {
  const ilk = ilerleme([...ustlendiklerim, ...maddeler]);
  const gruplar = kategoriGruplari(maddeler, ozelKategoriler);
  const satir = (m: CantaMaddesi) => (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: m.cantada }}
      accessibilityLabel={m.ad}
      accessibilityHint={onVer ? t('canta.benim.satirIpucu') : undefined}
      onPress={() => onIsaretle(m)}
      onLongPress={onVer ? () => onVer(m) : undefined}
      // Ekran okuyucuda uzun basma yerine "Başkasına ver" eylemi.
      accessibilityActions={onVer ? [{ name: 'longpress', label: t('canta.ver.baslik') }] : undefined}
      onAccessibilityAction={(e) => {
        if (onVer && e.nativeEvent.actionName === 'longpress') onVer(m);
      }}
      style={s.satir}>
      <OnayDairesi isaretli={m.cantada} />
      <Text style={[s.ad, m.cantada && s.adCantada]}>{m.ad}</Text>
    </Pressable>
  );
  return (
    <View style={cantaStil.ekran}>
      <CantaBasligi geziAdi={geziAdi} turler={turler} onGeri={onGeri} onMenu={onMenu} />
      {secici}

      <ScrollView contentContainerStyle={{ paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
        <IlerlemeCubugu metin={t('canta.benim.ilerleme', { n: ilk.cantada, m: ilk.toplam })} cantada={ilk.cantada} toplam={ilk.toplam} oran={ilk.oran} />

        {ustlendiklerim.length > 0 ? (
          <View>
            <GrupBasligi
              baslik={t('canta.benim.ustlendiklerin')}
              sayi={t('canta.benim.grupSayi', { n: ustlendiklerim.filter((m) => m.cantada).length, m: ustlendiklerim.length })}
            />
            {/* Ortak madde buradan silinmez (ortak listeden silinir); kaydırma yok. */}
            {ustlendiklerim.map((m) => (
              <View key={m.id}>{satir(m)}</View>
            ))}
          </View>
        ) : null}

        {gruplar.map((g) => (
          <View key={g.anahtar}>
            <GrupBasligi baslik={g.baslik} sayi={t('canta.benim.grupSayi', { n: g.ogeler.filter((m) => m.cantada).length, m: g.ogeler.length })} />
            {g.ogeler.map((m) => (
              <KaydirilirSatir key={m.id} etiket={m.ad} metin={t('canta.benim.cikar')} genislik={104} kose={0} onCikar={() => onCikar(m)}>
                {satir(m)}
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
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi, backgroundColor: renk.zemin },
  ad: { flex: 1, fontFamily: yazi.normal, fontSize: 16, color: renk.metin },
  adCantada: { textDecorationLine: 'line-through', color: cantaV20.ikincil },
  hata: { paddingTop: 12, paddingHorizontal: 16, fontFamily: yazi.yari, fontSize: 13, color: renk.uyari },
});
