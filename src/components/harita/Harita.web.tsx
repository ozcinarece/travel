import { __resetModuleState, AdvancedMarker, APIProvider, Circle, Map, Marker, useApiLoadingStatus, useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';

import { t } from '@/i18n';
import { renk } from '@/theme';
import { hareketiAzaltMi } from '@/ui/hareketTemel';

import { seciliGorunum } from './cekirdek/pinler';
import { bolgeHesapla, kuyrukSahibiId, detayGoster, etiketBolgesi, bacakHapCapasi, gizliEtiketler, kaydirmaMi, elleMi, pinCapasi, pinZ, sigdirmaKamerasi, TEK_NOKTA_ZOOM, v18Capasi, zoomaGorePinler, zoomDelta, zoomTavaniNoktalari } from './geo';
import { GunHapiIcerigi } from './GunHapi';
import { hapCapasi, hapYerlesimi, noktaEkranX } from './hap';
import { webMapId } from './haritaStili';
import { dokunusuIletir } from './isaretciler';
import { MAPS_JS_ANAHTARI, MAPS_JS_DILI, MAPS_JS_KUTUPHANELERI, yenidenDenemeVar, yenidenDenemeyiKullan } from './mapsJs';
import { isaretciOpakligi, PinIcerigi } from './PinIcerigi';
import { bacakEtiketPinleri, WEB_OK_DESENI } from './rota';
import { pinErisimEtiketi } from '@/features/yerler/yerEkleV18';
import { altSigdirmaPayi, EN_AZ_SIGDIRMA_ALANI, yanPaylari } from './cekirdek/kamera';
import type { HaritaBolgesi, HaritaCizgisi, HaritaOdagi, HaritaPini, HaritaProps, HaritaSigdirma } from './tipler';

// #1448: yükleme ayarı sihirbazın ön yüklemesiyle ortak (`mapsJs`); aynı ayar → tek Maps JS yüklemesi.
const anahtar = MAPS_JS_ANAHTARI;
/** #1057 ek Karar 3: web haritası kesirli zoomla (native gibi); animasyonsuz sığdırma (`sigdirmaKamerasi`) da yuvarlamaz. */
const KESIRLI_ZOOM = true;

/**
 * #1448 KK1 · KK4: haritanın zemin karoları yüklendi (`tilesloaded`). Yalnız gözlem işareti, görünür değişiklik yok: test
 * kullanıcısının "Kur" adımı (e2e/test-kullanicisi/kayit.ts `zeminBekle`) sayıyı ve anları (`performance.now()`) okur.
 * #1466 KK3: son anın yanında ilk an (`ilk`) da tutulur; ölçüm ilk andan yapılır (sığdırmadan sonra gelen ikinci `tilesloaded`
 * süreyi uzatmasın). `ilk` yoksa (`null`: test kullanıcısı dokunuştan önce sıfırlar, `zeminHazirla`) bu olayın anı yazılır.
 */
export const ZEMIN_ISARETI = '__haritaZemin';
export type ZeminIsareti = { sayi: number; ilk: number | null; son: number };
export function zeminIsaretle() {
  const w = window as unknown as Record<string, ZeminIsareti | undefined>;
  const onceki = w[ZEMIN_ISARETI];
  const simdi = performance.now();
  w[ZEMIN_ISARETI] = { sayi: (onceki?.sayi ?? 0) + 1, ilk: onceki?.ilk ?? simdi, son: simdi };
}

/** #1039 KK5 · #1061 KK4: harita gösterilemezse (anahtar yok, Maps JS yüklenemedi ya da yetki hatası) aynı kullanıcı metni. */
function YuklenemediKutusu() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: renk.yuzey }}>
      <Text style={{ color: renk.ikincil }}>{t('harita.yuklenemedi')}</Text>
    </View>
  );
}

/** #1061 KK4: Google anahtarı reddederse (geçersiz anahtar, referrer, faturalandırma) Maps JS yine "yüklendi" sayılır ve sonra
 *  `window.gm_authFailure`'ı çağırır; vis.gl bunu duruma yansıtmaz. Çağrı burada yakalanır, açık bütün haritalar kutuya döner. */
let yetkiHatasi = false;
const yetkiDinleyicileri = new Set<() => void>();
function yetkiHatasiniDinle(dinle: () => void) {
  yetkiDinleyicileri.add(dinle);
  return () => {
    yetkiDinleyicileri.delete(dinle);
  };
}
if (typeof window !== 'undefined') {
  const pencere = window as unknown as { gm_authFailure?: () => void };
  const onceki = pencere.gm_authFailure;
  // #1072 KK3: üzerine yazma, zincirle (sayfada başka bir dinleyici varsa o da çağrılsın).
  pencere.gm_authFailure = () => {
    yetkiHatasi = true;
    yetkiDinleyicileri.forEach((d) => d());
    onceki?.();
  };
}

/** #1486 KK1: Google'ın yükleme işlevi sayfada mı (betik isteği düşse de kalır; vis.gl açılışta bunu çağırıp yeniden ister). */
function googleYukleyicisiVar(): boolean {
  return typeof (globalThis as { google?: { maps?: { importLibrary?: unknown } } }).google?.maps?.importLibrary === 'function';
}

