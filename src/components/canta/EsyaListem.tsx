// #800 KK3 (UX önerileri kanvası `Canta_v20_Listem`): Profil › Eşya listem — başlık ve "N eşya", süzgeç hapları (Tümü, Her gezi,
// sonra kullanılan etiketler), kategori grupları (sayılı), satırda etiketler ya da "Her gezi". Satıra dokun = düzenle (Eşya ekle
// sayfası, "Sil" ile); kaydırınca sil. Altta "+ Eşya ekle". KK2: liste ilk açılışta boşsa başlangıç listesi yüklenir (useEsyalar).
// #806 KK+T5 (kanvas r38 `Canta_v20_Duzenle` 2): silme onaysız; satır hemen düşer, alttaki bantta "{ad} silindi" + "Geri al" 5 sn.
// Silme bant kapanınca yazılır (Listem'deki mekan çıkarma gibi, #387: `useGeriAlinabilirIslem`); Geri al basılırsa hiçbir şey
// silinmez. Silinemezse bantta "Kaydedilemedi" + "Tekrar dene" (KK+T4).
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KaydirilirSatir } from '@/components/listem/KaydirilirSatir';
import { etiketAdi, ETIKETLER, kategoriGruplari, suz, suzgecAdi, suzgecler, type Esya, type Suzgec } from '@/features/canta/canta';
import { useEsyaKaydet, useEsyalar, useEsyaSil, useKategoriEkle, useOzelKategoriler } from '@/features/canta/sorgular';
import { useGeriAlinabilirIslem } from '@/features/mekanlar/geriAlinabilirSil';
import { t } from '@/i18n';
import { cantaV20, renk, yazi } from '@/theme';

import { AltAlan, CantaBandi, cantaStil, EtiketHapi, GeriDugmesi, GrupBasligi, Hap, TuruncuDugme, useBantBoslugu } from './CantaParcalari';
import { EsyaSayfasi, type EsyaKaydi } from './EsyaSayfasi';

/**
 * #869 KK1: `gomulu` iken Profil › Çantam sekmesinin gövdesi (başlık, geri oku ve "N eşya" yok; sayı sekmede). Tablo
 * görünümü Parça 2'de (KK4–KK6).
 */
