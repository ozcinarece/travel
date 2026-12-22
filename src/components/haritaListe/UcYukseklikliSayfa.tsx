// #920 (UX önerileri kanvası r44 "Harita v33 · ONAYLI": `Harita_v33_Buyuk`, `Harita_v33_Yarim`, `Harita_v33_Secili`): tam ekran
// haritanın üstündeki üç yükseklikli alt sayfa — kısa (başlık + sekmeler), yarım (liste satırları), tam (yalnız liste) ve yer
// kartı. KK10: sürükleme UI iş parçacığında (Reanimated + Gesture Handler worklet'leri; JS iş parçacığına yalnız bırakınca
// varılan hal bildirilir). KK3: bırakınca en yakın yüksekliğe ortak sekmeyen yayla (`YAY`, parmağın hızını devralır) oturur;
// hızlı fırlatma bir üst / alt yüksekliğe götürür; liste yalnız tam yükseklikte kayar, en üstteyken aşağı çekmek sayfayı
// küçültür. "Hareketi azalt" açıkken yay yok, anında. KK7: sayfanın hemen üstündeki içerik (Konumum) sayfayla birlikte kalkar.
// KK8: sayfa ekranın altına değil, kabın ilk (klavyesiz) yüksekliğine göre yerleşir — Android'de klavye pencereyi küçültse de
// sayfa ve harita zıplamaz. #1440 KK1: web'de sürükleyip bırakınca tarayıcının gönderdiği `click` sayfanın içindeki düğmeye
// (tutamak, satır, kart) ulaşmaz (`surukleTiklamasi`): sürüklemenin oturttuğu yükseklik dokunma eylemiyle bozulmaz.
// #1459 KK1: parmakla sürüklemede `click` gelmez; bayrak bırakıştan kısa süre sonra kendiliğinden iner (`surukleTiklamasi`).
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector, type NativeGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, runOnJS, useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';

import { halSirasi, kartAcilirMi, kartKapanirMi, KART_ACMA_ESNEME, KART_ACMA_YOLU, oturmaHali33, sinirla33, type SayfaHali33, type Yukseklikler33 } from '@/features/yerler/haritaV33';
import { renk } from '@/theme';
import { YAY, useHareketiAzalt } from '@/ui/hareket';

import { useSurukleTiklamasiniYut } from './surukleTiklamasi';

/**
 * #1077 KK1 (kanvas r50 `Harita_v39_Kart`): dolu küçük kartın yüksekliği (pt) — ölçü gelene kadar; kart açılırken sayfa bir kez bu
 * yüksekliğe oturur, ölçü gelince aynı yere yakın kalır (görünür büyüme yok). Kartın ölçülerinden (`HaritaListe` `kartKap`,
 * `kartGovde`): üst dolgu 8 + tutamak 5 + 12; fotoğraf–bilgi satırı (fotoğraflı 72, fotoğrafsız ad 22 + 2 + iki 16'lık satır + 2 ≈ 60);
 * fotoğraflıda atıf satırı (10 aralık + 14 − 4); neden (10 aralık + iki satır × 19, kanvastaki gibi); 10 aralık + düğmeler 46 + alt
 * dolgu 12. Fotoğraflı 233 (öğeler 221 + 12 alt dolgu), fotoğrafsız 201. Kanvastaki ~200 pt kartın boyu değil, sayfa başı (560) ile
 * sekme çubuğu (760) arasındaki görünen alan; kanvasta kartın altı sekme çubuğunun altında kalır.
 */
export const KART_TAHMINI = { fotolu: 233, fotosuz: 201 } as const;
/** #1077 KK1: neden cümlesi yoksa kart bu kadar (pt) kısa: 10 aralık + iki satır × 19. */
export const KART_NEDEN_PAYI = 48;
/** #1077 KK1: açılan kartın yükseklik tahmini — fotoğraf (önbellekte yoksa yükleniyor sayılır: iskelet 72 pt, fotoğraflı) ve neden. */
export function kartTahmini(o: { foto: boolean; neden: boolean }): number {
  return (o.foto ? KART_TAHMINI.fotolu : KART_TAHMINI.fotosuz) - (o.neden ? 0 : KART_NEDEN_PAYI);
}
/** KK7 (kanvas `Harita_v33_Buyuk`): Konumum sayfanın 16 pt üstünde; yer kartında 10 pt (`Harita_v33_Secili`). */
const USTUNDE_ARA = 16;
const USTUNDE_ARA_KART = 10;
/** Sayfanın üstündeki düğmenin (Konumum) boyu: kanvas 44 pt. */
export const USTUNDE_BOY = 44;

