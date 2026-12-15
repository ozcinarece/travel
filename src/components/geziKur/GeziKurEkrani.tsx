// #574 Gezi oluşturma v11 (UX önerileri kanvası "Gezi oluşturma v11 · ONAYLI": `Kur_v11_Acilis`, `Kur_v11_Sehir`).
// KK2 açılış: geri oku, "Nasıl bir gezi?" (26/800), 56 pt "Hangi şehir?" kutusu (köşe 16, 2 pt #E4E7EE kenar; doluyken Gece),
// süzgeç çipleri (2 gün · 3–5 gün · Lezzet · Doğa · Kültür; 36 pt, seçili Gece), hazır geziler (Keşfet akışının sırasıyla),
// "Arkadaşlarından" rafı (#533 açık paylaşımlar) ve en altta "Kendi rotanı kur".
// #1058 (UX önerileri kanvası r50 `Kur_v39_Nereye`, not `nKur39`) şehir yazılınca tek liste (`NereyeListesi`): üstte eşleşen
// şehir ve bölgeler (ilk satır vurgulu, "Seç ›"), altında "{İL} İÇİN HAZIR GEZİLER" (kapak, ad, "N gün · M durak", "Gör ›";
// hazır gezi yoksa bölüm yok), sonra arkadaşların o şehirdeki rotaları. "{Şehir} için kendi rotanı kur" ara satırı ve Nereye'deki
// ikinci liste kalktı: şehre dokunmak sihirbazı doğrudan tarih adımında açar. Şehri değiştirmek için kutudaki ✕.
// "Bunu seç" (ya da arkadaş kartı) → çekmece (`BunuSecCekmecesi`). Google: açılışta istek yok; yazarken kendi verimizde eşleşme
// yoksa Autocomplete (cities, yurt dışı şehirler); rehberli olmayan il ya da ilçe seçilince bir Autocomplete oturumu.
// #1504 KK2c: il listesi yayındaki il (şehir satırı taslak olsa da) Google'a gitmez: kimliği `il_sehir_kimlikleri` RPC'sinden.
// #1083 (kanvas `Kur_v39_Nereye`): geri oku başlıkla aynı satırda, kutuda büyüteç (KK1); öneriler beklenirken çark (KK2); satır
// çözülürken en çok 10 sn, ✕ çözümü iptal eder (KK3); rehberli şehirler yüklenmeden satırlar pasif (KK4).
import { router } from 'expo-router';
import { type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { Buton } from '@/components/ui/Buton';
import { useArkadasPaylasimlari, type ArkadasPaylasimi } from '@/features/arkadaslar/sorgular';
import {
  AMAC_SUZGECLERI,
  arkadasRotalari,
  BOS_SUZGEC,
  durakSayisi,
  geziSuz,
  gidenArkadaslar,
  GUN_SUZGECLERI,
  sehirEslesmesi,
  type Suzgec,
} from '@/features/geziKur/geziKur';
import { COZUM_SURESI_MS, durakAdlari, nereyeEslesmeleri, oneriAdlari, satirSehirleri, zamanAsimiyla, type NereyeSatiri } from '@/features/geziKur/nereye';
import { ALT_GECIKME_MS, ALT_KAYMA, ALT_MS, kutuBaslangicFarki, KUTU_MS, yatayBaslangicFarki, type AramaGecisi } from '@/features/geziKur/gecis';
import { useKimlerle } from '@/features/geziKur/kimlerle';
import { ilKimligindenSecim, useIlKimlikleri } from '@/features/geziKur/ilKimligi';
import { sihirbazAcilisIsaretle } from '@/features/geziKur/olcum';
import { useIlYerleri } from '@/features/icerik/ilOnerileri';
import { ILLER } from '@/features/icerik/ilTablosu';
import { useKesfetAkisi, type AkisGezisi } from '@/features/icerik/kesfetAkisi';
import { hazirGeziKapagi, kapakSec, useSehirKapaklari } from '@/features/icerik/sehirKapaklari';
import { useSehirler } from '@/features/icerik/sorgular';
import { adlaSehirSecimi, sehirSecimi } from '@/features/sihirbaz/girisler';
import { ONERI_GECIKME_MS, placesHatasi, useSehirOnerileri, yeniOturumJetonu, type Oneri } from '@/features/yerler/api';
import { ilListesiYerleri } from '@/features/yerler/haritaV24';
import { detayIstegi } from '@/features/yerler/oturumKapanisi';
import { t } from '@/i18n';
import type { SehirSecimi } from '@/lib/tipler';
import { useGecikmeli } from '@/lib/useGecikmeli';
import { minDokunma, renk, yazi } from '@/theme';
import { useHareketiAzalt, zamanlama } from '@/ui/hareket';
import { klavyeIleOdak } from '@/ui/klavyeOdagi';

import { BunuSecCekmecesi, type SecilenRota } from './BunuSecCekmecesi';
import { NereyeListesi, type ListeSatiri } from './NereyeListesi';
import { ArkadasRotaKarti, kurRenk, RotaKarti, type Kapak } from './RotaKarti';

/**
 * Sihirbaza giriş. "Kendi rotanı kur" (açılış): boş. #1058 KK2 Nereye listesinde satır: rehberli şehir (`sehirId`) ya da Google'da
 * çözülmüş şehir (`secim`) → sihirbaz tarih adımından; çözülemezse yazılan ad Nereye'de aranmış (`metin`, yedek yol).
 */
export type KendiRotaGirisi = { sehirId: string } | { secim: SehirSecimi } | { metin: string } | null;

type Props = {
  /** KK1 · KK-ek2: ana sayfa aramasından ya da profilden gelen rehberli şehir (kutu dolu açılır). */
  sehirId?: string;
  /** KK1: ana sayfa metin aramasından gelen metin (kutu bu metinle dolu açılır). */
  ilkMetin?: string;
  /** KK-ek1: yol arkadaşı olarak seçili gelecek kişi. */
  arkadas?: string;
  /** `arkadas`: seçili kalan yol arkadaşı (sihirbazda da seçili gelir). */
  onKendiRota: (g: KendiRotaGirisi, arkadas?: string) => void;
  /** #870: ana sayfa kutusundan gelince açılış geçişi (kutu yukarı, altı alttan); yoksa geçiş yok. */
  gecis?: AramaGecisi | null;
};

export function GeziKurEkrani({ sehirId, ilkMetin, arkadas, onKendiRota, gecis }: Props) {
  const akis = useKesfetAkisi();
  const paylasimlar = useArkadasPaylasimlari();
  const sehirler = useSehirler();
  // #895 KK1: tek kapak kuralı (gezinin kapağı, yoksa şehrin BO kapağı; taslak şehir dahil).
  const sehirKapaklari = useSehirKapaklari();
  const [yazilan, setYazilan] = useState<string | null>(null);
  const baslangicSehri = sehirId ? sehirler.data?.find((s) => s.id === sehirId) : undefined;
  const sorgu = yazilan ?? baslangicSehri?.ad ?? ilkMetin ?? '';
  const [suzgec, setSuzgec] = useState<Suzgec>(BOS_SUZGEC);
  const [secilen, setSecilen] = useState<SecilenRota | null>(null);
  // KK6 · KK-ek1: "Kimlerle?" seçimi ekranda tutulur (çekmece kapanıp açılınca korunur); `arkadas` seçili başlar.
  const kimlerle = useKimlerle(arkadas);

  const kutuRef = useRef<View>(null);
  const acilis = useAcilisGecisi(gecis, kutuRef);
  // #1039 KK3: web'de klavyeyle odakta kutunun köşesinde 2 pt Gece çerçeve; dokunuş ya da tıklamada çerçeve yok.
  const [klavyeOdak, setKlavyeOdak] = useState(false);

  const geziler = useMemo(() => akis.data ?? [], [akis.data]);
  const arkadasListesi = useMemo(() => paylasimlar.data ?? [], [paylasimlar.data]);
  const yazili = sorgu.trim().length > 0;
  // Arkadaş rafı: tam eşleşmede şehrin adı, yoksa yazılanla başlayan şehir etiketi (#574 KK3).
  const sehir = useMemo(() => sehirEslesmesi(yazili ? sorgu : '', sehirler.data).tam, [yazili, sorgu, sehirler.data]);
  // #1058 KK1: eşleşen şehir ve bölgeler; ilk satır vurgulu, hazır geziler onun.
  const satirlar = useMemo(() => nereyeEslesmeleri(yazili ? sorgu : '', sehirler.data), [yazili, sorgu, sehirler.data]);
  const ilk: NereyeSatiri | undefined = satirlar[0];
  const ilkIl = ilk?.tur === 'il' ? ilk.il : null;
  const ilEs = useMemo(() => (ilkIl ? { slug: ilkIl, ad: ILLER[ilkIl] ?? ilkIl, ilceler: null } : null), [ilkIl]);
  // Vurgulu il satırının "22 öneri · Abant, Gölcük…" alt satırı: yayındaki il listesi (kendi tablomuz; il başına bir istek, 1 sa önbellek).
  const ilYerleri = useIlYerleri(ilEs);
  // #1546 KK1: sayı ve adlar sihirbazın "Tüm {il} · N" hapıyla aynı süzgeçten (`ilListesiYerleri`, #846 KK6): gizli satır sorguda
  // (`gorunur = true`), kimliksiz satır burada düşer.
  const ilOnerileri = useMemo(() => (ilYerleri.data ? ilListesiYerleri(ilYerleri.data, (k) => k) : undefined), [ilYerleri.data]);
  // #1504 KK2c: yayındaki illerin şehir kimliği (il listesi yayında, şehir satırı taslak olabilir). Yazılmaya başlanınca tek istekle
  // önceden yüklenir (1 sa önbellek); dokunuşta istek ve Google çözümü yok.
  const ilKimlikleri = useIlKimlikleri(yazili);
  // Kendi verimizde eşleşme yoksa (yurt dışı, bilinmeyen yer) Google Autocomplete (cities); rehberli şehirler yüklenmeden istek yok.
  const [jeton, setJeton] = useState(yeniOturumJetonu);
  const googleAcik = yazili && !sehirler.isLoading && satirlar.length === 0;
  const google = useSehirOnerileri(googleAcik ? sorgu : '', jeton);
  // #1083 KK4: rehberli şehirler gelmeden satır il tipine düşer (Bolu rehber bağını kaybeder); yüklenene kadar satırlar pasif.
  const sehirlerBekleniyor = sehirler.isLoading;
  const [mesgul, setMesgul] = useState<string | null>(null);
  // #1083 KK3: süren çözümün numarası; ✕ (kutu boşalınca) artırılır, dönen sonuç sihirbazı açmaz.
  const cozumNo = useRef(0);
  const gorunenGeziler = useMemo(() => {
    if (!yazili) return geziSuz(geziler, suzgec);
    const idler = new Set(satirSehirleri(ilk, sehirler.data));
    return geziler.filter((g) => idler.has(g.sehir_id));
  }, [yazili, geziler, suzgec, ilk, sehirler.data]);
  const gorunenArkadaslar = useMemo(() => arkadasRotalari(arkadasListesi, yazili ? sorgu : '', sehir), [arkadasListesi, yazili, sorgu, sehir]);

  const kapakBul = (g: AkisGezisi): Kapak => {
    const k = hazirGeziKapagi(g, sehirKapaklari.data);
    return { uri: k?.url ?? null, atif: k?.atif ?? null };
  };
  const arkadasKapagi = (p: ArkadasPaylasimi) => kapakSec(null, { ad: p.sehir, yakinSehirId: p.kapak_sehir }, sehirKapaklari.data);
  // #1083 KK3: ekran kapanınca ya da geri basılınca süren çözüm sihirbazı açmaz.
  useEffect(() => () => {
    cozumNo.current += 1;
  }, []);
  const geri = () => {
    cozumNo.current += 1;
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  };
  const yolArkadaslari = () => kimlerle.secilenIdleri.join(',') || undefined;
  const kendiRota = () => onKendiRota(null, yolArkadaslari());
  // #1058 KK2: şehre dokunmak sihirbazı tarih adımında açar. Google'da çözülemezse (ağ, kota) eski yol: ad Nereye'de aranmış.
  // #1083 KK3: 10 sn'de çözülmezse de aynı yedek; bu arada kutu boşaltıldıysa sihirbaz açılmaz.
  const coz = async (anahtar: string, ad: string, cozucu: () => Promise<SehirSecimi>) => {
    if (mesgul) return;
    const a = yolArkadaslari();
    const no = ++cozumNo.current;
    setMesgul(anahtar);
    let giris: KendiRotaGirisi;
    try {
      giris = { secim: await zamanAsimiyla(cozucu(), COZUM_SURESI_MS) };
    } catch {
      giris = { metin: ad };
    }
    if (cozumNo.current !== no) return;
    sihirbazAcilisIsaretle();
    onKendiRota(giris, a);
    setMesgul(null);
  };
  const cozumuIptalEt = () => {
    cozumNo.current += 1;
    setMesgul(null);
  };
  const metinDegisti = (x: string) => {
    if (!x.trim() && mesgul) cozumuIptalEt();
    setYazilan(x);
  };
  const satirSec = (x: NereyeSatiri) => {
    if (mesgul || sehirlerBekleniyor) return;
    // #1504: rehberli şehir (yayındaki `sehirler` satırı) burada Google'a gitmez; sihirbaz hemen açılır ve kimliği orada
    // `icerikSehirSecimi` çözer (tabloda place_id ve tz yoksa o da Google'a gider).
    if (x.sehir) {
      sihirbazAcilisIsaretle();
      return onKendiRota({ sehirId: x.sehir.id }, yolArkadaslari());
    }
    // Satırında `sehir` olmayan il ya da ilçe (yalnız `ilTablosu`ndan) adıyla Google'da çözülür (Autocomplete + hafif yer, çözülürken
    // satırda çark).
    const googleda = () => adlaSehirSecimi(x.ad, x.arama);
    // #1504 KK2c: il listesi yayındaki ilin kimliği (`il_sehir_kimlikleri`) varsa Google'a gidilmez, sihirbaz aynı dokunuşta açılır.
    // Kimlik yoksa (eşleşen şehir ya da place_id yok, istek hatalı) bugünkü yol. Kimlikler henüz yükleniyorsa aynı istek beklenir
    // (yeni istek yok; satırda çark, KK4), sonra kimlik ya da bugünkü yol.
    const il = x.tur === 'il' ? x.il : null;
    if (il && ilKimlikleri.data) {
      const secim = ilKimligindenSecim(ilKimlikleri.data[il], x.ad);
      if (secim) {
        sihirbazAcilisIsaretle();
        return onKendiRota({ secim }, yolArkadaslari());
      }
    } else if (il && !ilKimlikleri.isError) {
      return void coz(x.anahtar, x.ad, async () => {
        const r = await ilKimlikleri.refetch({ cancelRefetch: false }).catch(() => null);
        return ilKimligindenSecim(r?.data?.[il], x.ad) ?? googleda();
      });
    }
    void coz(x.anahtar, x.ad, googleda);
  };
  const googleSec = (o: Oneri) =>
    void coz(`google:${o.place_id}`, o.ana, async () => {
      const kapanis = { kapandi: false };
      try {
        return await detayIstegi(kapanis, () => sehirSecimi(o.place_id, o.ana, o.ikincil, jeton));
      } finally {
        // #1543 KK1–KK2: Details gittiyse (başarılı, hatalı, boş ya da saat dilimsiz) oturum kapandı; 429'da jeton korunur.
        if (kapanis.kapandi) setJeton(yeniOturumJetonu());
      }
    });
  const satirAlti = (x: NereyeSatiri, vurgulu: boolean): string => {
    if (x.tur === 'il') {
      const liste = vurgulu ? ilOnerileri : undefined;
      return liste?.length ? t('geziKur.nereye.ilOneri', { n: liste.length, adlar: oneriAdlari(liste, ilEs?.ad) }) : t('geziKur.nereye.il');
    }
    return x.il && ILLER[x.il] ? t('geziKur.nereye.bolge', { il: ILLER[x.il] }) : t('geziKur.nereye.bolgeIlsiz');
  };
  const listeSatirlari: ListeSatiri[] =
    satirlar.length > 0
      ? satirlar.map((x, i) => ({ anahtar: x.anahtar, ad: x.ad, alt: satirAlti(x, i === 0), onPress: () => satirSec(x) }))
      : googleAcik
        ? (google.data ?? []).map((o) => ({ anahtar: `google:${o.place_id}`, ad: o.ana, alt: o.ikincil, onPress: () => googleSec(o) }))
        : [];
  // #1083 KK2: eşleşmesiz yazımda öneriler beklenirken (rehberli şehirler, `ONERI_GECIKME_MS` gecikme, Autocomplete) boş ekran yerine çark.
  // 2 harften az yazımda Autocomplete'e gidilmez: "Sonuç bulunamadı".
  const kisaYazim = sorgu.trim().length < 2;
  // #1107 KK2: Autocomplete gecikmeli sorguyla çalışır (#1140: süre `ONERI_GECIKME_MS`, `useOneriler` ile aynı); bu sürede `google` önceki sorgunun sonucunu taşır ("Qw" → "Qwx"
  // yazılınca önbellekteki boş sonuç). Yazılanla gecikmiş sorgu ayrışıkken eski boş sonuç ya da hata gösterilmez, çark döner.
  const googleSorgusu = useGecikmeli(googleAcik ? sorgu.trim() : '', ONERI_GECIKME_MS);
  const googleEski = googleAcik && !kisaYazim && googleSorgusu !== sorgu.trim();
  const googleSatiriYok = !google.data?.length;
  const bekliyor =
    yazili &&
    satirlar.length === 0 &&
    (sehirlerBekleniyor || (googleAcik && !kisaYazim && ((google.data === undefined && !google.isError) || (googleEski && googleSatiriYok))));
  const googleDurumu = !googleAcik
    ? null
    : kisaYazim
      ? t('geziKur.nereye.sonucBulunamadi')
      : googleEski && googleSatiriYok
        ? null
        : google.isError
        ? placesHatasi(google.error, t('sihirbaz.nereye.araHata'))
        : google.data?.length === 0
          ? t('geziKur.nereye.sonucBulunamadi')
          : null;
  // KK4: hazır gezi sayfası. #1058 inceleme (Ürün, #574): seçili yol arkadaşları (`arkadas`, Kimlerle seçimi) sayfaya ve
  // oradaki "Seyahatime al"a taşınır; gezi arkadaşla kurulur.
  const hazirGeziAc = (g: AkisGezisi) => {
    const a = yolArkadaslari();
    router.push({ pathname: '/gezi/[slug]', params: { slug: g.slug, ...(a ? { arkadas: a } : {}) } });
  };
  // #1083 KK9 (kanvas `Kur_v39_Nereye`): "Abant, Gölcük, Kökez Çarşısı · 9 durak" (ilk 3 durak · durak sayısı); durak adı
  // gelmediyse eski biçim ("2 gün · 8 durak").
  const hazirAlti = (g: AkisGezisi) => {
    const adlar = durakAdlari(g.ilkDuraklar, g.sehirler?.ad);
    return adlar ? t('geziKur.nereye.kartAltDuraklar', { adlar, durak: durakSayisi(g) }) : t('geziKur.nereye.kartAlt', { gun: g.gun_sayisi, durak: durakSayisi(g) });
  };
  const arkadasSec = (p: ArkadasPaylasimi) => setSecilen({ tur: 'arkadas', paylasim: p, kapak: arkadasKapagi(p), baslik: p.ad?.trim() || t('geziKur.arkadasBaslik', { sehir: p.sehir, n: p.gun_sayisi }) });

  const rotaKartlari = (yukseklik: number) =>
    gorunenGeziler.map((g) => (
      <RotaKarti
        key={g.id}
        id={g.id}
        ad={g.baslik}
        alt={t('geziKur.kartAlt', { gun: g.gun_sayisi, durak: durakSayisi(g) })}
        kapak={kapakBul(g)}
        gidenler={gidenArkadaslar(g, arkadasListesi)}
        yukseklik={yukseklik}
        onSec={() => setSecilen({ tur: 'gezi', gezi: g, kapak: kapakBul(g) })}
      />
    ));

  const arkadasRafi = (tumu: boolean) =>
    gorunenArkadaslar.length > 0 ? (
      <View testID="arkadaslardan">
        <View style={s.rafUst}>
          <Text accessibilityRole="header" style={s.bolumBaslik}>
            {t('geziKur.arkadaslardan')}
          </Text>
          {tumu ? (
            <Pressable accessibilityRole="button" onPress={() => router.navigate('/(tabs)/arkadaslar')} hitSlop={8} style={s.tumu}>
              <Text style={s.tumuMetin}>{t('anasayfa.tumu')}</Text>
            </Pressable>
          ) : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.raf}>
          {gorunenArkadaslar.map((p) => (
            <ArkadasRotaKarti key={p.id} p={p} kapak={arkadasKapagi(p)} onSec={() => arkadasSec(p)} />
          ))}
        </ScrollView>
      </View>
    ) : null;

  const akisDurumu = akis.isLoading ? (
    <ActivityIndicator color={renk.ana} style={{ marginTop: 24 }} />
  ) : akis.isError && !akis.data ? (
    <View style={s.hataKutu}>
      <Text style={s.bilgi}>{t('geziKur.rotaHata')}</Text>
      <Buton baslik={t('kesfetAkisi.tekrarDene')} tur="ikincil" onPress={() => void akis.refetch()} yukleniyor={akis.isFetching} />
    </View>
  ) : null;

  return (
    <SafeAreaView style={s.ekran} edges={['top']}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.icerik}>
        {/* #1083 KK1 (kanvas `Kur_v39_Nereye`): geri oku (24 pt) başlıkla aynı satırda, aralarında 10 pt; dokunma alanı 44 pt. */}
        <View style={s.ust} testID="kur-ust">
          <Pressable accessibilityRole="button" accessibilityLabel={t('genel.geri')} onPress={geri} hitSlop={8} style={s.geri}>
            <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={kurRenk.metin} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <Path d="M15 5l-7 7 7 7" />
            </Svg>
          </Pressable>
          <Animated.View style={[s.baslikAlani, acilis.altStil]}>
            <Text accessibilityRole="header" style={s.baslik}>
              {t('geziKur.baslik')}
            </Text>
          </Animated.View>
        </View>
        <Animated.View ref={kutuRef} onLayout={acilis.kutuYerlesti} testID="kur-sehir-kutu" style={[s.kutu, yazili && s.kutuDolu, klavyeOdak && webOdakHalkasi, acilis.kutuStil]}>
          {/* #1083 KK1 (UX önerileri kanvası r50): konum ikonu yerine 20 pt büyüteç (çizgi 2,4, metin rengi). */}
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={kurRenk.metin} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <Circle cx={11} cy={11} r={7} />
            <Path d="M20 20l-3.5-3.5" />
          </Svg>
          <View style={s.girdiAlani}>
            <Animated.View style={[s.girdiSarmal, acilis.girdiStil]}>
              <TextInput
                accessibilityLabel={t('geziKur.sehirEtiket')}
                placeholder={t('geziKur.sehirYer')}
                placeholderTextColor={kurRenk.ikincil}
                value={sorgu}
                onChangeText={metinDegisti}
                onFocus={() => setKlavyeOdak(klavyeIleOdak())}
                onBlur={() => setKlavyeOdak(false)}
                onSubmitEditing={() => listeSatirlari[0]?.onPress()}
                autoCorrect={false}
                autoCapitalize="words"
                returnKeyType="search"
                selectionColor={kurRenk.turuncu}
                style={[s.girdi, yazili && s.girdiDolu, webOdakCizgisiYok]}
                testID="kur-sehir-girdi"
              />
            </Animated.View>
            {acilis.kutuHareketli ? (
              // KK2: ana sayfanın yer tutucusu Kur'unkine yumuşak geçer (ekran okuyucuya görünmez). #1039 KK2: iki yazı aynı satırda
              // buluşur; mutlak konumlu yazı web'de kutunun üstüne yapışıp "Hangi şehir?"in üstünde ikinci satır gibi duruyordu, bu
              // yüzden kutuyu dolduran sarmalın ortasında.
              <Animated.View aria-hidden pointerEvents="none" style={[s.eskiYerTutucuAlani, acilis.eskiYerTutucuSaydam]} testID="kur-eski-yer-tutucu">
                <Animated.Text numberOfLines={1} style={[s.girdi, s.eskiYerTutucu, acilis.eskiYerTutucuStil]}>
                  {t('anasayfa.v9.ara')}
                </Animated.Text>
              </Animated.View>
            ) : null}
          </View>
          {yazili ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('geziKur.sehirTemizle')} onPress={() => metinDegisti('')} hitSlop={11} style={s.temizle}>
              {/* #1107 KK3 (kanvas `Kur_v39_Nereye`): 22 pt gri daire içinde 12 pt SVG çarpı (çizgi 3, beyaz). */}
              <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={kurRenk.beyaz} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <Path d="M6 6l12 12M18 6L6 18" />
              </Svg>
            </Pressable>
          ) : null}
        </Animated.View>

        <Animated.View style={acilis.altStil}>
          {yazili ? (
            <>
              <NereyeListesi
                satirlar={listeSatirlari}
                sorgu={sorgu}
                mesgul={mesgul}
                durum={googleDurumu}
                bekliyor={bekliyor}
                pasif={sehirlerBekleniyor}
                google={googleAcik && listeSatirlari.length > 0}
                hazirBaslik={ilk ? t('geziKur.nereye.hazirlar', { yer: ilk.ad }) : null}
                hazirlar={ilk ? gorunenGeziler.map((g) => ({ id: g.id, ad: g.baslik, alt: hazirAlti(g), kapak: kapakBul(g), onPress: () => hazirGeziAc(g) })) : []}
                hazirDurumu={ilk ? akisDurumu : null}
              />
              {arkadasRafi(false)}
            </>
          ) : (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.cipler} keyboardShouldPersistTaps="handled">
                {GUN_SUZGECLERI.map((g) => (
                  <Cip key={g} metin={t(`geziKur.suzgec.${g}`)} secili={suzgec.gun === g} onPress={() => setSuzgec((x) => ({ ...x, gun: x.gun === g ? null : g }))} />
                ))}
                {AMAC_SUZGECLERI.map((a) => (
                  <Cip key={a} metin={t(`geziKur.suzgec.${a}`)} secili={suzgec.amac === a} onPress={() => setSuzgec((x) => ({ ...x, amac: x.amac === a ? null : a }))} />
                ))}
              </ScrollView>
              {akisDurumu ?? (gorunenGeziler.length > 0 ? rotaKartlari(236) : <Text style={[s.bilgi, s.sehirBaslik]}>{t('geziKur.suzgecBos')}</Text>)}
              {arkadasRafi(true)}
              <KendiRotaSatiri baslik={t('geziKur.kendiKur')} onPress={kendiRota} ust={22} />
            </>
          )}
        </Animated.View>
      </ScrollView>
      {secilen ? <BunuSecCekmecesi rota={secilen} onKapat={() => setSecilen(null)} kimlerle={kimlerle} /> : null}
    </SafeAreaView>
  );
}

