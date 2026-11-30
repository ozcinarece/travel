// #800 KK6 (UX önerileri kanvası `Canta_v20_Benim`): Benim çantam — "Çanta" ve "Gezi · türler", "Benim çantam / Ortak" seçici
// (Parça 2), ilerleme "N/M çantada" ve çubuk, en üstte "Üstlendiğin ortak eşyalar" (KK9; işaret ortak listedekiyle aynı), sonra
// kategori grupları (x/y) ve onay daireleri (işaretli madde üstü çizili). Kaydırınca "Bu geziden çıkar"; uzun basınca "Başkasına
// ver" (KK9). Altta "+ Eşya ekle". Başlıkta ⋯ (#806 KK+T1: "Listemden doldur"). Boşken (#806 KK+T3, kanvas r38
// `Canta_v20_Haller` 2) ilerleme çubuğu yok: ortada "Çantan boş", açıklama ve çerçeveli "Listemden doldur". Hata ve Geri al alttaki
// koyu bantta (`bant`, KK1 · KK+T4).
// #817 KK2 (kanvas r40 `Canta_v21_Ver` 2 · 3b): sola kaydırınca "Bu geziden çıkar"ın soluna "Ver" (92 pt Gece, 13/800 beyaz);
// uzun basma da kalır. Gezide benden başka üye yoksa (`onVer` yok) ikisi de yok.
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { KaydirilirSatir } from '@/components/listem/KaydirilirSatir';
import { ilerleme, kategoriGruplari, type CantaMaddesi, type OzelKategori } from '@/features/canta/canta';
import { t } from '@/i18n';
import { cantaV20, renk, yazi } from '@/theme';

import { AltAlan, CantaBasligi, cantaStil, CerceveliDugme, GrupBasligi, IlerlemeCubugu, OnayDairesi, TuruncuDugme, useBantBoslugu } from './CantaParcalari';

type Props = {
  geziAdi: string;
  turler: string[];
  maddeler: CantaMaddesi[];
  /** KK9: getireni ben olan ortak maddeler ("Üstlendiğin ortak eşyalar"). */
  ustlendiklerim?: CantaMaddesi[];
  ozelKategoriler: OzelKategori[];
  /** Başlığın altındaki "Benim çantam / Ortak" seçici. */
  secici?: ReactNode;
  /** Alttaki koyu bant (hata ya da Geri al; `CantaBandi`). */
  bant?: ReactNode;
  onGeri: () => void;
  onMenu: () => void;
  /** Boş haldeki "Listemden doldur". */
  onDoldur: () => void;
  onIsaretle: (m: CantaMaddesi) => void;
  onCikar: (m: CantaMaddesi) => void;
  /** KK9 · #817 KK2: kaydırınca "Ver" ve uzun bas → "Başkasına ver"; gezide başka üye yoksa verilmez. */
  onVer?: (m: CantaMaddesi) => void;
  onEsyaEkle: () => void;
};

export function BenimCantam({ geziAdi, turler, maddeler, ustlendiklerim = [], ozelKategoriler, secici, bant, onGeri, onMenu, onDoldur, onIsaretle, onCikar, onVer, onEsyaEkle }: Props) {
  const ilk = ilerleme([...ustlendiklerim, ...maddeler]);
  const bos = ilk.toplam === 0;
  const gruplar = kategoriGruplari(maddeler, ozelKategoriler);
  // #822 KK3: bant görünürken son satır bandın altında kalmasın.
  const { altBosluk, olcum } = useBantBoslugu(bant);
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

      <ScrollView contentContainerStyle={{ paddingBottom: altBosluk }} showsVerticalScrollIndicator={false}>
        {bos ? (
          <View style={s.bos}>
            <Text accessibilityRole="header" style={s.bosBaslik}>
              {t('canta.benim.bosBaslik')}
            </Text>
            <Text style={s.bosMetin}>{t('canta.benim.bosMetin')}</Text>
            <CerceveliDugme metin={t('canta.benim.listedenDoldur')} onPress={onDoldur} />
          </View>
        ) : (
          <IlerlemeCubugu metin={t('canta.benim.ilerleme', { n: ilk.cantada, m: ilk.toplam })} cantada={ilk.cantada} toplam={ilk.toplam} oran={ilk.oran} />
        )}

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
              <KaydirilirSatir
                key={m.id}
                etiket={m.ad}
                metin={t('canta.benim.cikar')}
                genislik={104}
                kose={0}
                onCikar={() => onCikar(m)}
                ek={onVer ? { metin: t('canta.ver.dugme'), zemin: renk.ana, genislik: 92, onPress: () => onVer(m) } : undefined}>
                {satir(m)}
              </KaydirilirSatir>
            ))}
          </View>
        ))}
      </ScrollView>

      <AltAlan bant={bant} olcum={olcum}>
        <TuruncuDugme metin={t('canta.esyaEkle')} arti onPress={onEsyaEkle} />
      </AltAlan>
    </View>
  );
}

const s = StyleSheet.create({
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi, backgroundColor: renk.zemin },
  ad: { flex: 1, fontFamily: yazi.normal, fontSize: 16, color: renk.metin },
  adCantada: { textDecorationLine: 'line-through', color: cantaV20.ikincil },
  // Kanvas: üst 120, yan 32, ortalı, aralık 8; başlık 20/800, açıklama 15 `#5B6178` (satır 1,4).
  bos: { paddingTop: 120, paddingHorizontal: 32, alignItems: 'center', gap: 8 },
  bosBaslik: { fontFamily: yazi.ekstra, fontSize: 20, color: renk.metin, textAlign: 'center' },
  bosMetin: { fontFamily: yazi.normal, fontSize: 15, lineHeight: 21, color: cantaV20.ikincil, textAlign: 'center' },
});
