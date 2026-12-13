import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PixelRatio, StyleSheet, View, useWindowDimensions, type ImageRequireSource } from 'react-native';
import MapView, { Circle, Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';

import { bolgeAdiAdaylari, bolgeAdiAdayBolgesi, bolgeAdiDokunusu, bolgeHesapla, enYakinPin, kuyrukNoktasiMi, kuyrukSahibi, kuyrukSahibiId, noktaninAltindakiHap, etiketBolgesi, bacakHapCapasi, gizliEtiketler, haritaDolgusu, isaretciImzasi, izlemeGerekli, kaydirmaMi, elleMi, pinCapasi, pinZ, poiAdi, seciliKareMi, v18Capasi, zoomaGorePinler, zoomDelta, zoomTavaniNoktalari } from './geo';
import { yanPaylari } from './cekirdek/kamera';
import { googleYerleriAcik, haritaStili } from './haritaStili';

import { isaretciErisimi } from '@/features/yerler/yerEkleV18';
import { izBirak } from '@/lib/hataRaporu';
// #921: kamera süresi ortak hareket dosyasından (~300 ms; hareketi azaltta anında).
import { hareketiAzaltMi, kameraSuresi } from '@/ui/hareketTemel';
import { GunHapiIcerigi, GunHapiUcgeni } from './GunHapi';
import { HAP_UCGEN, gunHapiImzasi, hapCapasi, hapYerlesimi, noktaEkranX, seciciYerlesimi } from './hap';
import { KUYRUK_NOKTA_PIN_ON, KUYRUK_PIN_ON } from './cekirdek/pinler';
import { dokunusuIletir, isaretciPlani, pinAyni, planFarki } from './isaretciler';
import { isaretciOpakligi, PinIcerigi, pinPngAnahtari } from './PinIcerigi';
import { IGNE_CAPA, IGNE_CAPA_34, PIN_IKONLARI } from './pinIkonlari';
import { usePinGorselleri } from './pinOnYukleme';
import { bacakEtiketPinleri, hapGlifAnahtari, rotaYuvaKatmanlari, yonOklari, yuvaSayisi } from './rota';
import { dokunmaKaydet, isaretciSayilariniKaydet, secimSuresiKaydet, taniSayaclari } from './tani';
import type { GunHapi, HaritaBolgesi, HaritaCizgisi, HaritaOdagi, HaritaPini, HaritaProps, Konum } from './tipler';
import { yenidenKurulsunMu } from './yenidenKurulum';

/** Rotası henüz gelmemiş kuş uçuşu: ince kesikli (10/8 dp; Android'de desen ekran pikseli → PixelRatio). #65: araba bacağı düz. */
const dp = (v: number) => Math.round(PixelRatio.get() * v);
const KESIKLI = [dp(10), dp(8)];
const OK_PNG = PIN_IKONLARI['ok-ffffff'];

/** #59 §B KK3 geliştirme sayacı: işaretçi kurulumu / bitmap yakalaması (yalnız __DEV__'de yazdırılır). */
export const haritaSayaclari = { kurulum: 0, yakalama: 0 };

export function Harita({
  merkez,
  zoom = 14,
  pinler = [],
  daireler = [],
  cizgiler = [],
  odak,
  onPinBas,
  onHaritaBas,
  onPinSuruklendi,
  onBolgeDegisti,
  onKaydir,
  onElle,
  haritaYuksekligi,
  altBosluk = 0,
  ustBosluk = 0,
  sigdir,
  onPinUzunBas,
  seciliId = null,
  ilkBolge = null,
  hap = null,
  secici = null,
  stil,
  onYerBas,
}: HaritaProps) {
  const ref = useRef<MapView>(null);
  const ekran = useWindowDimensions();
  const gorsellerHazir = usePinGorselleri();
  const [bolge, setBolge] = useState<HaritaBolgesi>(() => ilkBolge ?? bolgeHesapla(merkez, zoomDelta(zoom), zoomDelta(zoom)));
  // #79: MapView nesli ve o neslin açılış bölgesi — yeniden bağlanma (ikinci onMapReady) saptanınca harita o anki bölgeyle
  // sıfırdan kurulur (yenidenKurulum.ts); initialRegion yalnız kurulumda okunur.
  const [nesil, setNesil] = useState(0);
  const [baslangic, setBaslangic] = useState<HaritaBolgesi>(bolge);
  const sonHazirMs = useRef(0);
  // #758 KK10: parmak hareketinin başladığı bölge — hareket bitince kaydırma mı (yakınlaştırma değil) diye bakılır.
  const kaydirmaBasi = useRef<HaritaBolgesi | null>(null);
  // #59 §B: etiket / ok hesabının bölgesi yalnız zoom adımı değişince yenilenir; saf kaydırma işaretçilere dokunmaz.
  const [etiketBolge, setEtiketBolge] = useState<HaritaBolgesi>(bolge);
  // #49: Android'de GoogleMap hazır olmadan değişen mapPadding native çöküşe yol açar (react-native-maps 1.27
  // applyBaseMapPadding → null map.setPadding). Dolgu yalnız onMapReady'den sonra gönderilir.
  const [hazir, setHazir] = useState(false);
  const dolgu = useMemo(() => haritaDolgusu(hazir, altBosluk), [hazir, altBosluk]);
  const haritaHazir = () => {
    const simdi = Date.now();
    taniSayaclari.haritaHazir += 1;
    if (yenidenKurulsunMu(sonHazirMs.current, simdi)) {
      // Aynı MapView örneğinden ikinci onMapReady: react-native-maps Android görünümü pencereye yeniden bağladı ve
      // işaretçileri kendi kopyasından kurdu (React listesiyle ayrışır: kırmızı varsayılan iğne, hayalet pin, dokunulmayan
      // pin — #79). Yeni nesil: MapView o anki bölgeyle sıfırdan kurulur, çocuklar React'ten yeniden eklenir.
      taniSayaclari.haritaYenidenKurulum += 1;
      if (__DEV__) console.log(`[harita] yeniden bağlanma (onMapReady ${taniSayaclari.haritaHazir}) → harita yeniden kuruluyor`);
      sonHazirMs.current = 0;
      setHazir(false);
      setBaslangic(bolge);
      setNesil((n) => n + 1);
      return;
    }
    sonHazirMs.current = simdi;
    izBirak('harita', `hazır (onMapReady ${taniSayaclari.haritaHazir})`);
    setHazir(true);
  };

  // Odak değişince kamera animasyonla gider; initialRegion yalnız ilk kurulumda okunur.
  // #1159 öz-inceleme: istek harita hazır olunca uygulanır — react-native-maps 1.27.2 Android `onMapReady`'den önceki
  // `animateToRegion`'ı düşürür (Plan haritasında geç gelen şehir konumu yedek merkezde kalırdı). Son uygulanan istek ref'te
  // (web `OdakGit` gibi): yeniden bağlanma sonrası (`nesil`) hazır false → true dönünce eski istek yeniden oynatılmaz.
  const uygulananOdak = useRef<HaritaOdagi | undefined>(undefined);
  useEffect(() => {
    if (!odak || !hazir || uygulananOdak.current === odak) return;
    uygulananOdak.current = odak;
    // #758 KK10: yalnız kaydırma — zoom'u olduğu gibi bırakan kamera (merkez dışındaki alanlar korunur).
    if (odak.yalnizKaydir) {
      ref.current?.animateCamera({ center: { latitude: odak.konum.lat, longitude: odak.konum.lng } }, { duration: kameraSuresi(hareketiAzaltMi()) });
      return;
    }
    // #776 KK1: önceki görünüme dönüşte bölge kaydedilen açıklıkla (kare bölge hafif uzaklaştırırdı).
    const d = zoomDelta(odak.zoom);
    ref.current?.animateToRegion({ latitude: odak.konum.lat, longitude: odak.konum.lng, latitudeDelta: odak.delta?.lat ?? d, longitudeDelta: odak.delta?.lng ?? d }, kameraSuresi(hareketiAzaltMi()));
  }, [odak, hazir]);

  const sigdirKamera = (noktalar: Konum[], kenar: { top: number; right: number; bottom: number; left: number }, enCokZoom?: number) => {
    if (noktalar.length === 1) {
      const d = zoomDelta(15);
      ref.current?.animateToRegion({ latitude: noktalar[0].lat, longitude: noktalar[0].lng, latitudeDelta: d, longitudeDelta: d }, kameraSuresi(hareketiAzaltMi()));
      return;
    }
    // #1330 KK3: `edgePadding` her platformda dp (pt) verilir, PixelRatio ile çevrilmez. Android'de kütüphane kendisi çevirir
    // (react-native-maps 1.27.2, Android `MapView.java` `appendMapPadding`: değer `getDisplayMetrics().density` ile çarpılır;
    // JS `createFabricMap.tsx` ve `MapView.tsx` `fitToCoordinates` değeri aynen geçirir). Burada çevirmek payı iki kez çarpardı.
    // #1374: zoom tavanı (bölge kadrajında 15; web ile aynı kutu). Ölçü ekranın tamamı: harita dolgusu alanı yalnız daraltır,
    // `fitToCoordinates` o zaman daha düşük zooma sığar (tavan aşılmaz).
    const kutu = enCokZoom === undefined ? noktalar : zoomTavaniNoktalari(noktalar, { genislik: ekran.width, yukseklik: ekran.height }, kenar, enCokZoom);
    ref.current?.fitToCoordinates(
      kutu.map((n) => ({ latitude: n.lat, longitude: n.lng })),
      // #908 KK9: kadraja sığdırma da "Hareketi azalt" açıkken anında (süre Google'ın; animateToRegion gibi ~300 ms değil).
      { edgePadding: kenar, animated: !hareketiAzaltMi() },
    );
  };
  // #55 §A5: noktaları sığdır — harita hazır olunca (fitToCoordinates; dolgu panel yüksekliğini zaten içerir).
  useEffect(() => {
    if (!sigdir || !hazir || sigdir.noktalar.length === 0) return;
    // #1323: yan paylar istekten (Yer ekle bölge kadrajında `bolgeKadrajYanPayi`: en büyük daire + 16, ada bağlı değil); verilmezse
    // 48. Dar ekranda web ile aynı kuralla kısılır (`yanPaylari`; native harita ekran genişliğinde).
    const { sol, sag } = yanPaylari(sigdir, ekran.width);
    sigdirKamera(sigdir.noktalar, { top: sigdir.ust, right: sag, bottom: sigdir.alt, left: sol }, sigdir.enCokZoom);
    // Yalnız yeni istek ya da harita hazır olunca (ekran döndürülünce yeniden sığdırılmaz).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sigdir, hazir]);

  // #33 / #95: bacak süre hapları (her bacak) pin gibi çizilir; çakışma kuralına en düşük öncelikle girer; zoom < 13'te yok.
  // #66 KK2: zoom < 13'te öneri pinleri küçük ve adsız (zoom adımına bağlı).
  const tumPinler = useMemo(() => [...zoomaGorePinler(pinler, etiketBolge.zoom), ...bacakEtiketPinleri(cizgiler, etiketBolge.zoom)], [pinler, cizgiler, etiketBolge.zoom]);
  const olcu = useMemo(() => ({ genislik: ekran.width, yukseklik: ekran.height }), [ekran.width, ekran.height]);
  // #846 KK5: elle gezinme eşiği haritanın kendi yüksekliğiyle (enlem aralığı harita yüksekliğine yayılır, pencereye değil).
  const elleOlcu = useMemo(() => ({ genislik: ekran.width, yukseklik: haritaYuksekligi ?? ekran.height }), [ekran.width, ekran.height, haritaYuksekligi]);
  // #59 §A: kümeleme yok; yakın pinler üst üste biner (beyaz kenar ayırır, z-sırası pinZ). #66 KK1: pin hiç düşmez,
  // yalnız adı / puanı gizlenir. Gizlenen hap hiç çizilmez (opaklıkla saklamak bitmap yakalaması isterdi).
  const gizli = useMemo(() => gizliEtiketler(tumPinler, etiketBolge, olcu, ustBosluk, ekran.fontScale), [tumPinler, etiketBolge, olcu, ustBosluk, ekran.fontScale]);
  const gorunen = useMemo(() => tumPinler.filter((p) => !(p.tur === 'etiket' && gizli.etiket.has(p.id))), [tumPinler, gizli]);
  // #71: işaretçi planı — anahtar görünüm durumunu içerir (PNG adı, seçili); her pin en fazla bir pin + bir ad işaretçisi.
  // #75: seçim (`seciliId`) yalnız burada işlenir — `tumPinler` / `gizli` seçimle değişmez, diğer işaretçiler aynı anahtarla kalır.
  const plan = useMemo(() => isaretciPlani(gorunen, gizli, etiketBolge.zoom, gorsellerHazir, seciliId), [gorunen, gizli, etiketBolge.zoom, gorsellerHazir, seciliId]);
  // Tanı sayaçları render dışında (effect) yazılır: işaretçi sayıları, plan farkı (#75 KK2) ve dokunuş → iğne süresi.
  const oncekiPlan = useRef<typeof plan>([]);
  useEffect(() => {
    taniSayaclari.sonDegisim = planFarki(oncekiPlan.current, plan);
    oncekiPlan.current = plan;
    isaretciSayilariniKaydet(gorunen.length, plan);
    if (seciliId && taniSayaclari.sonDokunma === seciliId && taniSayaclari.dokunmaAni && plan.some((i) => i.tur !== 'ad' && i.pin.id === seciliId && i.pin.secili)) {
      secimSuresiKaydet('igne');
    }
  }, [gorunen.length, plan, seciliId]);
  const pinBas = (id: string) => {
    dokunmaKaydet(id);
    onPinBas?.(id);
  };
  // #965: işaretçilere sabit sürükleme geri çağrısı (memo'lu işaretçiler ekranın her çiziminde yeniden çizilmesin); en son prop
  // ref'ten okunur.
  const suruklendiRef = useRef(onPinSuruklendi);
  useEffect(() => {
    suruklendiRef.current = onPinSuruklendi;
  });
  const pinSuruklendi = useCallback((id: string, k: Konum) => suruklendiRef.current?.(id, k), []);
  // #91: yuva havuzu yalnız büyür (şimdiye kadar görülen en çok çizgi); küçülmek Polyline kaldırmak demek olurdu.
  // Önceki render'ların en çoğu durumda tutulur (React'in "önceki render bilgisi" deseni: render sırasında koşullu setState).
  const [enCokCizgi, setEnCokCizgi] = useState(0);
  const yuvalar = yuvaSayisi(enCokCizgi, cizgiler.length);
  if (yuvalar !== enCokCizgi) setEnCokCizgi(yuvalar);
  // #59 §C / #65: yön okları ~24 px aralık, en fazla 80 — zoom adımına göre.
  const oklar = useMemo(() => yonOklari(cizgiler, pinler, etiketBolge, olcu), [cizgiler, pinler, etiketBolge, olcu]);
  // #73 B: dokunma — işaretçi ya da harita dokunuşunun koordinatından en yakın pin (merkeze ≤ 22 px; eşitlikte pinZ).
  // Android'de işaretçi dokunuşunun koordinatı işaretçinin konumudur: o pin 0 px'te bulunur; ad işaretçisi de pinin
  // konumunda olduğundan aynı pine düşer (ad işaretçisinin dokunuşu yutması böylece bitti). Pin yoksa harita dokunuşu.
  // #101 KK2: bacak hapına dokunma da iletilir (`bacak:<çizgi>`); yalnız kullanıcı konumu dışarıda.
  // #1118 (Ürün, PR #1124 madde 1): `k:` kuyruğu ile `kn:` noktası aynı koordinatta (gerçek konum) — koordinat ikisini ayıramaz.
  // İşaretçi kimliği (`identifier` → olayın `id`'si; iOS ve Android) varsa karar ona göre: kuyruk → sahibi, nokta → altındaki hap
  // (hap yoksa iOS'taki gibi alttaki kuyruğun sahibi). Kimliği olmayan işaretçide (ad işaretçisi; iOS'ta "unknown") eski koordinat kuralı.
  const dokun = (k: { latitude: number; longitude: number }, isaretci: boolean, olayId?: string | null) => {
    const konum = { lat: k.latitude, lng: k.longitude };
    const kimlik = isaretci && olayId && olayId !== 'unknown' ? olayId : null;
    // #1057 D1: kuyruk işaretçisine (çizgi dahil) dokunuş sahibi pine gider.
    if (kimlik?.startsWith(KUYRUK_PIN_ON)) {
      pinBas(kuyrukSahibiId(kimlik));
      return;
    }
    // #1285 KK6c: bölge adı noktaların üstünde; Android'de (tappable yok) adın altındaki noktaya dokunuş adın kimliğiyle gelir.
    // Hedef adın kutusuna değen işaretlerden (`bolgeAdiDokunusu`). #1506 Ürün madde 1: hangisine dokunulduğu bilinmiyorsa (birden
    // çok aday) seçim yok, kamera adayların kutusuna yakınlaşır (#921 kamera süresi; hareketi azaltta anında).
    if (kimlik && gorunen.some((p) => p.id === kimlik && p.v40Bicim === 'bolgeAdi')) {
      const hedef = bolgeAdiDokunusu(gorunen, kimlik, bolge, olcu, konum, ekran.fontScale);
      if (hedef) {
        pinBas(hedef);
        return;
      }
      const yakin = bolge ? bolgeAdiAdayBolgesi(bolgeAdiAdaylari(gorunen, kimlik, bolge, olcu, ekran.fontScale).map((a) => a.p.konum), bolge) : null;
      if (yakin) {
        ref.current?.animateToRegion({ latitude: yakin.merkez.lat, longitude: yakin.merkez.lng, latitudeDelta: yakin.latDelta, longitudeDelta: yakin.lngDelta }, kameraSuresi(hareketiAzaltMi()));
      }
      return;
    }
    // #1118 KK3: gerçek konum noktası dokunulmaz; Android'de dokunuşu (koordinat = nokta) altındaki hapa, hap yoksa iOS'taki gibi
    // alttaki kuyruğun sahibine çevrilir.
    if (kimlik ? kimlik.startsWith(KUYRUK_NOKTA_PIN_ON) : isaretci && kuyrukNoktasiMi(gorunen, konum)) {
      const hedef = noktaninAltindakiHap(gorunen, bolge, olcu, konum) ?? (kimlik ? kimlik.slice(KUYRUK_NOKTA_PIN_ON.length) : null);
      if (hedef) pinBas(hedef);
      return;
    }
    // #1057 D1: kimliksiz işaretçi dokunuşu (koordinat = kuyruğun noktası) sahibi pine gider.
    const sahip = isaretci && !kimlik ? kuyrukSahibi(gorunen, konum) : null;
    if (sahip) {
      pinBas(sahip);
      return;
    }
    const id = enYakinPin(gorunen, bolge, olcu, konum, undefined, (p) => p.tur === 'konum');
    if (id) pinBas(id);
    else if (!isaretci) onHaritaBas?.();
  };
  // #55 §C10: Marker'da uzun basma yok — haritaya uzun basılan noktaya ~28 px içindeki en yakın pin (otel hariç).
  const uzunBas = (k: { latitude: number; longitude: number }) => {
    if (!onPinUzunBas) return;
    const id = enYakinPin(gorunen, bolge, olcu, { lat: k.latitude, lng: k.longitude }, 28, (p) => p.tur === 'etiket' || p.tur === 'konum' || p.tur === 'otel');
    if (id) onPinUzunBas(id);
  };

  // #101 KK2: seçici — hapın ekran noktası pointForCoordinate ile (mapPadding dahil, dp); kaydırmada her karede yenilenir.
  // Nokta, ait olduğu konumun anahtarıyla saklanır: konum değişince eski nokta kullanılmaz (sıfırlama için setState gerekmez).
  const [seciciNokta, setSeciciNokta] = useState<{ anahtar: string; x: number; y: number } | null>(null);
  const seciciKonum = secici?.konum;
  const seciciAnahtar = seciciKonum ? `${seciciKonum.lat},${seciciKonum.lng}` : null;
  const seciciNoktasiniBul = () => {
    if (!seciciKonum || !seciciAnahtar || !hazir) return;
    ref.current
      ?.pointForCoordinate({ latitude: seciciKonum.lat, longitude: seciciKonum.lng })
      .then((pt) => setSeciciNokta({ anahtar: seciciAnahtar, x: pt.x, y: pt.y }))
      .catch(() => {});
  };
  useEffect(() => {
    seciciNoktasiniBul();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seciciAnahtar, bolge, hazir]);
  const [seciciBoy, setSeciciBoy] = useState(140);
  const seciciYer = secici && seciciNokta && seciciNokta.anahtar === seciciAnahtar ? seciciYerlesimi(seciciNokta, olcu, { genislik: secici.genislik, yukseklik: seciciBoy }, ustBosluk) : null;

  return (
    <>
    <MapView
      key={nesil}
      ref={ref}
      // iOS'ta da Google: Places verisi Google haritası dışında gösterilemez.
      provider={PROVIDER_GOOGLE}
      style={StyleSheet.absoluteFill}
      initialRegion={{
        latitude: baslangic.merkez.lat,
        longitude: baslangic.merkez.lng,
        latitudeDelta: baslangic.latDelta,
        longitudeDelta: baslangic.lngDelta,
      }}
      // #17 KK1: cihaz temasından bağımsız açık harita (Android'de MapColorScheme.LIGHT, iOS'ta light).
      userInterfaceStyle="light"
      // #310 KK5: gezi günü haritasında ara sokak adları açık (`stil: 'gezi'`).
      customMapStyle={haritaStili(stil)}
      toolbarEnabled={false}
      // #51: pusula üst haplarla çakışıyordu.
      showsCompass={false}
      // #47 A1: harita görünür alanı panelin üstünde biter; Google logosu panelin üstünde kalır.
      mapPadding={dolgu}
      onMapReady={haritaHazir}
      // #1020 KK2: Yer ekle ve sihirbaz haritasında (`stil: 'haritadan'`) Google'ın yerleri açık — stil kuralıyla birlikte (iOS ve
      // Android aynı görünsün); diğer haritalarda kapalı.
      // #1285 KK9b · #1332 KK1: kategori ya da bölge seçiliyken (`haritadanKategori`) kapalı; Google yerleri gri pin.
      showsPointsOfInterests={googleYerleriAcik(stil)}
      // #32: pine dokunmak haritayı kaydırmaz.
      moveOnMarkerPress={false}
      // #75 (ürün kararı): çift dokunmayla yakınlaştırma kapalı — Google Maps tek dokunuşu çift dokunma süresi kadar
      // bekletiyordu; yakınlaştırma iki parmakla zaten var. İşaretçi dokunuşu (onMarkerPress) bu beklemeye girmez.
      zoomTapEnabled={false}
      // Android'de işaretçi dokunuşu haritanın onPress'ine değil onMarkerPress'e gelir (MapView.java onMarkerClick); iOS'ta
      // onPress 'marker-press' ile de gelebilir → o durumda yalnız onMarkerPress işler (çift seçim olmasın).
      onPress={(e) => {
        if (e.nativeEvent.action !== 'marker-press') dokun(e.nativeEvent.coordinate, false);
      }}
      onMarkerPress={(e) => dokun(e.nativeEvent.coordinate, true, e.nativeEvent.id)}
      // #909 KK1 · KK6: Google yerine (POI) dokunuş — `placeId`; #964 KK6–KK7: olaydaki ad ve koordinat yalnız ekranda (cevap
      // gelene kadar işaret ve kart başlığı), hiçbir yere yazılmaz.
      onPoiClick={onYerBas ? (e) => onYerBas(e.nativeEvent.placeId, { ad: poiAdi(e.nativeEvent.name), konum: e.nativeEvent.coordinate ? { lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude } : null }) : undefined}
      onLongPress={(e) => uzunBas(e.nativeEvent.coordinate)}
      onRegionChange={secici ? () => seciciNoktasiniBul() : undefined}
      // #758 KK10: yalnız parmak hareketi (Google `REASON_GESTURE`; `animateToRegion` / `fitToCoordinates` değil) ve yalnız
      // kaydırma: hareket bitince merkez anlamlı kaydıysa ve zoom değişmediyse (`kaydirmaMi`) `onKaydir`.
      onRegionChangeStart={
        onKaydir || onElle
          ? (b, d) => {
              if (d?.isGesture && !kaydirmaBasi.current) kaydirmaBasi.current = bolgeHesapla({ lat: b.latitude, lng: b.longitude }, b.latitudeDelta, b.longitudeDelta);
            }
          : undefined
      }
      onRegionChangeComplete={(b) => {
        const yeni = bolgeHesapla({ lat: b.latitude, lng: b.longitude }, b.latitudeDelta, b.longitudeDelta);
        const bas = kaydirmaBasi.current;
        kaydirmaBasi.current = null;
        if (bas && onKaydir && kaydirmaMi(bas, yeni, olcu)) onKaydir();
        if (bas && onElle && elleMi(bas, yeni, elleOlcu)) onElle();
        taniSayaclari.bolgeOlayi += 1;
        setBolge(yeni);
        setEtiketBolge((onceki) => etiketBolgesi(onceki, yeni));
        onBolgeDegisti?.(yeni);
        if (__DEV__) console.log(`[harita] bölge olayı ${taniSayaclari.bolgeOlayi} · kurulum ${haritaSayaclari.kurulum} · yakalama ${haritaSayaclari.yakalama} · zoom ${yeni.zoom.toFixed(2)} · işaretçi ${gorunen.length}`);
      }}>
      {/* #91 (ikinci tur): rota çizgileri SABİT yuva havuzunda — Polyline hiç kaldırılmaz (Android'de kaldırma indeks bazlı ve
          güvenilmez → hayalet çizgi); yuvalar yalnız koordinat/renk günceller, boş yuva saydam ve noktasız. */}
      {Array.from({ length: yuvalar }, (_, i) => (
        <RotaYuvasi key={`yuva:${i}`} cizgi={cizgiler[i] ?? null} />
      ))}
      {daireler.map((d) => (
        <Circle
          key={d.id}
          center={{ latitude: d.merkez.lat, longitude: d.merkez.lng }}
          radius={d.yaricapM}
          strokeColor={d.renk}
          strokeWidth={1.5}
          lineDashPattern={[6, 6]}
        />
      ))}
      {gorsellerHazir &&
        oklar.map((o) => (
        // #59 §C: ok görseli doğuya bakar; rotation saat yönünde, kuzeyden.
        <Marker
          key={o.id}
          coordinate={{ latitude: o.konum.lat, longitude: o.konum.lng }}
          image={OK_PNG}
          flat
          rotation={(o.aci - 90 + 360) % 360}
          anchor={{ x: 0.5, y: 0.5 }}
          tappable={false}
          tracksViewChanges={false}
            zIndex={0}
          />
        ))}
      {hap ? <GunHapiIsaretcisi hap={hap} bolge={bolge} ekranGenisligi={olcu.genislik} /> : null}
      {/* #95: hap glifleri AYRI PNG `image` işaretçileri (pinler gibi, ilk kareden yerinde) — hap görünümünün glif yuvasına oturur
          (hap çapası = yuva merkezi, glif çapası = merkez; ikisi de bacağın orta noktasında). Görünüm yakalamasındaki Image
          cihazda hiç çıkmıyordu (#95 A). */}
      {gorsellerHazir &&
        gorunen
          .filter((p) => p.tur === 'etiket')
          .map((p) => {
            const anahtar = hapGlifAnahtari(p);
            const gorsel = anahtar ? PIN_IKONLARI[anahtar] : undefined;
            return gorsel ? (
              <Marker key={`glif:${p.id}`} coordinate={{ latitude: p.konum.lat, longitude: p.konum.lng }} image={gorsel} anchor={{ x: 0.5, y: 0.5 }} tappable={false} tracksViewChanges={false} zIndex={1} />
            ) : null;
          })}
      {plan.map((i) => {
        // #40: çakışmada önce puan satırı düşer (gizli.detay), sonra ad (gizli.etiket).
        // #965: işaretçiler memo'lu (değeri aynı pin yeniden çizilmez); sürükleme geri çağrısı sabit.
        const p = i.pin;
        if (i.tur === 'gorunum') return <OzelIsaretci key={i.anahtar} pin={p} etiketGizli={i.etiketGizli} detay={i.detay} onPinSuruklendi={pinSuruklendi} />;
        // #71 / #73: ad işaretçisinin dokunuşu da haritanın onPress'ine (marker-press, işaretçi konumu) düşer → en yakın pin.
        if (i.tur === 'ad') return <OzelIsaretci key={i.anahtar} pin={p} etiketGizli={false} detay={i.detay} yalnizEtiket />;
        // #61 §6: daire hazır PNG (görünüm yakalaması yok); ad ayrı işaretçi. Anahtar görünüm durumunu taşır (#71).
        return <PngIsaretci key={i.anahtar} pin={p} gorsel={i.gorsel} onPinSuruklendi={pinSuruklendi} />;
      })}
    </MapView>
    {secici && seciciYer ? (
      <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        <View
          style={{ position: 'absolute', left: seciciYer.sol, top: seciciYer.ust, width: secici.genislik }}
          onLayout={(e) => {
            const h = Math.round(e.nativeEvent.layout.height);
            if (h && h !== seciciBoy) setSeciciBoy(h);
          }}>
          {secici.icerik}
          {/* Üçgen: hapın üstündeyken altta, altındayken üstte (45° kare). */}
          <View style={[s.seciciUcgen, seciciYer.altta ? { top: -HAP_UCGEN / 2 } : { bottom: -HAP_UCGEN / 2 }, { left: seciciYer.uc - HAP_UCGEN / 2 }]} />
        </View>
      </View>
    ) : null}
    </>
  );
}

const s = StyleSheet.create({
  seciciUcgen: { position: 'absolute', width: HAP_UCGEN, height: HAP_UCGEN, backgroundColor: '#fff', transform: [{ rotate: '45deg' }] },
});

/**
 * #91 (ikinci tur): bir rota yuvası — HEP aynı 4 Polyline örneği (kesik · gölge · beyaz kenar · renk; rota.rotaYuvaKatmanlari).
 * Kuş uçuşu yalnız kesik katmanı doldurur, gerçek rota üç düz katmanı, #667 genel bakış yalnız 4 dp renk katmanını; boş yuva
 * hepsini boşaltır (koordinat yok + saydam).
 * Desen prop'u yalnız kesik katmanda ve sabittir (#88: Android'de deseni kaldırmak/boşaltmak güvenilmez); düz katmanlara desen
 * hiç verilmez. Kesik uç 'butt' (yuvarlak uçlu desen Android'de nokta çizer).
 */
function RotaYuvasi({ cizgi }: { cizgi: HaritaCizgisi | null }) {
  const katmanlar = useMemo(() => rotaYuvaKatmanlari(cizgi), [cizgi]);
  return (
    <>
      {katmanlar.map((k) => {
        const noktalar = k.noktalar.map((n) => ({ latitude: n.lat, longitude: n.lng }));
        if (k.ad === 'kesik') {
          return <Polyline key={k.ad} coordinates={noktalar} lineCap="butt" lineJoin="round" lineDashPattern={KESIKLI} strokeColor={k.renk} strokeWidth={k.genislik} zIndex={k.zIndex} />;
        }
        return <Polyline key={k.ad} coordinates={noktalar} lineCap="round" lineJoin="round" strokeColor={k.renk} strokeWidth={k.genislik} zIndex={k.zIndex} />;
      })}
    </>
  );
}

/**
 * #91 B: gün hapı işaretçisi — noktanın üstünde, ekran kenarından taşmaz (hap.ts). Genişlik onLayout ile ölçülür; ölçüm ve
 * içerik değişince bitmap yeniden alınır (tracksViewChanges 350 ms). Dokunuş: Android'de işaretçi dokunuşu bu işaretçinin
 * KONUMUNA (= noktanın konumu) düşer → `dokun` en yakın pini (noktayı) bulur → `onPinBas(nokta)`; ekran bunu "Güne git" sayar.
 * #997 KK2: ekrandaki x yalnız çapayı (yerel özellik) değiştirir, imzaya girmez — kaydırma bitmap izlemesini yeniden açmaz.
 * Üçgen ayrı işaretçidir (`GunHapiUcgeni`, çapası nokta): hap içindeki yeri x'e bağlı olduğu için hap bitmap'inde olsaydı
 * her kaydırmada yeniden yakalanması gerekirdi. Ekranda üçgen yine hapın `uc`'unda, noktanın tam üstünde.
 */
function GunHapiIsaretcisi({ hap, bolge, ekranGenisligi }: { hap: GunHapi; bolge: HaritaBolgesi; ekranGenisligi: number }) {
  const [genislik, setGenislik] = useState(0);
  // Bitmap'i alınmış görünümün imzası (OzelIsaretci ile aynı düzen): imza değişince izleme açılır, 350 ms sonra yakalanır.
  const [yakalanan, setYakalanan] = useState<string | null>(null);
  const x = noktaEkranX(hap.konum, bolge, ekranGenisligi);
  const yer = hapYerlesimi(x, ekranGenisligi, genislik || 200);
  const imza = gunHapiImzasi(hap, genislik);
  const izle = yakalanan !== imza;
  useEffect(() => {
    const z = setTimeout(() => setYakalanan(imza), YAKALAMA_GECIKMESI_MS);
    return () => clearTimeout(z);
  }, [imza]);
  // Üçgenin görünümü sabit: kurulumda bir kez yakalanır.
  const [ucgenYakalandi, setUcgenYakalandi] = useState(false);
  useEffect(() => {
    const z = setTimeout(() => setUcgenYakalandi(true), YAKALAMA_GECIKMESI_MS);
    return () => clearTimeout(z);
  }, []);
  const koordinat = { latitude: hap.konum.lat, longitude: hap.konum.lng };
  return (
    <>
      <Marker coordinate={koordinat} anchor={hapCapasi(yer.uc, genislik || 200)} tracksViewChanges={izle} zIndex={60}>
        <GunHapiIcerigi hap={hap} onLayout={(e) => setGenislik(Math.round(e.nativeEvent.layout.width))} />
      </Marker>
      <Marker coordinate={koordinat} anchor={UCGEN_CAPASI} tracksViewChanges={!ucgenYakalandi} zIndex={61}>
        <GunHapiUcgeni />
      </Marker>
    </>
  );
}

/** Üçgen işaretçisinin çapası: alt orta = nokta (üçgen hapın `uc`'unda, noktanın üstünde). */
const UCGEN_CAPASI = { x: 0.5, y: 1 };

/** Görünüm değişince bitmap bu kadar ms sonra alınır (yerleşim + çizim payı). */
const YAKALAMA_GECIKMESI_MS = 350;

type IsaretciSuruklendi = (id: string, k: Konum) => void;

/**
 * #61 §6: hazır PNG işaretçisi (daire / iğne; görünüm yakalaması yok). #965: memo'lu — pin değeri ve görsel aynıysa harita
 * kaydırılınca ya da ekran yeniden çizilince yeniden çizilmez.
 */
const PngIsaretci = memo(
  function PngIsaretci({ pin: p, gorsel, onPinSuruklendi }: { pin: HaritaPini; gorsel: ImageRequireSource; onPinSuruklendi: IsaretciSuruklendi }) {
    return (
      <Marker
        // #1118: dokunuş olayında işaretçi kimliği (`k:` / `kn:` aynı koordinatta).
        identifier={p.id}
        coordinate={{ latitude: p.konum.lat, longitude: p.konum.lng }}
        image={gorsel}
        // #65: seçili iğnenin çapası ucu; dairelerde merkez.
        anchor={p.secili && !seciliKareMi(p) ? (p.boy === 34 ? IGNE_CAPA_34 : IGNE_CAPA) : { x: 0.5, y: 0.5 }}
        tracksViewChanges={false}
        opacity={isaretciOpakligi(p)}
        zIndex={pinZ(p)}
        // #776 KK5: PNG küme balonu da ekran okuyucuda "{N} yer, yakınlaştırmak için dokun".
        {...isaretciErisimi(p)}
        draggable={p.surukle}
        onDragEnd={(e) => onPinSuruklendi(p.id, { lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude })}
      />
    );
  },
  (a, b) => a.gorsel === b.gorsel && a.onPinSuruklendi === b.onPinSuruklendi && pinAyni(a.pin, b.pin),
);

/**
 * #24: Android, özel işaretçi görünümünü bitmap'e çevirir; `tracksViewChanges` kapanırken o anki görünüm yakalanır.
 * #59 §B: anahtar yalnız pin kimliği (kaydırma / yakınlaştırma işaretçiyi yeniden kurmaz). İzleme, görünüm imzası
 * (geo.isaretciImzasi) değişince açılır ve 350 ms sonra kapanır → bitmap alınır; pinin PNG ikonu (pinPngAnahtari) ilk
 * yüklenene kadar da açık kalır. Yüklenme PNG anahtarına bağlıdır: imza değişip PNG aynı kalınca yeniden beklenmez.
 * #965: memo'lu (`pinAyni`) — harita kaydırılınca, sekme ya da sayfa yüksekliği değişince değeri aynı pinin işaretçisi
 * yeniden çizilmez; izleme yalnız kurulumda ve görünüm imzası değişince açılır (yukarıdaki kural aynen).
 */
const OzelIsaretci = memo(OzelIsaretciGovdesi, (a, b) => a.etiketGizli === b.etiketGizli && a.detay === b.detay && a.yalnizEtiket === b.yalnizEtiket && a.onPinSuruklendi === b.onPinSuruklendi && pinAyni(a.pin, b.pin));

function OzelIsaretciGovdesi({
  pin: p,
  etiketGizli,
  detay,
  onPinSuruklendi,
  yalnizEtiket = false,
}: { pin: HaritaPini; etiketGizli: boolean; detay: boolean; yalnizEtiket?: boolean; onPinSuruklendi?: IsaretciSuruklendi }) {
  const imza = isaretciImzasi(p, etiketGizli, detay);
  // Yalnız etiket işaretçisi metinden ibaret: PNG beklenmez. #95: bacak hapının glifi ayrı işaretçide → görünümde PNG yok.
  const bacakHapi = p.tur === 'etiket';
  const beklenenPng = yalnizEtiket || bacakHapi ? null : pinPngAnahtari(p);
  // Bitmap'i alınmış (yakalanmış) görünümün imzası; yüklenmiş PNG ikonun anahtarı.
  const [yakalanan, setYakalanan] = useState<string | null>(null);
  const [yuklenenPng, setYuklenenPng] = useState<string | null>(null);
  const izle = !!p.tur && izlemeGerekli(imza, yakalanan, beklenenPng, yuklenenPng);
  useEffect(() => {
    haritaSayaclari.kurulum += 1;
  }, []);
  useEffect(() => {
    if (!p.tur) return;
    const z = setTimeout(() => {
      setYakalanan(imza);
      haritaSayaclari.yakalama += 1;
    }, YAKALAMA_GECIKMESI_MS);
    return () => clearTimeout(z);
  }, [imza, p.tur]);
  const ikonYuklendi = (anahtar: string) => {
    // onLoad çözümlemede gelir; bir kare sonra çizilmiş olur. Boyut değişmeden Android bitmap'i yenilemez (§6 teşhisi):
    // yüklenen PNG anahtarı görünüme 1 px dürtme olarak yansır → yerleşim değişir → yeniden yakalanır.
    setTimeout(() => setYuklenenPng(anahtar), 80);
  };
  const durt = yuklenenPng !== null && yuklenenPng === beklenenPng;
  // #95: hapın çapası glif yuvasının merkezi — bacağın orta noktası oraya düşer, glif PNG işaretçisi aynı noktada.
  // #758: v18 hap ucu konumda; nokta ve küme merkezde.
  const capa =
    v18Capasi(p, !etiketGizli) ??
    (p.tur === 'aday' ? { x: 0.1, y: 0.5 } : bacakHapi ? bacakHapCapasi(p.etiket ?? '') : p.tur === 'otel' || p.tur === 'konum' || !p.tur ? { x: 0.5, y: 0.5 } : yalnizEtiket && p.secili ? { x: 0.5, y: 0 } : pinCapasi(p, detay));
  // #73: dokunuş işaretçide değil haritanın onPress'inde çözülür (en yakın pin); `tappable` yalnız iOS'ta anlamlı.
  const bacak = !dokunusuIletir(p);
  return (
    <Marker
      // #1118: dokunuş olayında işaretçi kimliği (`k:` kuyruğu ile `kn:` noktası aynı koordinatta); ad işaretçisinde yok.
      identifier={yalnizEtiket ? undefined : p.id}
      coordinate={{ latitude: p.konum.lat, longitude: p.konum.lng }}
      pinColor={p.renk}
      title={p.tur ? undefined : p.etiket}
      anchor={capa}
      tracksViewChanges={izle}
      tappable={!bacak}
      // #776 KK5 (#758 KK13 takibi): v18 hap, gün dairesi ve küme ekran okuyucuda okunur; ad işaretçisi (yalnız etiket) okunmaz.
      {...(yalnizEtiket ? {} : isaretciErisimi(p))}
      // #42 KK5: seçili güne ait olmayan pinler soluk.
      opacity={isaretciOpakligi(p)}
      zIndex={pinZ(p)}
      draggable={!yalnizEtiket && p.surukle}
      onDragEnd={(e) =>
        onPinSuruklendi?.(p.id, {
          lat: e.nativeEvent.coordinate.latitude,
          lng: e.nativeEvent.coordinate.longitude,
        })
      }>
      {p.tur ? (
        <View collapsable={false}>
          <PinIcerigi pin={p} etiketGizli={etiketGizli} detay={detay} onYuklendi={ikonYuklendi} yalnizEtiket={yalnizEtiket} durt={durt} glifAyri={bacakHapi} />
        </View>
      ) : null}
    </Marker>
  );
}