/**
 * #1039 KK3: tarayıcının köşeli siyah odak çizgisi metin kutusunda kapalı; odak kutunun kendisinde gösterilir (RN tipleri
 * `none`'ı tanımaz, yalnız web'de anlamlı).
 */
const webOdakCizgisiYok = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;
/** #1039 KK3: klavye odağında kutunun dışında, köşesiyle aynı yuvarlaklıkta 2 pt Gece çerçeve (yalnız web). */
const webOdakHalkasi: ViewStyle | null =
  Platform.OS === 'web' ? { outlineStyle: 'solid', outlineWidth: 2, outlineColor: kurRenk.lacivert, outlineOffset: 2 } : null;

/** Geri okunun (24 pt) 44 pt dokunma alanındaki iç boşluğu: ok kenardan 16 pt'de görünür. */
const GERI_IC = (minDokunma - 24) / 2;
/** `s.kutu` yan boşluğu. #901 yatay açılış bunu değiştirmez (#925 KK4: `left`/`width` ile, kenar boşluğu sabit). */
const KUTU_KENAR = 16;
// #921 KK6: yavaşlayan eğri ortak hareket dosyasından.
const KUTU_EGRI = zamanlama(KUTU_MS);
/** Ana sayfa kutusunun yazı rengi (`anasayfa` `s.aramaYazi`, `renk.metin`; Kur'da `kurRenk.metin` ile aynı). */
const ESKI_YAZI_RENGI = kurRenk.metin;
const ALT_EGRI = zamanlama(ALT_MS);

