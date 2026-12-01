// #921 KK1 · KK3 · KK5: uygulamadaki her modal ve alt sayfa bu sarmalayıcıyla açılır; RN `Modal`'ın kendi `slide` / `fade`
// geçişi (platforma göre değişen süre ve his) kullanılmaz. Hareket Reanimated ile UI iş parçacığında, değerler `@/lib/hareket`:
// - `alttan`: arka plan karartması 200 ms solar; sayfa (`CekilenSayfa` ya da `ModalSayfa`) sekmeyen yayla ~300 ms'de oturur.
//   Kapanırken sayfa 200 ms'de aşağı iner, karartma solar, sonra Modal kalkar.
// - `solma`: tüm içerik 200 ms solarak gelir ve gider (tam ekran foto önizleme).
// Hareketi azalt açıkken kayma ve yay yok: sayfa ve karartma 150 ms solar.
// Üst bileşen modalı `visible` ile kapatırsa çıkış oynar; modal ağaçtan doğrudan kaldırılırsa (koşullu çizim) çıkış oynamaz.
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, StyleSheet, View, useWindowDimensions, type KeyboardAvoidingViewProps, type ModalProps, type ViewProps } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useHareketiAzalt, YAY, ZAMAN } from '@/lib/hareket';

export type ModalGecisiTuru = 'alttan' | 'solma';

type Baglam = {
  /** Karartmanın (ve azaltılmış / solma halinde içeriğin) görünürlüğü, 0–1. */
  gorunurluk: SharedValue<number>;
  /** Sayfanın aşağı kayması (px); 0 = yerinde. */
  kayma: SharedValue<number>;
  /** Kayma yerine solma (hareketi azalt). */
  azalt: boolean;
  /** Sayfa ölçüldü: ilk ölçüde giriş yayı başlar. */
  olc: (yukseklik: number) => void;
};

const ModalGecisi = createContext<Baglam | null>(null);

/** Modalın içindeki sayfa geçişi; modal dışında `null` (sayfa hareketsiz çizilir). */
export const useModalGecisi = () => useContext(ModalGecisi);

type Props = Pick<ModalProps, 'visible' | 'onRequestClose' | 'onShow' | 'onDismiss' | 'statusBarTranslucent'> & {
  gecis?: ModalGecisiTuru;
  children: ReactNode;
};

