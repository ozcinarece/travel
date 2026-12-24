import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, BackHandler, Linking, Platform, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { kadraj, kartKamerasi, odakIstegi } from '@/components/harita/cekirdek/kamera';
import { v37KategoriPini } from '@/components/harita/cekirdek/pinler';
import { listedekiPinKimligi, type ListedekiYer } from '@/features/yerler/haritaV32';
import { kategoriGorunumu, v37ErisimMetni } from '@/features/yerler/haritaV37';
import { bolgeHesapla, zoomDelta } from '@/components/harita/geo';
import { secimSuresiKaydet, taniSayaclari } from '@/components/harita/tani';
import type { HaritaBolgesi, HaritaOdagi, HaritaPini, HaritaSigdirma, Konum } from '@/components/harita/tipler';
import { Ikon } from '@/components/ui/Ikon';
import { GoogleAtfi } from '@/components/yerler/GoogleAtfi';
import { ucNoktalari, type Konaklama } from '@/features/konaklama/plan';
import { useKonaklamalar } from '@/features/konaklama/sorgular';
import { GeriAlBandi } from '@/components/listem/GeriAlBandi';
import { GuneEkleSayfasi } from '@/components/listem/GuneEkleSayfasi';
import { MekanPaneli } from '@/components/mekan/MekanPaneli';
import { ekleyenAdi } from '@/features/mekan/ekleyenAdi';
import { type BekleyenSilme, useGeriAlinabilirSil } from '@/features/mekanlar/geriAlinabilirSil';
import { geciciMi, useMekanEkle, useMekanGuncelle, useMekanlar, useUyeler, type EklemeKaynagi } from '@/features/mekanlar/sorgular';
import { useGuneYerlestir } from '@/components/yerler/useGuneYerlestir';
import { listedekiMekan, useGunEklemesiniGeriAl, type GunEklemesi } from '@/features/gezi/bugunEkle';
import { bugunDurumu } from '@/features/listem/listem';
import { useGunProgrami } from '@/features/program/useProgram';
import { useProgramVerisi } from '@/features/program/useProgramVerisi';
import { gunEklemeIndeksi } from '@/features/gunler/eklemeYeri';
import { useDuragaAta, useDuraklar, useGunler } from '@/features/gunler/sorgular';
import { useSeyahatId } from '@/features/seyahatler/baglam';
import { useSeyahat } from '@/features/seyahatler/sorgular';
import { SeyahatYukleme } from '@/components/seyahatler/SeyahatYukleme';
import { hizliCipAdi } from '@/components/kesfet/HizliCipler';
import { doluKategoriler, ilEslesmesi, ilHaritaYerleri, ilYeriMekani, kategoriAdi, mekanHafifi, useIlYerleri, type IlSekmesi, type IlYeri } from '@/features/icerik/ilOnerileri';
import { sehirEslestir, useSehirler } from '@/features/icerik/sorgular';
import { useOnerilenler } from '@/features/sihirbaz/onerilenler';
import { ayniYerEslesmeleri, listedekiBenzerler } from '@/features/yerler/benzerYer';
import { CozumZamanAsimi, ilYeriKonumu, ilYeriniCoz, surenZincir, sureyleSinirla, type EklenecekYer } from '@/features/yerler/ilYeriniCoz';
import { aramaSecimi, GunlukSinir, hafifOnbellek, kimlikAra, linkCoz, linkGibiMi, oneriSirala, useHafifYerler, useOneriler, yeniOturumJetonu, placesHatasi, type HafifYer, type TamYer } from '@/features/yerler/api';
import { detayIstegi } from '@/features/yerler/oturumKapanisi';
import type { AlanGrubu } from '@/features/yerler/hafifOnbellek';

import { BOS_FILTRE, filtredenGecer, HIZLI_CIPLER, hizliCipSecili, kategoriyeUyar, type Filtre, type HizliCip } from '@/features/yerler/filtre';
import { useOneCikanlar } from '@/features/yerler/oneCikan';
import { useKesfetOnerileri } from '@/features/yerler/kesfetYukleme';
import { baglamGunSecenekleri, bugununGunSirasi, etkinGunSirasi, GUN_BILDIRIMI_MS, gunEklendiMetni, gunEkleEtiketi, gunHapiMetni } from '@/features/yerler/gunBaglami';
import { sehirCipleri } from '@/features/yerler/sehirListesi';
import { tamdanHafif } from '@/features/yerler/haritadanEkle';
import { cozulemeyenIlSatirlari, kesfetDurumunuAl, useKesfetDurumu } from '@/features/yerler/kesfetDurumu';
import { useGeciciGorunur } from '@/features/yerler/geciciHata';
import { t } from '@/i18n';
import { bulunmaEkli } from '@/lib/ek';
import { agHatasi, useCevrimdisi } from '@/lib/baglanti';
import { izBirak } from '@/lib/hataRaporu';
import { kategoriEtiketi, varsayilanDakika } from '@/lib/kategori';
import type { Durak, Gun, Mekan, Seyahat } from '@/lib/tipler';
import { anaV5, bosluk, gunRengi, haritaV40, renk, ustAlanV40, yazi } from '@/theme';
import { haritaMerkezi, konumVar, YEDEK_ZOOM, yedekMerkezMi, yolTarifiHedefi } from '@/lib/konum';
import { useSeyahatMerkezi } from '@/features/seyahatler/merkez';
import { useMesajGonder } from '@/features/sohbet/sorgular';
import { HaritaListe, type HaritaListeYeri, type SatirEylemi } from '@/components/haritaListe/HaritaListe';
import { ilListesiYerleri, konumluYer, numaraAta, oneriSekmesiSec, oneriYerleri, otelPini } from '@/features/yerler/haritaV24';

// PRD 3.4 Keşfet (Yer ekle) → #835 Harita v24: arama + süzgeç, bölge hapları, sabit harita, sekmeler, numaralı liste (`HaritaListe`).
export default function KesfetEkrani() {
  const id = useSeyahatId();
  // #80 KK12: eski `mekan/[placeId]` derin linki buraya `mekan` parametresiyle yönlenir → panel açılır.
  // #142 KK4 → #835 KK10: Rehber sekmesindeki "Rehberdeki N mekan ›" → `cekmece=rehber` ("Rehberden" sekmesi seçili açılır; il
  // listesi olmayan şehir — il listesinde Rehber o bağlantıyı göstermez).
  // #181: Gezi sayfasının "Öğle yemeği ekle"si `cip=yemek` (+ her istekte yeni `n`) ile Yemek çipini seçer.
  // #532 KK4: Gezi'nin "Tümü ›" ve Plan'daki günün içi `gun` (gün sırası) taşır; + o güne ekler.
  const { mekan, cekmece, cip, gun, n } = useLocalSearchParams<{ mekan?: string | string[]; cekmece?: string; cip?: string; gun?: string; n?: string }>();
  const seyahat = useSeyahat(id);
  const konaklamalar = useKonaklamalar(id);
  if (!seyahat.data || !konaklamalar.data || !id) return <SeyahatYukleme sorgular={[seyahat, konaklamalar]} kimlikYok={!id} />;
  return <Kesfet key={id} seyahat={seyahat.data} konaklamalar={konaklamalar.data} ilkMekan={Array.isArray(mekan) ? mekan[0] : mekan} cekmeceIstegi={cekmece === 'rehber' ? 'rehber' : null} cipIstegi={cip === 'yemek' ? `yemek:${n ?? ''}` : null} gunIstegi={gun ? `${gun}:${n ?? ''}` : null} />;
}

