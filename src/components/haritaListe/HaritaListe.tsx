// #920 (UX önerileri kanvası r44 "Harita v33 · ONAYLI": `Harita_v33_Buyuk`, `Harita_v33_Yarim`, `Harita_v33_Secili`, not
// `nHarita33`): Yer ekle ve sihirbazın "Neleri görmek istersin?" adımı aynı bileşeni kullanır. v24'teki (#835) sabit 300 pt
// harita + liste düzeninin yerine TAM EKRAN harita; arama + süzgeç (`ust`, Yer ekle) ve bölge hapları haritanın üstünde yüzer
// (beyaz, gölgeli; seçili hap lacivert, KK1); liste üç yükseklikli alt sayfada (`UcYukseklikliSayfa`, KK2–KK3): kısa (başlık
// "Merkezde 8 yer · Listende 1 ›" + kategori sekmeleri), yarım (v24 satırları), tam (yalnız liste, üstte arama kalır). Pine
// dokununca sayfa yer kartına döner (KK5); kapatınca, haritada boş yere dokununca ya da Android geri ile önceki yüksekliğe.
// Açık / kapalı bilgisi yalnız ekranda (bellekteki `tam-yer` sorgusu, cihaza yazılmaz; KK6, PRD §7). Bölgeler, pinler,
// uzaklık ve süre v24'teki gibi eldeki listeden ve kendi konum verimizden; yeni Google çağrı türü yok.
// #909 (kanvas `Harita_v32_Haritadan`; Ece'nin v33 kararı): `haritadan` verilirse haritada Google'ın gezilecek yer, ibadet yeri ve
// park ikonları soluk görünür (KK1); birine dokununca yalnız `place_id` alınır (KK6), yer lacivert işaretle seçilir (KK2) ve alt
// sayfa aynı yer kartına döner (KK3); ad, kategori ve konum kartın mevcut `tam-yer` sorgusundan (Edge Function, yalnız bellekte).
// #964 Harita v37 (UX önerileri kanvası r47 `Harita_v37_Isimli` · `Harita_v37_Liste`, not `nHarita37`; kart `Harita_v33_Secili`):
// numaralar kalktı — pin kategori renginde daire + beyaz glif + yanında ad (KK1–KK2); liste = harita: alt sayfadaki satırlar
// haritadaki önerilerin aynısı ve aynı sırada, kategori sekmesi ikisini birlikte süzer; "Listende N ›" modu ve Listendekiler
// çekmecesi yok, başlık "Merkezde 14 öneri" + "Listendekiler haritada ✓ ile" (KK3; #1065 KK2); listede olan yer öneri olarak gelmez, bu ekranda
// eklenen ekrandan çıkılana kadar "Eklendi" + turuncu tikli pin kalır (KK4); pine ya da satıra ilk dokunuş her yükseklikte küçük
// yer kartı, büyük sayfa yalnız "Ayrıntı" ya da kartı yukarı çekince (KK5–KK6).
// #964 KK6–KK7 (kanvas r48 `Harita_v37_GoogleDokunus`, not `nHarita37b`): Google yerine dokunulduğu an, `tam-yer` cevabını
// beklemeden dokunuşun koordinatında Lacivert işaret (konum ikonu) + yanında ad ve küçük kart açılır: başlık dokunuş olayındaki
// ad, alt satırlar gri çizgiler; Ekle ve Ayrıntı hemen basılır (cevap gelince yapılır). Ad yalnız ekranda, hiçbir yere yazılmaz.
// #1020 Harita v38 (kanvas r48 `Harita_v38_TumYerler` · `Harita_v38_Liste`, not `nHarita38`): haritada Google'ın bütün yerleri gri
// (stil `haritadan`), önerilerimiz üstte. Listede önerilerin altında "Yakındaki diğer yerler" (`DigerYerlerBolumu`): bölge
// seçiliyken ve liste o bölüme kaydırılınca bir kez istenir (Edge Function Nearby, en dar maske; aynı bölge + sekme tek çağrı),
// sekme iki bölümü de süzer, önerilerde ya da listede olan yer tekrar çıkmaz. Yerler yalnız ekranda (PRD §7).
import { QueryClientContext } from '@tanstack/react-query';
import { NavigationContext } from 'expo-router/react-navigation';
import * as WebBrowser from 'expo-web-browser';
import { memo, useCallback, useContext, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type ReactNode, type RefObject } from 'react';
import { AccessibilityInfo, ActivityIndicator, BackHandler, Keyboard, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions, type AccessibilityActionEvent, type FlatList } from 'react-native';
import { GestureDetector, type NativeGesture } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedScrollHandler, useSharedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { kadraj, odakIstegi } from '@/components/harita/cekirdek/kamera';
import { googleDokunusPini, googleYeriPini, konumPini, pinBolgesi } from '@/components/harita/cekirdek/pinler';
import { v40SeciliMerkezi, zoomDelta } from '@/components/harita/geo';
import { HaritaCekirdegi } from '@/components/harita/HaritaCekirdegi';
import type { HaritaBolgesi, HaritaOdagi, HaritaPini, HaritaSigdirma, Konum, YerDokunusu } from '@/components/harita/tipler';
import { V18EkleDugmesi, v18EkleEtiketi } from '@/components/kesfet/YerEkleSatiri';
import { KategoriSekmeleri } from '@/components/ortak/KategoriSekmeleri';
import { EklemeDurumSatiri } from '@/components/ui/EklemeDurumSatiri';
import { ListeFotoKutusu } from '@/components/haritaListe/ListeFotoKutusu';
import { Foto } from '@/components/ui/Foto';
import { KapakAtfi } from '@/components/icerik/KapakAtfi';
import { Sekme, SekmeSatiri } from '@/components/ortak/Sekme';
import { SolanPerde, useSekmePerdesi } from '@/components/ui/sekmePerdesi';
import type { IlSekmesi } from '@/features/icerik/ilOnerileri';
import { googleYazarBaglantisi, type KapakAtfi as KapakAtfiTuru } from '@/features/icerik/kapakAtfi';
import { useKonum } from '@/features/konum/useKonum';
import { acikDurumu } from '@/features/mekan/panel';
import type { IlKategori } from '@/features/yonetim/ilOneri';
import { placesHatasi, useDigerYerler, useTamYer, type DigerAlani, type DigerYer, type TamYer } from '@/features/yerler/api';
import { alandakiler, bolgedekiler, bolgeHapSatiri, bolgeleriTuret, gecerliBolge, gorunurPinler, kategoriyeGore, oneriSayisi, pinYeri, satirAltMetni, siraZ, type V24Yer } from '@/features/yerler/haritaV24';
import { googlePiniMi, googlePinKimligi, haritadakiPin, haritadanKartYeri } from '@/features/yerler/haritadanEkle';
import { haritaSeviyesi, listedekiPinleri, pinAltMetni, type HaritaSeviyesi, type ListedekiYer } from '@/features/yerler/haritaV32';
import { onerilerdeKalanlar, v37Baslik, v37ErisimMetni } from '@/features/yerler/haritaV37';
import { v40BolgeSayisi, v40ListedeSayisi, v40SayfaBasligi, v40SayfaBilgisi } from '@/features/yerler/haritaV40Baslik';
import { ayrismaOlcegi, gezmeSuresiMetni } from '@/features/yerler/haritaV39';
import { BOLGE_KADRAJ_EN_COK_ZOOM, DIGER_PINLERI_KAPALI, bolgeAdiPinleri, bolgeKadrajNoktalari, bolgeKadrajYanPayi, bolgeSeciciSatirlari, digerPiniYeri, enSevilenler, v40AramaMetni, v40BolgeAdi, v40CipSirasi, v40DigerPinleri, v40eCevir, v40Ekrani, v40Gorunumu, v40GriKip, v40HaritaStili, v40OneriPini, v40Yerlesim, yolTarifiModu, type BolgeSeciciSatiri } from '@/features/yerler/haritaV40';
import { BolgeHapi, BolgeSeciciSayfa, KategoriCipleri } from '@/components/haritaListe/BolgeSecici';
import { useGriGecisi } from '@/components/haritaListe/griGecisi';
import { acilisNoktalari, ilMerkezi } from '@/features/yerler/acilisKadraji';
import { digerAlani, digerAltMetni, digerAyracY, digerBaslikGorunur, digerEsigi, digerSatirlari, digerSekmesi } from '@/features/yerler/haritaV38';
import { basliktaDokun, geriTusu33, klavyeAcilincaHal, komsuHal, tutamakErisimi, yukseklikler33, type SayfaHali33 } from '@/features/yerler/haritaV33';
import { t } from '@/i18n';
import { useOlayDuyurusu, webCanliBolge } from '@/lib/duyuru';
import { yonelmeEkli } from '@/lib/ek';
import { erisimOdagi } from '@/lib/erisimOdagi';
import { yolTarifiHedefi } from '@/lib/konum';
import { kategoriEtiketi } from '@/lib/kategori';
import { okunurAyrac } from '@/lib/okunur';
import { saatEkli, saatNoktali } from '@/lib/zaman';
import { SURE } from '@/ui/hareket';
import { GORUNMEZ } from '@/ui/Iskelet';
import { anaV5, haritaV32, haritaV37, haritaV39, haritaV40, renk, ustAlanV40, yazi, yerEkleV18 } from '@/theme';

import { DigerYerlerBolumu, type DigerDurumu } from './DigerYerler';
import { useKayanKonum } from './kayanKonum';
import { useDonusteCevrimdisi } from './donusPenceresi';
import { KART_TAHMINI, kartTahmini, UcYukseklikliSayfa } from './UcYukseklikliSayfa';
import { useWebCanliBolge } from './webDuyuru';

/** KK2: bölge / il kadrajının kenar payları (px) — yüzen üst alanın ve kısa sayfanın üstünde. */
const KADRAJ_UST = 24;
const KADRAJ_ALT = 16;
/** Kanvas `Harita_v33_Buyuk`: kısa sayfa (tutamak + başlık + sekmeler) 96 pt — ölçü gelene kadar. */
export const KISA_TAHMINI = 96;
/** KK2: tam yükseklikte sayfa arama satırının bu kadar altından başlar. */
const TAM_UST_ARA = 8;

/** `neden`: #1057 KK3 — il listesindeki "neden" cümlemiz (küçük kartta); Google önerisinde ve Google yerinde yok. */
/** #1285 KK8: v40 üst alanının parçaları (ekran arama kutusunu kendi kurar; hap ve çipler buradan). */
export type V40UstAlan = { aramaMetni: string; bolgeHapi: ReactNode; cipler: ReactNode | null };

export type HaritaListeYeri = V24Yer & {
  kategoriAdi: string;
  neden?: string | null;
  merkeze_km?: number | null;
  /** #1285 KK14: #1318'de onaylanmış kendi fotoğrafımız (il listesi); Google önerilerinde yok. */
  foto_url?: string | null;
  /** #1285 KK14 (Ürün 1. madde): onaylı fotoğrafın atfı; yer kartı şeridinin altında. Atıfsız fotoğraf gösterilmez. */
  foto_atif?: KapakAtfiTuru | null;
};

/** #1360 KK2: il satırında düşen eylem — `ekle` (+ Ekle) ya da `ac` (adına dokunuşla mekan paneli). */
export type SatirEylemi = 'ekle' | 'ac';

type Props = {
  /** Bütün yerler (il listesi `sira` sırasıyla ya da KK10'da Google önerileri); `no` liste numarası. */
  yerler: readonly HaritaListeYeri[];
  /** KK5: dolu kategoriler (Hepsi + bunlar). null: kategori sekmesi yok (KK10'da `sekmeler` verilebilir). */
  kategoriler: readonly IlKategori[] | null;
  /**
   * KK10: il listesi olmayan yerde Google önerilerinin mevcut kümeleri (Keşfet hızlı çipleri, sihirbaz çipleri) aynı altı çizili
   * sekme görünümünde. Seçim dışarıda (mevcut istek yolu); `yerler` zaten seçili sekmenin yerleri.
   */
  sekmeler?: { ogeler: readonly { id: string; baslik: string }[]; secili: string; onSec: (id: string) => void } | null;
  /** KK10: liste yükleniyor (Google önerileri yolda) — boş metin yerine çark. */
  yukleniyor?: boolean;
  /** Boş liste metni (verilirse; ör. öneri hatası). */
  bosMetni?: string | null;
  /** #829 KK1: sekme satırı kaydırma ipucunun ekran anahtarı (oturumda bir kez). */
  ipucuAnahtari: string;
  kategori: IlSekmesi;
  onKategori: (k: IlSekmesi) => void;
  /** KK2: "Tüm {il}" hapındaki il adı; null (KK10: il listesi yok) → yalnız "Bu alanda · N", bölge yok. */
  ilAdi: string | null;
  /** KK6: otel (yoksa seyahat merkezi) — uzaklık / süre. #1135 KK2: "Merkez" bölgesi yalnız `merkez`ten. */
  otel: Konum | null;
  merkez: Konum | null;
  ilkMerkez: Konum;
  ilkZoom: number;
  /** #79 KK1: ekran yeniden kurulunca son bölge (verilirse açılışta sığdırma yok). */
  ilkBolge?: HaritaBolgesi | null;
  onBolgeDegisti?: (b: HaritaBolgesi) => void;
  listede: (placeId: string) => boolean;
  /**
   * #964 KK4: bu ekranda eklenenlerin oturumu — değişince (ekrandan çıkıp dönünce) bu ekranda eklenen yerler de önerilerden
   * düşer. Verilmezse bileşen kurulu kaldıkça aynı oturum.
   */
  oturum?: number;
  /**
   * #964 KK4: liste kaydı (`listede`) yüklendi mi. Yüklenmeden görülen yer "ilk görüldüğünde listede değildi" sayılmaz; verilmezse
   * yüklü sayılır.
   */
  listeHazir?: boolean;
  /**
   * #964 · #598: verilirse listedeki yerlerden bunun true döndürdükleri önerilerde kalır (satır "Eklendi" / tikli pin) — Yer
   * ekle'de gün bağlamında listedeki yer o güne eklenebilsin. Verilince "Listendekiler haritada ✓ ile" yazmaz.
   */
  listedeGorunur?: (placeId: string) => boolean;
  /** #964 KK3: listede hiç yer yok — "Listendekiler haritada ✓ ile" yazmaz. Verilmezse yerlerden biri listedeyse yazar. */
  listeBos?: boolean;
  /**
   * #1056 KK3: listedeki (geziye eklenmiş) yerler — verilirse önerilerde gizlenseler de haritada her seviyede turuncu tikli pinle
   * çizilir (`listedekiPinleri`; otel > listedekiler > öneriler > Google yerleri). Önerilerde olmayanın (`m:`) dokunuşu
   * `onEkPinBas` yoksa Google yerinin kartına ("✓ Eklendi") gider. #1065 KK1: Yer ekle ve sihirbaz ikisi de verir (aynı kural).
   */
  listedekiler?: readonly ListedekiYer[];
  /**
   * Satırın + / ✓ durumu. `etiket`: düğmenin ekran okuyucu metni (verilirse; ör. gün bağlamında "Bugüne ekle", listede olup
   * seçili günde olmayan yerde "{ad}, listende. {n}. güne eklemek için dokun.").
   * #902 KK3: `hata` — ekleme düştüyse satırda kısa hata ve "Tekrar dene" (mevcut `EklemeDurumSatiri` deseni; dokunuş
   * `onDegistir` ile aynı denemeyi yineler).
   * #1360 KK2: `hataEylemi` — düşen eylem. `'ac'` (adına dokunuşla panel açma) ise "Tekrar dene" paneli yeniden açmayı dener
   * (`onAc`; yeri listeye eklemez); verilmezse ya da `'ekle'` ise bugünkü gibi `onDegistir`.
   * #915: `tekrarsiz` — hata kalıcı ("Bu yer bulunamadı."), "Tekrar dene" yok · `cikarilamaz` — listede ama buradan
   * çıkarılmaz (ad eşleşmeli ikiz; eylem etiketinde "çıkar" yok) · `bilgi` — satırın altında bilgi metni. #1376 KK1: `bilgiOlayi`
   * değişince aynı bilgi yeniden duyurulur.
   */
  ekleDurumu?: (placeId: string, ad: string) => { mesgul: boolean; bekliyor?: boolean; etiket?: string | null; hata?: string | null; hataEylemi?: SatirEylemi; tekrarsiz?: boolean; cikarilamaz?: boolean; pasif?: boolean; bilgi?: string | null; bilgiOlayi?: number };
  onDegistir: (y: HaritaListeYeri) => void;
  /**
   * #1360 KK3: ekran okuyucuya bir kez okunacak kısa durum (ör. konumsuz il satırının adına dokunuştan sonra çözüm sürerken
   * "Açılıyor"). Native'de `useOlayDuyurusu`, web'de görünmez `aria-live` bölgesi; görsel bir şey çizilmez.
   */
  duyuru?: string | null;
  /**
   * #1366 KK2: verilirse duyuru metne değil bu olaya bağlı (ör. çözülen satırın kimliği): aynı metin başka satır için yeniden
   * gelirse de duyurulur. Verilmezse metin değişimi olaydır.
   */
  duyuruOlayi?: unknown;
  /** Yer kartındaki "Ayrıntı"ya dokununca ya da kart yukarı çekilince mekan paneli (mevcut; #964 KK5). */
  onAc: (y: HaritaListeYeri) => void;
  /** #1385 KK2: satırın gövdesine dokunuş (yer kartı açılır) — ekran, başka satırın bilgisini (`bilgi`) kaldırsın diye. */
  onSatirBas?: (y: HaritaListeYeri) => void;
  /** Önerilerin dışındaki pinler (otel, arama sonucu) — pin biçimine göre. #964 KK4: listedeki yerler gizli. */
  ekPinler?: (bicim: 'daire' | 'hap') => HaritaPini[];
  /** Ek pine dokunma (öneri pini dışında). */
  onEkPinBas?: (pinId: string) => void;
  /**
   * Arama satırı (Yer ekle): haritanın üstünde yüzer (KK1); sihirbazda yok. #1285 KK8: işlev verilirse (il listesi varken) üst
   * alan v40 düzeninde — arama metni ("{bölge}'de ara"), bölge seçici hapı ve kategori çipleri buradan verilir; bölge hapları ve
   * sayfadaki kategori sekmeleri çizilmez.
   */
  ust?: ReactNode | ((u: V40UstAlan) => ReactNode);
  /**
   * #1285 KK10: yer kartındaki "Gruba sor" — sohbete yer kartı (`mekan` mesajı; yalnız `place_id`). Verilmezse (sihirbaz: henüz
   * grup yok) çip yok.
   */
  onGrubaSor?: (placeId: string) => void;
  /** Seyahatin saat dilimi: yer kartının açık / kapalı satırı (`trips.tz`). */
  tz?: string;
  /** Dışarıdan kamera isteği (arama sonucu, Listendekiler). */
  odak?: HaritaOdagi;
  sigdir?: HaritaSigdirma;
  /** Dışarıdan vurgu (seçim) — panel açıkken pin vurgulu kalır. */
  seciliPinId?: string | null;
  onHaritaBas?: () => void;
  /** Listenin altı (ek pay). */
  listeAltPay?: number;
  /**
   * KK5: Android geri. Ekran odaktayken kaydolan kendi dinleyicisinden önce bunu çağırır; true = tüketildi (kart kapandı ya da
   * sayfa kısaya indi). Verilmezse bileşen kendi dinleyicisini kurar.
   */
  geriRef?: { current: (() => boolean) | null };
  /**
   * #948 KK1: ekran odakta mı (verilmezse odakta sayılır). Sekmeler arkada kurulu kaldığı için (#79) başka sekmede açılan klavye,
   * arkadaki bu ekranda kartı kapatmasın ve sayfayı kısaya indirmesin.
   */
  ekranOdakta?: boolean;
  /**
   * #909: haritadan ekle — verilirse Google'ın yer ikonları soluk açılır ve dokunulabilir (KK1). Dokunulan yer listede bir satırsa
   * ya da listemizdeyse o pinin yolu (KK4); değilse alt sayfa yer kartına döner. `onEkle` "+ Ekle" (kart kapanır, KK5), `onCikar`
   * "✓ Eklendi" (listeden çıkarır, #945 inceleme 4), `onAc` "Ayrıntı", `onHata` yer açılamadı. `yer` yalnız bellekte (PRD §7).
   */
  haritadan?: {
    onEkle: (yer: TamYer) => void;
    onCikar: (yer: TamYer) => void;
    onAc: (yer: TamYer) => void;
    mesgul?: (placeId: string) => boolean;
    onHata?: (metin: string) => void;
    /**
     * KK4: dokunulan Google yerinin ekrandaki karşılığı — ekranın kendi eşlemesiyle (gün dairesi `g:`, il satırının ikizi `o:`)
     * pin kimliği; verilirse o pinin yolu (`onEkPinBas` / satır kartı) kullanılır. null: `o:` / `m:` eşlemesine bakılır.
     */
    pinBul?: (placeId: string) => string | null;
  } | null;
  testID?: string;
};

