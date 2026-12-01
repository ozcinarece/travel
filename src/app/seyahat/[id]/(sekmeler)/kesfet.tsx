import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Linking, Platform, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { bolgeHesapla, zoomDelta } from '@/components/harita/geo';
import { medyan, secimSuresiKaydet, taniSayaclari, useTani } from '@/components/harita/tani';
import { HaritaEkrani } from '@/components/harita/HaritaEkrani';
import type { HaritaBolgesi, HaritaOdagi, HaritaPini, HaritaSigdirma, Konum } from '@/components/harita/tipler';
import { Ikon } from '@/components/ui/Ikon';
import { GoogleAtfi } from '@/components/yerler/GoogleAtfi';
import type { Konaklama } from '@/features/konaklama/plan';
import { useKonaklamalar } from '@/features/konaklama/sorgular';
import { GeriAlBandi } from '@/components/listem/GeriAlBandi';
import { GuneEkleSayfasi } from '@/components/listem/GuneEkleSayfasi';
import { MekanPaneli } from '@/components/mekan/MekanPaneli';
import { type BekleyenSilme, useGeriAlinabilirSil } from '@/features/mekanlar/geriAlinabilirSil';
import { geciciMi, useMekanEkle, useMekanGuncelle, useMekanlar, useUyeler, type EklemeKaynagi } from '@/features/mekanlar/sorgular';
import { listedekiMekan, useGunEklemesiniGeriAl, type GunEklemesi } from '@/features/gezi/bugunEkle';
import { bugunDurumu } from '@/features/listem/listem';
import { useGunProgrami } from '@/features/program/useProgram';
import { useProgramVerisi } from '@/features/program/useProgramVerisi';
import { geziyeGit } from '@/features/gezi/gezinti';
import { useDuragaAta, useDuraklar, useGunler } from '@/features/gunler/sorgular';
import { useSeyahatId } from '@/features/seyahatler/baglam';
import { useSeyahat } from '@/features/seyahatler/sorgular';
import { SeyahatYukleme } from '@/components/seyahatler/SeyahatYukleme';
import { FiltreSayfasi } from '@/components/kesfet/FiltreSayfasi';
import { AlandaAraHapi, CekmeceKartlari, CekmeceSatirlari, CekmeceSeridi, HaritayaDonlu, type CekmeceOgesi } from '@/components/kesfet/OneriCekmecesi';
import { EkCip, HizliCipler } from '@/components/kesfet/HizliCipler';
import { IlCekmeceGovdesi, IlCekmeceSeridi } from '@/components/kesfet/IlCekmecesi';
import type { SayfaHali } from '@/components/harita/AltSayfa';
import { doluKategoriler, ilEslesmesi, ilHaritaYerleri, ilYeriMekani, kategoriAdi, mekanHafifi, sekmeyeGore, useIlFotolari, useIlYerleri, type IlSekmesi, type IlYeri } from '@/features/icerik/ilOnerileri';
import { ekleyenBilgisi, gorunurGunPinleri, gunDurakPinleri, kartaGoreKaydirma, listedekiGunleri, listendeAltSatir, listendeNoktaRengi, oneriPinPlani, uzaklikMetni, YAKININDA_CIPLERI, yakinindaAnahtari, yakinindaYokMetni, type PlanYeri, type Ekleyen } from '@/features/yerler/yerEkleV18';
import { YUZEN_KART_ALT, YUZEN_KART_YUKSEKLIK, YuzenKart, type YakinindaCipi } from '@/components/kesfet/YuzenKart';
import { ListendekilerGovdesi, ListendekilerSeridi, type ListendekiSatir } from '@/components/kesfet/ListendekilerCekmecesi';
import { useOturum } from '@/lib/oturum';
import { sehirEslestir, useSehirler } from '@/features/icerik/sorgular';
import { kartKamerasi } from '@/features/program/durakKarti';
import { useOnerilenler, type OnerilenMekan } from '@/features/sihirbaz/onerilenler';
import { AZ_ONERI, cekmeceListesi, cekmeceSayisi, gorunurOneriSayisi, type CekmeceCipi } from '@/features/yerler/cekmece';
import { listedekiBenzerler } from '@/features/yerler/benzerYer';
import { aramaSecimi, linkCoz, linkGibiMi, useHafifYerler, useOneriler, useYerFotolari, yeniOturumJetonu, placesHatasi, type HafifYer } from '@/features/yerler/api';

import { aktifFiltreSayisi, filtreAktif, filtredenGecer, filtreOzeti, varsayilanMi, type Filtre } from '@/features/yerler/filtre';
import { useOneCikanlar } from '@/features/yerler/oneCikan';
import { useKesfetOnerileri } from '@/features/yerler/kesfetYukleme';
import { baglamGunSecenekleri, bugununGunSirasi, etkinGunSirasi, GUN_BILDIRIMI_MS, gunEklendiMetni, gunEkleEtiketi, gunHapiMetni } from '@/features/yerler/gunBaglami';
import { alanCipi, alandaAraGorunur, alanIcinde, gorunumAlani, gorunurOneriler, sehirCipleri } from '@/features/yerler/sehirListesi';
import { kesfetDurumunuAl, useKesfetDurumu } from '@/features/yerler/kesfetDurumu';
import { useGeciciGorunur } from '@/features/yerler/geciciHata';
import { t } from '@/i18n';
import { bulunmaEkli } from '@/lib/ek';
import { erisimOdagi } from '@/lib/erisimOdagi';
import { agHatasi, useCevrimdisi } from '@/lib/baglanti';
import { izBirak } from '@/lib/hataRaporu';
import { kategoriPini } from '@/lib/pinIkonu';
import { kategoriEtiketi, varsayilanDakika } from '@/lib/kategori';
import type { Durak, Gun, Mekan, Seyahat } from '@/lib/tipler';
import { anaV5, bosluk, gunRengi, gunUstuMetin, renk, yazi } from '@/theme';
import { haritaMerkezi, konumVar, YEDEK_ZOOM, yedekMerkezMi, yolTarifiHedefi } from '@/lib/konum';
import { useSeyahatMerkezi } from '@/features/seyahatler/merkez';
import { HaritaListe, type HaritaListeYeri } from '@/components/haritaListe/HaritaListe';
import { SuzgecMenusu } from '@/components/haritaListe/SuzgecMenusu';
import { ilListesiYerleri, otelPini, pinErisimMetni } from '@/features/yerler/haritaV24';

// PRD 3.4 Keşfet: HaritaEkrani kabuğu (#17) — üstte şehir hapı + üyeler, arama, çipler; altta öneri kartları; en altta liste çubuğu.
export default function KesfetEkrani() {
  const id = useSeyahatId();
  // #80 KK12: eski `mekan/[placeId]` derin linki buraya `mekan` parametresiyle yönlenir → panel açılır.
  // #142 KK4: Rehber sekmesindeki "Rehberdeki N mekan ›" → `cekmece=rehber` (çekmece tam halde "Rehberden" listesiyle açılır).
  // #181: Gezi sayfasının "Öğle yemeği ekle"si `cip=yemek` (+ her istekte yeni `n`) ile Yemek çipini seçer.
  // #532 KK4: Gezi'nin "Tümü ›" ve Plan'daki günün içi `gun` (gün sırası) taşır; + o güne ekler.
  const { mekan, cekmece, cip, gun, n } = useLocalSearchParams<{ mekan?: string | string[]; cekmece?: string; cip?: string; gun?: string; n?: string }>();
  const seyahat = useSeyahat(id);
  const konaklamalar = useKonaklamalar(id);
  if (!seyahat.data || !konaklamalar.data || !id) return <SeyahatYukleme sorgular={[seyahat, konaklamalar]} kimlikYok={!id} />;
  return <Kesfet key={id} seyahat={seyahat.data} konaklamalar={konaklamalar.data} ilkMekan={Array.isArray(mekan) ? mekan[0] : mekan} cekmeceIstegi={cekmece === 'rehber' ? 'rehber' : null} cipIstegi={cip === 'yemek' ? `yemek:${n ?? ''}` : null} gunIstegi={gun ? `${gun}:${n ?? ''}` : null} />;
}

const ILK_ZOOM = 13;
/** #758 KK6: il listesinde çekmecenin yarı hali (kanvas: 760 pt alanda 308 pt). */
const V18_YARI_ORAN = 0.405;
const DAKIKA_MS = 60_000;
const BOS_GUNLER: Gun[] = [];
const BOS_DURAKLAR: Durak[] = [];
const BOS_MEKANLAR: Mekan[] = [];
const BOS_YERLER: HafifYer[] = [];
/** #758 KK10 (Ürün, PR #769): yüzen kart açıkken Geri al bandı kartın 8 pt üstünde (Yakınında çiplerini örtmesin). #776 KK3:
 * kartın ölçülen yüksekliğiyle (bilgi satırı çıkınca kart uzar); ölçüm yoksa sabit `YUZEN_KART_YUKSEKLIK`. */
const kartUstuBantAlt = (kartPt: number) => YUZEN_KART_ALT + kartPt + 8;

