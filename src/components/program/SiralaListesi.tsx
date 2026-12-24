import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View, type PanResponderInstance } from 'react-native';

import { baskaGuneTasiIpucu } from '@/components/plan/tasiIpucu';
import { SayfaKaydirmasi, useSayfaKaydirma, useSayfaKilidi } from '@/components/ui/sayfaCekme';
import { Ikon } from '@/components/ui/Ikon';
import { t } from '@/i18n';
import { okunurAyrac, okunurSure } from '@/lib/okunur';
import { anaV5, kose, renk, yazi } from '@/theme';
import { hareketiAzaltMi, SURE } from '@/ui/hareketTemel';

/** #53 §5 → #140 (kanvas 11): listedeki durak satırı. */
export type SiralaSatiri = {
  id: string;
  ad: string;
  /** Saat sütunu — varış "09:51" (yuvarlamasız); atlananda null. */
  saat: string | null;
  /** Adın altı: "Gezilecek · 1 sa · 10:51'e kadar" / "Atlandı". */
  alt: string;
  /** Sıra numarası (atlananda null). */
  numara: number | null;
  tamam?: boolean;
  atlandi?: boolean;
  /** Gezi gününde sıradaki / buradasın durak: Mandalina kare. */
  vurgu?: boolean;
  /** Önceki noktadan bacak: "6 dk · 450 m" hapı (araba Gece dolu); `id` = çift anahtarı (dokununca seçici); yeni çiftte "hesaplanıyor…". */
  bacak?: { metin: string; ikon: 'yurume' | 'araba'; id?: string };
  /** #140 KK1: varıştan önceki boşluk, sebebiyle ("4 dk serbest · 12:00'de açılıyor"). */
  bosluk?: string | null;
  /** #1088 KK4: `alt`'ın başındaki tür ("Müze"); uyarılı satırda önce bu kısalır, sonra süre (`PlanListesi` `altParcala`). */
  altTur?: string | null;
  /** #1060 KK2: gün detayındaki "Pzt kapalı" uyarısı (#582) alt satırın sonunda; kesilmez, önce `alt` kısalır. */
  kapali?: string | null;
  /** Ekran okuyucu için uzun uyarı ("Pazartesi kapalı"). */
  kapaliUzun?: string | null;
  /** #582 · #1060 KK2: uyarının yanında "Başka güne taşı ›" (yalnız taşınacak gün varsa). */
  onBaskaGuneTasi?: (() => void) | null;
};

/** #1088 KK3: uyarılı alt satırın satır yüksekliği (`PlanListesi` `ALT_SATIR_YUKSEKLIK` ile aynı; oradan alınmaz: o modül haritayı yükler). */
export const TASI_SATIR_YUKSEKLIK = 18;
/** #1088 KK3: "Başka güne taşı ›" dokunma alanı 18 + 20 + 6 = 44 pt, Android dahil. Altta yalnız satırın 6 pt dolgusu var (Android'de
 * hitSlop üst kabı aşamaz; `adKutu` uyarılı satırda bu dolguya uzanır), fazlası üstte (ad satırının üzerinde; bağlantı z-sırasında sonra). */
export const TASI_HITSLOP = { top: 20, bottom: 6, left: 8, right: 8 };
/** #1088 KK2: "Başka güne taşı" satırın ekran okuyucu özel eylemi (`PlanListesi` `TASI_EYLEMI` ile aynı ad, #582). */
export const TASI_EYLEMI = 'baskaGuneTasi';
/** #55 §C8: durak satırı en az 50 px (ad 2 satıra kadar); üstündeki bacak satırı 38 px (30 px hap). */
export const DURAK_EN_AZ = 50;
export const ARA_YUKSEKLIK = 38;
/** #1447 KK3 (kanvas `Plan_v13_Gun` liste `padding: 10px 16px 0`): liste, otel satırları ve "Listende bekliyor" soldan ve sağdan 16 pt. */
export const LISTE_YATAY = 16;
/** #140 (kanvas 11): açık bacağın seçicisi saat sütununun sağında (56 pt). */
export const SECICI_GIRINTI = 56;
/** #1511 KK2: seçicinin parça başına metne en az bu kadar kalsın ("Toplu taşıma" 11 pt ≈ 82 pt; kutu 2×10, segment 14, parça 3×8). */
const SECICI_EN_AZ = 2 * 10 + 14 + 3 * (82 + 8);

