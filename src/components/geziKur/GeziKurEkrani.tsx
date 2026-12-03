// #574 Gezi oluşturma v11 (UX önerileri kanvası "Gezi oluşturma v11 · ONAYLI": `Kur_v11_Acilis`, `Kur_v11_Sehir`).
// KK2 açılış: geri oku, "Nasıl bir gezi?" (26/800), 56 pt "Hangi şehir?" kutusu (köşe 16, 2 pt #E4E7EE kenar; doluyken Gece),
// süzgeç çipleri (2 gün · 3–5 gün · Lezzet · Doğa · Kültür; 36 pt, seçili Gece), hazır geziler (Keşfet akışının sırasıyla),
// "Arkadaşlarından" rafı (#533 açık paylaşımlar) ve en altta "Kendi rotanı kur".
// KK3 şehir yazılınca: lacivert "{Şehir} için kendi rotanı kur" satırı, "{Şehir} rotaları", arkadaşların o şehirdeki rotaları;
// her harfte süzülür. Hazır gezi yoksa "Bu şehir için hazır rota yok, kendi rotanı kur".
// "Bunu seç" (ya da arkadaş kartı) → çekmece (`BunuSecCekmecesi`). Google'a istek yok (yalnız kendi tablolarımız).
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
  sehirAdi,
  sehirEslesmesi,
  sehirGezileri,
  type Suzgec,
} from '@/features/geziKur/geziKur';
import { ALT_GECIKME_MS, ALT_KAYMA, ALT_MS, kutuBaslangicFarki, KUTU_MS, yatayBaslangicFarki, type AramaGecisi } from '@/features/geziKur/gecis';
import { useKimlerle } from '@/features/geziKur/kimlerle';
import { useKesfetAkisi, type AkisGezisi } from '@/features/icerik/kesfetAkisi';
import { hazirGeziKapagi, kapakSec, useSehirKapaklari } from '@/features/icerik/sehirKapaklari';
import { useSehirler } from '@/features/icerik/sorgular';
import { t } from '@/i18n';
import { minDokunma, renk, yazi } from '@/theme';
import { useHareketiAzalt, zamanlama } from '@/ui/hareket';
import { klavyeIleOdak } from '@/ui/klavyeOdagi';

import { BunuSecCekmecesi, type SecilenRota } from './BunuSecCekmecesi';
import { ArkadasRotaKarti, kurRenk, RotaKarti, type Kapak } from './RotaKarti';

