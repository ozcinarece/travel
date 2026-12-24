import { Foto } from '@/components/ui/Foto';
import { router, useLocalSearchParams, useNavigation, useRoute, type ErrorBoundaryProps } from 'expo-router';
import { StackActions } from 'expo-router/react-navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GeziPlani } from '@/components/icerik/GeziPlani';
import { HazirGeziHaritasi, KalpDugmesi } from '@/components/icerik/HazirGeziHaritasi';
import { GeriAlBandi } from '@/components/listem/GeriAlBandi';
import { MdYazi } from '@/components/icerik/MdYazi';
import { AgHatasi, KapaliEkran } from '@/components/paylasim/AliciEkrani';
import { GeziAl } from '@/components/icerik/GeziAl';
import { AmacKapagi } from '@/components/ortak/AmacKapagi';
import { KapakAtfi } from '@/components/icerik/KapakAtfi';
import { MekanPaneli } from '@/components/mekan/MekanPaneli';
import { SecimMenusu } from '@/components/program/SecimMenusu';
import { BolumSiniri } from '@/components/ui/BolumSiniri';
import { Buton } from '@/components/ui/Buton';
import { EklemeDurumSatiri } from '@/components/ui/EklemeDurumSatiri';
import { useKapanisTutucu } from '@/components/ui/HareketliModal';
import { Ikon } from '@/components/ui/Ikon';
import { InceEkle, Kamera } from '@/components/ortak/YerSatiri';
import { Logo } from '@/components/ui/Logo';
import { kapakTonu, kartAltSatiri } from '@/features/anasayfa/v5';
import { cevrimdisiDurumu, eklemeHatasi, type EklemeDurumu } from '@/features/ekleme/eklemeDurumu';
import { icerikHafif, useIcerikCanli, type IcerikHafif } from '@/features/icerik/fotolar';
import { useIcerikMekanlari } from '@/features/icerik/mekanBilgileri';
import { rehberKartIdleri, rehberMekanIdleri } from '@/features/icerik/rehber';
import { cozumSebebi, olayYaz, useGezi, useGeziAlinma } from '@/features/icerik/sorgular';
import { gunHapKaydirmaY } from '@/features/icerik/gunHapKaydirma';
import { erisimOdagi } from '@/lib/erisimOdagi';
import { hedefSeyahatler, useYereEkle, varsayilanHedef } from '@/features/icerik/yerEkle';
import { useGeriAlinabilirSil } from '@/features/mekanlar/geriAlinabilirSil';
import { mekanIdBul, useMekanGuncelle, useMekanlar, useMekanlariYenile, useMekanSil } from '@/features/mekanlar/sorgular';
import { hazirGezilereDonus, hazirPaylasimLinki, useHazirPaylasimOlayi } from '@/features/paylasim/hazir';
import { useSeyahatler } from '@/features/seyahatler/sorgular';
import { yeniGirisNo } from '@/features/sihirbaz/girisler';
import { seyahatAdi } from '@/features/sihirbaz/sihirbaz';
import { yolTarifiHedefi } from '@/lib/konum';
import { hazirGeziKapagi, useSehirKapaklari } from '@/features/icerik/sehirKapaklari';
import { t } from '@/i18n';
import { useCevrimdisi } from '@/lib/baglanti';
import { useOlayDuyurusu, webCanliBolge } from '@/lib/duyuru';
import { hataBildir } from '@/lib/hataRaporu';
import { hataOzeti } from '@/lib/izler';
import { kategoriEtiketi, sureMetni, varsayilanDakika } from '@/lib/kategori';
import { okumaSuresiDk } from '@/lib/markdown';
import { AYLAR, parcala, tarihAraligi } from '@/lib/takvim';
import type { GeziDuragi, SeyahatOzet } from '@/lib/tipler';
import { anaV5, bosluk, renk, yazi } from '@/theme';

type Sekme = 'plan' | 'yazi';
/** Eklenecek / çıkarılacak mekan (durak satırı ya da yazıdaki mekan kartı). */
/** #205 Parça 1: `lat`/`lng` null = durağın konumu boşalmış (gece temizliği); listeye konumsuz eklenir. */
type Yer = { anahtar: string; place_id: string; ad: string; primary_type: string | null; lat: number | null; lng: number | null; dakika?: number };

/**
 * #97 B → #143 → #408 (UX önerileri kanvası `Sayfa_v6_HazirGezi_Harita` açılış · `Sayfa_v5_HazirGezi_Kayik` kaydırınca):
 * hazır gezi tek sayfa — üstte 330 px harita (geri / paylaş / ♥ daireleri, gün düğmeleri; KK1), altında 64 px kare kapak, ad ve
 * iki gri satır (KK2), alt çizgili Plan · Yazı sekmeleri (yazı yoksa sekme yok) ve bütün günlerin durakları (KK3). Kaydırınca
 * harita gider, üstte sabit satır (geri, 36 px kapak, ad ve "N gün · N durak", paylaş, ♥) ve altında sekmeler (KK4). Alt çubuk:
 * solda "Tek bir gününü de alabilirsin", sağda turuncu "Seyahatime al" (KK5). "+ / ✓" aynı şehirdeki en yakın tarihli seyahate
 * göre; seyahat yoksa + ilk dokunuşta "Hangi seyahate?" (#143 KK3; kesikli bağlam kutusu kalktı).
 */