/** #1061 KK4: anahtar tanımlıyken Maps JS yüklenemezse (ağ, `FAILED`) ya da anahtar reddedilirse (`gm_authFailure`;
 *  Google'ın kendi hata kutusu yerine) haritanın yerine `YuklenemediKutusu`.
 *  #1466 KK1: `FAILED` sihirbazın ön yüklemesinden geldiyse (`mapsJs` `yenidenDenemeVar`) kutu yerine bir kez `yenidenYukle`;
 *  deneme sürerken kutu çıkmaz (yükleniyor gibi). İkinci deneme de düşerse kutu.
 *  #1478 KK3: yükleme hatası kutusunun ekranda olup olmadığı `kutuBildir`'le bildirilir; sonradan gelen başarılı yükleme (`useYenidenYukleme` `yuklendi`)
 *  buna bakar. Yetki hatası kutusu sayılmaz (yükleme başarılı, kutu kalır).
 *  #1486 KK1: durum `FAILED` kalmışken açılan harita betiği bir kez daha ister (#1478 KK3): vis.gl açılışta sayfadaki Google
 *  yükleme işlevini (`google.maps.importLibrary`) çağırır, sonuç `onLoad` ya da `onError`. Açılışta durum `FAILED` ve işlev
 *  sayfadaysa (`acilistaIstek`) bu istek sonuçlanana kadar (`sonuclandi`) kutu yerine çocuklar: haritanın olağan yükleme hali,
 *  ilk açılıştaki gibi. İstek düşerse kutu, bugünkü gibi. `kutuBildir` istek sürerken de kutu durumunu bildirir: istek başarılı
 *  olunca `yuklendi` kutuyu kaldırıp haritayı kurabilsin. Yetki hatası ve olağan yükleme (açılışta `FAILED` değil) bu yola girmez. */
function YuklemeKapisi({
  children,
  yenidenYukle,
  kutuBildir,
  sonuclandi,
}: {
  children: ReactNode;
  yenidenYukle: () => void;
  kutuBildir: (kutuda: boolean) => void;
  sonuclandi: boolean;
}) {
  const durum = useApiLoadingStatus();
  const [acilistaIstek] = useState(() => durum === 'FAILED' && googleYukleyicisiVar());
  const istekte = acilistaIstek && !sonuclandi;
  const reddedildi = useSyncExternalStore(yetkiHatasiniDinle, () => yetkiHatasi, () => false);
  const yeniden = durum === 'FAILED' && !reddedildi && yenidenDenemeVar();
  const yuklemeKutusu = durum === 'FAILED' && !reddedildi && !yeniden;
  useEffect(() => {
    if (yeniden && yenidenDenemeyiKullan()) yenidenYukle();
  }, [yeniden, yenidenYukle]);
  useEffect(() => {
    kutuBildir(yuklemeKutusu);
  }, [kutuBildir, yuklemeKutusu]);
  // #1072 KK3: vis.gl 1.10.1 `AUTH_FAILURE` durumunu atamıyor (yalnız okuyor); ileride atarsa diye karşılaştırma duruyor.
  if (reddedildi || (yuklemeKutusu && !istekte) || durum === 'AUTH_FAILURE') return <YuklenemediKutusu />;
  return <>{children}</>;
}

/**
 * #1466 KK1: kütüphane Maps JS yükleme durumunu sayfa düzeyinde tutar; `FAILED` olunca yeni bir `APIProvider` yeniden denemez.
 * Durum sıfırlanır (`__resetModuleState`: modül düzeyi durum, ayar, dinleyiciler) ve yükleyici yeniden kurulur (`key`). Yeni
 * yükleyici Google'ın yükleme işlevini sayfada bulur ve onu çağırır; işlev betik hatasından sonra betiği yeniden ekler
 * (aynı ayar, aynı anahtar). Yalnız `YuklemeKapisi` çağırır, sayfa başına en çok bir kez (`mapsJs` `yenidenDenemeyiKullan`).
 * #1478 KK3: durum `FAILED` kaldıktan sonra yeni bir harita açılışı betiği bir kez daha ister (vis.gl, KK1'den sonra yalnız
 * açılışta). Bu yükleme başarılı olursa vis.gl `onLoad`'u çağırır ama durumu `FAILED`'da bırakır; harita (`Map`) yalnız
 * `LOADED`'da kurulur. `yuklendi` (`APIProvider` `onLoad`) kutu ekrandaysa durumu aynı yolla sıfırlar ve yükleyiciyi yeniden
 * kurar: yeni yükleyici yüklenmiş API'yi bulur, ek betik istemeden `LOADED` der, kutu yerine harita. Kutu yoksa (olağan
 * yükleme) hiçbir şey yapmaz. Yeniden deneme hakkını (`mapsJs`) kullanmaz: Google'a yeni istek gitmez.
 * #1486 KK1: `sonuclandi` bu açılışın yüklemesi `onLoad` (`yuklendi`) ya da `onError` (`dustu`) ile bitince `true`;
 * `YuklemeKapisi` açılıştaki yeniden istek sürerken kutuyu göstermez. İkisi de sabit işlev (`useCallback`): yükleyicinin etkisi
 * bunlara bağlı, her çizimde yeniden çalışıp yeni istek açmasın (#1478 KK1).
 */