function Kesfet({
  seyahat,
  konaklamalar,
  ilkMekan,
  cekmeceIstegi,
  cipIstegi,
  gunIstegi,
}: {
  seyahat: Seyahat;
  konaklamalar: Konaklama[];
  ilkMekan?: string;
  cekmeceIstegi: 'rehber' | null;
  cipIstegi: string | null;
  /** #532 KK4: "{gün sırası}:{istek no}"; her yeni istekte gün bağlamı yeniden kurulur. */
  gunIstegi: string | null;
}) {
  const mekanlar = useMekanlar(seyahat.id);
  // #532 KK4 (kanvas `YerEkle_Gunle`): gün bağlamı — "{n}. güne ekliyorsun ✕" hapı; + listeye ekler ve o günün sonuna koyar.
  const gunler = useGunler(seyahat.id);
  const duraklar = useDuraklar(seyahat.id);
  const ata = useDuragaAta(seyahat.id);
  const [gunBaglamiIndex, setGunBaglamiIndex] = useState<number | null>(null);
  const [oncekiGunIstegi, setOncekiGunIstegi] = useState<string | null>(null);
  if (oncekiGunIstegi !== gunIstegi) {
    setOncekiGunIstegi(gunIstegi);
    const no = gunIstegi ? Number(gunIstegi.split(':')[0]) : NaN;
    setGunBaglamiIndex(Number.isInteger(no) && no > 0 ? no : null);
  }
  // #536 inceleme 4: gün bağlamı yapışkan olmasın. Sekmeden çıkınca (blur) temizlenir; sekme çubuğundan geri gelen kişi
  // + ile yeri sessizce eski güne eklemez. Aynı istek tekrar uygulanmaz (`oncekiGunIstegi` değişmez), yeni istek yeni no taşır.
  // #579 KK1: gezi günlerinde (seyahat saat dilimiyle, `trips.tz`) açıkça seçilmiş gün yoksa bugün seçili gelir. Blur'da seçim
  // temizlenir; sekmeye dönünce yine bugün. "Şimdi" sekme her açıldığında alınır (sekme arka planda kurulu kalır, #79: dakikalık
  // saat haritalı ekranı boşuna yeniden çizmesin).
  const [an, setAn] = useState(() => new Date());
  useFocusEffect(
    useCallback(() => {
      setAn(new Date());
      return () => setGunBaglamiIndex(null);
    }, []),
  );
  const bugunSirasi = bugununGunSirasi(seyahat, an);
  const etkinIndex = etkinGunSirasi(gunBaglamiIndex, bugunSirasi);
  const gunBaglami = etkinIndex !== null ? (gunler.data?.find((g) => g.index === etkinIndex) ?? null) : null;
  // #579 KK2: "Değiştir" → Hangi güne? çekmecesi.
  const [gunSecimiAcik, setGunSecimiAcik] = useState(false);
  // #599 KK4 (+ #609 eki): sekme açıkken gün değişirse hap yeni günü gösterir; Değiştir çekmecesi açıkken bugünün alt satırı
  // ("akşam boş") da dakikasında güncellenir. Dakikada bir bakılır ama ekran yalnız gün değişince ya da çekmece açıkken yeniden
  // çizilir (#79: haritalı ekran boşuna çizilmesin). Açıkça seçilmiş gün (Değiştir, Plan) olduğu gibi kalır (`etkinGunSirasi`).
  const seyahatRef = useRef(seyahat);
  const gunSecimiAcikRef = useRef(gunSecimiAcik);
  useEffect(() => {
    seyahatRef.current = seyahat;
    gunSecimiAcikRef.current = gunSecimiAcik;
  });
  useEffect(() => {
    const z = setInterval(() => {
      const simdi = new Date();
      setAn((o) => (gunSecimiAcikRef.current || bugununGunSirasi(seyahatRef.current, o) !== bugununGunSirasi(seyahatRef.current, simdi) ? simdi : o));
    }, DAKIKA_MS);
    return () => clearInterval(z);
  }, []);
  const gunSecenekleri = useMemo(() => (gunSecimiAcik ? baglamGunSecenekleri(gunler.data ?? [], duraklar.data ?? []) : []), [gunSecimiAcik, gunler.data, duraklar.data]);
  // #579 inceleme 5 (#553 KK3): çekmecede bugünün alt satırı "N durak gezildi · akşam boş" — Plan'la aynı canlı program; yalnız
  // çekmece açıkken, ağ isteği yok (önbellekteki yürüyüş ya da kestirim).
  const cekmeceGunu = gunSecimiAcik && bugunSirasi !== null ? gunler.data?.find((g) => g.index === bugunSirasi) : undefined;
  const programVerisi = useProgramVerisi({
    seyahat,
    gunler: gunler.data ?? BOS_GUNLER,
    duraklar: duraklar.data ?? BOS_DURAKLAR,
    mekanlar: mekanlar.data ?? BOS_MEKANLAR,
    seciliGun: cekmeceGunu,
    konaklamalar,
    ag: false,
  });
  const bugunProg = useGunProgrami({ seyahat, gun: cekmeceGunu, duraklar: duraklar.data ?? BOS_DURAKLAR, mekanlar: mekanlar.data ?? BOS_MEKANLAR, yuruyus: programVerisi.yuruyus, an, uclar: programVerisi.seciliUclar });
  const bugunCekmece = useMemo(() => (bugunProg?.bugun ? bugunDurumu(bugunProg.canli, bugunProg.simdiDk) : null), [bugunProg]);
  // #621 KK3: bildirim sayaçlı (`GeriAlBandi`'nin `olay`ı gibi): aynı metin 2,8 sn içinde yeniden gelirse de yeniden duyurulur
  // ve süre baştan başlar.
  const [gunBildirimi, setGunBildirimiDurum] = useState<{ metin: string; sayac: number } | null>(null);
  const gunBildirimiSayaci = useRef(0);
  const setGunBildirimi = useCallback((metin: string | null) => {
    if (metin) gunBildirimiSayaci.current += 1;
    setGunBildirimiDurum(metin ? { metin, sayac: gunBildirimiSayaci.current } : null);
  }, []);
  const gunBildirimiMetni = gunBildirimi?.metin ?? null;
  const gunBildirimiOlayi = gunBildirimi?.sayac ?? 0;
  useEffect(() => {
    if (!gunBildirimiMetni) return;
    // #599 KK5: iOS'ta canlı bölge yok; kısa bildirim VoiceOver'a duyurulur (Android `accessibilityLiveRegion` ile okur).
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(gunBildirimiMetni);
    const z = setTimeout(() => setGunBildirimiDurum(null), 2800);
    return () => clearTimeout(z);
  }, [gunBildirimiMetni, gunBildirimiOlayi]);
  // #579 KK3: gezi günlerinde eklenince 4 sn Gece bildirim + "Geri al" (eklenen yer listeden ve günden geri çıkar).
  const [eklendiBildirimi, setEklendiBildirimi] = useState<{ metin: string; ad: string; ekleme: GunEklemesi; sayac: number } | null>(null);
  useEffect(() => {
    if (!eklendiBildirimi) return;
    const z = setTimeout(() => setEklendiBildirimi(null), GUN_BILDIRIMI_MS);
    return () => clearTimeout(z);
  }, [eklendiBildirimi]);
  const eklemeyiGeriAlMut = useGunEklemesiniGeriAl(seyahat.id);
  const queryClient = useQueryClient();
  const uyeler = useUyeler(seyahat.id);
  // #317 KK3: iyimser ekleme — satır ve pin hemen tik alır, hata olursa geri döner.
  const ekle = useMekanEkle(seyahat.id, { iyimser: true });
  const guncelle = useMekanGuncelle(seyahat.id);

  const [sorgu, setSorgu] = useState('');
  const [jeton, setJeton] = useState(yeniOturumJetonu);
  // #69: filtre durumu — hızlı filtreler ve filtre sayfası aynı durumu paylaşır (KK9). #79 KK2: filtre, seçim ve son bölge
  // seyahat belleğinde (kesfetDurumu): ekran yeniden kurulsa da aynı filtreyle süzülür, aynı bölgeden açılır.
  const [filtre, setFiltre] = useKesfetDurumu(seyahat.id, 'filtre');
  const [filtreAcik, setFiltreAcik] = useState(false);
  // #141 KK7: "Listende N · göster" — harita ve çekmece yalnız listeyi gösterir (il listesi olmayan şehirde; il listesinde
  // yerini #776 KK1 "Listendekiler" alır, aşağıda).
  const [yalnizListe, setYalnizListe] = useState(false);
  // #776 KK1 (#758 KK12): il listesinde "Listende N ›" → çekmece "Listendekiler"; harita yalnız listedekiler ve otel. ✕ önerilere
  // ve açılmadan önceki görünüme döner.
  const [listendekilerAcik, setListendekilerAcik] = useState(false);
  // Açılmadan önceki görünüm ve çekmece hali (✕ ikisini de geri yükler).
  const [listendeOncesi, setListendeOncesi] = useState<{ bolge: HaritaBolgesi | null; hal: SayfaHali } | null>(null);
  // #776 inceleme 6: kapanınca ekran okuyucu odağı "Listende N" düğmesine döner.
  const listendeDugmesi = useRef<View>(null);
  const [listendeOdakIstegi, setListendeOdakIstegi] = useState(0);
  useEffect(() => {
    if (listendeOdakIstegi > 0) erisimOdagi(listendeDugmesi.current);
  }, [listendeOdakIstegi]);
  // #71: tanı şeridi — filtre düğmesine uzun basınca açılır/kapanır (cihazda logcat olmadan sayaçlar).
  const [taniAcik, setTaniAcik] = useState(__DEV__);
  const tani = useTani(taniAcik);
  // #79 KK5: ekranın kuruluş sayısı tanı şeridinde (1'den fazlaysa ekran yeniden mount olmuş demektir).
  useEffect(() => {
    taniSayaclari.kesfetKurulum += 1;
    // #120 KK4: hata kartı için iz — ekran kuruldu (kaçıncı kurulum, bellekteki seçim/bölge).
    const d = kesfetDurumunuAl(seyahat.id);
    izBirak('kesfet', `kuruldu #${taniSayaclari.kesfetKurulum} · seçim ${d.secim?.place_id ? 'var' : 'yok'} · bölge ${d.bolge ? 'bellekte' : 'yok'}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // #317 KK2: arama sonucu (pini) seyahat belleğinde: ekran yeniden kurulunca pin geri gelir.
  const [aramaSonucu, setAramaSonucu] = useKesfetDurumu(seyahat.id, 'aramaSonucu');
  const [secim, setSecim] = useKesfetDurumu(seyahat.id, 'secim');
  // #80 KK12: derin linkle gelen mekan panelde açılır (bir kez).
  useEffect(() => {
    if (ilkMekan) setSecim({ place_id: ilkMekan, kaynak: 'oneri' });
  }, [ilkMekan, setSecim]);
  // #80 KK7: listede olmayan mekan için "Kalınacak süre" ayarı oturumda tutulur; listeye eklenince yazılır.
  const [sureAyari, setSureAyari] = useState<Record<string, number>>({});
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  // #317 KK1: bağlantı yoksa (#243) hata katmanında "Bağlantı yok".
  const cevrimdisi = useCevrimdisi();
  const [odak, setOdak] = useState<HaritaOdagi | undefined>();
  const odakla = (lat: number, lng: number, zoom: number) => setOdak((o) => ({ konum: { lat, lng }, zoom, sayac: (o?.sayac ?? 0) + 1 }));
  const ekran = useWindowDimensions();
  const kenar = useSafeAreaInsets();

  // İlk açılış şehir (ya da otel) merkezi, zoom 13. #56: otel gün bazında (stays); ilk eklenen otel merkez. Öneriler #189 Ek 2:
  // şehir listesinden (aşağıda), görünüme göre süzülür.
  // #318: koordinatı boşalmış otel / seyahat atlanır; hiçbiri yoksa ilk konumlu mekan, o da yoksa yedek merkez.
  const ilkOtel = konaklamalar.find(konumVar);
  const ilkKonumluMekan = mekanlar.data?.find(konumVar);
  // #318 inceleme 4: seyahat merkezi boşsa şehir kimliğinden anlık konum (saklanmaz); yedek merkezde ülke ölçeği.
  const seyahatMerkezi = useSeyahatMerkezi(seyahat);
  const ilkMerkez = useMemo(
    () => haritaMerkezi(ilkOtel, seyahatMerkezi, ilkKonumluMekan),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ilkOtel?.lat, ilkOtel?.lng, seyahatMerkezi?.lat, seyahatMerkezi?.lng, ilkKonumluMekan?.lat, ilkKonumluMekan?.lng],
  );
  const ilkZoom = yedekMerkezMi(ilkMerkez) ? YEDEK_ZOOM : ILK_ZOOM;
  const ilkBolge = useMemo(() => bolgeHesapla(ilkMerkez, zoomDelta(ilkZoom), zoomDelta(ilkZoom)), [ilkMerkez, ilkZoom]);
  const [bolge, setBolge] = useKesfetDurumu(seyahat.id, 'bolge');
  // #79 KK1: ekran yeniden kurulduysa harita son görünür bölgeden açılır (kamera aynı kalır); ilk açılışta şehir / otel merkezi.
  const [baslangicBolge] = useState<HaritaBolgesi | null>(() => kesfetDurumunuAl(seyahat.id).bolge);
  // Harita ilk merkezle kurulur; canlı şehir konumu harita kurulduktan sonra gelirse kamera oraya kayar (bir kez).
  // #318 inceleme 4: kurulumda konum zaten hazırsa ya da kaydedilmiş görünüm varsa kamera kaymaz (#79 KK1 ezilmesin).
  const merkezBekleniyor = useRef(seyahatMerkezi == null && !baslangicBolge);
  useEffect(() => {
    if (!merkezBekleniyor.current || konumVar(seyahat) || !seyahatMerkezi || ilkOtel || ilkKonumluMekan) return;
    merkezBekleniyor.current = false;
    odakla(seyahatMerkezi.lat, seyahatMerkezi.lng, ILK_ZOOM);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seyahatMerkezi?.lat, seyahatMerkezi?.lng]);

  // KK2: Autocomplete görünür alan merkezine 15 km yanlı (#28).
  // #835: v24'te görünen bölge Keşfet'in durumuna değil seyahat belleğine yazılır (her kamera duruşunda ekran çizilmesin).
  const aramaBolgesi = kesfetDurumunuAl(seyahat.id).bolge ?? bolge ?? ilkBolge;
  const aramaMerkezi = {
    lat: aramaBolgesi.merkez.lat,
    lng: aramaBolgesi.merkez.lng,
    yaricapM: 15_000,
  };
  const linkMi = linkGibiMi(sorgu);
  const aramaAcik = !linkMi && sorgu.trim().length >= 2 && !aramaSonucu;
  const oneriler = useOneriler('mekan-oneri', sorgu, jeton, undefined, aramaMerkezi, aramaAcik);
  // #189 Ek 2 KK7: şehir listesi. Merkez içerikteki şehir (sehirler) ya da seyahat merkezi; şehir sorgusu bitmeden istenmez (merkez
  // değişip istek iki kez atılmasın). Çip başına bir istek, Turistik üç alt istek; çip seçmek eksik isteği doğurur. KK8: kaydırmak
  // ve yakınlaştırmak istek atmaz — pinler eldeki listeden görünüme göre süzülür.
  const sehirler = useSehirler();
  const rehberSehir = sehirEslestir(sehirler.data, { ad: seyahat.city_label, lat: seyahatMerkezi?.lat ?? null, lng: seyahatMerkezi?.lng ?? null });
  // #401 KK6: il listesinin anahtarı (aşağıda).
  const ilEs = sehirler.isPending ? null : ilEslesmesi(rehberSehir, seyahat.city_label);
  const sehirLat = sehirler.isPending ? null : (rehberSehir?.lat ?? seyahatMerkezi?.lat ?? null);
  const sehirLng = sehirler.isPending ? null : (rehberSehir?.lng ?? seyahatMerkezi?.lng ?? null);
  const sehirMerkezi = useMemo(() => (sehirLat == null || sehirLng == null ? null : { lat: sehirLat, lng: sehirLng }), [sehirLat, sehirLng]);
  const cipler = useMemo(() => sehirCipleri(filtre), [filtre]);
  const sehirAdi = rehberSehir?.ad ?? seyahat.city_label;
  // #401 KK6 (`Ekran07cIlOnerileri` C): ilin yayında listesi varsa çekmece ve haritadaki öneriler ondan dolar (sıra `sira`,
  // altı çizili kategori sekmeleri); Keşfet'in hızlı çipleri, filtre düğmesi ve açılıştaki şehir listesi (Google yakın arama)
  // kalkar — Google yalnız çekmecenin altındaki "Yakındaki diğer yerler" açılınca istenir. Liste istenirken de Google'a gidilmez;
  // liste yoksa (ya da alınamadıysa) ekran bugünkü gibi.
  const ilYerleri = useIlYerleri(ilEs);
  const ilListesi = ilYerleri.data && ilYerleri.data.length > 0 ? ilYerleri.data : null;
  // Şehirler ya da il listesi gelirken eski Keşfet parçaları (hızlı çipler, filtre, şerit) çizilmez; sonra kaybolmasınlar.
  const ilBekliyor = sehirler.isPending || ilYerleri.isLoading;
  const ilEkrani = !!ilListesi || ilBekliyor;
  const [ilSekme, setIlSekme] = useState<IlSekmesi>(null);
  const ilKategorileri = useMemo(() => (ilListesi ? doluKategoriler(ilListesi) : []), [ilListesi]);
  // Seçili sekme listede yoksa (ör. Yemek isteği, ilde yemek yok) Hepsi.
  const ilSekmesi: IlSekmesi = ilSekme && ilKategorileri.includes(ilSekme) ? ilSekme : null;
  const ilHaritasi = useMemo(() => (ilListesi ? ilHaritaYerleri(ilListesi, ilSekmesi) : null), [ilListesi, ilSekmesi]);
  const listendekiler = !!ilListesi && listendekilerAcik;
  // #758 KK4: pin numarası = çekmecedeki satır numarası (seçili sekmenin `sira` dizisinde, 1'den). İl listesinin adı da buradan.
  const ilSiralari = useMemo(() => new Map((ilListesi ? sekmeyeGore(ilListesi, ilSekmesi) : []).flatMap((y, i) => (y.place_id ? [[y.place_id, { no: i + 1, ad: y.ad }] as const] : []))), [ilListesi, ilSekmesi]);
  const ilAdlari = useMemo(() => new Map((ilListesi ?? []).flatMap((y) => (y.place_id ? [[y.place_id, y.ad] as const] : []))), [ilListesi]);
  // #835: bölünmüş düzenin yerleri — numara il listesinin `sira` sırası (kategori değişse de aynı, kanvas).
  const ilDuzen = useMemo(() => (ilListesi ? ilListesiYerleri(ilListesi, (k) => kategoriAdi(k as IlYeri['kategori'])) : []), [ilListesi]);
  const ilSiraTum = useMemo(() => new Set(ilDuzen.map((y) => y.place_id)), [ilDuzen]);
  // #758 KK3 · KK6: uzaklık ve "Merkez" bölgesi otele (yoksa seyahat merkezine) göre; kendi konum verimizden, istek yok.
  const otelLat = ilkOtel?.lat;
  const otelLng = ilkOtel?.lng;
  const otelKonumu = useMemo((): Konum | null => (typeof otelLat === 'number' && typeof otelLng === 'number' ? { lat: otelLat, lng: otelLng } : null), [otelLat, otelLng]);
  const seyahatLat = seyahatMerkezi?.lat;
  const seyahatLng = seyahatMerkezi?.lng;
  const merkezKonumu = useMemo((): Konum | null => (typeof seyahatLat === 'number' && typeof seyahatLng === 'number' ? { lat: seyahatLat, lng: seyahatLng } : null), [seyahatLat, seyahatLng]);
  // #758 KK3: bölge hapları — yalnız yayında il listesi olan şehirde; listenin konumlu yerleri yakınlıkla gruplanır. #777 KK3: il adı eşleşmeden.
  const ilAdi = ilEs?.ad ?? sehirAdi.split(',')[0].trim();
  // #758: il adının bulunma eki ("Bolu'da"); ek bulunamazsa ekli metinler yerine eksiz metin kullanılır.
  const ilEkli = useMemo(() => (ilAdi ? bulunmaEkli(ilAdi) : null), [ilAdi]);
  // #758 KK3 · KK5: bölge hapına ya da kümeye dokununca harita o noktalara sığar (Google isteği yok).
  const [sigdirme, setSigdirme] = useState<HaritaSigdirma | undefined>();
  const sigdirAt = (noktalar: Konum[]) =>
    setSigdirme(ilListesi ? { noktalar, ust: 40, alt: 16 } : {
      noktalar,
      // Üstte arama + bölge hapları; altta native'de harita dolgusu çekmeceyi zaten içerir (web'de içermez).
      ust: kenar.top + 12 + 48 + 10 + 34 + 16,
      alt: Platform.OS === 'web' ? Math.round(ekran.height * V18_YARI_ORAN) : 24,
    });
  // #835 KK7: süzgeç menüsü ("Yalnız listemdekiler").
  const [suzgecAcik, setSuzgecAcik] = useState(false);
  // #758 KK7: pine dokununca çekmece listesi o satıra kayar.
  const [kaydirIstegi, setKaydirIstegi] = useState<{ placeId: string; sayac: number } | null>(null);
  const yakin = useKesfetOnerileri(seyahat.id, ilListesi || ilBekliyor ? null : sehirMerkezi, cipler);
  // #401 KK6: il listesinden ya da "Yakındaki diğer yerler"den açılan yer (panel başlığı; sekme değişse de kalır).
  const [acilanYer, setAcilanYer] = useState<HafifYer | null>(null);
  const filtreyiDegistir = (f: Filtre) => setFiltre(f);
  // #401 KK6: il listesinde "Yemek" isteği Yemek sekmesini seçer (istek her değişişte bir kez; "önceki render" deseni).
  const [oncekiCipIstegi, setOncekiCipIstegi] = useState<string | null>(null);
  if (oncekiCipIstegi !== cipIstegi) {
    setOncekiCipIstegi(cipIstegi);
    if (cipIstegi) setIlSekme('yemek');
  }
  useEffect(() => {
    if (cipIstegi) filtreyiDegistir({ ...filtre, kategoriler: ['yemek'] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cipIstegi]);

  // #387: ✓ ile çıkarılan mekan 5 sn "Geri al" bandında bekler; o sürede listede sayılmaz (pin öneriye döner).
  const geriAlinabilir = useGeriAlinabilirSil(seyahat.id, () => setHata(t('listem.hata')));
  const cikanId = geriAlinabilir.bekleyen?.mekanId;
  const tumHavuz = useMemo(() => mekanlar.data ?? [], [mekanlar.data]);
  const havuz = useMemo(() => (cikanId ? tumHavuz.filter((m) => m.id !== cikanId) : tumHavuz), [tumHavuz, cikanId]);
  // #30: listedeki pinlerin altında ad etiketi (canlı ad, PRD §7).
  // #172 KK3: listedeki pinlerin etiketinde ve çekmecede ★ puan — Enterprise maske (Keşfet'te puan kalır, KK9). Bekleyen
  // çıkarma istek kümesini değiştirmesin diye tüm liste (#387).
  const havuzAdlari = useHafifYerler(tumHavuz.map((m) => m.place_id), { puan: true });
  const uyeAdi = (uid: string | null) => uyeler.data?.find((u) => u.user_id === uid)?.display_name ?? '';
  // #758 KK11: il listesinde "Yakınında" sonuçları da haritada (il listesinin seçili sekmesinde olmayanlar; numarasız v18 pini, `v18Plani`).
  const yakinindaYerleri = yakin.yakinindaYerleri ?? BOS_YERLER;
  const oneriListesi: HafifYer[] = useMemo(() => {
    if (!ilHaritasi) return yakin.yerler;
    if (yakinindaYerleri.length === 0) return ilHaritasi;
    const ilde = new Set(ilHaritasi.map((y) => y.place_id));
    return [...ilHaritasi, ...yakinindaYerleri.filter((y) => !ilde.has(y.place_id))];
  }, [ilHaritasi, yakin.yerler, yakinindaYerleri]);
  // #758 KK9: başka bir üyenin eklediği listedeki yerler (place_id → baş harf + "{ad} ekledi"); #510: adı gizli üyede baş harfsiz.
  const benId = useOturum().session?.user.id ?? null;
  const ekleyenler = useMemo(
    () => new Map(tumHavuz.flatMap((m): [string, Ekleyen][] => {
      const e = ekleyenBilgisi(m.added_by, benId, uyeler.data);
      return e ? [[m.place_id, e]] : [];
    })),
    [tumHavuz, benId, uyeler.data],
  );
  const havuzIdleri = useMemo(() => new Set(havuz.map((m) => m.place_id)), [havuz]);
  const v24Listede = useCallback((id: string) => havuzIdleri.has(id), [havuzIdleri]);
  const v24Ekleyen = useCallback((id: string) => ekleyenler.get(id), [ekleyenler]);
  // #200 KK8: kimliği farklı ama listedeki mekana 60 m'den yakın ve adı benzer öneri de listede sayılır (gösterilmez). Ad eldeki
  // hafif veriden; ek Google isteği yok.
  const listedeSayilan = useMemo(() => {
    const benzer = listedekiBenzerler(oneriListesi, havuz.filter(konumVar).map((m) => ({ place_id: m.place_id, lat: m.lat, lng: m.lng, ad: havuzAdlari.data?.[m.place_id]?.ad })));
    return benzer.size > 0 ? new Set([...havuzIdleri, ...benzer]) : havuzIdleri;
  }, [oneriListesi, havuz, havuzAdlari.data, havuzIdleri]);
  // #69 §A: öne çıkanlar — şehrin yüklenmiş mekanları arasında en üst %10; liste büyüdükçe en fazla 10 sn'de bir yeniden hesap.
  const oneCikan = useOneCikanlar(oneriListesi);
  // #69 KK5: filtre açıkken eşleşmeyen öneri pinleri gizlenir; listedekiler ve seçili pin her zaman görünür.
  const filtreli = !ilEkrani && filtreAktif(filtre);
  // #164 KK3: açılış filtresi (Turistik) düğmeyi koyulaştırmaz, özet hapı çıkarmaz (kanvas 9); rozet yine sayıyı gösterir.
  const varsayilan = varsayilanMi(filtre);
  const gecenler = useMemo(() => (filtreli ? oneriListesi.filter((y) => filtredenGecer(y, filtre, oneCikan)) : oneriListesi), [oneriListesi, filtreli, filtre, oneCikan]);
  // #189 Ek 2 KK9: "Bu alanda ara" hapı — şehir dışına kaydırınca ya da şehir içinde görünümde az öneri kalınca; aynı alan için bir
  // kez. Dokununca görünüm için tek istek (az sonuçta bir kez 3 kat yarıçap).
  // #317 KK2: aranan alan çipiyle kaydedilir; çip değişince hap aynı alanda yeniden çıkar.
  const alanHapi = !ilEkrani && !yakin.yukleniyor && alandaAraGorunur({ bolge, sehir: yakin.sehirAlani, arananlar: yakin.arananlar, oneriler: gecenler, cip: alanCipi(filtre) });
  const alandaAra = () => {
    if (bolge) yakin.alandaAra(bolge, alanCipi(filtre));
  };

  // #80: panel başlığı için eldeki hafif veri (ad, puan, kategori); tam veriyi panel kendisi çeker (places-full).
  const seciliHafif: HafifYer | null = secim
    ? ((aramaSonucu && aramaSonucu.place_id === secim.place_id ? aramaSonucu : null) ??
      oneriListesi.find((y) => y.place_id === secim.place_id) ??
      (acilanYer && acilanYer.place_id === secim.place_id ? acilanYer : null) ??
      havuzAdlari.data?.[secim.place_id] ??
      null)
    : null;
  const seciliMekan = secim ? havuz.find((m) => m.place_id === secim.place_id) : undefined;
  const seciliDakika = secim ? (seciliMekan?.default_minutes ?? sureAyari[secim.place_id] ?? varsayilanDakika(seciliHafif?.primary_type)) : 0;
  const sureDegistir = (fark: number) => {
    if (!secim) return;
    const yeni = Math.min(480, Math.max(15, seciliDakika + fark));
    if (yeni === seciliDakika) return;
    if (seciliMekan) guncelle.mutateAsync({ id: seciliMekan.id, default_minutes: yeni }).catch(() => setHata(t('kesfet.ekleHata')));
    else setSureAyari((a) => ({ ...a, [secim.place_id]: yeni }));
  };

  // #53: öneri = beyaz daire, kategori renginde kenar + ikon (primaryType). #66 KK6: en fazla 250 öneri pini çizilir
  // (aşılırsa görünür alan dışındakiler; listede kalırlar). #68 🔴2: liste oturum boyu büyür — tek geçişte Set ile ayıklanır,
  // yalnız girdileri değişince yeniden kurulur.
  // #69 KK5: filtre açıkken yalnız geçenler + seçili pin; gizli sayısı listedekileri ve seçili pini saymaz.
  // #401 KK6: il listesinde "Yakındaki diğer yerler"den (ya da sekme değişince listeden düşen) açılan yerin pini de çizilir.
  const seciliOneri = secim
    ? filtreli
      ? oneriListesi.find((y) => y.place_id === secim.place_id)
      : ilListesi && acilanYer?.place_id === secim.place_id
        ? acilanYer
        : undefined
    : undefined;
  const oneriAdaylari = useMemo((): HafifYer[] => {
    // #835: il listesinde v24 düzeni (`HaritaListe`) kendi pinlerini kurar; eski öneri pinleri hesaplanmaz.
    if (ilListesi) return [];
    const gorulen = new Set(listedeSayilan);
    const adaylar: HafifYer[] = [];
    for (const y of [...(aramaSonucu ? [aramaSonucu] : []), ...gecenler, ...(seciliOneri ? [seciliOneri] : [])]) {
      if (gorulen.has(y.place_id)) continue;
      gorulen.add(y.place_id);
      adaylar.push(y);
    }
    return gorunurOneriler(adaylar, bolge);
  }, [ilListesi, gecenler, seciliOneri, listedeSayilan, aramaSonucu, bolge]);
  // #758 KK4–KK5: il listesinde öneriler numaralı isimli hap / nokta / küme (`oneriPinPlani`); arama sonucu ve "Yakındaki diğer
  // yerler"den açılan Google yeri bugünkü pinle kalır. Seçili yer hiç kümelenmez.
  // KK11 (Ürün, PR #769): "Yakınında" sonuçları da plana girer, numarasız (nokta; seçiliyken lacivert hap; kümelenir).
  const seciliPlaceId = secim?.place_id ?? null;
  const yakinindaIdleri = useMemo(() => new Set(yakinindaYerleri.map((y) => y.place_id)), [yakinindaYerleri]);
  const v18Plani = useMemo(() => {
    // #835: il listesinde v24 çizilir (aday listesi boş) — v18 pin planı hesaplanmaz.
    if (!ilListesi || oneriAdaylari.length === 0) return null;
    const yerler: PlanYeri[] = oneriAdaylari.flatMap((y) => {
      const sira = ilSiralari.get(y.place_id);
      if (sira) return [{ place_id: y.place_id, ad: sira.ad, lat: y.lat, lng: y.lng, no: sira.no }];
      return yakinindaIdleri.has(y.place_id) ? [{ place_id: y.place_id, ad: y.ad, lat: y.lat, lng: y.lng }] : [];
    });
    return oneriPinPlani(yerler, seciliPlaceId, bolge, { genislik: ekran.width, yukseklik: ekran.height });
  }, [ilListesi, oneriAdaylari, ilSiralari, yakinindaIdleri, seciliPlaceId, bolge, ekran.width, ekran.height]);
  const oneriPinleri = useMemo((): HaritaPini[] => {
    const eski = v18Plani ? oneriAdaylari.filter((y) => !ilSiralari.has(y.place_id) && !yakinindaIdleri.has(y.place_id)) : oneriAdaylari;
    return [...(v18Plani?.pinler ?? []), ...eski.map((y) => ({
      id: `o:${y.place_id}`,
      konum: { lat: y.lat, lng: y.lng },
      renk: renk.metin,
      ad: y.ad,
      ...kategoriPini(y.primary_type),
      puan: y.puan,
      yorumSayisi: y.puan_sayisi,
      tur: 'oneri' as const,
      oneCikan: oneCikan.has(y.place_id),
    }))];
  }, [v18Plani, oneriAdaylari, ilSiralari, yakinindaIdleri, oneCikan]);
  // #75: seçim pin listesinden ayrı (Harita `seciliId`): seçim değişince liste ve çakışma hesabı yeniden kurulmaz.
  const seciliId = secim ? (havuzIdleri.has(secim.place_id) ? `m:${secim.place_id}` : `o:${secim.place_id}`) : null;
  // #75: dokunuş → kart (#80: panel) süresi — panel `secim` ile aynı render'da; commit sonrası ölçülür.
  useEffect(() => {
    if (secim) secimSuresiKaydet('kart');
  }, [secim]);
  const gizliSayi = useMemo(() => {
    if (!filtreli) return 0;
    const gecen = new Set(gecenler.map((y) => y.place_id));
    return oneriListesi.filter((y) => !listedeSayilan.has(y.place_id) && !gecen.has(y.place_id) && y.place_id !== secim?.place_id).length;
  }, [filtreli, oneriListesi, gecenler, listedeSayilan, secim?.place_id]);

  const gorunumde = (lat: number, lng: number) => !bolge || (Math.abs(lat - bolge.merkez.lat) <= bolge.latDelta / 2 && Math.abs(lng - bolge.merkez.lng) <= bolge.lngDelta / 2);
  // #758 KK8: il listesinde günlere atanmış duraklar gün renginde numaralı daire (önerilerin altında). Günü olan yer tikli hap
  // yerine gün dairesiyle çizilir (aynı yerde iki pin olmasın; daireye dokunulabilsin).
  // #776 KK4: başka üyenin eklediği durakta dairenin sağ üstünde avatar; KK5: ekran okuyucu metninde yerin adı.
  const havuzAdVerisi = havuzAdlari.data;
  const gunPinleri = useMemo(
    () => (ilListesi ? gunDurakPinleri(duraklar.data ?? BOS_DURAKLAR, gunler.data ?? BOS_GUNLER, havuz, { ekleyenler, adlar: (id) => ilAdlari.get(id) ?? havuzAdVerisi?.[id]?.ad }) : []),
    [ilListesi, duraklar.data, gunler.data, havuz, ekleyenler, ilAdlari, havuzAdVerisi],
  );
  // Android başarımı: gün daireleri görünümlü işaretçi — yalnız görünür alandakiler (+ pay) çizilir.
  const gorunurGunleri = useMemo(() => gorunurGunPinleri(gunPinleri, bolge), [gunPinleri, bolge]);
  // #758 KK7: seçili yer gün dairesi olsa da lacivert seçili hapla çizilir (kümede değil → aşağıda hap; daire arkada kalır).
  // #776 KK1 (kanvas `YerEkle_v18_Listende`): Listendekiler açıkken listedeki her yer (günü olsa da) tikli hap; gün dairesi yok.
  const gundekiler = useMemo(() => {
    if (listendekiler) return new Set<string>();
    const k = new Set(gunPinleri.map((p) => p.placeId));
    if (seciliPlaceId) k.delete(seciliPlaceId);
    return k;
  }, [gunPinleri, seciliPlaceId, listendekiler]);
  const pinler: HaritaPini[] = [
    // #318: koordinatı boşalmış otel ve mekan haritada pin olmaz.
    // #758 KK4: il listesinde otel ev ikonlu lacivert hap ("Otel").
    ...konaklamalar.filter(konumVar).map((k): HaritaPini => ({
      id: `otel:${k.id}`,
      konum: { lat: k.lat, lng: k.lng },
      renk: renk.metin,
      ...(ilListesi ? { tur: 'hap' as const, hapRozet: 'ev' as const, hapMetin: t('kesfet.v18.otel') } : { tur: 'otel' as const }),
    })),
    // #61 §4: listeye eklenen = kategori renginde dolu daire + beyaz kategori ikonu; altında ad (öncelikli), yakınken ★ puan · yorum.
    // #758 KK4: il listesinde listedeki yer turuncu tikli isimli hap (ad il listesinden, yoksa eldeki hafif veriden).
    // #758 KK8: günü olan yer burada çizilmez (gün dairesi, aşağıda).
    ...havuz.filter(konumVar).filter((m) => !gundekiler.has(m.place_id)).map((m): HaritaPini => {
      // Android başarımı: görünümlü hap yalnız görünür alandakilere; dışarıdakiler PNG pin (ekranda görünmez).
      const v18Ad = ilListesi && gorunumde(m.lat, m.lng) ? (ilAdlari.get(m.place_id) ?? havuzAdlari.data?.[m.place_id]?.ad) : undefined;
      // #758 KK9: başka üyenin eklediği yerde hapın köşesinde avatar.
      if (v18Ad) return { id: `m:${m.place_id}`, konum: { lat: m.lat, lng: m.lng }, renk: renk.metin, tur: 'hap', hapRozet: 'tik', hapMetin: v18Ad, arkadas: ekleyenler.get(m.place_id) };
      return {
      id: `m:${m.place_id}`,
      konum: { lat: m.lat, lng: m.lng },
      renk: renk.metin,
      ...kategoriPini(m.primary_type),
      // #758: il listesinde (görünür alan dışında) ad etiketi yok — ad işaretçisi görünümlüdür.
      ad: ilListesi ? undefined : havuzAdlari.data?.[m.place_id]?.ad,
      puan: havuzAdlari.data?.[m.place_id]?.puan ?? null,
      yorumSayisi: havuzAdlari.data?.[m.place_id]?.puan_sayisi ?? null,
      tur: 'listede' as const,
      oneCikan: oneCikan.has(m.place_id),
      };
    }),
    // #776 KK1: Listendekiler açıkken yalnız listedekiler ve otel.
    ...(listendekiler ? [] : gorunurGunleri),
    ...(yalnizListe || listendekiler ? [] : oneriPinleri),
  ];

  // #121 KK7 / #317 KK2: seçilen yerin pini panelin (ekranın %55'i) altında kalmasın — merkez panelin üstünde kalacak kadar
  // güneye alınır (Program kartıyla aynı hesap, zoom 16).
  const paneleOdakla = (lat: number, lng: number) => {
    const kamera = kartKamerasi({ konum: { lat, lng }, zoom: 16, ekranYukseklik: ekran.height, kartYukseklik: Math.round(ekran.height * 0.55), altPay: 0 });
    odakla(kamera.konum.lat, kamera.konum.lng, kamera.zoom);
  };
  // #758 KK10: il listesinde pine (ya da satıra, KK7) dokununca çekmece yerine yüzen kart açılır; kart hangi yer için açıksa onun
  // kimliği. Seçim başka yere geçerse (arama, derin link) kart değil mekan paneli açılır. Kartın üstüne dokununca panel.
  const [kartYeri, setKartYeri] = useState<string | null>(null);
  // #776 KK3: kartın ölçülen yüksekliği (onLayout); bant, `kartaOdakla` ve `kartaGoreKaydirma` bunu kullanır.
  const [olculenKart, setOlculenKart] = useState<number | null>(null);
  const kartPt = olculenKart ?? YUZEN_KART_YUKSEKLIK;
  const kartAcik = !!ilListesi && !!secim && kartYeri === secim.place_id;
  const kartiKapat = () => {
    setKartYeri(null);
    setSecim(null);
  };
  // #758 KK7 · KK10: satıra dokununca pin kartın üstünde kalsın (kart + sekme çubuğu payı).
  const kartaOdakla = (lat: number, lng: number) => {
    const kamera = kartKamerasi({ konum: { lat, lng }, zoom: 16, ekranYukseklik: ekran.height, kartYukseklik: kartPt + YUZEN_KART_ALT, altPay: 0 });
    odakla(kamera.konum.lat, kamera.konum.lng, kamera.zoom);
  };

  const sec = async (placeId: string, ad: string) => {
    setHata(null);
    setMesgul(true);
    try {
      // #316 KK2: oturumu panelin places-full isteği kapatır; cevap panele ve ortak önbelleğe yazılır (ikinci Details yok).
      const yer = await aramaSecimi(queryClient, placeId, jeton, seyahat.tz);
      setAramaSonucu({ ...yer, ad: yer.ad || ad });
      setSecim({ place_id: yer.place_id, kaynak: 'arama' });
      setKartYeri(null);
      paneleOdakla(yer.lat, yer.lng);
      setSorgu(yer.ad || ad);
      setJeton(yeniOturumJetonu());
    } catch (e) {
      setHata(placesHatasi(e, t('kesfet.secimHata')));
    } finally {
      setMesgul(false);
    }
  };

  const linkiCoz = async () => {
    setHata(null);
    setMesgul(true);
    try {
      const { yer, kaynak } = await linkCoz(sorgu.trim(), aramaMerkezi);
      // places.place_id boş olamaz: yalnız koordinat çözüldüyse eklenemez (PR #13 notu).
      if (kaynak === 'koordinat' || !yer.place_id) {
        odakla(yer.lat, yer.lng, 16);
        setHata(t('kesfet.koordinatMekan'));
        return;
      }
      setAramaSonucu(yer);
      setSecim({ place_id: yer.place_id, kaynak: 'arama' });
      setKartYeri(null);
      paneleOdakla(yer.lat, yer.lng);
      setSorgu(yer.ad);
    } catch (e) {
      setHata((e as Error).message === 'desteklenmeyen_link' ? t('kesfet.linkDesteksiz') : placesHatasi(e, t('kesfet.linkHata')));
    } finally {
      setMesgul(false);
    }
  };

  const yaz = (metin: string) => {
    setSorgu(metin);
    if (aramaSonucu) {
      setAramaSonucu(null);
      setSecim(null);
    }
  };

  // #29 KK / #80 KK3: panelden ekle; eklenince pin dolu olur, düğme "Listeden çıkar"a döner. Oturumda ayarlanan süre yazılır.
  // #317 KK3: iyimser (kanca listeye hemen yazar, hatada geri alır); KK4: `kaynak` `yer_eklendi` olayına yazılır.
  // #579 inceleme 4 · 6: hedef gün ekleme anında bulunur — "bugün" yeniden hesaplanır (sekme gece yarısını geçerek açık kalmış
  // olabilir; Değiştir ya da Plan ile açıkça seçilen gün olduğu gibi kalır), günler ya da duraklar henüz yüklenmediyse beklenir
  // (yer sessizce yalnız listeye düşmesin; gelmezlerse hata).
  const hedefGunuBul = async (nesil: number) => {
    // #599 değişiklik 1: "+"ya dokunulduğu andaki çıkarma bandı (ilk `await`ten önce, eşzamanlı okunur).
    const bant = geriAlinabilir.simdikiBant();
    const simdi = new Date();
    const bugunNo = bugununGunSirasi(seyahat, simdi);
    if (bugunNo !== bugunSirasi) setAn(simdi);
    const hedefNo = etkinGunSirasi(gunBaglamiIndex, bugunNo);
    const gunListesi = hedefNo !== null && !gunler.data ? (await gunler.refetch()).data : gunler.data;
    const durakListesi = hedefNo !== null && !duraklar.data ? (await duraklar.refetch()).data : duraklar.data;
    if (hedefNo !== null && (!gunListesi || !durakListesi)) throw new Error('gunler_yok');
    const hedef = hedefNo !== null ? (gunListesi?.find((g) => g.index === hedefNo) ?? null) : null;
    return { bugunNo, hedefNo, hedef, durakListesi: durakListesi ?? [], nesil, bant };
  };
  // #621 KK6: ekleme sürerken seyahat değişirse eski eklemenin bildirimi yeni seyahatte açılmaz. `Kesfet` `key={id}` ile
  // çizildiği için seyahat değişince bu örnek kaldırılır; biten eski ekleme bildirim ve bant yan etkisi (`kisaBildirim`,
  // `cikarmaBandiniKapat`) çalıştırmaz.
  // #645 KK2: hata yolları da `ekranAcik`'e bakar; `key` kaldırılırsa geri alma ve çıkarma hataları da korunmalı.
  const ekranAcik = useRef(true);
  useEffect(() => {
    ekranAcik.current = true;
    return () => {
      ekranAcik.current = false;
    };
  }, []);
  // #599 KK2: "+"ya dokunulduğu anda açık olan "Geri al" bandı, ekleme bildirimi açılırken kapanır (bekleyen çıkarma
  // kesinleşir); aynı anda iki bant yok. #599 değişiklik 1: bant ekleme sürerken (dokunmadan sonra) açıldıysa kalır ve ekleme
  // bildirimi gösterilmez — kullanıcı bir şey yapmadan çıkarma kesinleşmez. Bu durumda eklemenin "Geri al"ı da gösterilmez
  // (yer ✓ ile işaretli kalır). Bildirim gösterilebilirse true.
  const cikarmaBandiniKapat = (dokunmadaki: BekleyenSilme | null) => {
    const simdiki = geriAlinabilir.simdikiBant();
    if (simdiki && simdiki !== dokunmadaki) return false;
    if (simdiki) geriAlinabilir.kapat();
    return true;
  };
  const kisaBildirim = (metin: string, dokunmadaki: BekleyenSilme | null) => {
    if (!cikarmaBandiniKapat(dokunmadaki)) return;
    setEklendiBildirimi(null);
    setGunBildirimi(metin);
  };
  // #599 KK6: art arda iki "+" aynı güne aynı `order_key`'i almasın. Atamalar sıraya girer; önceki atama sürerken gelen atama
  // onun bitmesini bekler. Önceki atama sürüyorsa ya da gün okunduktan (`hedefGunuBul`) sonra bir atama bittiyse günün durakları
  // yeniden okunur (sıra anahtarı yeni son durağın ardından).
  const atamaKuyrugu = useRef<Promise<unknown>>(Promise.resolve());
  const bekleyenAtama = useRef(0);
  // Biten atamaların sayısı: gün listesinin hangi atamadan sonra okunduğu (`hedefGunuBul`'a verilir).
  const biten = useRef(0);
  // #621 KK2: bu ekranda her güne son verilen `order_key`. `onSettled`'daki durak yenilemesi düşerse eldeki liste eski kalır;
  // sonraki atama yine bu anahtarın ardından gelir (aynı anahtar iki durağa verilmez).
  const sonVerilen = useRef(new Map<string, string>());
  // #532 KK4 · #579 KK3: listedeki gerçek satır günün sonuna durak olur; gezi günlerinde bildirim "{ad} bugüne eklendi · Geri al"
  // (Geri al yalnız bu durağı siler; mekan satırını yalnız bu eylem eklediyse).
  const guneAta = (kayit: Mekan, ad: string, h: Awaited<ReturnType<typeof hedefGunuBul>> & { hedef: Gun }, yeniMekan: boolean) => {
    const hedef = h.hedef;
    const sirada = bekleyenAtama.current > 0 || biten.current !== h.nesil;
    bekleyenAtama.current += 1;
    const is = atamaKuyrugu.current
      .catch(() => undefined)
      .then(async () => {
        const gunDuraklari = sirada ? ((await duraklar.refetch()).data ?? h.durakListesi) : h.durakListesi;
        const sonuc = await ata.mutateAsync({
          mekan: kayit,
          gunId: hedef.id,
          mevcut: undefined,
          gunDuraklari: gunDuraklari.filter((d) => d.day_id === hedef.id),
          sonrasi: sonVerilen.current.get(hedef.id),
        });
        sonVerilen.current.set(hedef.id, sonuc.order_key);
        return sonuc;
      })
      .finally(() => {
        bekleyenAtama.current -= 1;
        biten.current += 1;
      });
    atamaKuyrugu.current = is;
    return is.then(({ order_key }) => {
      // #621 KK6: ekran (bu seyahat) kapandıysa bildirim yok.
      if (!ekranAcik.current) return;
      if (h.bugunNo === null) return kisaBildirim(t('kesfet.guneEklendi', { ad, n: hedef.index }), h.bant);
      if (!cikarmaBandiniKapat(h.bant)) return;
      setGunBildirimi(null);
      setEklendiBildirimi((o) => ({
        metin: gunEklendiMetni(ad, hedef, h.bugunNo),
        ad,
        ekleme: { mekanId: kayit.id, gunId: hedef.id, orderKey: order_key, yeniMekan },
        sayac: (o?.sayac ?? 0) + 1,
      }));
    });
  };
  // #720 KK2: gün bağlamında listede olup seçili güne atanamayan yerler (Gezi'deki `guneBekleyen` gibi). ✓ görünür ve atamayı
  // yeniden dener; ekran okuyucu "{ad}, güne eklenemedi. Tekrar dene." okur. Kayıt atamanın düştüğü güne bağlı (place_id → gün id):
  // istek sürerken gün bağlamı değişirse yeni gün "eklenemedi" okumaz. Listeden çıkan yer (başka ekrandan da) kayıttan düşer.
  // #736 KK4: ✓ ile çıkarılan yerin kaydı "Geri al" süresi bitip silme kesinleşene kadar kalır (süzgeç `tumHavuz`la; bant
  // açıkken yer `havuz`da olmadığı için okunmaz). "Geri al" yapılırsa yer bekleyen haliyle geri gelir.
  const [guneBekleyen, setGuneBekleyen] = useState<Map<string, string>>(() => new Map());
  const bekleyeniDegistir = (placeId: string, gunId: string | null) =>
    setGuneBekleyen((o) => {
      if ((o.get(placeId) ?? null) === gunId) return o;
      const y = new Map(o);
      if (gunId) y.set(placeId, gunId);
      else y.delete(placeId);
      return y;
    });
  const [bekleyenHavuzu, setBekleyenHavuzu] = useState(tumHavuz);
  if (bekleyenHavuzu !== tumHavuz) {
    setBekleyenHavuzu(tumHavuz);
    if ([...guneBekleyen.keys()].some((id) => !tumHavuz.some((m) => m.place_id === id))) setGuneBekleyen(new Map([...guneBekleyen].filter(([id]) => tumHavuz.some((m) => m.place_id === id))));
  }
  const listeyeEkle = async (y: HafifYer, kaynak: EklemeKaynagi) => {
    setHata(null);
    // #387: bant açıkken aynı mekan yeniden eklenirse çıkarma geri alınır (silinmemişti).
    if (geriAlinabilir.bekleyen?.placeId === y.place_id) return geriAlinabilir.geriAl();
    // #598 değişiklik 2 → #539 KK2: liste eklemesi bittiyse sonraki hata "{ad} listeye eklendi, güne eklenemedi." (yer önceden
    // listedeyse "Güne eklenemedi.") — yer listede ✓ kalır, ✓ atamayı tekrar dener (`listedekiniGuneAta`).
    let listede = false;
    let yeni = false;
    // #720 KK2: atamanın hedefi dokunuş anındaki gün bağlamı.
    const atamaGunu = gunBaglami?.id ?? null;
    try {
      const h = await hedefGunuBul(biten.current);
      const eklenen = await ekle.mutateAsync({
        place_id: y.place_id,
        primary_type: y.primary_type,
        lat: y.lat,
        lng: y.lng,
        default_minutes: sureAyari[y.place_id],
        kaynak,
      });
      listede = true;
      yeni = eklenen.yeni;
      // #532 KK4: gün bağlamı varsa yer o günün sonuna da eklenir (listedeki gerçek satırla).
      // #579 KK3: gezi günlerinde de (bugün ya da "Değiştir"le seçilen gün) sonuna.
      if (h.hedef) {
        await guneAta(await listedekiMekan(seyahat.id, y.place_id), y.ad, { ...h, hedef: h.hedef }, eklenen.yeni);
        bekleyeniDegistir(y.place_id, null);
      }
      // #599 KK5: bugünün sırası var ama o gün `days`'te yok (hap görünmez): yer yalnız listeye girer, bunu söyleyen bildirim.
      else if (h.hedefNo !== null && ekranAcik.current) kisaBildirim(t('kesfet.listeneEklendi', { ad: y.ad }), h.bant);
    } catch (e) {
      // #645 KK2: ekleme sürerken seyahat değiştiyse (ekran kapandı) eski eklemenin hatası yeni seyahatte gösterilmez.
      if (!ekranAcik.current) return;
      if (listede && atamaGunu) bekleyeniDegistir(y.place_id, atamaGunu);
      // #539 KK2: yer bu eklemeyle listeye girip güne atama düştüyse ayrı metin ("{ad} listeye eklendi, güne eklenemedi."); yer
      // önceden listedeyse (23505) eski metin.
      setHata(listede ? (yeni ? t('kesfet.listeyeEklendiGuneEklenemedi', { ad: y.ad }) : t('kesfet.guneEklenemedi')) : agHatasi(e) ? t('geziSayfasi.cevrimdisi.baglantiYok') : t('kesfet.ekleHata'));
    }
  };
  // #598 değişiklik 1–2: gün bağlamında listede olan ama seçili günde olmayan yer — ✓ ve panel düğmesi listeden çıkarmaz, yeri
  // seçili günün sonuna atar (yeni `ekle` yok). Bildirim KK3'teki gibi; Geri al yalnız bu durağı siler (yer zaten listedeydi).
  // Yer zaten seçili gündeyse bir şey yapmaz.
  const [atanan, setAtanan] = useState<string | null>(null);
  const seciliGunde = (m: Mekan) => !!gunBaglami && (duraklar.data ?? []).some((d) => d.day_id === gunBaglami.id && d.place_ref === m.id);
  const listedekiniGuneAta = async (m: Mekan, ad: string) => {
    if (geciciMi(m) || atanan) return;
    setHata(null);
    const atamaGunu = gunBaglami?.id ?? null;
    setAtanan(m.place_id);
    try {
      const h = await hedefGunuBul(biten.current);
      const hedef = h.hedef;
      if (!hedef) return;
      if (!h.durakListesi.some((d) => d.day_id === hedef.id && d.place_ref === m.id)) await guneAta(m, ad, { ...h, hedef }, false);
      bekleyeniDegistir(m.place_id, null);
    } catch {
      // #645 KK2: seyahat değiştiyse hata yeni seyahatte gösterilmez.
      if (!ekranAcik.current) return;
      setHata(t('kesfet.guneEklenemedi'));
      if (atamaGunu) bekleyeniDegistir(m.place_id, atamaGunu);
    } finally {
      setAtanan(null);
    }
  };
  const mekanAdi = (placeId: string) => havuzAdlari.data?.[placeId]?.ad ?? oneriListesi.find((y) => y.place_id === placeId)?.ad ?? (seciliHafif?.place_id === placeId ? seciliHafif.ad : '');
  // #579 KK3 · inceleme 1: "Geri al" — yalnız bu eklemenin durağı silinir; mekan satırı yalnız bu ekleme oluşturduysa.
  const eklemeyiGeriAl = () => {
    const b = eklendiBildirimi;
    if (!b) return;
    setEklendiBildirimi(null);
    // #599 KK1: geri alma hatası kendi metniyle (ekleme hatası değil).
    eklemeyiGeriAlMut.mutate(b.ekleme, { onError: () => setHata(t('kesfet.geriAlinamadi')) });
  };
  // #387 KK1: hemen silinmez; 5 sn "Geri al" bandı, silme bant kapanınca (hata olursa katmanda `listem.hata`).
  const listedenCikar = async (m: Mekan) => {
    // #317 KK3: iyimser satır henüz sunucuda değil; ekleme bitmeden çıkarılamaz.
    if (geciciMi(m)) return;
    setHata(null);
    // #599 KK2: aynı anda iki bant yok — kısa bildirim ve (gizlenecek) ekleme bandı kapanır.
    setGunBildirimi(null);
    setEklendiBildirimi(null);
    geriAlinabilir.cikar(m, havuzAdlari.data?.[m.place_id]?.ad ?? seciliHafif?.ad ?? '');
  };

  // #29: pine dokunmak seçimdir (ekleme karttan). #32: harita yakınlaşmaz (#758 KK10: yalnız kart pini örterse kayar).
  const pinBas = (pinId: string) => {
    // #758 KK5: kümeye dokununca harita kümedeki yerlere yakınlaşır.
    if (pinId.startsWith('kume:')) {
      const noktalar = v18Plani?.kumeler.get(pinId);
      if (noktalar) sigdirAt(noktalar);
      return;
    }
    if (pinId.startsWith('otel:')) return;
    // #758 KK8: gün dairesine dokununca yerin paneli (durak paneli) açılır.
    if (pinId.startsWith('g:')) {
      const g = gunPinleri.find((p) => p.id === pinId);
      if (!g) return;
      setKartYeri(null);
      setSecim({ place_id: g.placeId, kaynak: 'liste' });
      return;
    }
    const placeId = pinId.slice(2);
    setSecim({
      place_id: placeId,
      kaynak: pinId.startsWith('m:') ? 'liste' : 'pin',
    });
    // #758 KK7: çekmece listesi o satıra kayar. KK10: çekmecenin yerine yüzen kart.
    if (ilListesi) {
      setKartYeri(placeId);
      setKaydirIstegi((o) => ({ placeId, sayac: (o?.sayac ?? 0) + 1 }));
      // KK10 (Ürün, PR #769): zoom yok (#32); pin kartın altına düşüyorsa harita yalnız kayar, pin kartın üstünde kalır.
      const pin = pinler.find((p) => p.id === pinId);
      const yeni = pin ? kartaGoreKaydirma(pin.konum, bolge, ekran.height, kartPt + YUZEN_KART_ALT) : null;
      if (yeni) setOdak((o) => ({ konum: yeni, zoom: bolge?.zoom ?? o?.zoom ?? 15, sayac: (o?.sayac ?? 0) + 1, yalnizKaydir: true }));
    }
  };
  // #80 KK3: Yol tarifi — Google Maps derin linki (yürüyüş).
  const yolTarifi = () => {
    const y = seciliHafif ?? seciliMekan;
    if (!y || !secim) return;
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${yolTarifiHedefi(y, seciliHafif?.ad ?? '')}&destination_place_id=${encodeURIComponent(secim.place_id)}&travelmode=walking`);
  };

  // #98 B: öneri çekmecesi — üç hal; görünür alanda olup listede olmayanlar, puan sırası; harita kayınca yeniden süzülür
  // (yeni istek yok, #71 "Bu bölgeyi tara" kuralı). "+" ile eklenen, bir sonraki bölge/yenilemeye kadar "Listede ✓" kalır.
  const [cekmece, setCekmece] = useState<SayfaHali>('katli');
  // #776 KK1: Listendekiler — açılınca harita listedeki konumlu yerlere ve otele sığar (Google isteği yok); ✕ önerilere,
  // açılmadan önceki görünüme (kaydedilen bölge, aynı açıklık) ve çekmece haline döner.
  const listendekileriAc = () => {
    setListendeOncesi({ bolge, hal: cekmece });
    setListendekilerAcik(true);
    if (cekmece === 'katli') setCekmece('yari');
    const noktalar = [...havuz, ...konaklamalar].filter(konumVar).map((y) => ({ lat: y.lat, lng: y.lng }));
    if (noktalar.length > 0) sigdirAt(noktalar);
  };
  const listendekileriKapat = () => {
    setListendekilerAcik(false);
    setListendeOncesi(null);
    setListendeOdakIstegi((n) => n + 1);
    if (!listendeOncesi) return;
    setCekmece(listendeOncesi.hal);
    const b = listendeOncesi.bolge;
    if (b) setOdak((o) => ({ konum: b.merkez, zoom: b.zoom, delta: { lat: b.latDelta, lng: b.lngDelta }, sayac: (o?.sayac ?? 0) + 1 }));
  };
  // #758 KK6: il listesi gelince çekmece yarı açık başlar (bir kez; kişi sonra kapatabilir).
  const [ilCekmecesiAcildi, setIlCekmecesiAcildi] = useState(false);
  if (ilListesi && !ilCekmecesiAcildi) {
    setIlCekmecesiAcildi(true);
    if (cekmece === 'katli') setCekmece('yari');
    // #758 KK3: açılışta "Tüm {il}" seçili — harita bir kez ilin bütün yerlerine sığar (kanvas). Ekran yeniden kurulup son
    // görünümden açılıyorsa (#79 KK1) ya da derin linkle bir yer açılıyorsa kamera bozulmaz.
    if (!baslangicBolge && !ilkMekan) {
      const tumYerler = ilListesi.flatMap((y) => (typeof y.lat === 'number' && typeof y.lng === 'number' ? [{ lat: y.lat, lng: y.lng }] : []));
      if (tumYerler.length > 0) sigdirAt(tumYerler);
    }
  }
  const [cekmeceCip, setCekmeceCip] = useState<CekmeceCipi>('bolge');
  const [tutulan, setTutulan] = useState<Set<string>>(() => new Set());
  const [cekmeceMesgul, setCekmeceMesgul] = useState<string | null>(null);
  // #164 KK6: mekan paneli açılınca çekmece yalnız gizlenir — hali (yarım / tam) ve kaydırma konumu korunur; panel kapanınca
  // aynen geri gelir. Çekmece açıkken panel açıldıysa liste bölgesi o anki bölgede donar (satıra dokununca kamera mekana kayar,
  // liste değişmesin); panel kapalıyken harita kaydıkça bölge yeniden izlenir.
  const cekmeceDonuk = !!secim && cekmece !== 'katli';
  const [cekmeceBolgesi, setCekmeceBolgesi] = useState(bolge);
  const [izlenenBolge, setIzlenenBolge] = useState(bolge);
  if (izlenenBolge !== bolge) {
    setIzlenenBolge(bolge);
    if (!cekmeceDonuk) setCekmeceBolgesi(bolge);
  }
  // "Önceki render" deseni (render sırasında koşullu setState): çekmece bölgesi / öneri listesi değişince tutulanlar sıfırlanır.
  const [tutKaynak, setTutKaynak] = useState({ bolge: cekmeceBolgesi, oneriListesi });
  if (tutKaynak.bolge !== cekmeceBolgesi || tutKaynak.oneriListesi !== oneriListesi) {
    setTutKaynak({ bolge: cekmeceBolgesi, oneriListesi });
    if (tutulan.size > 0) setTutulan(new Set());
  }
  // #142 KK4: Rehber sekmesinden gelince çekmece tam + "Rehberden" çipi (parametre her değişişte bir kez).
  const [oncekiIstek, setOncekiIstek] = useState<'rehber' | null>(null);
  if (oncekiIstek !== cekmeceIstegi) {
    setOncekiIstek(cekmeceIstegi);
    if (cekmeceIstegi === 'rehber') {
      setYalnizListe(false);
      // #776 inceleme 4: Listendekiler açıksa ✕ gibi kapanır (görünüm geri yüklenir); çekmece hali aşağıda "tam".
      if (listendekilerAcik) listendekileriKapat();
      setCekmeceCip('rehber');
      setCekmece('tam');
    }
  }
  // #121 KK5: çekmece de hızlı filtreden geçenleri listeler (`gecenler`), pinlerle aynı küme.
  // #165: tam haldeki kategori çipleri artık Keşfet'in hızlı filtre çipleri (aynı filtre); çekmecenin kendi çipi yalnız "Rehberden".
  const bolgeListesi = useMemo(() => cekmeceListesi(gecenler, listedeSayilan, cekmeceBolgesi, tutulan), [gecenler, listedeSayilan, cekmeceBolgesi, tutulan]);
  const cekmeceSayi = cekmeceSayisi(bolgeListesi, listedeSayilan);
  const listeYerleri = useMemo(() => havuz.map((m) => havuzAdlari.data?.[m.place_id]).filter((y): y is HafifYer => !!y), [havuz, havuzAdlari.data]);
  const rehberGorunur = cekmece === 'tam' && cekmeceCip === 'rehber' && !yalnizListe;
  const cekmeceGosterilen = yalnizListe ? listeYerleri : bolgeListesi;
  // Satır / kart fotoğrafları: yalnız ilk 12 öneri için. #172 KK2–KK3: ad ve puan Nearby'den / listeden zaten elde —
  // yalnız fotoğraf, ortak önbellekten (eksik kimlik için Pro foto maskesi). Rehber yerlerinin fotoğrafı kendinde.
  // #401 KK6: il listesinde satır fotoğrafları il gövdesinin kendisinde (`useIlFotolari`); burada istenmez.
  const fotoIdleri = useMemo(() => (rehberGorunur || ilListesi ? [] : cekmeceGosterilen.slice(0, 12).map((y) => y.place_id).sort()), [rehberGorunur, ilListesi, cekmeceGosterilen]);
  const fotolar = useYerFotolari(cekmece !== 'katli' ? fotoIdleri : []);
  // "Rehberden" çipi (tam hal): şehir yayınlı rehberle eşleşiyorsa içerik ekibinin yerleri (#98 KK6 ile aynı kaynak).
  const rehber = useOnerilenler(seyahat, rehberSehir, 'rehber');
  // #317 KK3: iyimser — satır beklemeden tik alır (meşgul hali yok); hata olursa tik geri gider, hata katmanda görünür.
  const cekmecedenEkle = async (y: HafifYer) => {
    setTutulan((t0) => new Set(t0).add(y.place_id));
    await listeyeEkle(y, rehberGorunur ? 'rehber' : 'oneri');
  };
  const cekmecedenCikar = async (placeId: string) => {
    const m = havuz.find((x) => x.place_id === placeId);
    if (!m) return;
    // #598 değişiklik 1: gün bağlamında ✓ listeden çıkarmaz — seçili günde değilse güne atar, gündeyse bir şey yapmaz.
    if (gunBaglami) {
      if (seciliGunde(m)) return;
      setCekmeceMesgul(placeId);
      await listedekiniGuneAta(m, mekanAdi(placeId));
      setCekmeceMesgul(null);
      return;
    }
    setCekmeceMesgul(placeId);
    await listedenCikar(m);
    setCekmeceMesgul(null);
  };
  // #121 KK7: satıra dokunma → panel + kamera o pine kayar (pin iğne olur; panelin altında kalmaz).
  const cekmecedenAc = (placeId: string) => {
    setSecim({ place_id: placeId, kaynak: rehberGorunur ? 'rehber' : 'oneri' });
    const y = oneriListesi.find((x) => x.place_id === placeId);
    if (!y) return;
    paneleOdakla(y.lat, y.lng);
  };
  // #189 KK3: süzgeçten sonra görünür alanda 3'ten az öneri kaldıysa çöp yerine yönlendirme satırı. Tarama sürerken, hata varken,
  // yalnız liste / rehber görünümünde ve kullanıcının kendi koşulu (öne çıkan, puan, yorum) varken çıkmaz.
  const kullaniciKosulu = filtre.oneCikan || filtre.puan > 0 || filtre.yorum > 0;
  const azOneri = !yalnizListe && !rehberGorunur && !yakin.yukleniyor && !yakin.hata && !kullaniciKosulu && !!cekmeceBolgesi && gorunurOneriSayisi(gecenler, cekmeceBolgesi) < AZ_ONERI;
  // #189 Ek 2 KK9: son "Bu alanda ara" genişletildiyse ve görünüm o alandaysa çekmece bunu söyler (az satırının yerine).
  const genisletildi = !yalnizListe && !rehberGorunur && !!yakin.genisAlan && !!cekmeceBolgesi && alanIcinde(gorunumAlani(cekmeceBolgesi), yakin.genisAlan);
  // #191: çekmece başlığı şehir listesinin şehrini söyler ("Eskişehir'de öne çıkanlar") — şehir dışında hapın neden çıktığı anlaşılır.
  // Görünüm "Bu alanda ara" ile aranmış bir alandaysa liste o alanındır: başlık eski haliyle ("Bu bölgede önerilen").
  const aranmisAlanda = !!cekmeceBolgesi && yakin.arananlar.some((a) => alanIcinde(gorunumAlani(cekmeceBolgesi), a));
  const sehirBasligi = aranmisAlanda ? null : bulunmaEkli(sehirAdi);
  // #720 KK2: yalnız gün bağlamında, hâlâ listede ve seçili günde olmayan bekleyenler (başka ekrandan güne girdiyse okunmaz).
  const gorunenBekleyen = new Set(gunBaglami ? havuz.filter((m) => guneBekleyen.get(m.place_id) === gunBaglami.id && !seciliGunde(m)).map((m) => m.place_id) : []);
  // #736 KK1: gün bağlamında listede olup seçili günde ve bekleyende olmayan yerler; ✓ dokununca güne atar
  // (`cekmecedenCikar` → `listedekiniGuneAta`), "{ad}, listende. {n}. güne eklemek için dokun." okunur. İyimser (geçici) satır
  // atanamadığı için girmez (öz-inceleme 2).
  const guneEklenir = new Set(gunBaglami ? havuz.filter((m) => !geciciMi(m) && !gorunenBekleyen.has(m.place_id) && !seciliGunde(m)).map((m) => m.place_id) : []);
  const gunNo = gunBaglami?.index ?? null;
  const cekmeceOrtak = {
    havuz: havuzIdleri,
    mesgulId: cekmeceMesgul,
    onEkle: cekmecedenEkle,
    onCikar: cekmecedenCikar,
    onAc: cekmecedenAc,
    azMetni: genisletildi ? t('kesfet.cekmece.genis') : azOneri ? t('kesfet.cekmece.az') : null,
    // #579 KK3: gün bağlamında "+" "Bugüne ekle" / "Cuma'ya ekle" diye okunur.
    ekleEtiketi: gunBaglami ? gunEkleEtiketi(gunBaglami, bugunSirasi) : null,
    guneBekleyen: gorunenBekleyen,
    guneEklenir,
    gunNo,
  };
  // #165 KK10: süre mekanın varsayılan kalış süresi (listedeyse kendi süresi — Program'la aynı kaynak); puan ve fotoğraf
  // çekmecenin elindeki veriden (ek Google isteği yok).
  const listeSureleri = useMemo(() => new Map(havuz.map((m) => [m.place_id, m.default_minutes] as const)), [havuz]);
  const fotoHaritasi = fotolar.data;
  const rehberListesi = rehber.liste;
  const cekmeceOgeleri = useMemo((): CekmeceOgesi[] => {
    const sureBul = (placeId: string, tip: string | null) => listeSureleri.get(placeId) ?? sureAyari[placeId] ?? varsayilanDakika(tip);
    if (rehberGorunur)
      return rehberListesi.map((m: OnerilenMekan) => ({
        place_id: m.place_id,
        ad: m.ad,
        primary_type: m.primary_type,
        puan: m.puan,
        foto_uri: m.foto_uri,
        oneCikan: m.neden === 'oneCikan',
        dakika: sureBul(m.place_id, m.primary_type),
        yer: { place_id: m.place_id, ad: m.ad, lat: m.lat, lng: m.lng, primary_type: m.primary_type, tz: null, puan: m.puan, puan_sayisi: m.puan_sayisi, acik: null, ulke_kodu: null },
      }));
    return cekmeceGosterilen.map((y) => ({
      place_id: y.place_id,
      ad: y.ad,
      primary_type: y.primary_type,
      puan: y.puan,
      foto_uri: y.foto_uri ?? fotoHaritasi?.get(y.place_id) ?? null,
      oneCikan: oneCikan.has(y.place_id),
      dakika: sureBul(y.place_id, y.primary_type),
      yer: y,
    }));
  }, [rehberGorunur, rehberListesi, cekmeceGosterilen, listeSureleri, sureAyari, fotoHaritasi, oneCikan]);
  const haritayaDon = () => setCekmece('katli');
  // #776 KK1: satırlar — ad, gün (ilk günü), kategori, "{ad} ekledi" (yoksa otele uzaklık). Fotoğraf gövdede, yalnız ekranda
  // görünmüş satırlar için (il satırlarıyla aynı önbellek).
  const listendeGunleri = useMemo(() => (listendekiler ? listedekiGunleri(duraklar.data ?? BOS_DURAKLAR, gunler.data ?? BOS_GUNLER, havuz) : null), [listendekiler, duraklar.data, gunler.data, havuz]);
  const listendeSatirlari: ListendekiSatir[] = listendekiler
    ? havuz.map((m) => {
        const ilYeri = ilListesi?.find((y) => y.place_id === m.place_id);
        const gunNo = listendeGunleri?.get(m.place_id) ?? null;
        const kategori = ilYeri ? kategoriAdi(ilYeri.kategori) : kategoriEtiketi(m.primary_type);
        const uzaklik = konumVar(m) ? uzaklikMetni(m, otelKonumu, merkezKonumu) : null;
        return {
          placeId: m.place_id,
          ad: ilAdlari.get(m.place_id) ?? havuzAdlari.data?.[m.place_id]?.ad ?? '',
          alt: listendeAltSatir(gunNo, kategori, ekleyenler.get(m.place_id)?.metin ?? null, uzaklik),
          nokta: listendeNoktaRengi(gunNo),
          // KK1: mevcut geri alınabilir silme (#387, Geri al bandı); iyimser satır henüz çıkarılamaz.
          onCikar: geciciMi(m) ? undefined : () => void listedenCikar(m),
        };
      })
    : [];
  // #401 KK6: il listesi çekmecesi — + listeye ekler (gün bağlamı dahil, `listeyeEkle`), ✓ Keşfet'in çıkarmasıyla aynı; satıra
  // dokunma paneli açar ve kamerayı yere kaydırır.
  const ilOrtak = {
    anahtar: seyahat.id,
    merkez: sehirLat == null || sehirLng == null ? null : { lat: sehirLat, lng: sehirLng },
    listede: (placeId: string) => havuzIdleri.has(placeId),
    bekleyen: (placeId: string) => gorunenBekleyen.has(placeId),
    guneEklenir: (placeId: string) => (guneEklenir.has(placeId) ? gunNo : null),
    mesgulId: cekmeceMesgul,
    onDegistir: (m: OnerilenMekan) => (havuzIdleri.has(m.place_id) ? cekmecedenCikar(m.place_id) : listeyeEkle(mekanHafifi(m), m.neden === 'rehber' ? 'rehber' : 'oneri')),
    onAc: (m: OnerilenMekan) => {
      setAcilanYer(mekanHafifi(m));
      setSecim({ place_id: m.place_id, kaynak: m.neden === 'rehber' ? 'rehber' : 'oneri' });
      // #758 KK7 · KK10: il satırı (v18) pini seçer, yüzen kart açılır; "Yakındaki diğer yerler" satırı bugünkü gibi panel.
      if (m.neden === 'rehber') {
        setKartYeri(m.place_id);
        kartaOdakla(m.lat, m.lng);
      } else {
        setKartYeri(null);
        paneleOdakla(m.lat, m.lng);
      }
    },
  };
  // #758 KK10–KK11: yüzen kartın verisi — eldeki il listesi / hafif veri / kendi konum verimiz; fotoğraf satırlarla aynı önbellekten.
  const kartIlYeri = kartAcik && ilListesi ? ilListesi.find((y) => y.place_id === secim.place_id) : undefined;
  const kartKonumu = kartAcik ? (seciliHafif ?? (seciliMekan && konumVar(seciliMekan) ? seciliMekan : null)) : null;
  const kartFotosu = useIlFotolari(kartAcik && secim && !seciliHafif?.foto_uri ? [secim.place_id] : []);
  const kartAdi = kartAcik ? (ilAdlari.get(secim.place_id) ?? seciliHafif?.ad ?? havuzAdlari.data?.[secim.place_id]?.ad ?? '') : '';
  const kartAlt = kartAcik
    ? [kartIlYeri ? kategoriAdi(kartIlYeri.kategori) : kategoriEtiketi(seciliHafif?.primary_type ?? seciliMekan?.primary_type), kartKonumu ? uzaklikMetni(kartKonumu, otelKonumu, merkezKonumu) : null].filter(Boolean).join(' · ')
    : '';
  // #776 KK2: çip seçimi aç / kapa (seçili: Lacivert dolgu, istek sürerken beyaz halka); tekrar seçilen çip önbellekten gelir.
  // KK3: son seçilen çip 0 sonuç döndürdüyse ya da istek düştüyse kartın altında satır.
  const [sonYakininda, setSonYakininda] = useState<string | null>(null);
  const kartYakininda: YakinindaCipi[] =
    kartAcik && kartKonumu
      ? YAKININDA_CIPLERI.map((c) => {
          const anahtar = yakinindaAnahtari(secim.place_id, c.cip);
          const secili = yakin.yakinindaSecili.has(anahtar);
          return {
            id: c.id,
            metin: t(`kesfet.v18.yakinindaCip.${c.id}`),
            secili,
            mesgul: yakin.yakinindaYolda.has(anahtar),
            onPress: () => {
              setSonYakininda((o) => (secili ? (o === anahtar ? null : o) : anahtar));
              yakin.yakinindaDegistir(anahtar, { lat: kartKonumu.lat, lng: kartKonumu.lng }, c.cip);
            },
          };
        })
      : [];
  const kartBilgi = (() => {
    if (!kartAcik || !sonYakininda) return null;
    const cip = YAKININDA_CIPLERI.find((c) => yakinindaAnahtari(secim.place_id, c.cip) === sonYakininda);
    if (!cip) return null;
    const h = yakin.yakinindaHata;
    // KK3: istek hatasında aynı yerde mevcut hata metni (öneri hatası; günlük sınırda #226 metni).
    if (h?.anahtar === sonYakininda) return h.sinir ? t('yerler.gunlukSinir') : t('kesfet.oneriHata');
    if (!yakin.yakinindaSecili.has(sonYakininda) || yakin.yakinindaYolda.has(sonYakininda)) return null;
    return yakin.yakinindaSayilari.get(sonYakininda) === 0 ? yakinindaYokMetni(cip.id) : null;
  })();
  const kartHafifi = (): HafifYer | null => {
    if (!secim) return null;
    if (seciliHafif) return seciliHafif;
    if (kartIlYeri) {
      const m = ilYeriMekani(kartIlYeri, null);
      return m ? mekanHafifi(m) : null;
    }
    return null;
  };
  const seciliGuneAtanir = !!seciliMekan && !!gunBaglami && !seciliGunde(seciliMekan);
  // #317 KK1: bağlantı yokken tek uyarı; değilse son işlem hatası ve öneri hatası (429 dahil).
  // #317 inceleme 1: ekleme ve öneri hatası (429 dahil) 5 sn sonra ya da panel kapanınca kalkar; "Bağlantı yok" bağlantı dönünce.
  const [eklemeHatasiGorunur, eklemeHatasiniKapat] = useGeciciGorunur(!!hata, hata);
  const [oneriHatasiGorunur, oneriHatasiniKapat] = useGeciciGorunur(yakin.hata, yakin.sinir ? 'sinir' : 'hata');
  // #758 KK11: "Yakınında" hatası ayrı tutulur (başarılı istek ortak öneri hatasını silmez). #776 KK3: hata katmanında değil,
  // kartın altındaki satırda (`kartBilgi`).
  const oncekiSecim = useRef(secim);
  useEffect(() => {
    if (oncekiSecim.current && !secim) {
      eklemeHatasiniKapat();
      oneriHatasiniKapat();
    }
    oncekiSecim.current = secim;
  }, [secim, eklemeHatasiniKapat, oneriHatasiniKapat]);
  const hataMetinleri = cevrimdisi
    ? [t('geziSayfasi.cevrimdisi.baglantiYok')]
    : [
        eklemeHatasiGorunur ? hata : null,
        oneriHatasiGorunur ? (yakin.sinir ? t('yerler.gunlukSinir') : t('kesfet.oneriHata')) : null,
      ].filter(
        (m, i, a): m is string => !!m && a.indexOf(m) === i,
      );
  // #317 inceleme 2–3: arama sonuçları açıkken hata katmanı sonuçları örtmez; bütün hata kutuları (seçim hatası, 429,
  // "Bağlantı yok") sonuç listesinin altına iner. Kutular iki konumdan birinde hep çizildiği için 5 sn'lik süre, kutu
  // görünürken işler.
  const hataKutulari = hataMetinleri.map((m) => <HataKutusu key={m} metin={m} />);
  // #317 inceleme 3 (not): iOS duyurusu yalnız ilk görünüşte; kutu bir konumdan ötekine geçince (key/yeniden kurulum)
  // tekrar edilmez. Android'de accessibilityLiveRegion zaten okur.
  const hataAnahtari = hataMetinleri.join('\n');
  const duyurulanlar = useRef<string[]>([]);
  useEffect(() => {
    const simdiki = hataAnahtari ? hataAnahtari.split('\n') : [];
    if (Platform.OS === 'ios') for (const m of simdiki) if (!duyurulanlar.current.includes(m)) AccessibilityInfo.announceForAccessibility(m);
    duyurulanlar.current = simdiki;
  }, [hataAnahtari]);


  // #532 KK4 · #579 KK2 · #720: gün bağlamı hapları; il listesinde çekmecenin üstünde (#758 KK6), değilse aramanın altında.
  const gunHapiRenkli =
    gunBaglami && bugunSirasi === null ? (
      <View style={[s.gunHapi, s.golge, { backgroundColor: gunRengi(gunBaglami.index) }]}>
        <Text style={[s.gunHapiMetin, { color: gunUstuMetin(gunRengi(gunBaglami.index)) }]}>{t('kesfet.guneEkliyorsun', { n: gunBaglami.index })}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('kesfet.gunSeciminiKaldir')} hitSlop={10} onPress={() => setGunBaglamiIndex(null)} style={s.gunHapiKapat}>
          <Ikon ad="kapat" boyut={12} renk={gunUstuMetin(gunRengi(gunBaglami.index))} kalinlik={2.6} />
        </Pressable>
      </View>
    ) : null;
  const gunHapiBeyaz =
    gunBaglami && bugunSirasi !== null ? (
      <View testID="gun-hapi" style={s.beyazHap}>
        <View style={[s.hapNokta, { backgroundColor: gunRengi(gunBaglami.index) }]} />
        <Text style={s.beyazHapMetin} numberOfLines={1}>
          {gunHapiMetni(gunBaglami)}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('kesfet.gunDegistirEtiket')} onPress={() => {
            setAn(new Date());
            setGunSecimiAcik(true);
          }} style={({ pressed }) => [s.degistir, pressed && { opacity: 0.7 }]}>
          <Text style={s.degistirMetin}>{t('kesfet.gunDegistir')}</Text>
        </Pressable>
      </View>
    ) : null;

  const gunHapiAlani = (
    <View style={s.gunHapiAlt} pointerEvents="box-none">
      {gunHapiRenkli}
      {gunHapiBeyaz}
    </View>
  );

  const aramaIcerigi = (
        <>
          <Svg width={19} height={19} viewBox="0 0 24 24" fill="none" stroke={renk.metin} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
            <Circle cx={11} cy={11} r={7} />
            <Path d="M20 20l-3.5-3.5" />
          </Svg>
          <TextInput
            accessibilityLabel={t('kesfet.ara')}
            // #758 KK2: "{il}'da yer ara ya da link yapıştır".
            placeholder={ilEkli ? t('kesfet.v18.araYerIl', { il: ilEkli }) : t('kesfet.araYer')}
            placeholderTextColor={anaV5.ikincil}
            value={sorgu}
            onChangeText={yaz}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType={linkMi ? 'go' : 'search'}
            onSubmitEditing={linkMi ? linkiCoz : undefined}
            style={s.girdi}
          />
          {mesgul || (aramaAcik && oneriler.isFetching) ? <ActivityIndicator color={renk.ikincil} /> : null}
          {linkMi && !mesgul ? (
            <Pressable accessibilityRole="button" onPress={linkiCoz} hitSlop={10}>
              <Text style={s.linkDugme}>{t('kesfet.linkCoz')}</Text>
            </Pressable>
          ) : null}
        </>
  );
  const ustKatmanIcerigi = (
        <>
          <FiltreSayfasi acik={filtreAcik} filtre={filtre} onFiltre={filtreyiDegistir} sayi={gecenler.length} onKapat={() => setFiltreAcik(false)} />
          {kartAcik ? (
            // #758 KK10 (kanvas `YerEkle_v18_Secili`): çekmecenin yerine yüzen kart; + / ✓ satırdaki gibi (gün bağlamı dahil).
            <YuzenKart
              ad={kartAdi}
              alt={kartAlt}
              foto={seciliHafif?.foto_uri ?? kartFotosu.data?.[secim.place_id]}
              ekleyen={seciliMekan ? (ekleyenler.get(secim.place_id) ?? null) : null}
              ekle={
                seciliMekan || kartHafifi()
                  ? {
                      listede: !!seciliMekan,
                      bekliyor: gorunenBekleyen.has(secim.place_id),
                      mesgul: cekmeceMesgul === secim.place_id || (!!seciliMekan && (geciciMi(seciliMekan) || atanan === seciliMekan.place_id)),
                      onPress: () => {
                        const y = kartHafifi();
                        if (seciliMekan) void cekmecedenCikar(secim.place_id);
                        // #758 KK10: il listesindeki yer satırdaki gibi 'rehber'; diğerleri (Yakınında sonucu) 'pin'.
                        else if (y) void listeyeEkle(y, kartIlYeri ? 'rehber' : 'pin');
                      },
                    }
                  : undefined
              }
              onAyrinti={() => setKartYeri(null)}
              yakininda={kartYakininda}
              bilgi={kartBilgi}
              onYukseklik={setOlculenKart}
            />
          ) : secim ? (
          <MekanPaneli
            placeId={secim.place_id}
            tz={seyahat.tz}
            hafif={seciliHafif}
            oneCikan={oneCikan.has(secim.place_id)}
            ekleyenAd={seciliMekan ? uyeAdi(seciliMekan.added_by) : undefined}
            dakika={seciliDakika}
            onSure={sureDegistir}
            baglam="kesfet"
            icinde={!!seciliMekan}
            mesgul={!!seciliMekan && (geciciMi(seciliMekan) || atanan === seciliMekan.place_id)}
            onCta={() =>
              seciliMekan
                ? seciliGuneAtanir
                  ? listedekiniGuneAta(seciliMekan, mekanAdi(seciliMekan.place_id))
                  : listedenCikar(seciliMekan)
                : seciliHafif && listeyeEkle(seciliHafif, secimKaynagi(secim.kaynak))
            }
            // #579 inceleme 2: gün bağlamında düğme "Bugüne ekle" / "Cuma'ya ekle" der. #598 değişiklik 1: listedeki ama seçili günde
            // olmayan yerde de; yer seçili gündeyse "Listeden çıkar" kalır.
            ctaMetni={gunBaglami && (!seciliMekan || seciliGuneAtanir) ? gunEkleEtiketi(gunBaglami, bugunSirasi) : null}
            onYolTarifi={yolTarifi}
            onKapat={() => setSecim(null)}
          />
          ) : null}
          {gunBildirimi ? (
            <View style={s.gunBildirim} pointerEvents="none" accessibilityLiveRegion="polite">
              <Text style={s.gunBildirimMetin}>{gunBildirimi.metin}</Text>
            </View>
          ) : null}
          {geriAlinabilir.bekleyen ? (
            <GeriAlBandi metin={geriAlinabilir.bekleyen.metin} olay={geriAlinabilir.bekleyen} onGeriAl={geriAlinabilir.geriAl} alt={kartAcik ? kartUstuBantAlt(kartPt) : 16} />
          ) : eklendiBildirimi ? (
            // #579 inceleme 7 (kanvas `Dalga1_BuguneEkle`): sekme çubuğunun 12 pt üstünde; KK10: kart açıkken kartın 8 pt üstünde.
            <GeriAlBandi metin={eklendiBildirimi.metin} kesilen={eklendiBildirimi.ad} olay={eklendiBildirimi.sayac} onGeriAl={eklemeyiGeriAl} alt={kartAcik ? kartUstuBantAlt(kartPt) : 12} yazili />
          ) : null}
          <GuneEkleSayfasi
            acik={gunSecimiAcik}
            ad={null}
            secenekler={gunSecenekleri}
            mesgul={false}
            baglamGunId={gunBaglami?.id ?? null}
            bugunIndex={bugunSirasi}
            bugun={bugunCekmece}
            kalsin={false}
            onSec={(o) => {
              setGunBaglamiIndex(o.gun.index);
              setGunSecimiAcik(false);
            }}
            onKapat={() => setGunSecimiAcik(false)}
          />
        </>
  );

  // #835 (UX önerileri kanvası r38 "Harita v24 · ONAYLI"): il listesi yayındaysa bölünmüş harita–liste düzeni (`HaritaListe`,
  // sihirbazla ortak). Çekmece, yüzen kart, kümeleme ve "Yakınında" çipleri yok; arama, mekan paneli, gün bağlamı, Geri al
  // bandı ve Listendekiler (#776, süzgeç menüsünden, KK7) kalır.
  // #835 başarım: v24 pin üreticileri sabit (HaritaListe pinleri yalnız girdileri değişince yeniden kurar).
  const v24EkPinler = useCallback(
    (bicim: 'daire' | 'hap'): HaritaPini[] => [
      ...konaklamalar.filter(konumVar).map((k) => otelPini(`otel:${k.id}`, { lat: k.lat, lng: k.lng }, bicim)),
      // İl listesinde olmayan listedeki yerler: numarasız tikli pin (ad eldeki hafif veriden).
      ...havuz
        .filter(konumVar)
        .filter((m) => !ilSiraTum.has(m.place_id) && !gundekiler.has(m.place_id))
        .map((m): HaritaPini => {
          const ad = havuzAdlari.data?.[m.place_id]?.ad ?? '';
          return { id: `m:${m.place_id}`, konum: { lat: m.lat, lng: m.lng }, renk: renk.ana, tur: bicim, hapRozet: 'tik', hapMetin: ad, erisim: pinErisimMetni(null, ad, true), arkadas: ekleyenler.get(m.place_id) };
        }),
      // Gün daireleri hepsi: görünen alana süzme `HaritaListe`'de (pay ile).
      ...gunPinleri,
      // Arama sonucu (il listesinde ve listede değilse): rozetsiz hap.
      ...(aramaSonucu && !havuzIdleri.has(aramaSonucu.place_id) && !ilSiraTum.has(aramaSonucu.place_id)
        ? [{ id: `o:${aramaSonucu.place_id}`, konum: { lat: aramaSonucu.lat, lng: aramaSonucu.lng }, renk: renk.ana, tur: 'hap' as const, hapMetin: aramaSonucu.ad, erisim: aramaSonucu.ad }]
        : []),
    ],
    [konaklamalar, havuz, ilSiraTum, gundekiler, havuzAdlari.data, ekleyenler, gunPinleri, aramaSonucu, havuzIdleri],
  );
  const v24ListendekiPinleri = useMemo(
    (): HaritaPini[] => [
      ...konaklamalar.filter(konumVar).map((k) => otelPini(`otel:${k.id}`, { lat: k.lat, lng: k.lng }, 'hap')),
      ...havuz.filter(konumVar).map((m): HaritaPini => {
        const ad = ilAdlari.get(m.place_id) ?? havuzAdlari.data?.[m.place_id]?.ad ?? '';
        return { id: `m:${m.place_id}`, konum: { lat: m.lat, lng: m.lng }, renk: renk.ana, tur: 'hap', hapRozet: 'tik', hapMetin: ad, erisim: pinErisimMetni(null, ad, true), arkadas: ekleyenler.get(m.place_id) };
      }),
    ],
    [konaklamalar, havuz, ilAdlari, havuzAdlari.data, ekleyenler],
  );
  const v24BolgeYaz = useCallback((b: HaritaBolgesi) => {
    kesfetDurumunuAl(seyahat.id).bolge = b;
  }, [seyahat.id]);
  if (ilListesi) {
    const ilYeriBul = (id: string) => ilListesi.find((y) => y.place_id === id);
    const mekanOf = (y: HaritaListeYeri) => {
      const il = ilYeriBul(y.place_id);
      return il ? ilYeriMekani(il, null) : null;
    };
    const ekPinBas = (pinId: string) => {
      if (pinId.startsWith('otel:')) return;
      if (pinId.startsWith('g:')) {
        const g = gunPinleri.find((p) => p.id === pinId);
        if (g) setSecim({ place_id: g.placeId, kaynak: 'liste' });
        return;
      }
      setSecim({ place_id: pinId.slice(2), kaynak: pinId.startsWith('m:') ? 'liste' : 'arama' });
    };
    const seciliPin = secim ? (ilSiraTum.has(secim.place_id) ? `o:${secim.place_id}` : havuzIdleri.has(secim.place_id) ? `m:${secim.place_id}` : `o:${secim.place_id}`) : null;
    return (
      <View style={s.v24Ekran}>
        <HaritaListe
          testID="harita-liste"
          ipucuAnahtari="kesfetIlListesi"
          ust={
            <View style={[s.v24Ust, { paddingTop: kenar.top + 6 }]}>
              {/* Kanvas: 46 pt #F6F7FA arama (köşe 23, 19 pt büyüteç, 15 px ipucu) + 46 pt süzgeç dairesi, aralık 10. */}
              <View style={s.v24AramaSatir}>
                <View style={s.v24Arama}>{aramaIcerigi}</View>
                <Pressable
                  testID="suzgec-dugmesi"
                  accessibilityRole="button"
                  accessibilityLabel={t('kesfet.v24.suzgec')}
                  accessibilityState={{ selected: listendekilerAcik }}
                  onPress={() => setSuzgecAcik(true)}
                  onLongPress={() => setTaniAcik((a) => !a)}
                  style={({ pressed }) => [s.v24Suzgec, listendekilerAcik && { backgroundColor: renk.ana }, pressed && { opacity: 0.85 }]}>
                  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={listendekilerAcik ? renk.zemin : renk.metin} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
                    <Path d="M4 7h16M7 12h10M10 17h4" />
                  </Svg>
                </Pressable>
              </View>
              {gunBaglami ? <View style={s.v24Gun}>{gunHapiRenkli}{gunHapiBeyaz}</View> : null}
            </View>
          }
          yerler={ilDuzen}
          kategoriler={ilKategorileri}
          kategori={ilSekmesi}
          onKategori={setIlSekme}
          ilAdi={ilAdi}
          otel={otelKonumu}
          merkez={merkezKonumu}
          ilkMerkez={ilkMerkez}
          ilkZoom={ilkZoom}
          ilkBolge={baslangicBolge}
          onBolgeDegisti={v24BolgeYaz}
          listede={v24Listede}
          ekleDurumu={(id) => {
            const m = havuz.find((x) => x.place_id === id);
            return { mesgul: cekmeceMesgul === id || (!!m && (geciciMi(m) || atanan === id)), bekliyor: gorunenBekleyen.has(id) };
          }}
          onDegistir={(y) => {
            const m = mekanOf(y);
            if (m) void ilOrtak.onDegistir(m);
          }}
          onAc={(y) => {
            const m = mekanOf(y);
            if (!m) return;
            setAcilanYer(mekanHafifi(m));
            setKartYeri(null);
            setSecim({ place_id: m.place_id, kaynak: 'rehber' });
          }}
          ekleyen={v24Ekleyen}
          ekPinler={v24EkPinler}
          pinsiz={gundekiler}
          onEkPinBas={ekPinBas}
          listendekiler={
            listendekiler
              ? {
                  pinler: v24ListendekiPinleri,
                  icerik: (
                    <View style={{ flex: 1 }}>
                      <ListendekilerSeridi v24 sayi={havuz.length} hal="yari" onHal={() => undefined} onKapat={listendekileriKapat} />
                      <ListendekilerGovdesi v24 satirlar={listendeSatirlari} bos={t('kesfet.v24.listendekilerBos')} />
                    </View>
                  ),
                }
              : null
          }
          odak={odak}
          sigdir={sigdirme}
          seciliPinId={seciliPin}
        />
        {aramaAcik ? (
          <View style={[s.v24Sonuclar, { top: kenar.top + 6 + 46 + 8 }]} pointerEvents="box-none">
            <View style={[s.sonuclar, s.golge]}>
              {oneriler.isError ? <Text style={s.aramaHataMetin}>{placesHatasi(oneriler.error, t('kesfet.araHata'))}</Text> : null}
              {oneriler.data?.length === 0 ? <Text style={s.bos}>{t('kesfet.sonucYok')}</Text> : null}
              {oneriler.data?.map((o) => (
                <Pressable key={o.place_id} accessibilityRole="button" onPress={() => sec(o.place_id, o.ana)} style={s.sonuc}>
                  <Text style={s.sonucAna} numberOfLines={1}>
                    {o.ana}
                  </Text>
                  <Text style={s.sonucAlt} numberOfLines={1}>
                    {o.ikincil}
                  </Text>
                </Pressable>
              ))}
              {oneriler.data && oneriler.data.length > 0 ? <GoogleAtfi /> : null}
            </View>
            {hataKutulari.length > 0 ? <View testID="sonuc-alti-hata" style={s.sonucAltiHata}>{hataKutulari}</View> : null}
          </View>
        ) : hataKutulari.length > 0 ? (
          <View style={[s.v24Sonuclar, { top: kenar.top + 6 + 46 + 8 }]} pointerEvents="none">
            {hataKutulari}
          </View>
        ) : null}
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          {ustKatmanIcerigi}
        </View>
        <SuzgecMenusu
          acik={suzgecAcik}
          yalnizListe={listendekilerAcik}
          onSec={(yalniz) => {
            if (yalniz && !listendekilerAcik) listendekileriAc();
            else if (!yalniz && listendekilerAcik) listendekileriKapat();
          }}
          onKapat={() => setSuzgecAcik(false)}
        />
      </View>
    );
  }

  return (
    <HaritaEkrani
      baslik={t('kesfet.ekranBasligi')}
      // #758 KK2 (kanvas `YerEkle_v18_Acilis`): "Yer ekle" başlık hapı ve üst satır yok; arama + süzgeç en üstte.
      v18
      altMenuVar
      geri={() => geziyeGit(seyahat.id)}
      arama={aramaIcerigi}
      aramaSag={
        // #69 §C: 46 px filtre düğmesi; aktif filtre varsa siyah + sağ üstte turuncu sayı rozeti. #401 KK6: il listesinde yok.
        ilEkrani ? undefined : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('kesfet.filtre.ac')}
          onPress={() => setFiltreAcik(true)}
          onLongPress={() => setTaniAcik((a) => !a)}
          style={({ pressed }) => [s.filtreDugme, filtreli && !varsayilan && s.filtreDugmeAktif, pressed && { opacity: 0.85 }]}>
          {/* #758 KK2 (kanvas `YerEkle_v18_Acilis`): 48 pt beyaz daire, üç çizgili süzgeç. */}
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={filtreli && !varsayilan ? renk.zemin : renk.metin} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M4 7h16M7 12h10M10 17h4" />
          </Svg>
          {filtreli ? (
            <View style={s.filtreRozet}>
              <Text style={s.filtreRozetMetin}>{aktifFiltreSayisi(filtre)}</Text>
            </View>
          ) : null}
        </Pressable>
        )
      }
      ustEk={
        aramaAcik ? (
          <>
          <View style={[s.sonuclar, s.golge]}>
            {oneriler.isError ? <Text style={s.aramaHataMetin}>{placesHatasi(oneriler.error, t('kesfet.araHata'))}</Text> : null}
            {oneriler.data?.length === 0 ? <Text style={s.bos}>{t('kesfet.sonucYok')}</Text> : null}
            {oneriler.data?.map((o) => (
              <Pressable key={o.place_id} accessibilityRole="button" onPress={() => sec(o.place_id, o.ana)} style={s.sonuc}>
                <Text style={s.sonucAna} numberOfLines={1}>
                  {o.ana}
                </Text>
                <Text style={s.sonucAlt} numberOfLines={1}>
                  {o.ikincil}
                </Text>
              </Pressable>
            ))}
            {oneriler.data && oneriler.data.length > 0 ? <GoogleAtfi /> : null}
          </View>
          {hataKutulari.length > 0 ? <View testID="sonuc-alti-hata" style={s.sonucAltiHata}>{hataKutulari}</View> : null}
          </>
        ) : (
          <>
            {/* #164 KK3 (kanvas 9): Turistik · Yemek · Kafe · Park · Alışveriş · Tümü; varsayılan Turistik, tek seçim (kategori
                renginde glif). Öne çıkan / puan / yorum ve Müze · İbadet · Manzara alt seçenekleri filtre sayfasında. */}
            {/* #579 KK2 (kanvas `Dalga1_BuguneEkle`) hap aşağıda, çiplerin altında; gezi günü dışında #532 hapı. */}
            {/* #758 KK3: il listesinde aramanın altında bölge hapları; KK6: gün bağlamı hapı çekmecenin üstünde. */}
            {ilListesi ? null : gunHapiRenkli}
            {ilEkrani ? null : <HizliCipler filtre={filtre} onFiltre={filtreyiDegistir} />}
            {ilListesi ? null : gunHapiBeyaz}
            {filtreli && !varsayilan ? (
              // #69 KK5: filtre açıkken "Şehrin öne çıkanları · 9 mekan gizli" hapı (dokunulmaz).
              <View style={s.yukleniyorSatir} pointerEvents="none">
                <View style={[s.filtreOzet, s.golge]}>
                  <Text style={s.filtreOzetMetin}>{filtreOzeti(filtre, gizliSayi)}</Text>
                </View>
              </View>
            ) : null}
            {/* #71: "Bu bölgeyi tara" — son taranandan uzaklaşınca; basılınca düğmenin yerinde yükleme, tur bitince kaybolur.
                #79 KK4: filtre hapı varsa düğme onun ALTINA iner (çakışmaz). */}
            {alanHapi || yakin.alanAraniyor ? <AlandaAraHapi onPress={alandaAra} yukleniyor={yakin.alanAraniyor} /> : null}
          </>
        )
      }
      // #98 B: öneri çekmecesi (alt sayfa); eski alt katman (tanı, hatalar, "Listede N mekan" çubuğu) çekmecenin üstünde yüzer.
      altSayfaGizli={!!secim}
      altSayfa={{
        hal: cekmece,
        onHal: setCekmece,
        // #165: yarım hal alanın ~%57'si (kanvas 9b); tam hal üst katmanı da örter, durum çubuğunun altına kadar çıkar (9c).
        // #758 KK6: il listesinde yarı hal kanvastaki yükseklik (alanın ~%40'ı, `YerEkle_v18_Acilis`).
        yariOran: ilListesi ? V18_YARI_ORAN : 0.57,
        tamGuvenli: true,
        ust: listendekiler ? (
          <ListendekilerSeridi sayi={havuz.length} hal={cekmece} onHal={setCekmece} onKapat={listendekileriKapat} />
        ) : ilListesi ? (
          <IlCekmeceSeridi
            hal={cekmece}
            onHal={setCekmece}
            baslik={ilEkli ? t('kesfet.v18.oneCikanlar', { il: ilEkli }) : t('kesfet.v18.oneCikanlarEksiz')}
            // #758 KK6: çekmece tam açıkken yüzen alan çizilmez; gün bağlamı hapı başlığın üstüne taşınır.
            ustunde={cekmece === 'tam' && gunBaglami ? gunHapiAlani : null}
            kategoriler={ilKategorileri}
            sekme={ilSekmesi}
            onSekme={setIlSekme}
            sag={
              // #758 KK6: "Listende N ›"; #776 KK1: dokununca çekmece "Listendekiler" (#141 süzgecinin yerine).
              <Pressable
                ref={listendeDugmesi}
                accessibilityRole="button"
                accessibilityLabel={t('kesfet.v18.listendeEtiket', { n: havuz.length })}
                accessibilityHint={t('kesfet.v18.listendeIpucu')}
                onPress={listendekileriAc}
                hitSlop={6}
                style={({ pressed }) => [s.listendeHap, pressed && { opacity: 0.85 }]}>
                <View style={s.listendeTik}>
                  <Svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke={renk.metin} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
                    <Path d="M5 12.5l4.5 4.5L19 7.5" />
                  </Svg>
                </View>
                <Text style={s.listendeMetin}>{t('kesfet.v18.listende', { n: havuz.length })}</Text>
              </Pressable>
            }
          />
        ) : ilBekliyor ? null : (
          <CekmeceSeridi
            hal={cekmece}
            sayi={cekmeceSayi}
            sehir={sehirBasligi}
            onHal={setCekmece}
            liste={{ sayi: havuz.length, yalniz: yalnizListe, onPress: () => setYalnizListe((x) => !x) }}
            tam={{
              yerSayisi: rehberGorunur ? rehber.liste.length : cekmeceSayi,
              onFiltre: () => setFiltreAcik(true),
              cipler: (
                <HizliCipler
                  filtre={filtre}
                  onFiltre={filtreyiDegistir}
                  cerceveli
                  secimYok={cekmeceCip === 'rehber'}
                  onSecildi={() => setCekmeceCip('bolge')}
                  ek={rehberSehir ? <EkCip metin={t('sihirbaz.onerilenler.cip.rehber')} secili={cekmeceCip === 'rehber'} onPress={() => setCekmeceCip((c) => (c === 'rehber' ? 'bolge' : 'rehber'))} /> : null}
                />
              ),
            }}
          />
        ),
        govde: (yukseklik) =>
          cekmece === 'katli' || (ilBekliyor && !ilListesi) ? null : listendekiler ? (
            <ListendekilerGovdesi yukseklik={yukseklik} satirlar={listendeSatirlari} />
          ) : ilListesi ? (
            <IlCekmeceGovdesi
              yukseklik={yukseklik}
              yerler={ilListesi}
              sekme={ilSekmesi}
              {...ilOrtak}
              v18={{ uzaklik: (y) => uzaklikMetni(y, otelKonumu, merkezKonumu), ekleyen: (placeId) => (havuzIdleri.has(placeId) ? (ekleyenler.get(placeId)?.metin ?? null) : null) }}
              kaydir={kaydirIstegi}
            />
          ) : cekmece === 'yari' ? (
            <CekmeceSatirlari liste={cekmeceOgeleri} yukseklik={yukseklik} {...cekmeceOrtak} />
          ) : yalnizListe ? (
            <HaritayaDonlu yukseklik={yukseklik} onHaritayaDon={haritayaDon}>
              <CekmeceSatirlari liste={cekmeceOgeleri} yukseklik={yukseklik} {...cekmeceOrtak} />
            </HaritayaDonlu>
          ) : (
            <CekmeceKartlari liste={cekmeceOgeleri} yukseklik={yukseklik} onHaritayaDon={haritayaDon} {...cekmeceOrtak} />
          ),
        ustunde: (
        <View style={s.alt} pointerEvents="box-none">
          {ilListesi && gunBaglami ? gunHapiAlani : null}
          {tani ? (
            <View style={s.tani} pointerEvents="none">
              <Text style={s.taniMetin}>
                {`istek ${tani.istek} · hata ${tani.hata} · bölge ${tani.bolgeOlayi} · yükleniyor ${yakin.yukleniyor ? 'E' : 'H'}\nişaretçi ${tani.gorunen} (png ${tani.png} · ad ${tani.ad} · görünüm ${tani.gorunum}) · render ${tani.render}\ndokunma ${tani.dokunma}${tani.sonDokunma ? ` · son ${tani.sonDokunma.slice(0, 28)}` : ''} · liste ${oneriListesi.length} · gizli ${gizliSayi}\nseçim: iğne ${tani.igneMs.at(-1) ?? '–'} ms · kart ${tani.kartMs.at(-1) ?? '–'} ms · medyan(10) iğne ${medyan(tani.igneMs)} / kart ${medyan(tani.kartMs)} · değişen işaretçi ${tani.sonDegisim}\nkuruluş: keşfet ${tani.kesfetKurulum} · harita hazır ${tani.haritaHazir} · yeniden ${tani.haritaYenidenKurulum}`}
              </Text>
            </View>
          ) : null}
          {!ilListesi && !ilBekliyor && !yakin.hata && !yakin.yukleniyor && oneriListesi.length === 0 && !aramaSonucu ? <Text style={s.bosOneri}>{t('kesfet.bolgeBos')}</Text> : null}

        </View>
        ),
      }}
      // #80: mekan paneli en üst katmanda; harita dolgusu değişmez (kamera yerinde). Pin değişince içerik değişir, panel kalır.
      ustKatman={ustKatmanIcerigi}
      // #317 KK1: hatalar (ekleme, öneri, 429) ve "Bağlantı yok" çekmecenin ve panelin her halinde görünür.
      hata={hataMetinleri.length > 0 && !aramaAcik ? hataKutulari : null}
      harita={{
        merkez: ilkMerkez,
        zoom: ilkZoom,
        pinler,
        odak,
        onPinBas: pinBas,
        // #758 KK10: boşluğa dokununca kart da kapanır (kart kimliği bırakılır; sonraki seçim panel ya da kart kendi yolundan).
        onHaritaBas: kartiKapat,
        onBolgeDegisti: setBolge,
        // #758 KK10: haritayı kaydırınca kart kapanır, çekmece geri gelir.
        onKaydir: kartAcik ? kartiKapat : undefined,
        seciliId,
        ilkBolge: baslangicBolge,
        sigdir: sigdirme,
      }}
    />
  );
}

