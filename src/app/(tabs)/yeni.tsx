import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, BackHandler, Linking, Platform, StyleSheet, Text, View } from 'react-native';

import { KimlerleSatiri } from '@/components/geziKur/BunuSecCekmecesi';
import { GeziKurEkrani, type KendiRotaGirisi } from '@/components/geziKur/GeziKurEkrani';
import { AdimIlgi, AdimOtel, AdimTempo, SoruDugmesi, tempoOzeti } from '@/components/geziKur/KurSorulari';
import { IlTanitimKapisi } from '@/components/geziKur/IlTanitimSayfasi';
import { HaritaOnYukleme } from '@/components/harita/haritaOnYukleme';
import { MekanPaneli } from '@/components/mekan/MekanPaneli';
import { AdimKabugu } from '@/components/sihirbaz/AdimKabugu';
import { AdimNereye } from '@/components/sihirbaz/AdimNereye';
import { AdimNeZaman } from '@/components/sihirbaz/AdimNeZaman';
import { AdimOnerilenler } from '@/components/sihirbaz/AdimOnerilenler';
import { AdimTripmateOnerileri, SecimCubugu, TripmateRozeti } from '@/components/sihirbaz/AdimTripmateOnerileri';
import { PlanCubugu } from '@/components/sihirbaz/PlanCubugu';
import { SehirDegisimSayfasi } from '@/components/sihirbaz/SehirDegisimSayfasi';
import { Buton } from '@/components/ui/Buton';
import { davetHataMetni, useDavetGonder } from '@/features/davet/uygulamaIci';
import { gecisOynadi, girisGecisi } from '@/features/geziKur/gecis';
import { useKimlerle } from '@/features/geziKur/kimlerle';
import { degistir, gorunenUs, ilgiYeriIlYeri, mutlakaYerleri, ornekGun, otelEtiketleri, useIlgiAlanlari, useKurTercihleriKaydet, useOnerilenUsler, varsayilanTercihler, type KurTercihleri } from '@/features/geziKur/kurTercihleri';
import { useDuraklar, useGunler } from '@/features/gunler/sorgular';
import { ilEslesmesi, ilYeriEklemeMekani, useIlYerleri } from '@/features/icerik/ilOnerileri';
import { ILLER } from '@/features/icerik/ilTablosu';
import { icerikPlaceId, olayYaz, sehirEslestir, useSehirler, useYerlerIle } from '@/features/icerik/sorgular';
import { useYerleriEkle } from '@/features/icerik/yerEkle';
import { useMekanEkle, useMekanGuncelle, useMekanlar, useMekanSil } from '@/features/mekanlar/sorgular';
import { useProfil, useProfilGuncelle } from '@/features/profil/sorgular';
import { useSeyahat, useSeyahatAdiKaydet, useSeyahatOlustur } from '@/features/seyahatler/sorgular';
import { seyahatiKopyala, useIcerikSehirSecimi, useTekrarKaynagi, yeniGirisNo } from '@/features/sihirbaz/girisler';
import type { OnerilenMekan } from '@/features/sihirbaz/onerilenler';
import { gunDolulugu, secimOzeti } from '@/features/sihirbaz/planKur';
import { planiHesapla, usePlaniUygula, usePlanOnizlemeOnceligi } from '@/features/sihirbaz/planUygula';
import { ADIMLAR, oncekiAdim, seyahatAdiOner, sonrakiAdim, TARIH_EN_COK_GUN, TM_ADIMLARI, type Adim, type Aralik } from '@/features/sihirbaz/sihirbaz';
import { gunSayisiSinirla, secimGunSayisi, sehirDegisti, tarihDegisti, tarihSecimi, tarihsizGunleriKur, TARIHSIZ_VARSAYILAN, useTaslakSehri, useTaslakTarihi } from '@/features/sihirbaz/taslak';
import type { HafifYer } from '@/features/yerler/api';
import { etiketIlAdi } from '@/features/yerler/haritaV24';
import { t } from '@/i18n';
import { bulunmaEkli } from '@/lib/ek';
import type { Mekan, SehirSecimi } from '@/lib/tipler';
import { renk, yazi } from '@/theme';

/** Ekranın giriş parametreleri. */
type YeniGirisi = {
  tekrar?: string;
  sehir?: string;
  yerler?: string;
  n?: string;
  metin?: string;
  /** #578 Profil v12: ilin plakası (bilgi; şehir `sehir` ya da `metin` ile gelir). */
  il?: string;
  /** #578 Profil v12 → #574 KK-ek1: yol arkadaşı olarak seçili gelecek kişi. */
  arkadas?: string;
  /** #574: "Kendi rotanı kur" sihirbazı şehir dolu, 2. adımdan açar. */
  adim?: string;
  /** #870 KK1: ana sayfa kutusundan geliş (`arama` hareketli, `dogrudan` hareketi azalt); `y` kutunun pencere içindeki üstü. */
  gecis?: string;
  y?: string;
  /** #901 KK3: ana sayfa kutusunun soldan yeri ve genişliği. */
  x?: string;
  g?: string;
};

/** Sihirbazın girişi: URL parametreleri ya da #1058 Nereye listesinde Google'da çözülmüş şehir (`secim`, tarih adımından). */
type SihirbazGirisi = YeniGirisi & {
  secim?: SehirSecimi;
  /** #1573: il tanıtımında "Planımı Tripmate hazırlasın" (ilin slug'ı) → 4 soru (ilgi alanları, tempo, Ne zaman, otel). */
  tripmate?: string;
};

/**
 * #574 Gezi oluşturma v11 (KK1): "Yeni gezi oluştur" (ana sayfa), Gezilerim'deki "+" ve şehirle gelen giriş "Nasıl bir gezi?"
 * ekranını açar (`GeziKurEkrani`; şehir kutusu dolu, `arkadas` yol arkadaşı seçili). Eski sihirbazın girişi kalmadı: "Kendi
 * rotanı kur" onu rehberli şehir seçiliyse şehir dolu, 2. adımdan; değilse yazılan metin Nereye'de aranmış açar; 1. adımda geri
 * bu ekrana döner. Sihirbaza doğrudan giden girişler: `tekrar` (Tekrar kur), `sehir` + `yerler` (Kaydettiklerim) ve Profil'in
 * rehberli olmayan ili (`metin` + `il`, KK-ek2: Nereye'de aranmış; `arkadas` sihirbazda da yol arkadaşı seçili gelir, KK-ek1).
 * #768 KK4: `metin` URL parametresi yalnız Profil'in bu yolundan gelir (ana sayfa metin araması kalktı); il her zaman yanındadır.
 */