export function HaritaListe(p: Props) {
  const { yerler, kategori, ilAdi } = p;
  const [bolge, setBolge] = useState<HaritaBolgesi | null>(p.ilkBolge ?? null);
  const [seciliBolgeHam, setSeciliBolge] = useState<string>('tum');
  // KK3 (v24): elle kaydırma / yakınlaştırma — seçili bölge kalkar, liste görünen alana iner.
  // #846 KK4: son görünümden (`ilkBolge`) seçili bir yerle geri açılışta kamera korunur (#79 KK1; seçili pin kalabalıkta
  // kaybolmasın) — hap durumu görünümle tutarlı olsun diye "Bu alanda · N" seçili açılır.
  const seciliyleDonus = !!p.ilkBolge && !!p.seciliPinId;
  const [elle, setElle] = useState(!ilAdi || seciliyleDonus);
  const [vurgu, setVurgu] = useState<string | null>(null);
  const [odak, setOdak] = useState<HaritaOdagi | undefined>();
  // KK2 (v24): açılışta "Tüm {il}" — harita bir kez bütün yerlere sığar. #846 KK4 · #854 KK2 kuralları aynen.
  const [sigdirme, setSigdirme] = useState<HaritaSigdirma | undefined>(() => {
    if (seciliyleDonus) return undefined;
    if (!ilAdi) return p.sigdir;
    // #1057 ek (a): ilin önerilerinin sınır kutusu + %10; il dışına düşen yer kutuya girmez.
    return kadraj(acilisNoktalari(kategoriyeGore(yerler, kategori), ilMerkezi(yerler, p.merkez)), KADRAJ_UST, KADRAJ_ALT);
  });
  const liste = useRef<FlatList<HaritaListeYeri>>(null);
  // Dışarıdan gelen kamera istekleri ("önceki render" deseni) iç isteklerle aynı sayaçta.
  const [disOdak, setDisOdak] = useState(p.odak);
  if (disOdak !== p.odak) {
    setDisOdak(p.odak);
    if (p.odak) setOdak((o) => ({ ...p.odak!, sayac: Math.max(o?.sayac ?? 0, p.odak!.sayac) + 1 }));
  }
  const [disSigdir, setDisSigdir] = useState(p.sigdir);
  if (disSigdir !== p.sigdir) {
    setDisSigdir(p.sigdir);
    if (p.sigdir) setSigdirme(p.sigdir);
  }

  // ——— v33 düzen: alan, yüzen üst alan, alt sayfa yükseklikleri ———
  const pencere = useWindowDimensions();
  // KK8: kabın klavyesiz yüksekliği. Klavye açıkken gelen küçülme yok sayılır (Android pencereyi küçültse de harita ve sayfa
  // yerinde kalır, zıplamaz).
  const [alanH, setAlanH] = useState(0);
  const [klavye, setKlavye] = useState(false);
  const klavyeRef = useRef(false);
  const alan = alanH > 0 ? alanH : pencere.height;
  const [aramaH, setAramaH] = useState(0);
  const [ustH, setUstH] = useState(0);
  const [kisaH, setKisaH] = useState(KISA_TAHMINI);
  const yukseklik = useMemo(() => yukseklikler33({ alan, kisa: kisaH, ustPay: aramaH + TAM_UST_ARA }), [alan, kisaH, aramaH]);
  const [hal, setHal] = useState<SayfaHali33>('kisa');
  const [kart, setKart] = useState<string | null>(null);
  const [kartH, setKartH] = useState<number>(KART_TAHMINI.fotolu);
  // #964 KK4: bu ekranda (oturumda) listeye eklenen yerler — listede olsalar da "Eklendi" satırı ve turuncu tikli pinle kalır:
  // satırdan / karttan "+ Ekle" ile eklenenler ve oturumda ilk görüldüğünde listede olmayıp sonra listeye giren (mekan paneli,
  // arama) yerler. Ekrandan çıkıp dönünce (`oturum` değişince) ikisi de boşalır: listedeki yerler önerilerden düşer.
  const [eklenenler, setEklenenler] = useState<ReadonlySet<string>>(() => new Set());
  const [ilkListede, setIlkListede] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const [oncekiOturum, setOncekiOturum] = useState(p.oturum);
  if (oncekiOturum !== p.oturum) {
    setOncekiOturum(p.oturum);
    setEklenenler(new Set());
    setIlkListede(new Map());
  }
  // Oturumda ilk kez görülen yerin o anki listede hali ("önceki render" deseni; liste kaydı yüklenene kadar beklenir).
  const listeHazir = p.listeHazir ?? true;
  if (listeHazir && oncekiOturum === p.oturum) {
    const yeni = yerler.filter((y) => !ilkListede.has(y.place_id));
    if (yeni.length > 0) setIlkListede(new Map([...ilkListede, ...yeni.map((y) => [y.place_id, p.listede(y.place_id)] as const)]));
  }
  const buEkrandaEklenen = useMemo(() => {
    const k = new Set(eklenenler);
    for (const [id, ilk] of ilkListede) if (!ilk) k.add(id);
    return k;
  }, [eklenenler, ilkListede]);
  // #909: haritada dokunulan Google yeri (yalnız `place_id`); ad, tür ve konum kartın `tam-yer` sorgusundan (KK6).
  // Sorgu yalnız bir yere dokunulunca kurulan alt bileşende (`GoogleYerSorgusu`); sonucu buraya bildirir. `deneme`: hatadan sonra
  // aynı yere yeniden dokunuş sorguyu yeniden kurar (react-query hatalı sorguyu kurulumda yeniden dener).
  const [googleId, setGoogleId] = useState<string | null>(null);
  const [googleDeneme, setGoogleDeneme] = useState(0);
  const [googleSonuc, setGoogleSonuc] = useState<GoogleSonucu | null>(null);
  const googleGuncel = googleId && googleSonuc?.id === googleId ? googleSonuc : null;
  // Aynı sonuç (aynı nesneler) yeniden yazılmaz: sorgu bileşeni her çizimde bildirir.
  const googleSonucuYaz = useCallback((y: GoogleSonucu) => setGoogleSonuc((o) => (o && o.id === y.id && o.veri === y.veri && o.hata === y.hata ? o : y)), []);
  // Dokunuş → veri arası boş kalmasın: yeni yerin verisi gelene kadar önceki Google kartı açık kalır (hata olursa kapanır).
  const [oncekiGoogle, setOncekiGoogle] = useState<TamYer | null>(null);
  if (googleGuncel?.veri && oncekiGoogle !== googleGuncel.veri) setOncekiGoogle(googleGuncel.veri);
  if (!googleId && oncekiGoogle) setOncekiGoogle(null);
  // #964 KK6–KK7: dokunuş olayındaki ad ve koordinat (yalnız bellekte, yalnız ekranda) — varsa cevap beklenmeden işaret ve kart
  // açılır; önceki kart beklenmez. Yoksa (web: olayda ad yok) #909'daki gibi veri gelene kadar önceki kart kalır.
  const [googleDokunusHam, setGoogleDokunus] = useState<{ id: string; ad: string; konum: Konum } | null>(null);
  const googleDokunus = googleId && googleDokunusHam?.id === googleId ? googleDokunusHam : null;
  // Cevap gelmeden basılan Ekle / Ayrıntı: cevap gelince yapılır. Hata sonrası basılınca eylem korunur ve sorgu yeniden denenir.
  const [googleEylem, setGoogleEylem] = useState<{ id: string; tur: 'ekle' | 'ayrinti' } | null>(null);
  const googleVeri = googleGuncel?.veri ?? (googleId && !googleGuncel?.hata && !googleDokunus ? (oncekiGoogle ?? undefined) : undefined);

  // KK8: klavye açılınca (arama) sayfa kısaya iner. #948 KK1: yalnız ekran odaktayken; kapanış her zaman dinlenir (odaktan çıkarken
  // açık kalan klavyenin kapanışı kaçmasın).
  const ekranOdakta = p.ekranOdakta !== false;
  const ekranOdaktaRef = useRef(ekranOdakta);
  useLayoutEffect(() => {
    ekranOdaktaRef.current = ekranOdakta;
    // Arkadayken açılan klavye ekrana dönünce hâlâ açıksa (Android) durum eşitlenir: kabın klavyeli ölçüsü sayfa yüksekliğine
    // yazılmaz. Kart ve sayfa yüksekliği olduğu gibi kalır (kullanıcı bu ekranda aramaya başlamadı).
    if (ekranOdakta && !klavyeRef.current && Platform.OS !== 'web' && Keyboard.isVisible()) {
      klavyeRef.current = true;
      setKlavye(true);
    }
  }, [ekranOdakta]);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const ac = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => {
      if (!ekranOdaktaRef.current) return;
      klavyeRef.current = true;
      setKlavye(true);
      setHal(klavyeAcilincaHal);
      // #908 KK3: kart kapanınca seçim de kalkar (kartiKapat ile aynı).
      setKart(null);
      setVurgu(null);
      setGoogleId(null);
    });
    const kapa = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => {
      klavyeRef.current = false;
      setKlavye(false);
    });
    return () => {
      ac.remove();
      kapa.remove();
    };
  }, []);

  // #1135 KK2: "Merkez" bölgesi ve 15 km birleşimi seyahat / il merkezinden; otel yalnız uzaklık metinlerinde. #1057 ek Karar 1:
  // il merkezi listeden (`ilMerkezi`: "merkeze_km" ≤ 2 yerlerin ortancası, yoksa seyahat merkezi); ikisi de yoksa birleşim yok.
  // #1169 KK2: seyahatin merkezi boşken de `ilMerkezi` çağrılır (Nevşehir "Merkez · 18" merkezsiz seyahatte de).
  const bolgeMerkez = p.merkez;
  const bolgeler = useMemo(() => (ilAdi ? bolgeleriTuret(yerler, ilMerkezi(yerler, bolgeMerkez)) : []), [yerler, ilAdi, bolgeMerkez]);
  // #964 KK3 · KK4: önerilerde kalanlar (listede olan yer düşer; bu ekranda eklenen kalır) kategoriye göre — liste ve harita aynı
  // dizi, aynı sıra (bölge hapı sayıları da). Bölgeler bütün yerlerden: ekleme bölgeleri yeniden gruplamaz.
  const { listede } = p;
  const { listedeGorunur } = p;
  const gecenler = useMemo(
    () => kategoriyeGore(listeHazir ? onerilerdeKalanlar(yerler, listedeGorunur ? (id) => listede(id) && !listedeGorunur(id) : listede, buEkrandaEklenen) : yerler, kategori),
    [yerler, listede, listedeGorunur, buEkrandaEklenen, listeHazir, kategori],
  );
  // #965: görünen alan aynı yerleri gösterdikçe aynı dizi — kaydırma liste ve alt sayfayı yeniden çizdirmez.
  const alanda = useAyniDizi(useMemo(() => alandakiler(gecenler, bolge), [gecenler, bolge]));
  // #1038 KK2: hap sayısı = o hap seçiliyken listedeki öneri sayısı (liste başlığıyla aynı fonksiyon, `oneriSayisi`).
  // #1100 KK1 · KK2: seçili bölgenin hapı son önerisi eklenince "· 0" ile kalır; başka hapa geçince (ya da elle gezinmede) gizlenir.
  const hapSecili = elle ? null : seciliBolgeHam;
  const haplar = useMemo(
    () => bolgeHapSatiri({ bolgeler, gecenler, ilAdi, elle, alanSayisi: oneriSayisi(alanda, listede), listede, secili: hapSecili }),
    [bolgeler, gecenler, ilAdi, elle, alanda, listede, hapSecili],
  );
  // KK2 · KK5 (v24): seçili bölgede geçen yer kalmadıysa (kategori değişti; hap yok) seçim "Tüm {il}". #1100: bütün yerleri
  // eklendiyse hap "· 0" ile kalır, seçim (liste başlığı, kadraj) değişmez.
  const seciliBolge = gecerliBolge(seciliBolgeHam, haplar);
  // #1100 (inceleme): seçili bölge hap satırından düştüyse (kategori değişti; ekrandan çıkıp dönünce `oturum` eklenenleri düşürdü)
  // seçim kalıcı olarak "Tüm {il}" olur (yer sonra geri alınınca bölgeye kendiliğinden dönülmez) ve kamera bütün yerlere sığar
  // (liste başlığı ile harita aynı yeri göstersin). Elle gezinmede kamera kullanıcıda kalır.
  if (seciliBolge !== seciliBolgeHam) {
    setSeciliBolge(seciliBolge);
    if (!elle) {
      const k = kadraj(haplar.find((h) => h.id === 'tum')?.noktalar ?? [], KADRAJ_UST, KADRAJ_ALT);
      if (k) setSigdirme(k);
    }
  }
  const satirlar = useMemo(() => (elle ? alanda : bolgedekiler(gecenler, bolgeler, seciliBolge)), [elle, alanda, gecenler, bolgeler, seciliBolge]);
  // #1020 KK7: "Yakındaki diğer yerler" — yalnız haritadan ekleme olan ekranda (Yer ekle, sihirbaz) ve bir bölge hapı seçiliyken
  // (elle gezinmede ya da il listesi yokken bölüm yok). Alan bölgenin bütün yerlerinden (sekme değişince aynı); KK6: Manzara ve
  // Aktivite sekmesinde bölüm yok.
  const digerVar = !!p.haritadan;
  const digerAlan = useMemo(() => (digerVar ? digerAlani({ yerler, bolgeler, seciliBolge, elle, ilVar: !!ilAdi }) : null), [digerVar, yerler, bolgeler, seciliBolge, elle, ilAdi]);
  const digerSekme = digerAlan ? digerSekmesi(kategori) : null;
  // KK6 · KK9 (Ürün değişiklik isteği 2): bölge + sekme başına bir çağrı — her sekme o bölgede ilk açıldığında kendi `istek`
  // tipleriyle; Hepsi birleşik çağrı. Bölüm yalnız eşlemesi olan sekmede (Manzara, Aktivite yok). Anahtar bölge + sekme.
  const digerAnahtar = digerAlan && digerSekme ? `${digerAlan.anahtar}|${digerSekme}` : null;
  // #1285 KK9b · #1332 KK1: gri kip (bir bölge ya da kategori seçili): zemin kapalı, "Yakındaki diğer yerler" haritada gri pin.
  // "Tüm {il}" ve elle gezinme seçim değil (KK3: zemin açık, #909 dokunup ekleme).
  const bolgeSecili = !!ilAdi && !elle && seciliBolge !== 'tum';
  const griKip = v40GriKip(kategori, bolgeSecili);
  // KK7 tembel: bölüm göründüğünde anahtarı istenenlere girer; bir kez istenen anahtar ekran açıkken istenmiş kalır.
  // #1285 KK6a · KK6b: gri kipte sorgu bölümün görünmesini beklemeden hemen kurulur (gri pinler bölgeye girince gelir). Anahtar
  // ve önbellek aynı (bölge + sekme başına en çok bir çağrı); gri kip kapalıyken bugünkü gibi tembel.
  const [digerIstenen, setDigerIstenen] = useState<ReadonlySet<string>>(() => new Set());
  const digerIstendi = !!digerAnahtar && (griKip || digerIstenen.has(digerAnahtar));
  const digerGoster = useCallback(() => {
    if (digerAnahtar) setDigerIstenen((o) => (o.has(digerAnahtar) ? o : new Set([...o, digerAnahtar])));
  }, [digerAnahtar]);
  // Sorgu yalnız istenince kurulan alt bileşende (`DigerSorgusu`); sonucu anahtarıyla buraya bildirir.
  const [digerSonuc, setDigerSonuc] = useState<DigerSonucu | null>(null);
  const digerSonucuYaz = useCallback((y: DigerSonucu) => setDigerSonuc((o) => (o && o.anahtar === y.anahtar && o.veri === y.veri && o.hata === y.hata ? o : y)), []);
  const digerGuncel = digerAnahtar && digerSonuc?.anahtar === digerAnahtar ? digerSonuc : null;
  // ——— #1020 "Yakındaki diğer yerler" bölümü ———
  // KK8: önerilerimizde (bu ekranın bütün önerileri, sekmeden bağımsız) ya da listede olan yer çıkmaz. Liste kaydı yüklenmeden
  // satır gösterilmez (listedeki yer bir an görünmesin).
  const oneriIdleri = useMemo(() => new Set(yerler.map((y) => y.place_id)), [yerler]);
  const digerHam = digerGuncel?.veri;
  const digerSatirlari_ = useMemo(
    () => (digerHam && listeHazir ? digerSatirlari(digerHam, digerSekme, oneriIdleri, listede).map((y) => ({ ...y, alt: digerAltMetni(y, p.otel, p.merkez) })) : []),
    [digerHam, digerSekme, listeHazir, oneriIdleri, listede, p.otel, p.merkez],
  );
  // KK9: günlük Google sınırı (429) ya da başka hata: "Şu an gösterilemiyor".
  const digerDurum: DigerDurumu = digerGuncel?.hata ? 'hata' : digerHam && listeHazir ? 'hazir' : 'bekliyor';
  // #908 KK5–KK7: yakınlığa göre seviye (uzak: bölge kümeleri · orta: numaralı daire + kısa ad · yakın: iki satırlı hap); eşik
  // çevresinde korunur (işaretçiler sınırda gidip gelmesin). Bölge yoksa uzak ortaya, "Tüm {il}" seçiliyken yakın ortaya iner.
  const [seviyeHam, setSeviyeHam] = useState<HaritaSeviyesi>(() => haritaSeviyesi(p.ilkBolge ?? null));
  // #1285 KK5 (kanvas `Harita_v40_Uzak`): uzak (il) görünümünde sayı balonu ve küme yok — her öneri nokta, bölge adları büyük gri
  // harf, yalnız en sevilenlerin adı. "Tüm {il}" de uzak sayılır (v32'deki orta seviyeye iniş yok).
  const v40Uzak = seviyeHam === 'uzak';
  // KK2: il listesinin en üst sıradaki ~%20'si "en sevilen" (kategori sekmesinden bağımsız; Google önerilerinde yok).
  const enSevilenIdleri = useMemo(() => enSevilenler(yerler, !!ilAdi), [yerler, ilAdi]);

  // #1285 KK8: üst alan v40 düzeninde mi (ekran işlev verdi ve il listesi var); KK8a: bölge seçici açık mı.
  const ustIslev = typeof p.ust === 'function' ? p.ust : null;
  const v40Ust = !!ustIslev && !!ilAdi;
  const [seciciAcik, setSeciciAcik] = useState(false);

  // #1131 KK3: kart açılırken yapılan sığdırma. Harita alt dolgusu o sırada kartın tahmininden (`KART_TAHMINI`); kartın ilk ölçüsü
  // bundan büyük gelirse kadraj bir kez yeniden sığar (alt kenardaki pinler kartın altında kalmasın). Her yeni sığdırma, pin
  // dokunuşu ve kartın kapanması bekleyeni siler. #1376 KK6: bekleyen, açıldığı kartın yerine bağlı; kart değişince silinir.
  const kartSigdirmasi = useRef<{ k: HaritaSigdirma; id: string } | null>(null);
  // #1376 KK5: web'in görünmez canlı bölgesi (her duyuruda önce boşaltılır, sonra yazılır).
  const [webDuyuru, webDuyur, webDuyuruSil] = useWebCanliBolge();
  const sigdirAt = useCallback((noktalar: Konum[], yan?: { sol: number; sag: number }, enCokZoom?: number) => {
    kartSigdirmasi.current = null;
    const k = kadraj(noktalar, KADRAJ_UST, KADRAJ_ALT, yan, enCokZoom);
    if (k) setSigdirme(k);
    return k;
  }, []);

  const hapBas = (id: string, noktalar: Konum[]) => {
    if (id === 'alan') return;
    // #964 KK3: liste o bölgeye iner — açık yer kartı ve seçim kalkar (harita, kart ve liste farklı yer göstermesin).
    setKart(null);
    setVurgu(null);
    setGoogleId(null);
    setElle(false);
    setSeciliBolge(id);
    // #1057 ek (a): "Tüm {il}"e dönüş açılış kadrajıyla aynı (sınır kutusu + %10, il dışı yer yok).
    if (id === 'tum') {
      sigdirAt(acilisNoktalari(gecenler, ilMerkezi(yerler, p.merkez)));
      return;
    }
    // #1323: bölge kadrajı bölgenin ortasına (yerlerin ortancası). #1374: çekirdekten uzak en çok 2 yer (ve bölgenin en çok
    // dörtte biri) kadraj dışında kalabilir (`bolgeCekirdegi`; listede ve pin olarak dururlar); zoom en çok 15
    // (`BOLGE_KADRAJ_EN_COK_ZOOM`). Yan pay sabit (en büyük daire + 16); kenardaki adı `v40Yerlesim` ekrana sığdırır (sola döner
    // ya da noktaya iner). Biçim öneri pininin çizdiğiyle aynı (`v40OneriPini`: listedeyse `listende`).
    const pay = bolgeKadrajYanPayi(bolgedekiler(gecenler, bolgeler, id).map((y) => ({ v40Bicim: listede(y.place_id) ? ('listende' as const) : ('pin' as const) })));
    sigdirAt(bolgeKadrajNoktalari(noktalar), { sol: pay, sag: pay }, BOLGE_KADRAJ_EN_COK_ZOOM);
  };
  // #908 KK5: bölge kümesine dokununca o bölgeye yakınlaşılır ve üstteki bölge hapı seçilir (hapa dokunmakla aynı).
  const kumeBas = (bolgeId: string) => {
    const hap = haplar.find((h) => h.id === bolgeId);
    if (!hap) return;
    setVurgu(null);
    setKart(null);
    hapBas(hap.id, hap.noktalar);
  };

  // KK7: Konumum — konum yalnız ilk dokunuşta okunmaya başlar (izin sorulmadıysa sistem penceresi, reddedildiyse Ayarlar);
  // konum gelince harita oraya kayar ve konum noktası çizilir.
  const [konumAktif, setKonumAktif] = useState(false);
  const [konumIstek, setKonumIstek] = useState(false);
  const { konum, izin, iste: konumIste, ayarlariAc: konumAyarlari } = useKonum(konumAktif);
  useEffect(() => {
    if (!konumIstek || izin === 'bekliyor') return;
    if (izin === 'sorulmadi') {
      // Tek seferlik dış eylem (sistem penceresi); istek konum gelince tamamlanır.
      konumIste();
      return;
    }
    if (izin === 'reddedildi') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setKonumIstek(false);
      konumAyarlari();
      return;
    }
    if (!konum) return;
    setKonumIstek(false);
    setOdak((o) => odakIstegi(o, konum, Math.max(15, bolge?.zoom ?? p.ilkZoom)));
    // Yalnız istek, izin ya da konum değişince.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [konumIstek, izin, konum]);
  const konumumaGit = useCallback(() => {
    setKonumAktif(true);
    setKonumIstek(true);
  }, []);

  const kartYer = kart ? (yerler.find((y) => y.place_id === kart) ?? null) : null;
  const kartAcik = !!kartYer;
  // #908 KK3: harita ve liste hiçbir an farklı yer göstermez — seçili yer listeden çıkınca (kategori, bölge hapı, elle
  // gezinmede görünen alan) seçim kalkar; yer kartı açıkken kart o yeri gösterir.
  if (vurgu && !kartAcik && !satirlar.some((y) => y.place_id === vurgu)) setVurgu(null);
  // #909 KK3: Google yerinin kartı (veri gelince); listedeki satırın kartıyla aynı anda açık olmaz.
  const googleYer = useMemo(() => (googleVeri && !kartAcik ? haritadanKartYeri(googleVeri) : null), [googleVeri, kartAcik]);
  // #964 KK6–KK7: cevap beklenirken (ya da gelmediyse) dokunuşun kartı — başlık dokunuş olayındaki ad.
  const googleBekleyen = useMemo(
    (): HaritaListeYeri | null =>
      googleDokunus && !googleYer && !kartAcik ? { place_id: googleDokunus.id, ad: googleDokunus.ad, no: 0, lat: googleDokunus.konum.lat, lng: googleDokunus.konum.lng, ilce: null, kategori: null, kategoriAdi: '' } : null,
    [googleDokunus, googleYer, kartAcik],
  );
  const googleKartAcik = !!googleYer || !!googleBekleyen;
  const seciliId = p.seciliPinId ?? (kartAcik ? `o:${kart}` : vurgu ? `o:${vurgu}` : null);
  // KK1: pinin ikinci satırı ("Çarşı · ~4 dk") yalnız yerler / otel değişince.
  const pinAltlari = useMemo(() => new Map(yerler.map((y) => [y.place_id, pinAltMetni(y.kategoriAdi || null, y, p.otel)] as const)), [yerler, p.otel]);
  const { ekPinler, listedekiler } = p;
  const otelKonumu = p.otel;
  const tumPinler = useMemo((): HaritaPini[] => {
    const konumP = konum ? [konumPini('konum', konum)] : [];
    // #1285 KK2 · KK6: v40 öneri pinleri (kategori rengi; en sevilende turuncu nokta); bu ekranda eklenen yer "listende".
    // Hiçbir zoomda küme ya da sayı balonu yok: ad mı nokta mı `v40Yerlesim` karar verir (KK3).
    const yerPinleri = gecenler
      .filter((y): y is HaritaListeYeri & Konum => typeof y.lat === 'number' && typeof y.lng === 'number')
      .map((y) => v40OneriPini(y, { enSevilen: enSevilenIdleri.has(y.place_id), listende: listede(y.place_id), z: siraZ(y.no) }));
    // KK6: otel (ev rozetli ek pin) "Otelin" karesine, arama sonucu kategori pini v40 pinine döner.
    const ekler = (ekPinler?.('daire') ?? []).map(v40eCevir);
    // #1056 KK3: listedeki yerler önerilerde gizli olsa da haritada (turuncu tik, önerilerin üstünde). #1065 KK1: ekranın kendi
    // çizdiği pin (ör. Yer ekle'de arama sonucu) aynı kimlikle ikinci kez çizilmez. #1065 KK5: seçili kategori sekmesine uyanlar.
    const listePinleri = listedekiler?.length
      ? listedekiPinleri({
          listedekiler,
          yerler,
          cizilen: new Set([...yerPinleri, ...ekler].map((x) => x.id)),
          kategori,
          altMetin: (y) => pinAltlari.get(y.place_id) ?? pinAltMetni(kategoriEtiketi(y.primary_type) || null, y, otelKonumu),
        }).map(v40eCevir)
      : [];
    // KK5: uzakta bölge adları (sayı balonu yerine).
    const bolgeAdlari = v40Uzak ? bolgeAdiPinleri(bolgeler, gecenler) : [];
    return [...bolgeAdlari, ...ekler, ...yerPinleri, ...listePinleri, ...konumP];
  }, [ekPinler, v40Uzak, enSevilenIdleri, bolgeler, gecenler, listede, pinAltlari, konum, listedekiler, yerler, otelKonumu, kategori]);
  // #1125 KK2: haritada turuncu tikli (listedeki) pin var mı — "Listendekiler haritada ✓ ile" yalnız o zaman yazar.
  const tikliPinVar = useMemo(() => tumPinler.some((x) => x.v40Bicim === 'listende'), [tumPinler]);
  // #909 KK2: dokunulan Google yeri lacivert daire içinde beyaz kategori glifiyle (kart açıkken).
  // #964 KK6–KK7: cevap gelmeden dokunuşun koordinatında konum ikonlu işaret + ad; cevap gelince ikon kategoriye döner.
  // #985 KK-ek1: cevap gelince işaret dokunuşun koordinatından Google'ın konumuna sıçramaz, kamera süresinde kayar (aynı kimlik).
  // #1006 KK3: kaymanın anahtarı dokunuşun kimliği — Google cevabındaki `place_id` dokunuştakinden farklı olsa da işaret kayar.
  // Dokunuş bilgisi yoksa (web) anahtar yerin kimliği: önceki kart yerinden yeni yere kayılmaz, yeni işaret yerinde çıkar.
  const googlePinHedefi = useMemo(
    () => (googleYer && googleVeri ? { id: googleDokunus?.id ?? googleYer.place_id, konum: { lat: googleVeri.lat, lng: googleVeri.lng } } : googleBekleyen && googleDokunus ? { id: googleDokunus.id, konum: googleDokunus.konum } : null),
    [googleYer, googleVeri, googleBekleyen, googleDokunus],
  );
  const googlePinKonumu = useKayanKonum(googlePinHedefi?.id ?? null, googlePinHedefi?.konum ?? null);
  const googlePin = useMemo(
    () =>
      googleYer && googleVeri && googlePinKonumu
        ? googleYeriPini(googlePinKimligi(googleYer.place_id), googlePinKonumu, googleVeri.ad, v40Gorunumu(null, googleVeri.primary_type).glif)
        : googleBekleyen && googleDokunus && googlePinKonumu
          ? googleDokunusPini(googlePinKimligi(googleDokunus.id), googlePinKonumu, googleDokunus.ad)
          : null,
    [googleYer, googleVeri, googleBekleyen, googleDokunus, googlePinKonumu],
  );
  // #1285 KK3 · KK4 (kanvas r52 `Harita_v40_Genel` · `_PinDili`): v39'un yana ayrışması ve yığın hapı yerine Google tarzı —
  // öncelik sırasıyla (seçili > otel > listende > en sevilen > öneri) ad yerleşir; adı sığmayan öneri 12 pt noktaya iner. Hiçbir
  // öneri gizlenmez (ya ad + pin ya nokta). Ölçek yalnız zoom değişince değişir; aynı ölçek ve kenarda sonuç aynı, pinler titremez
  // (KK12). #1323: ekranın kenarı (`ekranKenari`) her kaydırma sonunda değişir ve yerleşimi yeniden hesaplatır (aşağıda).
  // Dokunulan Google yerinin işareti yerleşime girmez.
  const olcek = ayrismaOlcegi(bolge, pencere.width);
  // #1285 KK9b (kanvas `Harita_v40_Kategori`): kategori seçiliyken zeminin Google yer etiketleri kapalı (`v40HaritaStili`); o
  // kategorinin "Yakındaki diğer yerler" satırları (listedekiyle aynı sorgu; yeni istek yok) haritada gri pin, aynı sırada (liste =
  // harita). Dokunulup kırmızı damlayla seçilen Google yeri gri pin olarak ikinci kez çizilmez. "Hepsi"de gri pin yok.
  // #1332 KK1 · KK2: bir bölge seçiliyken de (seçici satırı, bölge hapı, bölge kümesi; hepsi `hapBas`) aynı kip: zemin kapalı,
  // bölgenin "Yakındaki diğer yerler"i gri pin (`griKip` yukarıda; KK6a: sorgu gri kipte hemen kurulur).
  const digerSecili = googlePin ? (googleDokunus?.id ?? googleYer?.place_id ?? null) : null;
  // #1565 KK4: gri "diğer yerler" pinleri haritada yok (Google katmanı açık); liste bölümü aynen.
  const digerPinleri = useMemo(() => (DIGER_PINLERI_KAPALI ? [] : v40DigerPinleri(digerSatirlari_, griKip, digerSecili)), [digerSatirlari_, griKip, digerSecili]);
  const yerlesimGirdisi = useMemo(() => (digerPinleri.length ? [...tumPinler, ...digerPinleri] : tumPinler), [tumPinler, digerPinleri]);
  // #1323: ekranın kenarı (görünen alan + haritanın eni): kenardaki ad ekrandan taşmaz (sola döner ya da noktaya iner). Kenar her
  // kaydırmada değişir; yerleşimi değişmeyen pin aynı nesne kalır (`useKararliPinler`), işaretçiler yeniden kurulmaz (#965).
  // #1469 KK2: sistem yazı büyütmesi (`fontScale`) bölge adının çakışma kutusuna girer (çizilen ad da onunla büyür; #1479 KK4: 1,3'e kadar).
  const [kapEn, setKapEn] = useState(0);
  const ekranKenari = useMemo(() => v40Ekrani(bolge, kapEn || pencere.width), [bolge, kapEn, pencere.width]);
  const yerlesim = useKararliPinler(
    useMemo(
      () => v40Yerlesim({ pinler: yerlesimGirdisi, olcek, uzak: v40Uzak, seciliId, ekran: ekranKenari, fontScale: pencere.fontScale }),
      [yerlesimGirdisi, olcek, v40Uzak, seciliId, ekranKenari, pencere.fontScale],
    ),
  );
  // #1332 KK3: gri kipe giriş / çıkış kısa solmayla (hareketi azaltta anında); çıkışta zemin solma bitince açılır.
  const griGecisi = useGriGecisi(griKip, yerlesim);
  const tumPinlerG = useMemo(() => [...griGecisi.pinler, ...(googlePin ? [googlePin] : [])], [griGecisi.pinler, googlePin]);
  // Başarım: görünen alanın dışındaki pinler (yarım ekran payla) çizilmez; seçili pin (ve #909 Google yeri) hep çizilir.
  // #965: aynı pinler görünür kaldıkça aynı dizi — harita kaydırılınca çakışma hesabı ve işaretçi planı yeniden kurulmaz.
  const gorunurler = useAyniDizi(
    useMemo(() => gorunurPinler(tumPinlerG, bolge, new Set([...(seciliId ? [seciliId] : []), ...(googlePin ? [googlePin.id] : [])])), [tumPinlerG, bolge, seciliId, googlePin]),
  );
  // #964 KK2: hiçbir zoomda pin sayıya ya da başka biçime dönmez; çakışan adı çekirdek gizler (pin kalır).
  const pinler = gorunurler;

  // KK6 (v24): satıra dokununca pin vurgulanır ve görünen alanda değilse harita ona kayar (zoom aynı).
  const bolgeRef = useRef(bolge);
  useEffect(() => {
    bolgeRef.current = bolge;
  }, [bolge]);
  const ilkZoom = p.ilkZoom;
  // #908 KK3 → #964 KK5: satıra dokununca pin seçilir, alt sayfa küçük yer kartına döner ve harita pini ~300 ms'de kartın
  // üstündeki haritanın ortasına alır (zoom aynı; süre `hareket.ts`, hareketi azaltta anında). Büyük sayfa yalnız "Ayrıntı".
  // #1006 KK1: seçilen pinin hapı ekrana sığsın — kamera pini değil hapın ortasını ortalar (1 px'in boylamı görünen bölgeden;
  // bölge gelmeden açılış zoom'undan: web'de Google zoom'u (256 px'lik dünya karosu), native'de zoom ekranın boylam açıklığına
  // çevrilir (`Harita.native` `zoomDelta`). Harita kabın eninde (web'de pencereden dar olabilir); en yalnız ref'te (#965).
  const genislik = pencere.width;
  const kapEnRef = useRef(0);
  // #1285 KK7: seçili damla konumun ÜSTÜNDE (çapa damlanın ucu), adı sağında — kamera damla + adın ortasını ortalar (#1006 KK1:
  // uzun ad da ekrana sığar). 1 px'in boylamı görünen bölgeden; bölge gelmeden açılış zoom'undan (web'de 256 px'lik dünya karosu).
  const hapMerkezi = useCallback(
    (y: HaritaListeYeri & Konum): Konum => {
      const b = bolgeRef.current;
      const en = Math.max(1, kapEnRef.current || genislik);
      const derecePx = b ? b.lngDelta / en : zoomDelta(ilkZoom) / (Platform.OS === 'web' ? 256 : en);
      return v40SeciliMerkezi({ lat: y.lat, lng: y.lng }, { hapMetin: y.ad }, derecePx);
    },
    [genislik, ilkZoom],
  );
  // #1385 KK2: satır gövdesi dokunuşu ekrana da bildirilir (en son prop ref'ten; `satirBas` sabit kalır, memo'lu satırlar çizilmez).
  const satirBasCagrisi = useRef(p.onSatirBas);
  useEffect(() => {
    satirBasCagrisi.current = p.onSatirBas;
  });
  const satirBas = useCallback(
    (y: HaritaListeYeri) => {
      satirBasCagrisi.current?.(y);
      setVurgu(y.place_id);
      setKart(y.place_id);
      setGoogleId(null);
      if (typeof y.lat !== 'number' || typeof y.lng !== 'number') return;
      const b = bolgeRef.current;
      const merkez = hapMerkezi({ ...y, lat: y.lat, lng: y.lng });
      setOdak((o) => odakIstegi(o, merkez, b?.zoom ?? ilkZoom, { yalnizKaydir: !!b }));
    },
    [ilkZoom, hapMerkezi],
  );
  // v33 KK5 → #964 KK5–KK6: pine ilk dokunuş — sayfa hangi yükseklikte olursa olsun alt sayfa küçük yer kartına döner (ara hal
  // yok; seçili pine yeniden dokunmak kartı açık tutar); kamera pini kartın üstüne kaydırır (zoom aynı). Satır seçili bölgede
  // değilse (komşu bölgenin pini) "Tüm {il}"e geçilir.
  const pinBas = (pinId: string) => {
    kartSigdirmasi.current = null;
    // #909: Google yerinin kendi işaretine dokunmak kartı açık bırakır.
    if (googlePiniMi(pinId)) return;
    // #1285 KK9b: gri Google pini — listedeki "diğer yerler" satırına dokunmakla aynı yol (küçük yer kartı; ad ve konum yalnız ekranda).
    const digerId = digerPiniYeri(pinId);
    if (digerId) {
      const y = digerSatirlari_.find((x) => x.place_id === digerId);
      if (y) yerBas(y.place_id, { ad: y.ad, konum: { lat: y.lat, lng: y.lng } });
      return;
    }
    setGoogleId(null);
    const bolgeId = pinBolgesi(pinId);
    if (bolgeId) {
      kumeBas(bolgeId);
      return;
    }
    const id = pinYeri(pinId);
    const y = id ? yerler.find((x) => x.place_id === id) : undefined;
    if (!id || !y) {
      // #1056 KK3: listedeki yerin (önerilerde yok) pini — ek pin yolu yoksa (sihirbaz) Google yerinin kartı "✓ Eklendi" ile.
      if (id && !p.onEkPinBas && p.haritadan && pinId.startsWith('m:')) {
        yerBas(id);
        return;
      }
      p.onEkPinBas?.(pinId);
      return;
    }
    setVurgu(id);
    setKart(id);
    // #1056 KK3 (inceleme O1): listede olup satırlarda gizli yerin tikli pini bölgeyi "Tüm {il}"e sıfırlamaz; yalnız kart açılır.
    // #1119 KK2 (#964 KK3): seçim "Tüm {il}"e geçerken kamera da bütün yerlere sığar (hap dokunuşuyla aynı kadraj); harita ile
    // liste ayrışmaz. Sığdırma pine kaydırmanın yerine geçer (iki kamera isteği üst üste gönderilmez).
    if (!satirlar.some((x) => x.place_id === id) && !elle && !listede(id)) {
      setSeciliBolge('tum');
      const k = sigdirAt(haplar.find((h) => h.id === 'tum')?.noktalar ?? []);
      kartSigdirmasi.current = k ? { k, id } : null;
      return;
    }
    if (typeof y.lat === 'number' && typeof y.lng === 'number') {
      const merkez = hapMerkezi({ ...y, lat: y.lat, lng: y.lng });
      setOdak((o) => odakIstegi(o, merkez, bolgeRef.current?.zoom ?? ilkZoom, { yalnizKaydir: true }));
    }
  };

  // Kart kapanınca seçim de kalkar (pin seçili kalıp listede karşılığı görünmesin, KK3).
  const kartiKapat = useCallback(() => {
    kartSigdirmasi.current = null;
    setKart(null);
    setVurgu(null);
    setGoogleId(null);
    setGoogleEylem(null);
    // Aynı yere yeniden dokununca eski hata metni bir an bile görünmesin.
    setGoogleSonuc(null);
  }, []);

  // #909 KK4: dokunulan Google yeri haritadaki kendi pinlerimizden biriyse (listedeki satır ya da listemizdeki yer) kart açılmaz,
  // o pinin mevcut yolu (#920 KK5). Değilse yer kartı Google yeriyle açılır; veri `tam-yer` sorgusundan gelir.
  const yerBas = (placeId: string, dokunus?: YerDokunusu) => {
    // #955 KK3: boş ya da eksik `placeId` (bazı POI olayları) — hiçbir şey yapılmaz; açık kart kalır, duyuru yok.
    if (typeof placeId !== 'string' || placeId.trim() === '') return;
    const ekran = p.haritadan?.pinBul?.(placeId) ?? null;
    if (ekran) return pinBas(ekran);
    // #908 × #909 KK4: uzak seviyede satırlar bölge kümesinde, `o:` pini yok — listedeki satır yine o satırın yolundan açılır.
    if (yerler.some((y) => y.place_id === placeId)) return pinBas(`o:${placeId}`);
    const pin = haritadakiPin(placeId, tumPinler);
    // Listemizdeki ek pinin (m:) yolu yoksa (sihirbaz) kart "✓ Eklendi" ile açılır.
    if (pin && (pin.startsWith('o:') || p.onEkPinBas)) return pinBas(pin);
    // #964 KK6–KK7: dokunuş olayında ad ve koordinat varsa işaret ve kart hemen (açık satır kartı şimdi kapanır); yoksa açık kart
    // veri gelene kadar kalır (aşağıda kapanır). Ekran okuyucuya yükleniyor duyurusu.
    const dokunusAdi = dokunus?.ad ?? null;
    const dokunusKonumu = dokunus?.konum ?? null;
    setGoogleDokunus(dokunusAdi && dokunusKonumu ? { id: placeId, ad: dokunusAdi, konum: dokunusKonumu } : null);
    if (dokunusAdi && dokunusKonumu) setKart(null);
    // Aynı yere ikinci dokunuş bekleyen Ekle / Ayrıntı'yı silmez (hata varsa aşağıda yeniden denenir).
    if (placeId !== googleId) setGoogleEylem(null);
    setVurgu(null);
    AccessibilityInfo.announceForAccessibility(t('kesfet.haritadan.yukleniyor'));
    if (placeId === googleId && googleGuncel?.hata) {
      setGoogleSonuc(null);
      setGoogleDeneme((n) => n + 1);
    }
    setGoogleId(placeId);
  };
  // Google yerinin verisi geldi: açık satır kartı şimdi kapanır (satır kartı her zaman Google dokunuşundan önce açılmıştır —
  // pine dokunuş Google seçimini temizler).
  if (googleGuncel?.veri && kart !== null) setKart(null);
  // KK3: veri gelince kamera yeri kartın üstüne kaydırır (zoom aynı; harita alt dolgusu kart kadar) — her yer için bir kez.
  const [odaklananGoogle, setOdaklananGoogle] = useState<string | null>(null);
  if (googleYer && googleVeri && odaklananGoogle !== googleYer.place_id) {
    setOdaklananGoogle(googleYer.place_id);
    setOdak((o) => odakIstegi(o, { lat: googleVeri.lat, lng: googleVeri.lng }, bolge?.zoom ?? p.ilkZoom, { yalnizKaydir: true }));
  }
  if (!googleId && odaklananGoogle !== null) setOdaklananGoogle(null);
  // Yer açılamadıysa (bağlantı, günlük sınır, Google hatası) ekranın hata yolu; kart açılmaz. #964 KK6–KK7: dokunuşun kartı
  // açıksa mevcut hata metni kartta gri çizgilerin yerine geçer (ekranın hata yolu ayrıca söylemez).
  const googleHataHam = googleGuncel?.hata ?? null;
  const googleHataMetni = googleHataHam ? placesHatasi(googleHataHam, t('kesfet.haritadan.acilamadi')) : null;
  const googleHata = googleDokunus ? null : googleHataHam;
  const onHataRef = useRef(p.haritadan?.onHata);
  useEffect(() => {
    onHataRef.current = p.haritadan?.onHata;
  });
  useEffect(() => {
    if (googleHata) onHataRef.current?.(placesHatasi(googleHata, t('kesfet.haritadan.acilamadi')));
  }, [googleHata]);
  // #964 KK6–KK7: cevap gelmeden basılan Ekle / Ayrıntı cevap gelince yapılır (kartın düğmeleriyle aynı yol).
  const googleEkle = useCallback(
    (veri: TamYer) => {
      if (listede(veri.place_id)) return p.haritadan?.onCikar(veri);
      p.haritadan?.onEkle(veri);
      setGoogleId(null);
    },
    [listede, p.haritadan],
  );
  // #964 KK6–KK7: dokunuşun kartında Ekle / Ayrıntı — eylem saklanır; cevap hatayla döndüyse sorgu yeniden denenir.
  const googleHataVar = !!googleGuncel?.hata;
  const googleEylemIste = useCallback(
    (id: string, tur: 'ekle' | 'ayrinti') => {
      setGoogleEylem({ id, tur });
      if (googleHataVar) {
        setGoogleSonuc(null);
        setGoogleDeneme((n) => n + 1);
      }
    },
    [googleHataVar],
  );
  // Eylem istenen yere bağlı (sorgunun kimliği), Google'ın döndürdüğü `place_id`'ye değil.
  const googleHazirVeri = googleGuncel?.veri && googleEylem && googleGuncel.id === googleEylem.id ? googleGuncel.veri : null;
  // #985 KK-ek2: cevap geldi, eylem bu çizimden sonra (efektte) yapılacak.
  const googleBekleyenEylem = googleHazirVeri && googleEylem ? googleEylem.tur : null;
  useEffect(() => {
    if (!googleEylem || !googleHazirVeri) return;
    // Bekleyen eylem cevapla bir kez yapılır.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setGoogleEylem(null);
    if (googleEylem.tur === 'ekle') googleEkle(googleHazirVeri);
    else p.haritadan?.onAc(googleHazirVeri);
  }, [googleEylem, googleHazirVeri, googleEkle, p.haritadan]);

  // KK5: Android geri — kart açıksa kart kapanır, sayfa büyükse kısaya iner; yoksa olağan geri.
  // #955 KK2: hiç kart açık değilken bir Google yerinin verisi beklenirken (dokunuşta ad yoksa kart da yok) geri tuşu ekrandan
  // çıkmaz; önce bekleyen açılışı iptal eder.
  const googleAciliyor = !!googleId && !googleGuncel?.hata;
  const googleYukleniyor = googleAciliyor && !googleGuncel?.veri;
  const geriIsi = geriTusu33({ kartAcik: kartAcik || googleKartAcik || googleAciliyor, hal });
  const geriIsle = useCallback((): boolean => {
    // #1285 KK8c: bölge seçici açıksa önce o kapanır.
    if (seciciAcik) {
      setSeciciAcik(false);
      return true;
    }
    if (!geriIsi) return false;
    if (geriIsi === 'kartiKapat') {
      // #1029 KK1: yükleniyor duyurusu gitmişti; veri gelmeden iptal de ekran okuyucuya söylenir.
      if (googleYukleniyor) AccessibilityInfo.announceForAccessibility(t('kesfet.haritadan.iptal'));
      kartiKapat();
    } else setHal('kisa');
    return true;
  }, [geriIsi, kartiKapat, seciciAcik, setSeciciAcik, googleYukleniyor]);
  // Ekran kendi (odaktayken kaydolan, tek) geri dinleyicisinden sorar: sekme arkadayken ya da sihirbazın dinleyicisi yeniden
  // kaydolunca geri tuşu yanlış yere gitmesin. `geriRef` verilmezse (yalnız testler) kendi dinleyicisi.
  const { geriRef } = p;
  useEffect(() => {
    if (!geriRef) return;
    geriRef.current = geriIsle;
    return () => {
      if (geriRef.current === geriIsle) geriRef.current = null;
    };
  }, [geriRef, geriIsle]);
  useEffect(() => {
    if (geriRef || (!geriIsi && !seciciAcik)) return;
    const abone = BackHandler.addEventListener('hardwareBackPress', geriIsle);
    return () => abone.remove();
  }, [geriRef, geriIsi, seciciAcik, geriIsle]);

  // Satır başına alt metin (uzaklık + tempo kestirimi) yalnız yerler / otel / merkez değişince.
  const altMetinler = useMemo(() => new Map(yerler.map((y) => [y.place_id, satirAltMetni(y.kategoriAdi || null, y, p.otel, p.merkez)] as const)), [yerler, p.otel, p.merkez]);
  // Satır geri çağrıları sabit (memo'lu satırlar yeniden çizilmesin); en son prop'lar ref'ten okunur.
  const cagrilar = useRef({ onAc: p.onAc, onDegistir: p.onDegistir });
  useEffect(() => {
    cagrilar.current = { onAc: p.onAc, onDegistir: p.onDegistir };
  });
  const satirAc = useCallback((y: HaritaListeYeri) => cagrilar.current.onAc(y), []);
  // #964 KK4: "+ Ekle" (satır ya da kart) bu ekranda eklenenlere yazılır: liste kaydı gelince de satır "Eklendi" ile kalır.
  const listedeRef = useRef(listede);
  useEffect(() => {
    listedeRef.current = listede;
  });
  const satirDegistir = useCallback((y: HaritaListeYeri) => {
    if (!listedeRef.current(y.place_id)) setEklenenler((e) => (e.has(y.place_id) ? e : new Set([...e, y.place_id])));
    cagrilar.current.onDegistir(y);
  }, []);
  const { ekleDurumu } = p;
  const renderItem = useCallback(
    ({ item }: { item: HaritaListeYeri }) => {
      const d = ekleDurumu?.(item.place_id, item.ad);
      return (
        <YerSatiri24
          yer={item}
          alt={altMetinler.get(item.place_id) ?? ''}
          listede={listede(item.place_id)}
          mesgul={d?.mesgul ?? false}
          bekliyor={d?.bekliyor ?? false}
          ekleEtiketi={d?.etiket ?? null}
          hata={d?.hata ?? null}
          hataEylemi={d?.hataEylemi ?? 'ekle'}
          tekrarsiz={d?.tekrarsiz ?? false}
          cikarilamaz={d?.cikarilamaz ?? false}
          pasif={d?.pasif ?? false}
          bilgi={d?.bilgi ?? null}
          bilgiOlayi={d?.bilgiOlayi}
          vurgulu={vurgu === item.place_id}
          enSevilen={enSevilenIdleri.has(item.place_id)}
          onPress={satirBas}
          onAc={satirAc}
          onDegistir={satirDegistir}
        />
      );
    },
    [altMetinler, listede, ekleDurumu, vurgu, enSevilenIdleri, satirBas, satirAc, satirDegistir],
  );

  // #846 KK1: "Tüm Bolu'ya dön" — ünlü uyumlu yönelme eki; ek kurulamazsa (harfle bitmeyen ad) eksiz metin.
  const ilEkli = ilAdi ? yonelmeEkli(ilAdi) : null;
  const bos = p.bosMetni ?? (elle ? (ilEkli ? t('kesfet.v24.bosAlan', { ilEkli }) : t('kesfet.v24.bosAlanEksiz')) : t('kesfet.v24.bosListe'));

  // #964 KK3: "Merkezde 14 öneri" — seçili bölge (elle gezinmede "Bu alanda"), sayı listedeki satırlar (= haritadaki öneriler).
  const seciliBolgeAdi = elle || !ilAdi ? null : seciliBolge === 'tum' ? ilAdi : (bolgeler.find((b) => b.id === seciliBolge)?.ad ?? ilAdi);
  // #964 KK3: sayı yalnız öneriler — "Eklendi" (listedeki) satırlar sayılmaz. #1038 KK3: hap sayılarıyla aynı fonksiyon.
  const listeOneriSayisi = useMemo(() => oneriSayisi(satirlar, listede), [satirlar, listede]);
  const bolgeBasligi = v37Baslik({ bolgeAdi: seciliBolgeAdi, merkez: !elle && seciliBolge !== 'tum' && seciliBolgeAdi === t('kesfet.v24.merkez'), sayi: listeOneriSayisi });
  // #1285 KK5 · KK9 (kanvas `Harita_v40_Genel` · `_Kategori` · `_Uzak`): v40 üst alanı varken ve bir bölge ("Tüm {il}" dahil)
  // seçiliyken başlık satırı panolardaki gibi; elle gezinmede ("Bu alanda") ve sihirbazda bugünkü başlık.
  const v40Baslikli = v40Ust && !elle;
  const baslik = v40Baslikli ? v40SayfaBasligi({ bolgeBasligi, kategori, sayi: listeOneriSayisi }) : bolgeBasligi;
  const v40TumIl = v40Baslikli && seciliBolge === 'tum';
  // `Harita_v40_Kategori`'de açıklama satırı yok (satırlar "● En sevilen" etiketli); `Harita_v40_Uzak`'ta yerine açıklama cümlesi.
  const v40Aciklamasiz = v40Baslikli && (v40TumIl || kategori !== null);
  // #1065 KK2 "Listendekiler haritada ✓ ile": listede yer varsa ve listedekiler gerçekten gizliyse (gün bağlamında değil); ekran okuyucu da okur.
  // v40 başlığında (#1410 KK3) "N yer listende" gün bağlamında, listedekiler görünürken de yazar.
  const listedeYerVar = p.listeBos !== undefined ? !p.listeBos : yerler.some((y) => listede(y.place_id));
  // #1020 (kanvas r48 `Harita_v38_TumYerler`): bölüm varken sağda "+ yakındaki her yer".
  // Bölüm boş ya da hatalıyken yazmaz (kanvasta yalnız dolu hali çizili; Ürün'e soru).
  const digerBaslikta = !!digerAnahtar && digerBaslikGorunur(digerDurum, digerSatirlari_.length);
  // #1065 KK2 · KK9: listedekiler listede gizli ama haritada tikli pinle — "Listendekiler haritada ✓ ile"; ekran okuyucu "… tikle
  // işaretli" okur (simge okunmaz).
  // #1125 KK2: yazı yalnız haritada en az bir tik çiziliyken — seçili sekmede tik yoksa ya da listedekiler konumsuzsa yazmaz.
  const listedeYazisi = listedeYerVar && !listedeGorunur && tikliPinVar;
  const v40Bilgi = v40Baslikli
    ? v40SayfaBilgisi({
        kategoriSecili: kategori !== null,
        diger: !digerBaslikta ? 'yok' : digerDurum === 'hazir' ? digerSatirlari_.length : 'bekliyor',
        tumIl: v40TumIl,
        bolgeSayisi: v40BolgeSayisi(haplar, bolgeler),
        listedeSayisi: v40ListedeSayisi({ yerler, bolge: bolgeler.find((b) => b.id === seciliBolge), kategori, listede }),
      })
    : undefined;
  const gizliYazisi =
    v40Bilgi !== undefined ? (v40Bilgi?.metin ?? null) : digerBaslikta ? t('kesfet.v38.yakindakiHerYer') : listedeYazisi ? t('kesfet.v37.listendekilerHaritada') : null;
  const gizliErisim =
    v40Bilgi !== undefined
      ? (v40Bilgi?.etiket ?? null)
      : digerBaslikta
        ? t('kesfet.v38.yakindakiHerYerEtiket')
        : listedeYazisi
          ? t('kesfet.v37.listendekilerHaritadaEtiket')
          : null;
  // #562 KK2: ekran okuyucu görünen " · " ayıracını okumaz ("Yemek · 2 öneri" → "Yemek, 2 öneri").
  const tutamak = tutamakErisimi(hal, okunurAyrac(gizliErisim ? `${baslik}, ${gizliErisim}` : baslik));
  const { etiket: tutamakEtiketi, deger: tutamakDegeri, ipucu: tutamakIpucu } = tutamak;
  const tutamakEylemi = useCallback((e: AccessibilityActionEvent) => {
    const ad = e.nativeEvent.actionName;
    if (ad === 'activate') setHal(basliktaDokun);
    if (ad === 'increment') setHal((h) => komsuHal(h, 1));
    if (ad === 'decrement') setHal((h) => komsuHal(h, -1));
  }, []);

  // Sayfanın başlığı (kısa yükseklik): tutamak + başlık (dokununca yükseklik değişir) · sağda "Listendekiler haritada ✓ ile" (#1065 KK2) · kategori
  // sekmeleri (#964 KK3, kanvas `Harita_v37_Liste`). #965: içeriği değişmedikçe aynı öğe (alt sayfa harita kaydırılınca
  // yeniden çizilmez).
  const { kategoriler, ipucuAnahtari, onKategori, sekmeler } = p;
  const enSevilenVar = enSevilenIdleri.size > 0 && !v40Aciklamasiz;
  // #1416 KK1 (kanvas `Harita_v40_Genel`): Genel'de açıklama satırı başlığın 6 pt altında (başlık 10 16 6, açıklama 0 16).
  const v40Genel = v40Baslikli && enSevilenVar;
  const ustIcerik = useMemo(
    () => (
      <View>
        <Pressable
          testID="v33-tutamak"
          accessibilityRole="adjustable"
          accessibilityLabel={tutamakEtiketi}
          accessibilityValue={{ text: tutamakDegeri }}
          accessibilityHint={tutamakIpucu}
          accessibilityActions={[{ name: 'activate' }, { name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={tutamakEylemi}
          onPress={() => setHal(basliktaDokun)}
          style={s.tutamakAlan}>
          <View style={s.tutamak} />
          <View testID="v33-baslik-satir" style={[s.baslikSatir, (v40TumIl || v40Genel) && s.baslikSatirUzak]}>
            <Text style={s.baslik} numberOfLines={1}>
              {baslik}
            </Text>
            {/* Kanvas `Harita_v37_Liste`: sağda 13 #5B6178 bilgi (düğme değil). #1123: dar ekranda başlık değil bu küçülür,
                sağa hizalı en çok 2 satıra iner. */}
            {gizliYazisi ? (
              <Text testID="v37-gizli" style={s.gizliBilgi} numberOfLines={2}>
                {gizliYazisi}
              </Text>
            ) : null}
          </View>
        </Pressable>
        {/* #1285 (kanvas `Harita_v40_Genel`): "● En sevilenler" (10 pt Mandalina nokta) · "✓ Listende" — 13 #5B6178. */}
        {enSevilenVar ? (
          <View testID="v40-aciklama" style={[s.aciklamaSatir, v40Genel && s.aciklamaSatirV40]} accessible accessibilityLabel={`${t('kesfet.v40.enSevilenler')}, ${t('kesfet.v40.listende')}`}>
            <View style={s.aciklamaOge}>
              <View style={s.aciklamaNokta} />
              <Text style={s.aciklamaMetin}>{t('kesfet.v40.enSevilenler')}</Text>
            </View>
            <View style={s.aciklamaOge}>
              <Svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke={renk.metin} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M5 12.5l4.5 4.5L19 7.5" />
              </Svg>
              <Text style={s.aciklamaMetin}>{t('kesfet.v40.listende')}</Text>
            </View>
          </View>
        ) : null}
        {/* #1285 KK5 (kanvas `Harita_v40_Uzak`): "Tüm {il}"de 13 #5B6178 açıklama cümlesi, açıklama satırının yerinde. */}
        {v40TumIl ? (
          <Text testID="v40-uzak-aciklama" style={s.uzakAciklama}>
            {t('kesfet.v40.baslik.uzakAciklama')}
          </Text>
        ) : null}
        {kategoriler && !v40Ust ? (
          <KategoriSekmeleri ipucuAnahtari={ipucuAnahtari} kategoriler={kategoriler} secili={kategori} onSec={onKategori} olcu={V24_SEKME} />
        ) : sekmeler ? (
          // KK10 (v24): `KategoriSekmeleri` ile aynı satır ve ölçü (15 px, aralık 20, alt çizgi 2,5).
          <SekmeSatiri aralik={V24_SEKME.aralik} etiket={t('ilOneri.kategoriEtiketi')} ipucuAnahtari={ipucuAnahtari} keyboardShouldPersistTaps="handled">
            {sekmeler.ogeler.map((o) => (
              <Sekme key={o.id} baslik={o.baslik} boyut={V24_SEKME.boyut} cizgi={V24_SEKME.cizgi} secili={sekmeler.secili === o.id} onPress={() => sekmeler.onSec(o.id)} />
            ))}
          </SekmeSatiri>
        ) : null}
      </View>
    ),
    [tutamakEtiketi, tutamakDegeri, tutamakIpucu, tutamakEylemi, baslik, gizliYazisi, enSevilenVar, v40Genel, v40TumIl, kategoriler, v40Ust, ipucuAnahtari, kategori, onKategori, sekmeler],
  );

  // Harita alt dolgusu görünen sayfa / kart kadar (en çok yarım): Google logosu her halde sayfanın üstünde görünür kalır,
  // kamera kartın üstüne kayar. Tamda harita örtülü; dolgu yarımda kalır.
  const haritaAlt = Math.min(yukseklik.yarim, kartAcik || googleKartAcik ? kartH : yukseklik[hal]);
  const kartDurumu = kartYer ? ekleDurumu?.(kartYer.place_id, kartYer.ad) : undefined;
  // #965: alt sayfanın kartı, Konumum düğmesi ve listesi içerikleri değişmedikçe aynı nesneler — memo'lu alt sayfa harita
  // kaydırılınca ya da pin seçimi dışında yeniden çizilmez.
  const kartMesgul = kartDurumu?.mesgul ?? false;
  const kartEkleEtiketi = kartDurumu?.etiket ?? null;
  const { otel, merkez, tz, haritadan, onGrubaSor: grubaSor } = p;
  const googleMesgul = googleYer ? (haritadan?.mesgul?.(googleYer.place_id) ?? false) : googleBekleyen ? (haritadan?.mesgul?.(googleBekleyen.place_id) ?? false) : false;
  // #1077 KK1: kartın açılış yüksekliği — fotoğraf `tam-yer` önbelleğinden: veri varsa fotoğrafı; yoksa sorgu hatadaysa ya da
  // cihaz çevrimdışıysa fotoğrafsız (KK2 o karede iskeleti kapatır), değilse yükleniyor (iskelet 72 pt: fotoğraflı). Neden yerin
  // kendisinden. Yeni istek yok, yalnız önbelleğe bakılır. Bağlantı `baglanti.ts`'ten: uygulamada `onlineManager` bağlı değil
  // (RN'de hep çevrimiçi der; `MekanPaneli`), çevrimdışını sorgu hatalarından çıkaran tek kaynak orası (PR #1126 Ürün 1. madde).
  const sorguIstemcisi = useContext(QueryClientContext);
  // #1131 KK1: dönüş penceresi çevrimiçi sayılır — sorgu ağa gidecek; kart iskeletli (fotoğraflı) tahminle açılır.
  const cevrimdisi = useDonusteCevrimdisi();
  const tahmin = useCallback(
    (y: HaritaListeYeri) => {
      const durum = sorguIstemcisi?.getQueryState<TamYer>(['tam-yer', y.place_id, tz ?? null]);
      const veri = durum?.data;
      // #1285 KK14: onaylı kendi fotoğrafımız varsa şerit hep var.
      const foto = (!!y.foto_url && !!y.foto_atif) || (veri ? !!veri.foto_uri : durum?.status !== 'error' && !cevrimdisi);
      return kartTahmini({ foto, neden: !!y.neden?.trim() });
    },
    [sorguIstemcisi, tz, cevrimdisi],
  );
  const sayfaKarti = useMemo(
    () =>
      kartYer && kartAcik
        ? { icerik: <YerKarti33 yer={kartYer} kategori={kartYer.kategoriAdi} uzaklik={satirAltMetni(null, kartYer, otel, merkez)} yolReferansi={otel ?? merkez} enSevilen={enSevilenIdleri.has(kartYer.place_id)} onGrubaSor={grubaSor ? () => grubaSor(kartYer.place_id) : null} tz={tz} listede={listede(kartYer.place_id)} mesgul={kartMesgul} ekleEtiketi={kartEkleEtiketi} onEkle={() => {
          const ekleniyor = !listede(kartYer.place_id);
          satirDegistir(kartYer);
          // #909 KK5 ile aynı: "+ Ekle" sonrası kart kapanır, yer tikli pin olur ("Hangi güne koyalım?" bildirimi görünür kalır).
          if (ekleniyor) kartiKapat();
        }} onAyrinti={() => satirAc(kartYer)} onKapat={kartiKapat} />, onKapat: kartiKapat, onYukari: () => satirAc(kartYer), tahmin: tahmin(kartYer), kimlik: kartYer.place_id }
        : googleYer && googleVeri && haritadan
          ? // #909 KK3–KK5: Google yerinin kartı — v33 kartıyla aynı bileşen; listedeyse "✓ Eklendi" (KK4); "+ Ekle" sonrası kapanır.
            // #985 KK-ek2: cevabın geldiği karede bekleyen eylem henüz yapılmadı (efektte yapılır) — o karede de Ekle / Ayrıntı meşgul.
            { icerik: <YerKarti33 yer={googleYer} kategori={googleYer.kategoriAdi} uzaklik={satirAltMetni(null, googleYer, otel, merkez)} yolReferansi={otel ?? merkez} onGrubaSor={grubaSor ? () => grubaSor(googleYer.place_id) : null} tz={tz} listede={listede(googleYer.place_id)} mesgul={googleMesgul || googleBekleyenEylem === 'ekle'} ayrintiMesgul={googleBekleyenEylem === 'ayrinti'} ekleEtiketi={null} onEkle={() => googleEkle(googleVeri)} onAyrinti={() => haritadan.onAc(googleVeri)} onKapat={kartiKapat} />, onKapat: kartiKapat, onYukari: () => haritadan.onAc(googleVeri), tahmin: tahmin(googleYer), kimlik: googleDokunus?.id ?? googleYer.place_id }
          : googleBekleyen && haritadan
            ? // #964 KK6–KK7 (kanvas r48 `Harita_v37_GoogleDokunus`): cevap gelmeden aynı kart — alt satırlar gri çizgi (gelmezse
              // mevcut hata metni); Ekle ve Ayrıntı hemen basılır, cevap gelince yapılır.
              { icerik: <YerKarti33 yer={googleBekleyen} kategori="" uzaklik="" tz={tz} listede={listede(googleBekleyen.place_id)} mesgul={(googleEylem?.tur === 'ekle' && !googleHataMetni) || googleMesgul} ayrintiMesgul={googleEylem?.tur === 'ayrinti' && !googleHataMetni} ekleEtiketi={null} bekliyor hataMetni={googleHataMetni} onEkle={() => googleEylemIste(googleBekleyen.place_id, 'ekle')} onAyrinti={() => googleEylemIste(googleBekleyen.place_id, 'ayrinti')} onKapat={kartiKapat} />, onKapat: kartiKapat, onYukari: () => googleEylemIste(googleBekleyen.place_id, 'ayrinti'), tahmin: tahmin(googleBekleyen), kimlik: googleBekleyen.place_id }
            : null,
    [kartYer, kartAcik, otel, merkez, tz, listede, kartMesgul, kartEkleEtiketi, enSevilenIdleri, grubaSor, satirDegistir, kartiKapat, satirAc, googleYer, googleVeri, haritadan, googleMesgul, googleBekleyenEylem, googleEkle, googleBekleyen, googleEylem, googleHataMetni, googleEylemIste, tahmin, googleDokunus],
  );
  // #1077 KK1: kart açılınca harita alt dolgusu da bu kartın tahmininden başlar (önceki kartın ölçüsünden değil); ölçü gelince o.
  // #1129 KK5–KK6: kart açıkken başka bir pine geçilince de (kısa karttan fotoğraflı karta) dolgu ve pine kaydırmanın görünür alanı
  // yeni kartın tahmininden. Google yerinin bekleyen kartı cevap gelince aynı kart kalır, ölçü korunur.
  // (Kartın yeri `sayfaKarti` ile aynı sırayla seçilir.)
  const dolguKartYeri = kartYer && kartAcik ? kartYer : googleYer && googleVeri && haritadan ? googleYer : googleBekleyen && haritadan ? googleBekleyen : null;
  // Google'ın bekleyen kartı ile cevabın kartı dokunuşun kimliğiyle aynı kart sayılır (#1006 KK3: cevabın `place_id`'si farklı olabilir).
  const dolguKartId = dolguKartYeri ? (dolguKartYeri === googleYer ? (googleDokunus?.id ?? googleYer.place_id) : dolguKartYeri.place_id) : null;
  const [oncekiDolguKartId, setOncekiDolguKartId] = useState<string | null>(null);
  if (dolguKartId !== oncekiDolguKartId) {
    setOncekiDolguKartId(dolguKartId);
    if (dolguKartYeri) setKartH(tahmin(dolguKartYeri));
  }
  // #1376 KK6: kart başka bir yere geçti (Google yeri, satır): önceki kartın bekleyen sığdırması yeni kartın ölçüsüyle yapılmaz.
  useLayoutEffect(() => {
    if (kartSigdirmasi.current && kartSigdirmasi.current.id !== dolguKartId) kartSigdirmasi.current = null;
  }, [dolguKartId]);
  // #1131 KK3: kartın ölçüsü — bekleyen sığdırma varsa ve ölçü dolgunun dayandığı yükseklikten (kart yeni açıldıysa tahmin, açıksa
  // son ölçü; dolgu en çok yarım sayfa) büyükse kadraj bir kez yeniden sığar.
  const kartHRef = useRef(kartH);
  // Ölçü olayından önce güncel olsun diye işlemede (commit), efekt beklenmez.
  useLayoutEffect(() => {
    kartHRef.current = kartH;
  }, [kartH]);
  const yarim = yukseklik.yarim;
  const kartYuksekligi = useCallback(
    (h: number) => {
      setKartH(h);
      const k = kartSigdirmasi.current?.k;
      kartSigdirmasi.current = null;
      if (k && Math.min(yarim, h) > Math.min(yarim, kartHRef.current)) setSigdirme({ ...k });
    },
    [yarim],
  );
  const izinYok = izin === 'reddedildi';
  const konumYukleniyor = konumIstek && izin === 'verildi' && !konum;
  const ustunde = useMemo(() => (klavye ? null : <KonumumDugmesi33 onPress={konumumaGit} izinYok={izinYok} yukleniyor={konumYukleniyor} />), [klavye, konumumaGit, izinYok, konumYukleniyor]);
  const { yukleniyor, listeAltPay } = p;
  // #883 KK3: yükleme göstergesi ekran okuyucuda adıyla; boş metin (sebebiyle) gelince duyurulur.
  const bosOgesi = useMemo(
    () =>
      yukleniyor ? (
        <ActivityIndicator testID="v24-liste-yukleniyor" color={renk.ana} style={s.cark} accessible accessibilityLabel={t('genel.yukleniyor')} />
      ) : (
        <Text testID="v24-liste-bos" style={s.bos} accessibilityLiveRegion="polite">
          {bos}
        </Text>
      ),
    [yukleniyor, bos],
  );

  // Ekleme sürerken çarklı satırlar (kimlik dizisi metniyle: aynı küme aynı nesne, bölüm yeniden çizilmez).
  const digerMesgulAnahtar = digerSatirlari_.filter((y) => p.haritadan?.mesgul?.(y.place_id)).map((y) => y.place_id).join('|');
  const digerMesgul = useMemo(() => new Set(digerMesgulAnahtar ? digerMesgulAnahtar.split('|') : []), [digerMesgulAnahtar]);
  // KK4: satıra dokunmak haritadaki Google yerine dokunmakla aynı yol (küçük yer kartı, ad ve konum yalnız ekranda). KK5 "+ Ekle":
  // haritadan eklemenin yolu — DB'ye yalnız `place_id`, konum ve `primary_type` (PRD §7). En son geri çağrılar ref'ten (memo).
  const digerCagrilar = useRef({ yerBas: (_id: string, _d?: YerDokunusu) => {}, ekle: (_y: TamYer) => {} });
  useEffect(() => {
    digerCagrilar.current = { yerBas, ekle: (y: TamYer) => p.haritadan?.onEkle(y) };
  });
  const digerSatirBas = useCallback((y: DigerYer) => digerCagrilar.current.yerBas(y.place_id, { ad: y.ad, konum: { lat: y.lat, lng: y.lng } }), []);
  const digerEkle = useCallback((y: DigerYer) => digerCagrilar.current.ekle(digerdenTam(y)), []);
  // KK7 (inceleme): ayracın liste içeriğindeki yeri = içerik yüksekliği − alt pay − bölüm yüksekliği. Alt bileşen (liste altlığı)
  // kendi sarmalayıcısında durduğu için kendi `layout.y`'si hep 0'dır; içerik boyu FlatList'in `onContentSizeChange`'inden.
  const [icerikH, setIcerikH] = useState(0);
  const [bolumH, setBolumH] = useState(0);
  const ayracY = digerAyracY({ icerikH, altPay: (listeAltPay ?? 0) + 16, bolumH });
  const digerOgesi = useMemo(
    () => (digerAnahtar ? <DigerYerlerBolumu durum={digerDurum} satirlar={digerSatirlari_} mesgul={digerMesgul} onYukseklik={setBolumH} onSatirBas={digerSatirBas} onEkle={digerEkle} /> : null),
    [digerAnahtar, digerDurum, digerSatirlari_, digerMesgul, digerSatirBas, digerEkle],
  );
  // KK7: bölümün ayracı listenin görünen alanına girince istenir — kısa yükseklikte ve yer kartında değil. Liste yarımda kaymaz;
  // tamda kaydırma eşiği (ayraç − görünen yükseklik) listenin kaydırma olayında denetlenir.
  const gorunenH = Math.max(0, yukseklik[hal] - kisaH);
  const digerEsik = digerAnahtar ? digerEsigi({ istendi: digerIstendi, hal, kartAcik: kartAcik || googleKartAcik, ayracY, gorunenH }) : null;
  // #883 KK3: iOS canlı bölgeyi okumaz; sebepli boş metin (`bosMetni`) liste boşken çıkınca bir kez duyurulur.
  const sebepliBos = !yukleniyor && satirlar.length === 0 ? (p.bosMetni ?? null) : null;
  useEffect(() => {
    if (sebepliBos && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(sebepliBos);
  }, [sebepliBos]);
  const govde = useCallback(
    ({ kaydirilabilir, kaydirma, jest }: { kaydirilabilir: boolean; kaydirma: SharedValue<number>; jest: NativeGesture }) => (
      <V33Listesi
        listeRef={liste}
        jest={jest}
        kaydirma={kaydirma}
        kaydirilabilir={kaydirilabilir}
        data={satirlar}
        extraData={renderItem}
        renderItem={renderItem}
        altPay={listeAltPay ?? 0}
        bos={bosOgesi}
        alt={digerOgesi}
        esik={digerEsik}
        onEsik={digerGoster}
        onIcerikBoyu={setIcerikH}
      />
    ),
    [satirlar, renderItem, listeAltPay, bosOgesi, digerOgesi, digerEsik, digerGoster, setIcerikH],
  );
  // ——— #1285 KK8 üst alan ———
  // KK8b: seçicinin satırları bölge haplarıyla aynı kaynaktan (#1049). KK8c: seçince sayfa kapanır, harita bölgeye (Tüm {il}:
  // açılış kadrajına) gider — hapa dokunmakla aynı yol (`hapBas`).
  const seciciSatirlari = useMemo(() => (v40Ust && ilAdi ? bolgeSeciciSatirlari({ haplar, bolgeler, ilAdi, listede }) : null), [v40Ust, ilAdi, haplar, bolgeler, listede]);
  const seciciKapat = useCallback(() => setSeciciAcik(false), [setSeciciAcik]);
  // #1307: seçici açıkken ekran odağını kaybederse (bildirim, derin bağlantı, başka ekran) seçici kapanır — yoksa ekran düzeyindeki
  // Modal ve sekme çubuğunun perdesi yeni ekranın üstünde kalır. Gezinme dışında (testler) bir şey yapmaz.
  const gezinme = useContext(NavigationContext);
  useEffect(() => {
    if (!gezinme) return;
    return gezinme.addListener('blur', () => setSeciciAcik(false));
  }, [gezinme, setSeciciAcik]);
  // #1307 KK1: üst alan (arama, açık hap, çipler) perde görünür kaldığı sürece — kapanış solması bitene kadar — perdenin üstünde
  // (kanvas: perde z7, üst alan z9); `perdeSoluyor` perdenin `onKapandi`'siyle düşer.
  const perdeAcik = v40Ust && seciciAcik && !!seciciSatirlari;
  const [perdeSoluyor, setPerdeSoluyor] = useState(false);
  const [oncekiPerdeAcik, setOncekiPerdeAcik] = useState(perdeAcik);
  if (perdeAcik !== oncekiPerdeAcik) {
    setOncekiPerdeAcik(perdeAcik);
    setPerdeSoluyor(!perdeAcik);
  }
  const perdeKapandi = useCallback(() => setPerdeSoluyor(false), []);
  // #1307 KK3: seçici kapanınca (✕, perde, geri / Esc, satır seçimi) ekran okuyucu odağı bölge hapına döner — Modal'ın kapanış
  // solması bittikten sonra (web'de Modal odağı açan öğeye kendisi de döndürür; hap kurulu kaldığı için aynı öğe).
  const hapRef = useRef<View>(null);
  const seciciAcildi = useRef(false);
  useEffect(() => {
    if (seciciAcik) {
      seciciAcildi.current = true;
      return;
    }
    if (!seciciAcildi.current) return;
    seciciAcildi.current = false;
    const zaman = setTimeout(() => erisimOdagi(hapRef.current), SURE.kapanis + 50);
    return () => clearTimeout(zaman);
  }, [seciciAcik]);
  const bolgeSec = (b: BolgeSeciciSatiri) => {
    setSeciciAcik(false);
    hapBas(b.id, b.noktalar);
  };
  // KK8 · KK8c: hap ve arama metni seçili bölgeden ("Bolu Merkez", "Bolu Merkez'de ara"); "Tüm {il}"de hap "Tüm Bolu", arama "Bolu'da ara".
  // #1300 KK2: elle gezinmede (liste "Bu alanda · N") hiçbir bölge seçili değil: hap "Tüm {il}", arama "{il}'de ara".
  const hapBolgeHam = elle || seciliBolge === 'tum' ? null : (bolgeler.find((b) => b.id === seciliBolge)?.ad ?? null);
  const hapBolgeAdi = hapBolgeHam ? v40BolgeAdi(hapBolgeHam, ilAdi ?? '') : null;
  const v40UstAlan: V40UstAlan = {
    aramaMetni: v40AramaMetni(hapBolgeAdi ?? ilAdi ?? ''),
    bolgeHapi: v40Ust ? <BolgeHapi ref={hapRef} ad={hapBolgeAdi ?? t('kesfet.v40.secici.tum', { il: ilAdi ?? '' })} acik={seciciAcik} onPress={() => setSeciciAcik((a) => !a)} /> : null,
    cipler: v40Ust && kategoriler ? <KategoriCipleri kategoriler={v40CipSirasi(kategoriler)} secili={kategori} onSec={onKategori} /> : null,
  };
  // #1300 KK3: seçici açıkken perdenin örttüğü katmanlar (harita, liste sayfası) Android ekran okuyucusundan gizlenir.
  const arkaGizli = v40Ust && seciciAcik && !!seciciSatirlari;
  // #1307 KK1: seçici açıkken Gece %32 perdesi sekme çubuğunu da örter (sekme düzeni çizer; düzen dışında bir şey yapmaz).
  const seciciPerdesi = arkaGizli ? ustAlanV40.perde : null;
  useSekmePerdesi(seciciPerdesi);
  // Kadraj yüzen üst alanın (arama + bölge hapları) altına: ölçülen yükseklik üst paya eklenir (ölçü yoksa istek olduğu gibi).
  const haritaSigdirme = useMemo(() => (sigdirme && ustH > 0 ? { ...sigdirme, ust: sigdirme.ust + ustH } : sigdirme), [sigdirme, ustH]);
  // #1360 KK3: ekranın kısa durumu bir kez duyurulur (native); web'de aşağıdaki görünmez canlı bölge okur (#403 kalıbı).
  const duyuru = p.duyuru ?? null;
  useOlayDuyurusu(duyuru, p.duyuruOlayi);
  // #1376 KK5: web'de de olaya bağlı — aynı metin ("Açılıyor") başka satır için yeniden gelirse bölge yeniden okur. Duyuru
  // kalkınca (null) bölge eskisi gibi boşalır (yalnız bu duyuruyu siler; satırın "{ad} eklenemedi."si kalır).
  const sonWebDuyuru = useRef<string | null>(null);
  const webDuyuruYaz = useEffectEvent(() => {
    if (Platform.OS !== 'web') return;
    if (duyuru) webDuyur(duyuru);
    else if (sonWebDuyuru.current) webDuyuruSil(sonWebDuyuru.current);
    sonWebDuyuru.current = duyuru;
  });
  const duyuruAnahtari = p.duyuruOlayi === undefined ? duyuru : p.duyuruOlayi;
  useEffect(() => webDuyuruYaz(), [duyuruAnahtari]);
  // #1376 KK5 → #1385 KK3: web'de satırın "{ad} eklenemedi."si satırın kuruluşuna değil hatanın kendisine bağlı — sanallaştırmayla
  // yeniden kurulan hatalı satır yeniden okunmaz; yalnız yeni (ya da kalkıp yeniden düşen) hata okunur. Hata kalkınca (ya da yer
  // listeden çıkınca) metin bölgeden silinir (yalnız bu duyuru; başka kaynağın sonradan gelen duyurusu kalır).
  const okunanHatalar = useRef(new Map<string, string>());
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const simdiki = new Map<string, string>();
    for (const y of yerler) {
      const d = ekleDurumu?.(y.place_id, y.ad);
      const metin = satirHataDuyurusu(y.ad, d?.hata, d?.hataEylemi);
      if (metin) simdiki.set(y.place_id, metin);
    }
    for (const [id, eski] of okunanHatalar.current) if (simdiki.get(id) !== eski) webDuyuruSil(eski);
    for (const [id, metin] of simdiki) if (okunanHatalar.current.get(id) !== metin) webDuyur(metin);
    okunanHatalar.current = simdiki;
  }, [yerler, ekleDurumu, webDuyur, webDuyuruSil]);

  return (
    <View
      style={s.kap}
      testID={p.testID}
      onLayout={(e) => {
        kapEnRef.current = e.nativeEvent.layout.width;
        if (e.nativeEvent.layout.width !== kapEn) setKapEn(e.nativeEvent.layout.width);
        const h = e.nativeEvent.layout.height;
        // KK8: klavye açıkken gelen küçülme yok sayılır.
        if (h > 0 && (!klavyeRef.current || h > alanH)) setAlanH(h);
      }}>
      {/* KK1: harita tam ekran; alt dolgusu kısa sayfa kadar (Google logosu sayfanın üstünde). Yükseklik klavyesiz alandan. */}
      <View
        style={[s.harita, { height: alan }]}
        accessibilityLabel={t('kesfet.v24.harita')}
        // #1300 KK3: seçici açıkken perdenin altındaki harita TalkBack'te gizli; #1344 KK4: iOS'ta da (sayfanın
        // `accessibilityViewIsModal`'ına ek olarak `accessibilityElementsHidden`, #1338 KK5 `v33-sayfa` ile aynı).
        importantForAccessibility={arkaGizli ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={arkaGizli}>
        <HaritaCekirdegi
          merkez={p.ilkMerkez}
          zoom={p.ilkZoom}
          ilkBolge={p.ilkBolge}
          // #907: öneri, otel ve gün daireleri katmanı (ekran `ekPinler` ile otel / gün katmanını seçer). Gün çizgisi yok:
          // Yer ekle'de seçili günün çizgisinin kanvas karşılığı yok (tasarım bekliyor).
          katmanlar={[{ ad: 'yerEkle', pinler }]}
          // #909 KK1: Google'ın yer ikonları ve adları görünür, dokunulabilir (yalnız `place_id` alınır, KK6); #964 KK7 okunur gri.
          // #1285 KK9b · #1332 KK1: kategori ya da bölge seçiliyken Google'ın yer etiketleri kapalı (Google yerleri gri pin); web'de
          // KK9b'nin mapId yolu (`webMapId`, `reuseMaps`), native'de `poi` kapalı stil + `showsPointsOfInterests` kapalı.
          stil={v40HaritaStili(!!p.haritadan, kategori)}
          onYerBas={p.haritadan ? yerBas : undefined}
          seciliId={seciliId}
          odak={odak}
          sigdir={haritaSigdirme}
          onPinBas={pinBas}
          onHaritaBas={() => {
            setVurgu(null);
            // KK5: haritada boş yere dokununca kart kapanır, sayfa önceki yüksekliğine döner (#909 KK8: Google yerinin kartı da).
            setKart(null);
            setGoogleId(null);
            p.onHaritaBas?.();
          }}
          onElle={() => {
            // #1131 KK3: kullanıcı haritayı elle oynattıysa bekleyen kart sığdırması onu eski kadraja zıplatmasın.
            kartSigdirmasi.current = null;
            setElle(true);
          }}
          haritaYuksekligi={alan - haritaAlt}
          altBosluk={haritaAlt}
          ustBosluk={ustH}
          onBolgeDegisti={(b) => {
            setBolge(b);
            setSeviyeHam((o) => haritaSeviyesi(b, o));
            p.onBolgeDegisti?.(b);
          }}
        />
      </View>
      {/* KK1: arama + süzgeç (Yer ekle) ve bölge hapları haritanın üstünde yüzer. */}
      <View testID="harita-ust-alan" style={[s.yuzen, (seciciAcik || perdeSoluyor) && s.yuzenSecici]} pointerEvents="box-none" onLayout={(e) => setUstH(e.nativeEvent.layout.height)}>
        {p.ust ? (
          <View pointerEvents="box-none" onLayout={(e) => setAramaH(e.nativeEvent.layout.height)}>
            {ustIslev ? ustIslev(v40UstAlan) : (p.ust as ReactNode)}
          </View>
        ) : null}
        {/* Kanvas `Harita_v33_Buyuk`: 34 pt hap, köşe 17, 14 px; beyaz, gölge 0 1 4 %16; seçili Lacivert dolgu, beyaz 800; aralık 8.
            #1285 KK8: v40 üst alanında bölge hapları yok (yerine bölge seçici hapı). Ürün kararı 2: elle gezinmedeki "Bu alanda · N"
            hapı bugünkü görünümü ve davranışıyla kalır (v40'a uyarlanmaz; tasarım bekliyor). */}
        {v40Ust && !elle ? null : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={t('kesfet.v18.bolgeler')} style={s.hapKaydir} contentContainerStyle={s.hapSatir} keyboardShouldPersistTaps="handled">
          {(v40Ust ? haplar.filter((h) => h.id === 'alan') : haplar).map((h) => {
            const secili = h.id === 'alan' ? elle : !elle && h.id === seciliBolge;
            // "Bu alanda · N" yalnız bilgi (dokununca bir şey olmaz): düğme rolü ve seçim durumu okunmaz.
            if (h.id === 'alan')
              return (
                <View key={h.id} testID="bolge-alan" accessible accessibilityLabel={h.metin} style={[s.hap, secili && s.hapSecili]}>
                  <Text style={[s.hapMetin, secili && s.hapMetinSecili]} numberOfLines={1}>
                    {h.metin}
                  </Text>
                </View>
              );
            return (
              <Pressable
                key={h.id}
                testID={`bolge-${h.id}`}
                accessibilityRole="button"
                accessibilityState={{ selected: secili }}
                hitSlop={{ top: 5, bottom: 5 }}
                onPress={() => hapBas(h.id, h.noktalar)}
                style={({ pressed }) => [s.hap, secili && s.hapSecili, pressed && { opacity: 0.85 }]}>
                <Text style={[s.hapMetin, secili && s.hapMetinSecili]} numberOfLines={1}>
                  {h.metin}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        )}
      </View>
      {digerIstendi && digerAlan && digerSekme && digerAnahtar ? <DigerSorgusu key={digerAnahtar} alan={digerAlan} sekme={digerSekme} anahtar={digerAnahtar} onSonuc={digerSonucuYaz} /> : null}
      {googleId && p.haritadan ? <GoogleYerSorgusu key={`${googleId}:${googleDeneme}`} placeId={googleId} tz={p.tz} onSonuc={googleSonucuYaz} /> : null}
      <UcYukseklikliSayfa
        alan={alan}
        yukseklik={yukseklik}
        hal={hal}
        onHal={setHal}
        ust={ustIcerik}
        onUstYukseklik={setKisaH}
        onKartYukseklik={kartYuksekligi}
        kart={sayfaKarti}
        ustunde={ustunde}
        govde={govde}
        erisimGizli={arkaGizli}
      />
      {/* #1307 KK1: perde kanvastaki sırayla — haritanın ve liste sayfasının üstünde, üst alanın (`yuzenSecici`) altında. Sayfa
          ve dokunma katmanı ekran düzeyindeki Modal'da (`BolgeSeciciSayfa`); sekme çubuğundaki perde `useSekmePerdesi` ile. */}
      {v40Ust ? <SolanPerde renk={seciciPerdesi} style={s.seciciPerdesi} testID="v40-secici-ekran-perdesi" onKapandi={perdeKapandi} /> : null}
      {v40Ust && seciciSatirlari ? (
        <BolgeSeciciSayfa acik={seciciAcik} tum={seciciSatirlari.tum} bolgeler={seciciSatirlari.bolgeler} secili={elle ? null : seciliBolge} onSec={bolgeSec} onKapat={seciciKapat} />
      ) : null}
      {/* #1360 KK3: yalnız web — bölge hep yerinde (içerik değişince okunur), görünmez (1 pt, kırpılmış; #1366 KK4 ortak `GORUNMEZ`); kanvasa çizim eklemez. */}
      {Platform.OS === 'web' ? (
        <Text testID="harita-liste-duyuru" style={GORUNMEZ} {...webCanliBolge}>
          {webDuyuru}
        </Text>
      ) : null}
    </View>
  );
}

type GoogleSonucu = { id: string; veri?: TamYer; hata?: unknown };

/**
 * #1020 KK5: "diğer yerler" satırındaki "+ Ekle" haritadan eklemenin yoluna (`haritadan.onEkle`) Google'ın yer kartı biçiminde
 * girer — yalnız eldeki kimlik, ad, konum ve birincil tip; puan, saat, fotoğraf yok (istenmedi). DB'ye yine yalnız `place_id`,
 * konum ve `primary_type` yazılır.
 */
export function digerdenTam(y: DigerYer): TamYer {
  return { place_id: y.place_id, ad: y.ad, lat: y.lat, lng: y.lng, primary_type: y.primary_type, puan: null, puan_sayisi: null, acik: null, kapanis: null, acilis: null, saatler: [], bugun: null, adres: null, ozet: null, foto_uri: null, fotolar: [], google_maps_uri: null };
}

/**
 * #1323: yerleşim yeniden hesaplanınca (ekranın kenarı her kaydırmada değişir) değişmeyen pin önceki nesnesiyle döner: harita
 * işaretçileri ve görünür pin dizisi (`useAyniDizi`) yalnız gerçekten değişen pin için yenilenir. "Önceki render" deseni.
 */
function useKararliPinler(dizi: readonly HaritaPini[]): readonly HaritaPini[] {
  const [onceki, setOnceki] = useState(() => ({ girdi: dizi, cikti: dizi }));
  if (onceki.girdi === dizi) return onceki.cikti;
  const eski = new Map(onceki.cikti.map((x) => [x.id, x] as const));
  const cikti = dizi.map((x) => {
    const e = eski.get(x.id);
    return e && ayniPin(e, x) ? e : x;
  });
  setOnceki({ girdi: dizi, cikti });
  return cikti;
}

/** İki pin aynı mı: alanlar aynı (konum değerce, öbürleri kimlikçe). */
function ayniPin(a: HaritaPini, b: HaritaPini): boolean {
  const ka = Object.keys(a) as (keyof HaritaPini)[];
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => (k === 'konum' ? a.konum.lat === b.konum.lat && a.konum.lng === b.konum.lng : a[k] === b[k]));
}

/**
 * #965: öğeleri (sırasıyla, aynı nesneler) öncekiyle aynı olan dizi için önceki dizi döner — bağlı `useMemo`'lar ve memo'lu
 * bileşenler (harita işaretçi planı, alt sayfa listesi) harita her kaydırıldığında yeniden kurulmaz. "Önceki render" deseni.
 */
function useAyniDizi<T>(dizi: readonly T[]): readonly T[] {
  const [onceki, setOnceki] = useState(dizi);
  const ayni = onceki === dizi || (onceki.length === dizi.length && onceki.every((x, i) => x === dizi[i]));
  if (!ayni) setOnceki(dizi);
  return ayni ? onceki : dizi;
}

/**
 * #909 KK6: dokunulan Google yerinin verisi — yer kartının mevcut `tam-yer` sorgusu (Edge Function `places-full`, 24 sa bellek;
 * kartın açık / kapalı satırıyla aynı anahtar, ikinci istek yok). Yalnız bir yere dokunulunca kurulur; sonucu üst bileşene bildirir.
 */
function GoogleYerSorgusu({ placeId, tz, onSonuc }: { placeId: string; tz?: string; onSonuc: (s: GoogleSonucu) => void }) {
  const q = useTamYer(placeId, tz);
  // Yeniden deneme sürerken hata bildirilmez (hata kutusu iki kez çıkmasın).
  const hata = q.isError && !q.isFetching ? q.error : undefined;
  useEffect(() => {
    onSonuc({ id: placeId, veri: q.data, hata });
  }, [placeId, q.data, hata, onSonuc]);
  return null;
}

/**
 * #1565 KK2: Plan ve Gezi günü haritasında dokunulan Google yerinin küçük kartı — Yer ekle'deki #909 kartıyla aynı bileşen
 * (`YerKarti33`). Veri aynı `tam-yer` sorgusundan (24 sa bellek; kartın açık / kapalı satırıyla aynı anahtar). Cevap gelmeden
 * dokunuşun adıyla (#964 KK6–KK7) gri çizgili kart; ad yoksa (web) cevap beklenir. Hata: dokunuşun adı varsa kartta mevcut hata
 * metni, yoksa kart açılmaz. Konum ve ad yalnız ekranda; DB'ye yalnız ekleme yolunun `place_id`, konum ve `primary_type`'ı.
 */
export function GoogleYerKarti({
  placeId,
  dokunus,
  tz,
  otel,
  listede,
  mesgul,
  ekleEtiketi,
  onEkle,
  onAyrinti,
  onKapat,
  onHata,
  onYukseklik,
}: {
  placeId: string;
  dokunus: { ad: string; konum: Konum } | null;
  tz?: string;
  otel: Konum | null;
  listede: boolean;
  mesgul: boolean;
  /** null: Yer ekle'nin etiketi (`v18EkleEtiketi`). */
  ekleEtiketi: (ad: string) => string | null;
  onEkle: (veri: TamYer) => void;
  onAyrinti: () => void;
  onKapat: () => void;
  /** Dokunuşta ad yoksa (web) kart açılamaz: hata ekranın hata yoluyla söylenir (Yer ekle'deki `haritadan.onHata` gibi). */
  onHata: (metin: string) => void;
  /** Kartın ölçülen yüksekliği (harita alt dolgusu; dokunulan yer kartın altında kalmasın). */
  onYukseklik?: (h: number) => void;
}) {
  const q = useTamYer(placeId, tz);
  const hata = q.isError && !q.isFetching ? q.error : null;
  const hataMetni = hata ? placesHatasi(hata, t('kesfet.haritadan.acilamadi')) : null;
  const adsiz = !dokunus;
  useEffect(() => {
    if (hataMetni && adsiz) onHata(hataMetni);
  }, [hataMetni, adsiz, onHata]);
  const veri = q.data ?? null;
  const yer = useMemo((): HaritaListeYeri | null => {
    if (veri) return haritadanKartYeri(veri);
    if (!dokunus) return null;
    return { place_id: placeId, ad: dokunus.ad, no: 0, lat: dokunus.konum.lat, lng: dokunus.konum.lng, ilce: null, kategori: null, kategoriAdi: '' };
  }, [veri, dokunus, placeId]);
  if (!yer) return null;
  return (
    <View onLayout={onYukseklik ? (e) => onYukseklik(Math.round(e.nativeEvent.layout.height)) : undefined}>
    <YerKarti33
      yer={yer}
      kategori={veri ? yer.kategoriAdi : ''}
      uzaklik={veri ? satirAltMetni(null, yer, otel, null) : ''}
      yolReferansi={otel}
      tz={tz}
      listede={listede}
      // Ekle konum ve tür ister: cevap gelene kadar çip meşgul; hatada (Yer ekle'deki gibi) basılır ve sorgu yeniden denenir.
      mesgul={mesgul || (!veri && !hata)}
      ekleEtiketi={ekleEtiketi(yer.ad)}
      bekliyor={!veri}
      hataMetni={hataMetni}
      onEkle={() => {
        if (veri) onEkle(veri);
        else if (hata) void q.refetch();
      }}
      onAyrinti={onAyrinti}
      onKapat={onKapat}
    />
    </View>
  );
}

type DigerSonucu = { anahtar: string; veri?: DigerYer[]; hata?: boolean };

/**
 * #1020 KK7 · KK9: "Yakındaki diğer yerler" sorgusu — yalnız bölüm görününce kurulur (tembel; #1285 KK6a: gri kipte hemen); aynı bölge + sekme ekran açıkken
 * yeniden istenmez (`useDigerYerler`). Sonucu üst bileşene bildirir. Yeniden deneme sürerken hata bildirilmez.
 */
function DigerSorgusu({ alan, sekme, anahtar, onSonuc }: { alan: DigerAlani; sekme: string; anahtar: string; onSonuc: (s: DigerSonucu) => void }) {
  const q = useDigerYerler(alan, sekme, true);
  const hata = q.isError && !q.isFetching;
  useEffect(() => {
    onSonuc({ anahtar, veri: q.data, hata });
  }, [anahtar, q.data, hata, onSonuc]);
  return null;
}

/**
 * Sayfa gövdesindeki liste: UI iş parçacığında kaydırma konumunu sayfaya bildirir (tamda en üstteyken aşağı çekiş, KK3).
 * #965: memo'lu — kart açılıp kapanırken ya da sayfa yüksekliği değişirken veri aynıysa yeniden çizilmez.
 */
const V33Listesi = memo(function V33Listesi({
  listeRef,
  jest,
  kaydirma,
  kaydirilabilir,
  data,
  extraData,
  renderItem,
  altPay,
  bos,
  alt = null,
  esik = null,
  onEsik,
  onIcerikBoyu,
}: {
  listeRef: RefObject<FlatList<HaritaListeYeri> | null>;
  jest: NativeGesture;
  kaydirma: SharedValue<number>;
  kaydirilabilir: boolean;
  data: readonly HaritaListeYeri[];
  extraData: unknown;
  renderItem: ({ item }: { item: HaritaListeYeri }) => ReactElement;
  altPay: number;
  bos: ReactElement;
  /** #1020: listenin altındaki bölüm ("Yakındaki diğer yerler"). */
  alt?: ReactElement | null;
  /** #1020 KK7: kaydırma bu değere varınca (bölüm göründü) `onEsik` bir kez; null: denetim yok. */
  esik?: number | null;
  onEsik?: () => void;
  /** #1020 KK7: liste içeriğinin yüksekliği (alt bölümün yeri bundan). */
  onIcerikBoyu?: (h: number) => void;
}) {
  // Eşik UI iş parçacığında (kaydırma olayı JS'e her karede gitmez); geçilince bir kez JS'e bildirilir.
  const esikSV = useSharedValue<number | null>(esik);
  useEffect(() => {
    esikSV.set(esik);
    // Liste kaymadan zaten görünüyorsa (yarım yükseklik, kısa liste) hemen.
    if (esik !== null && kaydirma.get() >= esik) onEsik?.();
  }, [esik, esikSV, kaydirma, onEsik]);
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      kaydirma.set(e.contentOffset.y);
      const es = esikSV.get();
      if (es !== null && onEsik && e.contentOffset.y >= es) {
        esikSV.set(null);
        runOnJS(onEsik)();
      }
    },
  });
  return (
    <GestureDetector gesture={jest}>
      <Animated.FlatList
        ref={listeRef as never}
        testID="v33-liste"
        data={data}
        extraData={extraData}
        keyExtractor={(y: HaritaListeYeri) => y.place_id}
        style={s.liste}
        contentContainerStyle={{ paddingBottom: altPay + 16 }}
        keyboardShouldPersistTaps="handled"
        scrollEnabled={kaydirilabilir}
        onScroll={onScroll}
        scrollEventThrottle={16}
        bounces={false}
        overScrollMode="never"
        ListEmptyComponent={bos}
        ListFooterComponent={alt}
        onContentSizeChange={onIcerikBoyu ? (_g: number, h: number) => onIcerikBoyu(h) : undefined}
        renderItem={renderItem}
      />
    </GestureDetector>
  );
});

/**
 * KK7 (kanvas `Harita_v33_Buyuk`): Konumum — 44 pt beyaz daire, gölge 0 2 8 %18, 20 pt Lacivert artı + daire (2,2 çizgi).
 */
function KonumumDugmesi33({ onPress, izinYok, yukleniyor }: { onPress: () => void; izinYok: boolean; yukleniyor: boolean }) {
  return (
    <Pressable
      testID="v33-konumum"
      accessibilityRole="button"
      accessibilityLabel={t('kesfet.v33.konumum')}
      accessibilityHint={izinYok ? t('kesfet.v33.konumumIzinIpucu') : undefined}
      accessibilityState={{ busy: yukleniyor }}
      onPress={onPress}
      style={({ pressed }) => [s.konumum, pressed && { opacity: 0.85 }]}>
      {yukleniyor ? (
        <ActivityIndicator size="small" color={renk.ana} />
      ) : (
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={renk.ana} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
          <Circle cx={12} cy={12} r={5} />
        </Svg>
      )}
    </Pressable>
  );
}

/** "+ Ekle" / "Eklendi" çipinin normal içeriği (#1304 KK3: görünmez ölçüm kopyası da aynısını çizer). */
function EkleCipIcerigi({ listede }: { listede: boolean }) {
  return (
    <>
      <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={listede ? EKLENDI_METIN : renk.metin} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
        <Path d={listede ? 'M5 12.5l4.5 4.5L19 7.5' : 'M12 5v14M5 12h14'} />
      </Svg>
      <Text style={[s.kartCipMetin, { color: listede ? EKLENDI_METIN : renk.metin }]}>{t(listede ? 'kesfet.v33.eklendi' : 'kesfet.v33.ekle')}</Text>
    </>
  );
}

/**
 * #1285 KK10 (UX önerileri kanvası r52 `Harita_v40_Secili`, not `nHarita40`; #1057 `Harita_v39_Kart` kartının yerine): Google
 * tarzı yer kartı — tutamak; ad 21/800 + 32 pt ✕ dairesi (#F1F3F4); "kategori · ● En sevilen" 14 #5B6178 (En sevilen 800
 * Mandalina); "Açık · 18.00'e kadar · otele 11 km · ~15 dk" 14 ("Açık" 700 yeşil); eylem çipleri (38 pt, köşe 19, 14/800):
 * turuncu "+ Ekle", beyaz 1 pt #DADCE0 kenarlı "Yol tarifi" (Google Haritalar derin linki), "Gruba sor" (sohbete yer kartı;
 * yalnız seyahatte), "Paylaş"; yatay foto şeridi (110 × 72, köşe 12; Google'ın fotoğrafı yalnız ekranda, bellekte: `Foto`,
 * PRD §7) + "Foto: {yazar} · Google Maps" atfı; bizim "neden" cümlemiz 14/19 Gece + " · ~1 sa gezilir" gri. İçerik kadar yüksek.
 * Fotoğraf, açık / kapalı ve atıf kartın mevcut `tam-yer` sorgusundan (yeni Google isteği yok; şerit yalnız o sorgunun ilk
 * fotoğrafı — kanvastaki 4 fotoğraf ek Place Photo isteği ister, Ece kararı bekliyor). Kanvasta "Ayrıntı" düğmesi yok: büyük
 * sayfa kartı yukarı çekince ya da ada dokununca açılır. KK9 (v33): açılınca odak ada.
 */
function YerKarti33({ yer, kategori, uzaklik, yolReferansi = null, enSevilen = false, tz, listede, mesgul, ekleEtiketi, bekliyor = false, hataMetni = null, ayrintiMesgul = false, onEkle, onAyrinti, onKapat, onGrubaSor }: { yer: HaritaListeYeri; kategori: string; uzaklik: string; /** #1291 KK2: uzaklık metnindeki nokta (otel, yoksa merkez); yol tarifi modu buradan. */ yolReferansi?: Konum | null; enSevilen?: boolean; tz?: string; listede: boolean; mesgul: boolean; ekleEtiketi: string | null; bekliyor?: boolean; hataMetni?: string | null; ayrintiMesgul?: boolean; onEkle: () => void; onAyrinti: () => void; onKapat: () => void; onGrubaSor?: (() => void) | null }) {
  const tam = useTamYer(yer.place_id, tz);
  const acik = acikDurumu(tam.data);
  // #1291 KK3: ad düğmesi (ekran okuyucuda tek öğe) odaklanır.
  const adRef = useRef<View>(null);
  // #1291 KK5: "+ Ekle" çipinin normal genişliği; meşgulken (çark) çip daralmasın diye `minWidth`.
  const [ekleGenisligi, setEkleGenisligi] = useState<number | null>(null);
  useEffect(() => {
    // Kart sayfası oturunca odak ada (KK9); her yeni yerde yeniden.
    const zaman = setTimeout(() => erisimOdagi(adRef.current as never), 350);
    return () => clearTimeout(zaman);
  }, [yer.place_id]);
  const ekle = { listede, mesgul, onPress: onEkle };
  // #1285 KK14 (kanvas `Harita_v40_FotoAtif`, Ürün 1.–2. madde): listedeki onaylı fotoğraf şeridin ilk karesi, atfı şeridin altında
  // ilk satır (`KapakAtfi` `satir`, #681). Atıfsız fotoğraf hiçbir yerde görünmez.
  const onayliUri = yer.foto_url?.trim() || null;
  const onayli = onayliUri && yer.foto_atif ? { uri: onayliUri, atif: yer.foto_atif } : null;
  const fotoUri = tam.data?.foto_uri ?? null;
  const cevrimdisi = useDonusteCevrimdisi();
  // #1057 K1 · #1077 KK2: gri kutu yalnız sorgu sürerken; çevrimdışı, duraklatılmış, durmuş ya da hatalı sorguda fotoğraf yeri kapanır.
  // #1131 KK1: çevrimiçine dönüş penceresinde (ağ cevap veriyor) sürmekte olan sorgu çevrimiçindeki gibi iskeletle açılır.
  // #1131 KK2: açılmış iskelet, sorgu sürdükçe kalır — çevrimiçiyken tek ağ hatası `cevrimdisi` yapsa da yeniden deneme bitene dek
  // (ilk denemede kapanıp ikinci deneme fotoğrafı getirince kart büyümesin). Çevrimdışı açılan kartta iskelet hiç açılmaz.
  const sorguSuruyor = !tam.data && !tam.isError && tam.fetchStatus !== 'paused' && tam.fetchStatus !== 'idle';
  const iskeletAcilir = sorguSuruyor && !cevrimdisi;
  const [iskeletYeri, setIskeletYeri] = useState<string | null>(null);
  if (iskeletAcilir && iskeletYeri !== yer.place_id) setIskeletYeri(yer.place_id);
  const fotoYukleniyor = iskeletAcilir || (sorguSuruyor && iskeletYeri === yer.place_id);
  const yazar = tam.data?.fotolar?.[0]?.yazar?.trim() || null;
  const yazarBaglantisi = googleYazarBaglantisi(yazar, tam.data?.fotolar?.[0]?.yazar_uri);
  const atifSatiri = yazar ? (
    <View testID="v39-kart-foto-atif" style={s.kartFotoAtifSatir}>
      <Text testID="v39-kart-foto-atif-yazar" style={[s.kartFotoAtifMetin, onayli && s.kartFotoAtifMetinOnayli, s.kartFotoAtifYazar]} numberOfLines={1} ellipsizeMode="tail">
        {t('kapak.atif', { yazar })}
      </Text>
      <Text testID="v39-kart-foto-atif-google" style={[s.kartFotoAtifMetin, onayli && s.kartFotoAtifMetinOnayli]} numberOfLines={1}>
        {` ${t('kapak.atifGoogle')}`}
      </Text>
    </View>
  ) : (
    <Text testID="v39-kart-foto-atif" style={[s.kartFotoAtifMetin, onayli && s.kartFotoAtifMetinOnayli]} numberOfLines={1}>
      {t('kapak.atifGoogleYazarsiz')}
    </Text>
  );
  const googleAtfi = fotoUri && yazar && yazarBaglantisi ? (
    <Pressable
      testID="v39-kart-foto-atif-baglanti"
      accessibilityRole="link"
      accessibilityLabel={t('kapak.erisimGoogleBaglanti', { atif: t('kapak.erisimGoogle', { yazar }) })}
      onPress={() => {
        WebBrowser.openBrowserAsync(yazarBaglantisi).catch(() => {});
      }}
      hitSlop={onayli ? KART_GOOGLE_ATIF_PAYI_ALTTA : { top: 15, bottom: 15, left: 8, right: 8 }}>
      {atifSatiri}
    </Pressable>
  ) : fotoUri ? (
    <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {atifSatiri}
    </View>
  ) : null;
  const gezme = gezmeSuresiMetni(tam.data?.primary_type ?? yer.primary_type ?? null);
  const neden = yer.neden?.trim() || null;
  const konumlu = typeof yer.lat === 'number' && typeof yer.lng === 'number';
  // Yol tarifi: uygulamanın diğer ekranlarındaki Google Haritalar derin linki (yeni istek yok). #1291 KK2: mod Plan ve Gezi'deki
  // bacak kuralıyla (yürüme 40 dk'yı aşarsa araba).
  const yolTarifi = () => {
    if (typeof yer.lat !== 'number' || typeof yer.lng !== 'number') return;
    const hedef = { lat: yer.lat, lng: yer.lng };
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${yolTarifiHedefi(hedef, yer.ad)}&destination_place_id=${encodeURIComponent(yer.place_id)}&travelmode=${yolTarifiModu(yolReferansi, hedef)}`).catch(() => {});
  };
  // Paylaş: sistem paylaşım sayfası — ad + Google Haritalar bağlantısı (yalnız kimlik ve konum; bir yere yazılmaz).
  const paylas = () => {
    const link = konumlu ? `https://www.google.com/maps/search/?api=1&query=${yer.lat},${yer.lng}&query_place_id=${encodeURIComponent(yer.place_id)}` : '';
    Share.share({ message: [yer.ad, link].filter(Boolean).join('\n') }).catch(() => {});
  };
  return (
    <View style={s.kartKap}>
      <View style={s.tutamak} />
      <View style={s.kartGovde}>
        <View style={s.kartUst}>
          <View style={s.kartMetin}>
            {/* Ada dokunmak ayrıntıyı açar (kanvasta Ayrıntı düğmesi yok). #1291 KK3: ad ekran okuyucuda düğme ("{ad}, ayrıntı");
                TalkBack / VoiceOver'da çift dokunuş ayrıntıyı açar. KK9 odağı bu düğmede. */}
            <Pressable
              ref={adRef}
              testID="v33-kart-ayrinti"
              accessibilityRole="button"
              accessibilityLabel={t('kesfet.v40.ayrintiDugmesi', { ad: yer.ad })}
              accessibilityState={{ busy: ayrintiMesgul }}
              onPress={onAyrinti}>
              <Text testID="v33-kart-ad" style={s.kartAd} numberOfLines={2}>
                {yer.ad}
              </Text>
            </Pressable>
            {/* #964 KK6–KK7 (kanvas r48 `Harita_v37_GoogleDokunus`): cevap beklenirken iki gri çizgi; gelmezse mevcut hata metni. */}
            {bekliyor ? (
              hataMetni ? (
                <Text testID="v33-kart-hata" style={s.kartAlt}>
                  {hataMetni}
                </Text>
              ) : (
                <View testID="v33-kart-iskelet">
                  <View style={[s.iskelet, s.iskelet1]} />
                  <View style={[s.iskelet, s.iskelet2]} />
                </View>
              )
            ) : null}
            {!bekliyor && (kategori || enSevilen) ? (
              <Text testID="v39-kart-alt" style={s.kartAlt}>
                {kategori}
                {kategori && enSevilen ? ' · ' : ''}
                {enSevilen ? <Text style={s.kartEnSevilen}>{t('kesfet.v40.enSevilen')}</Text> : null}
              </Text>
            ) : null}
            {!bekliyor ? (
              <Text testID="v33-kart-acik" style={s.kartAlt}>
                {acik ? <Text style={acik.acik ? s.acik : s.kapali}>{acik.acik ? t('mekan.acik') : t('mekan.kapali')}</Text> : null}
                <Text style={s.acikEk}>
                  {acik?.acik && acik.kapanis ? ` · ${saatEkli(acik.kapanis, 'yonelme', '.')} ${t('mekan.panel.kadar')}` : ''}
                  {acik && !acik.acik && acik.acilis && acik.acilis.gun !== 'sonra' ? ` · ${t(acik.acilis.gun === 'bugun' ? 'mekan.panel.acilisBugun' : 'mekan.panel.acilisYarin', { saat: saatNoktali(acik.acilis.saat) })}` : ''}
                  {uzaklik ? `${acik ? ' · ' : ''}${uzaklik}` : ''}
                </Text>
              </Text>
            ) : null}
          </View>
          <Pressable testID="v33-kart-kapat" accessibilityRole="button" accessibilityLabel={t('kesfet.v33.kartiKapat')} onPress={onKapat} hitSlop={6} style={({ pressed }) => [s.kartKapat, pressed && { opacity: 0.7 }]}>
            <Svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke={renk.metin} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M6 6l12 12M18 6L6 18" />
            </Svg>
          </Pressable>
        </View>
        {/* Kanvas `Harita_v40_Secili`: eylem çipleri yatay kayar (dar ekranda son çip kesilmez). */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.kartCipKaydir} contentContainerStyle={s.kartCipler} keyboardShouldPersistTaps="handled">
          <Pressable
            testID="v33-kart-ekle"
            accessibilityRole="button"
            accessibilityLabel={ekleEtiketi ?? v18EkleEtiketi(yer.ad, ekle)}
            accessibilityState={{ selected: listede, busy: mesgul }}
            disabled={mesgul}
            onPress={onEkle}
            hitSlop={{ top: 3, bottom: 3 }}
            onLayout={(e) => {
              // #1291 KK5: yalnız normal haldeki genişlik saklanır (çarkla daralmış ölçü sınır olmaz).
              if (!mesgul) setEkleGenisligi(e.nativeEvent.layout.width);
            }}
            style={({ pressed }) => [s.kartCip, s.kartEkle, listede && s.kartEklendi, mesgul && ekleGenisligi ? { minWidth: ekleGenisligi, justifyContent: 'center' } : null, pressed && { opacity: 0.85 }]}>
            {mesgul ? <ActivityIndicator size="small" color={renk.metin} /> : <EkleCipIcerigi listede={listede} />}
          </Pressable>
          {mesgul && ekleGenisligi === null ? (
            // #1304 KK3: çip ilk çizimde zaten meşgulse normal genişliği hiç ölçülmemiştir; normal içerik görünmez bir kopyada
            // ölçülür (dokunulmaz, ekran okuyucuya kapalı), `minWidth` oradan gelir.
            <View
              testID="v33-kart-ekle-olcum"
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[s.kartCip, s.kartEkleOlcum]}
              onLayout={(e) => setEkleGenisligi(e.nativeEvent.layout.width)}>
              <EkleCipIcerigi listede={listede} />
            </View>
          ) : null}
          {konumlu ? (
            <KartCipi testID="v40-kart-yol" etiket={t('kesfet.v40.yolTarifiEtiket', { ad: yer.ad })} metin={t('kesfet.v40.yolTarifi')} yollar={YOL_TARIFI_IKONU} onPress={yolTarifi} />
          ) : null}
          {onGrubaSor ? <KartCipi testID="v40-kart-gruba-sor" etiket={t('kesfet.v40.grubaSorEtiket', { ad: yer.ad })} metin={t('kesfet.v40.grubaSor')} yollar={SOHBET_IKONU} onPress={onGrubaSor} /> : null}
          <KartCipi testID="v40-kart-paylas" etiket={t('kesfet.v40.paylasEtiket', { ad: yer.ad })} metin={t('kesfet.v40.paylas')} yollar={PAYLAS_IKONU} onPress={paylas} />
        </ScrollView>
        {onayli || fotoUri || fotoYukleniyor ? (
          <View testID="v40-kart-serit" style={s.kartSerit}>
            {onayli ? (
              // Görsel dekoratif: atfı ve ekran okuyucu etiketi hemen altındaki atıf satırında (düğme, "Fotoğraf hakkında").
              <View testID="v40-kart-onayli-foto" style={s.kartFoto} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Foto source={{ uri: onayli.uri }} style={s.kartFotoGorsel} contentFit="cover" accessible={false} />
              </View>
            ) : null}
            {fotoUri ? (
              <View testID="v39-kart-foto" style={s.kartFoto} accessible accessibilityRole="image" accessibilityLabel={yazar ? t('kapak.erisimGoogle', { yazar }) : t('kapak.atifGoogleYazarsiz')}>
                <Foto source={{ uri: fotoUri }} style={s.kartFotoGorsel} contentFit="cover" accessible={false} />
              </View>
            ) : fotoYukleniyor ? (
              <View testID="v39-kart-foto-iskelet" style={[s.kartFoto, s.kartFotoIskelet]} />
            ) : null}
          </View>
        ) : null}
        {onayli || fotoUri ? (
          // Onaylı foto yoksa yalnız Google satırı, bugünkü yerinde (−4). Varsa iki satır, 2 pt arayla: önce onaylı fotoğrafın atfı.
          <View testID="v40-kart-atiflar" style={onayli ? s.kartAtiflar : s.kartFotoAtifKap}>
            {onayli ? <KapakAtfi atif={onayli.atif} satir dokunmaPayi={googleAtfi ? KART_ONAYLI_ATIF_PAYI_USTTE : undefined} /> : null}
            {googleAtfi}
          </View>
        ) : null}
        {bekliyor ? null : neden ? (
          <Text testID="v39-kart-neden" style={s.kartNeden}>
            {`${neden} `}
            <Text testID="v40-kart-gezilir" style={s.kartGezilir}>
              {`· ${gezme}`}
            </Text>
          </Text>
        ) : (
          <Text testID="v40-kart-gezilir" style={[s.kartNeden, s.kartGezilir]}>
            {gezme}
          </Text>
        )}
      </View>
    </View>
  );
}

/**
 * #1285 KK14: iki atıf satırı 2 pt arayla üst üste; dokunma alanları (44 pt) birbirinin üstüne binmesin diye onaylı satırın payı
 * yukarıda (şeridin dokunulmayan karelerine), Google satırınınki aşağıda (dokunulmayan "neden" cümlesine): 23 + 21 (12/16 satır, 2 + 2 dolgu, 1 çizgi) ve 1 + 16 + 27 (#1360 KK4: 12/16 satır).
 */
const KART_ONAYLI_ATIF_PAYI_USTTE = { top: 23, bottom: 1 };
const KART_GOOGLE_ATIF_PAYI_ALTTA = { top: 1, bottom: 27, left: 8, right: 8 };

/** Kanvas `Harita_v40_Secili` çip ikonları (24 × 24, 2,6 çizgi). */
const YOL_TARIFI_IKONU = ['M12 3l8 8-8 8-8-8z', 'M10 13v-2h4l-1.5-1.5M14 11l-1.5 1.5'];
const SOHBET_IKONU = ['M4 5h16v11H9l-5 4z'];
const PAYLAS_IKONU = ['M4 12v7h16v-7M12 3v12M7 8l5-5 5 5'];

/** #1285 KK10 (kanvas `Harita_v40_Secili`): beyaz eylem çipi — 38 pt, köşe 19, 1 pt #DADCE0 kenar, 15 pt Lacivert ikon, 14/800 Lacivert. */
function KartCipi({ testID, etiket, metin, yollar, onPress }: { testID: string; etiket: string; metin: string; yollar: readonly string[]; onPress: () => void }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={etiket} onPress={onPress} hitSlop={{ top: 3, bottom: 3 }} style={({ pressed }) => [s.kartCip, s.kartCipBeyaz, pressed && { opacity: 0.85 }]}>
      <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={renk.ana} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
        {yollar.map((d) => (
          <Path key={d} d={d} />
        ))}
      </Svg>
      <Text style={[s.kartCipMetin, { color: renk.ana }]}>{metin}</Text>
    </Pressable>
  );
}