type Props = {
  /** Kabın klavyesiz yüksekliği (pt): sayfa bunun altına göre yerleşir (KK8). */
  alan: number;
  yukseklik: Yukseklikler33;
  hal: SayfaHali33;
  onHal: (h: SayfaHali33) => void;
  /** Başlık (tutamak + "Merkezde 8 yer · Listende 1 ›" + sekmeler): buradan iki yöne sürüklenir; ölçüsü kısa yüksekliktir. */
  ust: ReactNode;
  onUstYukseklik: (h: number) => void;
  /** Yer kartının ölçülen yüksekliği (harita alt dolgusu için). */
  onKartYukseklik?: (h: number) => void;
  /** Liste: tam yükseklikte kayar. `kaydirma` listenin dikey konumu (UI iş parçacığında), `jest` listenin yerel jesti. */
  govde: (o: { kaydirilabilir: boolean; kaydirma: SharedValue<number>; jest: NativeGesture }) => ReactNode;
  /**
   * KK5: yer kartı — verilince sayfa karta döner; kapanınca önceki yüksekliğe. Aşağı çekip bırakmak kartı kapatır; #964 KK5:
   * yukarı çekip bırakmak (`onYukari`) büyük yer sayfasını açar, kart yerine oturur.
   */
  kart: { icerik: ReactNode; onKapat: () => void; onYukari?: () => void; /** #1077 KK1: açılışta yükseklik tahmini (pt; `kartTahmini`). */ tahmin?: number; /** #1129 KK6: kartın yeri; değişince yükseklik yeni kartın tahmininden başlar. */ kimlik?: string } | null;
  /** KK7: sayfanın hemen üstünde, sağda (Konumum). Tam yükseklikte gizli. */
  ustunde?: ReactNode;
  /** #1300 KK3: üstte modal bir katman (bölge seçici) açıkken sayfa Android ekran okuyucusundan gizlenir. */
  erisimGizli?: boolean;
};

/**
 * #965: memo'lu — ekran (HaritaListe) harita kaydırıldıkça yeniden çizilir; sayfanın prop'ları (başlık, kart, liste gövdesi)
 * değişmedikçe sayfa, sekmeler ve liste yeniden çizilmez. Sürükleme zaten UI iş parçacığında (KK10).
 */
