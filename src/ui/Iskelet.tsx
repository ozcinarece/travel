// #1000 (#921 KK4'ün ayrı işi; UX önerileri kanvası r49 `Iskelet_v49_Kesfet` · `Iskelet_v49_Gezilerim` ve "İskelet v49
// kuralları" notu): yükleme iskeleti. Tek ortak blok (`IskeletBlok`), ne zaman görüneceği (`useIskelet`: 300 ms eşiği, tek
// seferde kalkma), birlikte atan nabız (`IskeletKapsayici` + `IskeletNabzi`) ve içeriğin yerinde solarak gelişi (`IskeletIcerik`).
// Ekranlar blokları kanvastaki ölçülerle dizer (`KesfetIskeleti`, `GezilerimIskeleti`); renk, süre ve köşe kuralı buradan.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, Text, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';

import { iskelet } from '@/theme';

import { FotoSolmaSuresi, ISKELET, iskeletIcerikGirisi, nabizAnimasyonu, useHareketiAzalt } from './hareket';

// ——— Ne zaman görünür (KK2) ———

/** `bekle`: veri bekleniyor ama eşik dolmadı (iskelet yok); `iskelet`: bloklar görünür; `icerik`: veri geldi. */
export type IskeletEvresi = 'bekle' | 'iskelet' | 'icerik';

/** React Query sonucu gibi: `isLoading` (ilk yükleme sürüyor). Kapalı (`enabled: false`) sorgu beklenmez. */
type Sorgu = { isLoading: boolean };

/** Ekranın bütün sorgularından biri bile ilk yüklemedeyse ekran bekliyor. */
export function sorgularBekleniyor(...sorgular: (Sorgu | boolean | undefined)[]): boolean {
  return sorgular.some((s) => (typeof s === 'object' ? s.isLoading === true : s === true));
}

/**
 * Ekranın onsuz çizilemeyeceği sorgu (Gezilerim'in gezi listesi): veri yok ve hata da yoksa beklenir. `isLoading` yetmez:
 * kapalı sorgu (hesapsız oturum) ya da çevrimdışı bekletilen sorgu (`fetchStatus: 'paused'`) `isLoading` değildir ama ekranda
 * gösterilecek bir şey yoktur; bu sürede de iskelet (nabız atabilir), boş ekran değil.
 */
export function veriBekleniyor(sorgu: { data?: unknown; isError?: boolean }): boolean {
  return sorgu.data === undefined && !sorgu.isError;
}

/**
 * KK2: veri `ISKELET.esik` (300 ms) içinde gelirse iskelet hiç görünmez (`bekle` → `icerik`, solma yok). Gelmezse `iskelet`;
 * `yukleniyor` (ekranın bütün sorguları) bitince tek seferde `icerik` ve içerik solarak gelir (`solarak`). İçerik bir kez
 * göründükten sonra iskelet geri gelmez (yenileme kendi göstergesiyle).
 *
 * #1000 Ürün cevabı 3 (KK2'nin tek istisnası): `ustSinir` verilirse ekran en çok `ISKELET.ustSinir` (3 sn) tek parça bekler.
 * Süre dolduğunda `zorunlu` (onsuz çizilemeyen; ör. açılış kararı) bitmişse ekran `icerik`e geçer ve `sinirla` true olur:
 * gelen bölümler çizilir, hâlâ bekleyen bölüm kendi yerinde iskelet kalır (`useBolumIskelette`).
 */
export function useIskelet(yukleniyor: boolean, ustSinir?: { zorunlu: boolean }): { evre: IskeletEvresi; solarak: boolean; sinirla: boolean } {
  const [evre, setEvre] = useState<IskeletEvresi>(() => (yukleniyor ? 'bekle' : 'icerik'));
  const [solarak, setSolarak] = useState(false);
  const [sinirDoldu, setSinirDoldu] = useState(false);
  const [sinirla, setSinirla] = useState(false);
  const sinirli = ustSinir !== undefined;
  // "Önceki render" deseni: veri gelince aynı çizimde içerik (iskelet bir kare fazladan kalmaz).
  if (evre !== 'icerik' && (!yukleniyor || (sinirDoldu && !ustSinir?.zorunlu))) {
    setSolarak(evre === 'iskelet');
    setSinirla(yukleniyor);
    setEvre('icerik');
  }
  useEffect(() => {
    if (evre !== 'bekle') return;
    const z = setTimeout(() => setEvre('iskelet'), ISKELET.esik);
    return () => clearTimeout(z);
  }, [evre]);
  // Üst sınır ekran açılınca başlar; içerik gelince (kalıcı) temizlenir.
  const icerikte = evre === 'icerik';
  useEffect(() => {
    if (!sinirli || icerikte) return;
    const z = setTimeout(() => setSinirDoldu(true), ISKELET.ustSinir);
    return () => clearTimeout(z);
  }, [sinirli, icerikte]);
  return { evre, solarak, sinirla };
}