function useYenidenYukleme() {
  const [no, setNo] = useState(0);
  const [sonuclandi, setSonuclandi] = useState(false);
  const kutuda = useRef(false);
  const kutuBildir = useCallback((k: boolean) => {
    kutuda.current = k;
  }, []);
  const kur = useCallback(() => {
    __resetModuleState();
    setNo((n) => n + 1);
  }, []);
  const yuklendi = useCallback(() => {
    setSonuclandi(true);
    if (!kutuda.current) return;
    kutuda.current = false;
    kur();
  }, [kur]);
  const dustu = useCallback(() => {
    setSonuclandi(true);
  }, []);
  return { no, yenidenYukle: kur, yuklendi, dustu, sonuclandi, kutuBildir };
}

/** #1301 KK1: programlı kamera hareketi başlamadan önce çağrılır; kımıldamamış tekerlek/iki parmak başlangıcını bırakır. */
type ProgramliBildir = () => void;

/**
 * Kamera isteği (`odak`) yalnız yeni bir istek nesnesi gelince uygulanır. #1285 KK9b: kategori çipiyle mapId değişince kütüphane
 * yeni (ya da önbellekteki) harita örneğini verir; harita değişimi tek başına eski odağa geri götürmez (pine dokun → elle kaydır →
 * çipe bas: kamera eski pine zıplamaz). Son uygulanan istek ref'te.
 */
function OdakGit({ odak, programli }: { odak?: HaritaOdagi; programli: ProgramliBildir }) {
  const harita = useMap();
  const uygulanan = useRef<HaritaOdagi | undefined>(undefined);
  useEffect(() => {
    if (!odak || !harita || uygulanan.current === odak) return;
    uygulanan.current = odak;
    programli();
    // #908 KK9: "Hareketi azalt" açıkken kamera anında.
    if (hareketiAzaltMi()) harita.setCenter(odak.konum);
    else harita.panTo(odak.konum);
    // #758 KK10: yalnız kaydırma — zoom değişmez.
    if (!odak.yalnizKaydir) harita.setZoom(odak.zoom);
  }, [harita, odak, programli]);
  return null;
}

/** #1296 KK3: tekerlek ya da iki parmak dokunuşundan sonra bu sürede kamera kımıldamazsa başlangıç bırakılır. */
const ELLE_BEKLEME_MS = 700;

/**
 * #1296 KK3: sürüklemesiz kamera hareketi de elle sayılır. Tekerlek (masaüstü, trackpad sıkıştırma) ya da iki parmakla
 * sıkıştırma `dragstart` tetiklemez; bu olaylar haritanın kabında (yakalama evresinde, pasif; haritanın kendi işlemesine
 * dokunmadan) dinlenir ve sürükleme başlangıcı gibi `onBasla` çağrılır. Hareketin elle sayılıp sayılmadığına yine `idle`'da
 * `elleMi` karar verir. Kamera hiç kımıldamazsa (en büyük zoomda tekerlek, yatay tekerlek, zoomsuz iki parmak) `idle` gelmez;
 * açık kalan başlangıç sonraki programlı hareketi (ölçüm sığdırması, odak) elle saydırmasın diye `ELLE_BEKLEME_MS` içinde
 * `zoom_changed`/`center_changed` gelmezse `onIptal` çağrılır.
 * #1301 KK1: bu süre içinde programlı bir kamera hareketi (`OdakGit`, `SigdirGit`) başlarsa (`programli` çağrılır) kımıldamamış
 * başlangıç hemen bırakılır; o hareketin `center_changed`/`zoom_changed`'ı başlangıcı elle saydırmaz.
 */
function ElleHareketDinle({ onBasla, onIptal, kaydet }: { onBasla: () => void; onIptal: () => void; kaydet: (birak: (() => void) | null) => void }) {
  const harita = useMap();
  const son = useRef({ onBasla, onIptal });
  useEffect(() => {
    son.current = { onBasla, onIptal };
  }, [onBasla, onIptal]);
  useEffect(() => {
    const kap = harita?.getDiv();
    if (!harita || !kap || typeof kap.addEventListener !== 'function') return;
    let kimildadi = false;
    let zaman: ReturnType<typeof setTimeout> | undefined;
    const basla = () => {
      kimildadi = false;
      son.current.onBasla();
      clearTimeout(zaman);
      zaman = setTimeout(() => {
        zaman = undefined;
        if (!kimildadi) son.current.onIptal();
      }, ELLE_BEKLEME_MS);
    };
    const tekerlek = () => basla();
    const dokunus = (e: TouchEvent) => {
      if (e.touches.length >= 2) basla();
    };
    const kimilda = () => {
      kimildadi = true;
    };
    const birak = () => {
      if (zaman === undefined || kimildadi) return;
      clearTimeout(zaman);
      zaman = undefined;
      son.current.onIptal();
    };
    const kamera = [harita.addListener('zoom_changed', kimilda), harita.addListener('center_changed', kimilda)];
    kap.addEventListener('wheel', tekerlek, { capture: true, passive: true });
    kap.addEventListener('touchstart', dokunus, { capture: true, passive: true });
    kaydet(birak);
    return () => {
      kaydet(null);
      clearTimeout(zaman);
      kamera.forEach((d) => d.remove());
      kap.removeEventListener('wheel', tekerlek, { capture: true });
      kap.removeEventListener('touchstart', dokunus, { capture: true });
    };
  }, [harita, kaydet]);
  return null;
}

