import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect, useLocalSearchParams, useNavigationContainerRef } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';

import { GrupPenceresi } from '@/components/davet/GrupPenceresi';
import { PaylasimCekmecesi } from '@/components/paylasim/PaylasimCekmecesi';
import { BildirimKatmani } from '@/components/ui/KisaBildirim';
import { useArkadasPaylasimlari } from '@/features/arkadaslar/sorgular';
import { kaynakRotaMetni } from '@/features/geziKur/geziKur';
import { kisiKipi } from '@/features/paylasim/baslik';
import { usePaylasimYapildi, type PaylasimKaynagi } from '@/features/paylasim/sorgular';
import { KatilimSayfasi } from '@/components/davet/KatilimSayfasi';
import { ProfilOnayi } from '@/components/davet/ProfilOnayi';
import { CantaGirisi } from '@/components/gezi/CantaGirisi';
import { CevrimdisiSeridi } from '@/components/gezi/CevrimdisiSeridi';
import { DurakCekmecesi } from '@/components/gezi/DurakCekmecesi';
import { KonumIzniSatiri } from '@/components/gezi/KonumIzniSatiri';
import { GeziMenusu } from '@/components/gezi/GeziMenusu';
import { HarcamaFormu } from '@/components/harcama/HarcamaFormu';
import { HatirlatmaSatiri } from '@/components/harcama/HatirlatmaSatiri';
import { GeriAlBandi } from '@/components/listem/GeriAlBandi';
import { SeyahatYukleme } from '@/components/seyahatler/SeyahatYukleme';
import { YolGirisSatiri } from '@/components/yol/YolGirisi';
import { useDavetPaylas } from '@/features/davet/paylas';
import { useBilinenMekanlar, useDurakIlYerleri } from '@/features/gezi/bilinenMekanlar';
import { useGeriAlinabilirDurakKaldir } from '@/features/gezi/durakCikar';
import { GuneEklenemedi, useGuneEkle, useGunEklemesiniGeriAl, type GunEklemesi } from '@/features/gezi/bugunEkle';
import { GUN_BILDIRIMI_MS } from '@/features/yerler/gunBaglami';
import { cekmeceAltSatiri, gecikmeBandiGorunur, gecikmeliSimdiAlti, gecikmeMetni, gezdimEylemi, yarinAltSatiri, yarinHedefi, yolAltSatiri } from '@/features/gezi/durakCekmecesi';
import { REHBER_YAKIN_M } from '@/features/plan/planListesi';
import { adayKonumu, AKSAM_DK, eklenenleriSabitle, yakindaAdaylari, yakindaGorunur, type YakinAday } from '@/features/gezi/yakinda';
import { baslikAltSatiri, bugununPlaniSatirlari, durakSayaci, gezildiMi, gunSatiri, kisiAdlari, simdiEtiketi, simdiHedefi, varanlarMetni } from '@/features/gezi/seyahatV7';
import { ustHaritaVerisi, type UstHaritaHali } from '@/features/gezi/ustHarita';
import { programCizgileri, yolCizgisiAlinamadi } from '@/features/program/haritaVerisi';
import {
  ArtiSatiri,
  Baslik,
  BolumBasligi,
  BugunBosV7,
  BugununPlaniV7,
  GUN_SINIRI,
  GunlerV7,
  KisilerSatiri,
  ListemSatiriV7,
  SiradakiAdimV7,
  SimdiV7,
  SohbetIpucu,
  UstHarita,
  type GunSatiriV7,
  type KisiYuzu,
  type PlanSatiriV7,
} from '@/components/gezi/SeyahatV7';
import { geziModu, grupDurumlari, gunKartlari, gunTarihi, mekanAdi } from '@/features/gezi/geziOzeti';
import { adaIli } from '@/features/ada/adres';
import { kesfeteDon } from '@/lib/acilis';
import { siradakiAdim, type SiradakiAdim } from '@/features/gezi/siradakiAdim';
import { useDuragaAta, useDuraklar, useGunler } from '@/features/gunler/sorgular';
import { harcamaOzeti, hatirlatmaVakti } from '@/features/harcama/hesap';
import { kisiler as kisiKaynagi } from '@/features/harcama/metin';
import { useHarcamalar, useIbanlar, useOdesmeler } from '@/features/harcama/sorgular';
import { ilEslesmesi, kategoriAdi, useIlYerleri } from '@/features/icerik/ilOnerileri';
import { sehirEslestir, useSehirler, useSehirYerleri } from '@/features/icerik/sorgular';
import { OTEL_SERIT_ONEKI } from '@/features/konaklama/otelSeridi';
import type { Konaklama } from '@/features/konaklama/plan';
import { useKonaklamalar } from '@/features/konaklama/sorgular';
import { elleBuradaId } from '@/features/konum/elleVaris';
import { useKonum, yakinDurakId } from '@/features/konum/useKonum';
import { useMekanlar, useUyeler } from '@/features/mekanlar/sorgular';
import { kartListesi, odakKarti, sonrakiKart, type DurakKarti } from '@/features/program/durakKarti';
import { geriKalmaHesapla, kaydirmaYazimi } from '@/features/program/geriKalma';
import { useDurakGuncelle, useGunGuncelle } from '@/features/program/sorgular';
import { gunDuraklari, saatKisa, useGunProgrami, useSimdi } from '@/features/program/useProgram';
import { useGeziProgramVerisi } from '@/features/gezi/useGeziProgramVerisi';
import { gunKartSureleri } from '@/features/plan/genelBakis';
import { onbellekSaatleri } from '@/features/plan/useGunSureleri';
import { useSeyahatId } from '@/features/seyahatler/baglam';
import { useSeyahat } from '@/features/seyahatler/sorgular';
import { usePlaniUygula } from '@/features/sihirbaz/planUygula';
import { useMesajlar, useOkunmamis, useOylamalar } from '@/features/sohbet/sorgular';
import { seyahatAdi } from '@/features/sihirbaz/sihirbaz';
import { useYolGirisi } from '@/features/yol/giris';
import type { HafifYer } from '@/features/yerler/api';
import { t } from '@/i18n';
import { useCevrimdisi } from '@/lib/baglanti';
import { mesafeMetni } from '@/lib/mesafe';
import { useOturum } from '@/lib/oturum';
import type { Durak, Gun, Mekan, Seyahat } from '@/lib/tipler';
import { useOlayDuyurusu } from '@/lib/duyuru';
import { kacinciGun, saatEkli, yerelSaatDk, yerelTarih } from '@/lib/zaman';
import { kategoriEtiketi, sureMetni } from '@/lib/kategori';
import { dakikaSaat, kestirimAracSn, kestirimYuruyusSn } from '@/schedule/tempo';
import { gunRengi, renk, yazi } from '@/theme';
import { konumu, yolTarifiHedefi } from '@/lib/konum';

/**
 * #308 v7 (kanvas UX önerileri › `Sayfa_v7_Seyahat_PlanModu` · `_GeziModu` · `_TekBos`): üstte 260 pt harita, başlık, kişiler
 * (davet görünür), grupta sohbet ipucu; plan modunda Sıradaki adım + Günler + Listem, gezi modunda Şimdi + Yol tarifi + bugünün
 * planı, boş günde rehberden yakın 3 yer. Harcama, Sohbet ve Bugün kartları kalktı (sekmelerde var).
 * #181 (kanvas 23 · 23b · 27): seyahatin ana sayfası (açılış sekmesi). Plan modunda kapak + Sıradaki adım + Plan özeti + Listem +
 * Rehberden öneriler + Rehber; gezi modunda (tarihler içinde) Sıradaki adım yerine bugünün durak kartı ve Grup kartı. KK13:
 * açılışta Google'a istek gitmez — adlar ve öneriler DB'den (ya da oturum önbelleğinden), gün saatleri eldeki yürüyüşlerden.
 */

