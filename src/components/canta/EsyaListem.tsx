// #800 KK3 (UX önerileri kanvası `Canta_v20_Listem`): Profil › Eşya listem. KK2: liste ilk açılışta boşsa başlangıç listesi
// yüklenir (useEsyalar). Satıra dokun = düzenle (Eşya ekle sayfası, "Sil" ile); kaydırınca sil.
// #806 KK+T5 (kanvas r38 `Canta_v20_Duzenle` 2): silme onaysız; satır hemen düşer, alttaki bantta "{ad} silindi" + "Geri al" 5 sn.
// Silme bant kapanınca yazılır (Listem'deki mekan çıkarma gibi, #387: `useGeriAlinabilirIslem`); Geri al basılırsa hiçbir şey
// silinmez. Silinemezse bantta "Kaydedilemedi" + "Tekrar dene" (KK+T4).
// #869 KK4–KK5 (kanvas r39 `Profil_v28_Cantam`, not `nProf28`; not görselin önüne geçer): tablo — Eşya · Kategori · Gezi türü
// sütunları, sık satırlar (≈36 pt), sayılı haplar (Tümü, Her gezi, sonra kullanılan etiketler). Üstte "Yeni eşya yaz…" kutusu ve
// turuncu "Ekle"; kategori addan tahmin edilir (bulunamazsa "Diğer"), gezi türü varsayılan "Her gezi"; kutunun altındaki iki
// seçici (Kategori tek, Gezi türü çoklu) yalnız değiştirmek içindir. Ekleyince kutu boşalır, odak kalır; eklenen satır en üstte.
// Eşya adları loglara yazılmaz; Google ya da AI isteği yok.
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KaydirilirSatir } from '@/components/listem/KaydirilirSatir';
import { SecimMenusu, v7pCekmece } from '@/components/program/SecimMenusu';
import { Ikon } from '@/components/ui/Ikon';
import { CekilenSayfa, modalKokuStili } from '@/components/ui/sayfaCekme';
import {
  AD_EN_COK,
  ETIKETLER,
  etiketAdi,
  hapMetni,
  kategoriAdi,
  SECICI_KATEGORILERI,
  suz,
  suzgecler,
  tabloSirasi,
  trBuyuk,
  turDegistir,
  turMetni,
  type Esya,
  type Etiket,
  type KategoriSecimi,
  type Suzgec,
} from '@/features/canta/canta';
import { kategoriTahmini } from '@/features/canta/kategoriTahmini';
import { useEsyaKaydet, useEsyalar, useEsyaSil, useKategoriEkle, useOzelKategoriler } from '@/features/canta/sorgular';
import { useGeriAlinabilirIslem } from '@/features/mekanlar/geriAlinabilirSil';
import { t } from '@/i18n';
import { useOlayDuyurusu } from '@/lib/duyuru';
import { cantaV20, minDokunma, renk, yazi } from '@/theme';

import { CantaBandi, cantaStil, GeriDugmesi, Hap, KareOnay } from './CantaParcalari';
import { EsyaSayfasi, type EsyaKaydi } from './EsyaSayfasi';

/**
 * #869 KK1: `gomulu` iken Profil › Çantam sekmesinin gövdesi (başlık, geri oku ve "N eşya" yok; sayı sekmede). Tek başına
 * (`/esya-listem`, çantanın "Listemden doldur"undan) başlık ve geri okuyla.
 */