/** Kanvas `Harita_v33_Yarim` satırındaki "Eklendi" metin rengi (yer kartında da; v18 satırıyla aynı). */
const EKLENDI_METIN = yerEkleV18.eklendiMetin;

/** Kanvas: sekmeler 15 px, aralık 20, alt çizgi 2,5. */
const V24_SEKME = { boyut: 15, aralik: 20, cizgi: 2.5 };

/** #915 KK3: satırın ekleme hatasının ekran okuyucu metni ("{ad} eklenemedi."); panel açma hatasında yok. */
function satirHataDuyurusu(ad: string, hata: string | null | undefined, hataEylemi: SatirEylemi | undefined): string | undefined {
  return hata && hataEylemi !== 'ac' ? t('kesfet.v24.satirEklenemediDuyuru', { ad }) : undefined;
}

/**
 * #1285 KK14 (kanvas r52 `Harita_v40_Kategori`, "listede görseller"): solda 56 pt köşe 10 fotoğraf kutusu + sol altta 22 pt
 * kategori rozeti (`ListeFotoKutusu`), 8 / 16 dolgu, aralık 12. Ad, "● En sevilen", alt satır ve Ekle KK9'daki gibi.
 * #1285 KK9: satır — 30 pt kategori dairesi (v40 rengi, 15 pt beyaz glif), 9 / 16 dolgu, ad
 * 15/800; en sevilende adın yanında "● En sevilen" 11/800 Mandalina (6 pt solda). Öncesi:
 * KK6 · KK9 (kanvas `YerEkle_v24_TumIl`) → #964 (kanvas `Harita_v37_Liste`): satır — 32 pt kategori dairesi (kategori rengi, 16 pt
 * beyaz glif; bu ekranda eklenen: Mandalina dolgu + 15 pt Gece tik), ad 16/800, "kategori · otele X km · ~Y dk" 13 #5B6178,
 * sağda "+ Ekle" / "✓ Eklendi"; 12/16 dolgu, altında 1 pt #E4E7EE çizgi. Numara ve fotoğraf yok. Satıra (ad dahil) dokunma
 * pini seçer ve küçük yer kartını açar (KK5); büyük sayfa kartın "Ayrıntı"sından (ekran okuyucuda satırın "ayrıntıları aç" eylemi).
 */