/**
 * #1000 Ürün cevabı 3: bölüm kendi yerinde iskelet mi. Ekran iskeletteyken bütün bölümler iskelette; üst sınırla içeriğe
 * geçilince (`sinirla`) hâlâ bekleyen (deneyen) bölüm iskelette kalır, bitince (veri, hata ya da boş) kendi haline geçer ve
 * iskelet o bölüme bir daha gelmez.
 */
export function useBolumIskelette(iskelet: { evre: IskeletEvresi; sinirla: boolean }, bekliyor: boolean): boolean {
  const [geldi, setGeldi] = useState(false);
  const icerikte = iskelet.evre === 'icerik';
  if (icerikte && !bekliyor && !geldi) setGeldi(true);
  return iskelet.evre === 'iskelet' || (icerikte && iskelet.sinirla && bekliyor && !geldi);
}

// ——— Blok (KK1) ———

/** KK1: yazı satırında köşe yüksekliğin yarısı, en çok 6 (kanvas: 10 → 5, 12–20 → 6). */
export function yaziKosesi(yukseklik: number): number {
  return Math.min(yukseklik / 2, 6);
}

/** Kart üstündeki avatar yerinin kenarı (kanvas: 2 pt beyaz, kutunun içinde). */
const AVATAR_KENAR = 2;

type BlokTuru = 'blok' | 'yazi' | 'daire';

/**
 * KK1: tek iskelet bloğu. Zemin Buz (`iskelet.zemin`); `ic` ise kart içindeki yazı ve avatar yeri (Çizgi, `iskelet.ic`).
 * `tur`: `blok` (köşe `kose` prop'u), `yazi` (köşe `yaziKosesi`), `daire` (avatar; çap `yukseklik`). `kenar`: kartın üstündeki
 * avatar yerinin 2 pt beyaz kenarı. Konum ve boşluk çağıranın `style`'ında; kart bloğunun içindeki yerler `children`.
 */
export function IskeletBlok({
  genislik,
  yukseklik,
  kose = 0,
  tur = 'blok',
  ic = false,
  kenar = false,
  style,
  testID,
  children,
}: {
  genislik?: DimensionValue;
  yukseklik: number;
  kose?: number;
  tur?: BlokTuru;
  ic?: boolean;
  kenar?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** Kartın içindeki yazı ve avatar yerleri (kanvastaki gibi kartın altına göre konumlanır). */
  children?: ReactNode;
}) {
  const yaricap = tur === 'yazi' ? yaziKosesi(yukseklik) : tur === 'daire' ? yukseklik / 2 : kose;
  return (
    <View
      testID={testID ?? 'iskelet-blok'}
      style={[
        {
          width: tur === 'daire' ? yukseklik : genislik,
          height: yukseklik,
          borderRadius: yaricap,
          backgroundColor: ic ? iskelet.ic : iskelet.zemin,
          flexShrink: 0,
        },
        kenar ? { borderWidth: AVATAR_KENAR, borderColor: iskelet.kenar } : null,
        style,
      ]}
    >
      {children}
    </View>
  );
}

// ——— Nabız (KK5) ve erişilebilirlik (KK6) ———

const NabizBaglami = createContext<SharedValue<number> | null>(null);

/**
 * KK5: nabız yalnız iskelet görünürken ve "Hareketi azalt" kapalıyken atar; azaltta bloklar sabit (opaklık 1). `bolumBekliyor`:
 * üst sınırdan sonra kendi yerinde iskelet kalan bölüm varken de atar (Ürün cevabı 3).
 */
export function nabizAtar(evre: IskeletEvresi, azalt: boolean, bolumBekliyor = false): boolean {
  return (evre === 'iskelet' || bolumBekliyor) && !azalt;
}

/**
 * Web'de görünmez ama ekran okuyucunun okuduğu alan (yalnız duyuru için). #1366 KK4: `HaritaListe`'nin duyuru bölgesi de
 * bu tek stili kullanır. Standart görsel gizleme (1 pt, kırpılmış); canlı bölgede `opacity` yok.
 */