/** #317 KK1: bugünkü hata kutusu (uyarı zemini); ekran okuyucuya duyurulur (iOS duyurusu ekranda, ilk görünüşte). */
function HataKutusu({ metin }: { metin: string }) {
  return (
    <View style={s.hataKutu} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Text style={s.hataMetin}>{metin}</Text>
    </View>
  );
}

/** #317 KK4: panel seçiminin kaynağı → `yer_eklendi` kaynağı (listedeki pin zaten eklidir; öneri sayılır). */
function secimKaynagi(k: 'oneri' | 'arama' | 'liste' | 'pin' | 'rehber'): EklemeKaynagi {
  return k === 'liste' ? 'oneri' : k;
}

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.yuzey },
  // #835 (kanvas `YerEkle_v24_TumIl`): beyaz zemin; üstte 16 kenar, 46 pt arama + 46 pt süzgeç (#F6F7FA), aralık 10.
  v24Ekran: { flex: 1, backgroundColor: renk.zemin },
  v24Ust: { paddingHorizontal: 16 },
  v24AramaSatir: { flexDirection: 'row', gap: 10 },
  v24Arama: { flex: 1, height: 46, borderRadius: 23, backgroundColor: anaV5.satirZemin, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  v24Suzgec: { width: 46, height: 46, borderRadius: 23, backgroundColor: anaV5.satirZemin, alignItems: 'center', justifyContent: 'center' },
  v24Gun: { alignItems: 'flex-start' },
  v24Sonuclar: { position: 'absolute', left: 16, right: 16, zIndex: 20, elevation: 20 },
  // #532 KK4, kanvas `YerEkle_Gunle`: gün renginde 34 pt hap, 13 pt kalın metin, 24 pt ✕ dairesi.
  gunHapi: { alignSelf: 'flex-start', height: 34, paddingLeft: 14, paddingRight: 8, borderRadius: 17, flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  gunHapiMetin: { fontFamily: yazi.ekstra, fontSize: 13 },
  gunHapiKapat: { width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  // #579 KK2 (kanvas `Dalga1_BuguneEkle`): beyaz hap, en az 44 pt, köşe 22, sol 14 / sağ 6, gün renginde 8 pt nokta, 14/700 metin,
  // 44 pt "Değiştir" (14/800 Gece). Çiplerin altında 10 pt.
  beyazHap: { alignSelf: 'flex-start', maxWidth: '100%', minHeight: 44, borderRadius: 22, backgroundColor: renk.zemin, paddingLeft: 14, paddingRight: 6, flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, shadowColor: renk.metin, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 8, elevation: 3 },
  hapNokta: { width: 8, height: 8, borderRadius: 4 },
  beyazHapMetin: { flexShrink: 1, fontFamily: yazi.kalin, fontSize: 14, color: renk.metin },
  degistir: { minHeight: 44, minWidth: 44, paddingHorizontal: 10, justifyContent: 'center', alignItems: 'center' },
  degistirMetin: { fontFamily: yazi.ekstra, fontSize: 14, color: renk.ana },
  gunBildirim: { position: 'absolute', left: 12, right: 12, bottom: 16, minHeight: 56, paddingHorizontal: 16, borderRadius: 16, backgroundColor: renk.metin, justifyContent: 'center' },
  gunBildirimMetin: { fontFamily: yazi.kalin, fontSize: 14, color: renk.zemin },
  ortala: { alignItems: 'center', justifyContent: 'center' },
  golge: {
    shadowColor: renk.metin,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 4,
  },
  // #758 KK3 (kanvas `YerEkle_v18_Acilis`): 34 pt hap, köşe 17, 14/700; seçili Gece dolgu, beyaz metin; aralık 8.
  bolgeKaydir: { marginHorizontal: -bosluk.kenar, marginVertical: -4, flexGrow: 0 },
  bolgeSatir: { paddingHorizontal: bosluk.kenar, paddingVertical: 4, gap: 8 },
  bolgeHap: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: renk.zemin, justifyContent: 'center', shadowColor: renk.metin, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.14, shadowRadius: 2, elevation: 2 },
  bolgeHapSecili: { backgroundColor: renk.ana },
  bolgeMetin: { fontFamily: yazi.kalin, fontSize: 14, color: renk.metin },
  // #758 KK6: "Listende N ›" — 32 pt, köşe 16, #F6F7FA, 13/800; solda 18 pt Mandalina daire + Lacivert tik.
  listendeHap: { height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: anaV5.satirZemin, flexDirection: 'row', alignItems: 'center', gap: 6 },
  listendeTik: { width: 18, height: 18, borderRadius: 9, backgroundColor: renk.vurgu, alignItems: 'center', justifyContent: 'center' },
  listendeMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.metin },
  gunHapiAlt: { paddingHorizontal: bosluk.kenar, alignItems: 'flex-start' },
  girdi: {
    flex: 1,
    fontFamily: yazi.normal,
    fontSize: 15,
    color: renk.metin,
    paddingVertical: 0,
  },
  linkDugme: {
    fontFamily: yazi.kalin,
    fontSize: 12,
    color: renk.vurgu,
    paddingVertical: 8,
  },
  sonuclar: {
    borderRadius: 14,
    backgroundColor: renk.zemin,
    paddingHorizontal: 14,
    paddingBottom: 6,
  },
  sonuc: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: renk.ayrac,
    gap: 2,
  },
  sonucAna: { fontFamily: yazi.kalin, fontSize: 14, color: renk.metin },
  sonucAlt: { fontFamily: yazi.normal, fontSize: 12, color: renk.ikincil },
  bos: {
    fontFamily: yazi.normal,
    fontSize: 13,
    color: renk.ikincil,
    paddingVertical: 10,
  },
  yukleniyorSatir: { alignItems: 'center', gap: 6 },
  filtreDugme: { width: 48, height: 48, borderRadius: 24, backgroundColor: renk.zemin, alignItems: 'center', justifyContent: 'center', shadowColor: renk.metin, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.14, shadowRadius: 4, elevation: 3 },
  filtreDugmeAktif: { backgroundColor: renk.metin },
  filtreRozet: { position: 'absolute', right: -2, top: -2, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 3, backgroundColor: renk.vurgu, borderWidth: 1.5, borderColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  filtreRozetMetin: { fontFamily: yazi.ekstra, fontSize: 10, lineHeight: 12, color: renk.zemin },
  filtreOzet: { height: 26, paddingHorizontal: 10, borderRadius: 999, backgroundColor: renk.zemin, justifyContent: 'center' },
  filtreOzetMetin: { fontFamily: yazi.kalin, fontSize: 11, color: '#4a4a4a' },
  alt: { gap: 12, paddingBottom: 14 },
  bosOneri: {
    fontFamily: yazi.normal,
    fontSize: 12,
    color: renk.ikincil,
    textAlign: 'center',
    paddingHorizontal: bosluk.kenar,
  },
  tani: { marginHorizontal: bosluk.kenar, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: 'rgba(15,15,15,0.8)' },
  taniMetin: { fontFamily: yazi.kalin, fontSize: 10, lineHeight: 14, color: renk.zemin },
  sonucAltiHata: { marginTop: 10 },
  hataKutu: {
    marginHorizontal: bosluk.kenar,
    padding: 10,
    borderRadius: 12,
    backgroundColor: renk.uyariZemin,
  },
  /** #464: uyariZemin kutusundaki yazı uyariMetin. */
  hataMetin: {
    fontFamily: yazi.yari,
    fontSize: 12,
    color: renk.uyariMetin,
    textAlign: 'center',
  },
  /** Beyaz arama sonuçları kutusundaki hata yazısı uyari kalır (#464 KK3). */
  aramaHataMetin: {
    fontFamily: yazi.yari,
    fontSize: 12,
    color: renk.uyari,
    textAlign: 'center',
  },
});