/** "Kendi rotanı kur": rehberli şehir seçiliyse sihirbaz 2. adımdan, değilse yazılan metin Nereye'de aranmış ya da boş. */
export type KendiRotaGirisi = { sehirId: string } | { metin: string } | null;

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
  const eslesme = useMemo(() => sehirEslesmesi(yazili ? sorgu : '', sehirler.data), [yazili, sorgu, sehirler.data]);
  const sehir = eslesme.tam;
  const gorunenGeziler = useMemo(() => (yazili ? sehirGezileri(geziler, eslesme.sehirler) : geziSuz(geziler, suzgec)), [yazili, geziler, eslesme, suzgec]);
  const gorunenArkadaslar = useMemo(() => arkadasRotalari(arkadasListesi, yazili ? sorgu : '', sehir), [arkadasListesi, yazili, sorgu, sehir]);

  const kapakBul = (g: AkisGezisi): Kapak => {
    const k = hazirGeziKapagi(g, sehirKapaklari.data);
    return { uri: k?.url ?? null, atif: k?.atif ?? null };
  };
  const arkadasKapagi = (p: ArkadasPaylasimi) => kapakSec(null, { ad: p.sehir }, sehirKapaklari.data);
  const geri = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));
  const kendiRota = () => {
    const a = kimlerle.secilenIdleri.join(',') || undefined;
    if (!yazili) return onKendiRota(null, a);
    // Yalnız tam eşleşmede şehir dolu 2. adım; değilse yazılan metin Nereye'de aranmış.
    onKendiRota(sehir ? { sehirId: sehir.id } : { metin: sorgu.trim() }, a);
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
        <View style={s.ust}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('genel.geri')} onPress={geri} hitSlop={8} style={s.geri}>
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={kurRenk.metin} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <Path d="M15 5l-7 7 7 7" />
            </Svg>
          </Pressable>
        </View>
        <Animated.View style={acilis.altStil}>
          <Text accessibilityRole="header" style={s.baslik}>
            {t('geziKur.baslik')}
          </Text>
        </Animated.View>
        <Animated.View ref={kutuRef} onLayout={acilis.kutuYerlesti} testID="kur-sehir-kutu" style={[s.kutu, yazili && s.kutuDolu, klavyeOdak && webOdakHalkasi, acilis.kutuStil]}>
          <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={kurRenk.lacivert} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <Path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z" />
            <Circle cx={12} cy={10} r={2.5} />
          </Svg>
          <View style={s.girdiAlani}>
            <Animated.View style={[s.girdiSarmal, acilis.girdiStil]}>
              <TextInput
                accessibilityLabel={t('geziKur.sehirEtiket')}
                placeholder={t('geziKur.sehirYer')}
                placeholderTextColor={kurRenk.ikincil}
                value={sorgu}
                onChangeText={setYazilan}
                onFocus={() => setKlavyeOdak(klavyeIleOdak())}
                onBlur={() => setKlavyeOdak(false)}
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
            <Pressable accessibilityRole="button" accessibilityLabel={t('geziKur.sehirTemizle')} onPress={() => setYazilan('')} hitSlop={11} style={s.temizle}>
              <Text style={s.temizleMetin}>✕</Text>
            </Pressable>
          ) : null}
        </Animated.View>

        <Animated.View style={acilis.altStil}>
          {yazili ? (
            <>
              <KendiRotaSatiri baslik={t('geziKur.sehirleKur', { sehir: sehirAdi(sorgu, sehir) })} onPress={kendiRota} ust={12} />
              {akisDurumu ??
                (gorunenGeziler.length > 0 ? (
                  <>
                    <Text accessibilityRole="header" style={[s.bolumBaslik, s.sehirBaslik]}>
                      {t('geziKur.sehirRotalari', { sehir: sehirAdi(sorgu, sehir) })}
                    </Text>
                    {rotaKartlari(210)}
                  </>
                ) : (
                  <Text style={[s.bilgi, s.sehirBaslik]}>{t('geziKur.hazirYok')}</Text>
                ))}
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
  ust: { paddingTop: 8, paddingHorizontal: 16, paddingBottom: 6 },
  geri: { width: minDokunma, height: minDokunma, marginLeft: -11, alignItems: 'center', justifyContent: 'center' },
  baslik: { paddingTop: 4, paddingHorizontal: 16, fontFamily: yazi.ekstra, fontSize: 26, letterSpacing: -0.26, color: kurRenk.metin },
  kutu: { marginTop: 14, marginHorizontal: KUTU_KENAR, height: 56, borderRadius: 16, borderWidth: 2, borderColor: kurRenk.cizgi, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  kutuDolu: { borderColor: kurRenk.lacivert },
  girdi: { flex: 1, height: '100%', fontFamily: yazi.orta, fontSize: 17, color: kurRenk.metin, padding: 0 },
  girdiDolu: { fontFamily: yazi.kalin },
  girdiAlani: { flex: 1, height: '100%', justifyContent: 'center' },
  girdiSarmal: { flex: 1 },
  // #901 KK3: ana sayfadaki kutu yazısıyla aynı (16/700, ana metin rengi); Kur'un yer tutucusuna solar.
  eskiYerTutucuAlani: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, justifyContent: 'center' },
  eskiYerTutucu: { flex: 0, height: undefined, fontFamily: yazi.kalin, fontSize: 16, color: kurRenk.metin },
  temizle: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#C8CDD9', alignItems: 'center', justifyContent: 'center' },
  temizleMetin: { fontSize: 13, lineHeight: 16, color: kurRenk.beyaz },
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