export default function YeniEkrani() {
  const giris = useLocalSearchParams<YeniGirisi>();
  const anahtar = [giris.tekrar, giris.sehir, giris.yerler, giris.metin, giris.il, giris.arkadas, giris.n].map((x) => x ?? '').join('|');
  const [uygulanan, setUygulanan] = useState(anahtar);
  // #896 KK3: geçiş kararı her giriş için bir kez verilir; aynı girişle yeniden kurulan Kur'da kutu yeniden kaymaz.
  const [gecisKaydi, setGecisKaydi] = useState(() => ({ anahtar, gecis: girisGecisi(giris.n, giris.gecis, giris.y, giris.x, giris.g) }));
  const [kendi, setKendi] = useState<SihirbazGirisi | null>(null);
  // #1572 KK1–KK3: il seçilince "Ne zaman"dan önce ilin tanıtımı; veri yoksa sayfa atlanır (bugünkü akış).
  const [tanitim, setTanitim] = useState<{ il: string; g: KendiRotaGirisi; arkadas?: string } | null>(null);
  const sehirler = useSehirler();
  useEffect(() => gecisOynadi(giris.n), [giris.n]);
  // Yeni parametreyle gelindiyse (sekme açık kalır) "Kendi rotanı kur"dan açılan sihirbaz kapanır.
  if (uygulanan !== anahtar) {
    setUygulanan(anahtar);
    setGecisKaydi({ anahtar, gecis: girisGecisi(giris.n, giris.gecis, giris.y, giris.x, giris.g) });
    setKendi(null);
    setTanitim(null);
  }
  // KK-ek2: Profil'den rehberli olmayan il (`metin` + `il`) Nereye'de aranmış gelir. `metin`in başka URL kaynağı yok (#768 KK4).
  if (giris.tekrar || giris.yerler || (giris.metin && giris.il)) return <Sihirbaz giris={giris} />;
  const tanitimIli = (g: KendiRotaGirisi): string | null => {
    if (!g) return null;
    if ('sehirId' in g) {
      const slug = sehirler.data?.find((x) => x.id === g.sehirId)?.slug;
      return slug && ILLER[slug] ? slug : null;
    }
    return 'secim' in g ? (g.il ?? null) : null;
  };
  const kendiRota = (g: KendiRotaGirisi, arkadas?: string) => {
    const il = tanitimIli(g);
    if (il) return setTanitim({ il, g, arkadas });
    sihirbaziAc(g, arkadas);
  };
  const sihirbaziAc = (g: KendiRotaGirisi, arkadas?: string, tripmate?: string) => {
    const ek = { ...(arkadas ? { arkadas } : {}), ...(tripmate ? { tripmate } : {}) };
    if (g === null) return setKendi(ek);
    if ('sehirId' in g) return setKendi({ sehir: g.sehirId, adim: 'nezaman', n: yeniGirisNo(), ...ek });
    // #1058 KK2: Nereye listesinde seçilen şehir (rehberli değil) → doğrudan tarih adımı.
    if ('secim' in g) return setKendi({ secim: g.secim, adim: 'nezaman', n: yeniGirisNo(), ...ek });
    setKendi({ metin: g.metin, n: yeniGirisNo(), ...ek });
  };
  // Sihirbaz açıkken "Nasıl bir gezi?" gizli ama kurulu kalır: 1. adımdan geri dönünce yazılan şehir ve süzgeçler yerinde.
  // Tanıtımdan iki yol: "Kendim" → Ne zaman → öneriler (P1); "Tripmate hazırlasın" → 4 soru (#1573 P3), ilk sorudan geri tanıtıma.
  const tanitimdanDevam = (tripmate: boolean) => {
    if (!tanitim) return;
    // Tanıtım kalır (sihirbazın altında, gizli): Ne zaman'dan geri tanıtıma döner. Atlanan tanıtım (veri yok) kalmaz: geri Nereye'ye.
    sihirbaziAc(tanitim.g, tanitim.arkadas, tripmate ? tanitim.il : undefined);
  };
  const tanitimAtlandi = () => {
    if (!tanitim) return;
    setTanitim(null);
    sihirbaziAc(tanitim.g, tanitim.arkadas);
  };
  return (
    <>
      <View style={{ flex: 1, display: kendi || tanitim ? 'none' : 'flex' }}>
        <GeziKurEkrani key={anahtar} sehirId={giris.sehir} ilkMetin={giris.metin} arkadas={giris.arkadas} gecis={gecisKaydi.anahtar === anahtar ? gecisKaydi.gecis : null} onKendiRota={kendiRota} />
      </View>
      {tanitim && !kendi ? <IlTanitimKapisi key={tanitim.il} il={tanitim.il} onGeri={() => setTanitim(null)} onTripmate={() => tanitimdanDevam(true)} onKendim={() => tanitimdanDevam(false)} onAtla={tanitimAtlandi} /> : null}
      {kendi ? <Sihirbaz giris={kendi} onCik={() => setKendi(null)} /> : null}
    </>
  );
}

/**
 * #98 → #139 (kanvas 4 · 5 · 7 · 8): seyahat kurma sihirbazı — 3 adım: Nereye → Ne zaman → Neleri görmek istersin, sonra
 * "Planı kur" (seçilenler yakınlığa göre günlere dağıtılır) ve Program'da "Planın hazır". Otel Program'a, davet Plan hazır'a
 * taşındı. Şehir + ad + tarih yerelde tutulur; 2. adımdan çıkınca (Devam) seyahat taslak olarak oluşturulur.
 * #581 KK3: şehir ve tarih kilitli değil; geri dönüp değiştirince Devam aynı taslağı günceller (`taslak.ts`). KK2: "Tarihim
 * belli değil" → "Kaç gün?" sayacı (varsayılan 2). KK4: Android geri tuşu bir önceki adıma döner. KK5: 3. adımda veri hatası
 * → "Tekrar dene". Hedef: 3 dakikada saatlik rota (olay `plan_kuruldu`).
 * #144 girişleri: `tekrar` (geçmiş seyahat → aynı şehir ve ad, 2. adımdan; seyahat oluşunca plan kopyalanır, Program açılır),
 * `sehir` + `yerler` (Kaydettiklerim → rehberli şehir seçili; seyahat oluşunca kaydedilen yerler listeye).
 */