const ILK_ZOOM = 13;
const DAKIKA_MS = 60_000;
const BOS_GUNLER: Gun[] = [];
/** #964: gün bağlamında listedeki her yer önerilerde kalır. */
const HEPSI_GORUNUR = () => true;
const BOS_DURAKLAR: Durak[] = [];
const BOS_MEKANLAR: Mekan[] = [];
const BOS_YERLER: HafifYer[] = [];
const BOS_KUME: Set<string> = new Set();
// #1151 KK1 · #1366 KK1: il satırının konumu için istenen önbellek grubu (istek gidecek mi sorusu da aynı grupla).
const IL_HAFIF_GEREK: AlanGrubu[] = ['puan'];
/** KK10: Keşfet'in hızlı çipleri v24 sekmesi olarak — Hepsi (= Tümü) ilk. */
const SEKME_SIRASI: HizliCip[] = ['tumu', ...HIZLI_CIPLER.filter((c) => c !== 'tumu')];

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
  // #1285 KK10: yer kartındaki "Gruba sor" — sohbete yer kartı (mevcut `mekan` mesajı, yalnız `place_id`) ve sohbete geçiş.
  // #1291 KK1: gönderilemezse hata sohbette görünür (balon "Gönderilemedi · Tekrar dene" olur); Keşfet'te bildirim yok (kullanıcı
  // sohbete geçmiştir, döndüğünde bayat bildirim görmez).
  const mesajGonder = useMesajGonder(seyahat.id, { hatadaBalonKalir: true });
  const { mutate: mesajGonderMutate } = mesajGonder;
  const grubaSor = useCallback(
    (placeId: string) => {
      mesajGonderMutate({ tur: 'mekan', place_id: placeId });
      router.navigate({ pathname: '/seyahat/[id]/(sekmeler)/sohbet', params: { id: seyahat.id } });
    },
    [mesajGonderMutate, seyahat.id],
  );
  // #532 KK4 (kanvas `YerEkle_Gunle`): gün bağlamı — "{n}. güne ekliyorsun ✕" hapı; + listeye ekler ve o güne koyar (#1322: en ucuz ekleme noktasına).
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
  // #920 KK5: Android geri yalnız bu sekme odaktayken alt sayfaya (kart kapanır / sayfa kısalır) gider; sekmeler pencereden
  // ayrılmadığı için (#79) düz dinleyici başka sekmede de geri tuşunu yutardı.
  const haritaGeri = useRef<(() => boolean) | null>(null);
  // #948 KK1: sekme odakta mı (sekmeler arkada kurulu kalır, #79); harita-liste başka sekmenin klavyesine tepki vermesin.
  const [ekranOdakta, setEkranOdakta] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setEkranOdakta(true);
      return () => setEkranOdakta(false);
    }, []),
  );
  // #964 KK4: bu ekranda eklenenlerin oturumu — sekmeden çıkınca (aşağıdaki odak etkisinin temizliği) yenilenir; dönüşte bu
  // ekranda eklenen yerler de önerilerden düşer.
  const [eklemeOturumu, setEklemeOturumu] = useState(0);
  useFocusEffect(
    useCallback(() => {
      const abone = BackHandler.addEventListener('hardwareBackPress', () => haritaGeri.current?.() ?? false);
      return () => abone.remove();
    }, []),
  );
  useFocusEffect(
    useCallback(() => {
      setAn(new Date());
      return () => {
        setGunBaglamiIndex(null);
        setEklemeOturumu((n) => n + 1);
      };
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
  // #69: filtre durumu (#835 KK10: il listesi olmayan yerde v24 sekmeleri = hızlı çipler). #79 KK2: filtre, seçim ve son bölge
  // seyahat belleğinde (kesfetDurumu): ekran yeniden kurulsa da aynı filtreyle süzülür, aynı bölgeden açılır.
  const [filtre, setFiltre] = useKesfetDurumu(seyahat.id, 'filtre');
  // #964 KK3: "Listende N ›" modu, Listendekiler çekmecesi ve süzgeç menüsündeki "Yalnız listemdekiler" bu ekrandan kalktı
  // (liste = harita: yalnız öneriler; listedekiler gizli).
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
  const [secim, setSecimHam] = useKesfetDurumu(seyahat.id, 'secim');
  // #1151 (öz-inceleme): her panel açma / kapama isteği sırayı artırır. Konumsuz il satırının konumu geç çözülürse, bu arada
  // başka bir panel açıldıysa ya da panel kapandıysa çözülen satır o paneli ezmez (`ilPaneliniAc`).
  const panelIstegi = useRef(0);
  const setSecim = useCallback(
    (v: Parameters<typeof setSecimHam>[0]) => {
      panelIstegi.current += 1;
      setSecimHam(v);
    },
    [setSecimHam],
  );
  // #80 KK12: derin linkle gelen mekan panelde açılır (bir kez).
  useEffect(() => {
    if (ilkMekan) setSecim({ place_id: ilkMekan, kaynak: 'oneri' });
  }, [ilkMekan, setSecim]);
  // #80 KK7: listede olmayan mekan için "Kalınacak süre" ayarı oturumda tutulur; listeye eklenince yazılır.
  const [sureAyari, setSureAyari] = useState<Record<string, number>>({});
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  // #903 KK1 (kanvas `YerEkle_v31_GuneYerlestir`): gün bağlamı yokken eklenen yer için "Hangi güne koyalım?" bildirimi. Arka arkaya
  // eklemede tek bildirim son yerle güncellenir; gün kutuları ve dengeli öneri (#903 KK2) canlı verilerden. #927 KK6: ortak
  // `useGuneYerlestir`; atama "+" ile aynı kuyruktan (`yerlestirAta`, aynı güne iki atama aynı `order_key`'i almaz).
  const yerlestir = useGuneYerlestir(seyahat.id, setHata, { ata: (placeId, ad, g) => yerlestirAta(placeId, ad, g) });
  // #317 KK1: bağlantı yoksa (#243) hata katmanında "Bağlantı yok".
  const cevrimdisi = useCevrimdisi();
  const [odak, setOdak] = useState<HaritaOdagi | undefined>();
  const odakla = (lat: number, lng: number, zoom: number) => setOdak((o) => odakIstegi(o, { lat, lng }, zoom));
  const ekran = useWindowDimensions();
  const kenar = useSafeAreaInsets();

  // İlk açılış şehir (ya da otel) merkezi, zoom 13. #56: otel gün bazında (stays); ilk eklenen otel merkez. Öneriler #189 Ek 2:
  // şehir listesinden (aşağıda), görünüme göre süzülür.
  // #318: koordinatı boşalmış otel / seyahat atlanır; hiçbiri yoksa ilk konumlu mekan, o da yoksa yedek merkez.
  const ilkOtel = konaklamalar.find(konumVar);
  const ilkKonumluMekan = mekanlar.data?.find(konumVar);
  // #318 inceleme 4: seyahat merkezi boşsa şehir kimliğinden anlık konum (saklanmaz); yedek merkezde ülke ölçeği.
  // #332: rehber şehrinde Google'a gidilmez (KK3); beklerken ve alınamazsa öneri alanı bunu söyler (KK1 · KK2, aşağıda).
  const merkezDurumu = useSeyahatMerkezi(seyahat);
  const seyahatMerkezi = merkezDurumu.merkez;
  const ilkMerkez = useMemo(
    () => haritaMerkezi(ilkOtel, seyahatMerkezi, ilkKonumluMekan),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ilkOtel?.lat, ilkOtel?.lng, seyahatMerkezi?.lat, seyahatMerkezi?.lng, ilkKonumluMekan?.lat, ilkKonumluMekan?.lng],
  );
  const ilkZoom = yedekMerkezMi(ilkMerkez) ? YEDEK_ZOOM : ILK_ZOOM;
  const ilkBolge = useMemo(() => bolgeHesapla(ilkMerkez, zoomDelta(ilkZoom), zoomDelta(ilkZoom)), [ilkMerkez, ilkZoom]);
  const [bolge] = useKesfetDurumu(seyahat.id, 'bolge');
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
  // kalkar. Liste istenirken de Google'a gidilmez. #835 KK10: liste yoksa (ya da alınamadıysa) aynı v24 düzeni Google şehir
  // listesiyle (bugünkü istekler; sekme = hızlı çip).
  const ilYerleri = useIlYerleri(ilEs);
  const ilListesi = ilYerleri.data && ilYerleri.data.length > 0 ? ilYerleri.data : null;
  // Şehirler ya da il listesi gelirken öneri sekmeleri çizilmez ve şehir listesi istenmez; liste yerinde çark.
  const ilBekliyor = sehirler.isPending || ilYerleri.isLoading;
  const ilEkrani = !!ilListesi || ilBekliyor;
  const [ilSekme, setIlSekme] = useState<IlSekmesi>(null);
  const ilKategorileri = useMemo(() => (ilListesi ? doluKategoriler(ilListesi) : []), [ilListesi]);
  // Seçili sekme listede yoksa (ör. Yemek isteği, ilde yemek yok) Hepsi.
  const ilSekmesi: IlSekmesi = ilSekme && ilKategorileri.includes(ilSekme) ? ilSekme : null;
  const ilHaritasi = useMemo(() => (ilListesi ? ilHaritaYerleri(ilListesi, ilSekmesi) : null), [ilListesi, ilSekmesi]);
  // #835: bölünmüş düzenin yerleri — numara il listesinin `sira` sırası (kategori değişse de aynı, kanvas).
  const ilDuzen = useMemo(() => (ilListesi ? ilListesiYerleri(ilListesi, (k) => kategoriAdi(k as IlYeri['kategori'])) : []), [ilListesi]);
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
  const sigdirAt = (noktalar: Konum[]) => setSigdirme(kadraj(noktalar, 40, 16));
  // #854 KK2: HaritaListe il ↔ öneri düzeni arasında yeniden kurulunca (key) eski sığdırma isteği (hap, Listendekiler) yeni
  // düzene taşınmaz — HaritaListe artık ilk çizimdeki `sigdir`'i uyguluyor.
  const [sigdirDuzeni, setSigdirDuzeni] = useState(!!ilListesi);
  if (sigdirDuzeni !== !!ilListesi) {
    setSigdirDuzeni(!!ilListesi);
    setSigdirme(undefined);
  }
  const yakin = useKesfetOnerileri(seyahat.id, ilListesi || ilBekliyor ? null : sehirMerkezi, cipler);
  // #332 KK1 · KK2: merkez yokken öneri isteği gitmez (`yakin` boş, yükleniyor değil). Merkez beklenirken çark, alınamadıysa
  // öneri hatası ("Öneriler alınamadı."; sekmeye dokunmak ya da bağlantının dönüşü yeniden dener) — "Bu alanda yer yok" değil.
  const merkezSuruyor = !ilListesi && !ilBekliyor && !sehirMerkezi;
  const merkezBekliyor = merkezSuruyor && merkezDurumu.yukleniyor;
  const merkezHatasi = merkezSuruyor && merkezDurumu.hata;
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
  // #902 KK4: aynı yer il listesinden ve Google'dan iki kimlikle gelebilir (il satırı A, arama ya da başka üye B'yi ekledi).
  // İl satırı listedeki ikizine bağlanır: bu oturumda IDs Only ile çözülen kimliğe (kesin) ya da birebir aynı ad + 30 m
  // (`ayniYerEslesmeleri`; adlar eldeki hafif veriden, istek yok). Satır tek kalır ve "Eklendi" gösterir; ✓ ile çıkarma yalnız
  // kesin eşleşmede (ad eşleşmesi yanılabilir, başka yeri silmesin). Bekleyen çıkarma (Geri al bandı) eşleşmeyi bozmasın diye
  // tüm liste.
  const [cozulenler, setCozulenler] = useState<ReadonlyMap<string, string>>(() => new Map());
  const havuzAdlariVerisi = havuzAdlari.data;
  const ilIkizleri = useMemo(() => {
    const sonuc = new Map<string, { gercek: string; kesin: boolean }>();
    if (!ilListesi) return sonuc;
    const idler = new Set(tumHavuz.map((m) => m.place_id));
    for (const [il, gercek] of cozulenler) if (!idler.has(il) && idler.has(gercek)) sonuc.set(il, { gercek, kesin: true });
    const bagli = new Set([...sonuc.values()].map((v) => v.gercek));
    const ayni = ayniYerEslesmeleri(
      ilListesi.flatMap((y) => (y.place_id && !sonuc.has(y.place_id) && typeof y.lat === 'number' && typeof y.lng === 'number' ? [{ place_id: y.place_id, lat: y.lat, lng: y.lng, ad: y.ad }] : [])),
      tumHavuz.filter(konumVar).filter((m) => !bagli.has(m.place_id)).map((m) => ({ place_id: m.place_id, lat: m.lat, lng: m.lng, ad: havuzAdlariVerisi?.[m.place_id]?.ad })),
    );
    for (const [il, gercek] of ayni) sonuc.set(il, { gercek, kesin: false });
    return sonuc;
  }, [ilListesi, tumHavuz, havuzAdlariVerisi, cozulenler]);
  const ilGercek = useCallback((id: string) => ilIkizleri.get(id)?.gercek ?? id, [ilIkizleri]);
  // #714 KK6: ekleyen ayrıldıysa ya da hesabı silindiyse "Ayrılan üye"; üyeler yüklenirken boş.
  const uyeAdi = (uid: string | null) => ekleyenAdi(uid, uyeler.data);
  // İl listesi ya da (KK10) Google şehir listesi.
  const oneriListesi: HafifYer[] = ilHaritasi ?? yakin.yerler;
  const havuzIdleri = useMemo(() => new Set(havuz.map((m) => m.place_id)), [havuz]);
  const v24Listede = useCallback((id: string) => havuzIdleri.has(ilGercek(id)), [havuzIdleri, ilGercek]);
  // #200 KK8: kimliği farklı ama listedeki mekana 60 m'den yakın ve adı benzer öneri de listede sayılır (gösterilmez). Ad eldeki
  // hafif veriden; ek Google isteği yok.
  const listedeSayilan = useMemo(() => {
    const benzer = listedekiBenzerler(oneriListesi, havuz.filter(konumVar).map((m) => ({ place_id: m.place_id, lat: m.lat, lng: m.lng, ad: havuzAdlari.data?.[m.place_id]?.ad })));
    return benzer.size > 0 ? new Set([...havuzIdleri, ...benzer]) : havuzIdleri;
  }, [oneriListesi, havuz, havuzAdlari.data, havuzIdleri]);
  // #69 §A: öne çıkanlar — şehrin yüklenmiş mekanları arasında en üst %10; liste büyüdükçe en fazla 10 sn'de bir yeniden hesap.
  const oneCikan = useOneCikanlar(oneriListesi);
  // #835 KK10: il listesi olmayan yerde sekmeler (Hepsi · Turistik · Yemek · Kafe · Park · Alışveriş · Rehberden) Keşfet'in
  // mevcut çip kümeleridir; seçili sekmenin kategorileri listeyi ve pinleri süzer (çip başına bir istek, oturumda önbellekte; yeni istek
  // türü yok). Öne çıkan / puan / yorum koşulları (eski filtre sayfası) v24'te yok: yalnız kategori.
  const filtreli = !ilEkrani && filtre.kategoriler.length > 0;
  const gecenler = useMemo(
    () => (filtreli ? oneriListesi.filter((y) => filtredenGecer(y, { ...BOS_FILTRE, kategoriler: filtre.kategoriler }, oneCikan)) : oneriListesi),
    [oneriListesi, filtreli, filtre.kategoriler, oneCikan],
  );
  // #835 KK10 (kanvas `YerEkle_v24_BolgeKategori`: sekmede numara değişmez): Google önerilerinin numarası oturum boyu ilk
  // görülme sırası (yeni gelenler puan × yorum sırasıyla sona); sekme yalnız süzer. "Önceki render" deseni.
  const [numaralar, setNumaralar] = useState<ReadonlyMap<string, number>>(() => new Map());
  const siraliOneriler = useMemo(() => (ilListesi ? [] : oneriSirala(oneriListesi)), [ilListesi, oneriListesi]);
  // #142 KK4 → #835 KK10: "Rehberden" sekmesi (yayınlı rehberle eşleşen şehirde): içerik ekibinin yerleri, rehberin sırasıyla.
  // Liste yalnız sekme seçiliyken istenir (sihirbazdaki çiple aynı kaynak).
  const [rehberSekmesi, setRehberSekmesi] = useState(cekmeceIstegi === 'rehber');
  const rehberAcik = !ilListesi && !ilBekliyor && rehberSekmesi && !!rehberSehir;
  const rehber = useOnerilenler(seyahat, rehberAcik ? rehberSehir : undefined, 'rehber', BOS_KUME, BOS_KUME);
  const rehberYerleri = useMemo(() => (rehberAcik ? rehber.liste.map(mekanHafifi) : BOS_YERLER), [rehberAcik, rehber.liste]);
  // #850 KK2: "Rehberden" sekmesi de aynı oturum numarasını kullanır (Google'da 9 olan yer orada da 9); rehberde ilk kez
  // görülen yerler rehberin sırasıyla sona eklenir.
  const guncelNumaralar = numaraAta(numaraAta(numaralar, siraliOneriler), rehberYerleri.filter(konumluYer));
  if (guncelNumaralar !== numaralar) setNumaralar(guncelNumaralar);
  // #835 KK10: il listesi yayında olmayan yerde eldeki Google önerileri aynı satır ve pin biçimiyle (`oneriYerleri`). Listedeki
  // yere 60 m'den yakın benzer öneri (#200 KK8) gösterilmez; listedekiler "Eklendi" ile kalır.
  const oneriDuzen = useMemo(
    () =>
      ilListesi
        ? []
        : rehberAcik
          ? oneriYerleri(rehberYerleri, kategoriEtiketi, guncelNumaralar)
          : oneriYerleri(gecenler.filter((y) => havuzIdleri.has(y.place_id) || !listedeSayilan.has(y.place_id)), kategoriEtiketi, guncelNumaralar),
    [ilListesi, rehberAcik, rehberYerleri, gecenler, havuzIdleri, listedeSayilan, guncelNumaralar],
  );
  // #902 KK2 · KK4: haritada il satırının kendi pini yalnız satırın (OSM) konumu varsa; konumlu satırın ikizi ayrıca çizilmez.
  // #964 → #1065 KK1: düzende olmayan listedeki yerler ayrı (m:) pinle (`listedekiler`).
  const ilPinliler = useMemo(() => new Set(ilDuzen.filter(konumluYer).map((y) => y.place_id)), [ilDuzen]);
  // #1065 KK1: pinli il satırının listedeki ikizi (gerçek kimlik → il satırı): haritada il satırının kimliğiyle (o:) çizilir.
  const ikizPinleri = useMemo(() => new Map([...ilIkizleri].filter(([il]) => ilPinliler.has(il)).map(([il, v]) => [v.gercek, il] as const)), [ilIkizleri, ilPinliler]);
  // #1065 inceleme 1: `HaritaListe`'ye giden düzenin kimlikleri — listedeki yerin pini o: / m: kararı (`listedekiPinKimligi`) bu
  // kümeden; seçili ve arama pini de aynı karardan (Rehberden sekmesinde düzen rehber yerleridir, Google önerileri değil).
  const duzenIdleri = useMemo(() => new Set((ilListesi ? ilDuzen : oneriDuzen).map((y) => y.place_id)), [ilListesi, ilDuzen, oneriDuzen]);
  const pinKimligi = useCallback(
    (id: string) => {
      const il = ikizPinleri.get(id);
      if (il) return `o:${il}`;
      return havuzIdleri.has(id) ? listedekiPinKimligi(id, duzenIdleri) : `o:${id}`;
    },
    [ikizPinleri, havuzIdleri, duzenIdleri],
  );
  // #1065 KK1 (#1056 KK1 "aynı kurallar"): Yer ekle haritası da listedeki yerleri sihirbazdaki gibi turuncu tikli pinle gösterir
  // (`HaritaListe` `listedekiler`); önerilerde gizli olsalar da. Ad eldeki hafif veriden (mevcut istek, yeni istek yok); yoksa adsız
  // tikli pin. #1065 KK5: il listesi olmayan yerde seçili sekmenin kategorileri (`kategoriyeUyar`, listeyle aynı kural) — il
  // listesinde sekmeyi `HaritaListe` uygular. "Rehberden" ve "Hepsi" bütün listedekiler.
  const havuzAdlariVerisiL = havuzAdlari.data;
  const listedekiler = useMemo(
    (): ListedekiYer[] =>
      havuz
        .filter(konumVar)
        .filter((m) => !filtreli || rehberAcik || filtre.kategoriler.some((k) => kategoriyeUyar(k, m.primary_type)))
        .map((m) => ({ place_id: ikizPinleri.get(m.place_id) ?? m.place_id, ad: havuzAdlariVerisiL?.[m.place_id]?.ad ?? null, lat: m.lat, lng: m.lng, primary_type: m.primary_type })),
    [havuz, filtreli, rehberAcik, filtre.kategoriler, ikizPinleri, havuzAdlariVerisiL],
  );
  // #835 KK10: il listesindeki gibi açılışta harita bir kez önerilerin hepsine sığar (son görünümden ya da derin linkle bir yer
  // açılıyorsa sığdırma yok).
  const [oneriSigdirildi, setOneriSigdirildi] = useState(false);
  if (!ilListesi && !ilBekliyor && !oneriSigdirildi && oneriDuzen.length > 0) {
    setOneriSigdirildi(true);
    if (!baslangicBolge && !ilkMekan) sigdirAt(oneriDuzen.flatMap((y) => (typeof y.lat === 'number' && typeof y.lng === 'number' ? [{ lat: y.lat, lng: y.lng }] : [])));
  }

  // #80: panel başlığı için eldeki hafif veri (ad, puan, kategori); tam veriyi panel kendisi çeker (places-full).
  const seciliHafif: HafifYer | null = secim
    ? ((aramaSonucu && aramaSonucu.place_id === secim.place_id ? aramaSonucu : null) ??
      oneriListesi.find((y) => y.place_id === secim.place_id) ??
      rehberYerleri.find((y) => y.place_id === secim.place_id) ??
      (acilanYer && acilanYer.place_id === secim.place_id ? acilanYer : null) ??
      havuzAdlari.data?.[secim.place_id] ??
      null)
    : null;
  // #902 KK4: panel yalnız kesin ikize (oturumda çözülen kimlik) bakar; ad eşleşmesiyle başka kayıt çıkarılmaz.
  const secimIkizi = secim ? ilIkizleri.get(secim.place_id) : undefined;
  const secimGercek = secim ? (secimIkizi?.kesin ? secimIkizi.gercek : secim.place_id) : null;
  const seciliMekan = secimGercek ? havuz.find((m) => m.place_id === secimGercek) : undefined;
  const seciliDakika = secim ? (seciliMekan?.default_minutes ?? sureAyari[secim.place_id] ?? varsayilanDakika(seciliHafif?.primary_type)) : 0;
  const sureDegistir = (fark: number) => {
    if (!secim) return;
    const yeni = Math.min(480, Math.max(15, seciliDakika + fark));
    if (yeni === seciliDakika) return;
    if (seciliMekan) guncelle.mutateAsync({ id: seciliMekan.id, default_minutes: yeni }).catch(() => setHata(t('kesfet.ekleHata')));
    else setSureAyari((a) => ({ ...a, [secim.place_id]: yeni }));
  };

  // #75: dokunuş → kart (#80: panel) süresi — panel `secim` ile aynı render'da; commit sonrası ölçülür.
  useEffect(() => {
    if (secim) secimSuresiKaydet('kart');
  }, [secim]);

  // #121 KK7 / #317 KK2: seçilen yerin pini panelin (ekranın %55'i) altında kalmasın — merkez panelin üstünde kalacak kadar
  // güneye alınır (Program kartıyla aynı hesap, zoom 16).
  const paneleOdakla = (lat: number, lng: number) => {
    const kamera = kartKamerasi({ konum: { lat, lng }, zoom: 16, ekranYukseklik: ekran.height, kartYukseklik: Math.round(ekran.height * 0.55), altPay: 0 });
    odakla(kamera.konum.lat, kamera.konum.lng, kamera.zoom);
  };

  const sec = async (placeId: string, ad: string) => {
    setHata(null);
    setMesgul(true);
    const kapanis = { kapandi: false };
    try {
      // #316 KK2: oturumu panelin places-full isteği kapatır; cevap panele ve ortak önbelleğe yazılır (ikinci Details yok).
      const yer = await detayIstegi(kapanis, () => aramaSecimi(queryClient, placeId, jeton, seyahat.tz));
      setAramaSonucu({ ...yer, ad: yer.ad || ad });
      setSecim({ place_id: yer.place_id, kaynak: 'arama' });
      paneleOdakla(yer.lat, yer.lng);
      setSorgu(yer.ad || ad);
    } catch (e) {
      setHata(placesHatasi(e, t('kesfet.secimHata')));
    } finally {
      // #1543 KK1–KK2: Details gittiyse (başarılı, hatalı ya da boş) oturum kapandı; 429'da (gitmedi) jeton korunur.
      if (kapanis.kapandi) setJeton(yeniOturumJetonu());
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
    yerlestir.kapat();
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
  // #532 KK4 · #579 KK3: listedeki gerçek satır güne durak olur (#1322: en ucuz ekleme noktasına, `gunEklemeIndeksi`; seçilen
  // gün bugünse günün sonuna, #1339); gezi günlerinde bildirim "{ad} bugüne eklendi · Geri al" (Geri al yalnız bu durağı siler;
  // mekan satırını yalnız bu eylem eklediyse).
  // #903 KK1: `sessiz` — "Hangi güne koyalım?" bildirimi kendi "N. güne eklendi"sini gösterir; burada bildirim açılmaz.
  const guneAta = (kayit: Mekan, ad: string, h: Awaited<ReturnType<typeof hedefGunuBul>> & { hedef: Gun }, yeniMekan: boolean, sessiz = false) => {
    const hedef = h.hedef;
    const sirada = bekleyenAtama.current > 0 || biten.current !== h.nesil;
    bekleyenAtama.current += 1;
    const is = atamaKuyrugu.current
      .catch(() => undefined)
      .then(async () => {
        const tumu = sirada ? ((await duraklar.refetch()).data ?? h.durakListesi) : h.durakListesi;
        const gunDuraklari = tumu.filter((d) => d.day_id === hedef.id);
        // #1322: günün yolunu en az uzatan yere (otelsiz günde yeni yer ilk durak da olabilir; varılan / tamamlanan durakların
        // önüne girmez); kuş uçuşu, istek yok. Seçilen gün bugünse günün sonuna (#579 KK3 · #1339 KK1).
        const ekleIndeksi = gunEklemeIndeksi({
          gunDuraklari,
          mekanIle: new Map((mekanlar.data ?? []).map((m) => [m.id, m])),
          yeni: kayit,
          uclar: ucNoktalari(hedef, new Map(konaklamalar.map((k) => [k.id, k]))),
          bugun: h.bugunNo !== null && hedef.index === h.bugunNo,
        });
        const sonuc = await ata.mutateAsync({ mekan: kayit, gunId: hedef.id, mevcut: undefined, gunDuraklari, ekleIndeksi, sonrasi: sonVerilen.current.get(hedef.id) });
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
      if (!ekranAcik.current || sessiz) return;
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
  // #902 KK3: satır hataları (satırın kimliği → kısa metin) ve kimliği/konumu çözülen il satırları (çark).
  // #1360 KK2: hata hangi eylemin düştüğünü de tutar (`ac`: adına dokunuşla panel açma; "Tekrar dene" paneli yeniden açar).
  // #915 KK2: `kalici` — yer bulunamadı ("Tekrar dene" yok).
  const [satirHatalari, setSatirHatalari] = useState<ReadonlyMap<string, { metin: string; eylem: SatirEylemi; kalici?: boolean }>>(() => new Map());
  const satirHatasi = (id: string, metin: string | null, eylem: SatirEylemi = 'ekle', kalici = false) =>
    setSatirHatalari((o) => {
      const eski = o.get(id);
      if ((eski?.metin ?? null) === metin && (!metin || (eski?.eylem === eylem && !!eski?.kalici === kalici))) return o;
      const y = new Map(o);
      if (metin) y.set(id, { metin, eylem, kalici });
      else y.delete(id);
      return y;
    });
  // Ham hata metni yok (#403): bağlantı, günlük sınır ya da genel "Eklenemedi." (#1360 KK1: panel açmada "Açılamadı.").
  const satirHataMetni = (e: unknown, eylem: SatirEylemi = 'ekle') =>
    e instanceof GunlukSinir
      ? t('kesfet.v24.satirSinir')
      : cevrimdisi || agHatasi(e) || e instanceof CozumZamanAsimi
        ? t('kesfet.v24.satirBaglanti')
        : eylem === 'ac'
          ? t('kesfet.v24.satirAcilamadi')
          : t('kesfet.v24.satirHata');
  const [cozuluyor, setCozuluyor] = useState<ReadonlySet<string>>(() => new Set());
  // #915 KK1: ✓'ine dokunulan ad eşleşmeli ikiz il satırı (altında bilgi metni). #1376 KK1: yalnız son dokunulan satır; `n` her
  // dokunuşta artar (bilgi yeniden duyurulur), başka satıra dokununca kalkar.
  const [ikizBilgisi, setIkizBilgisi] = useState<{ id: string; n: number } | null>(null);
  const ikizBilgisiniKaldir = (id: string) => setIkizBilgisi((o) => (o && o.id !== id ? null : o));
  // #1376 KK4: satırın süren çözme zinciri (zaman aşımından sonra da sürebilir).
  const surenCozumler = useRef(new Map<string, Promise<EklenecekYer | null>>());
  // #1360 KK3: adına dokunuşla konumu çözülen (panel açılacak) son il satırı — sürerken "Açılıyor" duyurusu.
  const [acilan, setAcilan] = useState<string | null>(null);
  // Çift dokunuş kilidi: state bir sonraki çizime kadar eski kalır; kilit ref'te.
  const cozulenKilit = useRef(new Set<string>());
  // #902 KK3: `satir` verilirse (liste satırının + Ekle'si) listeye ekleme hatası satırda kısa metin ve "Tekrar dene" olur
  // (iyimser satır `useMekanEkle`'de geri alınır); panelden eklemede bugünkü hata kutusu.
  const listeyeEkle = async (y: HafifYer | (Pick<HafifYer, 'place_id' | 'ad' | 'primary_type' | 'lat' | 'lng'>), kaynak: EklemeKaynagi, satir?: string) => {
    setHata(null);
    if (satir) satirHatasi(satir, null);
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
      // #532 KK4: gün bağlamı varsa yer o güne de eklenir (listedeki gerçek satırla; #1322 en ucuz ekleme noktasına).
      // #579 KK3: gezi günlerinde (bugün ya da "Değiştir"le seçilen gün) günün sonuna.
      if (h.hedef) {
        await guneAta(await listedekiMekan(seyahat.id, y.place_id), y.ad, { ...h, hedef: h.hedef }, eklenen.yeni);
        bekleyeniDegistir(y.place_id, null);
      }
      // #599 KK5: bugünün sırası var ama o gün `days`'te yok (hap görünmez): yer yalnız listeye girer, bunu söyleyen bildirim.
      else if (h.hedefNo !== null && ekranAcik.current) kisaBildirim(t('kesfet.listeneEklendi', { ad: y.ad }), h.bant);
      // #903 KK1: gün bağlamı yoksa "Hangi güne koyalım?" (yalnız bu eklemeyle listeye giren yer; gezinin günü varsa).
      else if (h.hedefNo === null && eklenen.yeni && ekranAcik.current && (gunler.data?.length ?? 0) > 0 && cikarmaBandiniKapat(h.bant)) {
        setEklendiBildirimi(null);
        setGunBildirimi(null);
        yerlestir.goster(y);
      }
    } catch (e) {
      // #645 KK2: ekleme sürerken seyahat değiştiyse (ekran kapandı) eski eklemenin hatası yeni seyahatte gösterilmez.
      if (!ekranAcik.current) return;
      if (listede && atamaGunu) bekleyeniDegistir(y.place_id, atamaGunu);
      if (!listede && satir) return satirHatasi(satir, satirHataMetni(e));
      // #539 KK2: yer bu eklemeyle listeye girip güne atama düştüyse ayrı metin ("{ad} listeye eklendi, güne eklenemedi."); yer
      // önceden listedeyse (23505) eski metin.
      setHata(listede ? (yeni ? t('kesfet.listeyeEklendiGuneEklenemedi', { ad: y.ad }) : t('kesfet.guneEklenemedi')) : agHatasi(e) ? t('geziSayfasi.cevrimdisi.baglantiYok') : t('kesfet.ekleHata'));
    }
  };
  // #902 KK2: il listesi satırının + Ekle'si. Konumu ya da kimliği eksik satır önce çözülür (`ilYeriniCoz`: Google konumu
  // ortak hafif önbellekten, eskimiş kimlikte IDs Only), sonra bugünkü ekleme. Çözülemeyen hiçbir satır sessizce düşmez:
  // bağlantı / sınır / Google hatası satırda gösterilir (KK3).
  // #1151 KK1: il satırının konumu için tek kaynak (ekleme ve adına dokunuş aynı önbellek kaydını kullanır: ikinci istek yok).
  const ilHafif = (id: string) => hafifOnbellek.getirHepsi([id], IL_HAFIF_GEREK).then((r) => r[id]);
  const ilSatiriniEkle = async (il: IlYeri) => {
    const anahtar = il.place_id;
    if (!anahtar || cozulenKilit.current.has(anahtar)) return;
    const gercek = ilGercek(anahtar);
    // #387: bant açıkken aynı yer yeniden eklenirse çıkarma geri alınır (Google'a gidilmez).
    if (geriAlinabilir.bekleyen?.placeId === gercek) return geriAlinabilir.geriAl();
    setHata(null);
    satirHatasi(anahtar, null);
    cozulenKilit.current.add(anahtar);
    setCozuluyor((o) => new Set(o).add(anahtar));
    try {
      let kayit: EklenecekYer | null;
      try {
        // #915 KK6: çözülemeyen satır oturumda not edilir (tekrar dokunuş Google'a gitmez); KK7: zincir 8 sn'yi geçerse
        // bağlantı hatası gibi düşer (çark durur, "Bağlantı yok." + "Tekrar dene").
        // #1376 KK4: zaman aşımından sonra "Tekrar dene"de önceki zincir hâlâ sürüyorsa yenisi başlamaz, onun sonucu beklenir.
        kayit = await sureyleSinirla(
          surenZincir(surenCozumler.current, anahtar, () =>
            ilYeriniCoz(il, {
              hafif: ilHafif,
              kimlik: kimlikAra,
              ilAdi: ilEs?.ad ?? null,
              merkez: sehirMerkezi ?? merkezKonumu,
              bulunamayan: cozulemeyenIlSatirlari,
            }),
          ),
        );
      } catch (e) {
        if (ekranAcik.current) satirHatasi(anahtar, satirHataMetni(e));
        return;
      }
      if (!ekranAcik.current) return;
      // #915 KK2: kalıcı çözülemeyen yer (bağlantı ya da sınır değil): "Tekrar dene" yok, arama kutusuna yönlendirir.
      if (!kayit) return satirHatasi(anahtar, t('kesfet.v24.satirBulunamadi'), 'ekle', true);
      const cozulen = kayit.place_id;
      if (cozulen !== anahtar) setCozulenler((o) => new Map(o).set(anahtar, cozulen));
      await listeyeEkle({ place_id: cozulen, ad: il.ad, primary_type: kayit.primary_type, lat: kayit.lat, lng: kayit.lng }, 'rehber', anahtar);
    } finally {
      cozulenKilit.current.delete(anahtar);
      setCozuluyor((o) => {
        const y = new Set(o);
        y.delete(anahtar);
        return y;
      });
    }
  };
  // #1151 KK2: konumu boş il satırının adına dokunuş — konum "+ Ekle" ile aynı yardımcıdan (`ilYeriKonumu`, satır başına en çok
  // 1 places-light isteği; ikinci dokunuş önbellekten) çözülür, sonra mekan paneli açılır. Sürerken satırda "+ Ekle"nin çarkı;
  // çözülemezse mevcut satır hatası. Aynı kilit: çözüm sürerken ikinci dokunuş (ad ya da + Ekle) yeni iş başlatmaz.
  // #1360 KK1–KK3: düşerse satırda "Açılamadı." ve "Tekrar dene" paneli yeniden açmayı dener (eklemez); çözüm sürerken ekran
  // okuyucuya bir kez "Açılıyor" (`HaritaListe` `duyuru`). Tekrar dene aynı yoldan: önbellekteki yer için istek yok (KK5).
  const ilPaneliniAc = async (il: IlYeri) => {
    const anahtar = il.place_id;
    if (!anahtar || cozulenKilit.current.has(anahtar)) return;
    setHata(null);
    satirHatasi(anahtar, null);
    cozulenKilit.current.add(anahtar);
    setCozuluyor((o) => new Set(o).add(anahtar));
    const istek = (panelIstegi.current += 1);
    try {
      // #1366 KK1: "Açılıyor" yalnız gerçekten places-light isteği gidecekse (konumu önbellekteki yer anında açılır).
      const k = await ilYeriKonumu(il, (id) => {
        if (!hafifOnbellek.oku(id, IL_HAFIF_GEREK)) setAcilan(anahtar);
        return ilHafif(id);
      });
      if (!ekranAcik.current) return;
      const m = k ? ilYeriMekani({ ...il, lat: k.lat, lng: k.lng, primary_type: k.primary_type }, null) : null;
      if (!m) return satirHatasi(anahtar, t('kesfet.v24.satirAcilamadi'), 'ac');
      // Bu arada başka bir panel açıldı ya da kapandı: yeni seçim ezilmez.
      if (panelIstegi.current !== istek) return;
      setAcilanYer(mekanHafifi(m));
      setSecim({ place_id: m.place_id, kaynak: 'rehber' });
    } catch (e) {
      if (ekranAcik.current) satirHatasi(anahtar, satirHataMetni(e, 'ac'), 'ac');
    } finally {
      cozulenKilit.current.delete(anahtar);
      setCozuluyor((o) => {
        const y = new Set(o);
        y.delete(anahtar);
        return y;
      });
      setAcilan((o) => (o === anahtar ? null : o));
    }
  };
  // #598 değişiklik 1–2: gün bağlamında listede olan ama seçili günde olmayan yer — ✓ ve panel düğmesi listeden çıkarmaz, yeri
  // seçili güne atar (yeni `ekle` yok; #1322 en ucuz ekleme noktasına, gezi sırasında sona). Bildirim KK3'teki gibi; Geri al yalnız bu durağı siler (yer zaten listedeydi).
  // Yer zaten seçili gündeyse bir şey yapmaz.
  const [atanan, setAtanan] = useState<string | null>(null);
  // #997 KK1: sabit (Keşfet'in `ekleDurumu`'na girer; yalnız gün ya da duraklar değişince yenilenir).
  const seciliGunde = useCallback((m: Mekan) => !!gunBaglami && (duraklar.data ?? []).some((d) => d.day_id === gunBaglami.id && d.place_ref === m.id), [gunBaglami, duraklar.data]);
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
  // #903 KK1: kutuya dokununca yer o güne eklenir ("+" ile aynı kuyruk ve aynı sıra kuralı, #1322); bildirim kendi "N. güne eklendi"sini gösterir.
  const yerlestirAta = async (placeId: string, ad: string, g: Gun) => {
    const h = await hedefGunuBul(biten.current);
    await guneAta(await listedekiMekan(seyahat.id, placeId), ad, { ...h, hedef: g }, false, true);
  };
  // #387 KK1: hemen silinmez; 5 sn "Geri al" bandı, silme bant kapanınca (hata olursa katmanda `listem.hata`).
  const listedenCikar = async (m: Mekan) => {
    // #317 KK3: iyimser satır henüz sunucuda değil; ekleme bitmeden çıkarılamaz.
    if (geciciMi(m)) return;
    setHata(null);
    // #599 KK2: aynı anda iki bant yok — kısa bildirim ve (gizlenecek) ekleme bandı kapanır.
    setGunBildirimi(null);
    setEklendiBildirimi(null);
    yerlestir.kapat();
    geriAlinabilir.cikar(m, havuzAdlari.data?.[m.place_id]?.ad ?? seciliHafif?.ad ?? '');
  };


  // #80 KK3: Yol tarifi — Google Maps derin linki (yürüyüş).
  const yolTarifi = () => {
    const y = seciliHafif ?? seciliMekan;
    if (!y || !secim) return;
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${yolTarifiHedefi(y, seciliHafif?.ad ?? '')}&destination_place_id=${encodeURIComponent(secim.place_id)}&travelmode=walking`);
  };

  // #758 KK3: il listesi gelince açılışta "Tüm {il}" seçili — harita bir kez ilin bütün yerlerine sığar (kanvas). Ekran yeniden
  // kurulup son görünümden açılıyorsa (#79 KK1) ya da derin linkle bir yer açılıyorsa kamera bozulmaz.
  const [ilSigdirildi, setIlSigdirildi] = useState(false);
  if (ilListesi && !ilSigdirildi) {
    setIlSigdirildi(true);
    if (!baslangicBolge && !ilkMekan) {
      const tumYerler = ilListesi.flatMap((y) => (typeof y.lat === 'number' && typeof y.lng === 'number' ? [{ lat: y.lat, lng: y.lng }] : []));
      if (tumYerler.length > 0) sigdirAt(tumYerler);
    }
  }
  const [cekmeceMesgul, setCekmeceMesgul] = useState<string | null>(null);
  // #142 KK4 → #835: Rehber sekmesinden gelince (`cekmece=rehber`) Rehberden sekmesi seçilir (parametre her değişişte bir kez).
  const [oncekiIstek, setOncekiIstek] = useState<'rehber' | null>(null);
  if (oncekiIstek !== cekmeceIstegi) {
    setOncekiIstek(cekmeceIstegi);
    if (cekmeceIstegi === 'rehber') setRehberSekmesi(true);
  }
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
  // #720 KK2: yalnız gün bağlamında, hâlâ listede ve seçili günde olmayan bekleyenler (başka ekrandan güne girdiyse okunmaz).
  const gorunenBekleyen = useMemo(
    () => new Set(gunBaglami ? havuz.filter((m) => guneBekleyen.get(m.place_id) === gunBaglami.id && !seciliGunde(m)).map((m) => m.place_id) : []),
    [gunBaglami, havuz, guneBekleyen, seciliGunde],
  );
  // #736 KK1: gün bağlamında listede olup seçili günde ve bekleyende olmayan yerler; ✓ dokununca güne atar
  // (`cekmecedenCikar` → `listedekiniGuneAta`), "{ad}, listende. {n}. güne eklemek için dokun." okunur. İyimser (geçici) satır
  // atanamadığı için girmez.
  const guneEklenir = useMemo(
    () => new Set(gunBaglami ? havuz.filter((m) => !geciciMi(m) && !gorunenBekleyen.has(m.place_id) && !seciliGunde(m)).map((m) => m.place_id) : []),
    [gunBaglami, havuz, gorunenBekleyen, seciliGunde],
  );
  const gunNo = gunBaglami?.index ?? null;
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
        <Text style={[s.gunHapiMetin, { color: renk.zemin }]}>{t('kesfet.guneEkliyorsun', { n: gunBaglami.index })}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('kesfet.gunSeciminiKaldir')} hitSlop={10} onPress={() => setGunBaglamiIndex(null)} style={s.gunHapiKapat}>
          <Ikon ad="kapat" boyut={12} renk={renk.zemin} kalinlik={2.6} />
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

  // #1285 KK8 · KK8d: il listesinde ipucu seçili bölgeden ("Bolu Merkez'de ara", `HaritaListe` verir); yoksa bugünkü metin.
  const aramaIcerigi = (bolgeIpucu?: string) => (
        <>
          <Svg width={19} height={19} viewBox="0 0 24 24" fill="none" stroke={renk.metin} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
            <Circle cx={11} cy={11} r={7} />
            <Path d="M20 20l-3.5-3.5" />
          </Svg>
          <TextInput
            accessibilityLabel={t('kesfet.ara')}
            // #758 KK2: "{il}'da yer ara ya da link yapıştır".
            placeholder={bolgeIpucu ?? (ilEkli ? t('kesfet.v18.araYerIl', { il: ilEkli }) : t('kesfet.araYer'))}
            placeholderTextColor={anaV5.ikincil}
            value={sorgu}
            onChangeText={yaz}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType={linkMi ? 'go' : 'search'}
            onSubmitEditing={linkMi ? linkiCoz : undefined}
            style={s.girdi}
          />
          {mesgul || (aramaAcik && (oneriler.isFetching && !oneriler.isPlaceholderData)) ? <ActivityIndicator color={renk.ikincil} /> : null}
          {linkMi && !mesgul ? (
            <Pressable accessibilityRole="button" onPress={linkiCoz} hitSlop={10}>
              <Text style={s.linkDugme}>{t('kesfet.linkCoz')}</Text>
            </Pressable>
          ) : null}
        </>
  );
  const ustKatmanIcerigi = (
        <>
          {secim ? (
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
            <GeriAlBandi metin={geriAlinabilir.bekleyen.metin} olay={geriAlinabilir.bekleyen} onGeriAl={geriAlinabilir.geriAl} alt={16} />
          ) : yerlestir.acik ? (
            // #903 KK1 (kanvas `YerEkle_v31_GuneYerlestir`): sekme çubuğunun 12 pt üstünde.
            yerlestir.bildirim(12)
          ) : eklendiBildirimi ? (
            // #579 inceleme 7 (kanvas `Dalga1_BuguneEkle`): sekme çubuğunun 12 pt üstünde.
            <GeriAlBandi metin={eklendiBildirimi.metin} kesilen={eklendiBildirimi.ad} olay={eklendiBildirimi.sayac} onGeriAl={eklemeyiGeriAl} alt={12} yazili />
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

  // #835 (UX önerileri kanvası r38 "Harita v24 · ONAYLI"): bölünmüş harita–liste düzeni (`HaritaListe`, sihirbazla ortak). İl
  // listesi yayındaysa il listesi; değilse (KK10) eldeki Google önerileri aynı satır ve pin biçimiyle, bölge hapı yalnız
  // "Bu alanda · N". Çekmece, yüzen kart, kümeleme ve "Yakınında" çipleri yok; arama, mekan paneli, gün bağlamı ve Geri al bandı
  // kalır. #964 KK3 · KK4: listede yalnız öneriler (listedekiler gizli; gün daireleri yok); haritada öneriler, otel, arama sonucu
  // ve #1065 KK1'den beri listedeki yerler (turuncu tikli, `listedekiler`).
  // #835 başarım: v24 pin üreticileri sabit (HaritaListe pinleri yalnız girdileri değişince yeniden kurar).
  const gunBaglamiVar = !!gunBaglami;
  const v24EkPinler = useCallback(
    (bicim: 'daire' | 'hap'): HaritaPini[] => {
      const listedekiPin = (id: string, konum: Konum, ad: string, tip: string | null | undefined): HaritaPini => {
        const g = kategoriGorunumu(null, tip);
        return v37KategoriPini({ id, konum, ad, renk: g.renk, glif: g.glif, eklendi: true, erisim: v37ErisimMetni(ad, true) });
      };
      // #964 KK6: arama sonucu v37 kategori pini; listedeki (önerilerde gizli) bir yer arandıysa da çizilir (seçili pin görünsün).
      const a = aramaSonucu;
      const aramaListede = !!a && (havuzIdleri.has(a.place_id) || v24Listede(a.place_id));
      // #1065 KK1: listedeki yerin pini `listedekiler`den aynı kimlikle gelir (pinli il satırının ikizi o:{il satırı}, düzende
      // olmayan m:, düzendeki o:); arama pini o kimlikle çizilir, `HaritaListe` aynı kimliği ikinci kez çizmez (sekme o yeri
      // süzse de aranan yer görünür). Önerilerde görünen yerin kendi pini var: düzende ve (listede değil ya da gün bağlamında).
      const ikizIl = a ? ikizPinleri.get(a.place_id) : undefined;
      const kendiPiniVar = !!a && (ikizIl ? gunBaglamiVar : duzenIdleri.has(a.place_id) && (!aramaListede || gunBaglamiVar));
      const aramaId = a ? pinKimligi(a.place_id) : '';
      const aramaPini = a && !kendiPiniVar ? [aramaListede ? listedekiPin(aramaId, { lat: a.lat, lng: a.lng }, a.ad, a.primary_type) : (() => {
        const g = kategoriGorunumu(null, a.primary_type);
        return v37KategoriPini({ id: aramaId, konum: { lat: a.lat, lng: a.lng }, ad: a.ad, renk: g.renk, glif: g.glif, erisim: v37ErisimMetni(a.ad, false) });
      })()] : [];
      // #1065 KK1: gün bağlamında düzende olmayan listedeki yerlerin tikli pini artık `listedekiler`den (her bağlamda).
      return [...konaklamalar.filter(konumVar).map((k) => otelPini(`otel:${k.id}`, { lat: k.lat, lng: k.lng }, bicim)), ...aramaPini];
    },
    [konaklamalar, aramaSonucu, havuzIdleri, v24Listede, gunBaglamiVar, ikizPinleri, duzenIdleri, pinKimligi],
  );
  const v24BolgeYaz = useCallback((b: HaritaBolgesi) => {
    kesfetDurumunuAl(seyahat.id).bolge = b;
  }, [seyahat.id]);
  const ilYeriBul = (id: string) => ilListesi?.find((y) => y.place_id === id);
  const mekanOf = (y: HaritaListeYeri) => {
    const il = ilYeriBul(y.place_id);
    return il ? ilYeriMekani(il, null) : null;
  };
  // KK10: satırın Google önerisi (eldeki hafif veri; ad, tip, konum).
  const oneriBul = (id: string) => (rehberAcik ? rehberYerleri : oneriListesi).find((y) => y.place_id === id);
  const ekPinBas = (pinId: string) => {
    if (pinId.startsWith('otel:')) return;
    setSecim({ place_id: pinId.slice(2), kaynak: pinId.startsWith('m:') ? 'liste' : 'arama' });
  };
  // #1065 KK1: seçili yerin pini `listedekiler`deki kimliğiyle (pinli il satırının ikizi o:{il satırı}, düzende olmayan listedeki m:).
  const seciliPin = secim ? pinKimligi(secim.place_id) : null;
  // KK10: Keşfet'in hızlı çipleri v24 sekmesi olarak (il listesi gelirken yok): Hepsi (= Tümü, il listesindeki gibi ilk) ·
  // Turistik · Yemek · Kafe · Park · Alışveriş · Rehberden (yayınlı rehberle eşleşen şehirde; #142 KK4).
  const sekmeSec = (id: string) => {
    // #850 KK1: hata varken seçili sekmeye yeniden dokunmak düşen isteği yeniden dener (görsel değişmez).
    if (id === 'rehber') {
      if (rehberAcik && rehber.hata) rehber.yenidenDene();
      return setRehberSekmesi(true);
    }
    if (!rehberAcik && yakin.hata && !yakin.sinir && hizliCipSecili(filtre, id as HizliCip)) yakin.yenidenDene();
    // #332 KK2: merkez alınamadıysa her sekme aynı merkezi bekler; dokunuş düşen şehir konumu isteğini yeniden dener.
    // #897 KK1: son denemeden sonraki 30 sn içindeki dokunuş istek atmaz (hata kalır; her deneme 1 Pro Details).
    if (merkezHatasi) merkezDurumu.yenidenDene();
    setRehberSekmesi(false);
    setFiltre(oneriSekmesiSec(filtre, id as HizliCip));
  };
  // #997 KK1: HaritaListe'ye giden olay işleyicilerinin son hali (dokunuşta okunur): prop'lar her çizimde yeni işlev taşımasın.
  const isleyiciler = useRef({ sekmeSec, listeyeEkle, cekmecedenCikar });
  // #1018 KK-ek1: boyamadan önce yenilenir; bir çocuk effect'i (aynı commit'te) bayat işleyici çağırmaz.
  useLayoutEffect(() => {
    isleyiciler.current = { sekmeSec, listeyeEkle, cekmecedenCikar };
  });
  const rehberSekmesiVar = !!rehberSehir;
  const seciliSekme = rehberAcik ? 'rehber' : (HIZLI_CIPLER.find((c) => hizliCipSecili(filtre, c)) ?? '');
  const sekmesiz = !!ilListesi || ilBekliyor;
  // #997 KK1: sekmeler yalnız sekme listesi ya da seçili sekme değişince yeni nesne (alt sayfa başlığı memo'lu).
  const oneriSekmeleri = useMemo(
    () =>
      sekmesiz
        ? null
        : {
            ogeler: [
              ...SEKME_SIRASI.map((c) => ({ id: c, baslik: c === 'tumu' ? t('ilOneri.hepsi') : hizliCipAdi(c) })),
              ...(rehberSekmesiVar ? [{ id: 'rehber', baslik: t('sihirbaz.onerilenler.cip.rehber') }] : []),
            ],
            secili: seciliSekme,
            onSec: (id: string) => isleyiciler.current.sekmeSec(id),
          },
    [sekmesiz, rehberSekmesiVar, seciliSekme],
  );
  // #997 KK1: satır / kart ekleme durumu — yalnız girdileri (liste, gün, meşgul, hata) değişince yeni işlev.
  const ekleDurumu = useCallback(
    (id: string, ad: string) => {
      // #902 KK4: il satırı listedeki ikizinin durumunu gösterir.
      const gercek = ilGercek(id);
      const m = havuz.find((x) => x.place_id === gercek);
      const bekliyor = gorunenBekleyen.has(gercek);
      // #579 KK3 · #736 KK1: gün bağlamında + "Bugüne ekle" / "Cuma'ya ekle"; listede olup seçili günde olmayan yerin ✓'i
      // "{ad}, listende. {n}. güne eklemek için dokun." (eski çekmece satırıyla aynı metinler). #850 KK3: seçili günde zaten
      // olan yerin ✓'ine dokunmak bir şey yapmaz (`cekmecedenCikar`); "çıkarmak için dokun" yerine "{ad}, listende ve {n}. günde."
      // #915 KK1: ad + 30 m ile bağlı (kesin olmayan) ikiz buradan çıkarılmaz; ✓ "çıkarmak için dokun" okunmaz.
      const ikiz = ilIkizleri.get(id);
      const adIkizi = !!m && !!ikiz && !ikiz.kesin;
      const etiket = !m
        ? gunBaglami
          ? gunEkleEtiketi(gunBaglami, bugunSirasi)
          : null
        : !bekliyor && gunNo !== null && guneEklenir.has(gercek)
          ? t('ilOneri.listendeGuneEkle', { ad, n: gunNo })
          : !bekliyor && gunNo !== null && seciliGunde(m)
            ? t('ilOneri.listendeGunde', { ad, n: gunNo })
            : null;
      // #902 KK2–KK3: çözülürken çark; ekleme düştüyse satırda kısa hata ve "Tekrar dene". #1360 KK2: düşen eylemle.
      const h = m ? null : (satirHatalari.get(id) ?? null);
      return {
        mesgul: cekmeceMesgul === gercek || cozuluyor.has(id) || (!!m && (geciciMi(m) || atanan === gercek)),
        bekliyor,
        etiket: adIkizi ? t('ilOneri.ikizListende', { ad }) : etiket,
        hata: h?.metin ?? null,
        hataEylemi: h?.eylem,
        // #915 KK2: "Bu yer bulunamadı." satırında "Tekrar dene" yok. KK1: ikizin ✓'ine dokununca bilgi metni.
        tekrarsiz: !!h?.kalici,
        cikarilamaz: adIkizi,
        // #874 KK2: seçili günde zaten olan yerin ✓'i bir şey yapmaz; ekran okuyucuda devre dışı (metin `listendeGunde` kalır).
        pasif: !!m && !adIkizi && !bekliyor && gunNo !== null && !guneEklenir.has(gercek) && seciliGunde(m),
        // #1376 KK3: gün bağlamında bilgi güne eklemeyi söyler.
        bilgi: adIkizi && ikizBilgisi?.id === id ? t(gunBaglami ? 'kesfet.v24.ikizBilgiGun' : 'kesfet.v24.ikizBilgi') : null,
        bilgiOlayi: ikizBilgisi?.id === id ? ikizBilgisi.n : undefined,
      };
    },
    [ilIkizleri, ikizBilgisi, ilGercek, havuz, gorunenBekleyen, gunBaglami, bugunSirasi, gunNo, guneEklenir, seciliGunde, cekmeceMesgul, cozuluyor, atanan, satirHatalari],
  );
  // #909: haritadaki Google yerine dokunup ekleme. "+ Ekle" bugünkü ekleme yolu (gün bağlamı, #903 "Hangi güne koyalım?",
  // hata kutusu) ve `yer_eklendi` olayında kaynak `harita` (KK7); "✓ Eklendi" satırın ✓'i gibi; "Ayrıntı" mekan paneli.
  // #997 KK1: sabit nesne — yalnız meşgul durumu ya da il ikizleri değişince yenilenir; eylemler son işleyiciyi çağırır.
  const haritadan = useMemo(
    () => ({
      onEkle: (y: TamYer) =>
        void isleyiciler.current.listeyeEkle({ place_id: y.place_id, ad: y.ad, primary_type: y.primary_type, lat: y.lat, lng: y.lng }, 'harita'),
      onCikar: (y: TamYer) => void isleyiciler.current.cekmecedenCikar(y.place_id),
      onAc: (y: TamYer) => {
        setAcilanYer(tamdanHafif(y));
        setSecim({ place_id: y.place_id, kaynak: 'harita' });
      },
      mesgul: (id: string) => {
        const m = havuz.find((x) => x.place_id === id);
        return cekmeceMesgul === id || (!!m && (geciciMi(m) || atanan === id));
      },
      onHata: setHata,
      // KK4: il satırının ikizi (gerçek kimliği listede) il satırıyla (o:) eşlenir (#964: gün daireleri haritada yok).
      pinBul: (id: string) => {
        for (const [il, v] of ilIkizleri) if (v.gercek === id) return `o:${il}`;
        return null;
      },
    }),
    [havuz, cekmeceMesgul, atanan, ilIkizleri, setAcilanYer, setSecim, setHata],
  );
  // #850 KK1: öneri hatası ya da "Bağlantı yok" ile liste boşken bağlantı dönünce açık sekmenin düşen isteği kendiliğinden
  // yeniden gider (yalnız düşenler; başarılı çipler ve sunucu önbelleği yeniden istek doğurmaz).
  // Günlük Places sınırı dolduysa yeniden denenmez (istek yine düşer).
  const oneriHatasi = rehberAcik ? rehber.hata : (yakin.hata && !yakin.sinir) || merkezHatasi;
  const oneriBos = !ilListesi && !ilBekliyor && oneriDuzen.length === 0;
  const oncekiCevrimdisi = useRef(cevrimdisi);
  useEffect(() => {
    const dondu = oncekiCevrimdisi.current && !cevrimdisi;
    oncekiCevrimdisi.current = cevrimdisi;
    if (!dondu || !oneriBos || !oneriHatasi) return;
    if (rehberAcik) rehber.yenidenDene();
    // #897 KK1: bağlantı dönüşü 30 sn beklemesine takılmaz.
    else if (merkezHatasi) merkezDurumu.yenidenDene({ baglanti: true });
    else yakin.yenidenDene();
    // Yalnız bağlantı dönüşünde (cevrimdisi true → false); diğer değerler o anki hal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cevrimdisi]);
  // KK10: liste boşken neden boş olduğu (hata / çevrimdışı / günlük sınır); yoksa HaritaListe'nin "Bu alanda yer yok".
  const oneriBosMetni = ilListesi
    ? null
    : cevrimdisi
      ? t('geziSayfasi.cevrimdisi.baglantiYok')
      : rehberAcik
        ? rehber.hata
          ? t('kesfet.oneriHata')
          : null
        : yakin.sinir
          ? t('yerler.gunlukSinir')
          : yakin.hata || merkezHatasi
            ? t('kesfet.oneriHata')
            : // #897 KK2: merkez boş ve şehir kimliği yok (beklenen ya da düşen istek yok): "Bu alanda yer yok" değil, #883'ün metni.
              merkezSuruyor && !merkezDurumu.yukleniyor
              ? t('sihirbaz.onerilenler.konumYok')
              : null;
  return (
    <View style={s.v24Ekran}>
      <HaritaListe
        // İl listesi gelince düzen yeniden kurulur (açılış "Tüm {il}"; KK10'da "Bu alanda").
        key={ilListesi ? 'il' : 'oneri'}
        testID="harita-liste"
        ipucuAnahtari={ilListesi ? 'kesfetIlListesi' : 'kesfetOneriler'}
        ust={(u) =>
          ilListesi ? (
            // #1285 KK8 (kanvas `Harita_v40_Genel`): üstte 12 kenar payı, öğeler arası 10; 50 pt beyaz arama kutusu (köşe 25, gölge
            // 0 1 4 rgba(60,64,67,.35), sol 16 sağ 8, aralık 10), sağında bölge seçici hapı; altında ikonlu kategori çipleri.
            <View style={[s.v40Ust, { paddingTop: kenar.top + 6 }]}>
              <View style={s.v40Arama}>
                {aramaIcerigi(u.aramaMetni)}
                {u.bolgeHapi}
              </View>
              {u.cipler}
              {gunBaglami ? <View style={s.v24Gun}>{gunHapiRenkli}{gunHapiBeyaz}</View> : null}
            </View>
          ) : (
            <View style={[s.v24Ust, { paddingTop: kenar.top + 6 }]}>
              {/* #920 KK1 (kanvas `Harita_v33_Buyuk`): haritanın üstünde yüzen 48 pt beyaz arama (köşe 24, gölge 0 2 8 %16, 19 pt
                  büyüteç, 15 px ipucu). #964 KK3: kanvastaki süzgeç dairesinin tek işlevi "Yalnız listemdekiler"di (Listendekiler
                  çekmecesi kalktı); işlevsiz düğme çizilmez — kanvastan sapma, Ürün kararı bekliyor. */}
              <View style={s.v24AramaSatir}>
                <View style={s.v24Arama}>{aramaIcerigi()}</View>
              </View>
              {gunBaglami ? <View style={s.v24Gun}>{gunHapiRenkli}{gunHapiBeyaz}</View> : null}
            </View>
          )
        }
        yerler={ilListesi ? ilDuzen : oneriDuzen}
        kategoriler={ilListesi ? ilKategorileri : null}
        sekmeler={oneriSekmeleri}
        kategori={ilListesi ? ilSekmesi : null}
        onKategori={setIlSekme}
        ilAdi={ilListesi ? ilAdi : null}
        yukleniyor={!ilListesi && (ilBekliyor || (rehberAcik ? rehber.yukleniyor : yakin.yukleniyor || merkezBekliyor))}
        bosMetni={oneriBosMetni}
        otel={otelKonumu}
        merkez={merkezKonumu}
        ilkMerkez={ilkMerkez}
        ilkZoom={ilkZoom}
        ilkBolge={baslangicBolge}
        onBolgeDegisti={v24BolgeYaz}
        listede={v24Listede}
        // #598 · #964: gün bağlamında (Plan'dan "N. güne ekle" / gezi günü "Bugüne ekle") listedeki yerler o güne eklenebilsin diye
        // önerilerde kalır; değilse listedekiler gizli.
        listedeGorunur={gunBaglami ? HEPSI_GORUNUR : undefined}
        listeBos={havuz.length === 0}
        // #964 KK4: liste kaydı (ve il satırlarının ikiz eşlemesi için adlar) gelmeden "listede değil" sayılmaz.
        listeHazir={mekanlar.data !== undefined && (!ilListesi || tumHavuz.length === 0 || havuzAdlari.data !== undefined || havuzAdlari.isError)}
        ekleDurumu={ekleDurumu}
        duyuru={acilan ? t('kesfet.v24.satirAciliyor') : null}
        // #1366 KK2: duyuru satıra bağlı — bir satır çözülürken başka satır açılırsa ikinci "Açılıyor" da okunur.
        duyuruOlayi={acilan}
        onDegistir={(y) => {
          // #401 KK6 · #902 KK2: il satırında + listeye ekler (gerekirse önce kimlik/konum çözülür), ✓ listedeki kaydı
          // Keşfet'in çıkarmasıyla çıkarır. KK4: yalnız birebir ya da oturumda çözülen kimlikte; ad eşleşmesiyle bağlı ikiz
          // "Eklendi" görünür ama buradan çıkarılmaz (Listem'den çıkarılır), ikinci kez de eklenmez.
          if (ilListesi) {
            ikizBilgisiniKaldir(y.place_id);
            if (havuzIdleri.has(y.place_id)) return void cekmecedenCikar(y.place_id);
            const ikiz = ilIkizleri.get(y.place_id);
            if (ikiz && havuzIdleri.has(ikiz.gercek)) {
              if (ikiz.kesin) return void cekmecedenCikar(ikiz.gercek);
              // #915 KK1: dokunuş sessiz kalmaz; satırın altında "Listende. Çıkarmak için Listem'e git." #1376 KK1: her
              // dokunuşta yeniden duyurulur.
              return void setIkizBilgisi((o) => ({ id: y.place_id, n: (o?.n ?? 0) + 1 }));
            }
            const il = ilYeriBul(y.place_id);
            if (il) void ilSatiriniEkle(il);
            return;
          }
          // KK10: + listeye ekler (kaynak öneri ya da rehber, gün bağlamı dahil), ✓ çıkarır (Geri al bandı). #902 KK3: hata satırda.
          if (havuzIdleri.has(y.place_id)) return void cekmecedenCikar(y.place_id);
          const h = oneriBul(y.place_id);
          if (h) void listeyeEkle(h, rehberAcik ? 'rehber' : 'oneri', y.place_id);
        }}
        // #1385 KK2: satırın gövdesine dokunup kart açmak da başka satırın "Listende…" bilgisini kaldırır (ad, + Ekle, ✓ gibi).
        onSatirBas={(y) => ikizBilgisiniKaldir(y.place_id)}
        onAc={(y) => {
          if (ilListesi) {
            ikizBilgisiniKaldir(y.place_id);
            const m = mekanOf(y);
            if (!m) {
              // #1151 KK2: konumu boş satırda önce konum çözülür (yukarıda `ilPaneliniAc`).
              const il = ilYeriBul(y.place_id);
              if (il) void ilPaneliniAc(il);
              return;
            }
            setAcilanYer(mekanHafifi(m));
            setSecim({ place_id: m.place_id, kaynak: 'rehber' });
            return;
          }
          const h = oneriBul(y.place_id);
          if (h) setAcilanYer(h);
          setSecim({ place_id: y.place_id, kaynak: rehberAcik ? 'rehber' : 'oneri' });
        }}
        ekPinler={v24EkPinler}
        onGrubaSor={grubaSor}
        // #1065 KK1: listedeki yerler haritada turuncu tikli (sihirbazla aynı kural).
        listedekiler={listedekiler}
        onEkPinBas={ekPinBas}
        // #964 KK4: sekmeden çıkınca yeni oturum — bu ekranda eklenenler de önerilerden düşer.
        oturum={eklemeOturumu}
        tz={seyahat.tz}
        geriRef={haritaGeri}
        // #948 KK1: arkadaki sekmede başka ekranın klavyesi kartı kapatmasın.
        ekranOdakta={ekranOdakta}
        // #909: haritadan ekle (yukarıdaki `haritadan`).
        haritadan={haritadan}
        odak={odak}
        sigdir={sigdirme}
        seciliPinId={seciliPin}
      />
      {aramaAcik ? (
        <View style={[s.v24Sonuclar, { top: kenar.top + 6 + 48 + 8 }]} pointerEvents="box-none">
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
        <View testID="harita-hata" style={[s.v24Sonuclar, { top: kenar.top + 6 + 48 + 8 }]} pointerEvents="none">
          {hataKutulari}
        </View>
      ) : null}
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        {ustKatmanIcerigi}
      </View>
    </View>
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
function secimKaynagi(k: 'oneri' | 'arama' | 'liste' | 'pin' | 'rehber' | 'harita'): EklemeKaynagi {
  return k === 'liste' ? 'oneri' : k;
}

const s = StyleSheet.create({
  // #920 KK1 (kanvas `Harita_v33_Buyuk`): tam ekran harita; üstte 16 kenar, haritanın üstünde yüzen 48 pt beyaz arama + 48 pt
  // beyaz süzgeç (gölge 0 2 8 rgba(14,20,48,.16)), aralık 10.
  v24Ekran: { flex: 1, backgroundColor: renk.zemin },
  v24Ust: { paddingHorizontal: 16 },
  v24AramaSatir: { flexDirection: 'row', gap: 10 },
  v24Arama: { flex: 1, height: 48, borderRadius: 24, backgroundColor: renk.zemin, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, shadowColor: renk.metin, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.16, shadowRadius: 8, elevation: 4 },
  v24Gun: { alignItems: 'flex-start' },
  v40Ust: { paddingHorizontal: 12, gap: 10 },
  v40Arama: { height: ustAlanV40.aramaYukseklik, borderRadius: 25, backgroundColor: ustAlanV40.zemin, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 16, paddingRight: 8, shadowColor: haritaV40.golge, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.35, shadowRadius: 4, elevation: 4 },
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
  golge: {
    shadowColor: renk.metin,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 4,
  },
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