export function EsyaListem({ gomulu = false }: { gomulu?: boolean } = {}) {
  const kenar = useSafeAreaInsets();
  const esyalar = useEsyalar();
  const ozel = useOzelKategoriler();
  const kaydet = useEsyaKaydet();
  const sil = useEsyaSil();
  const kategoriEkle = useKategoriEkle();
  const [secilen, setSecilen] = useState<Suzgec>('tumu');
  // Sayfa her açılışta yeniden kurulur (`n`): düzenlenen eşyanın değerleriyle ya da boş.
  const [sayfa, setSayfa] = useState<{ esya: Esya | null; n: number } | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  // Silinemeyen eşya: bantta "Tekrar dene".
  const [silHatasi, setSilHatasi] = useState<{ esya: Esya; olay: number } | null>(null);
  const silMutate = sil.mutate;
  const kesinSil = (e: Esya) =>
    silMutate(e.id, {
      onError: () => setSilHatasi({ esya: e, olay: Date.now() }),
    });
  const { bekleyen, baslat, geriAl } = useGeriAlinabilirIslem<{ metin: string; esya: Esya }>('esya-listem', (b) => kesinSil(b.esya));
  // Bant açıkken (ve silme yazılırken) satır listede görünmez.
  const gizli = bekleyen?.esya.id ?? (sil.isPending ? sil.variables : undefined);

  const liste = (esyalar.data ?? []).filter((e) => e.id !== gizli);
  const ozelListe = ozel.data ?? [];
  const haplar = suzgecler(liste);
  // Süzülen etiket listeden kalktıysa Tümü.
  const suzgec = haplar.includes(secilen) ? secilen : 'tumu';
  const gruplar = kategoriGruplari(suz(liste, suzgec), ozelListe);

  const ac = (esya: Esya | null) => {
    setHata(null);
    setSayfa((x) => ({ esya, n: (x?.n ?? 0) + 1 }));
  };
  const kapat = () => setSayfa(null);
  const kaydi = (k: EsyaKaydi) => {
    const kategori = k.kategori ? { kategori: k.kategori, kategori_id: null } : { kategori: null, kategori_id: k.kategori_id! };
    kaydet.mutate(
      { id: sayfa?.esya?.id ?? null, ad: k.ad, etiketler: k.etiketler, ...kategori },
      { onSuccess: () => setSayfa(null), onError: () => setHata(t('canta.esya.kaydedilemedi')) },
    );
  };
  const esyaSil = (esya: Esya) => {
    setSilHatasi(null);
    baslat({ metin: t('canta.bant.silindi', { ad: esya.ad }), esya });
  };
  const bant = bekleyen ? (
    <CantaBandi metin={bekleyen.metin} olay={bekleyen} eylem={{ metin: t('canta.bant.geriAl'), onPress: geriAl }} />
  ) : silHatasi ? (
    <CantaBandi
      metin={t('canta.bant.kaydedilemedi')}
      olay={silHatasi.olay}
      eylem={{
        metin: t('canta.bant.tekrarDene'),
        onPress: () => {
          const e = silHatasi.esya;
          setSilHatasi(null);
          kesinSil(e);
        },
      }}
    />
  ) : null;
  // #822 KK3: bant görünürken son satır bandın altında kalmasın.
  const gorunenBant = sayfa ? null : bant;
  const { altBosluk, olcum } = useBantBoslugu(gorunenBant);

  return (
    <View style={cantaStil.ekran}>
      {gomulu ? null : (
        <View style={[s.ust, { paddingTop: kenar.top + 8 }]}>
          <GeriDugmesi onPress={() => (router.canGoBack() ? router.back() : router.replace('/ayarlar'))} />
          <Text accessibilityRole="header" style={s.baslik} numberOfLines={1}>
            {t('canta.listem.baslik')}
          </Text>
          {esyalar.data && ozel.data ? <Text style={s.sayi}>{t('canta.listem.sayi', { n: liste.length })}</Text> : null}
        </View>
      )}

      {/* Özel kategorilerin adları gelmeden gruplar çizilmez (boş başlık olmasın); ikisinden biri okunamazsa aynı hata hali. */}
      {esyalar.isError || ozel.isError ? (
        <View style={s.hataKutu}>
          <Text style={cantaStil.ikincil}>{t('canta.listem.yuklenemedi')}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              if (esyalar.isError) void esyalar.refetch();
              if (ozel.isError) void ozel.refetch();
            }}
            hitSlop={10}>
            <Text style={cantaStil.baglanti}>{t('canta.listem.tekrarDene')}</Text>
          </Pressable>
        </View>
      ) : esyalar.isPending || ozel.isPending ? (
        <ActivityIndicator color={cantaV20.ikincil} style={{ paddingTop: 24 }} />
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.haplarKap} contentContainerStyle={s.haplar}>
            {haplar.map((h) => (
              <Hap key={h} metin={suzgecAdi(h)} secili={h === suzgec} onPress={() => setSecilen(h)} />
            ))}
          </ScrollView>
          <ScrollView contentContainerStyle={{ paddingBottom: altBosluk }} showsVerticalScrollIndicator={false}>
            {gruplar.map((g) => (
              <View key={g.anahtar}>
                <GrupBasligi baslik={g.baslik} sayi={String(g.ogeler.length)} />
                {g.ogeler.map((e) => (
                  <KaydirilirSatir key={e.id} etiket={e.ad} metin={t('canta.listem.sil')} kose={0} onCikar={() => esyaSil(e)}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${e.ad}, ${e.etiketler.length ? ETIKETLER.filter((x) => e.etiketler.includes(x)).map(etiketAdi).join(', ') : t('canta.herGezi')}`}
                      accessibilityHint={t('canta.esya.baslikDuzenle')}
                      onPress={() => ac(e)}
                      style={({ pressed }) => [s.satir, pressed && { backgroundColor: cantaV20.hapZemin }]}>
                      <Text style={s.ad} numberOfLines={2}>
                        {e.ad}
                      </Text>
                      <View style={s.etiketler}>
                        {e.etiketler.length === 0 ? (
                          <Text style={s.herGezi}>{t('canta.herGezi')}</Text>
                        ) : (
                          ETIKETLER.filter((x) => e.etiketler.includes(x)).map((x) => <EtiketHapi key={x} metin={etiketAdi(x)} />)
                        )}
                      </View>
                    </Pressable>
                  </KaydirilirSatir>
                ))}
              </View>
            ))}
          </ScrollView>
        </>
      )}

      <AltAlan bant={gorunenBant} olcum={olcum}>
        <TuruncuDugme metin={t('canta.esyaEkle')} arti onPress={() => ac(null)} pasif={!esyalar.data || !ozel.data} />
      </AltAlan>

      {sayfa ? (
        <EsyaSayfasi
          key={sayfa.n}
          acik
          onKapat={kapat}
          esya={sayfa.esya}
          ozelKategoriler={ozelListe}
          mod="liste"
          mesgul={kaydet.isPending}
          hata={hata}
          onKaydet={kaydi}
          onSil={
            sayfa.esya
              ? () => {
                  const e = sayfa.esya!;
                  setSayfa(null);
                  esyaSil(e);
                }
              : undefined
          }
          onKategoriEkle={(ad) => kategoriEkle.mutateAsync(ad)}
        />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  ust: { paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  baslik: { flex: 1, fontFamily: yazi.ekstra, fontSize: 24, color: renk.metin },
  sayi: { fontFamily: yazi.normal, fontSize: 14, color: cantaV20.ikincil },
  haplarKap: { flexGrow: 0 },
  haplar: { gap: 8, paddingTop: 14, paddingHorizontal: 16, paddingBottom: 2 },
  satir: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi, backgroundColor: renk.zemin },
  ad: { flexShrink: 1, fontFamily: yazi.normal, fontSize: 16, color: renk.metin },
  etiketler: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 4, flexShrink: 1 },
  herGezi: { fontFamily: yazi.normal, fontSize: 12, color: cantaV20.ikincil },
  hataKutu: { paddingTop: 16, paddingHorizontal: 16, gap: 8 },
});