/**
 * #870 KK2–KK7: ana sayfa kutusundan açılış. Kutu ana sayfadaki yerinden kendi yerine kayar (~280 ms) ve yer tutucu yumuşak
 * geçer; başlık ve altındakiler 40 pt aşağıdan, saydamdan gelir (~240 ms, 60 ms gecikme). Hepsi UI iş parçacığında (Reanimated).
 * Saydamlık dokunuşu engellemez. Hareketi azalt açıksa ya da `gecis` yoksa hiçbir şey oynamaz; kutu ölçülemezse (`kutuY` yok ya
 * da Kur kutusu ölçülemedi) yalnız alttan gelen kısım oynar (KK6).
 */
function useAcilisGecisi(gecis: AramaGecisi | null | undefined, kutuRef: RefObject<View | null>) {
  // #921 KK5: tek kural, canlı (`AccessibilityInfo`).
  const hareketiAzalt = useHareketiAzalt();
  const hareketli = !!gecis && !hareketiAzalt;
  const anaKutuY = hareketli ? gecis.kutuY : null;
  const anaYatay = hareketli && gecis.kutuX != null && gecis.kutuG != null ? { x: gecis.kutuX, g: gecis.kutuG } : null;
  // Açılıştaki karar sabit kalır: yeniden çizimde ya da sonradan değişen ayarla geçiş yeniden başlamaz.
  const [ilk] = useState(() => ({ hareketli, anaKutuY, anaYatay }));
  const kutuHareketli = ilk.hareketli && ilk.anaKutuY != null;
  const kutuKayma = useSharedValue(0);
  // #901 KK3: ana sayfa kutusu alanın içinde, daha dar; Kur kutusu onun kenarlarından kendi kenarlarına açılır.
  const solFark = useSharedValue(0);
  const sagFark = useSharedValue(0);
  // #925 KK4: yatay açılışta Kur kutusunun ölçülen genişliği; 0 = açılış yok ya da bitti (kutu akıştaki genişliğinde).
  const kurGenislik = useSharedValue(0);
  // Ölçü gelene kadar kutu gizli: önce kendi yerinde çizilip sonra ana sayfadaki yere sıçramaz. Ölçü gelmezse yedek zamanlayıcı açar.
  const kutuSaydam = useSharedValue(kutuHareketli ? 0 : 1);
  const yerTutucu = useSharedValue(kutuHareketli ? 0 : 1);
  const altKayma = useSharedValue(ilk.hareketli ? ALT_KAYMA : 0);
  const altSaydam = useSharedValue(ilk.hareketli ? 0 : 1);
  // `bekliyor`: ölçü istendi; `tamam`: kutu yerinde (ölçüyle ya da yedekle).
  const olculdu = useRef<'yok' | 'bekliyor' | 'tamam'>('yok');

  useEffect(() => {
    if (!kutuHareketli) return;
    // Kur kutusunun ölçüsü hiç gelmezse kutu ve yazılan metin görünmez kalmasın (KK6).
    const yedek = setTimeout(() => {
      if (olculdu.current === 'tamam') return;
      olculdu.current = 'tamam';
      kutuSaydam.set(1);
      yerTutucu.set(1);
    }, KUTU_MS);
    return () => clearTimeout(yedek);
  }, [kutuHareketli, kutuSaydam, yerTutucu]);

  useEffect(() => {
    if (!ilk.hareketli) return;
    altKayma.set(withDelay(ALT_GECIKME_MS, withTiming(0, ALT_EGRI)));
    altSaydam.set(withDelay(ALT_GECIKME_MS, withTiming(1, ALT_EGRI)));
  }, [ilk, altKayma, altSaydam]);

  const kutuYerlesti = () => {
    const anaY = ilk.anaKutuY;
    if (!kutuHareketli || anaY == null || olculdu.current !== 'yok') return;
    olculdu.current = 'bekliyor';
    const yerinde = () => {
      olculdu.current = 'tamam';
      kutuSaydam.set(1);
      yerTutucu.set(1);
    };
    const kutu = kutuRef.current;
    if (!kutu?.measureInWindow) return yerinde();
    kutu.measureInWindow((x, y, g, h) => {
      if (olculdu.current === 'tamam') return;
      if (!(h > 0) || !Number.isFinite(y)) return yerinde();
      olculdu.current = 'tamam';
      // Başlangıç kayması ve görünürlük aynı karede: kutu ana sayfadaki yerinde belirir, sonra kendi yerine kayar.
      kutuKayma.set(withSequence(withTiming(kutuBaslangicFarki(anaY, y), { duration: 0 }), withTiming(0, KUTU_EGRI)));
      const ana = ilk.anaYatay;
      if (ana && g > 0 && Number.isFinite(x)) {
        const { sol, sag } = yatayBaslangicFarki(ana.x, ana.g, x, g);
        kurGenislik.set(g);
        solFark.set(withSequence(withTiming(sol, { duration: 0 }), withTiming(0, KUTU_EGRI)));
        // Bitince genişlik akışa bırakılır (sabit genişlik kalmaz).
        sagFark.set(
          withSequence(
            withTiming(sag, { duration: 0 }),
            withTiming(0, KUTU_EGRI, (bitti) => {
              if (bitti) kurGenislik.set(0);
            }),
          ),
        );
      }
      kutuSaydam.set(1);
      yerTutucu.set(withTiming(1, KUTU_EGRI));
    });
  };

  // Kayarken alttan gelenlerin üstünde kalır. #925 KK4: yatay açılış kenar boşluğu (`margin`) yerine `left`/`width`: kutu yalnız
  // kendi yerinde daralıp genişler, kenar boşluğu ve alttakilerin yerleşimi değişmez; görünüş ve süre (~280 ms) aynı.
  const kutuStil = useAnimatedStyle(() => {
    const g = kurGenislik.value;
    return {
      zIndex: 1,
      opacity: kutuSaydam.value,
      left: g > 0 ? solFark.value : 0,
      // Bitince (ya da kesilince) 'auto': kaldırılan stil Reanimated'de silinmez, sabit genişlik kalmasın.
      width: g > 0 ? g - solFark.value - sagFark.value : 'auto',
      transform: [{ translateY: kutuKayma.value }],
    };
  });
  const girdiStil = useAnimatedStyle(() => ({ opacity: yerTutucu.value }));
  // #925 KK5: solan eski yazı rengini Kur yer tutucusunun rengine doğru değiştirir; iki yazı aynı renkte buluşur (renk sıçraması
  // yok). Kalınlık ve boy çapraz solmayla Kur yer tutucusununkine geçer.
  const eskiYerTutucuSaydam = useAnimatedStyle(() => ({ opacity: 1 - yerTutucu.value }));
  const eskiYerTutucuStil = useAnimatedStyle(() => ({
    color: interpolateColor(yerTutucu.value, [0, 1], [ESKI_YAZI_RENGI, kurRenk.ikincil]),
  }));
  const altStil = useAnimatedStyle(() => ({ opacity: altSaydam.value, transform: [{ translateY: altKayma.value }] }));

  return { kutuYerlesti, kutuHareketli, kutuStil, girdiStil, eskiYerTutucuSaydam, eskiYerTutucuStil, altStil };
}