/** #1511 KK2: dar panelde (360 pt) seçicinin sol girintisi daralır, metin kesilmez; genişlik bilinmiyorsa ya da yetiyorsa 56. */
export function seciciGirintisi(listeGenislik: number | null): number {
  if (!listeGenislik) return SECICI_GIRINTI;
  return Math.max(0, Math.min(SECICI_GIRINTI, listeGenislik - 2 * LISTE_YATAY - SECICI_EN_AZ));
}
/** Kenara bu kadar yaklaşınca liste kendiliğinden kayar. */
const KENAR_PAYI = 48;
const AYRAC = ' · ';

/** #1088 KK4 (`PlanListesi` `altParcala` ile aynı kural; oradan alınmaz: o modül haritayı yükler): kısalabilen tür ve "· süre ·" ara metni. */
export function altParcala(r: { alt: string; altTur?: string | null }): { tur: string | null; ara: string } {
  const tur = r.altTur && r.alt.startsWith(r.altTur) ? r.altTur : null;
  const kalan = (tur ? r.alt.slice(tur.length) : r.alt).replace(/^ · /, '');
  return { tur, ara: `${tur ? AYRAC : ''}${kalan}` };
}
const KAYMA_HIZI = 7;
/**
 * #1577 KK4: ≡ sürüklemesi kısa bir tutuşla başlar. Dokunur dokunmaz başlasaydı (eski hal) sağ başparmağın listeyi kaydırırken
 * ≡ sütununa (40 pt) değmesi satırı kaldırıp kaydırmayı kilitliyordu. Bu süre dolmadan parmak `TUTMA_TOLERANS`'tan fazla
 * kayarsa dokunuş kaydırmadır: sürükleme başlamaz, liste kayar.
 */
export const TUTMA_MS = 200;
/** #1577 inceleme: web'de fare (ince işaretçi) listeyi sürükleyerek kaydırmaz; orada ≡ eskisi gibi hemen tutar. */
function tutusGerekli(): boolean {
  if (Platform.OS !== 'web') return true;
  try {
    return !(typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches);
  } catch {
    return true;
  }
}
export const TUTMA_TOLERANS = 8;

/** Ölçülen yuva (yürüyüş satırı + durak satırı): içerikteki y ve yükseklik. */
export type Yuva = { y: number; h: number };

/** Sürüklenen satırın bırakılacağı sıra: tutulan yuvanın merkezi + kayma, merkezi en yakın yuva. */
export function hedefSira(baslangic: number, kayma: number, yuvalar: Yuva[]): number {
  const k = yuvalar[baslangic];
  if (!k) return baslangic;
  const merkez = k.y + k.h / 2 + kayma;
  let en = baslangic;
  let fark = Infinity;
  yuvalar.forEach((y, i) => {
    const d = Math.abs(y.y + y.h / 2 - merkez);
    if (d < fark) {
      fark = d;
      en = i;
    }
  });
  return en;
}

/** Bırakma çizgisinin y'si: yukarı taşırken hedefin üstündeki yürüyüş satırında, aşağı taşırken hedefin altında.
 * #1447 KK2: ilk durağın bacağı yoksa önünde aralık yok (`ilkAraVar` false); ilk sıraya taşırken çizgi satırın üst kenarında. */
export function birakmaCizgisiY(baslangic: number, hedef: number, yuvalar: Yuva[], ilkAraVar = true): number {
  const y = yuvalar[hedef];
  if (!y) return 0;
  if (hedef > baslangic) {
    const sonraki = yuvalar[hedef + 1];
    return (sonraki ? sonraki.y : y.y + y.h) + ARA_YUKSEKLIK / 2 - 1.5;
  }
  if (hedef === 0 && !ilkAraVar) return y.y - 1.5;
  return y.y + ARA_YUKSEKLIK / 2 - 1.5;
}

/**
 * #1511 KK3: bırakınca tutulan satırın kayması (translateY) bu değere oturur; sonra sıra değişir ve satır yeni yerinde aynı
 * noktada çizilir — liste tek karede oturur, zıplamaz. Yuvalar sürükleme anındaki ölçümdür (tutulan satırın yuvası: aralık 38
 * (#1447 KK2: bacaksız ilk durakta yok) + satır; boşluk çipi tutulurken gizli).
 * - Yukarı: satır hedef yuvanın başına gelir; önünde aralık var, yalnız bacaksız ilk sırada yok (`ilkAraVar` false).
 * - Aşağı: aradaki yuvalar tutulanın yuvası kadar yukarı kayar; satır hedefin bittiği yerde biter. Bacaksız ilk durak aşağı
 *   taşınırken yeni ilk durak aralığını kaybeder, tutulan satır aralık kazanır: ikisi birbirini götürür.
 */
