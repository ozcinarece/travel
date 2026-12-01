// #921 KK1 · KK2 · KK5: uygulamadaki her Modal bu sarmalayıcıdan açılır. RN `Modal`'ın kendi `slide`/`fade` hareketi platforma göre
// değişir, süresi ayarlanmaz ve perde (karartma) sayfayla birlikte kayar. Burada Modal hareketsiz açılır; hareketi Reanimated
// UI iş parçacığında yapar: perde 200 ms solarak gelir, sayfa sekmeyen yayla (~300 ms) alttan oturur (`CekilenSayfa`),
// kapanırken hepsi 200 ms solarak gider. Hareketi azaltta kayma ve yay yok, yalnız kısa solma.
import { useEffect, useState, type ReactNode } from 'react';
import { Modal, StyleSheet, useWindowDimensions, type ColorValue, type ModalProps } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { SURE, YAY, useHareketiAzalt, zamanlama } from '@/ui/hareket';

/**
 * `sayfa`: alttan açılan sayfa — içerikte `CekilenSayfa` kendisi yayla girer, perde solar (varsayılan).
 * `solma`: ortada pencere ya da tam ekran önizleme — içerik 200 ms solarak gelir.
 * `tamEkran`: tam ekran sayfa — içerik alttan yayla gelir.
 */
export type ModalTuru = 'sayfa' | 'solma' | 'tamEkran';

type Props = Omit<ModalProps, 'animationType' | 'transparent'> & {
  tur?: ModalTuru;
  /** Perde (karartma) rengi; içerikteki perde görünümü yalnız düzeni taşır, rengi burada solarak gelir. Yoksa perde yok. */
  perde?: ColorValue;
  children: ReactNode;
};

export function HareketliModal({ visible = true, tur = 'sayfa', perde, children, ...p }: Props) {
  // Kapanış hareketi bitene kadar Modal açık kalır; dokunuşlar o sırada geçmez (görünüm `pointerEvents: none`).
  const [acik, setAcik] = useState(visible);
  const [oncekiGorunur, setOncekiGorunur] = useState(visible);
  if (visible !== oncekiGorunur) {
    setOncekiGorunur(visible);
    if (visible) setAcik(true);
  }
  const saydamlik = useSharedValue(1);
  useEffect(() => {
    if (visible) {
      saydamlik.set(1);
      return;
    }
    if (!acik) return;
    saydamlik.set(
      withTiming(0, zamanlama(SURE.kapanis, 'solma'), (bitti) => {
        // `runOnJS` (Reanimated): jest taklidinde eşzamanlı; `scheduleOnRN` taklidi mikro görevle act dışına düşüyor.
        if (bitti) runOnJS(setAcik)(false);
      }),
    );
  }, [visible, acik, saydamlik]);
  const kapanisStili = useAnimatedStyle(() => ({ opacity: saydamlik.value }));
  return (
    <Modal {...p} visible={acik} transparent animationType="none">
      <Animated.View style={[s.kok, { pointerEvents: visible ? 'auto' : 'none' }, kapanisStili]}>
        <ModalIcerigi tur={tur} perde={perde}>
          {children}
        </ModalIcerigi>
      </Animated.View>
    </Modal>
  );
}

/** Modal her açıldığında yeniden kurulur; giriş hareketi kurulunca başlar. */
function ModalIcerigi({ tur, perde, children }: { tur: ModalTuru; perde?: ColorValue; children: ReactNode }) {
  const azalt = useHareketiAzalt();
  // Açılıştaki karar sabit: ayar hareket sürerken değişirse hareket yarıda kalmaz.
  const [ilkAzalt] = useState(azalt);
  const { height: pencere } = useWindowDimensions();
  const perdeDeger = useSharedValue(0);
  const giris = useSharedValue(tur === 'sayfa' ? 1 : 0);
  useEffect(() => {
    perdeDeger.set(withTiming(1, zamanlama(SURE.karartma, 'solma')));
    if (tur === 'solma' || (tur === 'tamEkran' && ilkAzalt)) giris.set(withTiming(1, zamanlama(ilkAzalt ? SURE.azalt : SURE.karartma, 'solma')));
    else if (tur === 'tamEkran') giris.set(withSpring(1, YAY));
  }, [tur, ilkAzalt, perdeDeger, giris]);
  const perdeStili = useAnimatedStyle(() => ({ opacity: perdeDeger.value }));
  const kaymali = tur === 'tamEkran' && !ilkAzalt;
  const girisStili = useAnimatedStyle(() => (kaymali ? { transform: [{ translateY: (1 - giris.value) * pencere }] } : { opacity: giris.value }));
  return (
    <>
      {perde ? <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: perde, pointerEvents: 'none' }, perdeStili]} /> : null}
      {tur === 'sayfa' ? children : <Animated.View style={[s.kok, girisStili]}>{children}</Animated.View>}
    </>
  );
}

const s = StyleSheet.create({
  kok: { flex: 1 },
});
