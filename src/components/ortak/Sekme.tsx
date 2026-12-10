// #361 KK6 → #395 (UX önerileri kanvası, `Ana_v5_Var` · `Sayfa_v5_Kaydettiklerim`): altı çizili sekmeler. Seçili 700 Lacivert
// ve 2 px alt çizgi; değilse 500 ikincil. Satırın altında 1 px ince çizgi. Ana sayfada 14 px / 20 aralık, Kaydettiklerim'de
// 15 px / 24 aralık (kanvas). Dokunma alanı 44 px.
import { Children, createContext, isValidElement, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { anaV5, minDokunma, renk, yazi } from '@/theme';

type Props = {
  baslik: string;
  /** Ekran okuyucu için uzun ad (#386 onay notu 1). */
  etiket?: string;
  secili: boolean;
  onPress: () => void;
  /** Yazı boyutu (px); varsayılan 14 (ana sayfa). */
  boyut?: number;
  /** #758: seçili alt çizginin kalınlığı (px); varsayılan 2. */
  cizgi?: number;
};

export function Sekme({ baslik, etiket, secili, onPress, boyut = 14, cizgi }: Props) {
  // #1159 KK5: react-native-web `accessibilityState`'i DOM'a yazmaz; seçim web'de ekran okuyucuya `aria-selected` ile çıkar.
  return (
    <Pressable accessibilityRole="tab" accessibilityLabel={etiket ?? baslik} accessibilityState={{ selected: secili }} aria-selected={secili} onPress={onPress} style={[s.sekme, secili && s.sekmeSecili, cizgi !== undefined && { borderBottomWidth: cizgi }]}>
      <Text style={[s.metin, { fontSize: boyut }, secili && s.metinSecili]} numberOfLines={1}>
        {baslik}
      </Text>
    </Pressable>
  );
}

/** #818 KK1: kenar solmasının genişliği (px; kanvas `Rehber_v21_Sekmeler` A–B). */
export const SOLMA = 24;

/**
 * Satır kenarı (px): seçili sekme görünür alana getirilirken kenarla birlikte gelir. #829 KK2: solma kadar (24 px), böylece
 * seçili sekmenin ucu solmanın altında kalmaz.
 */
export const KENAR = SOLMA;

/**
 * #421: seçili sekmeyi görünür alana getiren kaydırma (x). Sekme zaten tümüyle görünüyorsa `null` (kaydırma yok).
 * `x`/`genislik` sekmenin içerikteki yeri, `kaydirma` satırın şimdiki kaydırması, `gorunen` satırın genişliği.
 * Sola kaydırma 0'ın altına inmez; satır zaten baştaysa ilk sekme için kaydırma yok (#829 KK2: kenar 16 px'lik iç boşluktan geniş).
 */
export function seciliKaydirma(x: number, genislik: number, kaydirma: number, gorunen: number): number | null {
  if (gorunen <= 0) return null;
  const sol = Math.max(0, x - KENAR);
  if (sol < kaydirma) return sol;
  if (x + genislik + KENAR > kaydirma + gorunen) return x + genislik + KENAR - gorunen;
  return null;
}

/** #829 KK1: tek seferlik kaydırma ipucunun mesafesi (px) ve bir yönün süresi (ms; gidiş + dönüş ~600 ms). */
export const IPUCU_MESAFE = 48;
export const IPUCU_YARIM_SURE = 300;
/** #829 KK1: ekran açıldıktan sonra ipucunun başlamasına kadar bekleme (ms); satır yerleşip göz ona gelsin. */
const IPUCU_GECIKME = 500;

/**
 * #829 KK1: tek seferlik kaydırma ipucu gerekiyor mu. Satır taşıyor, baştayken (kaydırma 0) sağ kenarda yarım görünen bir
 * sekme yok ve "Hareketi azalt" kapalıysa evet. Yarım görünen: sağ kenardan taşan ve en az bir solma (24 px) kadarı
 * ekranda olan sekme (#838 KK1: sekmede yatay iç boşluk yok; solmanın içinde kalan yazı okunmuyor). `yerler` sekmelerin
 * içerikteki yeri.
 */
export function ipucuGerekli(p: { yerler: readonly { x: number; w: number }[]; icerik: number; gorunen: number; kaydirma: number; hareketiAzalt: boolean }): boolean {
  const { yerler, icerik, gorunen, kaydirma, hareketiAzalt } = p;
  if (hareketiAzalt || kaydirma > 1 || !solmaDurumu(icerik, gorunen, 0).sag) return false;
  const yarim = yerler.some(({ x, w }) => x <= gorunen - SOLMA && x + w > gorunen);
  return !yarim;
}

/**
 * #838 KK5: satır görünmeyen bir katmandaysa (ör. Keşfet'te gizli il çekmecesi, `HaritaEkrani` `altSayfaGizli`) `true`.
 * Bu sırada ipucu çalışmaz ve "gösterildi" sayılmaz; katman görününce denenir.
 */
export const SekmeIpucuGizli = createContext(false);

/** #829 KK1: oturumda ipucu gösterilmiş ekranlar (anahtar = `ipucuAnahtari`). */
const ipucuGosterilen = new Set<string>();
/** Yalnız testler için. */
export function ipucuSifirla() {
  ipucuGosterilen.clear();
}

/**
 * #818 KK1: hangi kenarda solma var. Satır sığıyorsa hiç yok; başta değilse solda, sonda değilse sağda (ortadayken iki yanda).
 * `icerik` satırın içerik genişliği, `gorunen` satırın genişliği, `kaydirma` şimdiki yatay kaydırma. 1 px'lik yuvarlama farkı
 * taşma sayılmaz.
 */
export function solmaDurumu(icerik: number, gorunen: number, kaydirma: number): { sol: boolean; sag: boolean } {
  if (gorunen <= 0 || icerik <= gorunen + 1) return { sol: false, sag: false };
  return { sol: kaydirma > 1, sag: kaydirma + gorunen < icerik - 1 };
}

/** #818 KK1: `renk.zemin`'den saydama 24 px solma; dokunmayı geçirir. */
function Solma({ yan }: { yan: 'sol' | 'sag' }) {
  const id = `sekmeSolma${useId().replace(/[^A-Za-z0-9]/g, '')}${yan}`;
  return (
    <View pointerEvents="none" style={[s.solma, yan === 'sol' ? s.solmaSol : s.solmaSag]} testID={`sekme-solma-${yan}`}>
      <Svg width="100%" height="100%" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
        <Defs>
          <LinearGradient id={id} x1={yan === 'sol' ? '1' : '0'} y1="0" x2={yan === 'sol' ? '0' : '1'} y2="0">
            <Stop offset="0" stopColor={renk.zemin} stopOpacity={0} />
            <Stop offset="1" stopColor={renk.zemin} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="1" height="1" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/**
 * Sekmelerin satırı: 16 px kenar, altında 1 px çizgi. #421 KK3: sekmeler sığmazsa "…" ile kesilmez, satır yatay kayar
 * (kaydırma çubuğu gizli); sığıyorsa görünüm aynı. Seçili sekme (`secili` prop'u) ilk açılışta ve değişince görünür alana
 * kaydırılır. `etiket`: sekme listesinin ekran okuyucu adı. #818 KK1: taşan satırın kenarlarında 24 px solma (`solmaDurumu`).
 * #829 KK1: taşan satırda yarım görünen sekme yoksa ilk açılışta tek seferlik kısa kayma (`ipucuGerekli`).
 */
export function SekmeSatiri({
  children,
  aralik = 20,
  etiket,
  ipucuAnahtari,
  keyboardShouldPersistTaps,
}: {
  children: ReactNode;
  aralik?: number;
  etiket?: string;
  /**
   * #829 KK1: kaydırma ipucunun oturumda bir kez gösterildiği ekranın adı. #838 KK4: verilmezse ipucu hiç çalışmaz
   * (anahtarsız satırlar ortak bir anahtarı paylaşıp birbirinin ipucunu yemesin).
   */
  ipucuAnahtari?: string;
  keyboardShouldPersistTaps?: 'always' | 'never' | 'handled';
}) {
  const ref = useRef<ScrollView>(null);
  const yerler = useRef<Record<number, { x: number; w: number }>>({});
  const kaydirma = useRef(0);
  const gorunen = useRef(0);
  const icerik = useRef(0);
  const [solma, setSolma] = useState({ sol: false, sag: false });
  const solmaGuncelle = () => {
    const yeni = solmaDurumu(icerik.current, gorunen.current, kaydirma.current);
    setSolma((o) => (o.sol === yeni.sol && o.sag === yeni.sag ? o : yeni));
  };
  const ogeler = Children.toArray(children);
  const secili = ogeler.findIndex((o) => isValidElement<{ secili?: boolean }>(o) && o.props.secili === true);

  // #829 KK1: ipucu zamanlayıcıları; dokunuş, sürükleme ya da seçili sekmeyi getirme hemen durdurur.
  const ipucuSaat = useRef<ReturnType<typeof setTimeout>[]>([]);
  /** #838 KK2: ipucu kayması sürüyor (ilk kaymadan dönüşün bitişine kadar). */
  const ipucuSuruyor = useRef(false);
  /** #838 KK2: kayma sürerken dokunuldu; sürükleme olmadan bırakılırsa satır başa döner. */
  const ipucuDokunuldu = useRef(false);
  /**
   * #838 KK5: ipucu kuruldu, henüz bitmedi ya da durdurulmadı. Gizlenince "gösterildi" kaydını geri almanın tek ölçütü;
   * `ipucuSaat` dizisi yetmez, çünkü `ipucuIptal`'in ertelenen dönüşü orada çalışıp bitmiş kimlik bırakabilir.
   */
  const ipucuBitmedi = useRef(false);
  const ipucuDurdur = () => {
    ipucuSaat.current.forEach(clearTimeout);
    ipucuSaat.current = [];
    ipucuSuruyor.current = false;
    ipucuBitmedi.current = false;
  };

  const getir = () => {
    const yer = yerler.current[secili];
    if (!yer) return;
    const hedef = seciliKaydirma(yer.x, yer.w, kaydirma.current, gorunen.current);
    if (hedef === null) return;
    // İpucunun geri dönüşü seçili sekmeyi yeniden ekran dışına çekmesin.
    ipucuDurdur();
    // #829 KK2: 24 px kenar son sekmede içeriğin 16 px'lik iç boşluğunu aşar; kaydırma içeriğin sonunu geçmez.
    const enCok = icerik.current > gorunen.current ? icerik.current - gorunen.current : Infinity;
    ref.current?.scrollTo({ x: Math.min(hedef, enCok), animated: true });
  };
  // Yalnız seçim değişince; yerleşim gelince onLayout çağırır.
  useEffect(getir, [secili]);

  // #829 KK1: tek seferlik kaydırma ipucu. Yerleşim tamamlanınca bir kez denenir; dokunuş ya da kaydırma hemen durdurur.
  const gizli = useContext(SekmeIpucuGizli);
  const gizliRef = useRef(gizli);
  /** #829 KK1 · #838 KK3: "Hareketi azalt" ya da ekran okuyucu açık; yanıt gelene kadar `null`. */
  const hareketiAzalt = useRef<boolean | null>(null);
  const ipucuDene = () => {
    // #838 KK4: anahtarsız satırda ipucu yok. KK5: gizli katmandaki satır "gösterildi" sayılmaz.
    if (!ipucuAnahtari || gizliRef.current) return;
    const anahtar = ipucuAnahtari;
    if (ipucuGosterilen.has(anahtar) || hareketiAzalt.current === null || gorunen.current <= 0 || icerik.current <= 0) return;
    const sayi = ogeler.length;
    const yer = Array.from({ length: sayi }, (_, i) => yerler.current[i]);
    if (yer.some((y) => !y)) return;
    // Seçili sekme görünür alana getirilecekse satır zaten kayıyor; ipucu yok.
    const sec = secili >= 0 ? yer[secili] : undefined;
    const getirilecek = sec ? seciliKaydirma(sec.x, sec.w, kaydirma.current, gorunen.current) !== null : false;
    // Henüz taşmayan (baştaki) satırda karar verilmez: içerik sonradan büyürse ipucu yine gelebilir.
    if (kaydirma.current <= 1 && !solmaDurumu(icerik.current, gorunen.current, 0).sag) return;
    ipucuGosterilen.add(anahtar);
    if (getirilecek || !ipucuGerekli({ yerler: yer as { x: number; w: number }[], icerik: icerik.current, gorunen: gorunen.current, kaydirma: kaydirma.current, hareketiAzalt: hareketiAzalt.current })) return;
    ipucuBitmedi.current = true;
    ipucuSaat.current = [
      setTimeout(() => {
        ipucuSuruyor.current = true;
        ref.current?.scrollTo({ x: IPUCU_MESAFE, animated: true });
      }, IPUCU_GECIKME),
      setTimeout(() => ref.current?.scrollTo({ x: 0, animated: true }), IPUCU_GECIKME + IPUCU_YARIM_SURE),
      setTimeout(() => {
        ipucuSuruyor.current = false;
        ipucuBitmedi.current = false;
        ipucuSaat.current = [];
      }, IPUCU_GECIKME + 2 * IPUCU_YARIM_SURE),
    ];
  };
  // #838 KK2: kayma sürerken dokunuş kaymayı durdurur; sürükleme olmadan bırakılırsa satır başa döner ("Hepsi" sol
  // solmanın altında kalmasın). Sürükleme olursa satır kullanıcının bıraktığı yerde kalır.
  const ipucuDokunus = () => {
    ipucuDokunuldu.current = ipucuSuruyor.current;
    ipucuDurdur();
  };
  const ipucuSurukleme = () => {
    ipucuDokunuldu.current = false;
    ipucuDurdur();
  };
  const ipucuBirakma = () => {
    if (!ipucuDokunuldu.current) return;
    ipucuDokunuldu.current = false;
    ref.current?.scrollTo({ x: 0, animated: true });
    // Aynı dokunuş bir sekme seçerse `getir` başa dönmüş satıra göre hesaplasın.
    kaydirma.current = 0;
  };
  // Dokunuşu başka bir hareket (ör. çekmeceyi dikey sürükleme) alırsa `touchEnd` yerine `touchCancel` gelir. Yatay
  // sürüklemede de cancel gelebilir ve `scrollBeginDrag` ile sırası platforma göre değişir: dönüş bir sonraki tura
  // ertelenir, o arada sürükleme başlarsa (`ipucuSurukleme` zamanlayıcıları siler) iptal olur.
  const ipucuIptal = () => {
    if (!ipucuDokunuldu.current) return;
    const saat = setTimeout(() => {
      ipucuSaat.current = ipucuSaat.current.filter((s) => s !== saat);
      ipucuBirakma();
    }, 0);
    ipucuSaat.current.push(saat);
  };
  // #838 KK5: katman gizlenince ipucu durur; görününce denenir.
  useEffect(() => {
    gizliRef.current = gizli;
    if (gizli) {
      // Kayma yarıda kaldıysa satır görünmezken başa döner.
      // `touchCancel`'in ertelenen dönüşü henüz çalışmadıysa (aşağıda `ipucuDurdur` siler) o da burada yapılır.
      if (ipucuSuruyor.current || ipucuDokunuldu.current) {
        ref.current?.scrollTo({ x: 0, animated: false });
        kaydirma.current = 0;
        solmaGuncelle();
      }
      ipucuDokunuldu.current = false;
      // İpucu bitmeden gizlendiyse "gösterildi" sayılmaz; çekmece yeniden görününce baştan denenir.
      if (ipucuBitmedi.current && ipucuAnahtari) ipucuGosterilen.delete(ipucuAnahtari);
      ipucuDurdur();
    } else ipucuDene();
    // Yalnız görünürlük değişince.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gizli]);
  // Geç gelen "hareketi azalt" yanıtı en son render'ın `ipucuDene`'sini çağırsın (çocuklar arada değişmiş olabilir).
  const ipucuDeneRef = useRef(ipucuDene);
  useEffect(() => {
    ipucuDeneRef.current = ipucuDene;
  });
  useEffect(() => {
    let canli = true;
    // #838 KK3: ekran okuyucu açıkken de ipucu yok ("Hareketi azalt" gibi).
    const sor = (f: () => Promise<boolean>) => Promise.resolve().then(f).then((a) => a, () => false);
    Promise.all([sor(() => AccessibilityInfo.isReduceMotionEnabled()), sor(() => AccessibilityInfo.isScreenReaderEnabled())])
      .then(([azalt, okuyucu]) => azalt || okuyucu)
      .then((a) => {
        if (!canli) return;
        hareketiAzalt.current = a;
        ipucuDeneRef.current();
      });
    return () => {
      canli = false;
      ipucuDurdur();
    };
    // Yalnız açılışta; sonraki denemeleri yerleşim olayları yapar.
  }, []);

  // #818 KK1: çizgi dış kutuda; solmalar satırın üstünde, çizginin içinde kalır (kanvas A–B).
  return (
    <View style={s.satir}>
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={64}
        onScroll={(e) => {
          kaydirma.current = e.nativeEvent.contentOffset.x;
          solmaGuncelle();
        }}
        // Hızlı fırlatmada son onScroll kısılabilir: bitişte de güncellenir (sonda sağ solma kalmasın).
        onMomentumScrollEnd={(e) => {
          kaydirma.current = e.nativeEvent.contentOffset.x;
          solmaGuncelle();
        }}
        onScrollEndDrag={(e) => {
          kaydirma.current = e.nativeEvent.contentOffset.x;
          solmaGuncelle();
        }}
        onContentSizeChange={(w) => {
          icerik.current = w;
          solmaGuncelle();
          ipucuDene();
        }}
        onLayout={(e) => {
          gorunen.current = e.nativeEvent.layout.width;
          solmaGuncelle();
          getir();
          ipucuDene();
        }}
        // #829 KK1: dokunuş ya da sürükleme ipucunu hemen durdurur. #838 KK2: sürüklemesiz bırakış başa döndürür.
        onTouchStart={ipucuDokunus}
        onTouchEnd={ipucuBirakma}
        onTouchCancel={ipucuIptal}
        onScrollBeginDrag={ipucuSurukleme}
        keyboardShouldPersistTaps={keyboardShouldPersistTaps}
        style={s.kaydirici}
        contentContainerStyle={[s.satirIc, { gap: aralik }]}
        accessibilityRole="tablist"
        accessibilityLabel={etiket}>
        {ogeler.map((o, i) => (
          <View
            key={isValidElement(o) && o.key != null ? o.key : i}
            onLayout={(e) => {
              yerler.current[i] = { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width };
              if (i === secili) getir();
              ipucuDene();
            }}>
            {o}
          </View>
        ))}
      </ScrollView>
      {solma.sol ? <Solma yan="sol" /> : null}
      {solma.sag ? <Solma yan="sag" /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  // Yatay ScrollView varsayılanı flexGrow 1: dikey yerleşimde satır uzamasın.
  satir: { flexGrow: 0, flexShrink: 0, borderBottomWidth: 1, borderBottomColor: anaV5.cizgi },
  kaydirici: { flexGrow: 0, flexShrink: 0 },
  solma: { position: 'absolute', top: 0, bottom: 0, width: SOLMA },
  solmaSol: { left: 0 },
  solmaSag: { right: 0 },
  satirIc: { paddingHorizontal: 16, flexDirection: 'row' },
  // #818 KK2: uzun serbest başlık en çok 200 px, tek satır, sonda üç nokta (`numberOfLines={1}`).
  sekme: { height: minDokunma, minWidth: 44, maxWidth: 200, justifyContent: 'center', alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent', flexShrink: 0 },
  sekmeSecili: { borderBottomColor: renk.metin },
  metin: { fontFamily: yazi.orta, color: anaV5.ikincil },
  metinSecili: { fontFamily: yazi.kalin, color: renk.metin },
});