export default function GeziEkrani() {
  // #803: paylaş linkinden (`/r/h/{slug}`) gelişte `paylasim=1` (açılış olayı), girişten sonra dönüşte `al=1` (çekmece açık).
  // #809 KK+2: `link=1` linkten açıldı (`hazirGeziHedefi`); yoksa uygulama içinden (Gezilerim, Ara, Kaydettiklerim, Rehber).
  // #1058 (#574): "Nasıl bir gezi?"den yol arkadaşıyla gelişte `arkadas` (virgüllü kimlikler); "Seyahatime al" onlara davet gönderir.
  const { slug, al, paylasim, link, arkadas } = useLocalSearchParams<{ slug: string; al?: string; paylasim?: string; link?: string; arkadas?: string }>();
  const gezi = useGezi(slug);
  const gezinme = useNavigation();
  const rota = useRoute();
  // #809 KK+3: 8 sn'den uzun yüklenirse spinner'ın altında web katmanındaki "Biraz uzun sürüyor" notu.
  const uzunSurdu = useUzunSurdu(gezi.isPending);
  // #809 KK+4: ağ / sunucu hatası ekranda ham kodla değil, hata raporunda görünür. #850 KK6: her "Tekrar dene" yeni bir hata
  // nesnesi doğurur; aynı ekran oturumunda olay bir kez gönderilir (sonradan gelen farklı türde hata da raporlanmaz; ilk sebep yeter).
  // #874 KK3: bayrak gezi başınadır — aynı ekran örneğinde slug değişince ikinci gezinin hatası da bir kez gider.
  const hataBildirilen = useRef<string | null>(null);
  useEffect(() => {
    if (!gezi.error || geziYok(gezi.error) || hataBildirilen.current === slug) return;
    hataBildirilen.current = slug;
    hataBildir(gezi.error, 'gezi-yukle');
  }, [gezi.error, slug]);
  const alinma = useGeziAlinma(gezi.data?.id);
  const kenar = useSafeAreaInsets();
  const kaydirici = useRef<ScrollView>(null);
  // #388: çift basış / üst üste "Tekrar dene" ikinci ekleme isteğini göndermez (Seyahatime al'daki kilit).
  const eklemeKilidi = useRef(false);
  const [sekme, setSekme] = useState<Sekme>('plan');
  const [gunSira, setGunSira] = useState(0);
  const [sekmeY, setSekmeY] = useState(0);
  const [yapisik, setYapisik] = useState(false);
  const [alAcik, setAlAcik] = useState(false);
  // #921: "Seyahatime al" kapanırken solarak gitsin diye çizili kalır; her açılış yeni `key` ile temiz kurulur.
  const alSayfasi = useKapanisTutucu(alAcik ? true : null);
  const [alHata, setAlHata] = useState<EklemeDurumu | null>(null);
  const [altCubukH, setAltCubukH] = useState(88);
  // #680 KK1: gün hapı listeyi o günün başlığına kaydırır. Haritaya giden geri çağrı sabit kalsın diye ölçüler ref'te.
  const planY = useRef(0);
  const gunY = useRef<Record<number, number>>({});
  const kaydirma = useRef({ planAcik: true, ustOrtu: 0, icerikH: 0, gorunurH: 0, y: 0, altOrtu: 88 });
  // #702: hapla gidilen günün başlığı ekran okuyucu odağını alır.
  const gunBasliklari = useRef<Record<number, Text | null>>({});
  const odakZamani = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (odakZamani.current) clearTimeout(odakZamani.current);
  }, []);
  // #388 KK5 (kanvas 23c): bağlantı yokken + düğmeleri pasif.
  const cevrimdisi = useCevrimdisi();
  // #1050 KK1: kapak kartla aynı kuraldan (`hazirGeziKapagi`); şehir kapakları kartların önbelleğe aldığı aynı sorgu.
  const sehirKapaklari = useSehirKapaklari();

  // KK3: hedef seyahat — kullanıcı seçtiyse o, değilse aynı şehirdeki en yakın tarihli seyahat.
  const seyahatler = useSeyahatler();
  const hedefler = useMemo(() => hedefSeyahatler(seyahatler.data), [seyahatler.data]);
  const [secilenHedefId, setSecilenHedefId] = useState<string | null>(null);
  const hedef = hedefler.find((s) => s.id === secilenHedefId) ?? varsayilanHedef(hedefler, gezi.data?.sehirler?.ad);
  // #759 KK7: "Değiştir" yalnız hedef listesi yüklüyken ve taşınacak başka seyahat varken (en az 2 seyahat); yoksa çekmece
  // açılıp sessizce kapanıyordu. Bant o zaman yalnız "{seyahat} gezine eklendi" der.
  const degistirilebilir = !!seyahatler.data && hedefler.length >= 2;
  const [hedefMenusu, setHedefMenusu] = useState<{ bekleyen: Yer | null } | null>(null);
  const hedefMekanlar = useMekanlar(hedef?.id);
  // #387: ✓ ile çıkarılan mekan 5 sn "Geri al" bandında bekler; o sürede listede sayılmaz (düğme + olur).
  // #387 inceleme 2: silme hatası alt çubuk yerine bant yerinde (panel açıkken de görünür), 3,5 sn sonra kalkar.
  const [silHata, setSilHata] = useState<string | null>(null);
  const geriAlinabilir = useGeriAlinabilirSil(hedef?.id, () => setSilHata(t('listem.hata')));
  const cikan = geriAlinabilir.bekleyen;
  // #403 KK-ek2: A'nın silmesi B'nin "Geri al" bandı açıkken düşerse hata bandın arkasında beklemez; 3,5 sn, B'nin bandı
  // kapanıp hata görününce başlar.
  const silHataGorunur = !!silHata && !cikan;
  useEffect(() => {
    if (!silHataGorunur) return;
    const z = setTimeout(() => setSilHata(null), 3500);
    return () => clearTimeout(z);
  }, [silHataGorunur]);
  const listedeki = (placeId: string) => hedefMekanlar.data?.find((m) => m.place_id === placeId && m.id !== cikan?.mekanId);
  const ekle = useYereEkle();
  const guncelle = useMekanGuncelle(hedef?.id ?? '');
  const [mesgulId, setMesgulId] = useState<string | null>(null);
  // #681 KK1 (kanvas `HazirGezi_v7_Plan`): sayfadaki ilk "+" hangi seyahate eklediğini söyler; bant 5 sn, sayfada bir kez.
  // "Değiştir" Seyahatime al çekmecesini seçici açık açar; orada başka seyahat seçilirse yer oraya taşınır.
  const eklendiGosterildi = useRef(false);
  const [eklendi, setEklendi] = useState<{ yer: Yer; seyahatId: string; metin: string } | null>(null);
  const [tasinan, setTasinan] = useState<{ yer: Yer; seyahatId: string } | null>(null);
  const sil = useMekanSil(hedef?.id ?? '');
  const mekanlariYenile = useMekanlariYenile();
  useEffect(() => {
    if (!eklendi) return;
    const z = setTimeout(() => setEklendi(null), EKLENDI_MS);
    return () => clearTimeout(z);
  }, [eklendi]);

  const duraklar = useMemo(() => gezi.data?.gezi_gunleri.flatMap((g) => g.gezi_duraklari) ?? [], [gezi.data]);
  const canli = useIcerikCanli(duraklar, () => gezi.data?.sehirler?.ad ?? '', !!gezi.data);
  const kimlik = useCallback((d: GeziDuragi) => canli.data?.get(d.id)?.place_id ?? d.place_id ?? null, [canli.data]);
  // Gezi yazısındaki mekan kartları (`::mekan[place_id]`) ve satır içi bağlantılar. #172 KK7–KK9: ad, kategori, konum DB'den
  // (yazının açtığı yer satırı; yoksa aynı mekanın gezi durağı); fotoğraf önce bizim, yoksa Google (yalnız kartlar); puan yok.
  const yaziIdleri = useMemo(() => rehberMekanIdleri([gezi.data?.yazi_md ?? '']), [gezi.data?.yazi_md]);
  const yaziKartlari = useMemo(() => rehberKartIdleri([gezi.data?.yazi_md ?? '']), [gezi.data?.yazi_md]);
  const yaziMekan = useIcerikMekanlari(yaziIdleri, { kartlar: yaziKartlari });
  const [panel, setPanel] = useState<{ placeId: string; hafif: IcerikHafif; dakika: number } | null>(null);

  useEffect(() => {
    if (gezi.data) olayYaz('gezi_goruntulendi', gezi.data.id, { slug });
  }, [gezi.data, slug]);
  // #803 KK9: paylaş linkinden girişli açılış (gezi kimliğiyle, bir kez).
  useHazirPaylasimOlayi(gezi.data?.id, paylasim === '1');
  // #803 KK5: girişsiz "Seyahatime al"dan sonra giriş yapan kişide çekmece gezi yüklenince bir kez açılır.
  const alAcildi = useRef(false);
  useEffect(() => {
    if (al !== '1' || !gezi.data || alAcildi.current) return;
    alAcildi.current = true;
    setAlAcik(true);
  }, [al, gezi.data]);
  // #408: haritaya giden geri çağrılar sabit (harita `memo`; yeniden çizilip kadrajlanmasın). Yardımcı dosyanın sonunda.
  const geri = useCallback(() => geriGit(), []);
  // #809 KK+2: uygulama içinden açılan kapalı gezide "Hazır gezilere bak" yığındaki listeye döner; yoksa listeyi açar.
  const hazirGezilere = useCallback(() => {
    const yigin = gezinme.getState();
    const donus = hazirGezilereDonus(yigin?.routes, rota.key);
    if (yigin && donus.tur === 'pop') gezinme.dispatch({ ...StackActions.pop(donus.adim), source: rota.key, target: yigin.key });
    else router.replace('/geziler');
  }, [gezinme, rota.key]);
  const gunSec = useCallback((i: number) => {
    setGunSira(i);
    const y = gunY.current[i];
    if (!kaydirma.current.planAcik || y === undefined) return;
    // Başlık, kaydırınca üstte duran sabit satırın (ve sekmelerin) hemen altına gelir; kısa son günde en alt noktayı
    // geçmez (iOS'ta boşluk kalmasın). #702: başlık zaten görünüyorsa (ör. sayfa başında 1. gün) kaydırma yok.
    const { ustOrtu, icerikH, gorunurH, y: kaydirmaY, altOrtu } = kaydirma.current;
    const hedef = gunHapKaydirmaY({ planY: planY.current, gunY: y, ustOrtu, icerikH, gorunurH, kaydirmaY, altOrtu });
    if (hedef !== null) kaydirici.current?.scrollTo({ y: hedef, animated: true });
    // #702: odak gün başlığına; kaydırma varsa yay oturunca (odak, kayan başlığı ekranın dışında yakalamasın).
    if (odakZamani.current) clearTimeout(odakZamani.current);
    odakZamani.current = setTimeout(() => erisimOdagi(gunBasliklari.current[i] as unknown as View | null), hedef === null ? GUN_ODAK_KISA_MS : GUN_ODAK_GECIKMESI_MS);
  }, []);
  const paylas = useCallback(() => {
    const g = gezi.data;
    if (!g) return;
    Share.share({ message: t('gezi.paylasMetin', { baslik: g.baslik, link: hazirPaylasimLinki(g.slug) }) }).catch(() => {});
  }, [gezi.data]);
  useEffect(() => {
    const yaziVar = !!gezi.data?.yazi_md?.trim();
    // Sekme yokken satırın alt çizgisi 52 px'in içinde.
    kaydirma.current.planAcik = !yaziVar || sekme === 'plan';
    kaydirma.current.ustOrtu = kenar.top + USTSATIR + (yaziVar ? SEKMELER_H : 0);
  }, [gezi.data, sekme, kenar.top]);

  if (gezi.isPending) {
    return (
      <View style={[s.ekran, s.ortala]}>
        <ActivityIndicator color={renk.ana} />
        {uzunSurdu ? (
          <View style={s.uzun}>
            <Text style={s.uzunMetin}>{t('davet.webAcilis.uzun')}</Text>
          </View>
        ) : null}
      </View>
    );
  }
  // #809 KK2: bulunmayan ya da yayından kalkmış gezi (PGRST116; `useGezi` yeniden denemez): kanvas `Sos_v6_Kapali`.
  // KK+1: alt metin doğru sebebi söyler (gezi kalkmış olabilir). KK+2: linkten açıldıysa "Bu link açılmıyor"; uygulama
  // içinden açıldıysa "Bu gezi açılmıyor" ve "Hazır gezilere bak" yığındaki listeye döner.
  if (gezi.isError && geziYok(gezi.error)) {
    if (link === '1') return <KapaliEkran baslik={t('paylasim.gecersizBaslik')} metin={t('hazirGezi.kapaliMetin')} />;
    return <KapaliEkran baslik={t('hazirGezi.kapaliUygulamaBaslik')} metin={t('hazirGezi.kapaliMetin')} onDugme={hazirGezilere} />;
  }
  if (gezi.isError || !gezi.data) {
    // #809 KK+4: ağ / sunucu hatasında ham kod yerine kanvastaki "Bağlanamadık" (`Ekran03dDavetHata` A); üstteki logo geri
    // götürür (yığın boşsa ana sayfaya). Sebep native'de Sentry'ye gider (`hataBildir`); sunucu düzelince "Tekrar dene" sayfayı kapatmadan açar.
    return <GeziYuklenemedi onTekrar={() => void gezi.refetch()} mesgul={gezi.isFetching} olay={gezi.errorUpdatedAt} />;
  }
  const g = gezi.data;
  const yaziVar = !!g.yazi_md?.trim();
  const aktifSekme: Sekme = yaziVar ? sekme : 'plan';
  // #408 KK2: kapak yalnız kendi kapağımız (gezi, yoksa şehir); yoksa amacın kapağı. Google fotoğrafı kapağa gerilmez (#390).
  // #1050 KK1: şehir kapağı kartla aynı yardımcıdan (`hazirGeziKapagi`; taslak şehir dahil, ör. Bolu), kart ve sayfa aynı fotoğraf.
  // #345 KK4 · #1050 KK2: atıf kapağın geldiği satırdan (gezi ya da şehir); başlık bloğunun altında gösterilir.
  const kapak = hazirGeziKapagi(g, sehirKapaklari.data);
  const kapakUri = kapak?.url ?? null;
  const kapakAtif = kapak?.atif ?? null;
  const ton = kapakTonu(g.amaclar, null);
  const gunDuraklari = g.gezi_gunleri.map((x) => x.gezi_duraklari.length);
  const altSatir = kartAltSatiri({ ...g, gunDuraklari });
  const kisaOzet = t('gezi.v6.ozet', { gun: gunDuraklari.length || g.gun_sayisi, durak: gunDuraklari.length ? gunDuraklari.reduce((a, b) => a + b, 0) : g.mekan_sayisi });
  const tarih = parcala(g.created_at.slice(0, 10));
  const alinmaSayisi = alinma.data ?? 0;
  // KK4: sekmeler sabit satırın (52 px) altına gelince harita gitmiştir; sabit satır ve sekmeler üstte kalır.
  const yapismaY = sekmeY - kenar.top - USTSATIR;

  const hedefeEkle = async (y: Yer, seyahatId: string) => {
    if (eklemeKilidi.current) return;
    eklemeKilidi.current = true;
    setMesgulId(y.anahtar);
    try {
      const sonuc = await ekle.mutateAsync({ seyahatId, yerId: null, place_id: y.place_id, primary_type: y.primary_type, lat: y.lat, lng: y.lng, dakika: y.dakika });
      setAlHata(null);
      const sy = hedefler.find((x) => x.id === seyahatId);
      // Yalnız bu dokunuşla listeye giren yer (taşınırsa eski seyahatten silinir; zaten listedeyse dokunulmaz).
      if (!eklendiGosterildi.current && sonuc?.yeni && sy) {
        eklendiGosterildi.current = true;
        setEklendi({ yer: y, seyahatId, metin: eklendiMetni(sy) });
      }
    } catch (e) {
      setAlHata(eklemeHatasi(e, 'gezi-mekan-ekle', () => void hedefeEkle(y, seyahatId)));
    } finally {
      eklemeKilidi.current = false;
      setMesgulId(null);
    }
  };
  // KK3: ✓ → listeden çıkar; + → hedef seyahate ekle; hedef yoksa önce "Hangi seyahate?".
  // #387 KK1: ✓ hemen silmez; bant kapanınca silinir. Bant açıkken aynı mekana + basılırsa çıkarma geri alınır.
  const degistir = async (y: Yer) => {
    const m = listedeki(y.place_id);
    if (m && hedef) return geriAlinabilir.cikar(m, y.ad);
    if (hedef && cikan?.placeId === y.place_id) return geriAlinabilir.geriAl();
    if (hedef) return hedefeEkle(y, hedef.id);
    setHedefMenusu({ bekleyen: y });
  };
  // #681 KK1: "Değiştir" → başka seyahat seçildi. Önce yeni seyahate eklenir, sonra eskisinden silinir (ekleme düşerse yer
  // eskisinde kalır). Eski satır önbellekte yoksa (liste daha yenilenmedi) taze okunur. Silme düşerse sayfa yeni seyahate geçer,
  // "eskisinden çıkarılamadı" ve "Tekrar dene" (ekleme yinelenmez: zaten listede). Taşınınca bant yeni seyahatle bir kez daha.
  const tasi = async (t0: { yer: Yer; seyahatId: string }, yeniId: string) => {
    setAlAcik(false);
    setTasinan(null);
    if (yeniId === t0.seyahatId) return;
    const tekrar = () => void tasi(t0, yeniId);
    if (eklemeKilidi.current) {
      setAlHata({ metin: t('gezi.v7.tasinmadi', { ad: t0.yer.ad }), tur: 'hata', tekrar });
      return;
    }
    setEklendi(null);
    const sy = hedefler.find((x) => x.id === yeniId);
    eklemeKilidi.current = true;
    setMesgulId(t0.yer.anahtar);
    let eklendiMi = false;
    try {
      await ekle.mutateAsync({ seyahatId: yeniId, yerId: null, place_id: t0.yer.place_id, primary_type: t0.yer.primary_type, lat: t0.yer.lat, lng: t0.yer.lng, dakika: t0.yer.dakika });
      eklendiMi = true;
      const onbellek = hedef?.id === t0.seyahatId ? hedefMekanlar.data?.find((m) => m.place_id === t0.yer.place_id)?.id : undefined;
      const eskiId = onbellek ?? (await mekanIdBul(t0.seyahatId, t0.yer.place_id));
      if (eskiId) {
        await sil.mutateAsync(eskiId);
        // #681 inceleme 4: `sil` sayfanın o anki seyahatine bağlı; taşımadan sonra eski seyahatin listesi açıkça yenilenir.
        void mekanlariYenile(t0.seyahatId);
      }
      setAlHata(null);
      if (sy) setEklendi({ yer: t0.yer, seyahatId: yeniId, metin: eklendiMetni(sy) });
    } catch (e) {
      if (eklendiMi) {
        hataBildir(e, 'gezi-mekan-tasi-sil');
        setAlHata({ metin: t('gezi.v7.eskisindenCikmadi', { ad: t0.yer.ad, seyahat: sy ? eklendiAdi(sy) : '' }), tur: 'hata', tekrar });
      } else setAlHata(eklemeHatasi(e, 'gezi-mekan-tasi', tekrar));
    } finally {
      if (eklendiMi) setSecilenHedefId(yeniId);
      eklemeKilidi.current = false;
      setMesgulId(null);
    }
  };
  const durakYeri = (d: GeziDuragi): Yer | null => {
    const pid = kimlik(d);
    if (!pid) {
      // #118: sebebi söyle — kimlik henüz çözülüyor / Google'da yok / sunucu hatası.
      const sebep = cozumSebebi(d.id);
      // #388 KK2 · KK4: sunucunun ham sebebi gösterilmez; Google adı da geçmez.
      setAlHata({ metin: canli.isPending ? t('anasayfa.cozuluyor') : sebep === 'bulunamadi' || !sebep ? t('anasayfa.bulunamadi') : t('anasayfa.ekleHata'), tur: 'hata' });
      return null;
    }
    return { anahtar: d.id, place_id: pid, ad: d.ad, primary_type: d.kategori, lat: d.lat, lng: d.lng, dakika: d.sure_dk };
  };
  const durakArti = (d: GeziDuragi) => {
    const y = durakYeri(d);
    if (y) degistir(y);
  };
  const durakListede = (d: GeziDuragi) => {
    const pid = kimlik(d);
    return !!pid && !!listedeki(pid);
  };
  const paneliAc = (placeId: string, hafif: IcerikHafif | null | undefined, dakika?: number) => {
    if (hafif) setPanel({ placeId, hafif, dakika: dakika ?? varsayilanDakika(hafif.primary_type) });
  };

  const sekmeSec = (yeni: Sekme) => {
    setSekme(yeni);
    // Yapışıkken sekme değişirse yeni içerik sekmelerin hemen altından başlar.
    if (yapisik) kaydirici.current?.scrollTo({ y: yapismaY, animated: false });
  };
  const sekmeler = yaziVar ? <Sekmeler deger={aktifSekme} onDeger={sekmeSec} /> : null;
  const kucukKapak = (boyut: number, kose: number) => (
    <View style={[s.kapak, { width: boyut, height: boyut, borderRadius: kose }]}>
      {kapakUri ? <Foto source={{ uri: kapakUri }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} /> : <AmacKapagi ton={ton} yukseklik={boyut} kose={kose} daire={false} />}
    </View>
  );

  const yeniSeyahat = () => {
    setAlAcik(false);
    // #614 madde 3: yeni gezi girişi temiz açılır (`n`).
    router.navigate({ pathname: '/(tabs)/yeni', params: { n: yeniGirisNo() } });
  };

  /** Yazıdaki mekanın DB verisi (yazının yer satırı, yoksa aynı mekanın gezi durağı) — panelin yedeği, kart, listeye ekleme. */
  const yaziYeri = (placeId: string): { hafif: IcerikHafif; durak: GeziDuragi | undefined } | null => {
    const durak = duraklar.find((d) => kimlik(d) === placeId);
    const m = yaziMekan.mekan(placeId) ?? (durak ? { ad: durak.ad, kategori: durak.kategori, lat: durak.lat, lng: durak.lng } : null);
    return m ? { hafif: icerikHafif(placeId, m), durak } : null;
  };
  // #681 KK3 (kanvas `HazirGezi_v7_Yazi`): yazıdaki mekan kart değil Plan satırı — 52 pt görsel, ad ve "tür · süre", sağda
  // Plan'daki ince "+" ya da ✓; üstte ve altta 1 px çizgi. Satır paneli açar; ekle / çıkar satırın erişilebilirlik eylemi de.
  const mekanKarti = (placeId: string) => {
    const bilgi = yaziYeri(placeId);
    if (!bilgi) return null;
    const { hafif, durak } = bilgi;
    const foto = yaziMekan.mekan(placeId)?.foto ?? (durak ? canli.data?.get(durak.id)?.foto_uri : null) ?? yaziMekan.foto(placeId);
    const y: Yer = { anahtar: placeId, place_id: placeId, ad: hafif.ad, primary_type: hafif.primary_type, lat: hafif.lat, lng: hafif.lng, dakika: durak?.sure_dk };
    const meta = [kategoriEtiketi(y.primary_type), durak ? sureMetni(durak.sure_dk) : null].filter(Boolean).join(' · ');
    const icinde = !!listedeki(placeId);
    const mesgul = mesgulId === placeId;
    const eylemVar = !mesgul && !cevrimdisi;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[hafif.ad, meta].filter(Boolean).join(', ')}
        accessibilityState={{ selected: icinde, busy: mesgul }}
        accessibilityHint={cevrimdisi ? t('ekleme.baglantiYokIpucu') : undefined}
        accessibilityActions={eylemVar ? [{ name: 'ekle', label: icinde ? t('ilOneri.eylemCikar') : t('ilOneri.eylemEkle') }] : undefined}
        onAccessibilityAction={(e) => {
          if (eylemVar && e.nativeEvent.actionName === 'ekle') degistir(y);
        }}
        onPress={() => paneliAc(placeId, hafif, listedeki(placeId)?.default_minutes ?? durak?.sure_dk)}
        style={({ pressed }) => [s.yaziSatir, pressed && { opacity: 0.85 }]}
        testID="gezi-yazi-mekan">
        <View style={s.yaziFoto}>{foto ? <Foto source={{ uri: foto }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Kamera />}</View>
        <View style={s.yaziMetin}>
          <Text style={s.yaziAd} numberOfLines={1}>
            {hafif.ad}
          </Text>
          {meta ? (
            <Text style={s.yaziMeta} numberOfLines={1}>
              {meta}
            </Text>
          ) : null}
        </View>
        <View style={s.dugmeAlani}>
          <InceEkle listede={icinde} mesgul={mesgul} pasif={cevrimdisi} ipucu={cevrimdisi ? t('ekleme.baglantiYokIpucu') : undefined} onPress={() => degistir(y)} />
        </View>
      </Pressable>
    );
  };
  const panelMekani = panel ? listedeki(panel.placeId) : undefined;

  return (
    <View style={s.ekran}>
      <ScrollView
        ref={kaydirici}
        contentContainerStyle={{ paddingBottom: 112 + kenar.bottom }}
        scrollEventThrottle={32}
        onLayout={(e) => (kaydirma.current.gorunurH = e.nativeEvent.layout.height)}
        onContentSizeChange={(_, h) => (kaydirma.current.icerikH = h)}
        onScroll={(e) => {
          const y = e.nativeEvent.contentOffset.y;
          kaydirma.current.y = y;
          const yeni = sekmeY > 0 && y >= yapismaY;
          if (yeni !== yapisik) setYapisik(yeni);
        }}>
        {/* KK1: üstte harita; hata verirse yalnız harita kutusu kart olur (#199 KK3), düğmeler çalışır. */}
        <HazirGeziHaritasi gezi={g} gunSira={gunSira} onGunSira={gunSec} onGeri={geri} onPaylas={paylas} />
        {/* KK2: 64 px kare kapak, ad ve iki gri satır (özet; "N gün · N durak · Tripmate rehberi"). */}
        <View style={s.baslikSatiri}>
          {kucukKapak(64, 12)}
          <View style={s.baslikMetin}>
            <Text style={s.baslik} numberOfLines={2} ellipsizeMode="tail" accessibilityRole="header">
              {g.baslik}
            </Text>
            {g.ozet ? (
              <Text style={s.gri} numberOfLines={1}>
                {g.ozet}
              </Text>
            ) : null}
            <Text style={s.gri} numberOfLines={1}>
              {altSatir}
            </Text>
            {/* #681 KK2 (#345 KK4): kapak atfı kutusuz, başlık bloğunun son satırı; kapak fotoğrafı yoksa yok. */}
            {kapakUri && kapakAtif ? <KapakAtfi atif={kapakAtif} satir /> : null}
          </View>
        </View>
        {/* KK3 · KK4: sekmelerin yeri (yazı yoksa sekme yok; yapışma yine buradan ölçülür). */}
        <View onLayout={(e) => setSekmeY(e.nativeEvent.layout.y)}>{sekmeler}</View>
        {aktifSekme === 'plan' ? (
          <View style={s.plan} onLayout={(e) => (planY.current = e.nativeEvent.layout.y)}>
            {/* Sekmeler aynı yerde: anahtar, bir sekmenin hatası öbürüne taşınmasın diye. */}
            <BolumSiniri key="plan" ad="gezi-plan">
              <GeziPlani
                gezi={g}
                canli={canli.data}
                listede={durakListede}
                mesgulId={mesgulId}
                onDurakEkle={durakArti}
                eklePasif={cevrimdisi}
                onGunY={(i, y) => (gunY.current[i] = y)}
                onGunBaslik={(i, b) => (gunBasliklari.current[i] = b)}
                onDurak={(d) => {
                  const pid = kimlik(d);
                  if (pid) paneliAc(pid, icerikHafif(pid, d), listedeki(pid)?.default_minutes ?? d.sure_dk);
                }}
              />
            </BolumSiniri>
          </View>
        ) : (
          <View style={s.yazi}>
            <BolumSiniri key="yazi" ad="gezi-yazi">
              {/* #325 KK4: logo süs; satır ekran okuyucuda tek öğe (yazar · tarih · okuma süresi). */}
              <View style={s.yazar} accessible testID="gezi-yazar-satiri">
                <View style={s.yazarKare}>
                  {/* #291 KK5 (Ekran 17): 18×11, kesik çizgi. */}
                  <Logo boyut={18} koyuZemin kesik gizli />
                </View>
                <Text style={s.yazarMetin}>
                  {[g.yazar_ad, `${tarih.gun} ${AYLAR[tarih.ay - 1]}`, t('gezi.okuma', { n: okumaSuresiDk(g.yazi_md) }), alinmaSayisi > 0 ? t('gezi.alindi', { n: alinmaSayisi }) : null].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <MdYazi kaynak={g.yazi_md} kenar={22} buyuk mekanKarti={mekanKarti} onMekan={(id) => paneliAc(id, yaziYeri(id)?.hafif, listedeki(id)?.default_minutes)} />
            </BolumSiniri>
          </View>
        )}
      </ScrollView>

      {/* KK4 (kanvas `Sayfa_v5_HazirGezi_Kayik`): kaydırınca üstte sabit satır ve altında sabit sekmeler. */}
      {yapisik ? (
        <View style={[s.yapisik, { paddingTop: kenar.top }]} testID="gezi-yapisik">
          <View style={[s.kisaSatir, !sekmeler && s.kisaSatirCizgi]}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('genel.geri')} onPress={geri} style={s.kisaDugme} hitSlop={4}>
              <Ikon ad="geri" boyut={20} renk={renk.metin} kalinlik={2.2} />
            </Pressable>
            {kucukKapak(36, 9)}
            <View style={s.kisaMetin}>
              <Text style={s.kisaAd} numberOfLines={1}>
                {g.baslik}
              </Text>
              <Text style={s.kisaAlt} numberOfLines={1}>
                {kisaOzet}
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t('gezi.paylas')} onPress={paylas} style={s.kisaDugme} hitSlop={4}>
              <Ikon ad="paylasV7" boyut={20} renk={renk.metin} kalinlik={2.2} />
            </Pressable>
            <KalpDugmesi geziId={g.id} boyut={20} stil={s.kisaDugme} />
          </View>
          {sekmeler}
        </View>
      ) : null}

      <View style={[s.altCubuk, { paddingBottom: Math.max(kenar.bottom, ALT_BOSLUK) }]} onLayout={(e) => {
          setAltCubukH(e.nativeEvent.layout.height);
          kaydirma.current.altOrtu = e.nativeEvent.layout.height;
        }}>
        {/* #388 inceleme: çevrimdışıyken + / ✓ pasif; nedeni aynı satırda. */}
        {alAcik ? null : alHata ? <EklemeDurumSatiri durum={alHata} metinStili={s.hata} /> : cevrimdisi ? <EklemeDurumSatiri durum={cevrimdisiDurumu()} metinStili={s.hata} /> : null}
        {/* KK5: solda "Tek bir gününü de alabilirsin" (tek günlük gezide yok), sağda turuncu "Seyahatime al". */}
        <View style={s.altSatir}>
          <Text style={s.altMetin} numberOfLines={2}>
            {g.gezi_gunleri.length > 1 ? t('gezi.altAlt') : ''}
          </Text>
          <Buton
            baslik={t('gezi.al')}
            tur="vurgu"
            stil={s.alDugmesi}
            onPress={() => {
              setAlHata(null);
              setTasinan(null);
              setAlAcik(true);
            }}
          />
        </View>
      </View>

      {alSayfasi.son ? (
        <BolumSiniri key={alSayfasi.anahtar} ad="gezi-al" yedek={() => <AlHatasi onKapat={() => setAlAcik(false)} />}>
          <GeziAl
            acik={alSayfasi.acik}
            gezi={g}
            kimlik={kimlik}
            ilkHedefId={tasinan?.seyahatId ?? hedef?.id ?? null}
            arkadas={tasinan ? undefined : arkadas}
            seciciAcik={!!tasinan}
            onSeyahatSec={tasinan ? (id) => void tasi(tasinan, id) : undefined}
            onKapat={() => {
              setAlAcik(false);
              setTasinan(null);
            }}
          />
        </BolumSiniri>
      ) : null}
      <SecimMenusu
        acik={!!hedefMenusu}
        baslik={t('anasayfa.hangiSeyahat')}
        secenekler={[
          ...hedefler.map((sy) => ({
            etiket: `${seyahatAdi(sy)}${sy.start_date && sy.end_date ? ` · ${tarihAraligi(sy.start_date, sy.end_date)}` : ''}`,
            onPress: () => {
              setSecilenHedefId(sy.id);
              // Seçilen seyahatte zaten varsa ekleme sessizce mevcut sayılır (23505).
              if (hedefMenusu?.bekleyen) hedefeEkle(hedefMenusu.bekleyen, sy.id);
            },
          })),
          { etiket: `+ ${t('gezi.yeniSeyahat')}`, onPress: yeniSeyahat },
        ]}
        onKapat={() => setHedefMenusu(null)}
      />

      {panel ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <BolumSiniri ad="gezi-mekan-paneli" yedek={() => <AlHatasi onKapat={() => setPanel(null)} />}>
            <MekanPaneli
              placeId={panel.placeId}
              hafif={panel.hafif}
              dakika={panelMekani?.default_minutes ?? panel.dakika}
              onSure={(fark) => {
                const yeni = Math.min(480, Math.max(15, (panelMekani?.default_minutes ?? panel.dakika) + fark));
                if (panelMekani) guncelle.mutate({ id: panelMekani.id, default_minutes: yeni });
                else setPanel({ ...panel, dakika: yeni });
              }}
              baglam="kesfet"
              icinde={!!panelMekani}
              mesgul={mesgulId === panel.placeId}
              pasif={cevrimdisi}
              ipucu={cevrimdisi ? t('ekleme.baglantiYokIpucu') : undefined}
              onCta={() => degistir({ anahtar: panel.placeId, place_id: panel.placeId, ad: panel.hafif.ad, primary_type: panel.hafif.primary_type, lat: panel.hafif.lat, lng: panel.hafif.lng, dakika: panel.dakika })}
              onYolTarifi={() =>
                Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${yolTarifiHedefi(panel.hafif, panel.hafif.ad)}&destination_place_id=${encodeURIComponent(panel.placeId)}&travelmode=walking`)
              }
              onKapat={() => setPanel(null)}
            />
          </BolumSiniri>
        </View>
      ) : null}
      {/* #387 inceleme 1: "Geri al" bandı alt çubuğun hemen üstünde ve mekan panelinden SONRA çizilir (paneldeki ✓'te de görünür). */}
      {cikan ? (
        <GeriAlBandi metin={cikan.metin} olay={cikan} onGeriAl={geriAlinabilir.geriAl} alt={altCubukH + 8} />
      ) : silHata ? (
        <GeriAlBandi metin={silHata} alt={altCubukH + 8} />
      ) : eklendi && !alAcik && !panel ? (
        // #681 KK1: "Seyahatime al" çubuğunun 12 pt üstünde.
        <GeriAlBandi
          metin={eklendi.metin}
          olay={eklendi}
          dugmeMetni={degistirilebilir ? t('gezi.v7.degistir') : undefined}
          onGeriAl={
            degistirilebilir
              ? () => {
                  setTasinan({ yer: eklendi.yer, seyahatId: eklendi.seyahatId });
                  setEklendi(null);
                  setAlHata(null);
                  setAlAcik(true);
                }
              : undefined
          }
          alt={altCubukH + 12}
        />
      ) : null}
    </View>
  );
}

/** #809 KK2: slug'a ait yayında gezi yok (bulunmayan ya da yayından kalkmış): `.single()` PostgREST PGRST116 döner. */
function geziYok(hata: unknown): boolean {
  return (hata as { code?: string } | null)?.code === 'PGRST116';
}

/** #199 KK3: üstte açılan pencere (Seyahatime al, mekan paneli) hata verirse sayfanın üstünde kapatılabilir küçük kart. */
function AlHatasi({ onKapat }: { onKapat: () => void }) {
  const kenar = useSafeAreaInsets();
  // #403 KK3: bölüm kartı gibi iki platformda da bir kez duyurulur.
  useOlayDuyurusu(t('genel.bolumHata'));
  return (
    <View style={[s.pencereHata, { bottom: kenar.bottom + 16 }]}>
      <Text style={s.hataKod} {...webCanliBolge}>
        {t('genel.bolumHata')}
      </Text>
      <Buton baslik={t('genel.geri')} tur="ikincil" onPress={onKapat} />
    </View>
  );
}

/**
 * #199 KK3: rota düzeyinde hata sınırı (Expo Router) — sayfanın bölüm sınırlarının dışında kalan bir hata (kapak, alt çubuk)
 * bütün uygulamayı değil yalnız bu sayfayı "Tekrar dene · Geri" (#403) kartına çevirir.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  // #403 KK2 · KK3: yayında yalnız genel metin ve "Tekrar dene"; hata özeti yalnız `__DEV__`'de, sebep Sentry'de. Metin iki
  // platformda da bir kez duyurulur.
  useEffect(() => {
    hataBildir(error, 'gezi-rota');
  }, [error]);
  useOlayDuyurusu(t('gezi.hata'), error);
  return (
    <View style={[s.ekran, s.ortala]}>
      <Text style={s.hata} {...webCanliBolge}>
        {t('gezi.hata')}
      </Text>
      {__DEV__ ? (
        <Text style={s.hataKod} selectable testID="gezi-hata-kodu">
          {hataOzeti(error)}
        </Text>
      ) : null}
      <Buton baslik={t('genel.tekrarDene')} onPress={() => retry()} />
      <Buton baslik={t('genel.geri')} tur="ikincil" onPress={geriGit} />
    </View>
  );
}

/**
 * #403 KK1 · KK3 (#809 KK+4 ekranı): yükleme hatası ("Bağlanamadık") iki platformda da duyurulur; "Tekrar dene" yine
 * düşerse (`olay`: hatanın zamanı) yeniden. Web'de canlı bölge.
 */
function GeziYuklenemedi({ onTekrar, mesgul, olay }: { onTekrar: () => void; mesgul: boolean; olay: number }) {
  useOlayDuyurusu(`${t('paylasim.agBaslik')}. ${t('paylasim.agMetin')}`, olay);
  return (
    <View style={s.ekran} {...webCanliBolge}>
      <AgHatasi onTekrar={onTekrar} mesgul={mesgul} />
    </View>
  );
}

/** #803 KK2 · #809 KK+4: geri; yığın boşsa (linkle ya da web'de doğrudan açıldı) ana sayfaya gider. */
function geriGit() {
  if (router.canGoBack()) router.back();
  else router.replace('/(tabs)');
}

/** #809 KK+3: web açılış katmanıyla aynı eşik (`scripts/web-davet-acilis.mjs`, 8 sn'de "Biraz uzun sürüyor"). */
const UZUN_MS = 8000;

/** #809 KK+3: `aktif` (yükleniyor) 8 sn sürerse true; yükleme biterse sıfırlanır. */
function useUzunSurdu(aktif: boolean): boolean {
  const [uzun, setUzun] = useState(false);
  useEffect(() => {
    if (!aktif) return;
    const z = setTimeout(() => {
      setUzun(true);
      // Not yeni eklenen bir görünüm; canlı bölgeye güvenilmez, açılınca bir kez duyurulur (web'deki `role="status"` gibi).
      AccessibilityInfo.announceForAccessibility(t('davet.webAcilis.uzun'));
    }, UZUN_MS);
    return () => {
      clearTimeout(z);
      setUzun(false);
    };
  }, [aktif]);
  return aktif && uzun;
}

/** #681 KK1: "… gezine eklendi" bandı bu kadar kalır. */
const EKLENDI_MS = 5000;

/** #681 KK1: bantta seyahatin adı — önerilen ad "Eskişehir Gezisi" ise "gezisi" tekrarlanmaz (Türkçe büyük/küçük harfle). */
function eklendiAdi(sy: Pick<SeyahatOzet, 'name' | 'city_label'>): string {
  const ad = seyahatAdi(sy).trim();
  const kirpik = ad.toLocaleLowerCase('tr-TR').endsWith(' gezisi') ? ad.slice(0, -' gezisi'.length).trim() : ad;
  return kirpik || ad;
}

/** #681 KK1: "{seyahat} gezine eklendi". */
function eklendiMetni(sy: Pick<SeyahatOzet, 'name' | 'city_label'>): string {
  return t('gezi.v7.eklendi', { seyahat: eklendiAdi(sy) });
}

/** Sabit satırın yüksekliği (kanvas `Sayfa_v5_HazirGezi_Kayik`). */
const USTSATIR = 52;
/** #702: animasyonlu kaydırmanın oturma süresi; gün başlığına odak ondan sonra. */
const GUN_ODAK_GECIKMESI_MS = 400;
/** Kaydırma yokken de kısa bekleme: TalkBack, seçili hali değişen hapa odağı geri vermesin. */
const GUN_ODAK_KISA_MS = 150;
/** Sekmeler: 42 px + 1 px alt çizgi. */
const SEKMELER_H = 43;
/** #680 KK2: alt çubuğun alt boşluğu, güvenli alan dahil 30 px (pano; Profil'deki sabit düğmeyle aynı kural). */
const ALT_BOSLUK = 30;

/** KK3 (kanvas): alt çizgili sekmeler — 42 px, seçili 3 px Mandalina çizgi ve 15/700 Lacivert; diğeri 15/500 gri. */
function Sekmeler({ deger, onDeger }: { deger: Sekme; onDeger: (s: Sekme) => void }) {
  return (
    <View style={s.sekmeler} accessibilityRole="tablist">
      {(['plan', 'yazi'] as const).map((k) => {
        const secili = deger === k;
        return (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: secili }} onPress={() => onDeger(k)} style={[s.sekme, secili && s.sekmeSecili]} hitSlop={{ left: 8, right: 8, top: 1, bottom: 1 }}>
            <Text style={[s.sekmeMetin, secili && s.sekmeMetinSecili]}>{k === 'plan' ? t('gezi.sekmePlan') : t('gezi.sekmeYazi')}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.zemin },
  ortala: { alignItems: 'center', justifyContent: 'center', gap: 12, padding: 20 },
  // KK2: 64 / 36 px kare kapak (kendi kapağımız ya da amacın kapağı).
  kapak: { overflow: 'hidden', backgroundColor: anaV5.fotoYok },
  baslikSatiri: { paddingTop: 16, paddingHorizontal: 16, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  baslikMetin: { flex: 1, minWidth: 0, gap: 2 },
  baslik: { fontFamily: yazi.ekstra, fontSize: 20, lineHeight: 23, letterSpacing: -0.2, color: renk.metin },
  gri: { fontFamily: yazi.normal, fontSize: 15, color: anaV5.ikincil },
  sekmeler: { paddingHorizontal: 16, flexDirection: 'row', gap: 24, borderBottomWidth: 1, borderBottomColor: anaV5.cizgi, backgroundColor: renk.zemin },
  sekme: { height: 42, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  sekmeSecili: { borderBottomColor: renk.vurgu },
  sekmeMetin: { fontFamily: yazi.orta, fontSize: 15, color: anaV5.ikincil },
  sekmeMetinSecili: { fontFamily: yazi.kalin, color: renk.metin },
  yapisik: { position: 'absolute', left: 0, right: 0, top: 0, backgroundColor: renk.zemin },
  kisaSatir: { height: USTSATIR, paddingLeft: 8, paddingRight: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  // Sekme yokken (yazısız gezi) satırın altında ayraç.
  kisaSatirCizgi: { borderBottomWidth: 1, borderBottomColor: anaV5.cizgi },
  kisaDugme: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  kisaMetin: { flex: 1, minWidth: 0 },
  kisaAd: { fontFamily: yazi.ekstra, fontSize: 16, color: renk.metin },
  kisaAlt: { fontFamily: yazi.normal, fontSize: 12, color: anaV5.ikincil },
  plan: { paddingHorizontal: 16 },
  yazi: { paddingTop: 18, gap: 14 },
  yazar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 22 },
  yazarKare: { width: 28, height: 28, borderRadius: 9, backgroundColor: renk.ana, alignItems: 'center', justifyContent: 'center' },
  yazarMetin: { flex: 1, fontFamily: yazi.yari, fontSize: 13, color: renk.ikincil },
  // #681 KK3: Plan satırı dilinde; üst ve alt 1 px çizgi. Bloklar arası 14 olduğundan paragraflarla arası -2 ile 12.
  yaziSatir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6, marginVertical: -2, borderTopWidth: 1, borderBottomWidth: 1, borderColor: anaV5.cizgi },
  yaziFoto: { width: 52, height: 52, borderRadius: 12, overflow: 'hidden', backgroundColor: anaV5.fotoYok },
  yaziMetin: { flex: 1, minWidth: 0, gap: 1 },
  yaziAd: { fontFamily: yazi.kalin, fontSize: 15, color: renk.metin },
  yaziMeta: { fontFamily: yazi.normal, fontSize: 13, color: anaV5.ikincil },
  // 32 pt ince "+" 44 pt dokunma alanında; görünür kenar satırın sağına hizalı (Plan ile aynı).
  dugmeAlani: { width: 44, height: 44, marginRight: -6, alignItems: 'center', justifyContent: 'center' },
  altCubuk: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, backgroundColor: renk.zemin, borderTopWidth: 1, borderTopColor: anaV5.cizgi, gap: 8 },
  altSatir: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  altMetin: { flex: 1, minWidth: 0, fontFamily: yazi.normal, fontSize: 14, color: anaV5.ikincil },
  // Kanvas: 52 px, tam yuvarlak, 22 px iç boşluk.
  alDugmesi: { height: 52, borderRadius: 26, paddingHorizontal: 22 },
  hata: { fontFamily: yazi.yari, fontSize: 12, color: renk.uyari, textAlign: 'center' },
  hataKod: { fontFamily: yazi.normal, fontSize: 11, lineHeight: 15, color: renk.ikincil, textAlign: 'center' },
  // #809 KK+3: web katmanının notu (kanvas `Ekran03eDavetWeb` B): Buz zemin, 16 px köşe, 14×16 iç boşluk, 14/700,
  // en çok 326 px, spinner'dan 20 px aşağıda (`ortala` aralığı 12 + 8).
  uzun: { width: '100%', maxWidth: 326, marginTop: 8, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, backgroundColor: renk.yuzey },
  uzunMetin: { fontFamily: yazi.kalin, fontSize: 14, lineHeight: 19.6, color: renk.metin, textAlign: 'center' },
  pencereHata: { position: 'absolute', left: bosluk.kenar, right: bosluk.kenar, padding: 16, gap: 10, borderRadius: 18, backgroundColor: renk.zemin, borderWidth: 1.5, borderColor: renk.ayrac },
});
