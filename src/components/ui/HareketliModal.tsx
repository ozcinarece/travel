// #921 KK1 · KK2 · KK5: uygulamadaki her Modal bu sarmalayıcıdan açılır. RN `Modal`'ın kendi `slide`/`fade` hareketi platforma göre
// değişir, süresi ayarlanmaz ve perde (karartma) sayfayla birlikte kayar. Burada Modal hareketsiz açılır; hareketi Reanimated
// UI iş parçacığında yapar: perde 200 ms solarak gelir, sayfa sekmeyen yayla (~300 ms) alttan oturur (`CekilenSayfa`),
// kapanırken hepsi 200 ms solarak gider. Hareketi azaltta kayma ve yay yok, yalnız kısa solma.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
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

export function HareketliModal({ visible = true, tur = 'sayfa', perde, children, onShow, ...p }: Props) {
  // Kapanış hareketi bitene kadar Modal açık kalır; dokunuşlar o sırada geçmez (görünüm `pointerEvents: none`).
  const [acik, setAcik] = useState(visible);
  const [oncekiGorunur, setOncekiGorunur] = useState(visible);
  if (visible !== oncekiGorunur) {
    setOncekiGorunur(visible);
    if (visible) setAcik(true);
  }
  // Son `visible`: kapanış bittiğinde modal bu arada yeniden açıldıysa kapatılmaz (yarış).
  const gorunurRef = useRef(visible);
  useEffect(() => {
    gorunurRef.current = visible;
  }, [visible]);
  const saydamlik = useSharedValue(1);
  useEffect(() => {
    if (visible) {
      saydamlik.set(1);
      return;
    }
    if (!acik) return;
    const kapat = () => setAcik((a) => (gorunurRef.current ? a : false));
    saydamlik.set(
      withTiming(0, zamanlama(SURE.kapanis, 'solma'), (bitti) => {
        // `runOnJS` (Reanimated): jest taklidinde eşzamanlı; `scheduleOnRN` taklidi mikro görevle act dışına düşüyor.
        if (bitti) runOnJS(kapat)();
      }),
    );
  }, [visible, acik, saydamlik]);
  const kapanisStili = useAnimatedStyle(() => ({ opacity: saydamlik.value }));
  // `onShow` giriş hareketi bitince çağrılır (ör. PlanHazır'ın otomatik paylaşımı sayfa kayarken açılmasın): hem yerel
  // `onShow` gelmiş hem giriş bitmiş olmalı. Her açılışta `ModalIcerigi` yeniden kurulur ve durumu sıfırlar.
  const gosterim = useRef<{ yerel: boolean; olay?: Parameters<NonNullable<ModalProps['onShow']>>[0]; giris: boolean; cagrildi: boolean }>({ yerel: false, giris: false, cagrildi: false });
  const onShowRef = useRef(onShow);
  useEffect(() => {
    onShowRef.current = onShow;
  }, [onShow]);
  const gosterildiyse = useCallback(() => {
    const g = gosterim.current;
    if (!g.yerel || !g.giris || g.cagrildi) return;
    g.cagrildi = true;
    onShowRef.current?.(g.olay as Parameters<NonNullable<ModalProps['onShow']>>[0]);
  }, []);
  const girisBasladi = useCallback(() => {
    gosterim.current.giris = false;
    gosterim.current.cagrildi = false;
  }, []);
  const girisBitti = useCallback(() => {
    gosterim.current.giris = true;
    gosterildiyse();
  }, [gosterildiyse]);
  const yerelGosterildi: ModalProps['onShow'] = (olay) => {
    gosterim.current.yerel = true;
    gosterim.current.olay = olay;
    gosterildiyse();
  };
  // Modal kapanınca yerel gösterim de sıfırlanır (yeniden açılışta `onShow` yeniden beklenir).
  useEffect(() => {
    if (!acik) gosterim.current.yerel = false;
  }, [acik]);
  return (
    <Modal {...p} onShow={onShow ? yerelGosterildi : undefined} visible={acik} transparent animationType="none">
      <Animated.View style={[s.kok, { pointerEvents: visible ? 'auto' : 'none' }, kapanisStili]}>
        <ModalIcerigi tur={tur} perde={perde} onBasla={girisBasladi} onBitti={girisBitti}>
          {children}
        </ModalIcerigi>
      </Animated.View>
    </Modal>
  );
}

/** Modal her açıldığında yeniden kurulur; giriş hareketi kurulunca başlar. */
function ModalIcerigi({ tur, perde, children, onBasla, onBitti }: { tur: ModalTuru; perde?: ColorValue; children: ReactNode; onBasla: () => void; onBitti: () => void }) {
  const azalt = useHareketiAzalt();
  // Açılıştaki karar sabit: ayar hareket sürerken değişirse hareket yarıda kalmaz.
  const [ilkAzalt] = useState(azalt);
  const { height: pencere } = useWindowDimensions();
  const perdeDeger = useSharedValue(0);
  const giris = useSharedValue(0);
  useEffect(() => {
    onBasla();
    const bitince = (bitti?: boolean) => {
      'worklet';
      if (bitti) runOnJS(onBitti)();
    };
    perdeDeger.set(withTiming(1, zamanlama(SURE.karartma, 'solma')));
    // `sayfa`: içerikteki `CekilenSayfa` kendi yayıyla girer; `giris` yalnız aynı sürede bittiğini bildirir.
    if (tur === 'sayfa') giris.set(withTiming(1, zamanlama(ilkAzalt ? SURE.azalt : SURE.sayfa, 'solma'), bitince));
    else if (tur === 'solma' || ilkAzalt) giris.set(withTiming(1, zamanlama(ilkAzalt ? SURE.azalt : SURE.karartma, 'solma'), bitince));
    else giris.set(withSpring(1, YAY, bitince));
  }, [tur, ilkAzalt, perdeDeger, giris, onBasla, onBitti]);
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

/**
 * #921: koşullu çizilen modal (`{x ? <Sayfa /> : null}`) kalkınca kapanış hareketi oynayamaz. Üst bileşen bunu kullanır: `son`
 * son dolu değeri tutar (sayfa kapanırken içerik boşalmaz), `acik` modalın `visible`'ı, `anahtar` her yeni açılışta artar
 * (bileşen `key`'i: yeni açılış temiz durumla kurulur).
 */
export function useKapanisTutucu<T>(deger: T | null | undefined, secenek?: { birak?: boolean }): { son: T | null; acik: boolean; anahtar: number } {
  const [durum, setDurum] = useState<{ son: T | null; anahtar: number }>({ son: deger ?? null, anahtar: 0 });
  const [onceki, setOnceki] = useState(deger);
  if (deger !== onceki) {
    setOnceki(deger);
    if (deger != null) setDurum((d) => ({ son: deger, anahtar: onceki == null ? d.anahtar + 1 : d.anahtar }));
  }
  // #939 öz-inceleme: `birak` → kapanış bitince son değer bırakılır, sayfa çizimden kalkar (gizli sayfanın sorguları ve
  // odak etkileri sürmez).
  const birak = !!secenek?.birak;
  const kapali = deger == null && durum.son != null;
  useEffect(() => {
    if (!birak || !kapali) return;
    const z = setTimeout(() => setDurum((d) => ({ ...d, son: null })), SURE.kapanis + 100);
    return () => clearTimeout(z);
  }, [birak, kapali]);
  return { son: deger ?? durum.son, acik: deger != null, anahtar: durum.anahtar };
}

const s = StyleSheet.create({
  kok: { flex: 1 },
});