function Cip({ metin, secili, onPress }: { metin: string; secili: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: secili }} onPress={onPress} hitSlop={4} style={[s.cip, secili && s.cipSecili]}>
      <Text style={[s.cipMetin, secili && s.cipMetinSecili]}>{metin}</Text>
    </Pressable>
  );
}

/** KK3 (kanvas `Kur_v11_Sehir`): lacivert satır — "+" (22 pt), başlık 16/800, "Tarihi seç, yerleri sen ekle" 13 (%85), sağda ok. */
function KendiRotaSatiri({ baslik, onPress, ust }: { baslik: string; onPress: () => void; ust: number }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.kendi, { marginTop: ust }, pressed && { opacity: 0.9 }]} testID="kendi-rota">
      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={kurRenk.beyaz} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <Path d="M12 5v14M5 12h14" />
      </Svg>
      <View style={{ flex: 1 }}>
        <Text style={s.kendiBaslik}>{baslik}</Text>
        <Text style={s.kendiAlt}>{t('geziKur.kendiAlt')}</Text>
      </View>
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={kurRenk.beyaz} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <Path d="M9 6l6 6-6 6" />
      </Svg>
    </Pressable>
  );
}

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: kurRenk.beyaz },
  icerik: { paddingBottom: 32 },
  // #1083 KK1: tek satır (geri oku + başlık). 44 pt dokunma alanı satırı büyütmesin diye dikeyde taşar; ok 16'da, başlık okun
  // 10 pt sağında başlar.
  // #1107 KK1: okun alttaki 6 pt taşması satırın içinde kalsın (Android taşan alana dokunuşu iletmez); kutunun üst boşluğu
  // 14 → 8, görünen aralık yine 14.
  ust: { paddingTop: 8, paddingBottom: 6, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center' },
  geri: { width: minDokunma, height: minDokunma, marginLeft: -GERI_IC, marginRight: 10 - GERI_IC, marginVertical: -6, alignItems: 'center', justifyContent: 'center' },
  baslikAlani: { flex: 1 },
  baslik: { fontFamily: yazi.ekstra, fontSize: 26, letterSpacing: -0.26, color: kurRenk.metin },
  kutu: { marginTop: 8, marginHorizontal: KUTU_KENAR, height: 56, borderRadius: 16, borderWidth: 2, borderColor: kurRenk.cizgi, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  kutuDolu: { borderColor: kurRenk.lacivert },
  girdi: { flex: 1, height: '100%', fontFamily: yazi.orta, fontSize: 17, color: kurRenk.metin, padding: 0 },
  girdiDolu: { fontFamily: yazi.kalin },
  girdiAlani: { flex: 1, height: '100%', justifyContent: 'center' },
  girdiSarmal: { flex: 1 },
  // #901 KK3: ana sayfadaki kutu yazısıyla aynı (16/700, ana metin rengi); Kur'un yer tutucusuna solar.
  eskiYerTutucuAlani: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, justifyContent: 'center' },
  eskiYerTutucu: { flex: 0, height: undefined, fontFamily: yazi.kalin, fontSize: 16, color: kurRenk.metin },
  temizle: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#C8CDD9', alignItems: 'center', justifyContent: 'center' },
  cipler: { flexDirection: 'row', gap: 8, paddingTop: 14, paddingHorizontal: 16, paddingBottom: 4 },
  cip: { height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: kurRenk.cizgi, justifyContent: 'center' },
  cipSecili: { backgroundColor: kurRenk.lacivert, borderColor: kurRenk.lacivert },
  cipMetin: { fontFamily: yazi.yari, fontSize: 14, color: kurRenk.metin },
  cipMetinSecili: { color: kurRenk.beyaz },
  kendi: { marginHorizontal: 16, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, backgroundColor: kurRenk.lacivert, flexDirection: 'row', alignItems: 'center', gap: 12 },
  kendiBaslik: { fontFamily: yazi.ekstra, fontSize: 16, color: kurRenk.beyaz },
  kendiAlt: { fontFamily: yazi.normal, fontSize: 13, color: kurRenk.beyaz, opacity: 0.85 },
  bolumBaslik: { fontFamily: yazi.ekstra, fontSize: 19, color: kurRenk.metin },
  sehirBaslik: { paddingTop: 18, paddingHorizontal: 16 },
  rafUst: { paddingTop: 22, paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  tumu: { minHeight: minDokunma, justifyContent: 'center', marginVertical: -12 },
  tumuMetin: { fontFamily: yazi.kalin, fontSize: 14, color: kurRenk.lacivert },
  raf: { gap: 12, paddingTop: 12, paddingHorizontal: 16 },
  bilgi: { fontFamily: yazi.normal, fontSize: 15, lineHeight: 21, color: kurRenk.ikincil },
  hataKutu: { gap: 12, paddingTop: 18, paddingHorizontal: 16 },
});