/**
 * e2e işareti (görünmez): durak ve otel pini `harita-pin` (#1296 KK1, gün haritası sığma ölçümü). #1285 (#1299 senaryo 3 "liste =
 * nokta + pin"): v40 öneri işareti `harita-oneri-{pin|nokta|listende}-{place_id}` — test kullanıcısı listedeki her önerinin
 * haritada bir işareti olduğunu sayar. #1285 KK9b: kategori seçiliyken diğer yerlerin gri işareti `harita-diger-{google|googleNokta}-{place_id}`.
 * Bölge adı, otel ve arama sonucu işaretlenmez.
 */
export function e2eIsareti(p: HaritaPini): string | undefined {
  if (p.tur === 'durak' || p.tur === 'otel') return 'harita-pin';
  if (p.tur === 'v40' && p.id.startsWith('o:') && (p.v40Bicim === 'pin' || p.v40Bicim === 'nokta' || p.v40Bicim === 'listende')) return `harita-oneri-${p.v40Bicim}-${p.id.slice(2)}`;
  // #1285 KK9b: kategori seçiliyken "Yakındaki diğer yerler"in gri pini / noktası (liste = nokta + pin + gri pin).
  if (p.tur === 'v40' && p.id.startsWith('d:') && (p.v40Bicim === 'google' || p.v40Bicim === 'googleNokta')) return `harita-diger-${p.v40Bicim}-${p.id.slice(2)}`;
  return undefined;
}

/** #1287 KK2: sınır kutusu lat ve lng'de bundan darsa (~11 m) noktalar aynı yer sayılır (tek nokta yolu, zoom 15). */
const AYNI_YER_DERECE = 1e-4;

/** #1287 KK2: noktalar (neredeyse) aynı yerdeyse sınır kutusunun ortası; değilse null. Tam eşitlikte noktanın kendisi. */
function ayniYerMerkezi(noktalar: { lat: number; lng: number }[]): { lat: number; lng: number } | null {
  if (noktalar.length === 0) return null;
  const lat = noktalar.map((n) => n.lat);
  const lng = noktalar.map((n) => n.lng);
  const [g, k, b, d] = [Math.min(...lat), Math.max(...lat), Math.min(...lng), Math.max(...lng)];
  if (!(k - g < AYNI_YER_DERECE && d - b < AYNI_YER_DERECE)) return null;
  return { lat: (g + k) / 2, lng: (b + d) / 2 };
}


/**
 * #55 §A5: noktaları sığdır (fitBounds, kenar boşluklarıyla).
 * #1255: `alt` (alt sayfanın / panelin yüksekliği, `altBosluk`) alt kenar payına eklenir. Native'de bu pay harita dolgusudur
 * (`mapPadding`, `fitToCoordinates` onun üstüne sığdırır); web haritasında dolgu yok, pay verilmezse noktalar haritanın tamamına
 * sığar ve alttakiler sayfanın (Plan gün haritasında durak listesinin) altında kalırdı.
 * Aynı istek yalnız ilk ölçümde yeniden sığdırılır: sayfa ilk çizimde tahmini yükseklikle gelir, ölçülünce pay değişir. Bu ancak
 * kamera sığdırmadan sonra henüz oturmadıysa (`idle` gelmediyse) ve arada başka kamera isteği (`odak`: pine dokunuş, kart kamerası)
 * gelmediyse olur. Sonraki pay değişimleri (kart açılıp kapanınca, sayfa hali) kamerayı oynatmaz; yeni sığdırma ekran yeni istek
 * nesnesiyle ister (Plan'da gün ya da panel hali değişince).
 */
