// #931 (Ece onayı 3 Aralık; kanvas r45 `Acilis_v35_V1Kareler`): açılış logo animasyonu V1 "İki Geçiş". Kesikli turuncu rota
// ekranın sağından girer, iki noktanın yerinden geçer, sol kenardan çıkıp kıvrılarak döner ve gülücüğe oturur; yol bir noktanın
// yerinden geçerken o nokta belirir (önce beyaz, sonra Mandalina). Son kare bugünkü `Logo` (koyu zemin) ile aynı.
//
// Yalnız uygulamanın kök düzeni (`src/app/_layout.tsx`) bu katmanı `AcilisKapisi`'na verir; web davet girişi vermez (Reanimated
// davet paketine girmez). Hesaplar `src/ui/acilisRotasi.ts`'te bir kez yapılır; burada kare başına yalnız UI iş parçacığında
// pencere dizisi kurulur (KK3: JS yüklenirken takılmaz).
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import type { AcilisKatmaniProps } from '@/components/kok/KokKabugu';
import { CIKIS_SIGORTASI, CIZIM_SIGORTASI } from '@/components/kok/sigorta';
import { Logo } from '@/components/ui/Logo';
import { t } from '@/i18n';
import { renk } from '@/theme';
import { ACILIS, GIRIS_YOLU, LOGO_GULUCUK_YOLU, ROTA, ekranViewBox, pencereDizileri, type NoktaRengi } from '@/ui/acilisRotasi';
import { EGRI, SURE, hareketiAzaltMi } from '@/ui/hareket';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// Worklet'lere sabit olarak geçer (bir kez hesaplandı).
const GIRIS = ROTA.girisUzunlugu;
const TOPLAM = ROTA.toplamUzunluk;
const KAYMA = ROTA.kesikKaymasi;
/** İlk kare: iki yol da boş (KK4: boş zeminden başlar). */
const ILK_DIZILER = pencereDizileri(0, GIRIS, TOPLAM, KAYMA);

/** Noktaların çizim sırası bugünkü `Logo` ile aynı: önce Mandalina (24,14), sonra beyaz (56,14). */
const CIZIM_SIRASI = (['mandalina', 'beyaz'] as const).flatMap((r) => ROTA.noktalar.filter((n) => n.renk === r));

const NOKTA_RENGI: Record<NoktaRengi, string> = { mandalina: renk.vurgu, beyaz: renk.zemin };

/** Çizim: doğrusal, 2050 ms. Reanimated'in kendi "hareketi azalt" atlaması kapalı; karar aşağıda (#921 kuralı). */
const CIZIM = { duration: ACILIS.sure, easing: Easing.linear, reduceMotion: ReduceMotion.Never } as const;
const NOKTA_GIRISI = { duration: ACILIS.noktaSure, easing: Easing.bezier(...ACILIS.noktaEgri), reduceMotion: ReduceMotion.Never } as const;
const AZALT_SOLMA = { duration: ACILIS.azaltSure, easing: Easing.bezier(...ACILIS.azaltEgri), reduceMotion: ReduceMotion.Never } as const;
/** KK5: animasyon bitince uygulama #921'in solmasıyla açılır (kapanış solması: 200 ms, solma eğrisi). */
const CIKIS = { duration: SURE.kapanis, easing: EGRI.solma, reduceMotion: ReduceMotion.Never } as const;

function AcilisNoktasi({ cx, cy, renkAdi, deger }: { cx: number; cy: number; renkAdi: NoktaRengi; deger: SharedValue<number> }) {
  // Ölçek 2,6 → 1 (yarıçapla: merkez yerinde kalır), opaklık 0 → 1; ikisi aynı eğriyle.
  const props = useAnimatedProps(() => ({
    r: ACILIS.noktaYaricap * (ACILIS.noktaIlkOlcek + (1 - ACILIS.noktaIlkOlcek) * deger.value),
    opacity: deger.value,
  }));
  return <AnimatedCircle cx={cx} cy={cy} r={ACILIS.noktaYaricap * ACILIS.noktaIlkOlcek} opacity={0} fill={NOKTA_RENGI[renkAdi]} animatedProps={props} />;
}