export const GORUNMEZ: ViewStyle = { position: 'absolute', width: 1, height: 1, margin: -1, padding: 0, borderWidth: 0, overflow: 'hidden', pointerEvents: 'none' };

/**
 * Ekranın kapsayıcısı. KK6: beklerken `aria-busy`; iskelet görününce "{Ekran} yükleniyor" bir kez okunur (iOS/Android
 * duyuru; web'de rolsüz kapsayıcının `aria-label`'ı okunmadığından görünmez `role="status"` · `aria-live="polite"` alanına bir
 * kez yazılır, içerik gelince boşalır). KK5: içindeki bütün `IskeletNabzi`'ler tek bir opaklık değerini paylaşır, birlikte atar.
 */
export function IskeletKapsayici({
  evre,
  etiket,
  children,
  style,
  testID,
  bolumBekliyor = false,
}: {
  evre: IskeletEvresi;
  etiket: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** Üst sınırdan sonra kendi yerinde iskelet kalan bölüm var: nabız sürer, kapsayıcı meşgul (Ürün cevabı 3). */
  bolumBekliyor?: boolean;
}) {
  const azalt = useHareketiAzalt();
  const opaklik = useSharedValue(1);
  const atar = nabizAtar(evre, azalt, bolumBekliyor);
  useEffect(() => {
    if (!atar) {
      cancelAnimation(opaklik);
      opaklik.value = 1;
      return;
    }
    opaklik.value = 1;
    opaklik.value = nabizAnimasyonu();
    return () => cancelAnimation(opaklik);
  }, [atar, opaklik]);

  const web = Platform.OS === 'web';
  const okundu = useRef(false);
  useEffect(() => {
    if (web || evre !== 'iskelet' || okundu.current) return;
    okundu.current = true;
    AccessibilityInfo.announceForAccessibility(etiket);
  }, [evre, etiket, web]);
  // Web: iskelet görününce metin canlı alana bir kez yazılır (aynı metin kaldıkça yeniden okunmaz); içerik gelince boşalır.
  const [gorundu, setGorundu] = useState(false);
  if (evre === 'iskelet' && !gorundu) setGorundu(true);
  const webDuyuru = gorundu && evre !== 'icerik' ? etiket : '';

  const mesgul = evre !== 'icerik' || bolumBekliyor;
  return (
    <NabizBaglami.Provider value={opaklik}>
      {/* Canlı alan ilk çizimden beri yerinde olmalı (metni sonradan yazılınca okunur) ve `aria-busy` kapsayıcının dışında
          (meşgul bölgedeki değişikliği ekran okuyucu bekletebilir). */}
      {web ? (
        <View role="status" aria-live="polite" style={GORUNMEZ} testID="iskelet-duyuru">
          <Text>{webDuyuru}</Text>
        </View>
      ) : null}
      <View style={style} aria-busy={mesgul} testID={testID}>
        {children}
      </View>
    </NabizBaglami.Provider>
  );
}

/** İskelet blok grubu: kapsayıcının nabzıyla atar; ekran okuyucuya ve dokunuşa kapalı (KK6). */
export function IskeletNabzi({ children, style, testID }: { children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  const baglam = useContext(NabizBaglami);
  const yedek = useSharedValue(1);
  const opaklik = baglam ?? yedek;
  const stil = useAnimatedStyle(() => ({ opacity: opaklik.value }));
  return (
    <Animated.View style={[style, stil]} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" testID={testID}>
      {children}
    </Animated.View>
  );
}

/**
 * KK5: veri gelince içerik iskeletin yerinde 200 ms'de solarak gelir (`solarak`; iskelet hiç görünmediyse doğrudan). İçindeki
 * fotoğraflar kendi bloğunun üstünde 200 ms solar (`FotoSolmaSuresi`).
 */
// Bilerek: sağlayıcı ekranın içerik bölümlerinin tamamını sarar; içerik geldikten sonra yüklenen fotoğraflar da 200 ms solar.
export function IskeletIcerik({ solarak, children, style, testID }: { solarak: boolean; children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  return (
    <FotoSolmaSuresi.Provider value={ISKELET.foto}>
      <Animated.View entering={solarak ? iskeletIcerikGirisi() : undefined} style={style} testID={testID}>
        {children}
      </Animated.View>
    </FotoSolmaSuresi.Provider>
  );
}