function SigdirGit({ sigdir, alt, olculdu, odak, elle, programli }: { sigdir?: HaritaSigdirma; alt: number; olculdu: boolean; odak?: HaritaOdagi; elle: number; programli: ProgramliBildir }) {
  const harita = useMap();
  const son = useRef<{ sigdir: HaritaSigdirma; odak: HaritaOdagi | undefined; elle: number; oturdu: boolean } | null>(null);
  useEffect(() => {
    if (!sigdir || !harita || sigdir.noktalar.length === 0) return;
    const onceki = son.current;
    // #1287 KK3: arada kullanıcı haritayı elle kaydırdıysa (`elle` sayacı arttı) ölçüm kamerayı geri sığdırmaz; odak gibi.
    if (onceki?.sigdir === sigdir && (onceki.oturdu || onceki.odak !== odak || onceki.elle !== elle)) return;
    const kayit = { sigdir, odak, elle, oturdu: false };
    son.current = kayit;
    const kap = harita.getDiv();
    const h = kap.clientHeight;
    // #1269 KK1: NaN ya da sonsuz pay sığdırmaya gitmez (native `haritaDolgusu` gibi).
    const altPay = Number.isFinite(alt) ? Math.max(0, Math.round(alt)) : 0;
    // Alt pay haritanın yüksekliğini yemesin: kısa haritada yalnız sayfa payı kırpılır, işaretçinin alt payı (`sigdir.alt`,
    // gün haritasında `GUN_SIGDIRMA_ALT`) korunur; noktalara en az `EN_AZ_SIGDIRMA_ALANI` px kalır (#1330 KK2, `altSigdirmaPayi`).
    const altKenar = altSigdirmaPayi(h, sigdir.ust, sigdir.alt, altPay);
    // #955 KK4: "Hareketi azalt" açıkken kamera animasyonsuz (OdakGit gibi) — `fitBounds` kendi animasyonunu oynatır.
    const azalt = hareketiAzaltMi();
    // #1269 KK4: bütün noktalar aynı yerdeyse (otel ile durak aynı bina) tek nokta yolu: zoom 15 ("Hareketi azalt" kapalıyken de;
    // `fitBounds` sıfır genişlikli sınırda en yakın zooma atlardı). #1287 KK2: birkaç metre farkla (sınır kutusu lat ve lng'de
    // `AYNI_YER_DERECE`'den dar) da aynı yol; yoksa `fitBounds` ~20-21 zooma atlar. Merkez sınır kutusunun ortası.
    const tekNokta = ayniYerMerkezi(sigdir.noktalar);
    // #1323: yan paylar istekten (Yer ekle bölge kadrajında `bolgeKadrajYanPayi`: en büyük daire + 16, ada bağlı değil); verilmezse
    // 48. Dar kapta kısılır (`yanPaylari`, native ile aynı kural).
    const { sol, sag } = yanPaylari(sigdir, kap.clientWidth);
    // #1301 KK1: bu sığdırma programlı; kımıldamamış tekerlek başlangıcı elle saymasın. #1309 KK3: kamerayı oynatan çağrıdan hemen
    // önce, bütün erken dönüşlerden (istek yok, nokta yok, aynı istek oturdu / arada odak ya da elle hareket) ve pay hesabından
    // sonra: kamera oynamayan yolda bekleyen başlangıç bırakılmaz. NaN ya da sonsuz pay erken dönmez (0 sayılır), kamera yine oynar.
    programli();
    if (tekNokta) {
      // Native'deki gibi tek nokta dolgulu alanın (sayfanın üstü) ortasında; pay yoksa noktanın kendisi.
      const tekPay = h > 0 ? Math.min(altPay, Math.max(0, h - EN_AZ_SIGDIRMA_ALANI)) : altPay;
      const merkez = tekPay > 0 ? sigdirmaKamerasi([tekNokta], { genislik: kap.clientWidth, yukseklik: h }, { top: 0, bottom: tekPay, left: 0, right: 0 }).merkez : tekNokta;
      if (azalt) harita.moveCamera({ center: merkez, zoom: TEK_NOKTA_ZOOM });
      else {
        harita.panTo(merkez);
        harita.setZoom(TEK_NOKTA_ZOOM);
      }
    } else {
      const kenar = { top: sigdir.ust, bottom: altKenar, left: sol, right: sag };
      // #1374: zoom tavanı (bölge kadrajında 15): kutu tavandaki alana büyütülür, iki yol da aynı kutuya sığar.
      const noktalar = sigdir.enCokZoom === undefined ? sigdir.noktalar : zoomTavaniNoktalari(sigdir.noktalar, { genislik: kap.clientWidth, yukseklik: h }, kenar, sigdir.enCokZoom);
      if (azalt) {
        const k = sigdirmaKamerasi(noktalar, { genislik: kap.clientWidth, yukseklik: h }, kenar, { kesirli: KESIRLI_ZOOM });
        harita.moveCamera({ center: k.merkez, zoom: k.zoom });
      } else {
        const lat = noktalar.map((n) => n.lat);
        const lng = noktalar.map((n) => n.lng);
        harita.fitBounds({ south: Math.min(...lat), north: Math.max(...lat), west: Math.min(...lng), east: Math.max(...lng) }, kenar);
      }
    }
    // Kamera yerine oturunca (animasyon bitti) bu istek tamamlanmış sayılır; sonraki pay değişimleri yeniden sığdırmaz.
    // #1269 KK2: pay henüz ölçülmediyse (tahmini) gelen `idle` (ilk karo yüklemesi) sayılmaz; ölçüm gelince bir kez yeniden sığdırılır.
    if (!olculdu) return;
    const dinleyici = harita.addListener('idle', () => {
      kayit.oturdu = true;
      dinleyici.remove();
    });
    return () => dinleyici.remove();
  }, [harita, sigdir, alt, olculdu, odak, elle, programli]);
  return null;
}

/**
 * #33: Maps JS Polyline (kütüphanede hazır bileşen yok). #59 §C: seçili gün üç katman (gölge 11 · beyaz 9 · renk 5,5),
 * yürüyüş bacağında beyaz yön okları (FORWARD_OPEN_ARROW, ~24 px); #65: araba bacağı aynı katmanlar, düz, oksuz; kuş uçuşu
 * 3 px ince noktalı. #91: diğer günlerin rotası hiç gelmez. #667: genel bakış düz 4 px tek katman.
 */