export const UcYukseklikliSayfa = memo(function UcYukseklikliSayfa({ alan, yukseklik, hal, onHal, ust, onUstYukseklik, onKartYukseklik, govde, kart, ustunde, erisimGizli = false }: Props) {
  const azalt = useHareketiAzalt();
  const kartAcik = !!kart;
  const [kartH, setKartH] = useKartYuksekligi(kart?.kimlik ?? (kartAcik ? '' : null), kart?.tahmin ?? KART_TAHMINI.fotolu);
  const hedef = kartAcik ? kartH : yukseklik[hal];

  const gorunur = useSharedValue(hedef);
  /** Son oturma hedefi: bırakınca worklet'in başlattığı yay JS'teki hal değişimiyle yeniden başlamasın (hız korunur). */
  const sonHedef = useSharedValue(hedef);
  const y = useSharedValue(yukseklik);
  const halSV = useSharedValue(halSirasi(hal));
  const azaltSV = useSharedValue(azalt);
  const kartBas = useSharedValue(0);
  const tasiyor = useSharedValue(false);
  const kaydirma = useSharedValue(0);
  const kartSV = useSharedValue(kartAcik);
  /** #1440: son işaretçi basışında sürükleme etkinleşti mi (web'de ardından gelen `click` yutulur). */
  const suruklendi = useSharedValue(false);
  const sayfaRef = useRef<View>(null);
  useSurukleTiklamasiniYut(sayfaRef, suruklendi);
  useEffect(() => {
    y.set(yukseklik);
    halSV.set(halSirasi(hal));
    azaltSV.set(azalt);
    kartSV.set(kartAcik);
  }, [yukseklik, hal, azalt, kartAcik, y, halSV, azaltSV, kartSV]);

  // Hal, kart ya da ölçüler değişince hedefe otur (bırakışın başlattığı yay aynı hedefteyse dokunulmaz).
  useEffect(() => {
    if (sonHedef.get() === hedef && !azalt) return;
    sonHedef.set(hedef);
    if (azalt) {
      cancelAnimation(gorunur);
      gorunur.set(hedef);
    } else gorunur.set(withSpring(hedef, YAY));
  }, [hedef, azalt, gorunur, sonHedef]);

  // Jestler her çizimde yeniden kurulmasın: kartın kapatma işlevi ve hal bildirimi ref'ten okunur.
  const cagrilar = useRef({ onHal, kapat: kart?.onKapat, yukari: kart?.onYukari });
  useEffect(() => {
    cagrilar.current = { onHal, kapat: kart?.onKapat, yukari: kart?.onYukari };
  });
  const halBildir = useCallback((h: SayfaHali33) => cagrilar.current.onHal(h), []);
  const kartiKapat = useCallback(() => cagrilar.current.kapat?.(), []);
  const kartiAc = useCallback(() => cagrilar.current.yukari?.(), []);

  // Paylaşılan değerler yalnız worklet'lerin içinde okunur (çizimde değil); lint zincirdeki kapanışları ayırt edemiyor.
  /* eslint-disable react-hooks/refs */
  const jestler = useMemo(() => {
    const otur = (h: SayfaHali33, hiz: number) => {
      'worklet';
      const yer = y.get()[h];
      sonHedef.set(yer);
      gorunur.set(azaltSV.get() ? yer : withSpring(yer, { ...YAY, velocity: hiz }));
      runOnJS(halBildir)(h);
    };
    const liste = Gesture.Native();
    const ustPan = Gesture.Pan()
      .activeOffsetY([-8, 8])
      .failOffsetX([-20, 20])
      .onBegin(() => {
        suruklendi.set(false);
      })
      .onStart(() => {
        suruklendi.set(true);
        cancelAnimation(gorunur);
      })
      .onChange((e) => {
        gorunur.set(sinirla33(gorunur.get() - e.changeY, y.get()));
      })
      .onEnd((e) => {
        otur(oturmaHali33(gorunur.get(), -e.velocityY, y.get()), -e.velocityY);
      });
    // Gövde: kısa ve yarımda sayfayı taşır (liste kaymaz); tamda yalnız liste en üstteyken aşağı çekiş sayfayı küçültür.
    const govdePan = Gesture.Pan()
      .activeOffsetY([-8, 8])
      .failOffsetX([-20, 20])
      .simultaneousWithExternalGesture(liste)
      .onBegin(() => {
        suruklendi.set(false);
      })
      .onStart(() => {
        tasiyor.set(halSV.get() !== 2);
        suruklendi.set(tasiyor.get());
        if (tasiyor.get()) cancelAnimation(gorunur);
      })
      .onChange((e) => {
        if (!tasiyor.get()) {
          if (!(halSV.get() === 2 && kaydirma.get() <= 0 && e.changeY > 0)) return;
          tasiyor.set(true);
          suruklendi.set(true);
          cancelAnimation(gorunur);
        }
        gorunur.set(sinirla33(gorunur.get() - e.changeY, y.get()));
      })
      .onEnd((e) => {
        if (tasiyor.get()) otur(oturmaHali33(gorunur.get(), -e.velocityY, y.get()), -e.velocityY);
        tasiyor.set(false);
      });
    const kartPan = Gesture.Pan()
      .activeOffsetY([-8, 8])
      .failOffsetX([-20, 20])
      .onBegin(() => {
        suruklendi.set(false);
      })
      .onStart(() => {
        suruklendi.set(true);
        cancelAnimation(gorunur);
        kartBas.set(sonHedef.get());
      })
      .onChange((e) => {
        // #964 KK5: yukarı da çekilebilir (en çok açma yolunun 1,5 katı; bırakınca kart yerine oturur).
        gorunur.set(Math.max(0, Math.min(kartBas.get() + KART_ACMA_YOLU * KART_ACMA_ESNEME, gorunur.get() - e.changeY)));
      })
      .onEnd((e) => {
        if (kartKapanirMi(kartBas.get() - gorunur.get(), e.velocityY)) {
          // Kapanış: önceki yüksekliğe JS'teki hal değişimi oturtur (sonHedef karttan farklı olsun).
          sonHedef.set(-1);
          runOnJS(kartiKapat)();
          return;
        }
        // #964 KK5: yukarı çekip bırakmak büyük yer sayfasını açar (kart altta yerine döner).
        if (kartAcilirMi(gorunur.get() - kartBas.get(), -e.velocityY)) runOnJS(kartiAc)();
        gorunur.set(azaltSV.get() ? kartBas.get() : withSpring(kartBas.get(), YAY));
      });
    return { liste, ustPan, govdePan, kartPan };
  }, [halBildir, kartiKapat, kartiAc, gorunur, sonHedef, y, halSV, azaltSV, kartBas, tasiyor, kaydirma, suruklendi]);
  /* eslint-enable react-hooks/refs */

  const sayfaStili = useAnimatedStyle(() => ({ transform: [{ translateY: alan - gorunur.get() }] }));
  const ustundeStili = useAnimatedStyle(() => ({
    transform: [{ translateY: alan - gorunur.get() - (kartSV.get() ? USTUNDE_ARA_KART : USTUNDE_ARA) - USTUNDE_BOY }],
    opacity: gorunur.get() > y.get().yarim + 4 ? 0 : 1,
  }));

  return (
    <>
      {ustunde ? (
        // Sayfanın kardeşi (Android'de ebeveyn sınırı dışındaki görünüm dokunma almaz); sayfayla aynı ötelemeyle kalkar.
        <Animated.View
          testID="v33-ustunde"
          style={[s.ustunde, ustundeStili]}
          pointerEvents={hal === 'tam' && !kartAcik ? 'none' : 'box-none'}
          // #1324 KK4: iOS'ta da `erisimGizli`'ye bakar (Android'deki `importantForAccessibility` gibi); Modal dışında da gizli.
          accessibilityElementsHidden={erisimGizli || (hal === 'tam' && !kartAcik)}
          importantForAccessibility={erisimGizli || (hal === 'tam' && !kartAcik) ? 'no-hide-descendants' : 'auto'}>
          {ustunde}
        </Animated.View>
      ) : null}
      <Animated.View
        ref={sayfaRef}
        testID="v33-sayfa"
        style={[s.sayfa, { height: Math.max(yukseklik.tam, hedef) }, sayfaStili]}
        // #1338 KK5: iOS'ta da `erisimGizli`'ye bakar (Android'deki `importantForAccessibility` gibi; #1324 KK4 Konumum ile aynı).
        accessibilityElementsHidden={erisimGizli}
        importantForAccessibility={erisimGizli ? 'no-hide-descendants' : 'auto'}>
        {/* Kart açıkken liste kurulu kalır (kaydırma yeri kaybolmaz), yalnız gizlenir. */}
        <View
          style={[s.dolgu, kartAcik && s.gizli]}
          accessibilityElementsHidden={kartAcik}
          importantForAccessibility={kartAcik ? 'no-hide-descendants' : 'auto'}>
          <GestureDetector gesture={jestler.ustPan}>
            <View
              collapsable={false}
              onLayout={(e) => {
                const h = e.nativeEvent.layout.height;
                if (h > 0) onUstYukseklik(h);
              }}>
              {ust}
            </View>
          </GestureDetector>
          <GestureDetector gesture={jestler.govdePan}>
            <View style={s.dolgu} collapsable={false}>
              {govde({ kaydirilabilir: hal === 'tam' && !kartAcik, kaydirma, jest: jestler.liste })}
            </View>
          </GestureDetector>
        </View>
        {kart ? (
          // #1129 KK6: yeni yerin kartı yeni görünüm — boyu öncekiyle aynı olsa da `onLayout` gelir, sayfa tahminde takılmaz.
          <GestureDetector key={kart.kimlik ?? 'kart'} gesture={jestler.kartPan}>
            <View
              testID="v33-kart"
              collapsable={false}
              style={s.kart}
              onLayout={(e) => {
                const h = e.nativeEvent.layout.height;
                if (h > 0) {
                  setKartH(h);
                  onKartYukseklik?.(h);
                }
              }}>
              {kart.icerik}
            </View>
          </GestureDetector>
        ) : null}
      </Animated.View>
    </>
  );
});

