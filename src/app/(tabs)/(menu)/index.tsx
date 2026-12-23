import { router, useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { KartKaydirici } from '@/components/anasayfa/KartKaydirici';
import { KESFET_KART_YERI, KesfetBaslikIskeleti, KesfetKartIskeleti, KesfetProfilIskeleti, KesfetRafIskeleti } from '@/components/anasayfa/KesfetIskeleti';
import { ArkadasRotalari, RafV9 } from '@/components/anasayfa/RafV9';
import { GeziOncesiKarti, GeziSirasiKarti, GeziYokKarti, KartYerTutucu } from '@/components/anasayfa/SeyahatKarti';
import { DavetKarti } from '@/components/davet/DavetKarti';
import { GeriAlBandi } from '@/components/listem/GeriAlBandi';
import { Avatar } from '@/components/ui/Avatar';
import { Buton } from '@/components/ui/Buton';
import { Ikon } from '@/components/ui/Ikon';
import { KisaBildirim, useBantVarkenBeklet, useGelenBildirim, useKisaBildirim } from '@/components/ui/KisaBildirim';
import { LogoYazi } from '@/components/ui/Logo';
import { kesfetRaflari, type Raf as RafVerisi } from '@/features/anasayfa/raflar';
import { karsilamaKapaklari, useKarsilamaKapagi } from '@/features/anasayfa/karsilama';
import { bugunSatiri, geziOncesiAlt, kartGenisligi, kartSeyahatleri, kartYuzleri, seyahatKapagi, yedekKapak } from '@/features/anasayfa/v9';
import { useArkadasPaylasimlari } from '@/features/arkadaslar/sorgular';
import { ANA_KUTU_YUKSEKLIK, KUR_KILIT_MS, OLCU_BEKLEME_MS, type GecisTuru } from '@/features/geziKur/gecis';
import { bekleyenPaylasimiOku, bekleyenPaylasimiSil } from '@/features/paylasim/alici';
import { bekleyenHaziriAl, hazirGeziHedefi } from '@/features/paylasim/hazir';
import { bekleyenDavetiOku, bekleyenDavetiSil, useDavetKarsilama, useDavetKarsilandi } from '@/features/davet/sorgular';
import { useDavetEylemleri } from '@/features/davet/uygulamaIci';
import { useKesfetAkisi, type AkisGezisi } from '@/features/icerik/kesfetAkisi';
import { useSehirKapaklari, type SehirKapagi } from '@/features/icerik/sehirKapaklari';
import { olayYaz } from '@/features/icerik/sorgular';
import { useProfil } from '@/features/profil/sorgular';
import { acilisDurumu, siniflandir } from '@/features/seyahatler/siniflandir';
import { useSeyahatler } from '@/features/seyahatler/sorgular';
import { seyahatAdi } from '@/features/sihirbaz/sihirbaz';
import { yeniGirisNo } from '@/features/sihirbaz/girisler';
import { t } from '@/i18n';
import { useAnaSayfaBolumleri } from '@/lib/anaSayfa';
import { ACILIS_BEKLEME_MS, acilisKarariAcik, acilisKarariAl, acilisKarariniKapat, acilisKarariniYenile, useArkaPlandaKurulumBekcisi } from '@/lib/acilis';
import { useOturum } from '@/lib/oturum';
import type { SeyahatOzet } from '@/lib/tipler';
import { aktifMi } from '@/lib/zaman';
import { anaV5, renk, yazi } from '@/theme';
import { EGRI, hareketiAzaltMi, SURE } from '@/ui/hareket';
import { IskeletIcerik, IskeletKapsayici, sorgularBekleniyor, useBolumIskelette, useIskelet } from '@/ui/Iskelet';

/**
 * #361 ana sayfa v5 (UX önerileri kanvası, "#358 Ana sayfa v5 · harman": `Ana_v5_Yok` · `Ana_v5_Var` · `Ana_v5_Bitti`): tek
 * ana sayfa. Üstte logo, ♥ Kaydettiklerim, "+ Seyahat", profil (KK2); bitmemiş en yakın seyahat için "Planlamaya devam"
 * satırı (KK3) ya da gezi bitince "Harcamaları kapat" (KK4); düz arama (KK5, yerel süzgeç, Google yok); amaç sekmeleri (KK6);
 * tek sütun hazır gezi kartları (KK7). Bayrak (`KESFET_AKISI`) ve eski iki ana sayfa kalktı (KK1).
 * #406 (kanvas `Ana_v6_Kesfet`): sıra üst satır · arama · Planlamaya devam · banner · raflar; amaç sekmeleri ve tek sütun
 * liste kalktı. Banner ve raflar BO'nun yayınladığı bölümlerden (`ana_sayfa_gorunen`); yayında raf yoksa amaç rafları.
 * #137: giriş öncesi görülen davet → /r/{token}; web'de katılıp uygulamayı ilk açan → doğrudan seyahat.
 * #275 (kanvas 29a): alt menü yok. Üst çubukta sağda Ara · ♥ Kaydettiklerim · Profil (44 px, köşe 14); altta yüzen
 * [+ Yeni seyahat]. Seyahat silinip buraya dönülünce kısa bildirim.
 * #276 KK2: açılış kuralı — gezi günündeki kullanıcı oturumda bir kez doğrudan Gezi sayfasına iner (`src/lib/acilis.ts`).
 * #569 v9 (kanvas "Ana sayfa v9 · ONAYLI": `Ana_v9_GeziOncesi` · `_GeziSirasi` · `_GeziYok`; `Ana_v6_Kesfet` ve `Ana_v5_*`
 * yerine): üstte logo ve profil yuvarlağı (KK1); kayan seyahat kartları ya da "Sıradaki rota neresi?" kartı (KK2–KK5);
 * "Nereye gitmek istersin?" kutusu (KK7); "Arkadaşlarının
 * rotaları" ve BO rafları (KK8). Banner, Planlamaya devam ve Harcamaları kapat kanvasta yok, kalktı.
 * #597 (UX önerileri kanvası, `Ana_v9_Kaydettiklerim` ve "Kaydettiklerim girişi notları (#597)"): üst çubukta profil
 * yuvarlağının solunda çizgi ♥ → Kaydettiklerim. Yalnız Keşfet'te; Gezilerim ve Arkadaşlar'da yok.
 * #573 KK2 (kanvas `Davet_v1_AnaSayfa`): bekleyen uygulama içi davet varsa şeridin ilk kartları davet kartlarıdır; seyahat
 * kartları (ya da gezisi olmayan kart) yanında kalır. Hayır → kart kalkar, altta 5 sn "Daveti geri çevirdin · Geri al".
 * #753 (Ece 30 Kasım; kanvas r34, not `nAra16`): "+ Yeni gezi oluştur" satırı ve ana sayfadaki arama sonuçları kalktı.
 * "Nereye gitmek istersin?" kutusu aynı görünür ama düğmedir: Kur v11'i açar (eski "Yeni gezi oluştur"un yolu), `ana_kur_ac`.
 * #1000 KK2 · KK3 (kanvas r49 `Iskelet_v49_Kesfet`): açılış kararı ve ekranın bütün sorguları 300 ms'de bitmezse iskelet;
 * hepsi bitince tek seferde kalkar, içerik yerinde solarak gelir. Logo, ♥, arama alanı ve alt menü beklerken de gerçek.
 * Ürün cevapları (2 Aralık): başlık yeri blok (1), menü yalnız gerçek Gezi yönlendirmesinde gizli (2), en çok 3 sn tek parça (3),
 * sayfa noktalarının yeri tutulmaz (4).
 */
export default function AnaSayfa() {
  const profil = useProfil();
  const seyahatler = useSeyahatler();
  const akis = useKesfetAkisi();
  // #895 KK3: kapaklar taslak şehirlerden de (yalnız kapak alanları).
  const sehirler = useSehirKapaklari();
  const bolumler = useAnaSayfaBolumleri();
  const paylasimlar = useArkadasPaylasimlari();
  const ekran = useWindowDimensions().width;

  const { session, hesapli } = useOturum();
  const gelenBildirim = useGelenBildirim();
  // #291 KK6: aşağı çekip yenileme gezileri de çeker; veri varken yenileme hata verirse kartlar kalır ve bir kez
  // "Güncellenemedi".
  const bildirim = useKisaBildirim();
  const davet = useDavetEylemleri(bildirim.goster);
  // #607 KK5: "Geri al" bandı sürerken gelen bildirim (ör. önceki reddin düşmesi) bant kapanınca gösterilir.
  useBantVarkenBeklet(bildirim.askida, !!davet.bekleyen);
  const yenile = () =>
    Promise.all([
      seyahatler.refetch(),
      davet.yenile(),
      bolumler.refetch(),
      paylasimlar.refetch(),
      akis.refetch().then((r) => {
        if (r.isError && r.data) bildirim.goster(t('kesfetAkisi.guncellenemedi'));
      }),
    ]);
  // #633: doğrudan `/profil` ya da `/yeni` ile açılışta altta kurulan Keşfet, açılan ekranın üstüne Gezi itmez (etkilerden önce).
  useArkaPlandaKurulumBekcisi();
  // #137: giriş öncesi görülen davet → /r/{token}; web'de katılıp uygulamayı ilk açan → doğrudan seyahat (KK2). İkisi de
  // bilinene kadar yükleniyor gösterilir (ilk açılış ekranı bir an görünüp kaybolmasın); geçişler tek seferlik replace.
  const [bekleyenDavet, setBekleyenDavet] = useState<null | undefined>(undefined);
  useEffect(() => {
    bekleyenDavetiOku().then((token) => {
      if (token) {
        // #283 inceleme 2 · 1: davetle gelen bu oturumda açılış kuralına girmez; katılıp "‹ Keşfet"e basınca ana ekran sıfırdan
        // kurulsa da Gezi'ye geri atılmaz.
        acilisKarariniKapat();
        router.replace({ pathname: '/r/[token]', params: { token } });
        return;
      }
      // #432 2/3b: girişsiz "Seyahatime al"a basan, girişten sonra paylaşılan geziye döner (tek seferlik).
      return bekleyenPaylasimiOku().then((paylasim) => {
        if (paylasim) {
          acilisKarariniKapat();
          void bekleyenPaylasimiSil();
          router.replace({ pathname: '/r/g/[token]', params: { token: paylasim } });
          return;
        }
        // #803 KK2 · KK5: hazır gezi linki (girişsiz "Seyahatime al" ya da yığını boş girişli açılış) — hazır gezi ana
        // sayfanın üstünde açılır (geri buraya döner); "Seyahatime al"dan gelende çekmece açık. Tek seferlik: kaydı yığında
        // kalan `r/h` ekranı aldıysa o açar (`bekleyenHaziriAl` kaydı yalnız birine verir).
        return bekleyenHaziriAl().then((hazir) => {
          setBekleyenDavet(null);
          if (!hazir) return;
          acilisKarariniKapat();
          router.push(hazirGeziHedefi(hazir.slug, hazir.al, hazir.paylasim));
        });
      });
    });
  }, []);
  const karsilamaEtkin = bekleyenDavet === null && !!profil.data;
  const karsilama = useDavetKarsilama(karsilamaEtkin);
  const karsilamaBekleniyor = karsilamaEtkin && hesapli && Platform.OS !== 'web' && karsilama.data === undefined && !karsilama.isError;
  const karsilandi = useDavetKarsilandi();
  // "Önceki render" deseni: karşılanacak seyahat gelince bir kez tutulur; damga, önbellek ve tek seferlik geçiş etkide.
  const [karsilanan, setKarsilanan] = useState<string | null>(null);
  if (karsilama.data && karsilanan !== karsilama.data.trip_id) setKarsilanan(karsilama.data.trip_id);
  useEffect(() => {
    if (!karsilanan) return;
    acilisKarariniKapat();
    bekleyenDavetiSil();
    karsilandi(karsilanan).then(() => {
      // #181 KK14: davetle gelen doğrudan Gezi sayfasına iner.
      router.replace({ pathname: '/seyahat/[id]/(sekmeler)/gezi', params: { id: karsilanan, katildin: '1' } });
      setKarsilanan(null);
    });
  }, [karsilanan, karsilandi]);

  // #276 KK2 · KK5: davet akışı bittikten (ya da hiç yokken) ve seyahatler gelince karar verilir. Gezi günündeki kullanıcı
  // doğrudan o seyahatin Gezi sayfasına iner (altında Keşfet kalır, "‹ Keşfet" buraya döner); birden çok aktifte en geç
  // başlayan. Bayrak yalnız gerçek yönlendirmede ya da kullanıcı Keşfet'ten kendisi ayrılınca / Keşfet'e kendisi dönünce
  // kapanır (#283 inceleme 2 · 3, 5): aktif seyahat yokken ya da liste hatasında tüketilmez; bağlantı gelip liste yüklenince
  // kural işler. `davetBitti` profil yüklenmeden (ya da hata vermeden) true olmaz: önce Gezi'ye push, sonra karşılama
  // `replace`'i olmasın (inceleme 2 · 2).
  const davetBitti = bekleyenDavet === null && (!!profil.data || profil.isError) && !karsilamaBekleniyor && !karsilanan && !karsilama.data;
  const acilisSeyahati = davetBitti && seyahatler.data ? acilisDurumu(seyahatler.data) : null;
  const aktif = acilisSeyahati?.tur === 'aktif' ? acilisSeyahati.seyahat : null;
  const aktifSeyahatId = aktif?.id ?? null;
  const aktifTz = aktif?.tz ?? null;
  // KK-ek3: uygulama ön plana gelince (`AppState` → `active`) ekran yeniden çizilir; sınıflar o anki saatle yeniden hesaplanır.
  const [onPlan, setOnPlan] = useState(0);
  // KK-ek7: yenileme kararı yalnız AppState → `active` olayında verilir. Etki aktif seyahat (ya da dilimi) değişince de çalışır;
  // o zaman (ör. gece yarısından sonra aşağı çekip yenileme) bayrak yeniden açılmaz, Keşfet'i okuyan kullanıcı Gezi'ye atılmaz.
  const islenenOnPlan = useRef(0);
  // #870 KK1 · KK5: Kur geçişi için arama kutusunun ölçüsü ve hareketi azalt ayarı.
  const aramaKutusu = useRef<View>(null);
  const kurAciliyor = useRef(false);
  useEffect(() => {
    const onPlanaGeldi = onPlan !== islenenOnPlan.current;
    islenenOnPlan.current = onPlan;
    if (!aktifSeyahatId) return;
    // Ön plana gelişte, aktif seyahatin diliminde gün değiştiyse (ve kullanıcı o gün Keşfet'e kendisi dönmediyse) kural yeniden işler.
    if (onPlanaGeldi && aktifTz) acilisKarariniYenile(aktifTz);
    if (!acilisKarariAl()) return;
    // `acilis: '1'`: kök yığında bu geçiş animasyonsuz (`src/app/_layout.tsx`).
    router.push({ pathname: '/seyahat/[id]/(sekmeler)/gezi', params: { id: aktifSeyahatId, acilis: '1' } });
  }, [aktifSeyahatId, aktifTz, onPlan]);
  // Kullanıcı Keşfet'ten kendisi ayrıldıysa (Ara, Profil, Yeni seyahat…) sonradan yüklenen liste onu Gezi'ye itmez. KK-ek3
  // yalnız Keşfet odaktayken işler (kullanıcı başka bir ekrandaysa ön plana gelince yerinden oynatılmaz).
  const odakta = useRef(false);
  useFocusEffect(
    useCallback(() => {
      odakta.current = true;
      return () => {
        odakta.current = false;
        acilisKarariniKapat();
      };
    }, []),
  );
  useEffect(() => {
    const abonelik = AppState.addEventListener('change', (durum) => {
      if (durum === 'active' && odakta.current) setOnPlan((n) => n + 1);
    });
    return () => abonelik.remove();
  }, []);
  // #283 inceleme 2 · 2: karar verilmemişken liste beklenirken Keşfet bir an görünüp kaymasın; en çok 1,5 sn yükleniyor, sonra
  // Keşfet. Gezi'ye geçerken de gösterge kalır (Keşfet arkada bir kare boyanmasın).
  const [acilisBekleniyor, setAcilisBekleniyor] = useState(acilisKarariAcik);
  const kararBekleniyor = !davetBitti || seyahatler.isPending;
  const kararBekleniyorRef = useRef(kararBekleniyor);
  useEffect(() => {
    kararBekleniyorRef.current = kararBekleniyor;
  }, [kararBekleniyor]);
  useEffect(() => {
    if (!acilisBekleniyor) return;
    const z = setTimeout(() => {
      // KK-ek5: süre dolduğunda liste (ya da davet/profil) hâlâ bekleniyorsa bayrak kapanır; Keşfet'i okumaya başlayan
      // kullanıcı geç gelen kararla habersiz Gezi'ye taşınmaz (aktif seyahat şeritte görünür).
      if (kararBekleniyorRef.current) acilisKarariniKapat();
      setAcilisBekleniyor(false);
    }, ACILIS_BEKLEME_MS);
    return () => clearTimeout(z);
  }, [acilisBekleniyor]);
  const acilisGostergesi = acilisBekleniyor && (kararBekleniyor || !!aktifSeyahatId);

  // #569 KK2: kayan kartlar — süren seyahatler önce, sonra yaklaşanlar.
  const siniflar = seyahatler.data ? siniflandir(seyahatler.data) : null;
  const kartlar = siniflar ? kartSeyahatleri(siniflar) : [];
  // #573 KK2: davet kartları şeridin başında; seyahat yoksa yanında gezisi olmayan kart.
  const davetler = davet.davetler;
  // #901 KK2 → #925 KK1 · KK2: başlık ve alt satır yalnız liste gelip seyahat kartı varken. Liste beklenirken (gezisi olmayan kullanıcıda
  // önce görünüp sonra kalkmasın) ve liste okunamazken (hata satırının altında "Yeni bir gezi mi?" denmesin) yok. İlk çizimde
  // yoktuysa liste gelince solarak gelir; ekran veriyle açıldıysa doğrudan yerinde. "İlk çizim" yükleniyor göstergesinden sonraki
  // ilk çizimdir (gösterge sürerken gelen liste görünür olduğu anda zaten yerinde).
  const gostergede = bekleyenDavet === undefined || karsilamaBekleniyor || !!karsilanan || acilisGostergesi;
  // #1000 KK2: açılış kararı ve ekranın bütün sorguları birlikte beklenir; 300 ms'de bitmezse iskelet, bitince tek seferde içerik.
  // Ürün cevabı 3: en çok 3 sn. Açılış kararı (`gostergede`) zorunlu; sonra gelen bölümler çizilir, hâlâ deneyen bölüm (profil,
  // kartlar, raflar) kendi yerinde iskelet kalır ve bitince kendi veri, hata ya da boş haline geçer.
  const profilBekliyor = sorgularBekleniyor(profil);
  const kartBekliyor = sorgularBekleniyor(seyahatler, davet.yukleniyor, sehirler);
  const rafBekliyor = sorgularBekleniyor(akis, bolumler, paylasimlar, sehirler);
  const iskelet = useIskelet(gostergede || profilBekliyor || kartBekliyor || rafBekliyor, { zorunlu: gostergede });
  const icerikte = iskelet.evre === 'icerik';
  const profilIskelette = useBolumIskelette(iskelet, profilBekliyor);
  const kartIskelette = useBolumIskelette(iskelet, kartBekliyor);
  // #1018 KK2: içerik çizildikten sonra akış ya da bölümler hâlâ ilk veriyi bekliyorsa raflar eski dönen gösterge yerine kendi
  // iskeletinde kalır. Çevrimdışı bekletilen sorgu (`fetchStatus: 'paused'`, KK1 ile aynı kural) iskelette beklemez: akış verisi
  // yoksa raf alanında mevcut ağ hatası satırı.
  const yuklemede = (q: { isPending: boolean; fetchStatus?: string }) => q.isPending && q.fetchStatus !== 'paused';
  const akisCevrimdisi = !akis.data && akis.isPending && akis.fetchStatus === 'paused';
  const rafIskelette = useBolumIskelette(iskelet, rafBekliyor) || (icerikte && (yuklemede(akis) || yuklemede(bolumler)));
  // #1000 KK5: ekran beklemeyle açıldıysa (boş yer ya da iskelet çizildi) kart yeri içerikte de en az iskeletinki kadar
  // (`KESFET_KART_YERI`, 214): hata satırı kısa kalıp arama alanını yukarı çekmesin. Ürün cevabı 4: sayfa noktalarının yeri
  // tutulmaz (birden çok kartta içerik 16 pt uzun). Veriyle açılan ekranda (önbellek) kart yeri yalnız içerik kadar.
  const [kartYeriAyrildi] = useState(!icerikte);
  // #1000 KK5: başlık kart bölümüyle birlikte gelir (iskelet sürerken liste gelse de arama kutusu oynamaz); iskeletten sonra solarak.
  const aramaBasligi = icerikte && !kartIskelette && !!seyahatler.data && kartlar.length > 0;
  // #1000 Ürün cevabı 1: kart bölümü beklenirken başlığın yeri gerçek başlık boyunda tutulur (iskelette tek satırlık blok):
  // kullanıcının gezisi olduğu biliniyorsa ya da liste (açılış kararının verisi) henüz gelmediyse. Gezisi olmadığı (ya da liste
  // okunamadığı, başlık çıkmayacağı) biliniyorsa yer yok. Yer tutulup içerik gezisiz gelirse kalan tek yukarı kayma kabul.
  const baslikYeri = (!icerikte || kartIskelette) && (seyahatler.data ? kartlar.length > 0 : !seyahatler.isError);
  const [ilkCizimdeBaslik, setIlkCizimdeBaslik] = useState<boolean | null>(null);
  if (icerikte && !gostergede && ilkCizimdeBaslik === null) setIlkCizimdeBaslik(aramaBasligi);
  const aramaBasligiSonradan = ilkCizimdeBaslik === false || iskelet.solarak;
  const kartGenislik = kartGenisligi(ekran, davetler.length + (kartlar.length > 0 ? kartlar.length : seyahatler.data ? 1 : 0));

  const tumGeziler = useMemo(() => akis.data ?? [], [akis.data]);
  // #406 KK3 → #569 KK8: BO rafları. Bölümler okunamazsa (ya da yayında raf yoksa) amaç rafları kurulur.
  const raflar = useMemo(() => kesfetRaflari(bolumler.data, tumGeziler), [bolumler.data, tumGeziler]);

  // #403 gezi günü açılışı: alt menü yalnız gerçekten Gezi'ye yönlendirme kararı verildiğinde (gezi gününde açılış, bekleme
  // süresi içinde) gizli; Gezi'ye geçerken bir an görünüp kaybolmasın. #1000 Ürün cevabı 2 (KK3): karar beklenirken (iskelet)
  // ve davet / karşılama beklemesinde menü görünür kalır. Boyamadan önce (`AltMenu` `tabBarStyle`, #754 kalıbı).
  const menuGizli = acilisBekleniyor && !!aktifSeyahatId;
  const gezinme = useNavigation();
  useLayoutEffect(() => {
    gezinme.setOptions({ tabBarStyle: menuGizli ? { display: 'none' } : undefined });
  }, [gezinme, menuGizli]);

  // İçerik göründükten sonra karşılama ya da açılış kararı yeniden beklenirse (davetle gelen) eski gösterge: Keşfet arkada boyanmaz.
  if (gostergede && icerikte) {
    return (
      <SafeAreaView style={[s.ekran, s.ortala]}>
        <ActivityIndicator color={renk.ana} />
      </SafeAreaView>
    );
  }

  // #574 KK1: her girişte "Nasıl bir gezi?" temiz açılır (yeni `n`).
  const yeni = () => router.push({ pathname: '/(tabs)/yeni', params: { n: yeniGirisNo() } });
  const geziyiAc = (g: AkisGezisi) => router.push({ pathname: '/gezi/[slug]', params: { slug: g.slug } });
  // #753 KK2 · KK3: kutu Kur v11'i "Yeni gezi oluştur"la aynı parametrelerle açar.
  // #870 KK1 · KK5 · KK6: kutunun pencere içindeki yeri ölçülüp Kur'a verilir (`gecis=arama`, `y`); Kur kutuyu oradan kendi yerine
  // kaydırır. Ölçülemezse `y` gitmez, yalnız alttan gelen kısım oynar. Hareketi azalt açıksa `gecis=dogrudan`: geçişsiz açılır.
  const kurAc = () => {
    // Ölçü beklenirken ikinci dokunuş ikinci bir Kur açmasın; kilit kısa süre sonra kendiliğinden açılır.
    if (kurAciliyor.current) return;
    kurAciliyor.current = true;
    setTimeout(() => (kurAciliyor.current = false), KUR_KILIT_MS);
    olayYaz('ana_kur_ac', null);
    type Olcu = { y: number; x: number; g: number };
    const git = (gecis: GecisTuru, o?: Olcu) =>
      router.push({
        pathname: '/(tabs)/yeni',
        params: { n: yeniGirisNo(), gecis, ...(o == null ? {} : { y: String(Math.round(o.y)), x: String(Math.round(o.x)), g: String(Math.round(o.g)) }) },
      });
    // #921 KK5: hareketi azalt dokunuş anında, tek kuraldan (canlı) okunur.
    if (hareketiAzaltMi()) return git('dogrudan');
    const kutu = aramaKutusu.current;
    if (!kutu?.measureInWindow) return git('arama');
    // Ölçü gelmezse dokunuş boşa gitmesin: kısa bir beklemeden sonra ölçüsüz açılır (KK6); hangisi önce gelirse bir kez.
    let gitti = false;
    const birKez = (o?: Olcu) => {
      if (gitti) return;
      gitti = true;
      clearTimeout(yedek);
      git('arama', o);
    };
    const yedek = setTimeout(() => birKez(), OLCU_BEKLEME_MS);
    // #901 KK3: kutu alanın içinde, Kur'unkinden dar; soldan yeri ve genişliği de gider (Kur kutusu buradan kendi kenarlarına açılır).
    kutu.measureInWindow((x, y, g, h) => birKez(h > 0 && g > 0 && Number.isFinite(y) && Number.isFinite(x) ? { y, x, g } : undefined));
  };
  // #406 KK6: raf kartı ölçümü.
  const rafKarti = (r: RafVerisi<AkisGezisi>, g: AkisGezisi) => {
    olayYaz('raf_kart_acildi', g.id, { raf: r.id, raf_turu: r.tur });
    geziyiAc(g);
  };
  const seyahatiAc = (sy: SeyahatOzet) => router.push({ pathname: '/seyahat/[id]/(sekmeler)/gezi', params: { id: sy.id } });
  const sekmeyiAc = (sy: SeyahatOzet, sekme: 'sohbet' | 'harcama') => router.push({ pathname: `/seyahat/[id]/(sekmeler)/${sekme}`, params: { id: sy.id } });
  const profilAd = profil.data?.name?.trim() || t('anasayfa.v9.profilEtiket');
  const arkadasPaylasimlari = paylasimlar.data ?? [];

  const kart = (sy: SeyahatOzet) => {
    const ortak = { id: sy.id, ad: seyahatAdi(sy), yuzler: kartYuzleri(sy.members, session?.user.id), kapak: seyahatKapagi(sy, sehirler.data), genislik: kartGenislik };
    return aktifMi(sy) ? (
      <GeziSirasiKarti key={sy.id} {...ortak} ust={bugunSatiri(sy) ?? ''} onAc={() => seyahatiAc(sy)} onSohbet={() => sekmeyiAc(sy, 'sohbet')} onHarcama={() => sekmeyiAc(sy, 'harcama')} />
    ) : (
      <GeziOncesiKarti key={sy.id} {...ortak} alt={geziOncesiAlt(sy)} onAc={() => seyahatiAc(sy)} />
    );
  };

  return (
    <SafeAreaView style={s.ekran} edges={['top']}>
      <IskeletKapsayici evre={iskelet.evre} etiket={t('iskelet.kesfet')} style={s.kapsayici} testID="kesfet-kapsayici" bolumBekliyor={icerikte && (profilIskelette || kartIskelette || rafIskelette)}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: 24 }}
          refreshControl={<RefreshControl refreshing={seyahatler.isRefetching} onRefresh={yenile} />}
        >
          {/* #569 KK1: logo solda, profil yuvarlağı sağda (36 pt Mandalina, 14/800 baş harf; dokunma 44). */}
          <View style={s.ust}>
            <LogoYazi boyut={36} />
            <View style={s.ustDugmeler}>
              {/* #597 KK1–KK2 (kanvas `Ana_v9_Kaydettiklerim`): ♥ profil yuvarlağının solunda, arada 4 pt. */}
              <KaydettiklerimDugmesi />
              {profilIskelette ? (
                <KesfetProfilIskeleti />
              ) : icerikte ? (
                <IskeletIcerik solarak={iskelet.solarak}>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('anasayfa.v9.profilEtiket')} onPress={() => router.navigate('/(tabs)/profil')} hitSlop={4} style={({ pressed }) => pressed && s.basili} testID="ana-profil">
                    <Avatar ad={profilAd} url={profil.data?.photo_url} boyut={36} arkaPlan={renk.vurgu} yuvarlak harfBoyutu={14} />
                  </Pressable>
                </IskeletIcerik>
              ) : (
                <View style={s.profilYeri} />
              )}
            </View>
          </View>

          {/* KK2–KK5: seyahat kartları ya da gezisi olmayan kart. #1000: beklerken iskelet (eşikten önce boş). */}
          {kartIskelette ? (
            <KesfetKartIskeleti ekran={ekran} />
          ) : !icerikte ? (
            <View style={s.kartYeri} />
          ) : (
            <IskeletIcerik solarak={iskelet.solarak} style={kartYeriAyrildi ? s.kartYeriEnAz : undefined} testID="kesfet-kart-icerik">
              {davetler.length > 0 || (seyahatler.data && kartlar.length > 0) ? (
                <KartKaydirici genislik={kartGenislik}>
                  {[
                    ...davetler.map((d) => (
                      <DavetKarti
                        key={`davet-${d.id}`}
                        davet={d}
                        kapak={seyahatKapagi({ city_label: d.sehir }, sehirler.data)}
                        genislik={kartGenislik}
                        katiliyor={davet.katilan === d.id}
                        onHayir={() => davet.reddet(d)}
                        onKatil={() => davet.katil(d)}
                      />
                    )),
                    ...kartlar.map(kart),
                    ...(kartlar.length === 0 && seyahatler.data
                      ? [<Karsilama key="karsilama" bolumler={bolumler.data} bekleniyor={bolumler.isPending} sehirler={sehirler.data} genislik={kartGenislik} onYeni={yeni} />]
                      : []),
                  ]}
                </KartKaydirici>
              ) : seyahatler.data ? (
                <View style={s.kenar}>
                  <Karsilama bolumler={bolumler.data} bekleniyor={bolumler.isPending} sehirler={sehirler.data} genislik={kartGenislik} onYeni={yeni} />
                </View>
              ) : !seyahatler.isError ? (
                // #594 KK3: liste gelene kadar kartın yerinde aynı boyda düz yer tutucu (214 pt kayma yok). Birden çok kartta sayfa
                // noktaları liste gelince eklenir.
                <View style={s.kenar}>
                  <KartYerTutucu genislik={kartGenislik} />
                </View>
              ) : null}
              {!seyahatler.data && seyahatler.isError ? (
                // Liste okunamadıysa "gezin yok" denmez; Gezilerim'deki hata kalıbı (#388, ham hata gösterilmez).
                <View style={[s.kenar, s.seyahatHata]} testID="ana-seyahat-hata">
                  <Text style={s.seyahatHataMetin}>{t('seyahatlerim.hata')}</Text>
                  <Buton baslik={t('seyahatlerim.tekrarDene')} tur="ikincil" onPress={() => seyahatler.refetch()} yukleniyor={seyahatler.isFetching} />
                </View>
              ) : null}
            </IskeletIcerik>
          )}

          {/* KK7 → #753 KK2 → #901 (kanvas `Ana_v30_AramaAlani`): "Nereye gitmek istersin?" kutusu açık lacivert bir alanın içinde,
              üstünde "Yeni bir gezi mi?" başlığı; gezisi olmayan halde (`Ana_v9_GeziYok`) başlık ve alt satır yok (KK2). Dokununca Kur v11;
              #870 geçişinde ölçü kutunun kendisinden alınır (KK3).
              #925 KK3: alanın tamamı tek düğme (dokunuş kutuyla aynı); ekran okuyucuda etiketi kutunun yazısı.
              #948 KK4: basılı hal (0.85; kanvasta ayrı basılı hal yok) bütün alana: başlığa basınca da görünür. */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('anasayfa.v9.ara')}
            accessibilityHint={t('anasayfa.v9.araIpucu')}
            onPress={kurAc}
            style={({ pressed }) => [s.aramaAlani, pressed && s.basili]}
            testID="ana-arama-alani">
            {aramaBasligi ? (
              <Animated.View entering={aramaBasligiSonradan ? BASLIK_GIRISI : undefined} testID="ana-arama-baslik">
                {/* Düğmenin içinde ekran okuyucu yalnız düğmeyi okur; başlık rolü görsel hiyerarşi için duruyor. */}
                <Text accessibilityRole="header" style={s.aramaBaslik}>
                  {t('anasayfa.v9.araBaslik')}
                </Text>
                <Text style={s.aramaAlt}>{t('anasayfa.v9.araAlt')}</Text>
              </Animated.View>
            ) : baslikYeri ? (
              // #1000 Ürün cevabı 1: başlığın yeri gerçek başlık görünmez çizilerek birebir tutulur; iskelette başlık satırında
              // tek satırlık blok (eşikten önce yalnız boş yer). Ekran okuyucuya kapalı.
              <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="ana-arama-baslik-yeri">
                <View style={s.baslikSatiri}>
                  <Text style={[s.aramaBaslik, s.gorunmez]}>{t('anasayfa.v9.araBaslik')}</Text>
                  {kartIskelette ? <KesfetBaslikIskeleti /> : null}
                </View>
                <Text style={[s.aramaAlt, s.gorunmez]}>{t('anasayfa.v9.araAlt')}</Text>
              </View>
            ) : null}
            <View ref={aramaKutusu} style={s.arama} testID="ana-arama-kutu">
              <Ikon ad="ara" boyut={22} renk={renk.ana} kalinlik={2.6} />
              <Text style={s.aramaYazi} numberOfLines={1}>
                {t('anasayfa.v9.ara')}
              </Text>
            </View>
          </Pressable>

          {/* KK8: ilk raf arkadaşların açık paylaşımları (#533); yoksa raf yok. #1000: beklerken iki rafın iskeleti (üst sınırdan
              sonra raflar hâlâ deneniyorsa yalnız onların yerinde). */}
          {rafIskelette ? <KesfetRafIskeleti /> : null}
          {icerikte && !rafIskelette ? (
            <IskeletIcerik solarak={iskelet.solarak} testID="kesfet-raf-icerik">
              {arkadasPaylasimlari.length > 0 ? (
                <View style={s.ilkRaf}>
                  <ArkadasRotalari paylasimlar={arkadasPaylasimlari} onTumu={() => router.navigate('/(tabs)/arkadaslar')} sehirKapaklari={sehirler.data} />
                </View>
              ) : null}
              {(akis.isError || akisCevrimdisi) && !akis.data ? (
                <View style={[s.kenar, s.hata]}>
                  <Text accessibilityRole="header" style={s.hataBaslik}>
                    {t('kesfetAkisi.agBaslik')}
                  </Text>
                  <Text style={s.hataMetin}>{t('kesfetAkisi.agMetin')}</Text>
                  <Buton baslik={t('kesfetAkisi.tekrarDene')} onPress={() => akis.refetch()} yukleniyor={akis.isFetching} />
                </View>
              ) : (
                raflar.map((r, i) => (
                  <View key={r.id} style={i === 0 && arkadasPaylasimlari.length === 0 ? s.ilkRaf : s.sonrakiRaf}>
                    <RafV9 raf={r} onKart={(g) => rafKarti(r, g)} sehirKapaklari={sehirler.data} />
                  </View>
                ))
              )}
            </IskeletIcerik>
          ) : null}
        </ScrollView>
      </IskeletKapsayici>
      {davet.bekleyen ? (
        <GeriAlBandi metin={t('davet.kutu.geriCevirdin')} olay={davet.bekleyen} onGeriAl={davet.geriAl} alt={24} />
      ) : (
        <KisaBildirim metin={gelenBildirim ?? bildirim.metin} alt={24} />
      )}
    </SafeAreaView>
  );
}