export function EsyaListem({ gomulu = false }: { gomulu?: boolean } = {}) {
  const kenar = useSafeAreaInsets();
  const esyalar = useEsyalar();
  const ozel = useOzelKategoriler();
  const kaydet = useEsyaKaydet();
  const ekle = useEsyaKaydet();
  const sil = useEsyaSil();
  const kategoriEkle = useKategoriEkle();
  const [secilen, setSecilen] = useState<Suzgec>('tumu');
  // Düzenleme sayfası her açılışta yeniden kurulur (`n`).
  const [sayfa, setSayfa] = useState<{ esya: Esya; n: number } | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  // Silinemeyen eşya: bantta "Tekrar dene".
  const [silHatasi, setSilHatasi] = useState<{ esya: Esya; olay: number } | null>(null);
  // KK5: eklenemedi bandı ve bu oturumda eklenenler (tabloda en üstte).
  const [eklemeHatasi, setEklemeHatasi] = useState<number | null>(null);
  const [yeniler, setYeniler] = useState<string[]>([]);
  const [eklenen, setEklenen] = useState<{ ad: string; olay: number } | null>(null);
  useOlayDuyurusu(eklenen ? t('canta.listem.eklendi', { ad: eklenen.ad }) : null, eklenen?.olay);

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
  const satirlar = tabloSirasi(suz(liste, suzgec), yeniler);

  const kapat = () => setSayfa(null);
  const kaydi = (k: EsyaKaydi) => {
    if (!sayfa) return;
    const kategori = k.kategori ? { kategori: k.kategori, kategori_id: null } : { kategori: null, kategori_id: k.kategori_id! };
    kaydet.mutate({ id: sayfa.esya.id, ad: k.ad, etiketler: k.etiketler, ...kategori }, { onSuccess: () => setSayfa(null), onError: () => setHata(t('canta.esya.kaydedilemedi')) });
  };
  const esyaSil = (esya: Esya) => {
    setSilHatasi(null);
    baslat({ metin: t('canta.bant.silindi', { ad: esya.ad }), esya });
  };
  const yeniEkle = (y: { ad: string; secim: KategoriSecimi; etiketler: Etiket[] }, bitti: () => void) => {
    setEklemeHatasi(null);
    ekle.mutate(
      { id: null, ad: y.ad, etiketler: y.etiketler, ...y.secim },
      {
        onSuccess: (e) => {
          setYeniler((x) => [...x, e.id]);
          setEklenen({ ad: e.ad, olay: Date.now() });
          bitti();
        },
        onError: () => setEklemeHatasi(Date.now()),
      },
    );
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
  ) : eklemeHatasi ? (
    <CantaBandi metin={t('canta.listem.eklenemedi')} olay={eklemeHatasi} />
  ) : null;
  const gorunenBant = sayfa ? null : bant;
  const bantAlt = Math.max(16, kenar.bottom + 8);

  return (
    <View style={cantaStil.ekran}>
      {gomulu ? null : (
        <View style={[s.ust, { paddingTop: kenar.top + 8 }]}>
          <GeriDugmesi onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profil'))} />
          <Text accessibilityRole="header" style={s.baslik} numberOfLines={1}>
            {t('canta.listem.baslik')}
          </Text>
          {esyalar.data && ozel.data ? <Text style={s.sayi}>{t('canta.listem.sayi', { n: liste.length })}</Text> : null}
        </View>
      )}

      {/* Özel kategorilerin adları gelmeden tablo çizilmez (boş kategori olmasın); ikisinden biri okunamazsa aynı hata hali. */}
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
          <EkleKutusu esyalar={liste} ozel={ozelListe} mesgul={ekle.isPending} onEkle={yeniEkle} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.haplarKap} contentContainerStyle={s.haplar}>
            {haplar.map((h) => (
              <Hap key={h} metin={hapMetni(h, liste)} secili={h === suzgec} onPress={() => setSecilen(h)} />
            ))}
          </ScrollView>
          <View style={s.tabloBaslik} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <Text style={[s.sutunBaslik, s.sutunAd]}>{trBuyuk(t('canta.listem.sutunEsya'))}</Text>
            <Text style={[s.sutunBaslik, s.sutunKategori]}>{trBuyuk(t('canta.listem.sutunKategori'))}</Text>
            <Text style={[s.sutunBaslik, s.sutunTur]}>{trBuyuk(t('canta.listem.sutunTur'))}</Text>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: gorunenBant ? bantAlt + 72 : Math.max(24, kenar.bottom + 16) }} showsVerticalScrollIndicator={false} testID="esya-tablosu">
            {satirlar.map((e) => {
              const kategori = kategoriAdi(e, ozelListe);
              const tur = turMetni(e.etiketler);
              return (
                <KaydirilirSatir key={e.id} etiket={e.ad} metin={t('canta.listem.sil')} kose={0} onCikar={() => esyaSil(e)}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${e.ad}, ${kategori}, ${e.etiketler.length ? ETIKETLER.filter((x) => e.etiketler.includes(x)).map(etiketAdi).join(', ') : t('canta.herGezi')}`}
                    accessibilityHint={t('canta.esya.baslikDuzenle')}
                    onPress={() => {
                      setHata(null);
                      setSayfa((x) => ({ esya: e, n: (x?.n ?? 0) + 1 }));
                    }}
                    style={({ pressed }) => [s.satir, pressed && { backgroundColor: cantaV20.hapZemin }]}
                    testID={`esya-satir-${e.id}`}>
                    <Text style={[s.hucreAd, s.sutunAd]} numberOfLines={2}>
                      {e.ad}
                    </Text>
                    <Text style={[s.hucreKategori, s.sutunKategori]} numberOfLines={1}>
                      {kategori}
                    </Text>
                    <Text style={[s.hucreTur, s.sutunTur, e.etiketler.length === 0 && s.hucreHerGezi]} numberOfLines={2}>
                      {tur}
                    </Text>
                  </Pressable>
                </KaydirilirSatir>
              );
            })}
          </ScrollView>
        </>
      )}

      {gorunenBant ? (
        <View pointerEvents="box-none" style={[s.bantYeri, { bottom: bantAlt }]} testID="canta-bant-yeri">
          {gorunenBant}
        </View>
      ) : null}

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
          onSil={() => {
            const e = sayfa.esya;
            setSayfa(null);
            esyaSil(e);
          }}
          onKategoriEkle={(ad) => kategoriEkle.mutateAsync(ad)}
        />
      ) : null}
    </View>
  );
}

/**
 * KK5: "Yeni eşya yaz…" kutusu ve turuncu "Ekle"; altında Kategori (tek) ve Gezi türü (çoklu) seçicileri. Kategori elle
 * seçilmediyse addan tahmin (kutu boşken "Kategori" yazar); gezi türü varsayılan "Her gezi" ve ekledikten sonra da kalır
 * (art arda aynı türde eşya). Ekleyince kutu boşalır ve odak kutuda kalır; eklenemezse yazılan kalır.
 */
function EkleKutusu({
  esyalar,
  ozel,
  mesgul,
  onEkle,
}: {
  esyalar: Esya[];
  ozel: { id: string; ad: string }[];
  mesgul: boolean;
  onEkle: (y: { ad: string; secim: KategoriSecimi; etiketler: Etiket[] }, bitti: () => void) => void;
}) {
  const kutu = useRef<TextInput>(null);
  const [yazilan, setYazilan] = useState('');
  // Ekleme sürerken yeni bir şey yazıldıysa ekleme bitince kutu boşalmaz (son değer burada).
  const yazilanRef = useRef('');
  const yaz = (x: string) => {
    yazilanRef.current = x;
    setYazilan(x);
  };
  const [elle, setElle] = useState<KategoriSecimi | null>(null);
  const [turler, setTurler] = useState<Etiket[]>([]);
  const [kategoriAcik, setKategoriAcik] = useState(false);
  const [turAcik, setTurAcik] = useState(false);

  const ad = yazilan.trim().replace(/\s+/g, ' ');
  const secim: KategoriSecimi = elle ?? { kategori: kategoriTahmini(ad, esyalar), kategori_id: null };
  const kategoriMetni = elle || ad ? kategoriAdi(secim, ozel) : null;
  const tur = turMetni(turler);
  const pasif = !ad || mesgul;

  const gonder = () => {
    if (pasif) return;
    const gonderilen = yazilanRef.current;
    onEkle({ ad, secim, etiketler: turler }, () => {
      if (yazilanRef.current === gonderilen) {
        yaz('');
        setElle(null);
      }
      kutu.current?.focus();
    });
    kutu.current?.focus();
  };

  const kategoriSecenekleri = [
    ...SECICI_KATEGORILERI.map((k) => ({
      etiket: t(`canta.kategoriler.${k}`),
      secili: !!kategoriMetni && secim.kategori === k,
      onPress: () => setElle({ kategori: k, kategori_id: null }),
    })),
    ...ozel.map((k) => ({ etiket: k.ad, secili: !!kategoriMetni && secim.kategori_id === k.id, onPress: () => setElle({ kategori: null, kategori_id: k.id }) })),
  ];

  return (
    <View style={s.ekle} testID="esya-ekle-kutusu">
      <View style={s.ekleSatiri}>
        <TextInput
          ref={kutu}
          value={yazilan}
          // Elle seçilen kategori yazarken korunur; yalnız başarılı eklemeden sonra tahmine döner.
          onChangeText={yaz}
          maxLength={AD_EN_COK}
          placeholder={t('canta.listem.yeniYer')}
          placeholderTextColor={cantaV20.ikincil}
          accessibilityLabel={t('canta.listem.yeniYer')}
          returnKeyType="done"
          submitBehavior="submit"
          onSubmitEditing={gonder}
          style={s.kutu}
          testID="esya-yeni-ad"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={ad ? t('canta.listem.ekleEtiket', { ad }) : t('canta.listem.ekle')}
          accessibilityState={{ disabled: pasif, busy: mesgul }}
          disabled={pasif}
          onPress={gonder}
          hitSlop={{ top: 2, bottom: 2 }}
          style={({ pressed }) => [s.ekleDugme, !ad && { opacity: 0.4 }, pressed && { opacity: 0.85 }]}
          testID="esya-ekle">
          {mesgul ? <ActivityIndicator color={renk.metin} /> : <Text style={s.ekleMetin}>{t('canta.listem.ekle')}</Text>}
        </Pressable>
      </View>
      <View style={s.seciciler}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('canta.listem.kategoriSec', { kategori: kategoriMetni ?? t('canta.listem.tahminYok') })}
          onPress={() => setKategoriAcik(true)}
          hitSlop={{ top: 4, bottom: 4 }}
          style={({ pressed }) => [s.secici, pressed && { opacity: 0.8 }]}
          testID="esya-kategori-secici">
          <Text style={[s.seciciMetin, !kategoriMetni && { color: cantaV20.ikincil }]} numberOfLines={1}>
            {kategoriMetni ?? t('canta.esya.kategori')}
          </Text>
          <Ikon ad="asagi" boyut={16} renk={renk.metin} kalinlik={2.4} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('canta.listem.turSec', { tur })}
          onPress={() => setTurAcik(true)}
          hitSlop={{ top: 4, bottom: 4 }}
          style={({ pressed }) => [s.secici, pressed && { opacity: 0.8 }]}
          testID="esya-tur-secici">
          <Text style={s.seciciMetin} numberOfLines={1}>
            {tur}
          </Text>
          <Ikon ad="asagi" boyut={16} renk={renk.metin} kalinlik={2.4} />
        </Pressable>
      </View>
      <SecimMenusu acik={kategoriAcik} gorunus="v7p" baslik={t('canta.esya.kategori')} onKapat={() => setKategoriAcik(false)} secenekler={kategoriSecenekleri} />
      <TurSecici acik={turAcik} secili={turler} onDegistir={setTurler} onKapat={() => setTurAcik(false)} />
    </View>
  );
}

/**
 * KK5 Gezi türü (çoklu): alttan açılan sayfa (Plan çekmecesi görünümü, `SecimMenusu` v7p); "Her gezi" ve etiketler kare onay
 * kutulu satırlar. "Her gezi" seçimi boşaltır. Kapanınca seçim kalır.
 */
function TurSecici({ acik, secili, onDegistir, onKapat }: { acik: boolean; secili: Etiket[]; onDegistir: (x: Etiket[]) => void; onKapat: () => void }) {
  const satir = (metin: string, isaretli: boolean, onPress: () => void, testID: string) => (
    <Pressable key={testID} accessibilityRole="checkbox" accessibilityState={{ checked: isaretli }} accessibilityLabel={metin} onPress={onPress} style={({ pressed }) => [s.turSatir, pressed && { backgroundColor: renk.yuzey }]} testID={testID}>
      <KareOnay isaretli={isaretli} />
      <Text style={s.turMetin}>{metin}</Text>
    </Pressable>
  );
  return (
    <Modal visible={acik} transparent animationType="fade" onRequestClose={onKapat}>
      <GestureHandlerRootView style={modalKokuStili}>
        <View style={v7pCekmece.perde}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onKapat} accessibilityRole="button" accessibilityLabel={t('canta.listem.tamam')} />
          <CekilenSayfa onKapat={onKapat} style={v7pCekmece.kutu}>
            <View style={v7pCekmece.tutamac} />
            <Text accessibilityRole="header" style={[v7pCekmece.baslik, { paddingBottom: 6 }]}>
              {t('canta.listem.sutunTur')}
            </Text>
            {satir(t('canta.herGezi'), secili.length === 0, () => onDegistir([]), 'tur-herGezi')}
            {ETIKETLER.map((e) => satir(etiketAdi(e), secili.includes(e), () => onDegistir(turDegistir(secili, e)), `tur-${e}`))}
            <Pressable accessibilityRole="button" onPress={onKapat} style={[v7pCekmece.vazgec, { marginTop: 8 }]} testID="tur-tamam">
              <Text style={v7pCekmece.vazgecMetin}>{t('canta.listem.tamam')}</Text>
            </Pressable>
          </CekilenSayfa>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const s = StyleSheet.create({
  ust: { paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  baslik: { flex: 1, fontFamily: yazi.ekstra, fontSize: 24, color: renk.metin },
  sayi: { fontFamily: yazi.normal, fontSize: 14, color: cantaV20.ikincil },
  // Kanvas: kutu 40 pt, köşe 10, 1,5 `#C3C8D4`; "Ekle" 40 pt, köşe 10, Mandalina, Lacivert 15/700; seçiciler 36 pt, köşe 8.
  ekle: { paddingTop: 12, paddingHorizontal: 16, gap: 8 },
  ekleSatiri: { flexDirection: 'row', gap: 8 },
  kutu: { flex: 1, height: 40, borderRadius: 10, borderWidth: 1.5, borderColor: cantaV20.bosKenar, paddingHorizontal: 12, paddingVertical: 0, fontFamily: yazi.normal, fontSize: 16, color: renk.metin },
  ekleDugme: { height: 40, minWidth: 64, paddingHorizontal: 16, borderRadius: 10, backgroundColor: renk.vurgu, alignItems: 'center', justifyContent: 'center' },
  ekleMetin: { fontFamily: yazi.kalin, fontSize: 15, color: renk.metin },
  seciciler: { flexDirection: 'row', gap: 8 },
  secici: { flex: 1, minWidth: 0, height: 36, borderRadius: 8, borderWidth: 1, borderColor: cantaV20.cizgi, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  seciciMetin: { flexShrink: 1, fontFamily: yazi.yari, fontSize: 14, color: renk.metin },
  haplarKap: { flexGrow: 0 },
  haplar: { gap: 8, paddingTop: 12, paddingBottom: 12, paddingHorizontal: 16 },
  // Tablo başlığı: `#F6F7FA` bant, Türkçe büyük harf 11/800 `#5B6178`.
  tabloBaslik: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 28, paddingHorizontal: 16, backgroundColor: cantaV20.hapZemin, borderTopWidth: 1, borderBottomWidth: 1, borderColor: cantaV20.cizgi },
  sutunBaslik: { fontFamily: yazi.ekstra, fontSize: 11, letterSpacing: 0.66, color: cantaV20.ikincil },
  sutunAd: { flex: 1, minWidth: 0 },
  sutunKategori: { width: '30%' },
  sutunTur: { width: '27%', textAlign: 'right' },
  // Sık satır ≈36 pt.
  satir: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36, paddingVertical: 7, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi, backgroundColor: renk.zemin },
  hucreAd: { fontFamily: yazi.normal, fontSize: 15, color: renk.metin },
  hucreKategori: { fontFamily: yazi.normal, fontSize: 13, color: cantaV20.ikincil },
  hucreTur: { fontFamily: yazi.yari, fontSize: 12, color: renk.ana },
  hucreHerGezi: { fontFamily: yazi.normal, color: cantaV20.ikincil },
  hataKutu: { paddingTop: 16, paddingHorizontal: 16, gap: 8 },
  bantYeri: { position: 'absolute', left: 16, right: 16 },
  turSatir: { minHeight: minDokunma, flexDirection: 'row', alignItems: 'center', gap: 12 },
  turMetin: { fontFamily: yazi.yari, fontSize: 15, color: renk.metin },
});