/**
 * Kartın ölçülen yüksekliği (ölçü gelene kadar tahmin); yarım pt'lik ölçü oynaması yeniden çizdirmez. #1077 KK1: kart her açılışta
 * önceki kartın ölçüsünden değil, bu kartın tahmininden başlar (aynı çizimde; sayfa bir kez oturur). #1129 KK6: açık kart başka bir
 * yere geçince de (`kimlik`; null: kart kapalı). Ölçünün yeniden gelmesi için kart görünümü kimlikle yeniden kurulur (aşağıda `key`).
 */
function useKartYuksekligi(kimlik: string | null, tahmin: number): [number, (n: number) => void] {
  const [deger, setDeger] = useState(tahmin);
  const [oncekiKimlik, setOncekiKimlik] = useState(kimlik);
  if (kimlik !== oncekiKimlik) {
    setOncekiKimlik(kimlik);
    if (kimlik !== null) setDeger(tahmin);
  }
  return [deger, (n: number) => setDeger((d) => (Math.abs(d - n) < 0.5 ? d : n))];
}

const s = StyleSheet.create({
  // Kanvas: beyaz, üst köşeler 22, gölge 0 -4 18 rgba(14,20,48,.14).
  sayfa: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    backgroundColor: renk.zemin,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    shadowColor: renk.metin,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.14,
    shadowRadius: 18,
    elevation: 12,
    zIndex: 6,
  },
  dolgu: { flex: 1 },
  gizli: { display: 'none' },
  kart: { position: 'absolute', left: 0, right: 0, top: 0 },
  ustunde: { position: 'absolute', top: 0, right: 16, zIndex: 5 },
});
