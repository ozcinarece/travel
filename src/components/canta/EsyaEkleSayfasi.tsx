// #1614 KK4 · tek ekleme yolu (UX önerileri kanvası r58 `Bavul_v55_Ekle` · `Bavul_v55_Yeni`, not `nBavul55`): "+ Eşya ekle"
// sayfası. Bavul ekranının üstünde açılır (perde Lacivert %35, üstten 60, köşe 22, tutamaç 40 × 5); başlık "Bavuluma ekle" (Ortak
// bölümünden açıldıysa "Ortak listeye ekle") ve "Kapat".
// - Arama kutusu "Listende ara ya da yeni eşya yaz" (48, köşe 14; yazarken 2 pt Mandalina kenar).
// - Boşken: "LİSTENDEN · BU GEZİDE YOK" (profil eşya listesinden bu gezide olmayanlar; çoklu seçim, "Hepsini seç") ve "BU GEZİ İÇİN
//   ÖNERİ · KAMP, ARALIK" (gezi türü ve mevsimine uyan başlangıç eşyaları; listede yoksa).
// - Yazınca iki bölüm süzülür ("LİSTENDE"). Yazılan ad listede ve önerilerde yoksa "LİSTENDE YOK" altında tek kutu: "“X” yeni
//   eşya", kategori kendiliğinden (`kategoriTahmini`; dokununca değişir) ve "Listeme de kaydet" (varsayılan açık).
// - Alttaki düğme ne yapacağını söyler: "3 eşyayı bavuluma ekle" / "Çadır’ı bavuluma ekle". Sayfanın açıldığı bölüm hedefi belirler
//   ("Nereye?" yok): ekran `onEkle`'yi hedefe göre yazar.
// Seçim kutusu 24 pt, köşe 7; seçili Mandalina dolgu + beyaz ✓, boş 2 pt `#C9CEDA`. Satır 46, altta 1 `#E4E7EE`; ad 16/600, altında
// kategori 12,5 `#5B6178`.
import { useMemo, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { HareketliModal } from '@/components/ui/HareketliModal';
import { CekilenSayfa, modalKokuStili, SayfaKaydirici } from '@/components/ui/sayfaCekme';
import { adIceriyor, bavulOnerileri, ekleDugmesi, listedenAdaylar, oneriNedeni, type Oneri } from '@/features/canta/bavul';
import { AD_EN_COK, adAnahtari, kategoriAdi, SECICI_KATEGORILERI, trBuyuk, type Esya, type KategoriSecimi, type OzelKategori } from '@/features/canta/canta';
import { kategoriTahmini } from '@/features/canta/kategoriTahmini';
import { t } from '@/i18n';
import { bavulV55, renk, yazi } from '@/theme';

import type { BavulKipi } from './BavulParcalari';

export type YeniEsyaGirdisi = { ad: string; secim: KategoriSecimi; listemeKaydet: boolean };
export type EklenecekEsyalar = { listeden: Esya[]; oneriler: Oneri[]; yeni: YeniEsyaGirdisi | null };

type Props = {
  acik: boolean;
  kip: BavulKipi;
  onKapat: () => void;
  /** Profil eşya listem (yüklenmediyse boş). */
  esyalar: readonly Esya[];
  /** Liste henüz gelmediyse ya da okunamadıysa bölümler yerine yükleniyor / "Tekrar dene"; yazılan ad "yeni" sayılmaz. */
  esyaDurumu: 'hazir' | 'yukleniyor' | 'hata';
  onEsyaTekrar: () => void;
  ozelKategoriler: readonly OzelKategori[];
  /** Hedefte (bavulum ya da ortak liste) zaten olan adlar. */
  mevcutAdlar: readonly string[];
  turler: readonly string[];
  /** Gezinin başladığı ay (mevsim önerisi). */
  ay: number | null;
  onEkle: (e: EklenecekEsyalar) => Promise<void>;
};

const anahtarListe = (e: Esya) => `l:${e.id}`;
const anahtarOneri = (o: Oneri) => `o:${adAnahtari(o.ad)}`;

export function EsyaEkleSayfasi(p: Props) {
  const ust = useSafeAreaInsets().top;
  const { height } = useWindowDimensions();
  return (
    <HareketliModal visible={p.acik} onRequestClose={p.onKapat} perde={bavulV55.perde}>
      <GestureHandlerRootView style={modalKokuStili}>
        <KeyboardAvoidingView style={s.kok} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={s.perde}>
            <Pressable style={StyleSheet.absoluteFill} onPress={p.onKapat} accessibilityLabel={t('bavul.ekle.kapat')} />
            {/* Kanvas: sayfa ekranın üstünden 60 (güvenli alanla) başlar. */}
            <CekilenSayfa onKapat={p.onKapat} style={[s.sayfa, { height: height - Math.max(60, ust + 16) }]}>
              <Icerik {...p} />
            </CekilenSayfa>
          </View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </HareketliModal>
  );
}

function Icerik({ kip, onKapat, esyalar: gelenEsyalar, esyaDurumu, onEsyaTekrar, ozelKategoriler, mevcutAdlar, turler, ay, onEkle }: Props) {
  const alt = useSafeAreaInsets().bottom;
  // Sayfa açıkken liste açılıştaki haliyle kalır: yarıda kalan eklemede listeme yazılan yeni eşya yeniden denemede "Listende"ye
  // düşüp seçimden çıkmasın. Liste açılışta henüz gelmediyse geldiği ilk hali alınır.
  const [ilkEsyalar, setIlkEsyalar] = useState(gelenEsyalar);
  if (ilkEsyalar.length === 0 && gelenEsyalar.length > 0) setIlkEsyalar(gelenEsyalar);
  const esyalar = ilkEsyalar;
  const [sorgu, setSorgu] = useState('');
  const [odakta, setOdakta] = useState(false);
  const [secili, setSecili] = useState<ReadonlySet<string>>(new Set());
  const [listemeKaydet, setListemeKaydet] = useState(true);
  // Kullanıcının elle seçtiği kategori (ad değişince kendiliğinden tahmine döner).
  const [elleKategori, setElleKategori] = useState<{ ad: string; secim: KategoriSecimi } | null>(null);
  const [kategoriAcik, setKategoriAcik] = useState(false);
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState(false);

  const adaylar = useMemo(() => listedenAdaylar([...esyalar], mevcutAdlar), [esyalar, mevcutAdlar]);
  const oneriler = useMemo(() => bavulOnerileri(turler, ay, esyalar, mevcutAdlar), [turler, ay, esyalar, mevcutAdlar]);
  const neden = oneriNedeni(turler, ay);
  const yazili = sorgu.trim();
  const gorunenAday = adaylar.filter((e) => adIceriyor(e.ad, yazili));
  const gorunenOneri = oneriler.filter((o) => adIceriyor(o.ad, yazili));
  const ayni = (ad: string) => adAnahtari(ad) === adAnahtari(yazili);
  const listedeVar = esyalar.some((e) => ayni(e.ad)) || oneriler.some((o) => ayni(o.ad));
  const geziVar = mevcutAdlar.some(ayni);
  // "“X” yeni eşya": yazılan ad ne listede ne önerilerde ne de bu gezide.
  const hazir = esyaDurumu === 'hazir' || ilkEsyalar.length > 0;
  const yeniAd = hazir && yazili && !listedeVar && !geziVar ? yazili.slice(0, AD_EN_COK) : null;
  const tahmin = yeniAd ? kategoriTahmini(yeniAd, esyalar) : null;
  const yeniSecim: KategoriSecimi | null = yeniAd ? (elleKategori && ayni(elleKategori.ad) ? elleKategori.secim : { kategori: tahmin!, kategori_id: null }) : null;

  const seciliAday = adaylar.filter((e) => secili.has(anahtarListe(e)));
  const seciliOneri = oneriler.filter((o) => secili.has(anahtarOneri(o)));
  const eklenecekAdlar = [...seciliAday.map((e) => e.ad), ...seciliOneri.map((o) => o.ad), ...(yeniAd ? [yeniAd] : [])];
  const dugme = ekleDugmesi(kip, eklenecekAdlar);
  const hepsiSecili = adaylar.length > 0 && adaylar.every((e) => secili.has(anahtarListe(e)));

  const degistir = (k: string) =>
    setSecili((once) => {
      const yeni = new Set(once);
      if (yeni.has(k)) yeni.delete(k);
      else yeni.add(k);
      return yeni;
    });
  const hepsini = () =>
    setSecili((once) => {
      const yeni = new Set(once);
      for (const e of adaylar) {
        if (hepsiSecili) yeni.delete(anahtarListe(e));
        else yeni.add(anahtarListe(e));
      }
      return yeni;
    });
  const gonder = async () => {
    if (mesgul || eklenecekAdlar.length === 0) return;
    setMesgul(true);
    setHata(false);
    try {
      await onEkle({ listeden: seciliAday, oneriler: seciliOneri, yeni: yeniAd && yeniSecim ? { ad: yeniAd, secim: yeniSecim, listemeKaydet } : null });
      onKapat();
    } catch {
      setHata(true);
    } finally {
      setMesgul(false);
    }
  };
  const kategoriSecenekleri: { secim: KategoriSecimi; ad: string }[] = [
    ...SECICI_KATEGORILERI.map((k) => ({ secim: { kategori: k, kategori_id: null } as KategoriSecimi, ad: kategoriAdi({ kategori: k, kategori_id: null }, ozelKategoriler) })),
    // Ortak listede yalnız öntanımlı kategoriler (veritabanı kuralı); kendi kategorilerim yalnız bavuluma.
    ...(kip === 'benim' ? ozelKategoriler.map((o) => ({ secim: { kategori: null, kategori_id: o.id } as KategoriSecimi, ad: o.ad })) : []),
  ];

  return (
    <View style={s.icerik}>
      <View style={s.tutamac} />
      <View style={s.ustSatir}>
        <Text accessibilityRole="header" style={s.baslik}>
          {kip === 'ortak' ? t('bavul.ekle.baslikOrtak') : t('bavul.ekle.baslikBenim')}
        </Text>
        <Pressable accessibilityRole="button" onPress={onKapat} hitSlop={12}>
          <Text style={s.kapat}>{t('bavul.ekle.kapat')}</Text>
        </Pressable>
      </View>
      <View style={[s.ara, (odakta || yazili !== '') && s.araOdak]}>
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={bavulV55.soluk} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Circle cx={11} cy={11} r={6} />
          <Path d="M20 20l-4.5-4.5" />
        </Svg>
        <TextInput
          accessibilityLabel={t('bavul.ekle.ara')}
          placeholder={t('bavul.ekle.ara')}
          placeholderTextColor={bavulV55.soluk}
          value={sorgu}
          onChangeText={(x) => {
            setSorgu(x);
            setHata(false);
          }}
          onFocus={() => setOdakta(true)}
          onBlur={() => setOdakta(false)}
          maxLength={AD_EN_COK}
          returnKeyType="done"
          onSubmitEditing={() => void gonder()}
          style={s.araMetin}
          testID="bavul-ekle-ara"
        />
      </View>

      <SayfaKaydirici keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        {!hazir ? (
          esyaDurumu === 'hata' ? (
            <View style={s.durum}>
              <Text style={s.not}>{t('bavul.ekle.listeOkunamadi')}</Text>
              <Pressable accessibilityRole="button" onPress={onEsyaTekrar} hitSlop={8} style={s.tekrar}>
                <Text style={s.hepsiMetin}>{t('canta.bant.tekrarDene')}</Text>
              </Pressable>
            </View>
          ) : (
            <ActivityIndicator style={s.durum} color={renk.ana} accessibilityLabel={t('bavul.ekle.yukleniyor')} />
          )
        ) : null}
        {gorunenAday.length > 0 ? (
          <>
            <View style={s.bolum}>
              <Text accessibilityRole="header" style={s.bolumBaslik}>
                {trBuyuk(yazili ? t('bavul.ekle.listende') : t('bavul.ekle.listenden'))}
              </Text>
              {!yazili && adaylar.length > 1 ? (
                <Pressable accessibilityRole="button" onPress={hepsini} hitSlop={12} style={s.hepsi}>
                  <Text style={s.hepsiMetin}>{hepsiSecili ? t('bavul.ekle.secimiKaldir') : t('bavul.ekle.hepsiniSec')}</Text>
                </Pressable>
              ) : null}
            </View>
            {gorunenAday.map((e) => (
              <SecimSatiri key={e.id} ad={e.ad} alt={kategoriAdi(e, ozelKategoriler)} secili={secili.has(anahtarListe(e))} onPress={() => degistir(anahtarListe(e))} />
            ))}
          </>
        ) : !yazili && esyalar.length > 0 && adaylar.length === 0 ? (
          <Text style={s.not}>{t('bavul.ekle.hepsiBurada')}</Text>
        ) : null}

        {gorunenOneri.length > 0 ? (
          <>
            <View style={s.bolum}>
              <Text accessibilityRole="header" style={s.bolumBaslik}>
                {trBuyuk(neden ? t('bavul.ekle.oneriNeden', { neden }) : t('bavul.ekle.oneri'))}
              </Text>
            </View>
            {gorunenOneri.map((o, i) => {
              const kategori = kategoriAdi({ kategori: o.kategori, kategori_id: null }, ozelKategoriler);
              // Kanvas: ilk öneride uzun not ("eklersen listene de girer"); ortak listeye eklenen öneri listeme girmez.
              const alt = kip === 'benim' && i === 0 ? t('bavul.ekle.oneriAltIlk', { kategori }) : t('bavul.ekle.oneriAlt', { kategori });
              return <SecimSatiri key={o.ad} ad={o.ad} alt={alt} secili={secili.has(anahtarOneri(o))} onPress={() => degistir(anahtarOneri(o))} />;
            })}
          </>
        ) : null}

        {yazili && geziVar ? <Text style={s.not}>{t('bavul.ekle.zatenVar', { ad: yazili })}</Text> : null}

        {yeniAd && yeniSecim ? (
          <>
            <View style={s.bolum}>
              <Text accessibilityRole="header" style={s.bolumBaslik}>
                {trBuyuk(t('bavul.ekle.listendeYok'))}
              </Text>
            </View>
            <View style={s.yeni} testID="bavul-ekle-yeni">
              <View style={s.yeniUst}>
                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={renk.vurgu} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="M12 5v14M5 12h14" />
                </Svg>
                <Text style={s.yeniAd} numberOfLines={2}>
                  {t('bavul.ekle.yeni', { ad: yeniAd })}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('bavul.ekle.kategori', { kategori: kategoriAdi(yeniSecim, ozelKategoriler) })}
                  accessibilityHint={t('bavul.ekle.kategoriSec')}
                  accessibilityState={{ expanded: kategoriAcik }}
                  onPress={() => setKategoriAcik((x) => !x)}
                  hitSlop={8}
                  style={s.kategoriHapi}>
                  <Text style={s.kategoriMetin} numberOfLines={1}>
                    {kategoriAdi(yeniSecim, ozelKategoriler)}
                  </Text>
                  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={renk.ana} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
                    <Path d={kategoriAcik ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} />
                  </Svg>
                </Pressable>
              </View>
              {kategoriAcik ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.kategoriler}>
                  {kategoriSecenekleri.map((k) => {
                    const bu = k.secim.kategori === yeniSecim.kategori && k.secim.kategori_id === yeniSecim.kategori_id;
                    return (
                      <Pressable
                        key={k.secim.kategori ?? k.secim.kategori_id}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: bu }}
                        onPress={() => {
                          setElleKategori({ ad: yeniAd, secim: k.secim });
                          setKategoriAcik(false);
                        }}
                        style={[s.kategoriHapi, bu && s.kategoriHapiSecili]}>
                        <Text style={[s.kategoriMetin, bu && { color: renk.zemin }]}>{k.ad}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : null}
              <View style={s.kaydetSatiri}>
                <Switch
                  accessibilityLabel={t('bavul.ekle.listemeKaydet')}
                  value={listemeKaydet}
                  onValueChange={setListemeKaydet}
                  trackColor={{ true: renk.ana, false: bavulV55.bosKenar }}
                  thumbColor={renk.zemin}
                  ios_backgroundColor={bavulV55.bosKenar}
                />
                <Text style={s.kaydetMetin}>{t('bavul.ekle.listemeKaydet')}</Text>
              </View>
            </View>
          </>
        ) : null}
      </SayfaKaydirici>

      <View style={[s.alt, { paddingBottom: Math.max(30, alt + 12) }]}>
        {hata ? (
          <Text style={s.hata} accessibilityLiveRegion="polite">
            {t('canta.ortak.eklenemedi')}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: eklenecekAdlar.length === 0, busy: mesgul }}
          disabled={eklenecekAdlar.length === 0 || mesgul}
          onPress={() => void gonder()}
          style={({ pressed }) => [s.dugme, eklenecekAdlar.length === 0 && { opacity: 0.4 }, pressed && { opacity: 0.85 }]}
          testID="bavul-ekle-dugme">
          {mesgul ? <ActivityIndicator color={renk.metin} /> : <Text style={s.dugmeMetin}>{dugme}</Text>}
        </Pressable>
      </View>
    </View>
  );
}

function SecimSatiri({ ad, alt, secili, onPress }: { ad: string; alt: string; secili: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: secili }} accessibilityLabel={`${ad}, ${alt}`} onPress={onPress} style={s.satir}>
      {secili ? (
        <View style={[s.kutu, s.kutuDolu]}>
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={renk.zemin} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M5 12l4 4 10-10" />
          </Svg>
        </View>
      ) : (
        <View style={[s.kutu, s.kutuBos]} />
      )}
      <View style={s.satirMetin}>
        <Text style={s.satirAd} numberOfLines={1}>
          {ad}
        </Text>
        <Text style={s.satirAlt} numberOfLines={1}>
          {alt}
        </Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  kok: { flex: 1 },
  perde: { flex: 1, justifyContent: 'flex-end' },
  sayfa: { backgroundColor: renk.zemin, borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden' },
  icerik: { flex: 1, paddingTop: 10 },
  tutamac: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: bavulV55.cizgi },
  ustSatir: { marginTop: 10, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center' },
  baslik: { flex: 1, fontFamily: yazi.ekstra, fontSize: 20, color: renk.metin },
  kapat: { fontFamily: yazi.kalin, fontSize: 15, color: renk.ana },
  ara: { marginTop: 12, marginHorizontal: 16, height: 48, borderRadius: 14, borderWidth: 1.5, borderColor: bavulV55.cizgi, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  araOdak: { borderWidth: 2, borderColor: renk.vurgu, paddingHorizontal: 13.5 },
  araMetin: { flex: 1, height: 44, fontFamily: yazi.yari, fontSize: 16, color: renk.metin, padding: 0 },
  bolum: { marginTop: 16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', minHeight: 20 },
  bolumBaslik: { flex: 1, fontFamily: yazi.ekstra, fontSize: 12, letterSpacing: 0.4, color: bavulV55.ikincil },
  hepsi: { minHeight: 32, justifyContent: 'center' },
  hepsiMetin: { fontFamily: yazi.kalin, fontSize: 13, color: renk.ana },
  satir: { marginHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: bavulV55.cizgi },
  satirMetin: { flex: 1 },
  satirAd: { fontFamily: yazi.yari, fontSize: 16, color: renk.metin },
  satirAlt: { fontFamily: yazi.normal, fontSize: 12.5, color: bavulV55.ikincil },
  kutu: { width: 24, height: 24, borderRadius: 7, flexShrink: 0 },
  kutuDolu: { backgroundColor: renk.vurgu, alignItems: 'center', justifyContent: 'center' },
  kutuBos: { borderWidth: 2, borderColor: bavulV55.bosKenar },
  durum: { marginTop: 24, alignItems: 'center', gap: 4 },
  tekrar: { minHeight: 44, justifyContent: 'center' },
  not: { marginTop: 16, marginHorizontal: 16, fontFamily: yazi.normal, fontSize: 14, color: bavulV55.ikincil },
  yeni: { marginTop: 6, marginHorizontal: 16, borderRadius: 14, borderWidth: 2, borderColor: renk.vurgu, backgroundColor: bavulV55.yeniZemin, paddingVertical: 12, paddingHorizontal: 14, gap: 10 },
  yeniUst: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  yeniAd: { flex: 1, fontFamily: yazi.ekstra, fontSize: 16, color: renk.metin },
  kategoriHapi: { height: 28, borderRadius: 14, backgroundColor: renk.zemin, borderWidth: 1, borderColor: bavulV55.cizgi, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 },
  kategoriHapiSecili: { backgroundColor: renk.ana, borderColor: renk.ana },
  kategoriMetin: { fontFamily: yazi.kalin, fontSize: 13, color: renk.ana },
  kategoriler: { gap: 8 },
  kaydetSatiri: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  kaydetMetin: { flex: 1, fontFamily: yazi.normal, fontSize: 14, color: renk.metin },
  alt: { paddingTop: 12, paddingHorizontal: 16, backgroundColor: renk.zemin, borderTopWidth: 1, borderTopColor: bavulV55.cizgi, gap: 8 },
  hata: { fontFamily: yazi.kalin, fontSize: 13, color: bavulV55.tehlike, textAlign: 'center' },
  dugme: { height: 52, borderRadius: 26, backgroundColor: renk.vurgu, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  dugmeMetin: { fontFamily: yazi.kalin, fontSize: 16, color: renk.metin },
});