export function Sihirbaz({ giris, onCik }: { giris: SihirbazGirisi; /** #574: 1. adımda geri "Nasıl bir gezi?"ye döner. */ onCik?: () => void }) {
  const [adim, setAdim] = useState<Adim>('nereye');
  const [sehir, setSehir] = useState<SehirSecimi | null>(null);
  const [ad, setAd] = useState<string | null>(null);
  const [aralik, setAralik] = useState<Aralik>(null);
  // #1571 KK2: "Henüz belli değil"e geçince seçilen tarihler saklanır; "Tarihim belli"ye dönünce geri gelir.
  const [saklananAralik, setSaklananAralik] = useState<Aralik>(null);
  // #581 KK2: "Tarihim belli değil" seçildiyse gün sayısı (null → tarihli).
  const [tarihsizGun, setTarihsizGun] = useState<number | null>(null);
  // #581 KK3b: şehir değişimi onayı bekleyen yer sayısı.
  const [sehirOnayi, setSehirOnayi] = useState<number | null>(null);
  // #581: seyahat kurulurken (oluştur + gün sayısı) Devam pasif kalır; çift dokunuş ikinci seyahat açmasın.
  const [kuruluyor, setKuruluyor] = useState(false);
  const kuruluyorRef = useRef(false);
  const [tripId, setTripId] = useState<string | null>(null);
  // #1573: "Tripmate hazırlasın" cevapları (yerelde; "Planımı hazırla"da seyahate yazılır). Geri dönüp ileri gelince aynı kalır.
  const [tercih, setTercih] = useState<KurTercihleri>(() => varsayilanTercihler(giris.tripmate ?? ''));
  // İlgi alanlarından listeye eklenecek yer çıkmadıysa bugünkü öneriler adımına geçilir (3 adımlı dizi).
  const [tmOneriye, setTmOneriye] = useState(false);
  const tmAkis = !!giris.tripmate && !tmOneriye;
  const dizi = tmAkis ? TM_ADIMLARI : ADIMLAR;
  const ilgiAlanlari = useIlgiAlanlari(giris.tripmate);
  // #1573 KK3: ilin önerdiği üsler; kullanıcı üs seçmediyse ilki seçili görünür ve öyle kaydedilir (kanvas `Kur_v52_Soru3`).
  const onerilenUsler = useOnerilenUsler(giris.tripmate);
  const [usSecildi, setUsSecildi] = useState(false);
  const us = gorunenUs(tercih.us, usSecildi, onerilenUsler.data ?? []);
  const tercihKaydet = useKurTercihleriKaydet();
  const [hazirlaniyor, setHazirlaniyor] = useState(false);
  const hazirlaRef = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!tripId) baslangicAni.current = Date.now();
    }, [tripId]),
  );
  const [hata, setHata] = useState<string | null>(null);
  // #574 KK6 · KK-ek1: "Kimlerle?" — çekmeceyle aynı yol: son gezilen arkadaşlar (en çok 3), Profil'den (`arkadas`) ya da
  // "Nasıl bir gezi?"den gelen kişi seçili; seyahat oluşunca seçilenlere #573 uygulama içi daveti gider.
  const kimlerle = useKimlerle(giris.arkadas);
  const davetGonder = useDavetGonder();
  // KK8: sihirbaz başlangıcı → plan yazılana kadar süre (ölçüm: < 3 dk). Seyahat henüz kurulmadıysa ekran her odağa
  // geldiğinde sıfırlanır (sekmeden çıkıp dönünce süre uzun ölçülmesin).
  const baslangicAni = useRef(0);

  const sehirler = useSehirler();
  // #144: dışarıdan giriş parametreleri bir kez uygulanır (sekme ekranı açık kalır; aynı parametreyle tekrar uygulanmaz).
  const tekrarKaynagi = useTekrarKaynagi(giris.tekrar, giris.n);
  const girisSehri = useIcerikSehirSecimi(giris.tekrar ? undefined : sehirler.data?.find((k) => k.id === giris.sehir));
  const girisYerIdleri = useMemo(() => (giris.tekrar ? [] : (giris.yerler?.split(',').filter(Boolean) ?? [])), [giris.tekrar, giris.yerler]);
  const girisYerleri = useYerlerIle(girisYerIdleri);
  const yerleriEkle = useYerleriEkle();
  // `n`: her dokunuşta yeni (aynı seyahat için ikinci "Tekrar kur" da uygulanır).
  // `metin`: Profil'in rehberli olmayan ili ya da "Kendi rotanı kur"da yazılan metin → sihirbaz Nereye adımında arama kutusu o
  // metinle dolu açılır (#768 KK4: ana sayfa metin araması kalktı).
  const girisAnahtari = giris.tekrar
    ? `tekrar:${giris.tekrar}:${giris.n ?? ''}`
    : giris.sehir
      ? `sehir:${giris.sehir}:${giris.yerler ?? ''}:${giris.adim ?? ''}:${giris.n ?? ''}`
      : giris.secim
        ? `secim:${giris.secim.place_id}:${giris.n ?? ''}`
        : giris.metin
          ? `metin:${giris.metin}:${giris.n ?? ''}`
          : null;
  const [ilkSorgu, setIlkSorgu] = useState<{ metin: string; anahtar: string } | null>(null);
  const [uygulananGiris, setUygulananGiris] = useState<string | null>(null);
  /** Uygulanan giriş: kopyalanacak seyahat ya da listeye eklenecek kaydedilen yerler (yalnız şehir değişmediyse). */
  const [girisPlani, setGirisPlani] = useState<{ tur: 'tekrar'; kaynak: string; sehirId: string } | { tur: 'yerler'; sehirId: string } | null>(null);
  const olustur = useSeyahatOlustur();
  const adKaydet = useSeyahatAdiKaydet(tripId ?? '');
  const seyahat = useSeyahat(tripId ?? undefined);
  const gunler = useGunler(tripId ?? undefined);
  const duraklar = useDuraklar(tripId ?? undefined);
  const mekanlar = useMekanlar(tripId ?? undefined);
  const planUygula = usePlaniUygula(tripId ?? '');
  // #121 KK3: 5. adımda karta dokunma → mekan paneli (#80); "Listeye ekle / Listeden çıkar" panelden de olur.
  const [panel, setPanel] = useState<OnerilenMekan | null>(null);
  // #848 inceleme: il listesi olmayan yerde öneriler alınamadı (hata ya da günlük sınır) — alt çubukta "Haritaya geç" (main'deki çubuk).
  const [oneriHatasi, setOneriHatasi] = useState(false);
  const [sureAyari, setSureAyari] = useState<Record<string, number>>({});
  const ekle = useMekanEkle(tripId ?? '');
  const sil = useMekanSil(tripId ?? '');
  const guncelle = useMekanGuncelle(tripId ?? '');

  // 0.3 yönlendirme ekranı kalktı (#98): ilk açılış sihirbaza gelir, damga burada yazılır (bir daha yönlendirilmez).
  const profil = useProfil();
  const profilGuncelle = useProfilGuncelle();
  useEffect(() => {
    if (profil.data && !profil.data.onboarding_done_at && !profilGuncelle.isPending) {
      profilGuncelle.mutate({ onboarding_done_at: new Date().toISOString() });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profil.data?.onboarding_done_at]);

  if (girisAnahtari && girisAnahtari !== uygulananGiris) {
    const hazir = giris.tekrar ? tekrarKaynagi.data : giris.sehir ? girisSehri.data : (giris.secim ?? giris.metin);
    if (hazir) {
      setUygulananGiris(girisAnahtari);
      setTripId(null);
      setAralik(null);
      setTarihsizGun(null);
      setHata(null);
      kimlerle.sifirla(giris.arkadas);
      setTercih(varsayilanTercihler(giris.tripmate ?? ''));
      setUsSecildi(false);
      setTmOneriye(false);
      if (tekrarKaynagi.data && giris.tekrar) {
        setSehir(tekrarKaynagi.data.sehir);
        setAd(tekrarKaynagi.data.ad);
        setGirisPlani({ tur: 'tekrar', kaynak: tekrarKaynagi.data.id, sehirId: tekrarKaynagi.data.sehir.place_id });
        setAdim('nezaman');
      } else if (giris.sehir && girisSehri.data) {
        setSehir(girisSehri.data);
        setAd(null);
        setGirisPlani({ tur: 'yerler', sehirId: girisSehri.data.place_id });
        // #574 KK1: "Kendi rotanı kur" şehir dolu, 2. adımdan açar. #1573: "Tripmate hazırlasın" ilk sorudan.
        setAdim(giris.tripmate ? 'ilgi' : giris.adim === 'nezaman' ? 'nezaman' : 'nereye');
      } else if (giris.secim) {
        // #1058 KK2: Nereye listesinde seçilen şehir; sihirbaz tarih adımından açılır (1. adımda şehir seçili, ✕ ile değişir).
        setSehir(giris.secim);
        setAd(null);
        setGirisPlani(null);
        setAdim(giris.tripmate ? 'ilgi' : 'nezaman');
      } else if (giris.metin) {
        setSehir(null);
        setAd(null);
        setGirisPlani(null);
        setIlkSorgu({ metin: giris.metin, anahtar: girisAnahtari });
        setAdim('nereye');
      }
    }
  }

  const onerilenAd = seyahatAdiOner(sehir ? [sehir.ad] : []);
  const rehberSehir = sehirEslestir(sehirler.data, sehir);
  // #401 KK5: ilin yayında listesi varsa 3. adım ondan dolar (seyahat açılınca önceden istenir; 2. adımda hazır olur).
  const ilEs = tripId ? ilEslesmesi(rehberSehir, sehir?.ad ?? seyahat.data?.city_label) : null;
  const ilYerleri = useIlYerleri(ilEs);
  const taslakSehri = useTaslakSehri();
  const taslakTarihi = useTaslakTarihi();
  // Taslağın kayıtlı şehri (KK3b: Vazgeç'te şehir buna döner).
  const kayitliSehir: SehirSecimi | null =
    seyahat.data?.city_place_id && seyahat.data.lat != null && seyahat.data.lng != null
      ? {
          place_id: seyahat.data.city_place_id,
          ad: seyahat.data.city_label,
          ikincil: '',
          lat: seyahat.data.lat,
          lng: seyahat.data.lng,
          tz: seyahat.data.tz,
          country_code: seyahat.data.country_code,
        }
      : null;

  const kayitSuruyor = hazirlaniyor || kuruluyor || taslakTarihi.isPending || taslakSehri.isPending || adKaydet.isPending || planUygula.isPending;

  // #581 KK4: Android geri tuşu sihirbazda bir önceki adıma döner (1. adımda sistem davranışı).
  const haritaGeri = useRef<(() => boolean) | null>(null);
  // #948 KK1: sekme odakta mı (sekmeler arkada kurulu kalır, #79); harita-liste başka sekmenin klavyesine tepki vermesin.
  const [ekranOdakta, setEkranOdakta] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setEkranOdakta(true);
      return () => setEkranOdakta(false);
    }, []),
  );
  useFocusEffect(
    useCallback(() => {
      const abonelik = BackHandler.addEventListener('hardwareBackPress', () => {
        if (sehirOnayi !== null) {
          // Vazgeç ile aynı: şehir taslağın kayıtlı şehrine döner.
          setSehirOnayi(null);
          if (kayitliSehir) setSehir(kayitliSehir);
          return true;
        }
        // Kayıt sürerken geri yutulur: iş bitince kapanıştaki ileri() kişiyi yine öne atardı.
        if (kayitSuruyor) return true;
        if (panel) {
          setPanel(null);
          return true;
        }
        // #920 KK5: "Neleri görmek istersin?" adımında önce alt sayfa: yer kartı kapanır ya da sayfa kısaya iner. Tek dinleyici
        // (bu) sorar; dinleyici yeniden kaydolsa da (ör. panel kapanınca) sıra bozulmaz.
        if (haritaGeri.current?.()) return true;
        const o = oncekiAdim(adim, dizi);
        if (!o) {
          if (!onCik) return false;
          onCik();
          return true;
        }
        setHata(null);
        setAdim(o);
        return true;
      });
      return () => abonelik.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [adim, panel, sehirOnayi, kayitSuruyor, seyahat.data, onCik, dizi]),
  );

  const geri = () => {
    if (kayitSuruyor) return;
    setHata(null);
    const o = oncekiAdim(adim, dizi);
    if (o) setAdim(o);
    else if (onCik) onCik();
    else if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  };
  const ileri = () => {
    setHata(null);
    const n = sonrakiAdim(adim, dizi);
    if (n) setAdim(n);
  };

  // #581 KK3a–KK3b: taslağın şehri değişti → (yer seçildiyse onaydan sonra) aynı taslak güncellenir, yerler listeden çıkar.
  // #603 KK2: kayıt sürerken ikinci "Devam et" (sayfadan ya da alttan) yok sayılır; şehir iki kez yazılmaz.
  // #603 KK4: yerler silinip şehir yazılamazsa taslağın şehri eski kalır; aynı Devam yeniden denediğinde liste boş
  // olduğundan onay sorulmadan buraya gelinir ve şehir yazılır (taslak581 testi).
  const sehriKaydet = async () => {
    if (!sehir || !tripId || kuruluyorRef.current) return;
    kuruluyorRef.current = true;
    setSehirOnayi(null);
    setHata(null);
    try {
      await taslakSehri.mutateAsync({ seyahatId: tripId, sehir, ad: ad ?? onerilenAd, yerleriCikar: true });
      setPanel(null);
      ileri();
    } catch {
      setHata(t('sihirbaz.nereye.sehirHata'));
    } finally {
      kuruluyorRef.current = false;
    }
  };
  const sehirVazgec = () => {
    setSehirOnayi(null);
    if (kayitliSehir) setSehir(kayitliSehir);
  };

  // 1 → 2: ad değiştiyse ve seyahat varsa kaydet.
  const nereyeDevam = async () => {
    if (!sehir) return;
    if (tripId) {
      // Taslağın bilgileri gelmeden şehir değişikliği karşılaştırılamaz; sessizce atlanmasın.
      if (!seyahat.data || !mekanlar.data) {
        setHata(t('sihirbaz.nereye.veriBekleniyor'));
        if (seyahat.isError) void seyahat.refetch();
        if (mekanlar.isError) void mekanlar.refetch();
        return;
      }
      if (sehirDegisti(kayitliSehir, sehir)) {
        // Liste boşsa onay sorulmaz; silme yine koşulsuz (yarışta gelen eski şehir yeri kalmasın).
        if (mekanlar.data.length > 0) setSehirOnayi(mekanlar.data.length);
        else await sehriKaydet();
        return;
      }
    }
    if (tripId && seyahat.data && (ad ?? onerilenAd) !== (seyahat.data.name ?? onerilenAd)) {
      try {
        await adKaydet.mutateAsync(ad ?? onerilenAd);
      } catch {
        setHata(t('sihirbaz.nezaman.hata'));
        return;
      }
    }
    ileri();
  };
  // #144 Tekrar kur: aynı plan yeni tarihe kopyalanır, Program açılır. Düşerse hata yukarı gider; taslak ve giriş korunur.
  const tekrarKopyala = async (kaynak: string, id: string) => {
    const n = await seyahatiKopyala(kaynak, id);
    setGirisPlani(null);
    olayYaz('sihirbaz_bitti', id, { tekrar: kaynak, durak: n });
    router.replace({ pathname: '/seyahat/[id]/(sekmeler)/program', params: { id } });
    // Sekme açık kalır: bir sonraki "+" baştan başlasın.
    setAdim('nereye');
    setSehir(null);
    setAd(null);
    setAralik(null);
    setTarihsizGun(null);
    setTripId(null);
  };
  // #144 Bu şehre seyahat kur: kaydedilen yerler listeye (3. adımda listede görünür). #648 KK3: ilk kurulum yarıda düştüyse
  // yeniden denemede de eklenir; listede zaten olan yer ikinci kez eklenmez (`useYerleriEkle` de tekrarı eler).
  // #670 KK2: kaydedilen yerler henüz gelmediyse 'bekliyor' (Devam "bilgiler gelmedi" der, 3. adıma geçilmez).
  // #670 KK3: ekleme düşerse 'eklenemedi': sessiz geçilir (bugünkü davranış) ama plan temizlenmez, sonraki Devam yine dener.
  const girisYerleriniEkle = async (id: string, mevcut: readonly { place_id: string | null }[]): Promise<'tamam' | 'bekliyor' | 'eklenemedi'> => {
    if (girisPlani?.tur !== 'yerler' || !sehir || girisPlani.sehirId !== sehir.place_id) return 'tamam';
    if (girisYerIdleri.length > 0 && !girisYerleri.data) return 'bekliyor';
    if (!girisYerleri.data?.length) return 'tamam';
    const satirlar = await Promise.all(
      girisYerleri.data.map(async (y) => ({ yerId: y.id, place_id: await icerikPlaceId(y, y.sehirler?.ad ?? sehir.ad), primary_type: y.kategori, lat: y.lat, lng: y.lng })),
    );
    const listede = new Set(mevcut.map((m) => m.place_id).filter((x): x is string => !!x));
    const yeniler = satirlar.filter((x) => !x.place_id || !listede.has(x.place_id));
    if (yeniler.length) {
      try {
        await yerleriEkle.mutateAsync({ seyahatId: id, yerler: yeniler });
      } catch {
        return 'eklenemedi';
      }
    }
    return 'tamam';
  };
  /** #670 KK2: kaydedilen yerler gelmedi → ilk kurulumda da yeniden denemedeki uyarı; sorgu düştüyse yeniden istenir. */
  const yerlerBekliyor = () => {
    setHata(t('sihirbaz.nereye.veriBekleniyor'));
    if (girisYerleri.isError) void girisYerleri.refetch();
  };
  // 2 → 3: seyahat oluşturulur (tarihli ya da tarihsiz N gün). #581 KK3a: taslak varsa yenisi açılmaz, tarihi güncellenir.
  const seyahatiKur = async () => {
    const secim = tarihSecimi(aralik, tarihsizGun);
    if (!sehir || !secim || kuruluyorRef.current) return;
    setHata(null);
    // #603 KK3: takvim 60 günden uzununu seçtirmez; yine de gelirse istek atılmadan Ne zaman uyarısı.
    if (secimGunSayisi(secim) > TARIH_EN_COK_GUN) {
      setHata(t('sihirbaz.nezaman.tarihHata'));
      return;
    }
    if (tripId) {
      if (!seyahat.data || !gunler.data) {
        setHata(t('sihirbaz.nereye.veriBekleniyor'));
        if (seyahat.isError) void seyahat.refetch();
        if (gunler.isError) void gunler.refetch();
        return;
      }
      // Kilit dalın başında: aynı karede ikinci Devam tarihi ya da kopyayı iki kez çalıştırmasın.
      kuruluyorRef.current = true;
      setKuruluyor(true);
      try {
        const mevcut = { start_date: seyahat.data.start_date, end_date: seyahat.data.end_date, gunSayisi: gunler.data.length };
        if (tarihDegisti(mevcut, secim)) {
          try {
            await taslakTarihi.mutateAsync({ seyahatId: tripId, secim });
          } catch {
            setHata(t('sihirbaz.nezaman.tarihHata'));
            return;
          }
        }
        // #581: "Tekrar kur"da kopya düştüyse yeniden deneme kopyayı tekrar çalıştırır (boş taslakla 3. adıma düşülmez).
        if (girisPlani?.tur === 'tekrar' && girisPlani.sehirId === sehir.place_id) {
          try {
            await tekrarKopyala(girisPlani.kaynak, tripId);
          } catch {
            setHata(t('sihirbaz.nezaman.hata'));
          }
          return;
        }
        // #648 KK3: ilk kurulum yerler eklenmeden düştüyse (gün kurma, yer kimliği) yeniden deneme de ekler.
        if (girisPlani?.tur === 'yerler') {
          // Seyahat zaten var: "Seyahat oluşturulamadı" değil, bilgiler gelmedi uyarısı (#603 KK1 ile aynı ilke).
          let sonuc: 'tamam' | 'bekliyor' | 'eklenemedi' = 'bekliyor';
          try {
            sonuc = await girisYerleriniEkle(tripId, mekanlar.data ?? []);
          } catch {
            sonuc = 'bekliyor';
          }
          if (sonuc === 'bekliyor') {
            yerlerBekliyor();
            return;
          }
          // #670 KK3: plan yalnız ekleme başarılı olunca temizlenir.
          if (sonuc === 'tamam') setGirisPlani(null);
        }
      } finally {
        kuruluyorRef.current = false;
        setKuruluyor(false);
      }
      return ileri();
    }
    kuruluyorRef.current = true;
    setKuruluyor(true);
    try {
      const id = await olustur.mutateAsync({
        sehir,
        name: ad ?? onerilenAd,
        start_date: secim.tur === 'tarihli' ? secim.gidis : null,
        end_date: secim.tur === 'tarihli' ? secim.donus : null,
      });
      // Seyahat oluştu: sonraki adımlardan biri düşse de yeniden deneme aynı taslağı günceller (kopya seyahat açılmaz).
      setTripId(id);
      // KK6: seçilenlere uygulama içi davet; düşerse seyahat yine kurulur, genel hata söylenir (sihirbaz sürer).
      const davetliler = kimlerle.secilenler.map((k) => k.id);
      // #1268 KK1: ret beklemesi kendi metniyle.
      if (davetliler.length > 0) davetGonder.mutateAsync({ tripId: id, kisiler: davetliler }).catch((e) => Alert.alert(t('genel.hataBaslik'), davetHataMetni(e)));
      // KK2: tetikleyici tarihsiz seyahate 1 gün açar; sayaçtaki gün sayısına tamamlanır.
      // #603 KK1: seyahat oluştu ama günler kurulamadıysa "Seyahat oluşturulamadı" değil, tarih uyarısı (Devam aynı taslağı dener).
      if (secim.tur === 'tarihsiz' && secim.gun > 1) {
        try {
          await tarihsizGunleriKur(id, secim.gun);
        } catch {
          setHata(t('sihirbaz.nezaman.tarihHata'));
          return;
        }
      }
      // #144 Tekrar kur: aynı plan yeni tarihe; plan hazır olduğundan öneriler atlanır, Program açılır.
      if (girisPlani?.tur === 'tekrar' && girisPlani.sehirId === sehir.place_id) {
        await tekrarKopyala(girisPlani.kaynak, id);
        return;
      }
      // #670 KK2: kaydedilen yerler henüz gelmediyse sessizce 3. adıma geçilmez; seyahat kuruldu, sonraki Devam aynı taslağı dener.
      // #670 KK3: ekleme düşerse plan kalır; 3. adımdan geri dönüp Devam yeniden dener.
      const sonuc = await girisYerleriniEkle(id, []);
      if (sonuc === 'bekliyor') {
        yerlerBekliyor();
        return;
      }
      if (sonuc === 'tamam') setGirisPlani(null);
      // #1573: "Tripmate hazırlasın"da Ne zaman'dan sonra otel sorusu.
      setAdim(sonrakiAdim('nezaman', dizi) ?? 'onerilenler');
    } catch {
      setHata(t('sihirbaz.nezaman.hata'));
    } finally {
      kuruluyorRef.current = false;
      setKuruluyor(false);
    }
  };
  // Mekan seçmeden geçiş: Keşfet (sihirbaz bitti, plan yok).
  const haritayaGec = () => {
    if (!tripId) return;
    olayYaz('sihirbaz_bitti', tripId, { mekan: 0 });
    router.replace({ pathname: '/seyahat/[id]/(sekmeler)/kesfet', params: { id: tripId } });
  };
  // KK5: Planı kur → yakınlığa göre günlere dağıt (yalnız kuş uçuşu tahmini, ek istek yok) → Program "Planın hazır".
  const planiKur = async () => {
    if (!tripId || !mekanlar.data || !gunler.data || !duraklar.data) return;
    setHata(null);
    try {
      const plan = await planUygula.mutateAsync({ mekanlar: mekanlar.data, gunler: gunler.data, duraklar: duraklar.data });
      const atanan = plan.gunler.reduce((t0, g) => t0 + g.mekanlar.length, 0);
      const doluGun = plan.gunler.filter((g) => g.mekanlar.length > 0).length;
      olayYaz('sihirbaz_bitti', tripId, { mekan: mekanlar.data.length });
      olayYaz('plan_kuruldu', tripId, { mekan: atanan, gun: doluGun, atanmamis: plan.atanmamis.length, bolge: plan.bolgeSayisi, sure_sn: Math.round((Date.now() - baslangicAni.current) / 1000) });
      router.replace({ pathname: '/seyahat/[id]/(sekmeler)/program', params: { id: tripId, planKuruldu: '1' } });
    } catch {
      setHata(t('sihirbaz.onerilenler.planHata'));
    }
  };

  // #1573 KK4: "Planımı hazırla" — cevaplar seyahate yazılır; gezi yaratıcı (#1570) gelene kadar bugünkü kurucu: seçilen ilgi
  // alanlarının "Mutlaka" yerleri listeye (il listesinden ekleme ile aynı yol, `rehber` kaynağı), sonra "Planı kur" ile aynı dağıtım
  // ve Program. Listeye yer çıkmadıysa (ilgi alanı verisi yok, kimliksiz yer) bugünkü öneriler adımı açılır.
  const planimiHazirla = async () => {
    if (!tripId || !giris.tripmate || hazirlaRef.current) return;
    hazirlaRef.current = true;
    setHazirlaniyor(true);
    setHata(null);
    try {
      // Görünmeyen etiket (ör. göl ilgi alanı olmayan ilde "Göl manzaralı") kaydedilmez.
      const gorunen = otelEtiketleri(ilgiAlanlari.data ?? []);
      await tercihKaydet.mutateAsync({ seyahatId: tripId, tercih: { ...tercih, us, otel: tercih.otel.filter((x) => gorunen.includes(x)) } });
      const yerler = mutlakaYerleri(ilgiAlanlari.data ?? [], tercih.ilgi_alanlari);
      const once = await mekanlar.refetch();
      const listede = new Set((once.data ?? []).map((m) => m.place_id));
      for (const [i, y] of yerler.entries()) {
        if (y.place_id && listede.has(y.place_id)) continue;
        const m = await ilYeriEklemeMekani(ilgiYeriIlYeri(y, i)).catch(() => null);
        if (!m || listede.has(m.place_id)) continue;
        await ekle.mutateAsync({ place_id: m.place_id, primary_type: m.primary_type, lat: m.lat, lng: m.lng, default_minutes: m.dakika, kaynak: 'rehber', yerId: null });
        listede.add(m.place_id);
      }
      const [mk, gn, dr] = await Promise.all([mekanlar.refetch(), gunler.refetch(), duraklar.refetch()]);
      if (!mk.data?.length) {
        setTmOneriye(true);
        setAdim('onerilenler');
        return;
      }
      if (!gn.data || !dr.data) throw new Error('veri yok');
      const plan = await planUygula.mutateAsync({ mekanlar: mk.data, gunler: gn.data, duraklar: dr.data });
      const atanan = plan.gunler.reduce((t0, g) => t0 + g.mekanlar.length, 0);
      const doluGun = plan.gunler.filter((g) => g.mekanlar.length > 0).length;
      olayYaz('sihirbaz_bitti', tripId, { mekan: mk.data.length, tripmate: true });
      olayYaz('plan_kuruldu', tripId, { mekan: atanan, gun: doluGun, atanmamis: plan.atanmamis.length, bolge: plan.bolgeSayisi, sure_sn: Math.round((Date.now() - baslangicAni.current) / 1000), tripmate: true });
      router.replace({ pathname: '/seyahat/[id]/(sekmeler)/program', params: { id: tripId, planKuruldu: '1' } });
    } catch {
      setHata(t('sihirbaz.kur.otel.hata'));
    } finally {
      hazirlaRef.current = false;
      setHazirlaniyor(false);
    }
  };

  // #445 KK2: K, "Planı kur"un kullandığı aynı hesapla (planiKur ile aynı girdi); her render'da değil, veri değişince.
  // #595 KK3: aynı öncelikle (oy, il sırası, önbellekte saat varsa kapalı günler); önizleme Google'a istek atmaz.
  const onizlemeOnceligi = usePlanOnizlemeOnceligi(tripId, mekanlar.data, duraklar.data, !!gunler.data?.some((g) => !!g.date));
  // #617 KK3: öncelik ilk kez yüklenirken (undefined) "K yer sığmıyor" satırı gösterilmez; ilk sayı öncelikli hesaptan.
  // #635 KK1: yüklenirken 0 değil `undefined`: çubuk "taşma yok" sanıp "G gün dolu" demesin, yalnız "N yer" yazsın.
  const sigmayanSayisi = useMemo(
    () =>
      gunler.data && duraklar.data && onizlemeOnceligi
        ? planiHesapla({ mekanlar: mekanlar.data ?? [], gunler: gunler.data, duraklar: duraklar.data, oncelik: onizlemeOnceligi }).atanmamis.length
        : undefined,
    [mekanlar.data, gunler.data, duraklar.data, onizlemeOnceligi],
  );

  // Seyahat kurulduktan sonra (geri dönülse de) davet gitmiş olur: satır yalnız seyahat kurulmadan görünür.
  const kimlerSatiri = !tripId && kimlerle.kisiler.length > 0 ? <KimlerleSatiri kimlerle={kimlerle} /> : undefined;

  // #717 KK1–KK3: Tekrar kur kaynağı (ya da şehrin yeniden seçimi) gelene kadar boş "Nereye" yerine çark; düşerse hata ve
  // yalnız bu sorguyu yeniden çalıştıran "Tekrar dene". Bu sırada adım değiştirilemez, kaynak gelince plan her zaman kurulur.
  // Sorgu kapalıysa (`idle`, hata yok) eski davranış sürer; sonsuz çark olmasın.
  const tekrarBekliyor = !!giris.tekrar && girisAnahtari !== uygulananGiris && (tekrarKaynagi.isError || tekrarKaynagi.fetchStatus !== 'idle');
  // Sekme ekranı açık kalır: önceki giriş 2./3. adımda bırakıldıysa bekleme 1. adımda gösterilir; geri (‹ ve Android) çıkar,
  // gizli adımı geri almaz. Kaynak gelince giriş 2. adımı açar.
  if (tekrarBekliyor && adim !== 'nereye') setAdim('nereye');
  // #727 KK3: hata metni iOS'ta da okunsun. Android `accessibilityLiveRegion` ile zaten okur; iki kez okunmasın diye duyuru
  // yalnız iOS'ta ve hata hali her görünüşünde bir kez.
  const tekrarHataGorunur = tekrarBekliyor && tekrarKaynagi.isError;
  useEffect(() => {
    if (tekrarHataGorunur && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(t('sihirbaz.tekrarKaynakHata'));
  }, [tekrarHataGorunur]);
  if (tekrarBekliyor) {
    return (
      <AdimKabugu adim="nereye" baslik="" onGeri={geri} geriPasif={kayitSuruyor}>
        {tekrarKaynagi.isError ? (
          <View style={s.hataKutu}>
            <Text style={s.hata} accessibilityRole="alert" accessibilityLiveRegion="polite">{t('sihirbaz.tekrarKaynakHata')}</Text>
            {/* Dokunuş yalnız kaynak sorgusunu yeniden çalıştırır; sürerken çark görünür (veri yokken hata sıfırlanır). */}
            <Buton baslik={t('sihirbaz.onerilenler.tekrarDene')} onPress={() => void tekrarKaynagi.refetch()} />
          </View>
        ) : (
          <ActivityIndicator color={renk.ana} style={{ marginTop: 40 }} accessibilityLabel={t('sihirbaz.tekrarKaynakYukleniyor')} />
        )}
      </AdimKabugu>
    );
  }
  // #1573 Kur v52 P3: "Tripmate hazırlasın" soruları (kanvas `Kur_v52_Soru1`, `Kur_v52_SoruTempo`, `Kur_v52_Soru3`).
  const tmIlAdi = giris.tripmate ? (ILLER[giris.tripmate] ?? sehir?.ad ?? '') : '';
  const tmIlBulunma = tmIlAdi ? bulunmaEkli(tmIlAdi) : null;
  if (adim === 'ilgi') {
    const alanlar = ilgiAlanlari.data ?? [];
    const secilen = tercih.ilgi_alanlari.filter((id) => alanlar.some((a) => a.id === id));
    return (
      <AdimKabugu
        adim={adim}
        adimlar={TM_ADIMLARI}
        baslik={tmIlBulunma ? t('sihirbaz.kur.ilgi.baslik', { ilde: tmIlBulunma }) : t('sihirbaz.kur.ilgi.baslikEksiz', { il: tmIlAdi })}
        alt={tmIlBulunma ? t('sihirbaz.kur.ilgi.alt', { ilde: tmIlBulunma }) : t('sihirbaz.kur.ilgi.altEksiz', { il: tmIlAdi })}
        onGeri={geri}
        hata={hata}
        altIcerik={
          <SoruDugmesi
            baslik={t('sihirbaz.devam')}
            ozet={alanlar.length ? (secilen.length ? t('sihirbaz.kur.ilgi.secilen', { n: secilen.length }) : t('sihirbaz.kur.ilgi.secilenYok')) : undefined}
            pasif={ilgiAlanlari.isPending || (alanlar.length > 0 && secilen.length === 0)}
            onPress={ileri}
            testID="kur-ilgi-devam"
          />
        }>
        <AdimIlgi alanlar={alanlar} yukleniyor={ilgiAlanlari.isPending} secilen={secilen} onDegistir={(id) => setTercih((x) => ({ ...x, ilgi_alanlari: degistir(x.ilgi_alanlari, id) }))} il={tmIlAdi} />
      </AdimKabugu>
    );
  }
  if (adim === 'tempo') {
    const alanlar = ilgiAlanlari.data ?? [];
    return (
      <AdimKabugu
        adim={adim}
        adimlar={TM_ADIMLARI}
        baslik={t('sihirbaz.kur.tempo.baslik')}
        alt={t('sihirbaz.kur.tempo.alt')}
        onGeri={geri}
        hata={hata}
        altIcerik={<SoruDugmesi baslik={t('sihirbaz.devam')} ozet={tempoOzeti(tercih.tempo, tercih.molalar)} onPress={ileri} testID="kur-tempo-devam" />}>
        <AdimTempo
          tempo={tercih.tempo}
          onTempo={(tempo) => setTercih((x) => ({ ...x, tempo }))}
          molalar={tercih.molalar}
          onMola={(m) => setTercih((x) => ({ ...x, molalar: degistir(x.molalar, m) }))}
          ornek={ornekGun(alanlar, tercih.ilgi_alanlari, tercih.tempo, tercih.molalar)}
        />
      </AdimKabugu>
    );
  }
  if (adim === 'otel') {
    const n = tercih.ilgi_alanlari.filter((id) => (ilgiAlanlari.data ?? []).some((a) => a.id === id)).length;
    const gun = gunler.data?.length ?? 0;
    return (
      <AdimKabugu
        adim={adim}
        adimlar={TM_ADIMLARI}
        baslik={t('sihirbaz.kur.otel.baslik')}
        alt={t('sihirbaz.kur.otel.alt')}
        onGeri={geri}
        geriPasif={kayitSuruyor}
        hata={hata}
        altIcerik={
          <SoruDugmesi
            baslik={t('sihirbaz.kur.otel.dugme')}
            ozet={n ? t('sihirbaz.kur.otel.ozet', { il: tmIlAdi, gun, n }) : t('sihirbaz.kur.otel.ozetIlgisiz', { il: tmIlAdi, gun })}
            pasif={!tripId || onerilenUsler.isPending}
            yukleniyor={hazirlaniyor}
            onPress={() => void planimiHazirla()}
            testID="kur-planimi-hazirla"
          />
        }>
        <AdimOtel
          otel={tercih.otel}
          onOtel={(x) => setTercih((o) => ({ ...o, otel: degistir(o.otel, x) }))}
          us={us}
          onUs={(x) => {
            setUsSecildi(true);
            setTercih((o) => ({ ...o, us: x }));
          }}
          il={tmIlAdi}
          etiketler={otelEtiketleri(ilgiAlanlari.data ?? [])}
          usler={onerilenUsler.data ?? []}
        />
      </AdimKabugu>
    );
  }
  if (adim === 'nereye') {
    return (
      <>
        <AdimKabugu adim={adim} baslik={t('sihirbaz.nereye.baslik')} onGeri={geri} geriPasif={kayitSuruyor} hata={hata} altIcerik={kimlerSatiri} devam={{ onPress: nereyeDevam, pasif: !sehir, yukleniyor: adKaydet.isPending || taslakSehri.isPending }}>
          <AdimNereye key={ilkSorgu?.anahtar} ilkSorgu={ilkSorgu?.metin} sehir={sehir} onSehir={setSehir} ad={ad} onerilenAd={onerilenAd} onAd={setAd} sehirler={sehirler.data} />
        </AdimKabugu>
        <SehirDegisimSayfasi yerSayisi={sehirOnayi} sehir={sehir?.ad ?? ''} onDevam={sehriKaydet} onVazgec={sehirVazgec} />
      </>
    );
  }
  if (adim === 'nezaman') {
    return (
      <AdimKabugu
        adim={adim}
        adimlar={tmAkis ? TM_ADIMLARI : undefined}
        baslik={t('sihirbaz.nezaman.belliMi')}
        alt={seyahat.data ? (seyahat.data.name ?? seyahat.data.city_label) : (ad ?? onerilenAd)}
        onGeri={geri} geriPasif={kayitSuruyor}
        hata={hata}
        altIcerik={kimlerSatiri}
        devam={{ onPress: seyahatiKur, pasif: !aralik && tarihsizGun === null, yukleniyor: kuruluyor || taslakTarihi.isPending }}
      >
        <AdimNeZaman
          aralik={aralik}
          onAralik={(a) => {
            setTarihsizGun(null);
            setAralik(a);
          }}
          tarihsizGun={tarihsizGun}
          onTarihsizGun={(n) => setTarihsizGun(gunSayisiSinirla(n))}
          enCokGun={TARIH_EN_COK_GUN}
          // #648 KK2: "bugün" seyahatin, seyahat yokken seçilen şehrin diliminde.
          tz={seyahat.data?.tz ?? sehir?.tz}
          // #1571 KK2 (kanvas `Kur_v52_Soru2`): "Tarihim belli" / "Henüz belli değil" en üstte; takvim yalnız "belli"de.
          secenekler={{
            belli: tarihsizGun === null,
            onSec: (belli) => {
              if (belli) {
                if (tarihsizGun !== null) setAralik(saklananAralik);
                setTarihsizGun(null);
              } else if (tarihsizGun === null) {
                setSaklananAralik(aralik);
                setAralik(null);
                setTarihsizGun(TARIHSIZ_VARSAYILAN);
              }
            },
          }}
        />
        {/* #1448: "Devam"la seyahat kurulurken web'de Maps JS yüklenmeye başlar (il listesi olmayan şehirde sonraki adım haritalı; il listesinde #1571 haritasız, yükleme zararsız); harita açılınca zemin
            yalnız karoları bekler. Görünür bir şey çizmez; native'de ve anahtarsız web'de boş. */}
        {kuruluyor ? <HaritaOnYukleme /> : null}
      </AdimKabugu>
    );
  }
  // 3: seyahat, günler ve duraklar yüklenene kadar bekleme. #581 KK5: biri hata verirse sonsuz çark yerine "Tekrar dene".
  if (!seyahat.data || !gunler.data || !duraklar.data) {
    const veriHatasi = (!seyahat.data && seyahat.isError) || (!gunler.data && gunler.isError) || (!duraklar.data && duraklar.isError);
    const tekrarDene = () => {
      if (seyahat.isError) void seyahat.refetch();
      if (gunler.isError) void gunler.refetch();
      if (duraklar.isError) void duraklar.refetch();
    };
    return (
      <AdimKabugu adim={adim} baslik="" onGeri={geri} geriPasif={kayitSuruyor}>
        {veriHatasi ? (
          <View style={s.hataKutu}>
            <Text style={s.hata}>{t('sihirbaz.onerilenler.veriHata')}</Text>
            <Buton baslik={t('sihirbaz.onerilenler.tekrarDene')} onPress={tekrarDene} yukleniyor={seyahat.isFetching || gunler.isFetching || duraklar.isFetching} />
          </View>
        ) : (
          <ActivityIndicator color={renk.ana} style={{ marginTop: 40 }} />
        )}
      </AdimKabugu>
    );
  }
  const havuz = mekanlar.data ?? BOS_HAVUZ;
  const panelMekan = panel ? havuz.find((m) => m.place_id === panel.place_id) : undefined;
  const panelHafif: HafifYer | null = panel
    ? { place_id: panel.place_id, ad: panel.ad, lat: panel.lat, lng: panel.lng, primary_type: panel.primary_type, tz: null, puan: panel.puan, puan_sayisi: panel.puan_sayisi, acik: null, ulke_kodu: null, foto_uri: panel.foto_uri }
    : null;
  const panelDakika = panel ? (panelMekan?.default_minutes ?? sureAyari[panel.place_id] ?? panel.dakika) : 0;
  const sureDegistir = (fark: number) => {
    if (!panel) return;
    const yeni = Math.min(480, Math.max(15, panelDakika + fark));
    if (yeni === panelDakika) return;
    if (panelMekan) guncelle.mutateAsync({ id: panelMekan.id, default_minutes: yeni }).catch(() => setHata(t('sihirbaz.onerilenler.ekleHata')));
    else setSureAyari((a) => ({ ...a, [panel.place_id]: yeni }));
  };
  const paneldenCta = async () => {
    if (!panel) return;
    setHata(null);
    try {
      if (panelMekan) await sil.mutateAsync(panelMekan.id);
      else await ekle.mutateAsync({ place_id: panel.place_id, primary_type: panel.primary_type, lat: panel.lat, lng: panel.lng, default_minutes: panelDakika });
    } catch {
      setHata(t('sihirbaz.onerilenler.ekleHata'));
    }
  };
  const yolTarifi = () => {
    if (!panel) return;
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${panel.lat},${panel.lng}&destination_place_id=${encodeURIComponent(panel.place_id)}&travelmode=walking`);
  };
  // #401: liste yoksa ya da alınamadıysa bugünkü akış (#400); istek sürerken Google'a gidilmez.
  // #846 KK6 · #1546: kimliksiz satır seçilemez; kimlikli satırı olmayan liste de "yok" sayılır (boş "Hepsi 0" adımı açılmaz).
  const ilListesi = ilYerleri.data && ilYerleri.data.some((y) => !!y.place_id) ? ilYerleri.data : null;
  const ilBekliyor = ilYerleri.isLoading;
  const secim = havuz.map((m) => ({ id: m.id, lat: m.lat, lng: m.lng, dakika: m.default_minutes }));
  // Seçim varken "Planı kur" etkin, çıkmaz yok: v24 kalır.
  // #848 inceleme: öneriler alınamadıysa (yalnız o zaman) v24 öncesi çubuk — "Haritaya geç" çıkış yolu (main'deki gibi, doluluksuz).
  const eskiCubuk = oneriHatasi && havuz.length === 0 && !ilBekliyor;
  const mekanPaneli = panel ? (
        <MekanPaneli
          placeId={panel.place_id}
          tz={seyahat.data.tz}
          hafif={panelHafif}
          oneCikan={panel.neden === 'oneCikan'}
          dakika={panelDakika}
          onSure={sureDegistir}
          baglam="kesfet"
          icinde={!!panelMekan}
          mesgul={ekle.isPending || sil.isPending}
          onCta={paneldenCta}
          onYolTarifi={yolTarifi}
          onKapat={() => setPanel(null)}
        />
      ) : null;
  // #1571 KK3–KK5 (kanvas `Kur_v52_KendimOneriler`): il listesi varsa haritasız hızlı seçim ("Tripmate önerileri").
  const tmIl = ilEs?.ad ?? sehir?.ad ?? etiketIlAdi(seyahat.data.city_label) ?? seyahat.data.city_label;
  const tmIlde = bulunmaEkli(tmIl);
  // İl listesi beklenirken de aynı kabuk (liste gelince başlık ve çubuk değişmesin); liste boş çıkarsa bugünkü adım.
  if (ilListesi || (ilBekliyor && ilEs)) {
    return (
      <View style={{ flex: 1 }}>
        <AdimKabugu
          adim={adim}
          rozet={<TripmateRozeti />}
          baslik={tmIlde ? t('sihirbaz.tm.baslik', { ilde: tmIlde }) : t('sihirbaz.tm.baslikEksiz', { il: tmIl })}
          alt={t('sihirbaz.tm.alt')}
          onGeri={geri}
          geriPasif={kayitSuruyor}
          hata={hata}
          kaydirmasiz
          altIcerik={<SecimCubugu secilen={havuz.length} il={tmIl} gun={gunler.data.length} onPlaniKur={planiKur} yukleniyor={planUygula.isPending} />}>
          {ilListesi ? (
            <AdimTripmateOnerileri seyahat={seyahat.data} yerler={ilListesi} havuz={havuz} onHata={setHata} onAc={setPanel} panelAcik={!!panel} listeHazir={mekanlar.data !== undefined} kilitli={planUygula.isPending} />
          ) : (
            <ActivityIndicator color={renk.ana} style={{ marginTop: 40 }} accessibilityLabel={t('ilOneri.listeYukleniyor')} />
          )}
        </AdimKabugu>
        {mekanPaneli}
      </View>
    );
  }
  return (
    <View style={{ flex: 1 }}>
      <AdimKabugu
        adim={adim}
        baslik={t('sihirbaz.onerilenler.baslik')}
        alt={t('sihirbaz.onerilenler.alt')}
        onGeri={geri} geriPasif={kayitSuruyor}
        hata={hata}
        kaydirmasiz
        altIcerik={
          <PlanCubugu
            ozet={secimOzeti(secim)}
            doluluk={
              !eskiCubuk && gunler.data.length > 0
                ? {
                    gun: gunler.data.length,
                    ...gunDolulugu(secim, gunler.data.length),
                    sigmayan: sigmayanSayisi,
                  }
                : undefined
            }
            onPlaniKur={planiKur}
            onHaritayaGec={haritayaGec}
            yukleniyor={planUygula.isPending}
            // #835 KK8–KK9 · KK10: v24 alt çubuğu (il listesi olmayan şehir) — ilk 3 seçilenin küçük fotoğrafı (yoksa kategori karosu).
            v24={eskiCubuk ? undefined : { secilenler: havuz.slice(0, 3).map((m) => ({ id: m.place_id, tip: m.primary_type })) }}
          />
        }>
        {ilBekliyor ? (
          <ActivityIndicator color={renk.ana} style={{ marginTop: 40 }} accessibilityLabel={t('ilOneri.listeYukleniyor')} />
        ) : (
          <AdimOnerilenler seyahat={seyahat.data} rehberSehir={rehberSehir} havuz={havuz} onHata={setHata} onAc={setPanel} onOneriHata={setOneriHatasi} geriRef={haritaGeri} ekranOdakta={ekranOdakta} listeHazir={mekanlar.data !== undefined} />
        )}
      </AdimKabugu>
      {mekanPaneli}
    </View>
  );
}

/** #1056 inceleme K3: liste yüklenmemişken her çizimde yeni boş dizi olmasın (harita pinleri yeniden kurulmasın). */
const BOS_HAVUZ: Mekan[] = [];

const s = StyleSheet.create({
  hataKutu: { gap: 16, paddingTop: 20 },
  hata: { fontFamily: yazi.yari, fontSize: 14, lineHeight: 20, textAlign: 'center', color: renk.uyari },
});