export function birakmaKaymasi(baslangic: number, hedef: number, yuvalar: Yuva[], ilkAraVar = true): number | null {
  const k = yuvalar[baslangic];
  const h = yuvalar[hedef];
  if (!k || !h || hedef === baslangic) return null;
  if (hedef > baslangic) return h.y + h.h - k.h - k.y;
  const tutulanAra = baslangic === 0 && !ilkAraVar ? 0 : ARA_YUKSEKLIK;
  const hedefAra = hedef === 0 && !ilkAraVar ? 0 : ARA_YUKSEKLIK;
  return h.y + hedefAra - (k.y + tutulanAra);
}

type Props = {
  satirlar: SiralaSatiri[];
  /** #56: ilk satır (Başlangıç) ve son satır (Bitiş / Otele dönüş). */
  bas: ReactNode;
  son?: ReactNode;
  /** #140: listenin en altı ("Listede, güne atanmamış · N" kutusu). */
  alt?: ReactNode;
  yukseklik: number;
  /** #1519 KK1: `false` dönerse sıra değişmeyecek demektir (ör. erken dönüş); satır beklemeden yerine döner. */
  onTasi: (from: number, to: number) => boolean | void;
  onSatirBas: (id: string) => void;
  /** #55 §C10: satıra (≡ dışında) uzun basma. */
  onUzunBas?: (id: string) => void;
  /** #55 §D11: numara dairesi gün renginde. */
  numaraRengi?: string;
  /** #101 KK3: açık bacak (çift anahtarı) ve hapa dokunma; açık bacağın altında seçici içerik (segment). Aynı anda tek bacak. */
  acikBacakId?: string | null;
  onBacakBas?: (id: string) => void;
  bacakSecici?: ReactNode;
};

/**
 * #53 §5 / #55 §C yarı açık panel listesi: "Başlangıç · 09:00", sonra en az 44 px durak satırları (numara · kategori
 * ikonu · ad [2 satır] + "09:00 – 09:45 · 45 dk" · ≡), aralarda 16 px yürüyüş satırı. Satıra uzun bas → menü. Sürükleme yalnız ≡'den: tutulan satır kalkar (turuncu kenar, gölge), bırakılacak yer
 * turuncu 3 px çizgi; kenara yaklaşınca liste kendiliğinden kayar.
 */
