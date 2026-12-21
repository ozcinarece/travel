// #164 KK7: alt sayfalar içeriğin herhangi bir yerinden aşağı çekilir. Yerel ScrollView dikey sürüklemeyi JS PanResponder'dan önce
// yakaladığı için (özellikle Android) sayfa yalnız tutamaktan iniyordu. Çözüm: sayfa gövdesinde gesture-handler Pan'ı, içteki
// kaydırma görünümünün yerel jestiyle EŞZAMANLI çalışır; içerik en üstteyken aşağı çekiş sayfayı taşır, değilse önce içerik kayar.
// Sayfada aşağı çekmeyi kullanan başka bir işlev (ör. Program'da ≡ ile sıralama) `useSayfaKilidi` ile önceliği alır.
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode, type Ref } from 'react';
import { ScrollView, StyleSheet, TextInput, useWindowDimensions, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewProps, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector, type NativeGesture, type PanGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { SURE, YAY, useHareketiAzalt, yayHizla, zamanlama } from '@/ui/hareket';

/** Jestin sayfayı taşımaya başlaması için gereken dikey yol (px). */
export const CEKME_ESIGI = 8;
/** Yatay hareket bundan büyük ve dikeyden baskınsa jest bırakılır (foto kaydırma, çip şeridi). */
const YATAY_ESIK = 15;

export type CekmeKarari = 'bekle' | 'basla' | 'birak';

/**
 * Gövdeden çekiş kararı (saf; test edilir): kilitliyse ya da yatay / yukarı hareketse bırakılır (içerik kayar); aşağı ve içerik en
 * üstteyse başlar; aşağı ama içerik henüz kaymış durumdaysa beklenir — içerik en üste varınca aynı hareketle sayfa taşınır.
 */
export function cekmeKarari(g: { dx: number; dy: number; icerikY: number; kilitli: boolean; /** #1577 KK4: dokunuş içerik kaymışken başladı. */ kaymistaBasladi?: boolean }): CekmeKarari {
  if (g.kilitli) return 'birak';
  if (Math.abs(g.dx) > YATAY_ESIK && Math.abs(g.dx) > Math.abs(g.dy)) return 'birak';
  if (g.dy < -CEKME_ESIGI) return 'birak';
  // #1577 KK4: kaymış listede başlayan dokunuş yalnız listeyi kaydırır; liste aynı hareketle en üste varsa da sayfa oynamaz.
  if (g.dy > CEKME_ESIGI) return g.kaymistaBasladi ? 'birak' : g.icerikY <= 0 ? 'basla' : 'bekle';
  return 'bekle';
}

/**
 * Gövde çekişinin dokunuş takibi (saf; olay sırası test edilir). Jest elle aktifleşir: dokunuştan sonraki her harekette karar
 * verilir; aktifleştikten sonra hareketler YOK SAYILIR (başlangıç bir daha taşınmaz). Yol, aktifleşme anındaki parmak
 * konumundan ölçülür — Android'de Pan'ın `translationY`'si aktifleşmede sıfırlanır, iOS'ta dokunuştan sayılır; bu yüzden
 * `absoluteY` kullanılır.
 */
export class CekmeTakibi {
  /** Gövdedeki dikey kaydırmanın son konumu (onScroll). */
  icerikY = 0;
  /** Sayfada aşağı çekmeyi kullanan başka bir işlev sürüyor. */
  kilit = false;
  /** Jest aktifleşti (sayfa taşınıyor); dokunuş bitince sıfırlanır. */
  aktif = false;
  /**
   * #1577 KK4: true ise sayfa yalnız dokunuş anında içerik en üstteyse çekilir. Kaymış listede başlayan aşağı sürükleme liste en
   * üste varınca sayfayı taşımaya geçmez (liste kayarken panel kademesinden oynamaz).
   */
  readonly yalnizUstten: boolean;
  private kaymistaBasladi = false;
  private x0 = 0;
  private y0 = 0;
  private aktifY = 0;

  constructor(yalnizUstten = false) {
    this.yalnizUstten = yalnizUstten;
  }

  dokunma(x: number, y: number) {
    this.x0 = x;
    this.y0 = y;
    this.aktif = false;
    // Web'de en üstte küsuratlı konum (ör. 0,33) gelebilir; yarım pikselden azı en üst sayılır.
    this.kaymistaBasladi = this.yalnizUstten && this.icerikY > 0.5;
  }

  /** Aktifken 'yok' (hiçbir şey yapılmaz); değilse karar. 'basla' anındaki konum taşımanın başlangıcı olur. */
  hareket(x: number, y: number): CekmeKarari | 'yok' {
    if (this.aktif) return 'yok';
    const karar = cekmeKarari({ dx: x - this.x0, dy: y - this.y0, icerikY: this.icerikY, kilitli: this.kilit, kaymistaBasladi: this.kaymistaBasladi });
    if (karar === 'basla') {
      this.aktif = true;
      this.aktifY = y;
    }
    return karar;
  }

  /** Taşımanın başladığı noktadan bu yana aşağı yol (px). */
  yol(y: number): number {
    return Math.max(0, y - this.aktifY);
  }

  bitti() {
    this.aktif = false;
  }
}

type Baglam = {
  /** Gövdedeki dikey kaydırmanın konumu buraya bildirilir. */
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /** Gövdedeki dikey kaydırma görünümünün yerel jesti (sayfa jestiyle eşzamanlı). */
  jest: NativeGesture;
  /** Sayfada aşağı çekmeyi kullanan başka bir işlev başlayınca true, bitince false. */
  kilitle: (k: boolean) => void;
  /**
   * Kaydırma görünümü kuruldu / kalktı: konum sıfırlanır (yeni liste en üstten başlar) ve sayfa jesti yeniden kurulur — yerel
   * jest yeniden bağlanınca yeni etiket alır, eşzamanlılık bağı eski etikette kalmasın.
   */
  baglandi: () => void;
};

const SayfaBaglami = createContext<Baglam | null>(null);
const bosKaydirma = () => {};
const bosKilit = () => {};

/** Gövdedeki dikey listenin `onScroll`'u: içerik en üstteyken aşağı çekiş sayfayı taşır. Sayfa dışında boş işlev. */
export const useSayfaKaydirma = () => useContext(SayfaBaglami)?.onScroll ?? bosKaydirma;
/** Sayfada aşağı çekmeyi kullanan işlev (sıralama) önceliği alır: başlarken true, biterken false. */
export const useSayfaKilidi = () => useContext(SayfaBaglami)?.kilitle ?? bosKilit;

/**
 * Gövdedeki dikey kaydırma görünümünü (ScrollView / FlatList) sarar: yerel jestini sayfanın çekiş jestine bağlar. Görünüm ayrıca
 * `onScroll={useSayfaKaydirma()}` ve `bounces={false}` almalı. Sayfa dışında çocuğu olduğu gibi döner.
 */
export function SayfaKaydirmasi({ children }: { children: ReactElement }) {
  const b = useContext(SayfaBaglami);
  const baglandi = b?.baglandi;
  useEffect(() => {
    baglandi?.();
    return () => baglandi?.();
  }, [baglandi]);
  if (!b) return children;
  return <GestureDetector gesture={b.jest}>{children}</GestureDetector>;
}

/** Sayfa gövdesinin dikey ScrollView'u: konumunu bildirir ve sayfanın çekiş jestine bağlıdır (en üstteyken aşağı çekiş sayfayı taşır). */
export function SayfaKaydirici({ onScroll, ref, ...p }: ScrollViewProps & { ref?: Ref<ScrollView> }) {
  const kaydirma = useSayfaKaydirma();
  return (
    <SayfaKaydirmasi>
      <ScrollView
        {...p}
        ref={ref}
        onScroll={(e) => {
          kaydirma(e);
          onScroll?.(e);
        }}
        scrollEventThrottle={16}
        bounces={false}
        overScrollMode="never"
      />
    </SayfaKaydirmasi>
  );
}

/**
 * #166 incelemesi: sayfa içindeki metin alanı — odaktayken sayfa çekişi kilitlenir (çok satırlı notun içinde aşağı sürüklemek
 * sayfayı kapatıp yazılanı kaybettirmesin); odak gidince ya da alan kalkınca kilit açılır.
 * #1200 KK7: düzenlenemez alan (`editable={false}`; ör. salt-okunur harcamanın tutarı) web'de fareyle tıklanınca da odak alır;
 * orada yazılacak bir şey yok, sayfa çekişi kilitlenmez.
 */
export function SayfaMetinAlani({ onFocus, onBlur, ...p }: TextInputProps) {
  const kilitle = useSayfaKilidi();
  const duzenlenir = p.editable !== false;
  useEffect(() => () => kilitle(false), [kilitle]);
  return (
    <TextInput
      {...p}
      onFocus={(e) => {
        if (duzenlenir) kilitle(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        kilitle(false);
        onBlur?.(e);
      }}
    />
  );
}

/** Bırakılan çekişin hızı px/ms (PanResponder ile aynı birim). */
export type Birakis = { dy: number; vy: number };

/**
 * Gövde çekiş jesti + sağlayıcı değeri. `onBasla` sayfa taşınmaya başlarken, `onCek(dy)` taşınırken (dy: taşımanın başladığı
 * noktadan bu yana, aşağı pozitif), `onBirak` bırakınca, `onIptal` jest kesilince çağrılır. Hepsi JS iş parçacığında.
 */
export function useIcerikCekme(o: { etkin: boolean; /** #1577 KK4: `CekmeTakibi.yalnizUstten`. */ yalnizUstten?: boolean; onBasla: () => void; onCek: (dy: number) => void; onBirak: (b: Birakis) => void; onIptal: () => void }) {
  const isleyici = useRef(o);
  useEffect(() => {
    isleyici.current = o;
  });
  const [ilkTakip] = useState(() => new CekmeTakibi(!!o.yalnizUstten));
  const takipRef = useRef(ilkTakip);
  const [jest] = useState(() => Gesture.Native());
  // Kaydırma görünümü her kurulup kalktığında artar; Pan bu sayede yerel jestin yeni etiketiyle yeniden kurulur.
  const [kaydiriciSurumu, setKaydiriciSurumu] = useState(0);
  const deger = useMemo<Baglam>(
    () => ({
      onScroll: (e) => {
        takipRef.current.icerikY = e.nativeEvent.contentOffset.y;
      },
      jest,
      kilitle: (k) => {
        takipRef.current.kilit = k;
      },
      baglandi: () => {
        takipRef.current.icerikY = 0;
        setKaydiriciSurumu((n) => n + 1);
      },
    }),
    [jest],
  );
  const etkin = o.etkin;
  // Ref'ler yalnız jest işleyicilerinin içinde okunur (render sırasında değil); lint zincirdeki kapanışları ayırt edemiyor.
  /* eslint-disable react-hooks/refs */
  const govde = useMemo<PanGesture>(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .enabled(etkin)
        .manualActivation(true)
        .simultaneousWithExternalGesture(jest)
        .onTouchesDown((e) => {
          const t = e.allTouches[0];
          if (t) takipRef.current.dokunma(t.absoluteX, t.absoluteY);
        })
        .onTouchesMove((e, yonetici) => {
          // Aktifken (sayfa taşınıyor) dokunuş hareketleri yok sayılır; yol onUpdate'te ölçülür.
          if (takipRef.current.aktif) return;
          const t = e.allTouches[0];
          if (!t || e.numberOfTouches > 1) {
            yonetici.fail();
            return;
          }
          const karar = takipRef.current.hareket(t.absoluteX, t.absoluteY);
          if (karar === 'birak') yonetici.fail();
          else if (karar === 'basla') yonetici.activate();
        })
        .onStart(() => isleyici.current.onBasla())
        .onUpdate((e) => isleyici.current.onCek(takipRef.current.yol(e.absoluteY)))
        .onEnd((e, basarili) => {
          if (basarili) isleyici.current.onBirak({ dy: takipRef.current.yol(e.absoluteY), vy: e.velocityY / 1000 });
          else isleyici.current.onIptal();
        })
        .onFinalize(() => takipRef.current.bitti()),
    // `kaydiriciSurumu`: kaydırma görünümü yeniden bağlanınca eşzamanlılık bağı yenilensin diye Pan yeniden kurulur.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [jest, etkin, kaydiriciSurumu],
  );
  /* eslint-enable react-hooks/refs */
  return { govde, deger };
}

export function SayfaCekmeSaglayici({ deger, children }: { deger: Baglam; children: ReactNode }) {
  return <SayfaBaglami.Provider value={deger}>{children}</SayfaBaglami.Provider>;
}

/** Modal alt sayfa: bu kadar aşağı çekilir ya da hızlı fırlatılırsa kapanır (sayfa yüksekliğinin %25'i, en az 80 px). */
export function kapatilsinMi(b: Birakis, yukseklik: number): boolean {
  return b.dy > Math.max(80, yukseklik * 0.25) || (b.vy > 1 && b.dy > 20);
}

/**
 * #164 KK7–8: Modal alt sayfanın kendisi (beyaz kutu). Tutamaktan ya da içeriğin herhangi bir yerinden aşağı çekilince sayfa
 * parmağı izler; yeterince çekilince (ya da fırlatılınca) aşağı kayıp `onKapat` çağrılır, değilse yerine yaylanır. Modal'ın
 * kökü `GestureHandlerRootView` olmalı (Android'de Modal ayrı pencere).
 * #921: açılınca alttan sekmeyen yayla (~300 ms) oturur; bırakılınca parmağın hızını devralarak yerine döner. Hareket
 * Reanimated ile UI iş parçacığında; hareketi azaltta kayma yok, kısa solma. Modal `HareketliModal` ile açılır.
 */
export function CekilenSayfa({
  onKapat,
  style,
  children,
  accessibilityViewIsModal,
  kilitli = false,
}: {
  onKapat: () => void;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  accessibilityViewIsModal?: boolean;
  /** #614 madde 7: kilitliyken (ör. gönderim sürerken) çekme jesti hiç başlamaz; sayfa kaymaz, geri yaylanmaz. */
  kilitli?: boolean;
}) {
  const azalt = useHareketiAzalt();
  // Açılıştaki karar sabit: ayar giriş sürerken değişirse sayfa yarıda kalmaz.
  const [ilkAzalt] = useState(azalt);
  const { height: pencere } = useWindowDimensions();
  const y = useSharedValue(0);
  const giris = useSharedValue(0);
  const olculen = useSharedValue(0);
  const yukseklik = useRef(0);
  // Üst bileşen kapatmazsa (ör. işlem sürerken) sayfa ekran dışında kalmasın: kısa süre sonra hâlâ kuruluysa yerine döner.
  const geriDonus = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (geriDonus.current) clearTimeout(geriDonus.current);
    },
    [],
  );
  useEffect(() => {
    giris.set(ilkAzalt ? withTiming(1, zamanlama(SURE.azalt, 'solma')) : withSpring(1, YAY));
  }, [ilkAzalt, giris]);

  const { govde, deger } = useIcerikCekme({
    etkin: !kilitli,
    onBasla: () => cancelAnimation(y),
    onCek: (dy) => y.set(dy),
    onBirak: (b) => {
      if (kapatilsinMi(b, yukseklik.current)) {
        // Sayfa aşağı iner ve Modal aynı anda solar (`HareketliModal`, 200 ms): toplam 200 ms, boş perde beklemez.
        y.set(withTiming(yukseklik.current + 40, zamanlama(SURE.kapanis, 'cikis')));
        onKapat();
        geriDonus.current = setTimeout(() => y.set(withSpring(0, YAY)), 500);
      }
      // Parmağın hızı (px/ms → px/sn) devralınır; yay hedefi geçmez.
      else y.set(withSpring(0, yayHizla(b.vy * 1000)));
    },
    onIptal: () => y.set(withSpring(0, YAY)),
  });
  const olc = (e: LayoutChangeEvent) => {
    yukseklik.current = e.nativeEvent.layout.height;
    olculen.set(e.nativeEvent.layout.height);
  };
  const hareket = useAnimatedStyle(() => {
    // Ölçü gelene kadar pencere yüksekliği: sayfa ilk karede ekranın altında kalır.
    const giristeKayma = ilkAzalt ? 0 : (1 - giris.value) * (olculen.value || pencere);
    return { opacity: ilkAzalt ? giris.value : 1, transform: [{ translateY: y.value + giristeKayma }] };
  });
  return (
    <GestureDetector gesture={govde}>
      <Animated.View style={[style, hareket]} onLayout={olc} collapsable={false} accessibilityViewIsModal={accessibilityViewIsModal}>
        <SayfaCekmeSaglayici deger={deger}>{children}</SayfaCekmeSaglayici>
      </Animated.View>
    </GestureDetector>
  );
}

export const modalKokuStili = StyleSheet.create({ kok: { flex: 1 } }).kok;