function Cizgi({ cizgi }: { cizgi: HaritaCizgisi }) {
  const harita = useMap();
  const kutuphane = useMapsLibrary('maps');
  // #1070: `SymbolPath` Maps JS'in `maps` kütüphanesinde değil, `core`'da. `maps.SymbolPath` undefined olduğu için noktalı ya da
  // oklu çizgi (gün detayı, yürüyüş bacağı) çizilirken efekt "reading 'CIRCLE'" ile düşüyordu; genel bakışın düz çizgisi
  // simge kullanmadığından çalışıyordu.
  const cekirdek = useMapsLibrary('core');
  useEffect(() => {
    if (!harita || !kutuphane || !cekirdek) return;
    const { SymbolPath } = cekirdek;
    const opaklik = cizgi.opaklik ?? 1;
    const nokta = (renk: string, scale: number) => ({ icon: { path: SymbolPath.CIRCLE, strokeOpacity: 0, fillOpacity: opaklik, fillColor: renk, scale }, offset: '0', repeat: '11px' });
    // Yalnız renk katmanı noktalı (gölge ve beyaz kenar düz); oklar yürüyüş bacağında.
    const katman = (renk: string, kalinlik: number, zIndex: number, secenek: { noktali?: boolean; oklar?: boolean; opaklik?: number }) =>
      new kutuphane.Polyline({
        map: harita,
        path: cizgi.noktalar,
        strokeColor: renk,
        strokeOpacity: secenek.noktali ? 0 : (secenek.opaklik ?? opaklik),
        strokeWeight: kalinlik,
        zIndex,
        icons: secenek.noktali
          ? [nokta(renk, kalinlik / 2)]
          : secenek.oklar
            ? [{ icon: { path: SymbolPath.FORWARD_OPEN_ARROW, strokeColor: '#ffffff', strokeWeight: 2, scale: 2.2 }, ...WEB_OK_DESENI }]
            : undefined,
      });
    // #136: araba bacağı kuş uçuşu kesik 4,5 px rota tonunda (gölgesiz); kuş uçuşu ince 3 px.
    // #667: genel bakış düz 4 px tek katman (gölgesiz, kenarsız, oksuz).
    // #310 KK2: konumdan sıradaki durağa Mandalina kesik 6 px, rotanın üstünde.
    const katmanlar = cizgi.konum
      ? [katman(cizgi.renk, 6, 4, { noktali: true })]
      : cizgi.genel && !cizgi.kesik
      ? [katman(cizgi.renk, 4, 3, {})]
      : cizgi.ince
      ? [katman(cizgi.renk, 3, 0, { noktali: cizgi.kesik })]
      : cizgi.kesik && cizgi.arac
        ? [katman(cizgi.renk, 4.5, 0, { noktali: true })]
        : [
          katman('#0e1430', 11, 1, { opaklik: 0.12 * opaklik }),
          katman('#ffffff', 9, 2, {}),
          katman(cizgi.renk, 5.5, 3, { noktali: cizgi.kesik, oklar: !cizgi.kesik && !cizgi.arac && opaklik >= 0.5 }),
        ];
    return () => katmanlar.forEach((k) => k.setMap(null));
  }, [harita, kutuphane, cekirdek, cizgi]);
  return null;
}