export function SiralaListesi({ satirlar, bas, son, alt, yukseklik, onTasi, onSatirBas, onUzunBas, numaraRengi = renk.ana, acikBacakId = null, onBacakBas, bacakSecici }: Props) {
  // `id`: tutulan satır kimlikle izlenir; bırakınca sıra değişse de dönüşüm aynı satırda kalır (#1511 KK3). `oturuyor`: bırakıldı,
  // satır yerine kaydı ya da kayıyor; ebeveynin yeni sırası gelince kalkar.
  const [surukle, setSurukle] = useState<{ index: number; hedef: number; id: string; oturuyor?: boolean } | null>(null);
  // Satır yükseklikleri içeriğe göre (ad 2 satır) — yuvalar ölçülür.
  const [yuvalar, setYuvalar] = useState<Yuva[]>([]);
  // #1511 KK2: seçicinin girintisi panel genişliğine göre.
  const [listeGenislik, setListeGenislik] = useState<number | null>(null);
  const sayfaKaydirma = useSayfaKaydirma();
  // #164 KK7: ≡ ile sıralama sayfanın aşağı çekilmesinden önceliklidir — sürüklerken sayfa jesti devreye girmez.
  const sayfaKilidi = useSayfaKilidi();
  const [kayma] = useState(() => new Animated.Value(0));
  const kaydirici = useRef<ScrollView>(null);
  const kabRef = useRef<View>(null);
  const durum = useRef({ kaydirY: 0, baslangicKaydir: 0, dy: 0, pageY: 0, kabUst: 0, kabAlt: 0, index: -1, hedef: -1, hiz: 0, yuvalar: [] as Yuva[], icerikH: 0, ilkAraVar: true, oturuyor: false });
  useEffect(() => {
    durum.current.yuvalar = yuvalar;
  }, [yuvalar]);
  const zamanlayici = useRef<ReturnType<typeof setInterval> | null>(null);

  const guncelle = () => {
    const d = durum.current;
    if (d.index < 0) return;
    const etkin = d.dy + (d.kaydirY - d.baslangicKaydir);
    kayma.setValue(etkin);
    const hedef = hedefSira(d.index, etkin, d.yuvalar);
    if (hedef !== d.hedef) {
      d.hedef = hedef;
      setSurukle((o) => (o ? { ...o, hedef } : o));
    }
  };

  const durdur = () => {
    if (zamanlayici.current) clearInterval(zamanlayici.current);
    zamanlayici.current = null;
  };
  useEffect(() => durdur, []);

  const basla = (index: number) => {
    const d = durum.current;
    // #1511 KK3: önceki bırakma yerine otururken (≤ 200 ms) yeni sürükleme başlamaz.
    if (d.oturuyor) return;
    sayfaKilidi(true);
    d.index = index;
    d.hedef = index;
    d.dy = 0;
    d.baslangicKaydir = d.kaydirY;
    kayma.setValue(0);
    setSurukle({ index, hedef: index, id: satirlar[index]?.id ?? '' });
    kabRef.current?.measureInWindow((_x, y, _w, h) => {
      d.kabUst = y;
      d.kabAlt = y + h;
    });
    durdur();
    // Otomatik kaydırma: parmak kenara yakınken liste kayar, sürüklenen satır parmakta kalır.
    zamanlayici.current = setInterval(() => {
      if (!d.hiz) return;
      const enFazla = Math.max(0, d.icerikH - yukseklik);
      const yeni = Math.max(0, Math.min(enFazla, d.kaydirY + d.hiz));
      if (yeni === d.kaydirY) return;
      d.kaydirY = yeni;
      kaydirici.current?.scrollTo({ y: yeni, animated: false });
      guncelle();
    }, 16);
  };

  const hareket = (dy: number, pageY: number) => {
    const d = durum.current;
    d.dy = dy;
    d.pageY = pageY;
    d.hiz = d.kabAlt > d.kabUst ? (pageY < d.kabUst + KENAR_PAYI ? -KAYMA_HIZI : pageY > d.kabAlt - KENAR_PAYI ? KAYMA_HIZI : 0) : 0;
    guncelle();
  };

  const birak = () => {
    const d = durum.current;
    if (d.oturuyor) return;
    sayfaKilidi(false);
    durdur();
    const { index, hedef } = d;
    d.index = -1;
    d.hiz = 0;
    const tasinir = index >= 0 && hedef >= 0 && hedef !== index;
    const bitir = () => {
      if (!tasinir) {
        d.oturuyor = false;
        setSurukle(null);
        return;
      }
      // #1511 KK3: satır yerinde durur (dönüşüm kalır); ebeveyn yeni sırayı çizince dönüşüm aynı boyamadan önce kalkar
      // (`useLayoutEffect`, aşağıda). Ebeveynin önbelleği gözlemcilere sonraki görevde haber verir; o ana kadar eski sıra
      // dönüşümle hedefte görünür, satır eski yerine dönmez.
      // #1519 KK1: ebeveyn sıranın değişmeyeceğini biliyorsa (erken dönüş) satır hemen yerine döner; 1 sn kilit yalnız sonucu
      // bilinmeyen kayıtta.
      if (onTasi(index, hedef) === false) {
        d.oturuyor = false;
        kayma.setValue(0);
        setSurukle(null);
        return;
      }
      setSurukle((o) => (o ? { ...o, oturuyor: true } : o));
    };
    // #1511 KK3: satır önce bırakılacağı yere kayar (200 ms, hareketi azaltta anında), sonra sıra değişir.
    const hedefKayma = index >= 0 && hedef >= 0 ? birakmaKaymasi(index, hedef, d.yuvalar, d.ilkAraVar) : null;
    d.oturuyor = true;
    if (hedefKayma === null) {
      kayma.setValue(0);
      bitir();
      return;
    }
    if (hareketiAzaltMi()) {
      kayma.setValue(hedefKayma);
      bitir();
      return;
    }
    Animated.timing(kayma, { toValue: hedefKayma, duration: SURE.liste, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(bitir);
  };

  // #1511 KK3: bırakılan satır yeni sırasında görününce dönüşüm aynı işlemede kalkar (türetilir; ara karede satır eski yerine
  // dönmez). Durum sonra temizlenir. Sıra beklenen sürede değişmezse en geç 1 sn sonra; bu yedek yalnız sonucu bilinmeyen
  // kayıtta devreye girer (#1529).
  const yerlesti = !!surukle?.oturuyor && satirlar[surukle.hedef]?.id === surukle.id;
  // #1519 KK1: bırakılan satır listede artık yoksa (ör. bu sırada gün değişti) beklenecek bir sıra yok; kilit hemen kalkar.
  const gitti = !!surukle?.oturuyor && !satirlar.some((x) => x.id === surukle.id);
  const etkin = yerlesti || gitti ? null : surukle;
  useEffect(() => {
    if (!surukle?.oturuyor) return;
    const z = setTimeout(() => {
      durum.current.oturuyor = false;
      if (!yerlesti) kayma.setValue(0);
      setSurukle(null);
    }, yerlesti || gitti ? 0 : 1000);
    return () => clearTimeout(z);
  }, [surukle?.oturuyor, yerlesti, gitti, kayma]);

  // Satır başına tutamaç; işleyiciler en son basla/hareket/birak'ı ref üzerinden çağırır (sürükleme sürerken
  // yeniden kurulmaz — kurulursa jest durumu sıfırlanırdı).
  const islem = useRef({ basla, hareket, birak });
  useEffect(() => {
    islem.current = { basla, hareket, birak };
  });
  const adet = satirlar.length;
  // #1447 KK2: bacağı olmayan ilk durağın önünde boş aralık yok (otelsiz gün: başlangıç satırından sonra doğrudan ilk durak).
  const ilkAraVar = !!satirlar[0]?.bacak;
  useEffect(() => {
    durum.current.ilkAraVar = ilkAraVar;
  }, [ilkAraVar]);
  // Ref yalnız jest işleyicilerinin içinde okunur (render sırasında değil); lint kapanışı ayırt edemiyor.
  // #1577 KK4: tutuş bekleniyor (zamanlayıcı) / sürükleme başladı. Kaydırma görünümü bu sürede kapanmaz; parmak kayarsa
  // yerel kaydırma dokunuşu alır (onPanResponderTerminate) ya da hareket toleransı aşar, ikisinde de sürükleme başlamaz.
  const tutus = useRef<{ zaman: ReturnType<typeof setTimeout> | null; surukluyor: boolean }>({ zaman: null, surukluyor: false });
  const tutusuBirak = () => {
    const tu = tutus.current;
    if (tu.zaman) clearTimeout(tu.zaman);
    tu.zaman = null;
    const surukluyordu = tu.surukluyor;
    tu.surukluyor = false;
    return surukluyordu;
  };
  useEffect(() => () => void tutusuBirak(), []);
  const tutamaclar = useMemo(
    () =>
      // eslint-disable-next-line react-hooks/refs
      Array.from({ length: adet }, (_, i) =>
        PanResponder.create({
          onStartShouldSetPanResponder: () => true,
          onMoveShouldSetPanResponder: () => true,
          // Sürükleme başladıysa dokunuş bırakılmaz; tutuş beklenirken yerel kaydırma alabilir.
          onPanResponderTerminationRequest: () => !tutus.current.surukluyor,
          onPanResponderGrant: () => {
            tutusuBirak();
            if (!tutusGerekli()) {
              tutus.current.surukluyor = true;
              islem.current.basla(i);
              return;
            }
            tutus.current.zaman = setTimeout(() => {
              tutus.current.zaman = null;
              tutus.current.surukluyor = true;
              islem.current.basla(i);
            }, TUTMA_MS);
          },
          onPanResponderMove: (e, g) => {
            if (tutus.current.surukluyor) islem.current.hareket(g.dy, e.nativeEvent.pageY);
            else if (tutus.current.zaman && Math.hypot(g.dx, g.dy) > TUTMA_TOLERANS) tutusuBirak();
          },
          onPanResponderRelease: () => {
            if (tutusuBirak()) islem.current.birak();
          },
          onPanResponderTerminate: () => {
            if (tutusuBirak()) islem.current.birak();
          },
        }),
      ),
    [adet],
  );

  return (
    <View ref={kabRef} style={{ height: yukseklik }} collapsable={false} onLayout={(e) => setListeGenislik(e.nativeEvent.layout.width)}>
      <SayfaKaydirmasi>
        <ScrollView
          ref={kaydirici}
          scrollEnabled={!etkin}
          scrollEventThrottle={16}
          bounces={false}
          overScrollMode="never"
          onScroll={(e) => {
            durum.current.kaydirY = e.nativeEvent.contentOffset.y;
            sayfaKaydirma(e);
          }}
          onContentSizeChange={(_w, h) => {
            durum.current.icerikH = h;
          }}
          contentContainerStyle={s.icerik}>
          {bas}
          {satirlar.map((x, i) => {
            const tutulan = etkin?.id === x.id;
            return (
              // Tutulan satır sonraki kardeşlerin üstünde çizilsin (zIndex dış kapta).
              <View
                key={x.id}
                testID={`siraYuva:${x.id}`}
                style={tutulan ? { zIndex: 10, elevation: 10 } : undefined}
                onLayout={(e) => {
                  const { y, height } = e.nativeEvent.layout;
                  setYuvalar((eski) => {
                    if (eski[i]?.y === y && eski[i]?.h === height) return eski;
                    const yeni = eski.slice(0, satirlar.length);
                    yeni[i] = { y, h: height };
                    return yeni;
                  });
                }}>
                {x.bacak && !tutulan ? (
                  <View>
                    <View style={s.ara}>
                      <Pressable
                        accessibilityRole="button"
                        // #725 KK2: "~6 dk · 450 m" → "Yürüyerek yaklaşık 6 dakika, 450 m" ("~" "tilde" okunmasın; mod Plan'daki gibi).
                        accessibilityLabel={`${t(x.bacak.ikon === 'araba' ? 'plan.bacakArac' : 'plan.bacakYuru')} ${okunurAyrac(okunurSure(x.bacak.metin))}`}
                        accessibilityState={{ expanded: !!x.bacak.id && acikBacakId === x.bacak.id }}
                        disabled={!x.bacak.id || !onBacakBas}
                        onPress={() => x.bacak?.id && onBacakBas?.(x.bacak.id)}
                        style={({ pressed }) => [s.araHap, x.bacak?.ikon === 'araba' && s.araHapAraba, pressed && { opacity: 0.8 }]}>
                        <Ikon ad={x.bacak.ikon} boyut={14} renk={x.bacak.ikon === 'araba' ? renk.zemin : renk.ana} kalinlik={2.4} />
                        <Text style={[s.araMetin, x.bacak.ikon === 'araba' && { color: renk.zemin }]}>{x.bacak.metin}</Text>
                      </Pressable>
                    </View>
                    {x.bacak.id && acikBacakId === x.bacak.id && bacakSecici ? <View testID="bacakSeciciKap" style={[s.araAcik, { paddingLeft: seciciGirintisi(listeGenislik) }]}>{bacakSecici}</View> : null}
                  </View>
                ) : i === 0 && !ilkAraVar ? null : (
                  <View style={s.ara} />
                )}
                {x.bosluk && !tutulan ? (
                  <View style={s.boslukKap}>
                    <Text style={s.bosluk}>{x.bosluk}</Text>
                  </View>
                ) : null}
                <Animated.View style={[tutulan && [s.tutulan, { transform: [{ translateY: kayma }] }]]}>
                  <SiraSatiri
                    satir={x}
                    numaraRengi={numaraRengi}
                    tutamac={tutamaclar[i]}
                    onBas={() => onSatirBas(x.id)}
                    onUzunBas={onUzunBas ? () => onUzunBas(x.id) : undefined}
                  />
                </Animated.View>
              </View>
            );
          })}
          {son ? <View style={{ marginTop: 6 }}>{son}</View> : null}
          {alt ? <View style={{ marginTop: 10 }}>{alt}</View> : null}
          {etkin && !etkin.oturuyor && etkin.hedef !== etkin.index ? <View pointerEvents="none" style={[s.birakmaCizgisi, { top: birakmaCizgisiY(etkin.index, etkin.hedef, yuvalar, ilkAraVar) }]} /> : null}
        </ScrollView>
      </SayfaKaydirmasi>
    </View>
  );
}

function SiraSatiri({
  satir,
  numaraRengi,
  tutamac,
  onBas,
  onUzunBas,
}: {
  satir: SiralaSatiri;
  numaraRengi: string;
  tutamac: PanResponderInstance | undefined;
  onBas: () => void;
  onUzunBas?: () => void;
}) {
  const tasi = satir.kapali ? satir.onBaskaGuneTasi : null;
  const parca = altParcala(satir);
  return (
    <View style={s.satir}>
      <Pressable
        accessibilityRole="button"
        // #1088 KK2: uyarılı satırın etiketi uzun uyarıyı okur ("Pazartesi kapalı"); iç bağlantıya ekran okuyucu ulaşamaz (satır tek öğe),
        // "Başka güne taşı" satırın özel eylemi ve ipucu (#582 deseni, `PlanListesi`).
        accessibilityLabel={satir.kapali ? okunurAyrac([satir.saat, satir.ad, satir.alt, satir.kapaliUzun ?? satir.kapali].filter(Boolean).join(', ')) : undefined}
        accessibilityActions={tasi ? [{ name: TASI_EYLEMI, label: t('plan.baskaGuneTasi') }] : undefined}
        // #1096 KK2: ipucu eylemin adını tekrarlamaz, eyleme nasıl ulaşılacağını tarif eder; #1122 KK1: TalkBack ve VoiceOver için ayrı metin.
        accessibilityHint={tasi ? baskaGuneTasiIpucu() : undefined}
        onAccessibilityAction={
          tasi
            ? (e) => {
                if (e.nativeEvent.actionName === TASI_EYLEMI) tasi();
              }
            : undefined
        }
        onPress={onBas}
        onLongPress={onUzunBas}
        delayLongPress={350}
        style={s.satirIc}>
        <Text style={[s.saat, satir.atlandi && { color: renk.soluk }]}>{satir.saat ?? '–'}</Text>
        <View
          style={[
            s.numara,
            { backgroundColor: numaraRengi },
            satir.vurgu && { backgroundColor: renk.vurgu },
            satir.tamam && { backgroundColor: renk.basari },
            satir.atlandi && { backgroundColor: renk.ayrac },
          ]}>
          {satir.tamam ? (
            <Ikon ad="tik" boyut={14} renk={renk.zemin} kalinlik={2.8} />
          ) : (
            <Text style={[s.numaraMetin, { color: satir.vurgu ? renk.metin : renk.zemin }]}>{satir.numara ?? '–'}</Text>
          )}
        </View>
        {/* #55 §C8–9: ad en fazla 2 satır (kesilmez), altında "Kategori · süre · 10:51'e kadar". */}
        {/* #1088 KK3: bağlantının hitSlop'u Android'de üst kabı aşamaz — bağlantılı satırda sütun satırın tam yüksekliğine uzar (görünüş aynı). */}
        <View style={[s.adKutu, tasi && s.adKutuTam]}>
          <Text style={[s.ad, satir.atlandi && s.cizili]} numberOfLines={2}>
            {satir.ad}
          </Text>
          {satir.kapali ? (
            <View style={s.altSatir}>
              {/* #1088 KK4: dar ekranda (360 dp) önce tür, sonra süre "…" ile kısalır; uyarı ve bağlantı kesilmez. */}
              {parca.tur ? (
                <Text style={[s.alt, s.altUyarili, s.turKisalir]} numberOfLines={1}>
                  {parca.tur}
                </Text>
              ) : null}
              <Text style={[s.alt, s.altUyarili, s.kisalir]} numberOfLines={1}>
                {parca.ara}
              </Text>
              <Text style={[s.alt, s.altUyarili, s.kapali]} numberOfLines={1}>
                {` · ${satir.kapali}`}
              </Text>
              {tasi ? (
                <>
                  <Text style={[s.alt, s.altUyarili, s.sabit]}>{' · '}</Text>
                  {/* Plan gün detayındaki bağlantının aynısı (`PlanListesi`): dokunma alanı hitSlop ile 44 pt. */}
                  {/* #1096 KK1: ekran okuyucu bağlantıya ayrıca odaklanmaz; satırın özel eylemi yeterli (çift odak yok). */}
                  <Pressable
                    testID={`baskaGuneTasi:${satir.id}`}
                    accessible={false}
                    focusable={false}
                    importantForAccessibility="no"
                    onPress={tasi}
                    hitSlop={TASI_HITSLOP}
                    style={s.sabit}>
                    <Text style={[s.alt, s.altUyarili, s.kapali, s.tasi]} numberOfLines={1}>
                      {t('plan.baskaGuneTasiBag')}
                    </Text>
                  </Pressable>
                </>
              ) : null}
            </View>
          ) : (
            <Text style={s.alt} numberOfLines={1}>
              {satir.alt}
            </Text>
          )}
        </View>
      </Pressable>
      <View {...tutamac?.panHandlers} accessibilityRole="adjustable" accessibilityLabel={t('program.surukle')} style={s.tutamac} hitSlop={6}>
        <Ikon ad="tutamac" boyut={20} renk="#b4bbd3" kalinlik={2.4} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  icerik: { paddingBottom: 8, paddingHorizontal: LISTE_YATAY },
  // #140 (kanvas 11): bacak hapı saat sütununun sağında (56 px), 30 px; yürüme beyaz + Çizgi kenar, araba Gece dolu.
  ara: { height: ARA_YUKSEKLIK, flexDirection: 'row', alignItems: 'center', paddingLeft: 56 },
  araHap: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 30, paddingLeft: 6, paddingRight: 10, borderRadius: 999, borderWidth: 1.5, borderColor: renk.ayrac, backgroundColor: renk.zemin },
  araHapAraba: { backgroundColor: renk.ana, borderColor: renk.ana },
  araMetin: { fontFamily: yazi.ekstra, fontSize: 12, color: renk.ana },
  araAcik: { paddingLeft: SECICI_GIRINTI, paddingBottom: 6 },
  boslukKap: { paddingLeft: 56, paddingBottom: 6 },
  bosluk: { alignSelf: 'flex-start', overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 5, borderRadius: kose.rozet, backgroundColor: '#fff6e6', fontFamily: yazi.ekstra, fontSize: 12, color: '#8a5a00' },
  satir: { minHeight: DURAK_EN_AZ, flexDirection: 'row', alignItems: 'center', borderRadius: 12, backgroundColor: renk.zemin },
  satirIc: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  saat: { width: 44, fontFamily: yazi.ekstra, fontSize: 13, color: renk.metin },
  adKutu: { flex: 1, minWidth: 0, gap: 1 },
  // #1088 KK3 (`PlanListesi` `icerikTam`): `satirIc`'in 6 pt dikey dolgusuna uzanır; içerik ortada kalır.
  adKutuTam: { alignSelf: 'stretch', justifyContent: 'center', marginVertical: -6, paddingVertical: 6 },
  numara: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  numaraMetin: { fontFamily: yazi.ekstra, fontSize: 13 },
  ad: { fontFamily: yazi.ekstra, fontSize: 15, lineHeight: 19, color: renk.metin },
  alt: { fontFamily: yazi.normal, fontSize: 12, lineHeight: 15, color: renk.ikincil },
  // #1060 KK2: uyarı Plan gün detayındaki gibi (`PlanListesi` `kapali`) Adım renginde; sığmazsa önce `alt` kısalır.
  altSatir: { flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  // #1088 KK3: uyarılı alt satır 18 pt (bağlantının dokunma alanı 44 pt'ye bununla tamamlanır).
  altUyarili: { lineHeight: TASI_SATIR_YUKSEKLIK },
  kisalir: { flexShrink: 1, minWidth: 0 },
  // #1088 KK4: tür süreden önce kısalır (çok yüksek ağırlık, `PlanListesi` `kisalir`).
  turKisalir: { flexShrink: 1000, minWidth: 0 },
  kapali: { flexShrink: 0, color: anaV5.adim },
  sabit: { flexShrink: 0 },
  tasi: { fontFamily: yazi.yari },
  cizili: { textDecorationLine: 'line-through', color: renk.soluk },
  tutamac: { width: 40, minHeight: DURAK_EN_AZ, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  tutulan: {
    zIndex: 10,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: renk.vurgu,
    backgroundColor: renk.zemin,
    shadowColor: renk.metin,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 8,
  },
  // #1447 KK3: listenin 16 pt dolgusuyla hizalı (mutlak konum dolguyu saymaz).
  birakmaCizgisi: { position: 'absolute', left: LISTE_YATAY, right: LISTE_YATAY, height: 3, borderRadius: 1.5, backgroundColor: renk.vurgu },
});