/**
 * #597 KK1–KK3 (kanvas `Ana_v9_Kaydettiklerim`): 24 px çizgi kalp, Gece (#152A6B), 2 px çizgi, içi boş; arka plan dairesi
 * yok; 44×44 pt dokunma alanı; rozet ya da sayı yok. Çizim kanvastaki SVG'nin kendisi (`Ikon`'daki eski `kalp` değil).
 */
function KaydettiklerimDugmesi() {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('anasayfa.kaydettiklerim')} onPress={() => router.push('/(tabs)/kaydettiklerim')} style={({ pressed }) => [s.kalpDugme, pressed && s.basili]} testID="ana-kaydettiklerim">
      <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={renk.ana} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" />
      </Svg>
    </Pressable>
  );
}

/**
 * KK5: gezisi olmayan kart. Görsel BO'nun `karsilama` bölümünden (#586), her açılışta sıradaki; bölüm yoksa ya da boşsa
 * Eskişehir'in BO kapağı. Bölümler gelene kadar yer tutucu (önce Eskişehir görünüp sonra değişmesin). Sıra yalnız bu kart
 * gösterildiğinde ilerler.
 */
function Karsilama({
  bolumler,
  bekleniyor,
  sehirler,
  genislik,
  onYeni,
}: {
  bolumler: readonly { tur: string; icerik: unknown }[] | undefined;
  bekleniyor: boolean;
  sehirler: SehirKapagi[] | undefined;
  genislik: number;
  onYeni: () => void;
}) {
  const kapaklar = useMemo(() => karsilamaKapaklari(bolumler), [bolumler]);
  const secilen = useKarsilamaKapagi(kapaklar);
  const kapak = bekleniyor ? null : kapaklar.length > 0 ? secilen : yedekKapak(sehirler);
  return <GeziYokKarti kapak={kapak} genislik={genislik} onYeni={onYeni} />;
}