export const YerSatiri24 = memo(function YerSatiri24({
  yer,
  alt,
  listede,
  mesgul,
  bekliyor,
  ekleEtiketi,
  hata,
  hataEylemi = 'ekle',
  tekrarsiz = false,
  cikarilamaz = false,
  pasif = false,
  bilgi = null,
  bilgiOlayi,
  vurgulu,
  enSevilen = false,
  onPress: onPressYer,
  onAc: onAcYer,
  onDegistir: onDegistirYer,
}: {
  yer: HaritaListeYeri;
  alt: string;
  listede: boolean;
  mesgul: boolean;
  bekliyor: boolean;
  ekleEtiketi?: string | null;
  /** #902 KK3: ekleme hatası (kısa metin); varken satırda "Tekrar dene". */
  hata?: string | null;
  /** #1360 KK2: düşen eylem; `'ac'` ise "Tekrar dene" paneli yeniden açar (`onAc`), eklemez. */
  hataEylemi?: SatirEylemi;
  /** #915 KK2: kalıcı hata ("Bu yer bulunamadı."); "Tekrar dene" yok. */
  tekrarsiz?: boolean;
  /** #915 KK1: listede ama buradan çıkarılmaz (ad eşleşmeli ikiz); eylem etiketinde "çıkar" yok. */
  cikarilamaz?: boolean;
  /** #874 KK2: ✓'e dokunmak bir şey yapmaz (seçili günde zaten olan yer); düğme ekran okuyucuda devre dışı, "ekle" eylemi yok. */
  pasif?: boolean;
  /** #915 KK1: satırın altında bilgi metni (#388 `EklemeDurumSatiri` bilgi hali). */
  bilgi?: string | null;
  /** #1376 KK1: değişince bilgi yeniden duyurulur (aynı ikiz satıra her dokunuş). */
  bilgiOlayi?: number;
  vurgulu: boolean;
  /** #1285 KK9: il listesinde en üst sıralarda — adın yanında "● En sevilen". */
  enSevilen?: boolean;
  onPress: (y: HaritaListeYeri) => void;
  onAc: (y: HaritaListeYeri) => void;
  onDegistir: (y: HaritaListeYeri) => void;
}) {
  const onPress = () => onPressYer(yer);
  const onAc = () => onAcYer(yer);
  const onDegistir = () => onDegistirYer(yer);
  const ekle = { listede, mesgul, bekliyor, pasif: listede && pasif, onPress: onDegistir };
  const gorunum = v40Gorunumu(yer.kategori, yer.primary_type);
  // #1360 KK2: "Tekrar dene" düşen eylemi yineler — panel açma düştüyse paneli yeniden açar, ekleme düştüyse yeniden ekler.
  const tekrar = hataEylemi === 'ac' ? onAc : onDegistir;
  const eklemeHatasi = !!hata && hataEylemi !== 'ac' && !tekrarsiz;
  // #915 KK3: ekleme hatası ekran okuyucuya yerin adıyla ("{ad} eklenemedi."); nedeni satırın etiketinde (`hata`). Web'deki
  // canlı bölgeye listenin kendisi yazar (#1385 KK3: satırın kuruluşuna bağlı değil).
  const hataDuyurusu = satirHataDuyurusu(yer.ad, hata, hataEylemi);
  const eylemler = [
    // #1366 KK3: panel açma düştüyse ekran okuyucu eylemi de görünen "Tekrar dene" ile aynı işi söyler.
    { name: 'ac', label: hata && hataEylemi === 'ac' ? t('kesfet.v24.adAcTekrar', { ad: yer.ad }) : t('kesfet.v24.adAc', { ad: yer.ad }) },
    // #1376 KK2: çıkarılamayan ikizde bir şey yapmayan eylem sunulmaz (✓ etiketi "{ad} listende." bilgiyi verir).
    ...(ekle.mesgul || (listede && cikarilamaz) || ekle.pasif ? [] : [{ name: 'ekle', label: listede ? (ekle.bekliyor ? t('ilOneri.eylemGuneTekrar') : t('ilOneri.eylemCikar')) : eklemeHatasi ? t('ekleme.tekrarDene') : t('ilOneri.eylemEkle') }]),
  ];
  const eylem = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'ac') onAc();
    if (e.nativeEvent.actionName === 'ekle') onDegistir();
  };
  return (
    <Pressable
      testID={`satir-${yer.place_id}`}
      accessibilityRole="button"
      // #964 KK8: sıra numarası yok ("Kökez Çarşısı, Çarşı · otele 1 km · ~4 dk").
      accessibilityLabel={[v37ErisimMetni(yer.ad, listede), enSevilen ? t('kesfet.v40.enSevilenEtiket') : null, alt, hata].filter(Boolean).join(', ')}
      accessibilityHint={t('kesfet.v37.satirIpucu')}
      accessibilityState={{ selected: vurgulu }}
      accessibilityActions={eylemler}
      onAccessibilityAction={eylem}
      onPress={onPress}
      style={({ pressed }) => [s.satir, vurgulu && s.satirVurgu, pressed && { opacity: 0.85 }]}>
      {/* #1285 KK14 (kanvas `Harita_v40_Kategori`): 56 pt fotoğraf kutusu (onaylı kendi fotoğrafımız; yoksa kategori renginde düz
          zemin + ikon) ve sol altta 22 pt kategori rozeti; bu ekranda eklenen yerde rozet Mandalina + Gece tik (#964, pindeki gibi).
          Ürün 1. madde: atfı olmayan fotoğraf gösterilmez (atıf kartta). */}
      <ListeFotoKutusu id={yer.place_id} onek="liste-foto" fotoUrl={yer.foto_atif ? yer.foto_url : null} zemin={gorunum.renk} glif={gorunum.glif} listede={listede} />
      <View style={s.metin}>
        <View style={s.adSatir}>
          <Text testID={`ad-${yer.place_id}`} style={s.ad} numberOfLines={1}>
            {yer.ad}
          </Text>
          {enSevilen ? (
            <Text testID={`en-sevilen-${yer.place_id}`} style={s.enSevilen} numberOfLines={1} accessible={false}>
              {t('kesfet.v40.enSevilen')}
            </Text>
          ) : null}
        </View>
        {alt ? (
          <Text style={s.alt} numberOfLines={1}>
            {alt}
          </Text>
        ) : null}
        {/* #902 KK3: kanvasta satır hatası çizimi yok; uygulamanın mevcut hata satırı (#388 `EklemeDurumSatiri`: 12 uyarı
            rengi + "Tekrar dene" 12/800 Lacivert) kullanılır. */}
        {hata && !listede ? <EklemeDurumSatiri durum={{ metin: hata, tur: 'hata', tekrar: tekrarsiz ? undefined : tekrar, duyuru: hataDuyurusu }} pasif={mesgul} /> : null}
        {/* #1376 KK1: her dokunuşta yeni anahtar — satır yeniden kurulur, bilgi yeniden duyurulur. */}
        {bilgi && listede ? <EklemeDurumSatiri key={bilgiOlayi} durum={{ metin: bilgi, tur: 'bilgi' }} /> : null}
      </View>
      <V18EkleDugmesi ekle={ekle} etiket={ekleEtiketi ?? v18EkleEtiketi(yer.ad, ekle)} />
    </Pressable>
  );
});