export default function GeziEkrani() {
  const id = useSeyahatId();
  // #181 KK14: davetle gelen kullanıcı doğrudan buraya iner ("Katıldın ✓" alt sayfası bir kez).
  // #573: uygulama içi davetle gelende "Katıldın" başlığındaki ad davet edenin adıdır (sahip olmayabilir).
  const { katildin, davetEden } = useLocalSearchParams<{ katildin?: string; davetEden?: string }>();
  const seyahat = useSeyahat(id);
  const gunler = useGunler(id);
  const duraklar = useDuraklar(id);
  const mekanlar = useMekanlar(id);
  const konaklamalar = useKonaklamalar(id);
  // #243: bağlantı yokken konaklamalar cihazda tutulmaz (stays.label, #250); sayfa onlarsız açılır.
  const cevrimdisi = useCevrimdisi();
  const konaklamaVerisi = konaklamalar.data ?? (cevrimdisi ? BOS_KONAKLAMA : undefined);
  if (!id || !seyahat.data || !gunler.data || !duraklar.data || !mekanlar.data || !konaklamaVerisi) {
    return <SeyahatYukleme sorgular={[seyahat, gunler, duraklar, mekanlar, konaklamalar]} kimlikYok={!id} />;
  }
  // #243 KK3: son başarılı güncelleme — planın üç sorgusundan en yenisi (cihazdaki önbellekten geri yüklenen zaman dahil).
  const guncellendi = Math.max(seyahat.dataUpdatedAt, gunler.dataUpdatedAt, duraklar.dataUpdatedAt);
  return (
    <GeziSayfasi
      key={id}
      seyahat={seyahat.data}
      gunler={gunler.data}
      duraklar={duraklar.data}
      mekanlar={mekanlar.data}
      konaklamalar={konaklamaVerisi}
      katildin={katildin === '1'}
      davetEden={davetEden || undefined}
      cevrimdisi={cevrimdisi}
      guncellendi={guncellendi}
    />
  );
}

const BOS_KONAKLAMA: Konaklama[] = [];

type SayfaProps = {
  seyahat: Seyahat;
  gunler: Gun[];
  duraklar: Durak[];
  mekanlar: Mekan[];
  konaklamalar: Konaklama[];
  katildin: boolean;
  /** #573: "Katıldın" çekmecesindeki davet edenin adı (uygulama içi davet); yoksa seyahatin sahibi. */
  davetEden?: string;
  /** #243: bağlantı yok — şerit görünür, düzenleme düğmeleri pasif, Google içeriği gösterilmez. */
  cevrimdisi: boolean;
  /** Planın son başarılı güncellemesi (ms). */
  guncellendi: number;
};