export function HareketliModal({ visible = true, gecis = 'alttan', onRequestClose, onShow, onDismiss, statusBarTranslucent, children }: Props) {
  const azalt = useHareketiAzalt();
  const { height } = useWindowDimensions();
  const [acik, setAcik] = useState(!!visible);
  const gorunurluk = useSharedValue(0);
  // Ölçüden önce sayfa ekranın altında bekler (ilk karede yerinde görünüp sıçramaz).
  const kayma = useSharedValue(azalt ? 0 : height);
  const yukseklik = useRef(0);
  const girisBekliyor = useRef(true);
  const kaymali = gecis === 'alttan' && !azalt;

  if (visible && !acik) setAcik(true);

  useEffect(() => {
    if (visible) {
      girisBekliyor.current = true;
      gorunurluk.set(withTiming(1, azalt ? ZAMAN.azaltilmis : ZAMAN.karartmaGiris));
      if (!kaymali) kayma.set(0);
      else if (yukseklik.current > 0) {
        // Yeniden açılış (sayfa zaten ölçülü): ölçüyü beklemeden yay.
        girisBekliyor.current = false;
        kayma.set(withSpring(0, YAY.sayfa));
      }
      return;
    }
    // Kapanış: sayfa aşağı iner, karartma solar; karartma bitince Modal kalkar. Hiç açılmadıysa iş yok. Arada yeniden
    // açılırsa solma yarıda kesilir (`bitti` false), modal kalkmaz.
    if (!acik) return;
    if (kaymali) kayma.set(withTiming(yukseklik.current || height, ZAMAN.sayfaCikis));
    gorunurluk.set(
      withTiming(0, azalt ? ZAMAN.azaltilmis : ZAMAN.karartmaCikis, (bitti) => {
        if (bitti) scheduleOnRN(setAcik, false);
      }),
    );
    // Yalnız açık/kapalı değişince; azalt ve ölçü anlık okunur.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const kaymaliRef = useRef(kaymali);
  useEffect(() => {
    kaymaliRef.current = kaymali;
  }, [kaymali]);
  const baglam = useMemo<Baglam>(
    () => ({
      gorunurluk,
      kayma,
      azalt: !kaymali,
      olc: (h: number) => {
        if (!(h > 0)) return;
        yukseklik.current = h;
        if (!girisBekliyor.current || !kaymaliRef.current) return;
        girisBekliyor.current = false;
        kayma.set(h);
        kayma.set(withSpring(0, YAY.sayfa));
      },
    }),
    [gorunurluk, kayma, kaymali],
  );

  const solmaStil = useAnimatedStyle(() => ({ opacity: gorunurluk.value }));

  return (
    <Modal visible={acik} transparent animationType="none" onRequestClose={onRequestClose} onShow={onShow} onDismiss={onDismiss} statusBarTranslucent={statusBarTranslucent}>
      <ModalGecisi.Provider value={baglam}>
        {gecis === 'solma' ? <Animated.View style={[s.kok, solmaStil]}>{children}</Animated.View> : children}
      </ModalGecisi.Provider>
    </Modal>
  );
}

/**
 * Modalın arka plan karartması: verilen stilin `backgroundColor`'ı ayrı bir katmanda solarak gelir; içindekiler (kapatma
 * alanı, sayfa) solmaz. `klavye` verilirse kap `KeyboardAvoidingView` olur (yazı alanlı sayfalar). Modal dışında düz kap gibi.
 */
export function ModalPerde({ style, children, klavye, ...p }: KeyboardAvoidingViewProps & { klavye?: boolean }) {
  const b = useModalGecisi();
  const { backgroundColor, ...kalan } = StyleSheet.flatten(style) ?? {};
  const gorunurluk = b?.gorunurluk;
  const perdeStil = useAnimatedStyle(() => ({ opacity: gorunurluk ? gorunurluk.value : 1 }));
  const icerik = (
    <>
      {backgroundColor ? <Animated.View style={[StyleSheet.absoluteFill, s.gecirgen, { backgroundColor }, perdeStil]} /> : null}
      {children}
    </>
  );
  if (klavye)
    return (
      <KeyboardAvoidingView {...p} style={kalan}>
        {icerik}
      </KeyboardAvoidingView>
    );
  return (
    <View {...p} style={kalan}>
      {icerik}
    </View>
  );
}

/** Sayfanın giriş/çıkış stili (`CekilenSayfa` ve `ModalSayfa` kullanır): yayla kayma ya da (azaltılmış) solma. */
export function useSayfaGecisStili(ek?: SharedValue<number>) {
  const b = useModalGecisi();
  const kayma = b?.kayma;
  const gorunurluk = b?.gorunurluk;
  const solma = !!b?.azalt;
  return useAnimatedStyle(() => ({
    opacity: solma && gorunurluk ? gorunurluk.value : 1,
    transform: [{ translateY: (solma || !kayma ? 0 : kayma.value) + (ek ? ek.value : 0) }],
  }));
}

/** Çekilmeyen modal içeriği (ör. tam ekran Plan hazır): alttan yayla gelir. */
export function ModalSayfa({ style, children, onLayout, ...p }: ViewProps) {
  const b = useModalGecisi();
  const stil = useSayfaGecisStili();
  return (
    <Animated.View
      {...p}
      style={[style, stil]}
      onLayout={(e) => {
        b?.olc(e.nativeEvent.layout.height);
        onLayout?.(e);
      }}>
      {children}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  kok: { flex: 1 },
  gecirgen: { pointerEvents: 'none' },
});