/** #925 KK2: başlık liste gelince yerinde solarak gelir (kayma yok; hareketi azaltta da yalnız solma). */
const BASLIK_GIRISI = FadeIn.duration(SURE.liste).easing(EGRI.solma).reduceMotion(ReduceMotion.Never);

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.zemin },
  kapsayici: { flex: 1 },
  // #1000 KK2: eşik dolmadan (iskelet yokken) profil ve kart yerleri boş ama aynı boyda; iskelet ya da içerik gelince kayma yok.
  profilYeri: { width: 36, height: 36 },
  kartYeri: { height: KESFET_KART_YERI },
  kartYeriEnAz: { minHeight: KESFET_KART_YERI },
  ortala: { alignItems: 'center', justifyContent: 'center' },
  kenar: { paddingHorizontal: 16 },
  // Kanvas: üst çubuk durum çubuğunun altında, alttan 12; 36 pt logo ve profil, 44 pt ♥ düğmesi (#597).
  ust: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  basili: { opacity: 0.85 },
  // #597 KK1: ♥ (44×44) ile profil yuvarlağı arası 4 pt.
  ustDugmeler: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  kalpDugme: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  seyahatHata: { gap: 12, alignItems: 'flex-start' },
  seyahatHataMetin: { fontFamily: yazi.normal, fontSize: 15, lineHeight: 21, color: renk.metin },
  // #901 KK1: açık lacivert alan (#EEF1FA, köşe 22, iç boşluk 16); başlık 20/800, alt satır 14 ikincil (alttan 12).
  aramaAlani: { marginHorizontal: 16, marginTop: 18, padding: 16, borderRadius: 22, backgroundColor: anaV5.aramaAlani },
  aramaBaslik: { fontFamily: yazi.ekstra, fontSize: 20, color: renk.metin },
  // #1000 Ürün cevabı 1: başlık yeri (gerçek metin görünmez; blok başlık satırının genişliğinde).
  baslikSatiri: { alignSelf: 'flex-start' },
  gorunmez: { opacity: 0 },
  aramaAlt: { fontFamily: yazi.normal, fontSize: 14, color: anaV5.ikincil, paddingTop: 2, paddingBottom: 12 },
  // Kutu beyaz, 54 pt, köşe 27, hafif gölge; büyüteç lacivert; yazı 16/700 ana metin renginde.
  arama: {
    height: ANA_KUTU_YUKSEKLIK,
    borderRadius: ANA_KUTU_YUKSEKLIK / 2,
    backgroundColor: renk.zemin,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    // Kanvas: 0 2px 8px rgba(21,42,107,0.12) (`renk.ana` %12); iOS ve Android'de aynı.
    boxShadow: '0 2px 8px rgba(21, 42, 107, 0.12)',
  },
  aramaYazi: { flex: 1, fontFamily: yazi.kalin, fontSize: 16, color: renk.metin },
  // KK8: ilk raf aramanın altından 18, sonrakiler 14.
  ilkRaf: { paddingTop: 18 },
  sonrakiRaf: { paddingTop: 14 },
  hata: { gap: 14, paddingTop: 20 },
  hataBaslik: { fontFamily: yazi.ekstra, fontSize: 20, color: renk.metin },
  hataMetin: { fontFamily: yazi.normal, fontSize: 14, lineHeight: 20, color: anaV5.ikincil },
});