/**
 * Açılış katmanı: Gece zeminde tam ekran. İlk karede boş zemin (gömülü açılış ekranıyla aynı); yerleşince gömülü ekran kapanır
 * ve animasyon başlar (KK6). Animasyon bitip uygulama da yüklenince (`yuklendi`) solarak kalkar: bekleme = max(yükleme, 2,05 sn).
 */
export function AcilisAnimasyonu({ yuklendi, onBasladi, onBitti }: AcilisKatmaniProps) {
  // KK9: "Hareketi azalt" açılışta bir kez okunur. Reanimated'inki eşzamanlı (ilk karede hazır); #896 kuralının canlı değeri de
  // o an biliniyorsa hesaba katılır. Animasyon başladıktan sonra değişmez.
  const sistemAzalt = useReducedMotion();
  const [azalt] = useState(() => sistemAzalt || hareketiAzaltMi());
  // SVG ilk render'da kurulur (ekran ölçüsüyle); yerleşince katmanın gerçek ölçüsü gelir. JS meşgulken baştaki kareler kaybolmaz.
  const pencereOlcusu = useWindowDimensions();
  const [olcu, setOlcu] = useState<{ w: number; h: number } | null>(null);
  const alan = olcu ?? { w: pencereOlcusu.width, h: pencereOlcusu.height };
  const [animasyonBitti, setAnimasyonBitti] = useState(false);
  const basladi = useRef(false);
  const cikisBasladi = useRef(false);
  // #1185 KK1: geri çağrı gelmezse ya da `finished=false` dönerse JS zamanlayıcısı katmanı kapatır. Normal akışta zamanlayıcılar
  // geri çağrıdan sonra dolar ve bir şey yapmaz; katman sökülünce temizlenir.
  const animasyonBittiRef = useRef(false);
  const kapandi = useRef(false);
  const [zorla, setZorla] = useState(false);
  const cizimSigortasi = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cikisSigortasi = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bittiIsaretle = () => {
    animasyonBittiRef.current = true;
    if (cizimSigortasi.current) {
      clearTimeout(cizimSigortasi.current);
      cizimSigortasi.current = null;
    }
    setAnimasyonBitti(true);
  };
  useEffect(
    () => () => {
      if (cizimSigortasi.current) clearTimeout(cizimSigortasi.current);
      if (cikisSigortasi.current) clearTimeout(cikisSigortasi.current);
    },
    [],
  );
  // KK5 · KK6: animasyon bitti ve uygulama hazır → katman kalkıyor (bekleme = max(yükleme, animasyon)).
  const cikiyor = animasyonBitti && yuklendi;

  const ilerleme = useSharedValue(0);
  const beyaz = useSharedValue(0);
  const mandalina = useSharedValue(0);
  const logoOpak = useSharedValue(0);
  const katmanOpak = useSharedValue(1);

  const baslat = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0 && (width !== alan.w || height !== alan.h)) setOlcu({ w: width, h: height });
    if (basladi.current) return;
    basladi.current = true;
    // KK8: kapı bu noktadan sonra yeniden kurulsa da animasyon baştan oynamaz.
    onBasladi();
    // KK6: gömülü açılış ekranı (yalnız Gece zemin) animasyon başlarken kapanır; yükleme arka planda sürer.
    void SplashScreen.hideAsync().catch(() => undefined);
    // #1185 KK1: çizim geri çağrısı sigorta süresinde gelmezse son kare bitmiş sayılır; katman solmadan kalkar.
    cizimSigortasi.current = setTimeout(() => {
      cizimSigortasi.current = null;
      if (animasyonBittiRef.current) return;
      setZorla(true);
      bittiIsaretle();
    }, CIZIM_SIGORTASI);
    const bitti = (tamam?: boolean) => {
      'worklet';
      if (tamam) runOnJS(bittiIsaretle)();
    };
    if (azalt) {
      logoOpak.value = withTiming(1, AZALT_SOLMA, bitti);
      return;
    }
    for (const n of ROTA.noktalar) {
      const deger = n.renk === 'beyaz' ? beyaz : mandalina;
      deger.value = withDelay(n.an, withTiming(1, NOKTA_GIRISI), ReduceMotion.Never);
    }
    // Son noktanın girişi çizim bitmeden biter (test: `acilisRotasi931`); bitiş çizimin bitişidir.
    ilerleme.value = withTiming(1, CIZIM, bitti);
  };

  // KK5 · KK6: katman #921 solmasıyla kalkar; uygulama geç kalırsa son kare bekler.
  useEffect(() => {
    if (!cikiyor || cikisBasladi.current) return;
    cikisBasladi.current = true;
    const kapatJs = () => {
      if (kapandi.current) return;
      kapandi.current = true;
      onBitti();
    };
    // #1185 KK1: çizim sigortası doldu (animasyon geri çağrıları güvenilmez): solma beklenmez, katman hemen kalkar.
    if (zorla) {
      kapatJs();
      return;
    }
    // #1185 KK1: solmanın geri çağrısı gelmezse ya da `finished=false` dönerse katman yine kalkar.
    cikisSigortasi.current = setTimeout(() => {
      cikisSigortasi.current = null;
      kapatJs();
    }, CIKIS_SIGORTASI);
    katmanOpak.value = withTiming(0, CIKIS, (tamam) => {
      'worklet';
      if (tamam) runOnJS(kapatJs)();
    });
  }, [cikiyor, zorla, katmanOpak, onBitti]);

  const girisProps = useAnimatedProps(() => ({ strokeDasharray: pencereDizileri(ilerleme.value, GIRIS, TOPLAM, KAYMA).giris }));
  const gulucukProps = useAnimatedProps(() => ({ strokeDasharray: pencereDizileri(ilerleme.value, GIRIS, TOPLAM, KAYMA).gulucuk }));
  const katmanStili = useAnimatedStyle(() => ({ opacity: katmanOpak.value }));
  const logoStili = useAnimatedStyle(() => ({ opacity: logoOpak.value }));

  return (
    <Animated.View
      testID="acilis-animasyonu"
      style={[k.katman, katmanStili]}
      onLayout={baslat}
      pointerEvents={cikiyor ? 'none' : 'auto'}
      // KK10: ekran okuyucu açılışı tek öğe olarak "Tripmate" diye okur; odak tuzağı yok (modal değil). Kalkarken gizlenir.
      accessible={!cikiyor}
      accessibilityRole="image"
      accessibilityLabel={t('marka.ad')}
      accessibilityElementsHidden={cikiyor}
      importantForAccessibility={cikiyor ? 'no-hide-descendants' : 'yes'}
    >
      {azalt ? (
        <Animated.View style={logoStili}>
          <Logo boyut={ACILIS.logoGenislik} koyuZemin gizli />
        </Animated.View>
      ) : (
        <Svg
          width={alan.w}
          height={alan.h}
          viewBox={ekranViewBox(alan.w, alan.h)}
          style={StyleSheet.absoluteFill}
          accessible={false}
          aria-hidden
        >
          {/* Çizim sırası bugünkü `Logo` ile aynı: noktalar, üstte yol. Gülücük ayrı yol (KK1: son kare `Logo`nun kendisi). */}
          {CIZIM_SIRASI.map((n) => (
            <AcilisNoktasi key={n.renk} cx={n.cx} cy={n.cy} renkAdi={n.renk} deger={n.renk === 'beyaz' ? beyaz : mandalina} />
          ))}
          <AnimatedPath
            d={GIRIS_YOLU}
            stroke={renk.vurgu}
            strokeWidth={ACILIS.kalinlik}
            strokeLinecap="butt"
            fill="none"
            strokeDasharray={ILK_DIZILER.giris}
            animatedProps={girisProps}
          />
          <AnimatedPath
            d={LOGO_GULUCUK_YOLU}
            stroke={renk.vurgu}
            strokeWidth={ACILIS.kalinlik}
            strokeLinecap="butt"
            fill="none"
            strokeDasharray={ILK_DIZILER.gulucuk}
            animatedProps={gulucukProps}
          />
        </Svg>
      )}
    </Animated.View>
  );
}

const k = StyleSheet.create({
  // Gömülü açılış ekranıyla aynı Gece zemin (#152A6B); uygulamanın üstünde, tüm ekranı kaplar.
  katman: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 10, elevation: 10, backgroundColor: renk.ana, alignItems: 'center', justifyContent: 'center' },
});