function GeziSayfasi({ seyahat, gunler, duraklar, mekanlar, konaklamalar, katildin, davetEden, cevrimdisi, guncellendi }: SayfaProps) {
  const { session, hesapli } = useOturum();
  const benId = session?.user.id ?? null;
  const uyeler = useUyeler(seyahat.id);
  const durakGuncelle = useDurakGuncelle(seyahat.id);
  const gunGuncelle = useGunGuncelle(seyahat.id);
  const ata = useDuragaAta(seyahat.id);
  const planUygula = usePlaniUygula(seyahat.id);
  const [bildirim, setBildirim] = useState<string | null>(null);
  const davet = useDavetPaylas(seyahat, (sonuc) => {
    if (sonuc === 'kopyalandi') setBildirim(t('davet.linkKopyalandi'));
  });
  // #574'ün "+" (link) paylaşımı artık Plan sekmesinde "Planın hazır" açılınca (#667 KK1).
  // #574 KK7: arkadaş rotasından kurulduysa "Ayşe'nin rotasından" (yeni veri yok: paylaşımın kimliği ve #533 akışındaki adı).
  const kaynakPaylasimlar = useArkadasPaylasimlari(!!seyahat.kaynak_paylasim && hesapli);
  const kaynakMetni = useMemo(() => kaynakRotaMetni(seyahat.kaynak_paylasim, kaynakPaylasimlar.data), [seyahat.kaynak_paylasim, kaynakPaylasimlar.data]);
  const [grupAcik, setGrupAcik] = useState(false);
  const [menuAcik, setMenuAcik] = useState(false);
  // #517 KK8: açık çekmecenin açıldığı yer (olay `meta.kaynak`); null: kapalı.
  const [paylasimKaynagi, setPaylasimKaynagi] = useState<PaylasimKaynagi | null>(null);
  const paylasimAcik = paylasimKaynagi !== null;
  const [karsilamaAcik, setKarsilamaAcik] = useState(katildin);
  // #580 KK1: durak çekmecesi — seçili durak (kapanırken içerik kalsın diye açık bayrağı ayrı).
  const [cekmeceDurakId, setCekmeceDurakId] = useState<string | null>(null);
  const [cekmeceAcik, setCekmeceAcik] = useState(false);
  // #580 KK1 · değişiklik 1: "Çıkar" yalnız günden çıkarır (Plan'daki "Günden çıkar" mutasyonu); mevcut 5 sn "Geri al"
  // bandıyla ertelenir, bant açıkken durak planda gizli.
  const geriAlinabilir = useGeriAlinabilirDurakKaldir(seyahat.id, () => setBildirim(t('listem.hata')));
  const gizliDurak = geriAlinabilir.bekleyen?.durakId ?? null;
  // #580 öz-inceleme 2: Çıkar'ın Geri al bandı açıkken gelen bildirim (ör. "Kaydedilemedi") kaybolmaz; bant kapanınca gösterilir
  // ve süresi o zaman başlar. Bekleyen silmeye dokunulmaz (ne kesinleşir ne iptal olur).
  const bantAcik = !!geriAlinabilir.bekleyen;
  useEffect(() => {
    if (!bildirim || bantAcik) return;
    const z = setTimeout(() => setBildirim(null), 2800);
    return () => clearTimeout(z);
  }, [bildirim, bantAcik]);
  // #539 KK1: "Yakında, bugüne ekle" + ile eklenince 4 sn "{ad} bugüne eklendi · Geri al" (Yer ekle'deki #579 KK3 bildirimi).
  const [eklendiBildirimi, setEklendiBildirimi] = useState<{ metin: string; ad: string; ekleme: GunEklemesi; placeId: string; sayac: number } | null>(null);
  useEffect(() => {
    if (!eklendiBildirimi) return;
    const z = setTimeout(() => setEklendiBildirimi(null), GUN_BILDIRIMI_MS);
    return () => clearTimeout(z);
  }, [eklendiBildirimi]);
  const gorunenDuraklar = useMemo(() => (gizliDurak ? duraklar.filter((d) => d.id !== gizliDurak) : duraklar), [duraklar, gizliDurak]);
  const [eklenenler, setEklenenler] = useState<Set<string>>(() => new Set());
  // #702 KK1: listeye girip güne atanamayan yerler — satır ✓ kalır ama dokunulabilir; dokunuş güne atamayı yeniden dener.
  const [guneBekleyen, setGuneBekleyen] = useState<Set<string>>(() => new Set());
  const bekleyeniDegistir = (placeId: string, ekle: boolean) =>
    setGuneBekleyen((b) => {
      if (b.has(placeId) === ekle) return b;
      const y = new Set(b);
      if (ekle) y.add(placeId);
      else y.delete(placeId);
      return y;
    });
  const [otelErtelendi, setOtelErtelendi] = useState(false);
  const [harcamaFormu, setHarcamaFormu] = useState(false);
  // Sekme odaktayken: otel şeridi kararı (Plan'da "Şimdi değil" denmiş olabilir) yeniden okunur; konum yalnız odaktayken izlenir
  // (Plan'la birlikte iki izleyici çalışmasın).
  const [odakta, setOdakta] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setOdakta(true);
      AsyncStorage.getItem(OTEL_SERIT_ONEKI + seyahat.id)
        .then((v) => setOtelErtelendi(v === '1'))
        .catch(() => undefined);
      return () => setOdakta(false);
    }, [seyahat.id]),
  );

  const an = useSimdi(true);
  const kokGezinme = useNavigationContainerRef();
  const mod = geziModu(seyahat, an);
  const paylasimKipi = kisiKipi(mod);
  const bugunIndex = kacinciGun(seyahat, an);
  const bugunGun = mod === 'gezi' ? gunler.find((g) => g.index === bugunIndex) : undefined;
  const bugunDuraklari = useMemo(() => (bugunGun ? gunDuraklari(bugunGun, gorunenDuraklar) : []), [bugunGun, gorunenDuraklar]);
  // #308 v7: ekranın hali (üst harita, başlık, gövde bundan).
  const bugunAktif = useMemo(() => bugunDuraklari.filter((d) => !d.skipped), [bugunDuraklari]);
  const hal: UstHaritaHali = mod !== 'gezi' ? 'plan' : bugunAktif.length === 0 ? 'bos' : 'gezi';
  // KK13: ag=false — yürüyüş matrisi istenmez; Plan açıldıysa önbellektekiler, yoksa kuş uçuşu kestirimi. #904 KK2: bugünün gerçek
  // yolu (route-legs) istenir; sunucu yalnız eksik bacakları Google'a sorar (24 sa istemci / 30 gün sunucu önbelleği). #926 KK3:
  // yalnız ekran 'gezi' halindeyken ve gezilmemiş durak kaldıysa; gün bitmişken istek gitmez (çizgi önbellekten).
  const rotaAg = hal === 'gezi' && bugunAktif.some((d) => !d.completed_at);
  // #1267 KK3: elle seçilen bacak modları dahil (Plan'daki gibi); gün kartı Plan'la aynı bitişi yazar.
  const verisi = useGeziProgramVerisi({ seyahat, gunler, duraklar, mekanlar, seciliGun: bugunGun, konaklamalar, ag: false, rotaAg });
  // Şehrin içeriği (bizim veri): rehber, öne çıkan yerler, önerilen gezi.
  const sehirler = useSehirler();
  const sehir = sehirEslestir(sehirler.data, { ad: seyahat.city_label, lat: seyahat.lat, lng: seyahat.lng });
  const sehirYerleri = useSehirYerleri(sehir?.id);
  // #532 KK2: il listesi (#401) de aday kaynağı; seyahat açılışında bir sorgu, kendi veritabanımız.
  const ilYerleri = useIlYerleri(ilEslesmesi(sehir, seyahat.city_label));

  // #243 KK5: çevrimdışıyken ad yalnız bizim içeriğimizden (yoksa kategori), fotoğraf yerine kategori ikonu.
  // #1256: il listesinden eklenen durağın adı ve türü (kategori) de bizim içeriğimiz; gün satırı "09:00 Mekan" yazmasın.
  const mekanYerleri = useMemo(() => mekanlar.map((m) => m.place_id), [mekanlar]);
  // #1273 KK3: seyahatin ilinin listesinde olmayan yer için diğer illerin listesi yedek (paylaşım özetiyle aynı seçim).
  const ilHaritasi = useDurakIlYerleri(ilYerleri, mekanYerleri);
  const bilinen = useBilinenMekanlar(mekanYerleri, cevrimdisi, ilHaritasi);
  const mekanIle = useMemo(() => new Map(mekanlar.map((m) => [m.id, m])), [mekanlar]);
  const adiYaDaKategori = (mekanId: string) => {
    const m = mekanIle.get(mekanId);
    return m ? mekanAdi(m, bilinen.ad, bilinen.tur) : '';
  };

  const uyeListesi = useMemo(() => uyeler.data ?? [], [uyeler.data]);

  // #183 KK8 · KK9 · KK7: harcama özeti (bizim veritabanımız).
  const harcamalar = useHarcamalar(seyahat.id);
  const odesmeler = useOdesmeler(seyahat.id);
  const kisiler = useMemo(() => kisiKaynagi(uyeListesi), [uyeListesi]);
  const hOzet = useMemo(
    () => harcamaOzeti({ harcamalar: harcamalar.data ?? [], odesmeler: odesmeler.data ?? [], benId, bugun: yerelTarih(an, seyahat.tz), gununTarihi: (iso) => yerelTarih(new Date(iso), seyahat.tz) }),
    [harcamalar.data, odesmeler.data, benId, an, seyahat.tz],
  );
  const ibanlar = useIbanlar(hOzet.benimNet < 0 ? hOzet.karsilar.map((x) => x.id) : []);
  const bakiyeler = () => router.push({ pathname: '/seyahat/[id]/bakiyeler', params: { id: seyahat.id } });

  // #184 KK10: sohbet özeti — açık oylama (en yenisi) varsa o, yoksa son mesaj.
  const mesajlar = useMesajlar(seyahat.id);
  const oylamalar = useOylamalar(seyahat.id);
  const okunmamis = useOkunmamis(seyahat.id);
  // #248: kart yalnız açık oylamayı gösterir; adlar da yalnız onun için istenir (kapanmış oylamalar için Google isteği yok).
  const oylamaListesi = useMemo(() => oylamalar.data ?? [], [oylamalar.data]);
  const acikOylama = oylamaListesi.find((o) => !o.kapanis_at || Date.parse(o.kapanis_at) > an.getTime()) ?? null;
  const oylamaMesaji = acikOylama ? (mesajlar.data ?? []).find((m) => m.oylama_id === acikOylama.id && !m.silindi_at) : undefined;
  const sonMesaj = (mesajlar.data ?? []).find((m) => !m.silindi_at) ?? null;
  const sohbeteGit = () => router.navigate({ pathname: '/seyahat/[id]/(sekmeler)/sohbet', params: { id: seyahat.id } });
  // #530 inceleme 2–3: seyahatte hiç link açıldıysa (kim açmış olursa olsun, kapatılmış olsa da) "Gezini paylaş" düşer.
  // Yalnız bitmiş gezide sorulur.
  const paylasildi = usePaylasimYapildi(seyahat.id, hesapli && mod === 'bitti');
  const adim = siradakiAdim({
    mod,
    gunler,
    duraklar,
    mekanlar,
    otelVar: konaklamalar.length > 0,
    otelErtelendi,
    uyeSayisi: uyeListesi.length || 1,
    bugun: yerelTarih(an, seyahat.tz),
    baslangic: seyahat.start_date,
    ilkGunCikis: saatKisa([...gunler].sort((a, b) => a.index - b.index)[0]?.start_time, saatKisa(seyahat.day_start, '09:00')),
    acikTransfer: harcamalar.data && odesmeler.data ? hOzet.transferler.length : 0,
    // #517 KK8: misafir link paylaşamaz; harcama verisi gelmeden de "paylaş" önerilmez (açık borç varken yanıp sönmesin).
    paylasabilir: hesapli && !!harcamalar.data && !!odesmeler.data,
    // Cevap gelmeden (ya da hata) paylaşılmış sayılır: adım yalnız "hiç link açılmadı" kesinleşince çıkar.
    paylasildi: paylasildi.data !== false,
    // #308: v7'de Plan özetinin otel satırı yok; otel adımı Sıradaki adımda görünür.
  });
  // Uye listesi gelmeden "Davet et" gösterilmez (tek kişi sanılmasın).
  const gorunenAdim = adim?.tur === 'davet' && !uyeler.data ? null : adim;

  // #1267 KK3: gün kartlarının saat aralığı Plan gün kartıyla aynı kaynaktan (günün programı, Plan'ın bacakları ve açılış
  // saatleri); aynı gün iki sekmede iki ayrı bitiş göstermez. Ekranın kendi bacak kaynağı (`kartYuruyus`: birikmiş rota
  // önbelleği) ve canlı `an` (program.tsx'teki `kartSureleri` kalıbı); ayrı bir veri kancası açılmaz.
  const gunSureleri = useMemo(
    () => gunKartSureleri({ seyahat, gunler, duraklar, mekanlar, yuruyus: verisi.kartYuruyus, an, gunUclari: verisi.gunUclari, saatler: onbellekSaatleri(mekanlar) }).canli,
    [seyahat, gunler, duraklar, mekanlar, verisi.kartYuruyus, verisi.gunUclari, an],
  );
  const kartlar = useMemo(
    () => gunKartlari({ gunler, duraklar, mekanlar, sureler: gunSureleri, ad: bilinen.ad, tur: bilinen.tur }),
    [gunler, duraklar, mekanlar, gunSureleri, bilinen.ad, bilinen.tur],
  );

  // ---------------------------------------------------------------- gezi modu: bugünün kartı ve grup
  // #242 KK1: izin sayfa açılınca istenmez; Bugün kartının altındaki satırdan istenir (KK2: reddedildiyse Ayarlar).
  const { konum, izin: konumIzni, iste: konumIzniIste, ayarlariAc: konumAyarlari } = useKonum(mod === 'gezi' && odakta);
  const konumBuradaId = useMemo(
    () => (konum ? yakinDurakId(konum, bugunDuraklari.filter((d) => !d.skipped && !d.completed_at).map((d) => ({ id: d.id, konum: konumu(mekanIle.get(d.place_ref)) }))) : null),
    [konum, bugunDuraklari, mekanIle],
  );
  // #329 KK4: konumsuz durağa "Buradayım" ile elle varış (konum algılayamaz); konumun bulduğu durak önce gelir.
  const elleBurada = useMemo(() => elleBuradaId({ gunDurak: bugunDuraklari, mekanIle, benId, an, tz: seyahat.tz }), [bugunDuraklari, mekanIle, benId, an, seyahat.tz]);
  const buradaId = konumBuradaId ?? elleBurada;
  const prog = useGunProgrami({ seyahat, gun: bugunGun, duraklar: gorunenDuraklar, mekanlar, yuruyus: verisi.yuruyus, an, buradaId: konum || elleBurada ? buradaId : undefined, uclar: verisi.seciliUclar });
  const bugunKartlari = useMemo(() => {
    // Ad kaynağı: DB ya da oturum önbelleği; bilinmiyorsa kartta kategori.
    const adlar: Record<string, HafifYer> = {};
    for (const m of mekanlar) {
      const ad = bilinen.ad(m);
      // Kart yalnız adı okur; koordinatı boşalmış mekanın adı da gösterilir (#318).
      if (ad) adlar[m.place_id] = { place_id: m.place_id, ad, lat: m.lat ?? NaN, lng: m.lng ?? NaN, primary_type: m.primary_type, tz: null, puan: null, puan_sayisi: null, acik: null, ulke_kodu: null };
    }
    // #1256: tür il listesindeki kategori ("Doğa"); tipi boş durak "Mekan" yazmasın.
    return kartListesi({ gunDurak: bugunDuraklari, mekanIle, adlar, satirlar: prog?.canli.satirlar ?? [] }).map((k) => {
      const m = mekanIle.get(k.mekanId);
      const kategori = m ? bilinen.tur(m) : k.kategori;
      return { ...k, kategori, ad: k.ad === '…' ? kategori : k.ad };
    });
  }, [mekanlar, bilinen, bugunDuraklari, mekanIle, prog]);
  const odak = odakKarti(bugunKartlari, true);
  const sonraki = odak ? sonrakiKart(bugunKartlari, odak.durakId) : null;
  const grup = useMemo(() => grupDurumlari(uyeListesi, benId, duraklar, an), [uyeListesi, benId, duraklar, an]);

  // ---------------------------------------------------------------- gezinti
  // Her istekte yeni `n`; önceki isteğin anahtarları (otel, gün, plan hazır, çip) açıkça boşaltılır (parametre birleşmesin).
  const BOS_ISTEK = { program: { gun: '', otel: '', planKuruldu: '', davet: '', harita: '', duzenle: '' }, kesfet: { cip: '', cekmece: '', gun: '' } };
  const sekme = (ad: 'program' | 'kesfet', params: Record<string, string> = {}) =>
    router.navigate({ pathname: `/seyahat/[id]/(sekmeler)/${ad}`, params: { id: seyahat.id, ...BOS_ISTEK[ad], ...params, n: String(Date.now()) } });
  const plan = (params: Record<string, string> = {}) => sekme('program', params);
  const listemiAc = (segment?: 'atanmamis') => router.push({ pathname: '/seyahat/[id]/listem', params: { id: seyahat.id, ...(segment ? { segment } : {}) } });

  const planiKur = async () => {
    // Çift dokunma: dağıtım sürerken ikinci istek yok.
    if (planUygula.isPending) return;
    try {
      await planUygula.mutateAsync({ mekanlar, gunler, duraklar });
      plan({ planKuruldu: '1' });
    } catch {
      setBildirim(t('geziSayfasi.kaydedilemedi'));
    }
  };
  const adimEylemi = (a: SiradakiAdim) => {
    if (a.tur === 'planKur') return a.mekanSayisi > 0 ? planiKur() : sekme('kesfet');
    if (a.tur === 'dagit') return listemiAc('atanmamis');
    if (a.tur === 'otel') return plan({ otel: '1' });
    if (a.tur === 'davet') return davet.paylas();
    if (a.tur === 'yemek') return sekme('kesfet', { cip: 'yemek' });
    if (a.tur === 'harcamaKapat') return bakiyeler();
    if (a.tur === 'paylas') return setPaylasimKaynagi('siradaki_adim');
    // #1106 KK4: "Yarın başlıyor" (1. gün gelecekte) gün kartıyla aynı yolu açar: düzenleme görünümü. 1. gün bugünse Plan
    // `duzenle`'yi yok sayar ve gün detayını açar (#1089 KK2, `program.tsx` `duzenlemeIstegi`).
    return plan({ gun: '1', duzenle: '1' });
  };
  const adimMetni = (a: SiradakiAdim): { baslik: string; alt: string | null; dugme: string } => {
    // #1142 KK-G1: listede yer yokken plan kurulamaz; satır önce yer seçmeyi söyler, düğme yaptığı işi ("Yer ekle") yazar.
    if (a.tur === 'planKur')
      return a.mekanSayisi > 0
        ? { baslik: t('geziSayfasi.adim.planKur'), alt: t('geziSayfasi.adim.planKurAlt', { n: a.mekanSayisi }), dugme: t('geziSayfasi.adim.planKurDugme') }
        : { baslik: t('geziSayfasi.adim.planKurBosAlt'), alt: null, dugme: t('seyahatMenusu.kesfeteGit') };
    if (a.tur === 'dagit') {
      const adlar = a.mekanIdleri
        .map((mid) => mekanIle.get(mid))
        .map((m) => (m ? bilinen.ad(m) : null))
        .filter((x): x is string => !!x)
        .slice(0, 2);
      const alt = [adlar.join(', '), a.otelYok ? t('geziSayfasi.adim.otelDe') : ''].filter(Boolean).join(' · ');
      return { baslik: t('geziSayfasi.adim.dagit', { n: a.mekanIdleri.length }), alt: alt || null, dugme: t('geziSayfasi.adim.dagitDugme') };
    }
    if (a.tur === 'otel') return { baslik: t('geziSayfasi.adim.otel'), alt: t('geziSayfasi.adim.otelAlt'), dugme: t('geziSayfasi.adim.otelDugme') };
    if (a.tur === 'davet') return { baslik: t('geziSayfasi.adim.davet'), alt: t('geziSayfasi.adim.davetAlt'), dugme: t('seyahatV7.arkadasCagir') };
    if (a.tur === 'yemek') return { baslik: t('geziSayfasi.adim.yemek', { gun: gunTarihi(a.gun) }), alt: t('geziSayfasi.adim.yemekAlt'), dugme: t('geziSayfasi.adim.yemekDugme') };
    if (a.tur === 'harcamaKapat') return { baslik: t('geziSayfasi.adim.harcamaKapat'), alt: t('geziSayfasi.adim.harcamaKapatAlt', { n: a.transfer }), dugme: t('geziSayfasi.adim.harcamaKapatDugme') };
    if (a.tur === 'paylas') return { baslik: t('geziSayfasi.adim.paylas', { sehir: seyahat.city_label }), alt: null, dugme: t('geziSayfasi.adim.paylasDugme') };
    return {
      baslik: t('geziSayfasi.adim.yarin'),
      alt: a.ilkMekanId ? t('geziSayfasi.adim.yarinAlt', { ad: adiYaDaKategori(a.ilkMekanId), saat: a.cikis }) : t('geziSayfasi.adim.yarinCikis', { saat: a.cikis }),
      dugme: t('geziSayfasi.adim.yarinDugme'),
    };
  };

  const yolTarifi = (k: DurakKarti) => {
    Linking.openURL(
      `https://www.google.com/maps/dir/?api=1&destination=${yolTarifiHedefi(k.konum, k.ad)}&destination_place_id=${encodeURIComponent(k.placeId)}&travelmode=${k.gelis?.mod === 'taksi' ? 'driving' : 'walking'}`,
    );
  };
  const kaydedilemedi = () => setBildirim(t('geziSayfasi.kaydedilemedi'));
  // #329 KK4: "Buradayım" — konumsuz sıradaki durağa varış (12b Buradasın hali); grup da "vardı" görür (arrived_at, #140 KK9).
  const [buradayimYaziliyor, setBuradayimYaziliyor] = useState<string | null>(null);
  // Başarıda ekran okuyucu duyurusu (durak kartı bir sonrakine geçtiği için odak kaybolmasın diye).
  const [buradayimDuyurusu, setBuradayimDuyurusu] = useState<{ metin: string; n: number } | null>(null);
  useOlayDuyurusu(buradayimDuyurusu?.metin, buradayimDuyurusu?.n);
  const buradayim = (k: DurakKarti) => {
    if (buradayimYaziliyor) return;
    setBuradayimYaziliyor(k.durakId);
    durakGuncelle.mutate(
      { id: k.durakId, arrived_at: new Date().toISOString(), arrived_by: benId },
      {
        onSuccess: () => setBuradayimDuyurusu((o) => ({ metin: t('seyahatV7.buradayimYazildi', { ad: k.ad }), n: (o?.n ?? 0) + 1 })),
        onError: kaydedilemedi,
        onSettled: () => setBuradayimYaziliyor(null),
      },
    );
  };
  // #580 KK1 · KK3: "Yarına taşı" — hedef günün sonuna (mevcut atama mutasyonu; sıra anahtarı günün sonu).
  const durakTasi = (k: DurakKarti, hedef: Gun) => {
    const mekan = mekanIle.get(k.mekanId);
    const mevcut = duraklar.find((d) => d.id === k.durakId);
    if (!mekan || !mevcut) return;
    ata.mutate({ mekan, gunId: hedef.id, mevcut, gunDuraklari: duraklar.filter((d) => d.day_id === hedef.id) }, { onError: kaydedilemedi });
  };

  const benUye = uyeListesi.find((u) => u.user_id === benId);
  const metin = gorunenAdim ? adimMetni(gorunenAdim) : null;

  // ---------------------------------------------------------------- #308 v7: üst harita, başlık, kişiler, sohbet ipucu (hal yukarıda)
  // #532 KK2: "Yakında, bugüne ekle" — gezi modunda gün bitiyorsa; boş günde aynı adaylar (3 yer). Referans: son gezilen ya da
  // sıradaki durak, yoksa konum, yoksa otel / şehir.
  const yakindaAcik = hal === 'bos' || (hal === 'gezi' && yakindaGorunur(bugunKartlari.map((k) => ({ numara: k.numara, gezildi: gezildiMi(k), varisDk: k.varisDk, dakika: k.dakika }))));
  const referansNokta = (() => {
    const etkin = bugunKartlari.filter((k) => k.numara !== null && k.konum);
    const sonGezilen = [...etkin].reverse().find((k) => gezildiMi(k));
    const siradaki = etkin.find((k) => !gezildiMi(k));
    return sonGezilen?.konum ?? siradaki?.konum ?? konum ?? verisi.otel ?? konumu(seyahat);
  })();
  const aksamMi = yerelSaatDk(an, seyahat.tz) >= AKSAM_DK;
  const yakinAdaylarHam = useMemo(
    () =>
      yakindaAcik
        ? yakindaAdaylari({ mekanlar, duraklar, ilYerleri: ilYerleri.data ?? [], rehberYerleri: sehirYerleri.data ?? [], referans: referansNokta, aksam: aksamMi, adet: hal === 'bos' ? 3 : 2, icerikSiniriM: REHBER_YAKIN_M })
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [yakindaAcik, mekanlar, duraklar, ilYerleri.data, sehirYerleri.data, referansNokta?.lat, referansNokta?.lng, aksamMi, hal],
  );
  // KK2: eklenen satır ✓ ile yerinde kalır (eklenince yeni hesapta düşer); eklenirken görünen sırası tutulur.
  const [sabitYakinAdaylar, setSabitYakinAdaylar] = useState<Map<string, { aday: YakinAday; sira: number }>>(() => new Map());
  const yakinAdaylar = useMemo(() => eklenenleriSabitle(sabitYakinAdaylar, yakinAdaylarHam, hal === 'bos' ? 3 : 2), [sabitYakinAdaylar, yakinAdaylarHam, hal]);
  const bugunCizgileri = useMemo(
    () =>
      hal === 'gezi' && bugunGun
        ? programCizgileri({ gunler, tempolar: verisi.tempolar, seciliGunId: bugunGun.id, seciliNoktalar: verisi.seciliNoktalar, rotalar: verisi.rotalar, bacak: verisi.bacak, gecilenBacak: 0 })
        : [],
    [hal, bugunGun, gunler, verisi.tempolar, verisi.seciliNoktalar, verisi.rotalar, verisi.bacak],
  );
  // #904 KK3: bugünün çizgisi gerçek yol yerine tahmini kaldıysa gün başlığının altında bir kez not.
  const yolCizgisiNotu = hal === 'gezi' && yolCizgisiAlinamadi({ istendi: verisi.rotaIstendi, yukleniyor: verisi.rotaYukleniyor, cizgiler: bugunCizgileri });
  const ustHarita = useMemo(
    () =>
      ustHaritaVerisi({
        hal,
        gunler,
        duraklar,
        mekanlar,
        bugunGunId: bugunGun?.id ?? null,
        konum,
        otel: verisi.otel,
        oneriler: yakinAdaylar.flatMap((a) => {
          const k = adayKonumu(a);
          return k ? [{ id: a.place_id, konum: k }] : [];
        }),
        bugunCizgileri,
      }),
    [hal, gunler, duraklar, mekanlar, bugunGun, konum, verisi.otel, yakinAdaylar, bugunCizgileri],
  );
  // #532 KK1: kadraj boşsa şehir merkezi (zoom 13).
  const haritaMerkezi = ustHarita.sigdir[0] ?? konumu(seyahat) ?? ustHarita.pinler[0]?.konum ?? { lat: 39.0, lng: 35.0 };
  // #522 2. inceleme 1: sayaç Bugünün planı ile aynı tanımı kullanır (otomatik geçilen durak da gezildi).
  const sayac = durakSayaci(bugunKartlari);
  const altSatir = baslikAltSatiri({ seyahat, mod, an, bugunIndex: mod === 'gezi' ? bugunIndex : null, bugunTarih: bugunGun?.date ?? null, ...sayac });

  // KK3: gezi modunda bugünün en son varılan durağına varmış kişiler (grup konum verisi; yeni veri yok).
  const varis = (() => {
    if (mod !== 'gezi') return null;
    const sira = new Map(bugunAktif.map((d, i) => [d.place_ref, i]));
    const varanlar = new Map<string, string>();
    for (const g of grup) if (g.varis && sira.has(g.varis.mekanId)) varanlar.set(g.uye.user_id, g.varis.mekanId);
    const benimDurak = buradaId ? bugunAktif.find((d) => d.id === buradaId) : undefined;
    if (benId && benimDurak) varanlar.set(benId, benimDurak.place_ref);
    if (varanlar.size === 0) return null;
    const son = [...varanlar.values()].sort((x, y) => (sira.get(y) ?? 0) - (sira.get(x) ?? 0))[0];
    const kimler = new Set([...varanlar].filter(([, m]) => m === son).map(([u]) => u));
    return { mekanId: son, kimler };
  })();
  const kisiYuzleri: KisiYuzu[] = (() => {
    const sirali = [...uyeListesi].sort((x, y) => Number(y.user_id === benId) - Number(x.user_id === benId));
    const liste = sirali.length > 0 ? sirali : benUye ? [benUye] : [];
    return liste.map((u) => ({ id: u.user_id, ad: u.display_name, foto: u.photo_url ?? null, vardi: !!varis?.kimler.has(u.user_id) }));
  })();
  const varanMetni = varis
    ? varanlarMetni({ varanlar: uyeListesi.filter((u) => varis.kimler.has(u.user_id)), benId, yerAdi: adiYaDaKategori(varis.mekanId) || null })
    : null;
  const kisilerSag = varanMetni ?? kisiAdlari(uyeListesi, benId);

  // KK4: sohbet ipucu yalnız grupta; açık oylama ya da okunmamış son mesaj, ikisi de yoksa satır yok.
  // #522 2. inceleme 2: boş dize de yedek ada düşer.
  const adBul = (uid: string | null) => uyeListesi.find((u) => u.user_id === uid)?.display_name?.trim() || t('seyahatV7.adsiz');
  const ipucu =
    uyeListesi.length > 1
      ? acikOylama && oylamaMesaji
        ? { kim: adBul(acikOylama.olusturan), metin: t('seyahatV7.oylamaActi', { soru: acikOylama.soru }) }
        : (okunmamis.data ?? 0) > 0 && sonMesaj
          ? { kim: adBul(sonMesaj.user_id), metin: sonMesaj.metin.trim() || t('seyahatV7.yeniMesaj') }
          : null
      : null;

  // #737 KK1: "Nasıl gidelim?" — yol ayarları okunabiliyorsa ve kalkış şehri seyahatin şehrinden farklıysa (plan modunda).
  const yol = useYolGirisi(seyahat);

  // KK5 gövdeleri.
  const gunSatirlari: GunSatiriV7[] = kartlar.map((k) => ({ id: String(k.gun.index), renk: k.renk, ...gunSatiri(k) }));
  const atananlar = useMemo(() => new Set(duraklar.map((d) => d.place_ref)), [duraklar]);
  const gunsuz = mekanlar.filter((m) => !atananlar.has(m.id)).length;
  // #522 inceleme 3: duraktayken (`buradasin`) Şimdi bir sonraki durağı gösterir; durak kalmadıysa bölüm yok.
  const simdiKart = simdiHedefi(odak, sonraki);
  const simdiSonraki = simdiKart ? sonrakiKart(bugunKartlari, simdiKart.durakId) : null;
  const simdiAlt = (() => {
    if (!simdiKart) return null;
    const parca: string[] = [];
    if (simdiKart.varisDk !== null) parca.push(t('seyahatV7.oradaOl', { saat: saatEkli(dakikaSaat(simdiKart.varisDk), 'bulunma') }));
    if (simdiSonraki) parca.push(t('seyahatV7.sonra', { saat: simdiSonraki.varisDk !== null ? dakikaSaat(simdiSonraki.varisDk) : '', ad: simdiSonraki.ad }).replace('  ', ' '));
    return parca.length > 0 ? parca.join(' · ') : null;
  })();
  const simdiDk = (() => {
    if (!konum || !simdiKart?.konum) return simdiKart?.gelis?.dk ?? null;
    // #1267 KK1: araç bacağında gün programıyla aynı tahmin.
    const sn = simdiKart.gelis?.mod === 'taksi' ? kestirimAracSn(konum, simdiKart.konum) : kestirimYuruyusSn(konum, simdiKart.konum);
    return Math.max(1, Math.ceil(sn / 60));
  })();
  // #580 KK4 · KK5: gecikme Plan'daki hesapla (#140 KK10, yalnız konum açıkken); 15 dk'yı geçince Şimdi'nin üstünde bant ve
  // alt satır "Planda 14:10 · şimdi 14:35'te varırsın". "Saatleri kaydır" Plan'daki kaydırmayı yazar; yazılırken bant gizli,
  // yazılınca program yeniden hesaplanır ve gecikme kalkar.
  const geriKalma = mod === 'gezi' ? geriKalmaHesapla({ prog, konum, gunDurak: bugunDuraklari, buradaId: konum ? buradaId : null, tz: seyahat.tz }) : null;
  const [kaydiriliyor, setKaydiriliyor] = useState<string | null>(null);
  const gecikmeDk = geriKalma && kaydiriliyor !== geriKalma.hedefId && gecikmeBandiGorunur(geriKalma.dk) ? geriKalma.dk : null;
  const saatleriKaydir = () => {
    if (!geriKalma || !bugunGun || kaydiriliyor) return;
    const y = kaydirmaYazimi(geriKalma, bugunGun, seyahat.tz, benId);
    setKaydiriliyor(geriKalma.hedefId);
    const bitti = { onError: kaydedilemedi, onSettled: () => setKaydiriliyor(null) };
    if (y.tur === 'durak') durakGuncelle.mutate({ id: y.id, completed_at: y.completed_at, completed_by: y.completed_by, auto_completed: false }, bitti);
    else gunGuncelle.mutate({ id: y.id, start_time: y.start_time }, bitti);
  };
  const simdiAltSatiri = simdiKart && gecikmeDk !== null && simdiKart.varisDk !== null ? gecikmeliSimdiAlti(simdiKart.varisDk, gecikmeDk) : simdiAlt;
  // #329 KK4 (kanvas 24b-B): sıradaki durağın konumu yok — kalan yol yok, Yol tarifi adla (ad yoksa pasif), Buradayım.
  const simdiKonumsuz = !!simdiKart && !simdiKart.konum;
  const simdiMekan = simdiKart ? mekanIle.get(simdiKart.mekanId) : undefined;
  const simdiAdVar = !!simdiMekan && !!bilinen.ad(simdiMekan);

  // #522 inceleme 1 + 2. inceleme 1: Şimdi'nin durağında kesilir; en çok 3 satır (son gezilenler + sıradaki).
  const planSatirlari: PlanSatiriV7[] = bugununPlaniSatirlari(bugunKartlari, simdiKart?.durakId ?? null)
    .map((k) => ({
      id: k.durakId,
      ad: k.ad,
      gezildi: gezildiMi(k),
      sira: k.numara,
      renk: gunRengi(bugunGun?.index ?? 1),
      alt: gezildiMi(k)
        ? k.varisDk !== null
          ? t('seyahatV7.gezildi', { saat: dakikaSaat(k.varisDk) })
          : t('seyahatV7.gezildiSaatsiz')
        : [k.varisDk !== null ? dakikaSaat(k.varisDk) : null, sureMetni(k.dakika)].filter(Boolean).join(' · '),
    }));
  // ---------------------------------------------------------------- #580 KK1–KK3: durak çekmecesi
  const cekmeceKart = cekmeceDurakId ? (bugunKartlari.find((k) => k.durakId === cekmeceDurakId) ?? null) : null;
  const cekmeceSimdi = !!cekmeceKart && cekmeceKart.durakId === simdiKart?.durakId;
  const yarin = yarinHedefi(gunler, bugunGun);
  const cekmeceyiAc = (durakId: string) => {
    setCekmeceDurakId(durakId);
    setCekmeceAcik(true);
  };
  const cekmeceyiKapat = () => setCekmeceAcik(false);
  // KK2: Gezdim → gezildi (Plan'daki "Tamamlandı" ile aynı yazım); sıradaki durak program yeniden hesaplanınca Şimdi'ye gelir.
  // Gezildi görünen durakta (kayıtlı ya da kendiliğinden geçilmiş) "Gezilmedi say" durağı gezilmemiş yapar (`gezdimEylemi`).
  const gezdimKarari = (k: DurakKarti) => gezdimEylemi(k, { an: new Date(), benId });
  const gezdim = (k: DurakKarti) => {
    cekmeceyiKapat();
    // #629 KK6: iyimser — satır hemen gezildi görünür; hata olursa geri döner ve bildirim çıkar.
    durakGuncelle.mutate({ ...gezdimKarari(k).yazim, iyimser: true }, { onError: kaydedilemedi });
  };
  const atla = (k: DurakKarti) => {
    cekmeceyiKapat();
    durakGuncelle.mutate({ id: k.durakId, skipped: true }, { onError: kaydedilemedi });
  };
  const yarinaTasi = (k: DurakKarti) => {
    if (!yarin) return;
    cekmeceyiKapat();
    durakTasi(k, yarin);
  };
  const cikar = (k: DurakKarti) => {
    cekmeceyiKapat();
    // #599 KK2: aynı anda iki bant yok.
    setBildirim(null);
    setEklendiBildirimi(null);
    geriAlinabilir.cikar(k.durakId, k.ad);
  };
  const cekmeceYolDk = cekmeceKart ? (cekmeceSimdi ? simdiDk : (cekmeceKart.gelis?.dk ?? null)) : null;

  const guneEkle = useGuneEkle(seyahat.id);
  const eklemeyiGeriAlMut = useGunEklemesiniGeriAl(seyahat.id);
  const adayAdi = (a: YakinAday) => (a.kaynak === 'liste' ? adiYaDaKategori(a.mekan.id) : a.ad);
  const eklenmediSay = (placeId: string) => {
    setEklenenler((e) => {
      const y = new Set(e);
      y.delete(placeId);
      return y;
    });
    setSabitYakinAdaylar((m) => {
      const y = new Map(m);
      y.delete(placeId);
      return y;
    });
  };
  // #539 inceleme 2 (Yer ekle'deki #599 KK6 / #621 KK2 gibi): eklemeler sıraya girer; her güne son verilen `order_key` tutulur ve
  // sonraki ekleme onun ardına düşer (eldeki durak listesi eski kalsa da art arda iki + aynı anahtarı almaz).
  const eklemeKuyrugu = useRef<Promise<unknown>>(Promise.resolve());
  const sonVerilen = useRef(new Map<string, string>());
  // #532 KK2: + soru sormadan bugünün sonuna ekler; satır ✓. #539 KK1: bildirim Yer ekle'deki gibi (#598, aynı `GeriAlBandi`)
  // "{ad} bugüne eklendi · Geri al"; 4 sn. KK2: yer bu eklemeyle listeye girip güne atama düşerse "{ad} listeye eklendi, güne
  // eklenemedi." `mutateAsync`: art arda iki + basılırsa iki eklemenin de sonucu işlenir.
  const bugunaEkle = (placeId: string) => {
    const a = yakinAdaylar.find((y) => y.place_id === placeId);
    // #536 inceleme 5: çift dokunuşta ikinci ekleme yok.
    const yeniden = guneBekleyen.has(placeId);
    if (!a || !bugunGun || (eklenenler.has(placeId) && !yeniden)) return;
    bekleyeniDegistir(placeId, false);
    // #539 inceleme 1 (Yer ekle'deki #599 KK2 gibi): açık "Günden çıkar" bandı + ile kapanır, bekleyen çıkarma kesinleşir; aynı
    // anda iki bant yok, ekleme bildirimi görünür.
    if (geriAlinabilir.simdikiBant()) geriAlinabilir.kapat();
    setEklenenler((e) => new Set(e).add(placeId));
    setSabitYakinAdaylar((m) => new Map(m).set(placeId, { aday: a, sira: yakinAdaylar.indexOf(a) }));
    const ad = adayAdi(a);
    const gun = bugunGun;
    const gunDuraklari = bugunDuraklari;
    const is = eklemeKuyrugu.current
      .catch(() => undefined)
      .then(async () => {
        const istek =
          a.kaynak === 'liste'
            ? { mekan: a.mekan, gunId: gun.id, gunDuraklari }
            : { yer: { place_id: a.place_id, yerId: a.yerId, primary_type: a.tip, lat: a.lat, lng: a.lng }, gunId: gun.id, gunDuraklari };
        const ekleme = await guneEkle.mutateAsync({ ...istek, sonrasi: sonVerilen.current.get(gun.id) });
        sonVerilen.current.set(gun.id, ekleme.orderKey);
        return ekleme;
      });
    eklemeKuyrugu.current = is;
    is.then((ekleme) => {
      // #599 değişiklik 1 gibi: ekleme sürerken açılan "Günden çıkar" bandı kalır (kullanıcı bir şey yapmadan çıkarma
      // kesinleşmez); bu eklemenin bildirimi gösterilmez, satır ✓ kalır.
      if (geriAlinabilir.simdikiBant()) return;
      setBildirim(null);
      setEklendiBildirimi((o) => ({ metin: t('kesfet.bugunEklendi', { ad }), ad, ekleme, placeId, sayac: (o?.sayac ?? 0) + 1 }));
    }).catch((e: unknown) => {
      // #702 KK1: yer bu eklemeyle listeye girdiyse (Yer ekle'deki gibi) yer listede, satır ✓ kalır; diğer hatalarda satır +'ya döner.
      const listeyeGirdi = e instanceof GuneEklenemedi && e.listeyeGirdi;
      // Yeniden denemede yer zaten listede (bu dokunuşla girmedi) ama satır yine ✓ kalır, yine denenebilir.
      if (listeyeGirdi || (yeniden && e instanceof GuneEklenemedi)) bekleyeniDegistir(placeId, true);
      else eklenmediSay(placeId);
      // Aynı anda iki bant yok; hata görünür kalsın.
      setEklendiBildirimi(null);
      // #702 KK2: yer zaten listedeyse güne atama hatası Yer ekle'deki metinle ("Güne eklenemedi. Tekrar dene.").
      setBildirim(listeyeGirdi ? t('kesfet.listeyeEklendiGuneEklenemedi', { ad }) : e instanceof GuneEklenemedi ? t('kesfet.guneEklenemedi') : t('geziSayfasi.kaydedilemedi'));
    });
  };
  // #539 KK1: "Geri al" — bu eklemenin durağı günden çıkar; mekan satırı yalnız bu ekleme listeye soktuysa silinir (önceden
  // listedeyse kalır). Satır yeniden + olur.
  const eklemeyiGeriAl = () => {
    const b = eklendiBildirimi;
    if (!b) return;
    setEklendiBildirimi(null);
    eklemeyiGeriAlMut
      .mutateAsync(b.ekleme)
      .then(() => eklenmediSay(b.placeId))
      .catch(() => setBildirim(t('kesfet.geriAlinamadi')));
  };

  const yakinSatirlari = yakinAdaylar.map((a) => ({
    id: a.place_id,
    ad: adayAdi(a),
    foto: null,
    alt: [a.ilKategori ? kategoriAdi(a.ilKategori) : kategoriEtiketi(a.tip), a.mesafeM !== null ? mesafeMetni(Math.round(a.mesafeM / 10) * 10) : null].filter(Boolean).join(' · '),
  }));
  // #532 KK4: "Tümü ›" ve "Bugüne yer ekle ›" Yer ekle'yi bugün seçili açar. #579 KK4: Yol tarifi'nin altındaki satır da.
  const bugunYerEkle = () => sekme('kesfet', bugunGun ? { gun: String(bugunGun.index) } : {});

  return (
    <View style={s.ekran}>
      <ScrollView contentContainerStyle={{ paddingBottom: 28 }} showsVerticalScrollIndicator={false}>
        <UstHarita
          merkez={haritaMerkezi}
          pinler={ustHarita.pinler}
          cizgiler={ustHarita.cizgiler}
          sigdir={ustHarita.sigdir}
          onHarita={() => plan(hal === 'plan' ? { harita: '1' } : { gun: String(bugunGun?.index ?? 1), harita: '1' })}
          onGeri={() => kesfeteDon(kokGezinme.getRootState() as Parameters<typeof kesfeteDon>[0])}
          onPaylas={hesapli ? () => setPaylasimKaynagi('menu') : undefined}
          onMenu={() => setMenuAcik(true)}
        />
        {cevrimdisi ? (
          <View style={s.serit}>
            <CevrimdisiSeridi guncellendi={guncellendi} tz={seyahat.tz} an={an} />
          </View>
        ) : null}
        <Baslik ad={seyahatAdi(seyahat)} alt={altSatir} kaynak={kaynakMetni} />
        <KisilerSatiri kisiler={kisiYuzleri} sag={kisilerSag} sagYesil={!!varanMetni} onCagir={davet.paylas} onYuzler={() => setGrupAcik(true)} pasif={cevrimdisi} />
        {/* #1562: adası olan ilde 3B haritaya geçiş (normal harita yerinde kalır). Kanvas karşılığı "tasarım bekliyor". */}
        {adaIli(seyahat.city_label) ? (
          <View style={s.bolum}>
            <ArtiSatiri metin={t('ada.satir')} onPress={() => router.push({ pathname: '/seyahat/[id]/ada', params: { id: seyahat.id, il: adaIli(seyahat.city_label) ?? '' } })} />
          </View>
        ) : null}
        {ipucu ? <SohbetIpucu kim={ipucu.kim} metin={ipucu.metin} onPress={sohbeteGit} /> : null}
        {hatirlatmaVakti(seyahat, an) && mod === 'gezi' ? (
          <View style={s.serit}>
            <HatirlatmaSatiri ozet={hOzet} k={kisiler} ibanlar={ibanlar.data} onBakiyeler={bakiyeler} seyahatId={seyahat.id} kenarsiz />
          </View>
        ) : null}

        {hal === 'gezi' ? (
          <>
            {/* #579 KK4 (kanvas `Dalga1_GeziModu`): Yol tarifi'nin hemen altında "Bugüne yer ekle", gün boyu her zaman. Şimdi yoksa
                (bugünün durakları bitti) satır aynı yerde tek başına. */}
            {simdiKart ? (
              <SimdiV7
                etiket={
                  // #329 inceleme 5 (kanvas 24b-B "ŞİMDİ · … 11:03’te"): konumsuz durakta kalan yol yok; planlanan saat kalır.
                  simdiKonumsuz && simdiKart.varisDk !== null
                    ? t('seyahatV7.simdiSaat', { saat: saatEkli(dakikaSaat(simdiKart.varisDk), 'bulunma') }).toLocaleUpperCase('tr-TR')
                    : simdiEtiketi(simdiDk, simdiKart.gelis?.mod === 'taksi')
                }
                ad={simdiKart.ad}
                alt={simdiAltSatiri}
                onYolTarifi={() => yolTarifi(simdiKart)}
                onBugunEkle={bugunYerEkle}
                gecikme={gecikmeDk !== null ? { metin: gecikmeMetni(gecikmeDk), onKaydir: saatleriKaydir, pasif: cevrimdisi } : null}
                konumsuz={
                  simdiKonumsuz
                    ? { onBuradayim: () => buradayim(simdiKart), buradayimMesgul: buradayimYaziliyor === simdiKart.durakId, buradayimPasif: cevrimdisi, yolTarifiPasif: !simdiAdVar }
                    : null
                }
              />
            ) : (
              <View style={s.bolum}>
                <ArtiSatiri metin={t('seyahatV7.bugunYerEkleSatiri')} onPress={bugunYerEkle} />
              </View>
            )}
            {/* #242 KK1–KK3 (kanvas 23d-A · B): izin sorulmadıysa ya da reddedildiyse Bugün kartının altında tek satır. */}
            {konumIzni === 'sorulmadi' || konumIzni === 'reddedildi' ? (
              <View style={s.serit}>
                <KonumIzniSatiri izin={konumIzni} onIzinVer={konumIzniIste} onAyarlar={konumAyarlari} />
              </View>
            ) : null}
            <View style={s.bolum}>
              <BolumBasligi baslik={t('seyahatV7.bugununPlani')} baglanti={t('seyahatV7.planiAc')} onBaglanti={() => plan({ gun: String(bugunGun?.index ?? 1) })} />
              {/* #926 KK5 (#904 KK3 "gün başlığında"): not gün başlığının altında. */}
              {yolCizgisiNotu ? <Text style={s.yolNotu}>{t('program.yolCizgisiHata')}</Text> : null}
              <BugununPlaniV7 satirlar={planSatirlari} onSatir={cekmeceyiAc} />
              {/* #579 KK4: "Bugüne yer ekle" artık hep yukarıda; aday yoksa "Yakında, bugüne ekle" bölümü çıkmaz (aynı eylem iki yerde
                  olmasın; #536 inceleme 1'deki tek satırın yerini o aldı). */}
              {yakindaAcik && yakinSatirlari.length > 0 && bugunGun ? (
                <>
                  <BolumBasligi baslik={t('seyahatV7.yakindaBugune')} baglanti={t('seyahatV7.tumu')} onBaglanti={bugunYerEkle} />
                  <BugunBosV7 yerler={yakinSatirlari} eklenenler={eklenenler} guneBekleyen={guneBekleyen} onEkle={bugunaEkle} pasif={cevrimdisi} />
                </>
              ) : null}
            </View>
          </>
        ) : hal === 'bos' ? (
          <View style={s.bolum}>
            <BolumBasligi baslik={t('seyahatV7.bugunBos')} baglanti={sehir ? t('seyahatV7.rehber') : undefined} onBaglanti={() => router.push({ pathname: '/seyahat/[id]/rehber', params: { id: seyahat.id } })} />
            {/* #522 inceleme 4 + 2. inceleme 4: öneri yoksa, şehir bilinmiyorsa ya da bugünün günü yoksa tek satır. #599 KK3: gezi
                modundaki `ArtiSatiri` ile aynı biçim ve metin (#579 KK4). */}
            {yakinSatirlari.length > 0 && bugunGun ? (
              <BugunBosV7 yerler={yakinSatirlari} eklenenler={eklenenler} guneBekleyen={guneBekleyen} onEkle={bugunaEkle} pasif={cevrimdisi} />
            ) : (
              <ArtiSatiri metin={t('seyahatV7.bugunYerEkleSatiri')} onPress={bugunYerEkle} />
            )}
          </View>
        ) : (
          <>
            {gorunenAdim && metin ? (
              <SiradakiAdimV7 baslik={metin.baslik} dugme={metin.dugme} mesgul={gorunenAdim.tur === 'planKur' && gorunenAdim.mekanSayisi > 0 && planUygula.isPending} onPress={() => void adimEylemi(gorunenAdim)} pasif={cevrimdisi} />
            ) : null}
            <View style={s.bolum}>
              <BolumBasligi baslik={t('seyahatV7.gunler')} baglanti={gunSatirlari.length > GUN_SINIRI ? t('seyahatV7.planiAc') : undefined} onBaglanti={() => plan()} />
              {/* #1089: gün kartı Plan'daki gibi düzenleme görünümünü açar (bugün hariç; o gün detayı). */}
              <GunlerV7 satirlar={gunSatirlari.slice(0, GUN_SINIRI)} onGun={(gun) => plan({ gun, duzenle: '1' })} />
              <ListemSatiriV7 alt={gunsuz > 0 ? t('seyahatV7.listemGunsuz', { n: gunsuz }) : null} onPress={() => listemiAc()} />
              {/* #869 KK10: gezi öncesi modunda görünür çanta girişi (bitmiş gezide yok). */}
              {mod === 'plan' ? <CantaGirisi seyahatId={seyahat.id} /> : null}
              {yol.gorunur ? (
                <YolGirisSatiri
                  alt={yol.kalkis ? t('yol.girisAlt', { kalkis: yol.kalkis.ad, varis: yol.varis }) : null}
                  onPress={() => router.push({ pathname: '/seyahat/[id]/yol', params: { id: seyahat.id } })}
                />
              ) : null}
            </View>
          </>
        )}
      </ScrollView>

      {geriAlinabilir.bekleyen ? (
        <GeriAlBandi metin={geriAlinabilir.bekleyen.metin} olay={geriAlinabilir.bekleyen} onGeriAl={geriAlinabilir.geriAl} />
      ) : eklendiBildirimi ? (
        // #539 KK1: Yer ekle'deki bildirimle aynı (kanvas `Dalga1_BuguneEkle`): uzun adda yalnız ad kesilir.
        <GeriAlBandi metin={eklendiBildirimi.metin} kesilen={eklendiBildirimi.ad} olay={eklendiBildirimi.sayac} onGeriAl={eklemeyiGeriAl} alt={12} yazili />
      ) : bildirim ? (
        <BildirimKatmani style={s.bildirim} pointerEvents="none">
          <Text style={s.bildirimMetin}>{bildirim}</Text>
        </BildirimKatmani>
      ) : null}

      <GeziMenusu
        acik={menuAcik}
        onKapat={() => setMenuAcik(false)}
        seyahat={seyahat}
        gunler={gunler}
        duraklar={duraklar}
        sahip={benUye?.role === 'owner'}
        uyeSayisi={uyeListesi.length}
        onHata={setBildirim}
        onPaylas={hesapli ? () => setPaylasimKaynagi('menu') : undefined}
      />
      {hesapli ? (
        <PaylasimCekmecesi
          acik={paylasimAcik}
          onKapat={() => setPaylasimKaynagi(null)}
          seyahat={seyahat}
          benimAdim={benUye?.display_name ?? null}
          gunSayisi={gunler.length}
          durakSayisi={duraklar.length}
          // #530 inceleme 5: üye listesi gelmeden null; "Linki gönder" pasif kalır (mesaj kişi sayısız gitmesin).
          // #530 inceleme 3: liste gelene kadar düğme pasif; liste hata verirse mesaj kişi sayısı olmadan gider (1 = sayı yazılmaz).
          kisiSayisi={uyeler.data ? uyeListesi.length || 1 : uyeler.isError ? 1 : null}
          kisiKip={paylasimKipi}
          kaynak={paylasimKaynagi ?? 'menu'}
          onArkadasEkle={() => setGrupAcik(true)}
          cevrimdisi={cevrimdisi}
        />
      ) : null}
      <DurakCekmecesi
        acik={cekmeceAcik && !!cekmeceKart}
        onKapat={cekmeceyiKapat}
        durak={cekmeceKart ? { numara: cekmeceKart.numara, ad: cekmeceKart.ad, alt: cekmeceAltSatiri(cekmeceKart, cekmeceSimdi), renk: gunRengi(bugunGun?.index ?? 1) } : null}
        gezdim={cekmeceKart ? gezdimKarari(cekmeceKart) : { metin: '', geriAl: false }}
        yolAlt={yolAltSatiri(cekmeceYolDk, cekmeceKart?.gelis?.mod === 'taksi')}
        yarinAlt={yarinAltSatiri(yarin)}
        yarinPasif={!yarin}
        pasif={cevrimdisi}
        onGezdim={() => cekmeceKart && gezdim(cekmeceKart)}
        onYolTarifi={() => cekmeceKart && yolTarifi(cekmeceKart)}
        onAtla={() => cekmeceKart && atla(cekmeceKart)}
        onYarina={() => cekmeceKart && yarinaTasi(cekmeceKart)}
        onCikar={() => cekmeceKart && cikar(cekmeceKart)}
      />
      <GrupPenceresi acik={grupAcik} onKapat={() => setGrupAcik(false)} seyahat={seyahat} uyeler={uyeListesi} mekanlar={mekanlar} />
      <ProfilOnayi acik={davet.onayAcik} onKapat={davet.onayKapat} onGonder={davet.onayla} />
      <KatilimSayfasi
        acik={karsilamaAcik && !!uyeler.data}
        seyahat={seyahat}
        uyeler={uyeListesi}
        davetEden={davetEden}
        gunSayisi={gunler.length}
        mekanSayisi={mekanlar.length}
        onProgram={() => {
          setKarsilamaAcik(false);
          plan();
        }}
        onMekanEkle={() => {
          setKarsilamaAcik(false);
          sekme('kesfet');
        }}
      />
      <HarcamaFormu acik={harcamaFormu} onKapat={() => setHarcamaFormu(false)} seyahat={seyahat} uyeler={uyeListesi} onBildirim={setBildirim} />
    </View>
  );
}

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.zemin },
  serit: { paddingTop: 12, paddingHorizontal: 16 },
  bolum: { paddingHorizontal: 16 },
  // #904 KK3: Plan haritasındaki not satırıyla aynı (`program.tsx` uyariMetin: 11 normal, ikincil). #926 KK5: `bolum` içinde (yan
  // boşluk oradan).
  yolNotu: { fontFamily: yazi.normal, fontSize: 11, color: renk.ikincil, paddingTop: 6 },
  bildirim: { position: 'absolute', left: 20, right: 20, bottom: 16, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14, backgroundColor: renk.metin },
  bildirimMetin: { fontFamily: yazi.yari, fontSize: 14, color: renk.zemin, textAlign: 'center' },
});