// Web'de `altBosluk` harita dolgusu değildir (Maps JS logosu konumlanmaz; panel web'de ikincil); yalnız sığdırmanın alt payına
// eklenir (#1255, `SigdirGit`). Uzun basma yok.
export function Harita({ merkez, zoom = 14, pinler = [], daireler = [], cizgiler = [], odak, onPinBas, onHaritaBas, onPinSuruklendi, onBolgeDegisti, onKaydir, onElle, haritaYuksekligi, altBosluk = 0, altOlculdu = true, ustBosluk = 0, sigdir, seciliId = null, hap = null, onYerBas, stil }: HaritaProps) {
  const ekran = useWindowDimensions();
  const [bolge, setBolge] = useState<HaritaBolgesi>(() => bolgeHesapla(merkez, zoomDelta(zoom), zoomDelta(zoom)));
  const olcu = useMemo(() => ({ genislik: ekran.width, yukseklik: ekran.height }), [ekran.width, ekran.height]);
  // #846 KK5: elle gezinme eşiği haritanın kendi yüksekliğiyle. #864 KK2: yatay eşik pencereyle değil, haritanın kendi kap
  // genişliğiyle (onLayout); ölçülene kadar pencere genişliği.
  const [kapGenisligi, setKapGenisligi] = useState(0);
  const elleOlcu = useMemo(() => ({ genislik: kapGenisligi || ekran.width, yukseklik: haritaYuksekligi ?? ekran.height }), [kapGenisligi, ekran.width, ekran.height, haritaYuksekligi]);
  // #758 KK10: sürüklemenin başladığı bölge (son idle bölgesi).
  const kaydirmaBasi = useRef<HaritaBolgesi | null>(null);
  // #1287 KK3: kullanıcının haritayı elle gezdirme sayısı (`elleMi`, `onElle` ile aynı eşik); `SigdirGit` bekleyen ölçüm
  // sığdırmasını bununla bırakır. `sigdir` yoksa sayılmaz (çizim olmasın).
  const [elleSayac, setElleSayac] = useState(0);
  // #758 KK10 · #1296 KK3: elle hareket (sürükleme, tekerlek, iki parmak) başladı — başlangıç bölgesi son idle bölgesi.
  const elleDinle = !!(onKaydir || onElle || sigdir);
  const elleBasladi = () => {
    if (!kaydirmaBasi.current) kaydirmaBasi.current = bolge;
  };
  const elleIptal = () => {
    kaydirmaBasi.current = null;
  };
  // #1301 KK1: `ElleHareketDinle` buraya bekleyen başlangıcı bırakan işlevini koyar; `OdakGit` ve `SigdirGit` kamerayı
  // oynatmadan önce çağırır.
  const birakici = useRef<(() => void) | null>(null);
  const birakiciKaydet = useCallback((birak: (() => void) | null) => {
    birakici.current = birak;
  }, []);
  const programli = useCallback(() => birakici.current?.(), []);
  // #91 B: gün hapı — genişlik ölçülür, kenardan taşmaz (hap.ts); tıklama = "Güne git" (onPinBas(nokta)).
  const [hapGenisligi, setHapGenisligi] = useState(0);
  const hapYer = hap ? hapYerlesimi(noktaEkranX(hap.konum, bolge, ekran.width), ekran.width, hapGenisligi || 200) : null;
  // #59 §A: kümeleme yok. #59 §B: etiket hesabı yalnız zoom adımında yenilenir. #66: zoom < 13'te öneri küçük; pin düşmez.
  const [etiketBolge, setEtiketBolge] = useState<HaritaBolgesi>(bolge);
  // #95: her bacakta süre hapı (glif görünümün içinde — web'de Image sorunsuz); zoom < 13'te yok.
  const tumPinler = useMemo(() => [...zoomaGorePinler(pinler, etiketBolge.zoom), ...bacakEtiketPinleri(cizgiler, etiketBolge.zoom)], [pinler, cizgiler, etiketBolge.zoom]);
  const gizli = useMemo(() => gizliEtiketler(tumPinler, etiketBolge, olcu, ustBosluk), [tumPinler, etiketBolge, olcu, ustBosluk]);
  // #75: seçim listeden ayrı (`seciliId`); çakışma hesabı seçimle değişmez.
  // #964 KK2: sağa sığmayan kategori pini adı dairenin solunda (`gizli.sol`; seçili pinde değil).
  const gorunen = useMemo(
    () =>
      tumPinler
        .filter((p) => !(p.tur === 'etiket' && gizli.etiket.has(p.id)))
        .map((p) => seciliGorunum(seciliId !== null && p.id === seciliId && !p.secili ? { ...p, secili: true } : p))
        .map((p) => (gizli.sol?.has(p.id) && !p.secili ? { ...p, adSolda: true } : p)),
    [tumPinler, gizli, seciliId],
  );

  const yukleme = useYenidenYukleme();

  if (!anahtar) return <YuklenemediKutusu />;

  return (
    <APIProvider key={yukleme.no} apiKey={anahtar} language={MAPS_JS_DILI} libraries={MAPS_JS_KUTUPHANELERI} onLoad={yukleme.yuklendi} onError={yukleme.dustu}>
      <YuklemeKapisi yenidenYukle={yukleme.yenidenYukle} kutuBildir={yukleme.kutuBildir} sonuclandi={yukleme.sonuclandi}>
        <View testID="harita-kap" style={{ width: '100%', height: '100%' }} onLayout={(e) => setKapGenisligi(Math.round(e.nativeEvent.layout.width))}>
          <Map
            style={{ width: '100%', height: '100%' }}
            defaultCenter={merkez}
            defaultZoom={zoom}
            // #17 KK1: açık tema. Özel pinler (AdvancedMarker) mapId ister; mapId'li haritada stil JSON'u uygulanmaz,
            // açıklık colorScheme ile zorlanır. #1020 KK1: Yer ekle ve sihirbaz (`haritadan`) Google yerlerinin açık olduğu ayrı
            // mapId'yi alır (tanımlı değilse GEZI_ACIK); diğer bütün haritalar GEZI_ACIK.
            colorScheme="LIGHT"
            mapId={webMapId(stil)}
            // #1285 KK9b: Yer ekle / sihirbazda kategori çipi mapId'yi değiştirir (Google yer etiketleri açık ↔ kapalı); her değişim
            // yeni bir harita örneği (Dynamic Maps yüklemesi) olmasın diye örnekler kütüphanenin önbelleğinde (mapId başına yığın)
            // tutulur ve geri dönüşte yeniden kullanılır. Yalnız bu iki stilde: diğer haritaların davranışı değişmez.
            reuseMaps={stil === 'haritadan' || !!stil?.startsWith('haritadan:')}
            disableDefaultUI
            // #1057 ek Karar 3 (Ürün, 4 Aralık 11:10): kesirli zoom — `fitBounds` zoomu tam sayıya (aşağı) yuvarlamaz; web kadrajı
            // native ile aynı ölçekte (Bolu açılışı 7 değil ~7,9: tek "Merkez · 46" hapı yerine native'deki pinler ve haplar).
            isFractionalZoomEnabled={KESIRLI_ZOOM}
            gestureHandling="greedy"
            onTilesLoaded={zeminIsaretle}
            onClick={(e) => {
              // #909 KK1 · KK6: Google yerine (POI) tıklama — yalnız `placeId` iletilir; Google'ın kendi bilgi penceresi açılmaz.
              const placeId = onYerBas ? e.detail.placeId : null;
              if (placeId) {
                e.stop();
                // #964 KK6–KK7: web olayında ad yok; koordinat yalnız ekranda.
                const k = e.detail.latLng;
                onYerBas?.(placeId, { ad: null, konum: k ? { lat: k.lat, lng: k.lng } : null });
                return;
              }
              onHaritaBas?.();
            }}
            // #758 KK10: kullanıcı haritayı sürüklemeye başladı — bittiğinde (idle) merkez anlamlı kaydıysa ve zoom değişmediyse
            // (`kaydirmaMi`) `onKaydir`.
            onDragstart={elleDinle ? elleBasladi : undefined}
            onIdle={(e) => {
              const b = e.map.getBounds();
              const c = e.map.getCenter();
              if (!b || !c) return;
              const ne = b.getNorthEast();
              const sw = b.getSouthWest();
              const yeni = bolgeHesapla({ lat: c.lat(), lng: c.lng() }, ne.lat() - sw.lat(), ne.lng() - sw.lng(), e.map.getZoom() ?? undefined);
              const bas = kaydirmaBasi.current;
              kaydirmaBasi.current = null;
              if (bas && onKaydir && kaydirmaMi(bas, yeni, olcu)) onKaydir();
              if (bas && (onElle || sigdir) && elleMi(bas, yeni, elleOlcu)) {
                onElle?.();
                if (sigdir) setElleSayac((n) => n + 1);
              }
              setBolge(yeni);
              setEtiketBolge((onceki) => etiketBolgesi(onceki, yeni));
              onBolgeDegisti?.(yeni);
            }}>
            <OdakGit odak={odak} programli={programli} />
            {elleDinle ? <ElleHareketDinle onBasla={elleBasladi} onIptal={elleIptal} kaydet={birakiciKaydet} /> : null}
            <SigdirGit sigdir={sigdir} alt={altBosluk} olculdu={altOlculdu} odak={odak} elle={elleSayac} programli={programli} />
            {cizgiler.map((c) => (
              <Cizgi key={c.id} cizgi={c} />
            ))}
            {daireler.map((d) => (
              <Circle
                key={d.id}
                center={d.merkez}
                radius={d.yaricapM}
                strokeColor={d.renk}
                strokeWeight={1.5}
                fillOpacity={0}
              />
            ))}
            {hap && hapYer ? (
              <AdvancedMarker position={hap.konum} zIndex={60} anchorPoint={(({ x, y }) => [`${x * 100}%`, `${y * 100}%`])(hapCapasi(hapYer.uc, hapGenisligi || 200)) as [string, string]} onClick={() => onPinBas?.(hap.pinId)}>
                <GunHapiIcerigi hap={hap} uc={hapYer.uc} onLayout={(e) => setHapGenisligi(Math.round(e.nativeEvent.layout.width))} />
              </AdvancedMarker>
            ) : null}
            {gorunen.map((p) => {
              const detay = detayGoster(p, etiketBolge.zoom) && !gizli.detay.has(p.id);
              const bacak = !dokunusuIletir(p);
              const yuzde = ({ x, y }: { x: number; y: number }) => [`${x * 100}%`, `${y * 100}%`];
              const v18 = v18Capasi(p, !(gizli.etiket.has(p.id) && !p.secili));
              const capa = v18
                ? yuzde(v18)
                : p.tur === 'aday' ? ['10%', '50%'] : p.tur === 'etiket' ? yuzde(bacakHapCapasi(p.etiket ?? '')) : p.tur === 'otel' || bacak ? ['50%', '50%'] : yuzde(pinCapasi(p, detay));
              return p.tur ? (
                <AdvancedMarker
                  key={p.id}
                  position={p.konum}
                  draggable={p.surukle}
                  zIndex={pinZ(p)}
                  // #758 KK13: v18 pinleri ekran okuyucuda ad ve sayıyla okunur (işaretçinin erişilebilir adı).
                  title={pinErisimEtiketi(p) ?? undefined}
                  anchorPoint={capa as [string, string]}
                  clickable={!bacak}
                  onClick={() => {
                    // #1057 D1: kuyruğa tıklama sahibi pine.
                    if (!bacak) onPinBas?.(kuyrukSahibiId(p.id));
                  }}
                  onDragEnd={(e) => {
                    const konum = e.latLng;
                    if (konum) onPinSuruklendi?.(p.id, { lat: konum.lat(), lng: konum.lng() });
                  }}>
                  {/* #1296 KK1: durak ve otel pinleri işaretlenir (e2e sığma ölçümü gün hapını ve bacak haplarını saymaz); v40 öneri
                      işaretleri de (#1299 senaryo 3, `e2eIsareti`). */}
                  <View testID={e2eIsareti(p)} style={{ opacity: isaretciOpakligi(p) }}>
                    <PinIcerigi pin={p} etiketGizli={gizli.etiket.has(p.id) && !p.secili} detay={detay} />
                  </View>
                </AdvancedMarker>
              ) : (
                <Marker
                  key={p.id}
                  position={p.konum}
                  label={p.etiket}
                  draggable={p.surukle}
                  onClick={() => onPinBas?.(p.id)}
                  onDragEnd={(e) => {
                    const konum = e.latLng;
                    if (konum) onPinSuruklendi?.(p.id, { lat: konum.lat(), lng: konum.lng() });
                  }}
                />
              );
            })}
          </Map>
        </View>
      </YuklemeKapisi>
    </APIProvider>
  );
}