const s = StyleSheet.create({
  kap: { flex: 1, backgroundColor: renk.haritaZemin, overflow: 'hidden' },
  harita: { position: 'absolute', left: 0, right: 0, top: 0, backgroundColor: renk.haritaZemin },
  yuzen: { position: 'absolute', left: 0, right: 0, top: 0, zIndex: 5, elevation: 5 },
  // #1285 KK8a: seçici açıkken üst alan perdenin üstünde (hap Lacivert görünür).
  yuzenSecici: { zIndex: 17, elevation: 17 },
  // #1307: seçicinin ekrandaki perdesi (Gece %32) — harita ve liste sayfasının üstünde, üst alanın altında.
  seciciPerdesi: { zIndex: 16, elevation: 16 },
  hapKaydir: { flexGrow: 0, flexShrink: 0 },
  // Gölge kesilmesin diye satırın altında 6 pt pay.
  hapSatir: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6, gap: 8 },
  hap: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: renk.zemin, justifyContent: 'center', shadowColor: renk.metin, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.16, shadowRadius: 4, elevation: 2 },
  hapSecili: { backgroundColor: renk.ana },
  hapMetin: { fontFamily: yazi.kalin, fontSize: 14, color: renk.metin },
  hapMetinSecili: { fontFamily: yazi.ekstra, color: renk.zemin },
  // Kanvas: tutamak 40 × 5, köşe 3, #D5DAE5, üstten 8; başlık satırı 10 / 16 dolgu, 18/800; "Listende 1 ›" 14/700 Lacivert.
  tutamakAlan: { paddingTop: 8 },
  tutamak: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: yerEkleV18.tutamak },
  // #964 (kanvas `Harita_v37_Liste`): başlık 18/800 solda, bilgi yazısı (#1065 KK2: "Listendekiler haritada ✓ ile") 13 #5B6178 sağda (aynı satır, ortalı).
  baslikSatir: { paddingTop: 10, paddingHorizontal: 16, minHeight: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  // #1410 KK2 (kanvas `Harita_v40_Uzak`): "Tüm {il}"de başlık dolgusu 10 16 6 — açıklama cümlesi başlığın 6 pt altında başlar.
  // #1416 KK1 (kanvas `Harita_v40_Genel`): Genel'de de aynı; açıklama satırı (`aciklamaSatirV40`, dolgu 0 16) 6 pt altta.
  baslikSatirUzak: { paddingBottom: 6 },
  // #1123: başlıktaki sayı kesilmez. Başlık küçülmez (yalnız satırdan uzunsa `maxWidth` ile kesilir); dar ekranda bilgi yazısı
  // küçülür ve sağa hizalı en çok 2 satıra iner. Geniş ekranda ikisi de tek satır, görünüm aynı.
  baslik: { flexShrink: 0, maxWidth: '100%', fontFamily: yazi.ekstra, fontSize: 18, lineHeight: 22, color: renk.metin },
  gizliBilgi: { flexShrink: 1, textAlign: 'right', fontFamily: yazi.normal, fontSize: 13, color: haritaV37.ikincil },
  liste: { flex: 1 },
  aciklamaSatir: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingTop: 4 },
  // #1416 KK1: v40 Genel'de üst dolgu 0; 6 pt boşluk başlık satırının alt dolgusundan (`baslikSatirUzak`).
  aciklamaSatirV40: { paddingTop: 0 },
  aciklamaOge: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  aciklamaNokta: { width: 10, height: 10, borderRadius: 5, backgroundColor: haritaV40.enSevilen },
  aciklamaMetin: { fontFamily: yazi.normal, fontSize: 13, color: haritaV37.ikincil },
  // #1285 KK5 (kanvas `Harita_v40_Uzak`): açıklama satırıyla aynı yazı (dolgu 0 16, 13 #5B6178). #1410 KK2: üst dolgu 0; 6 pt
  // boşluk başlık satırının alt dolgusundan (`baslikSatirUzak`).
  uzakAciklama: { paddingHorizontal: 16, fontFamily: yazi.normal, fontSize: 13, color: haritaV37.ikincil },
  cark: { paddingVertical: 24 },
  bos: { fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil, textAlign: 'center', paddingVertical: 24, paddingHorizontal: 16 },
  // #1285 KK14 (kanvas `Harita_v40_Kategori`): 8 / 16 dolgu, aralık 12, altta 1 pt #E4E7EE.
  satir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: anaV5.cizgi, backgroundColor: renk.zemin },
  // #908 KK2 (kanvas `Harita_v32_Secili`): açık mavi zemin + 3 pt sol çizgi (sol dolgu 16 → 13, içerik yerinde kalır).
  satirVurgu: { backgroundColor: haritaV32.seciliSatir, borderLeftWidth: 3, borderLeftColor: haritaV32.seciliCizgi, paddingLeft: 13 },
  metin: { flex: 1, minWidth: 0, gap: 2 },
  adSatir: { flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  ad: { flexShrink: 1, fontFamily: yazi.ekstra, fontSize: 15, color: renk.metin },
  // #1285 KK9: "● En sevilen" 11/800 Mandalina, adın 6 pt sağında.
  enSevilen: { flexShrink: 0, marginLeft: 6, fontFamily: yazi.ekstra, fontSize: 11, color: haritaV40.enSevilen },
  alt: { fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil },
  // KK7: Konumum 44 pt beyaz daire, gölge 0 2 8 %18.
  konumum: { width: 44, height: 44, borderRadius: 22, backgroundColor: renk.zemin, alignItems: 'center', justifyContent: 'center', shadowColor: renk.metin, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.18, shadowRadius: 8, elevation: 4 },
  // #1057 KK3 dolu küçük kart (kanvas r50 `Harita_v39_Kart`).
  kartKap: { paddingTop: 8, paddingBottom: 12, backgroundColor: renk.zemin, borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  kartGovde: { paddingTop: 8, paddingHorizontal: 16, gap: 8 },
  kartUst: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  // #1285 KK10: yatay foto şeridi — 110 × 72, köşe 12, aralık 6.
  kartSerit: { flexDirection: 'row', gap: 6, paddingTop: 2 },
  kartFoto: { width: 110, height: 72, borderRadius: 12, overflow: 'hidden', flexShrink: 0 },
  kartFotoGorsel: { width: 110, height: 72 },
  kartFotoIskelet: { backgroundColor: haritaV37.iskelet },
  kartFotoAtifKap: { marginTop: -4 },
  // #1285 KK14 (kanvas `Harita_v40_FotoAtif`): şeritle ilk atıf satırı arası kartın 8 pt aralığı (`KapakAtfi` satırının 2 pt üst
  // dolgusu −2 ile dengelenir); satırlar arası 2.
  kartAtiflar: { marginTop: -2, gap: 2 },
  kartFotoAtifMetin: { fontFamily: yazi.normal, fontSize: 11, lineHeight: 14, color: haritaV39.fotoAtif },
  // #1360 KK4 (kanvas `Harita_v40_FotoAtif`): onaylı fotoğraf atfının altındaki Google atıf satırı 12/16 (onaylı satırla aynı boy).
  kartFotoAtifMetinOnayli: { fontSize: 12, lineHeight: 16 },
  kartFotoAtifSatir: { flexDirection: 'row' },
  kartFotoAtifYazar: { flexShrink: 1 },
  kartMetin: { flex: 1, minWidth: 0, gap: 2 },
  kartAd: { fontFamily: yazi.ekstra, fontSize: 21, color: renk.metin },
  kartAlt: { fontFamily: yazi.normal, fontSize: 14, color: anaV5.ikincil },
  kartEnSevilen: { fontFamily: yazi.ekstra, color: haritaV40.enSevilen },
  kartNeden: { fontFamily: yazi.normal, fontSize: 14, lineHeight: 19, color: renk.metin },
  kartGezilir: { color: anaV5.ikincil },
  // #1285 KK10: eylem çipleri — 38 pt, köşe 19, aralık 8; Ekle turuncu, diğerleri beyaz + 1 pt #DADCE0.
  kartCipKaydir: { flexGrow: 0, marginHorizontal: -16 },
  kartCipler: { flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  kartCip: { height: 38, paddingHorizontal: 14, borderRadius: 19, flexDirection: 'row', alignItems: 'center', gap: 6 },
  kartCipBeyaz: { backgroundColor: renk.zemin, borderWidth: 1, borderColor: haritaV40.cipKenar },
  kartCipMetin: { fontFamily: yazi.ekstra, fontSize: 14 },
  // #964 KK6–KK7 (kanvas r48 `Harita_v37_GoogleDokunus`): bekleyen alt satırlar — 12 pt yükseklik, köşe 6, #E4E7EE; 190 / 120 pt.
  iskelet: { height: 12, borderRadius: 6, backgroundColor: haritaV37.iskelet },
  iskelet1: { width: 190, marginTop: 5 },
  iskelet2: { width: 120, marginTop: 7 },
  acik: { fontFamily: yazi.kalin, color: haritaV40.doga },
  kapali: { fontFamily: yazi.kalin, color: renk.uyari },
  acikEk: { fontFamily: yazi.orta, color: anaV5.ikincil },
  kartKapat: { width: 32, height: 32, borderRadius: 16, backgroundColor: haritaV40.kapatZemin, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  kartEkle: { backgroundColor: renk.vurgu },
  kartEklendi: { backgroundColor: renk.vurguZemin },
  // #1304 KK3: ölçüm kopyası — çip sırasının başında, görünmez; yer kaplamaz.
  kartEkleOlcum: { position: 'absolute', left: 0, top: 0, opacity: 0 },
});
