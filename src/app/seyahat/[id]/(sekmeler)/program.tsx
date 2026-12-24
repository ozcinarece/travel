import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { AppState, type AppStateStatus, BackHandler, Linking, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { GrupPenceresi } from '@/components/davet/GrupPenceresi';
import { KatilimSayfasi } from '@/components/davet/KatilimSayfasi';
import { ProfilOnayi } from '@/components/davet/ProfilOnayi';
import { KonumIzniUyarisi } from '@/components/gezi/KonumIzniSatiri';
import { kartKamerasi, odakIstegi } from '@/components/harita/cekirdek/kamera';
import { gunDuragiPini } from '@/components/harita/cekirdek/pinler';
import { HaritaEkrani } from '@/components/harita/HaritaEkrani';
import type { HaritaOdagi, HaritaSigdirma, Konum, YerDokunusu } from '@/components/harita/tipler';
import { GoogleYerKarti } from '@/components/haritaListe/HaritaListe';
import { BacakSecici, BacakSegmenti, SECICI_GENISLIK } from '@/components/program/BacakSecici';
import { DurakKartlari } from '@/components/program/DurakKartlari';
import { GEZI_KARTI_TAHMINI, GeziKarti, geziKartiAltBoslugu, KONUMUM_BEKLEME_MS, KONUMUM_BOYUT, KONUMUM_PANEL_ARASI, KonumumDugmesi, konumumPanelUstuAlt, PanelUstuKonumum } from '@/components/program/GeziKarti';
import { GunBasligi, gunOzetAdaylari } from '@/components/program/GunBasligi';
import { GunKartlari, gunEtiketKisa, gunHucresi } from '@/components/program/GunKartlari';
import { GunOteliSayfasi } from '@/components/program/GunOteliSayfasi';
import { HaritaUyariSatiri } from '@/components/program/HaritaUyariSatiri';
import { OtelSayfasi } from '@/components/program/OtelSayfasi';
import { OtelUcSatiri } from '@/components/program/OtelUcSatiri';
import { HarcamaFormu } from '@/components/harcama/HarcamaFormu';
import { MekanPaneli } from '@/components/mekan/MekanPaneli';
import {
  durakOzeti,
  HARITAYA_DON_HAP,
  haritayaDonYerlesimi,
  ListemBekliyorSatiri,
  type PlanSatirGorunumu,
} from '@/components/plan/PlanListesi';
import { PuanSayfasi } from '@/components/program/PuanSayfasi';
import { SecimMenusu, type SecimSecenegi } from '@/components/program/SecimMenusu';
import { GunMenusuSayfasi } from '@/components/plan/GunMenusuSayfasi';
import { PlanGenel, PlanGunDetayi, PlanHaritasi, GENEL_HARITA_BOY, GUN_HARITA_BOY, type KaydirmaDeposu, type YuzV13 } from '@/components/plan/PlanV13';
import { PlanHazirV13 } from '@/components/plan/PlanHazirV13';
import { DurakCekmecesi } from '@/components/gezi/DurakCekmecesi';
import { GeriAlBandi } from '@/components/listem/GeriAlBandi';
import { LISTE_YATAY, SiralaListesi, type SiralaSatiri } from '@/components/program/SiralaListesi';
import { SeyahatYukleme } from '@/components/seyahatler/SeyahatYukleme';
import { Avatar } from '@/components/ui/Avatar';
import { Ikon } from '@/components/ui/Ikon';
import { BildirimKatmani } from '@/components/ui/KisaBildirim';
import { useKapanisTutucu } from '@/components/ui/HareketliModal';
import { SayfaKaydirici } from '@/components/ui/sayfaCekme';
import { otelUcSatirlari, type Konaklama } from '@/features/konaklama/plan';
import { useDavetPaylas } from '@/features/davet/paylas';
import { useDavetiyeKartiniYaz } from '@/features/davet/sorgular';
import { OTEL_SERIT_ONEKI } from '@/features/konaklama/otelSeridi';
import { useGunOteliKaydet, useKonaklamalar, useTumGunlereOtel } from '@/features/konaklama/sorgular';
import { gunEklemeIndeksi } from '@/features/gunler/eklemeYeri';
import { useDuragaAta, useDuraklar, useDuraklariTasi, useDurakKaldir, useGunEkle, useGunEklemeyiGeriAl, useGunKaldirmayiGeriAl, useGunler, useGunuKaldir } from '@/features/gunler/sorgular';
import { olayYaz, sehirEslestir, useSehirler, useSehirYerleri } from '@/features/icerik/sorgular';
import { useKonum, yakinDurakId } from '@/features/konum/useKonum';
import { ekleyenAdi } from '@/features/mekan/ekleyenAdi';
import { useMekanGuncelle, useMekanlar, useMekanSil, useUyeler } from '@/features/mekanlar/sorgular';
import { aksamBoslugu, kapaliGunKisa, kmMetni, konumsuzAlt, planSatirlari, REHBER_YAKIN_M, tasinabilirGunler, YEMEK_RENGI } from '@/features/plan/planListesi';
import { useModalKapaninca } from '@/features/plan/modalKapaninca';
import { nedenBuGun, otomatikSiraYaz, useNedenBuGunSurumu } from '@/features/plan/nedenBuGun';
import { GUN_GERI_AL_MS, gunGeriAlMetni, gunHataMetni, gunMenusuAciklamasi, gunMenusuBasligi } from '@/features/plan/gunMenusu';
import { useAcilisBekle } from '@/features/plan/acilisBekle';
import { bosGunMetni, cagiriyorMetni, hazirTarihSatiri, planHazirCubuklari } from '@/features/plan/planHazir';
import { ilkAd } from '@/features/paylasim/baslik';
import { planHazirKapagi, useSehirKapaklari } from '@/features/icerik/sehirKapaklari';
import { gerekceMetni } from '@/features/sihirbaz/planKur';
import { seyahatAdi } from '@/features/sihirbaz/sihirbaz';
import { bacakMetniV13, bosGunAciklamasi, ekleyenYuzu, genelHaritaVerisi, gunBasligiV13, gunDetayiOlayKarari, type GunDetayiOlayi, gunDetayOzeti, gunHaritasiCizgileri, gunKartiAlt, gunKartiOzeti, gunBitisiHesaplaniyor, gundekiDuraklar, gundekiDurakSayisi, gunKartSureleri, gunSaatCipi, yuzRengiV13 } from '@/features/plan/genelBakis';
import { cekmeceAltSatiri, gezdimEylemi, yarinAltSatiri, yarinHedefi, yolAltSatiri } from '@/features/gezi/durakCekmecesi';
import { useGeriAlinabilirDurakKaldir } from '@/features/gezi/durakCikar';
import { GuneEklenemedi, type GunEklemesi, useGunEklemesiniGeriAl, useGuneEkle } from '@/features/gezi/bugunEkle';
import { eklenenleriSabitle, yakindaAdaylari, type YakinAday } from '@/features/gezi/yakinda';
import { ilEslesmesi, kategoriAdi, useIlYerleri } from '@/features/icerik/ilOnerileri';
import { bacakSecimi, bilinenYurumeSn, hapCifti, hapPinId, seciciBasligi, seciciSecenekleri } from '@/features/program/bacakSecimi';
import { kartListesi, odakKarti, type DurakKarti } from '@/features/program/durakKarti';
import { geriKalmaHesapla, kaydirmaYazimi, planGeriBandi } from '@/features/program/geriKalma';
import { gunHapiVerisi, pinDokunusu } from '@/features/program/gunHapi';
import { gunSigdirmasi, konumCizgisiYolu, konumYolu, programCizgileri, programPinleri, yolCizgisiAlinamadi, yolUzunluguM } from '@/features/program/haritaVerisi';
import { gizliyleSiradakiId, gunIlerlemesi, gunIlerlemesiEtiketi } from '@/features/program/geziKarti';
import { bacakAnahtari, useBacakModlari, useBacakModuKaydet, useDurakGuncelle, useGunGuncelle, useSiraYaz, varislariTemizle, type MatrisNoktasi } from '@/features/program/sorgular';
import { gunDuraklari, saatKisa, useGunProgrami, useSimdi } from '@/features/program/useProgram';
import { useProgramVerisi } from '@/features/program/useProgramVerisi';
import { HATA_SATIRI_MIN, IZIN_UYARISI_MIN, UYARI_SATIRI_MIN, haritaUyarisiAnahtari, ustUyariPayi, useOlculenYukseklik } from '@/features/program/uyariSatiri';
import { useBilinenMekanlar, useDurakIlYerleri } from '@/features/gezi/bilinenMekanlar';
import { geziyeGit } from '@/features/gezi/gezinti';
import { gorunenAd } from '@/features/gezi/gorunenAd';
import { useSeyahatId } from '@/features/seyahatler/baglam';
import { useSeyahat } from '@/features/seyahatler/sorgular';
import { usePuanKaydet, usePuanlar } from '@/features/puanlar/sorgular';
import { hafifOnbellek, useHafifYerler, useOnizleme, useSaatOnbellegi, useTamYer, type TamYer } from '@/features/yerler/api';
import { GUN_BILDIRIMI_MS, gunEklendiMetni, gunEkleEtiketi } from '@/features/yerler/gunBaglami';
import { t } from '@/i18n';
import { useOlayDuyurusu, webCanliBolge } from '@/lib/duyuru';
import { kategoriEtiketi, sureMetni, varsayilanDakika } from '@/lib/kategori';
import { mesafeMetni } from '@/lib/mesafe';
import { izBirak } from '@/lib/hataRaporu';
import { onayIste } from '@/lib/onay';
import { useOturum } from '@/lib/oturum';
import { AYLAR, GUNLER, haftaGunu, parcala, tarihEkle } from '@/lib/takvim';
import type { Durak, Gun, Mekan, Seyahat } from '@/lib/tipler';
import { useCevrimdisi } from '@/lib/baglanti';
import { kacinciGun, saatEkli, yerelAn, yerelTarih } from '@/lib/zaman';
import { cizgiOrtasi } from '@/lib/polyline';
import { googleGunu, type Periyot } from '@/schedule/acilis';
import { yuruyusDk } from '@/schedule/program';
import { arasindaAnahtar } from '@/schedule/sira';
import { konumsuzSabitSira, varsayilanSira } from '@/schedule/siralama';
import { bacakModu, dakikaSaat, kestirimAracSn, kestirimYuruyusSn, saatDakika, type BacakSecimi } from '@/schedule/tempo';
import { elleBuradaId } from '@/features/konum/elleVaris';
import { haritaMerkezi, konumsuzHal, konumu, konumVar, YEDEK_ZOOM, yedekMerkezMi, yolTarifiHedefi } from '@/lib/konum';
import { useSeyahatMerkezi } from '@/features/seyahatler/merkez';
import { bosluk, dikeyDokunmaPayi, geziHaritasi, gunRengi, kose, minDokunma, renk, yazi, yuzRenkleri } from '@/theme';
import { gezidekilerEtiketi } from '@/features/davet/gezidekiler';

// PRD 3.3 KK3: 20 dk yürüyüş ≈ 1,5 km.
const YURUME_YARICAPI_M = 1500;
/** #140 KK2: sürükleme kaydı sonrası başlıkta "Kaydedildi ✓" bu kadar kalır. */
const KAYDEDILDI_MS = 4000;
/** #1577 KK3: "+ Durak ekle" ikincil (kenarlı) düğme, 40 pt (önce 52 pt dolu turuncu). */
const DURAK_EKLE_H = 40;
/** #1088 KK1 → #1577 KK3: sabit "+ Durak ekle"nin gövdeden aldığı yer — üst 8 + düğme 40 + alt menüyle 12. */
const DURAK_EKLE_PAYI = 8 + DURAK_EKLE_H + 12;
/** #1577 KK1 · KK5: gün açıkken alt panelin yarım kademesi (önce %45, `HaritaEkrani` `YARI_ORAN`). İssue ~%60 diyor; 390×844'te
 * %60 görünen durağı yalnız +1 artırıyordu (KK5 en az +2), %65 ile +2. Tam kademe aynı. */
const PLAN_YARI_ORAN = 0.65;
/** #1577 KK2: gün başlığı satırı ≤ 44 pt. */
const GUN_BASLIK_H = 44;
/** #1088 KK1: düğme altta sabitken listenin en az yüksekliği (bir durak satırı + bacak). */
const LISTE_EN_AZ_DUGMELI = 88;

/** #45 §3: alt panel üç hal. */
type PanelHali = 'katli' | 'yari' | 'tam';

/**
 * #42 Program v0.5 — tek ekran: harita + alt panel. Panel katlıyken tek satır özet (seyahat gününde canlı ilerleme);
 * yukarı çekilince çizelge (3.7) aynı panelde açılır. Pine dokununca panel "pin paneli"ne döner (gün atama, süre, detay).
 * #43: "Vardık" → "Tamamlandı" + otomatik tamamlanma; konumla sessiz varış kaydı.
 */
export default function ProgramEkrani() {
  const id = useSeyahatId();
  const { gun: gunParam, eklenenGun, eklenenDurak, eklenenMekan, atlanan, katildin, planKuruldu, otel: otelParam, n: istekNo, harita: haritaParam, davet: davetParam, duzenle: duzenleParam } = useLocalSearchParams<{
    /** #182: "1" → harita görünümü (Gezi sayfasının "Haritada gör"ü). */
    harita?: string;
    /** #1089: "1" → Gezi sayfasının gün kartı; bugün olmayan gün düzenleme görünümüyle açılır (#1060). */
    duzenle?: string;
    /** #181: Gezi sayfasından her istekte yeni; sekme zaten açıksa gün / otel / plan hazır isteği yeniden uygulanır. */
    n?: string;
    gun?: string;
    /** #193 KK4: gezi yeni seyahat olarak açıldı ("3 gün, 14 durak eklendi"). */
    eklenenGun?: string;
    eklenenDurak?: string;
    eklenenMekan?: string;
    atlanan?: string;
    katildin?: string;
    planKuruldu?: string;
    atanmamis?: string;
    otel?: string;
    /** #574 → #667 KK1: gezi oluşturulurken "+" (link) seçildi; Planın hazır açılınca davet linki paylaşımı bir kez açılır. */
    davet?: string;
  }>();
  // #118 KK4: "Geziyi seyahatime al" sonrası bildirim ("3 durak eklendi · 11 mekan listende"; atlanan varsa eki).
  const [gezidenBildirim, setGezidenBildirim] = useState<string | null>(() => {
    const d = Number(eklenenDurak ?? 0);
    const m = Number(eklenenMekan ?? 0);
    if (!eklenenDurak && !eklenenMekan) return null;
    const ana = eklenenGun ? t('program.gezidenYeni', { gun: Number(eklenenGun), durak: d }) : d > 0 ? t('program.gezidenEklendi', { durak: d, mekan: m }) : t('program.gezidenEklendiListe', { mekan: m });
    const a = Number(atlanan ?? 0);
    return a > 0 ? `${ana} · ${t('gezi.cozumYok', { n: a })}` : ana;
  });
  useEffect(() => {
    if (!gezidenBildirim) return;
    const z = setTimeout(() => setGezidenBildirim(null), 4500);
    return () => clearTimeout(z);
  }, [gezidenBildirim]);
  const seyahat = useSeyahat(id);
  const gunler = useGunler(id);
  const duraklar = useDuraklar(id);
  const mekanlar = useMekanlar(id);
  const konaklamalar = useKonaklamalar(id);
  if (!id || !seyahat.data || !gunler.data || !duraklar.data || !mekanlar.data || !konaklamalar.data) {
    return <SeyahatYukleme sorgular={[seyahat, gunler, duraklar, mekanlar, konaklamalar]} kimlikYok={!id} />;
  }
  return (
    <>
      <ProgramSekmesi
        key={id}
        seyahat={seyahat.data}
        gunler={gunler.data}
        duraklar={duraklar.data}
        mekanlar={mekanlar.data}
        konaklamalar={konaklamalar.data}
        gunParam={gunParam}
        katildin={katildin === '1'}
        planKuruldu={planKuruldu === '1'}
        davetAc={planKuruldu === '1' && davetParam === '1'}
        otelAcik={otelParam === '1'}
        istekNo={istekNo}
        haritaAcik={haritaParam === '1'}
        gunDuzenle={duzenleParam === '1'}
      />
      {gezidenBildirim ? (
        <BildirimKatmani style={s.gezidenBildirim} pointerEvents="none">
          <Text style={s.gezidenBildirimMetin}>{gezidenBildirim}</Text>
        </BildirimKatmani>
      ) : null}
    </>
  );
}

/** #582 KK3: "Pzt kapalı" (gün kısaltması günün tarihinden) ve ekran okuyucu için "Pazartesi kapalı"; kapalı değilse ya da saat
 * bilinmiyorsa null (Ürün kararı: KK3 yalnız saat biliniyorsa; liste saat için Google'a istek atmaz). */
function kapaliUyarisi(tarih: string | null, periyotlar: Periyot[] | null | undefined): { kisa: string; uzun: string } | null {
  const gun = kapaliGunKisa(tarih, periyotlar);
  return gun && tarih ? { kisa: t('plan.kapaliGun', { gun }), uzun: t('plan.kapaliGun', { gun: GUNLER[haftaGunu(tarih)] }) } : null;
}

/** #1261: günün durak kümesi (kimlik, atlanma; sıra anahtarı değil) — yürüyüş matrisi bu kümeye göre istenir. */
function durakKumesi(gd: Durak[]): string {
  return gd
    .map((d) => `${d.id}:${d.skipped}`)
    .sort()
    .join(',');
}

function gunBasligi(gun: Gun): string {
  if (!gun.date) return t('program.altTarihsiz');
  const { ay, gun: g } = parcala(gun.date);
  return `${GUNLER[haftaGunu(gun.date)]} ${g} ${AYLAR[ay - 1]}`;
}

function ProgramSekmesi({
  seyahat,
  gunler,
  duraklar,
  mekanlar,
  konaklamalar,
  gunParam,
  katildin,
  planKuruldu,
  davetAc,
  otelAcik,
  istekNo,
  haritaAcik,
  gunDuzenle,
}: {
  seyahat: Seyahat;
  gunler: Gun[];
  duraklar: Durak[];
  mekanlar: Mekan[];
  konaklamalar: Konaklama[];
  gunParam?: string;
  /** #137 KK1: davetle katılım sonrası "Katıldın ✓" alt sayfası. */
  katildin?: boolean;
  /** #667 KK1: sihirbazın "Planı kur"u, Gezi sayfasının "Planı kur"u ya da gezi oluşturma (#574) sonrası "Planın hazır". */
  planKuruldu?: boolean;
  /** #574: "Planın hazır" açılınca davet linki paylaşımı bir kez açılır. */
  davetAc?: boolean;
  /** #144: Seyahatler'deki "Otel yok" çipi "Nerede kalıyorsun?" sayfasıyla açar. */
  otelAcik?: boolean;
  istekNo?: string;
  haritaAcik?: boolean;
  /** #1089: Gezi sayfasının gün kartı (`gun` ile); bugün olmayan gün doğrudan düzenleme görünümüyle açılır. */
  gunDuzenle?: boolean;
}) {
  const { session } = useOturum();
  const ekran = useWindowDimensions();
  const uyeler = useUyeler(seyahat.id);
  // #137 KK6: Grup penceresi (yüzlere dokununca); KK1 karşılama sayfası (bir kez, kapatınca kalkar).
  const [grupAcik, setGrupAcik] = useState(false);
  const [karsilamaAcik, setKarsilamaAcik] = useState(!!katildin);
  // #667 KK1: "Planın hazır" tam ekranı (bir kez); #139 KK7: otel şeridi ("Şimdi değil" cihazda hatırlanır) ve "Nerede kalıyorsun?" sayfası.
  const [planHazirAcik, setPlanHazirAcik] = useState(!!planKuruldu);
  // #667 KK1: "Planın hazır"daki paylaşım; web'de link kopyalanınca ekranın altında "Link kopyalandı" (Gezi sayfasıyla aynı).
  const [hazirBildirim, setHazirBildirim] = useState<string | null>(null);
  // #702: "Gönder" ölçümü paylaşım sürerken yeniden yazılmasın (çift dokunuş).
  const hazirGonderiyor = useRef(false);
  const davet = useDavetPaylas(seyahat, (sonuc) => {
    if (sonuc === 'kopyalandi') setHazirBildirim(t('davet.linkKopyalandi'));
  });
  useEffect(() => {
    if (!hazirBildirim) return;
    const z = setTimeout(() => setHazirBildirim(null), 2800);
    return () => clearTimeout(z);
  }, [hazirBildirim]);
  const [nereKaliyorAcik, setNereKaliyorAcik] = useState(!!otelAcik);
  const tumGunlereOtel = useTumGunlereOtel(seyahat.id);
  // #1447 KK1: haritanın üstündeki otel şeridi kalktı (tek giriş listedeki başlangıç satırı); "Şimdi değil" kaydı Gezi sayfasının
  // Sıradaki adımı için cihazda kalır (#181, `OTEL_SERIT_ONEKI`).
  const otelSeridiniGizle = () => {
    AsyncStorage.setItem(OTEL_SERIT_ONEKI + seyahat.id, '1').catch(() => {});
  };
  const durakGuncelle = useDurakGuncelle(seyahat.id);
  const durakKaldir = useDurakKaldir(seyahat.id);
  const siraYaz = useSiraYaz(seyahat.id);
  const gunGuncelle = useGunGuncelle(seyahat.id);
  const gunEkle = useGunEkle(seyahat.id);
  const gunEklemeyiGeriAlMut = useGunEklemeyiGeriAl(seyahat.id);
  const gunuKaldirMut = useGunuKaldir(seyahat.id);
  const gunGeriAlMut = useGunKaldirmayiGeriAl(seyahat.id);
  const duraklariTasiMut = useDuraklariTasi(seyahat.id);
  const ata = useDuragaAta(seyahat.id);
  const mekanGuncelle = useMekanGuncelle(seyahat.id);
  const mekanSil = useMekanSil(seyahat.id);

  const bugunIndex = kacinciGun(seyahat);
  // #120 KK4: hata kartı için iz — ekran kuruldu (gün, durak, mekan sayısı).
  useEffect(() => {
    izBirak('program', `kuruldu · gün ${gunler.length} · durak ${duraklar.length} · mekan ${mekanlar.length}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [seciliGunId, setSeciliGunId] = useState<string | null>(null);
  // #1089 KK1 · KK2: Gezi sayfasının gün kartından (`gun` + `duzenle`) bugün olmayan gün → düzenleme görünümü (gün haritası +
  // yarı açık sıra listesi, #1060); bugünün kartı eski gün detayını açar. Geri "‹ Gezi" ile tek adımda Gezi'ye (KK3).
  const duzenlemeIstegi = (hedef: Gun | undefined) => !!gunDuzenle && !!hedef && hedef.index !== bugunIndex;
  const [ilkDuzenleme] = useState(() => duzenlemeIstegi(gunler.find((g) => String(g.index) === gunParam)));
  // #182 KK1: Plan sekmesi "liste önce"; harita (kanvas 10 · 12) "Haritayı aç" ya da "Sırayı düzenle" ile tam ekran açılır.
  // KK7: listede Google'a istek yok — yürüyüş / rota yalnız önbellekten, adlar DB'den ya da oturum önbelleğinden.
  // #396 KK1 (`Sayfa_v5_PlanHazir`): Plan hazır çekmecesi haritanın üstünde açılır.
  const [gorunum, setGorunum] = useState<'liste' | 'harita'>(haritaAcik || ilkDuzenleme ? 'harita' : 'liste');
  // Harita Gezi'den ("Haritada gör") açıldıysa geri Gezi'ye döner, listeye değil.
  const [haritaGezidenAcildi, setHaritaGezidenAcildi] = useState(!!haritaAcik || ilkDuzenleme);
  const harita = gorunum === 'harita';
  // #667 KK3 · KK4: liste görünümü genel bakışla açılır; gün kartına dokununca gün detayı. Gezi sayfasının gün kartından
  // (`gun` parametresi) gelince doğrudan o günün detayı.
  const [gunDetayi, setGunDetayi] = useState(() => !ilkDuzenleme && !!gunParam && gunler.some((g) => String(g.index) === gunParam));
  const [panel, setPanel] = useState<PanelHali>(ilkDuzenleme ? 'yari' : 'katli');
  // #672: gün detayından Yer ekle'ye gidildi (dönüşte aynı gün açık kalır). #674 KK8: gün oteli sayfasının "Haritadan seç"i de
  // (detaydan açıldıysa) aynı bayrağı kaldırır.
  const yerEkleyeGidildi = useRef(false);
  // #674 KK1: genel bakışın kaydırma konumu; gün detayı ya da gün haritası açılınca genel bakış çizimden kalkar, dönünce bu
  // konumla açılır (5. günden dönen 5. günün kartını görür).
  const genelKaydirma = useRef(0);
  const genelKaydirmaDeposu = useMemo<KaydirmaDeposu>(
    () => ({
      oku: () => genelKaydirma.current,
      yaz: (y) => {
        genelKaydirma.current = y;
      },
    }),
    [],
  );
  // #1060: güne dokunarak açılan düzenleme görünümü (harita + liste) gün detayının yerini aldı; aynı kurallarla kapanır (#667 KK3, #672).
  const gundenAcildi = useRef(ilkDuzenleme);
  // Aynı bilgi render için (gündeyken açılış odak kartı açılmaz; liste görünür kalır). Haritadan çıkınca sıfırlanır.
  const [gundenAcik, setGundenAcik] = useState(ilkDuzenleme);
  const gundenAcikYap = useCallback((v: boolean) => {
    gundenAcildi.current = v;
    setGundenAcik(v);
  }, []);
  useEffect(() => {
    gundenAcildi.current = gundenAcik;
  }, [gundenAcik]);
  // #1089: sekme açıkken gelen düzenleme isteği; önceki açık kart / bacak / gün hapı aşağıda (tanımlarından sonra, aynı "önceki render" deseniyle) kapanır.
  const [duzenlemeTemizle, setDuzenlemeTemizle] = useState(0);
  // #181: sekme açıkken Gezi sayfasından gelen istek (gün kartı, "Otel seç", "Planı kur"); "önceki render" deseni — ilk
  // kurulumda useState başlangıçları zaten uygular.
  const [oncekiIstek, setOncekiIstek] = useState(istekNo);
  if (istekNo !== oncekiIstek) {
    setOncekiIstek(istekNo);
    const hedef = gunler.find((g) => String(g.index) === gunParam);
    const duzenle = duzenlemeIstegi(hedef);
    if (hedef) setSeciliGunId(hedef.id);
    setGunDetayi(!!hedef && !duzenle);
    if (otelAcik) setNereKaliyorAcik(true);
    if (planKuruldu) setPlanHazirAcik(true);
    setGorunum(haritaAcik || duzenle ? 'harita' : 'liste');
    setHaritaGezidenAcildi(!!haritaAcik || duzenle);
    // Ref (`gundenAcildi`) render'da yazılmaz; aşağıdaki effect durumla eşitler.
    setGundenAcik(duzenle);
    if (duzenle) {
      setPanel('yari');
      setDuzenlemeTemizle((n) => n + 1);
    }
  }
  const gun = gunler.find((g) => g.id === seciliGunId) ?? gunler.find((g) => String(g.index) === gunParam) ?? gunler.find((g) => g.index === bugunIndex) ?? gunler[0];
  const [puanDurakId, setPuanDurakId] = useState<string | null>(null);
  const [listeMenuAcik, setListeMenuAcik] = useState(false);
  // #56 §2: günün oteli alt sayfası.
  const [otelSayfasi, setOtelSayfasi] = useState(false);
  const gunOteliKaydet = useGunOteliKaydet(seyahat.id);
  const [seciliMekanId, setSeciliMekanId] = useState<string | null>(null);
  // #91 B: diğer gün noktasına dokunuldu → üstünde gün hapı (mekan kimliği); haritaya / başka pine dokununca kapanır.
  const [gunHapiMekanId, setGunHapiMekanId] = useState<string | null>(null);
  // #99: açık durak kartı (seçili günün durağı) + kamera odağı; son zoom bölge olayından (kart kamerası aynı ölçekte kalır).
  const [kartDurakId, setKartDurakId] = useState<string | null>(null);
  const [odak, setOdak] = useState<HaritaOdagi | undefined>(undefined);
  const sonZoom = useRef(15);
  const [menuDurak, setMenuDurak] = useState<Durak | null>(null);
  const [gunSecDurak, setGunSecDurak] = useState<Durak | null>(null);
  // #1206 KK1: bant kendi kaynağını taşır. Aynı metni (`program.hata`) başka eylemler de yazar; başarılı sıra yazımı yalnız
  // kendi bandını kaldırır, başka eylemin hatası görünür kalır.
  // #1234 KK6: otomatik sıra yazımının bandı güne bağlı (`siraHataGunleri`): yalnız o günde görünür, yalnız o günün başarılı
  // sıra yazımıyla ya da başarılı sürükle-bırakıyla kalkar. Eylem hatası (`eylemHata`) güne bağlı değil, önce o görünür.
  const [eylemHata, setEylemHata] = useState<string | null>(null);
  // #1246 KK3: her yeni eylem hatası bir olay; aynı metin (`program.hata`) art arda gelse de yeniden duyurulur.
  const [eylemHataOlayi, setEylemHataOlayi] = useState(0);
  const eylemHatasi = useCallback((metin: string) => {
    setEylemHata(metin);
    setEylemHataOlayi((n) => n + 1);
  }, []);
  const [siraHataGunleri, setSiraHataGunleri] = useState<ReadonlySet<string>>(() => new Set());
  const siraHatasiEkle = useCallback((gunId: string) => setSiraHataGunleri((s) => (s.has(gunId) ? s : new Set(s).add(gunId))), []);
  const siraHatasiKaldir = useCallback(
    (gunId: string) =>
      setSiraHataGunleri((s) => {
        if (!s.has(gunId)) return s;
        const y = new Set(s);
        y.delete(gunId);
        return y;
      }),
    [],
  );
  // #1234 KK6: gün haritası ve gün detayı seçili günün sıra bandını da gösterir; genel bakış yalnız eylem hatasını.
  // #1261 KK2: sıra bandı kendi metniyle (`program.siraHata`: kendiliğinden yeniden denenir); eylem hataları `program.hata`.
  const hata = eylemHata ?? (gun && siraHataGunleri.has(gun.id) ? t('program.siraHata') : null);
  // KK5 (#667) · #873 KK6: Çıkar'ın 5 sn'lik Geri al süresinde durak listede ve haritada gizli: pin, rota çizgisi, gezi kartı ve
  // konum çizgisi onsuz anlatılır; Geri al'da geri gelir.
  const geriAlinabilir = useGeriAlinabilirDurakKaldir(seyahat.id, () => eylemHatasi(t('listem.hata')));
  const gizliDurak = geriAlinabilir.bekleyen?.durakId ?? null;
  // #873 KK1 · KK2: mekan panelinin hali (tam halde panelin üstündeki Konumum gizli) ve Konumum'un alttan uzaklığı (ölçülen).
  // Panel tam ekran açılır (#142); Konumum yalnız yarım halde görünür ve ekran okuyucuya açıktır.
  const [mekanPanelHali, setMekanPanelHali] = useState<'katli' | 'yari' | 'tam'>('tam');
  const [panelUstuAlt, setPanelUstuAlt] = useState(0);
  // #55 §A5–6: başlık + gün seçici yüksekliği (harita sığdırma ve hap gizleme payı).
  const [ustYukseklik, setUstYukseklik] = useState(0);
  // #55 §C10: planlama aşamasında uzun basılan durak / mekan (Başka güne al · Günden çıkar · Listeden sil).
  const [uzunBasilan, setUzunBasilan] = useState<Mekan | null>(null);
  // #183 KK4: durak menüsünden "Harcama ekle" — form o durağa bağlı açılır.
  const [harcamaDuragi, setHarcamaDuragi] = useState<string | null>(null);
  // #140 KK2: sürükleme arka planda kaydedilince başlıkta "Kaydedildi ✓" (birkaç saniye).
  const [kaydedildi, setKaydedildi] = useState(0);
  useEffect(() => {
    if (!kaydedildi) return;
    const z = setTimeout(() => setKaydedildi(0), KAYDEDILDI_MS);
    return () => clearTimeout(z);
  }, [kaydedildi]);
  // #140: başlangıç saati seçimi (listede başlangıç satırının saatine dokununca).
  const [baslangicMenu, setBaslangicMenu] = useState(false);
  const qc = useQueryClient();

  // #101: bacak ulaşım türü — çift bazlı elle seçimler; açık seçici (harita hapı ya da panel satırı) ve o bacağın noktaları
  // (araba yolu yalnız seçici açıkken istenir, KK4).
  const modlar = useBacakModlari(seyahat.id);
  const bacakKaydet = useBacakModuKaydet(seyahat.id);
  const [acikBacak, setAcikBacak] = useState<{ from: MatrisNoktasi; to: MatrisNoktasi; kaynak: 'harita' | 'panel' } | null>(null);
  // #1089: Gezi'nin gün kartından gelen düzenleme isteği önceki açık kartı, bacağı ve gün hapını kapatır (`gunuAc` ile aynı).
  const [sonDuzenlemeTemizle, setSonDuzenlemeTemizle] = useState(duzenlemeTemizle);
  if (duzenlemeTemizle !== sonDuzenlemeTemizle) {
    setSonDuzenlemeTemizle(duzenlemeTemizle);
    setGunHapiMekanId(null);
    setKartDurakId(null);
    setAcikBacak(null);
  }
  // Sıra mantığı (siraDurumu, sıra yazımı, taşı, güne ekle) süzülmemiş listeyle çalışır: yeri henüz gelmemiş durakta `bekle` der.
  const gunDurak = useMemo(() => (gun ? gunDuraklari(gun, duraklar) : []), [gun, duraklar]);
  // #1542 KK1 · KK3: otomatik sıralı günün haritasında rota isteği sıra kararını bekler (karar matris gelince aşağıdaki sıra
  // efektinde verilir; o efekt `siraKarari`nı bu güne ve durak kümesine ayarlar). Karar beklenirken rota yalnız önbellekten;
  // sıra değişecekse tek route-legs yazılmakta olan hedef sırayla gider (RPC sonucu beklenmez). RPC düşerse mutasyon bekleyen
  // değildir, rota mevcut (eski) sırayla istenir. Sıra değişmeyen günde karar sonrası tek rota, mevcut sırayla.
  const [siraKarari, setSiraKarari] = useState('');
  const kararAnahtari = gun ? `${gun.id}|${gun.start_stay_id ?? ''}|${gun.end_stay_id ?? ''}|${durakKumesi(gunDurak)}` : '';
  const yazilanSira = ((): string[] | undefined => {
    const y = siraYaz.variables;
    if (!y || y.gunId !== gun?.id) return undefined;
    if (siraYaz.isPending) return y.sira.map((u) => u.id);
    if (!siraYaz.isSuccess) return undefined;
    // Başarıdan hemen sonra önbellek yeni sırada, ama ekranın durakları (üst bileşenden) bir çizim geç gelebilir: o çizimde de
    // hedef sıra (yoksa rota bir an eski sırayla istenir). Önbellekte başka bir sıra varsa (sonradan değişti) hedef kullanılmaz.
    const anahtar = new Map(y.sira.map((u) => [u.id, u.order_key]));
    const onbellek = new Map((qc.getQueryData<Durak[]>(['duraklar', seyahat.id]) ?? []).map((d) => [d.id, d.order_key]));
    const yazildi = y.sira.every((u) => onbellek.get(u.id) === u.order_key);
    const ekranda = gunDurak.every((d) => !anahtar.has(d.id) || d.order_key === anahtar.get(d.id));
    return yazildi && !ekranda ? y.sira.map((u) => u.id) : undefined;
  })();
  const rotaSirasi = !harita || !gun || gun.order_manual ? undefined : siraKarari !== kararAnahtari ? ('bekle' as const) : yazilanSira;
  const verisi = useProgramVerisi({
    seyahat,
    gunler,
    duraklar,
    mekanlar,
    seciliGun: gun,
    konaklamalar,
    modlar: modlar.data,
    aracBacagi: acikBacak,
    ag: harita,
    rotaAg: harita || (gunDetayi && !!gun),
    rotaSirasi,
  });
  const seyahatMerkezi = useSeyahatMerkezi(seyahat).merkez;
  // #318 inceleme 4: harita ilk merkezle kurulur; canlı şehir konumu harita kurulduktan sonra gelirse kamera oraya kayar
  // (bir kez). Kurulumda konum zaten hazırsa (kalıcı önbellek) harita onunla açılır, kamera kaymaz.
  const merkezBekleniyor = useRef(seyahatMerkezi == null);
  useEffect(() => {
    if (!merkezBekleniyor.current || konumVar(seyahat) || !seyahatMerkezi || verisi.otel || mekanlar.some(konumVar)) return;
    merkezBekleniyor.current = false;
    setOdak((o) => odakIstegi(o, seyahatMerkezi, 13));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seyahatMerkezi?.lat, seyahatMerkezi?.lng]);
  // #56: seçili günün başlangıç (otel) ve bitiş noktası.
  const { otel, seciliUclar } = verisi;
  const bitisOtel = seciliUclar.bitis ? { lat: seciliUclar.bitis.lat, lng: seciliUclar.bitis.lng } : null;
  const mekanIle = useMemo(() => new Map(mekanlar.map((m) => [m.id, m])), [mekanlar]);
  const durakIle = useMemo(() => new Map(duraklar.map((d) => [d.place_ref, d])), [duraklar]);
  // #1159 KK2: gün detayı listesi gün kartıyla aynı süzgeçten (`gundekiDuraklar`, kartın `gundekiDurakSayisi`'yle aynı): yeri
  // geziden çıkmış durak listede de yok.
  const gunDetayDurak = useMemo(() => (gun ? gundekiDuraklar(gunDurak, mekanlar, gun.id) : []), [gun, gunDurak, mekanlar]);
  const gunMekanlari = useMemo(() => gunDurak.map((d) => mekanIle.get(d.place_ref)).filter((m): m is Mekan => !!m), [gunDurak, mekanIle]);

  // Adlar canlı (PRD §7); günün durakları için saatler (KK5). Tek sorgu: saatli, tüm mekanlar.
  // #172: kartta ve pinde ★ puan (KK3); saatli maske Enterprise olduğu için puan ek maliyet getirmez.
  const yerler = useHafifYerler(
    harita ? mekanlar.map((m) => m.place_id) : [],
    { puan: true, saatler: true },
  );
  // #582 KK3: kapalı gün uyarısının saatleri — harita açıksa yukarıdaki saatli sorgudan; listede yalnız ortak oturum
  // önbelleğinden (Planı kur, Listem ya da harita bu oturumda istediyse). Liste Google'a istek atmaz (#182 KK7); saat yoksa
  // uyarı yok. Saatler yalnız bellekte (PRD §7).
  // #595 KK4: listede önbelleğe saat girince (Planı kur, Listem) yeniden çizilir; uyarı bir sonraki çizimi beklemez. Harita
  // açıkken saatler yukarıdaki sorgudan gelir, abonelik gerekmez.
  const saatOnbellekSurumu = useSaatOnbellegi(!harita);
  const periyotlari = (m: Mekan) => (yerler.data?.[m.place_id] ?? hafifOnbellek.oku(m.place_id, ['saat']))?.periyotlar;
  // #1254: gün programının açılış saatleri — gün ekranının üst satırı ve Plan'ın gün kartları aynı kaynaktan: harita açıksa saatli
  // sorgu, değilse oturum önbelleği (istek yok).
  const gunSaatleri = useMemo(() => {
    const r: Record<string, { periyotlar?: Periyot[] | null }> = {};
    for (const m of mekanlar) {
      const p = (yerler.data?.[m.place_id] ?? hafifOnbellek.oku(m.place_id, ['saat']))?.periyotlar;
      if (p) r[m.place_id] = { periyotlar: p };
    }
    return r;
    // `saatOnbellekSurumu`: oturum önbelleğine saat girince yeniden kurulur.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mekanlar, yerler.data, saatOnbellekSurumu]);
  // #182 KK7: listede ad kaynağı (istek yok): harita açıldıysa places-light cevabı, değilse DB / oturum önbelleği, yoksa kategori.
  const sehirler = useSehirler();
  const sehir = sehirEslestir(sehirler.data, { ad: seyahat.city_label, lat: seyahat.lat, lng: seyahat.lng });
  // #532 KK3: "Akşam için yakında" — il listesi (#401) de aday kaynağı (kendi veritabanımız). #1256: listeden eklenen durağın adı
  // ve türü de buradan (Yer ekle kartındaki ad ve kategori).
  const ilYerleri = useIlYerleri(ilEslesmesi(sehir, seyahat.city_label));
  const mekanYerleri = useMemo(() => mekanlar.map((m) => m.place_id), [mekanlar]);
  // #1273 KK3: seyahatin ilinin listesinde olmayan yer için diğer illerin listesi yedek (paylaşım özetiyle aynı seçim).
  const ilHaritasi = useDurakIlYerleri(ilYerleri, mekanYerleri);
  const bilinen = useBilinenMekanlar(mekanYerleri, false, ilHaritasi);
  // #1256: bizim içeriğimizdeki ad (rehber yeri, il listesi) Google adından önce; kartta ve listede görülen adla aynı.
  const adGoster = (m: Mekan) => bilinen.icerikAdi(m.place_id) ?? yerler.data?.[m.place_id]?.ad ?? bilinen.ad(m) ?? bilinen.tur(m);
  const adi = (durakId: string) => {
    const d = duraklar.find((x) => x.id === durakId);
    const m = d ? mekanIle.get(d.place_ref) : undefined;
    return m ? adGoster(m) : '…';
  };
  // #714 KK6: ekleyen ayrıldıysa ya da hesabı silindiyse "Ayrılan üye"; üyeler yüklenirken boş.
  const uyeAdi = (uid: string | null) => ekleyenAdi(uid, uyeler.data, { benId: session?.user.id, metin: t('seyahatler.sen') });

  // #42 KK7 / #43 KK4: yalnız seyahat gününde konum (ön plan izni).
  const bugun = !!gun && gun.index === bugunIndex;
  const an = useSimdi(true);
  const { konum, izin, iste: konumIste, ayarlariAc: konumAyarlari } = useKonum(bugun);
  const konumBuradaId = useMemo(
    () => (konum ? yakinDurakId(konum, gunDurak.filter((d) => !d.skipped && !d.completed_at).map((d) => ({ id: d.id, konum: konumu(mekanIle.get(d.place_ref)) }))) : null),
    [konum, gunDurak, mekanIle],
  );
  // #329 KK4: konumsuz durağa Gezi sayfasındaki "Buradayım" ile elle varış — kart 12b Buradasın halinde açılır.
  const benimId = session?.user.id ?? null;
  const elleBurada = useMemo(() => (bugun ? elleBuradaId({ gunDurak, mekanIle, benId: benimId, an, tz: seyahat.tz }) : null), [bugun, gunDurak, mekanIle, benimId, an, seyahat.tz]);
  const buradaId = konumBuradaId ?? elleBurada;
  const prog = useGunProgrami({ seyahat, gun, duraklar, mekanlar, yuruyus: verisi.yuruyus, an, buradaId: konum || elleBurada ? buradaId : undefined, uclar: seciliUclar, saatler: gunSaatleri });
  // #1254: gerçek yol süresi gelene kadar bitiş (üst şerit, saat çipi, gün detayı) yerine "hesaplanıyor…" — önce tahmin, sonra
  // başka saat görünmez.
  const bitisBekleniyor = !!prog && gunBitisiHesaplaniyor(prog.canli, verisi);

  // T7: elle sıralanmamış günde §5.1 sırası gerçek yürüyüşle hesaplanır ve farklıysa yazılır (herkes aynı sırayı görür).
  const sonYazilan = useRef('');
  /** #1194: yazılmakta olan sıra (aynı sıra iki kez gönderilmesin). Hata olunca boşalır; `sonYazilan` yalnız başarıda dolar. */
  const siraYaziliyor = useRef('');
  /**
   * #1246: günün otomatik sırasının durumu. `kaldir`: kaydedilecek otomatik sıra yok (elle sıralı, 2'den az durak, 2'den az
   * konumlu durak, sıra zaten hedefte); günün sıra bandı kalkar. `bekle`: şimdi karar verilemez (liste görünümü, matris
   * yükleniyor, mekan verisi eksik). Yoksa yazılacak hedef sıra.
   * #1261: yeniden deneme sunucudan yeni gelmiş gün ve durakları (`g`, `gd`) verir; durak kümesi ekrandakinden farklıysa matris
   * onları kapsamaz, `bekle`.
   */
  const siraDurumu = (g: Gun | undefined = gun, gd: Durak[] = gunDurak): 'kaldir' | 'bekle' | { hedef: string[]; imza: string } => {
    if (!g) return 'bekle';
    const mekanlari = gd === gunDurak ? gunMekanlari : gd.map((d) => mekanIle.get(d.place_ref)).filter((m): m is Mekan => !!m);
    // #1246 KK2: bu iki kontrol matris istemez; listede (gün detayı) de bandı kaldırır. Listede sıra yine yazılmaz (#182).
    if (g.order_manual || mekanlari.length < 2) return 'kaldir';
    // #182: listede matris istenmez — kuş uçuşu kestirimiyle sıra yazılmasın (harita açılınca gerçek yürüyüşle yazılır).
    if (!harita || verisi.matrisYukleniyor) return 'bekle';
    if (g.id !== gun?.id || durakKumesi(gd) !== durakKumesi(gunDurak)) return 'bekle';
    const aktifler = gd.filter((d) => !d.skipped);
    const noktalar = aktifler.map((d) => mekanIle.get(d.place_ref)).filter((m): m is Mekan => !!m);
    if (noktalar.length !== aktifler.length) return 'bekle';
    // #329 KK5 (#318'in yerine): koordinatı boşalmış durak yerinde kalır; konumlular kendi aralarında sıralanır.
    const konumlular = noktalar.filter(konumVar);
    // #1241 KK1: sıralanacak iki konumlu durak yok; kaydedilmemiş sıra da yok.
    if (konumlular.length < 2) return 'kaldir';
    // #56: -1 günün başlangıç oteli, -2 (taşınma günü) bitiş oteli.
    const { baslangic: bas, bitis: bit } = seciliUclar;
    const key = (i: number) => (i === -2 ? bit!.key : i < 0 ? bas!.key : konumlular[i].place_id);
    const noktaKonumu = (i: number) => (i === -2 ? bit! : i < 0 ? bas! : { lat: konumlular[i].lat, lng: konumlular[i].lng });
    const mesafe = (a: number, b: number) => verisi.yuruyus(key(a), key(b))?.sn ?? kestirimYuruyusSn(noktaKonumu(a), noktaKonumu(b));
    const sira = konumsuzSabitSira(
      noktalar.map((m) => konumVar(m)),
      (n) => varsayilanSira(n, mesafe, !!bas, !bit ? 'yok' : bas && bas.key === bit.key ? 'ayni' : 'ayri'),
    );
    const hedef = sira.map((i) => aktifler[i].id);
    // #1241 KK1: sıra zaten hedefte (ör. başka bir üye yazdı); kaydedilmemiş sıra yok.
    if (hedef.join(',') === aktifler.map((d) => d.id).join(',')) return 'kaldir';
    return { hedef, imza: `${g.id}:${hedef.join(',')}` };
  };

  // #1246 KK1 · KK2: bant açıkken bu efekt yalnız bandın kalkmasını yeniden değerlendirir; sıra yazımını tetiklemez (iki cihaz
  // birbirinin sırasını ezmesin, #1245). Sıra (`order_key`), koordinat ve görünüm değişimine de bakılır; gün değiştirmek gerekmez.
  // Yazımın yeniden denenmesi yalnız ön plana dönüş ve bağlantı gelişinde, aşağıdaki `siraYenidenDene` ile olur (#1261).
  const bantAcik = !!gun && siraHataGunleri.has(gun.id);
  const bantSiraImzasi = gunDurak.map((d) => `${d.id}:${d.skipped}:${d.order_key}`).join(',');
  const bantKonumImzasi = gunMekanlari.map((m) => `${m.id}:${m.lat ?? ''},${m.lng ?? ''}`).join(',');
  useEffect(() => {
    if (!gun || !bantAcik) return;
    // Sunucu verisine (gün/durak/mekan) tepki; yalnız bant açıkken çalışır.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (siraDurumu() === 'kaldir') siraHatasiKaldir(gun.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bantAcik, harita, gun?.id, gun?.order_manual, verisi.matrisYukleniyor, bantSiraImzasi, bantKonumImzasi, seciliUclar.baslangic?.key, seciliUclar.bitis?.key]);

  /** #1261: bir günün otomatik sıra yazımı (hedef sıranın anahtarları, gerekçe imzası için önceki/yeni dizi). */
  type SiraYazimi = {
    gunId: string;
    imza: string;
    /** Yazımın hesaplandığı andaki duraklar (kimlik, atlanma, sıra anahtarı); değiştiyse saklanan yazım eskimiştir. */
    durakImzasi: string;
    guncellemeler: { id: string; order_key: string }[];
    oncekiDizi: { place_ref: string; order_key: string }[];
    yeniDizi: { place_ref: string; order_key: string }[];
  };
  const durakImzasiHesapla = (gd: Durak[]) => gd.map((d) => `${d.id}:${d.skipped}:${d.order_key}`).join(',');
  /** #1261 KK1: düşen son sıra yazımı (güne göre); liste görünümünde (matris yok) yeniden deneme bunu gönderir. */
  const dusenSira = useRef(new Map<string, SiraYazimi>());
  const siraYazimiHazirla = (gunId: string, hedef: string[], imza: string, gd: Durak[] = gunDurak): SiraYazimi => {
    let onceki: string | undefined;
    const guncellemeler = [...hedef, ...gd.filter((d) => d.skipped).map((d) => d.id)].map((id) => {
      const k = arasindaAnahtar(onceki, undefined);
      onceki = k;
      return { id, order_key: k };
    });
    // #1071: otomatik sıra kullanıcı düzenlemesi değil; "neden bu gün" satırı kalır.
    // #1184 KK4: imza yalnız yazım başarıyla bitince taşınır; yazım hata verirse eski imza kalır, satır düşmez.
    const yeniAnahtar = new Map(guncellemeler.map((u) => [u.id, u.order_key]));
    return {
      gunId,
      imza,
      durakImzasi: durakImzasiHesapla(gd),
      guncellemeler,
      oncekiDizi: gd.map((d) => ({ place_ref: d.place_ref, order_key: d.order_key })),
      yeniDizi: gd.map((d) => ({ place_ref: d.place_ref, order_key: yeniAnahtar.get(d.id) ?? d.order_key })),
    };
  };
  /** Sıra yazımını gönderir. Aynı imza yazılmışsa ya da yazılmaktaysa gönderilmez (#1194). */
  const siraYazimiGonder = (y: SiraYazimi) => {
    const { gunId, imza } = y;
    if (sonYazilan.current === imza || siraYaziliyor.current === imza) return;
    siraYaziliyor.current = imza;
    // #1194 KK4: sıra tek RPC ile yazılır. `sonYazilan` yalnız başarıda güncellenir; hata olursa sıra eskide kalır,
    // hata bandı çıkar; bir sonraki değişiklik ya da ön plana dönüş / bağlantının gelmesi (#1261 KK1) yazımı yeniden dener.
    // Gerekçe imzası #1184'teki gibi `otomatikSiraYaz`la taşınır.
    otomatikSiraYaz(
      () =>
        siraYaz.mutateAsync({
          gunId,
          sira: y.guncellemeler,
          yazilinca: () => {
            sonYazilan.current = imza;
            dusenSira.current.delete(gunId);
            // #1206 KK1 · #1234 KK6: yalnız bu günün başarısız sıra yazımının bandı kalkar; eylem hatası ve başka günün bandı kalır.
            siraHatasiKaldir(gunId);
          },
        }),
      seyahat.id,
      gunId,
      y.oncekiDizi,
      y.yeniDizi,
    )
      .catch(() => {
        // #1246 KK5: yazım sürerken gün elle sıraya geçtiyse (sürükle-bırak) bu sıra artık geçersiz; bant geri gelmez.
        if (qc.getQueryData<Gun[]>(['gunler', seyahat.id])?.find((g) => g.id === gunId)?.order_manual) return;
        dusenSira.current.set(gunId, y);
        siraHatasiEkle(gunId);
      })
      .finally(() => {
        if (siraYaziliyor.current === imza) siraYaziliyor.current = '';
      });
  };

  useEffect(() => {
    if (!gun) return;
    const durum = siraDurumu();
    // #1542: sıra kararı verildi (ya da matris gelmeden verilemiyor: liste, mekan verisi eksik) → rota isteği serbest. Hedef
    // sıra varsa aşağıdaki yazım aynı çizimde bekleyen mutasyon olur; rota o sırayla istenir.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (durum !== 'bekle' || !verisi.matrisYukleniyor) setSiraKarari(kararAnahtari);
    // #1241 KK1: o günde kaydedilecek otomatik sıra kalmadıysa günün sıra bandı da kalkar; yoksa yazım bir daha çalışmadığından
    // bant uygulama yeniden açılana kadar dururdu. #1246 KK2: liste görünümünde de.
    if (durum === 'kaldir') {
      // Sunucu verisine (gün/durak) tepki; bant o günde yoksa aynı küme döner, yeniden çizim olmaz.
      siraHatasiKaldir(gun.id);
      return;
    }
    if (durum === 'bekle') return;
    siraYazimiGonder(siraYazimiHazirla(gun.id, durum.hedef, durum.imza));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [harita, gun?.id, gun?.order_manual, verisi.matrisYukleniyor, gunDurak.map((d) => `${d.id}:${d.skipped}`).join(','), seciliUclar.baslangic?.key, seciliUclar.bitis?.key, kararAnahtari]);

  /** `siraYenidenDene`nin yenilemeden sonraki adımı; ekranın o anki (son) hâliyle çalışır. */
  const siraYenidenYaz = useEffectEvent((tazeGun: Gun, tazeGunDurak: Durak[]) => {
    // Yenileme sürerken başka güne geçildiyse ya da bant kalktıysa yazılmaz.
    if (!gun || gun.id !== tazeGun.id || !siraHataGunleri.has(gun.id)) return;
    // Ekranda gün elle sıralıysa (yenileme sürerken sürükle-bırak, iyimser) de yazılmaz.
    const durum = gun.order_manual ? 'kaldir' : siraDurumu(tazeGun, tazeGunDurak);
    if (durum === 'kaldir') {
      siraHatasiKaldir(gun.id);
      return;
    }
    if (durum !== 'bekle') {
      siraYazimiGonder(siraYazimiHazirla(gun.id, durum.hedef, durum.imza, tazeGunDurak));
      return;
    }
    const dusen = dusenSira.current.get(gun.id);
    if (dusen && dusen.durakImzasi === durakImzasiHesapla(tazeGunDurak)) siraYazimiGonder(dusen);
  });
  // #1261 KK1 · KK3: sıra bandı açıkken uygulama ön plana dönünce ya da bağlantı gelince o günün sırası bir kez yeniden yazılır
  // (harita ve liste görünümünde). Önce gün ve duraklar sunucudan yenilenir: arka plandayken başka bir üye günü elle sıralamış
  // ya da sırayı değiştirmiş olabilir; önbellekteki eski veriyle yazılırsa onun sırası ezilir (`durak_sirasi_yaz` `order_manual`a
  // bakmaz). Yenileme düşerse yazılmaz, bant kalır. Taze veriyle: gün elle sıralıysa bant kalkar (#1241 KK1); haritada hedef
  // yeniden hesaplanır; karar verilemiyorsa (liste, matris yükleniyor) düşen yazım, durakları o andan beri değişmediyse gönderilir
  // (#1245). Başarıda bant kalkar.
  const siraYenidenDene = useEffectEvent(async () => {
    if (!gun || !bantAcik) return;
    const gunId = gun.id;
    const gunlerAnahtari = ['gunler', seyahat.id];
    const duraklarAnahtari = ['duraklar', seyahat.id];
    const baslangic = Date.now();
    try {
      await Promise.all([gunlerAnahtari, duraklarAnahtari].map((queryKey) => qc.refetchQueries({ queryKey, exact: true }, { throwOnError: true })));
    } catch {
      return;
    }
    // Duraklatılmış sorgu (çevrimdışı) yenilenmeden döner: taze veri gelmediyse de yazılmaz.
    if ([gunlerAnahtari, duraklarAnahtari].some((k) => (qc.getQueryState(k)?.dataUpdatedAt ?? 0) < baslangic)) return;
    const tazeGun = qc.getQueryData<Gun[]>(gunlerAnahtari)?.find((g) => g.id === gunId);
    const tazeDuraklar = qc.getQueryData<Durak[]>(duraklarAnahtari);
    if (!tazeGun || !tazeDuraklar) return;
    siraYenidenYaz(tazeGun, gunDuraklari(tazeGun, tazeDuraklar));
  });
  useEffect(() => {
    let onceki: AppStateStatus = AppState.currentState;
    const abonelik = AppState.addEventListener('change', (durum) => {
      if (durum === 'active' && onceki !== 'active') void siraYenidenDene();
      onceki = durum;
    });
    return () => abonelik.remove();
  }, []);
  const cevrimdisi = useCevrimdisi();
  const oncekiCevrimdisi = useRef(cevrimdisi);
  useEffect(() => {
    if (oncekiCevrimdisi.current && !cevrimdisi) void siraYenidenDene();
    oncekiCevrimdisi.current = cevrimdisi;
  }, [cevrimdisi]);

  // #43 KK8: otomatik tamamlanma yazımı — planlanan bitişle, bir kez.
  const otomatikYazilan = useRef(new Set<string>());
  useEffect(() => {
    if (!prog || !prog.bugun || !gun?.date) return;
    for (const s of prog.canli.satirlar) {
      const d = gunDurak.find((x) => x.id === s.durak.id);
      if (!s.otomatik || !d || d.completed_at || otomatikYazilan.current.has(d.id)) continue;
      otomatikYazilan.current.add(d.id);
      durakGuncelle.mutateAsync({ id: d.id, completed_at: yerelAn(gun.date, s.ayrilisDk, seyahat.tz).toISOString(), completed_by: null, auto_completed: true }).catch(() => otomatikYazilan.current.delete(d.id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prog?.canli, gun?.date]);

  // #140 KK9: bitmiş seyahatte (bitiş + 1 gün) gruba yazılmış varışlar silinir — zamanlayıcının yedeği, açılışta bir kez.
  useEffect(() => {
    if (!seyahat.end_date || tarihEkle(seyahat.end_date, 1) >= yerelTarih(new Date(), seyahat.tz)) return;
    if (!duraklar.some((d) => d.arrived_at)) return;
    varislariTemizle(seyahat.id).then((n) => {
      if (n > 0) qc.invalidateQueries({ queryKey: ['duraklar', seyahat.id] });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seyahat.id]);

  // #43 KK4 → #140 KK9: konum durağın 100 m içine girince varış yazılır — grup görür ("vardı"), koordinat yazılmaz. Yalnız
  // sıradaki durağa: yolda yakınından geçilen ileri duraklara varış yazılmaz.
  const varisYazilan = useRef(new Set<string>());
  const siradakiId = prog?.canli.satirlar.find((x) => x.durum === 'siradaki' || x.durum === 'buradasin')?.durak.id ?? null;
  useEffect(() => {
    if (!buradaId || buradaId !== siradakiId) return;
    const d = gunDurak.find((x) => x.id === buradaId);
    if (!d || d.arrived_at || varisYazilan.current.has(d.id)) return;
    varisYazilan.current.add(d.id);
    durakGuncelle.mutateAsync({ id: d.id, arrived_at: new Date().toISOString(), arrived_by: session?.user.id ?? null }).catch(() => varisYazilan.current.delete(d.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buradaId, siradakiId]);

  // Seçili mekan (#80 mekan paneli). Mekan silinmişse panel kendiliğinden kapanır (türetilmiş).
  const seciliMekan = seciliMekanId ? mekanIle.get(seciliMekanId) : undefined;
  const puanlar = usePuanlar(seyahat.id);
  const puanKaydet = usePuanKaydet(seyahat.id);
  const puanim = (mekanId: string) => puanlar.data?.find((x) => x.place_ref === mekanId && x.user_id === session?.user.id) ?? null;

  // ---------------------------------------------------------------- eylemler
  // #1227 KK1: eylem yalnız kendi bandını temizler; kaydedilmemiş sıranın bandı (`siraHataGunleri`) yalnız o günün başarılı
  // sıra yazımıyla ya da sürükle-bırakıyla kalkar.
  // #1018 KK4 · KK5: `hataMetni` verilirse hata türüne göre metin (gün sınırı, artık geri alınamaz); yoksa genel metin.
  const guvenli = async (is: () => Promise<unknown>, hataMetni?: (e: unknown) => string) => {
    setEylemHata(null);
    try {
      await is();
    } catch (e) {
      eylemHatasi(hataMetni ? hataMetni(e) : t('program.hata'));
    }
  };
  const tamamla = (d: Durak, geriAl = false) =>
    guvenli(() =>
      durakGuncelle.mutateAsync(
        geriAl
          ? { id: d.id, completed_at: null, completed_by: null, auto_completed: false }
          : { id: d.id, completed_at: new Date().toISOString(), completed_by: session?.user.id ?? null, auto_completed: false },
      ),
    );
  const yolTarifi = (d: Durak, mod: 'yuruyus' | 'taksi' = 'yuruyus') => {
    const m = mekanIle.get(d.place_ref);
    if (!m) return;
    Linking.openURL(
      `https://www.google.com/maps/dir/?api=1&destination=${yolTarifiHedefi(m, yerler.data?.[m.place_id]?.ad ?? '')}&destination_place_id=${encodeURIComponent(m.place_id)}&travelmode=${mod === 'taksi' ? 'driving' : 'walking'}`,
    );
  };
  const guneAta = (mekan: Mekan, hedef: Gun) => {
    const mevcut = durakIle.get(mekan.id);
    if (mevcut && mevcut.day_id === hedef.id) return;
    const hedefDuraklar = duraklar.filter((d) => d.day_id === hedef.id).sort((a, b) => (a.order_key < b.order_key ? -1 : 1));
    // T7 · #1322: en ucuz noktaya (o günün başlangıç/bitiş oteliyle, #56); otomatik günde de — otelsiz günde §5.1 ilk durağı
    // başlangıç sayar, sona eklenen yer ilk durak olamazdı. Seçilen gün bugünse günün sonuna (#579 KK3 · #1339 KK1).
    const ekleIndeksi = gunEklemeIndeksi({
      gunDuraklari: hedefDuraklar,
      mekanIle,
      yeni: mekan,
      uclar: verisi.gunUclari.get(hedef.id),
      yuruyus: verisi.yuruyus,
      bugun: kacinciGun(seyahat) === hedef.index,
    });
    return guvenli(() => ata.mutateAsync({ mekan, gunId: hedef.id, mevcut, gunDuraklari: hedefDuraklar, ekleIndeksi }));
  };
  const baskaGuneAl = (d: Durak, hedef: Gun) => {
    const m = mekanIle.get(d.place_ref);
    if (m) return guneAta(m, hedef);
  };
  const atla = (d: Durak) => guvenli(() => durakGuncelle.mutateAsync({ id: d.id, skipped: !d.skipped }));
  const gundenCikar = async (d: Durak) => {
    const onay = await onayIste(t('program.menuCikar'), t('program.menuCikarMetin'), t('program.menuCikar'), t('genel.vazgec'));
    if (onay) guvenli(() => durakKaldir.mutateAsync(d.id));
  };
  // #1519 KK1: sıra değişmeyecekse `false` döner; `SiralaListesi` bırakılan satırı beklemeden yerine koyar.
  const tasi = (from: number, to: number): boolean => {
    if (!gun || from === to) return false;
    const liste = gunDurak.slice();
    const [eleman] = liste.splice(from, 1);
    liste.splice(to, 0, eleman);
    const order_key = arasindaAnahtar(liste[to - 1]?.order_key, liste[to + 1]?.order_key);
    // #53 §5 / #140 KK2: bırakınca numaralar, rota, saatler cihazda anında yeniden hesaplanır (iyimser önbellek); kayıt arka
    // planda — Kaydet yok, başarıda başlıkta "Kaydedildi ✓".
    // #1511 KK3: satır bırakılacağı yere zaten kaydı (`SiralaListesi`); liste yeni sırada tek karede oturur. LayoutAnimation
    // (`listeDegisimiHazirla`) burada bırakılan satırı eski yuvasından yeniden canlandırırdı.
    setKaydedildi(0);
    qc.setQueryData<Durak[]>(['duraklar', seyahat.id], (eski) => eski?.map((d) => (d.id === eleman.id ? { ...d, order_key } : d)));
    if (!gun.order_manual) qc.setQueryData<Gun[]>(['gunler', seyahat.id], (eski) => eski?.map((g) => (g.id === gun.id ? { ...g, order_manual: true } : g)));
    guvenli(async () => {
      try {
        await durakGuncelle.mutateAsync({ id: eleman.id, order_key });
        if (!gun.order_manual) await gunGuncelle.mutateAsync({ id: gun.id, order_manual: true });
      } catch (e) {
        // #1206 KK4: taşıma kaydedilemezse iyimser "elle sıralı" işareti geri alınır; gün otomatik sırada kalır.
        if (!gun.order_manual) qc.setQueryData<Gun[]>(['gunler', seyahat.id], (eski) => eski?.map((g) => (g.id === gun.id ? { ...g, order_manual: false } : g)));
        throw e;
      }
      // #1227 (Ürün incelemesi): gün elle sıraya geçti; bekleyen otomatik sıra artık geçersiz, onun bandı da kalkar.
      // #1234 KK6: yalnız taşımanın yapıldığı günün bandı; başka günün bandı kalır.
      siraHatasiKaldir(gun.id);
      setKaydedildi(Date.now());
    });
    return true;
  };
  const enKisaRotayaDiz = () => {
    if (!gun) return;
    sonYazilan.current = '';
    guvenli(() => gunGuncelle.mutateAsync({ id: gun.id, order_manual: false }));
  };
  const baslangicDegistir = (fark: number) => {
    if (!gun) return;
    const simdi = saatDakika(saatKisa(gun.start_time, saatKisa(seyahat.day_start, '09:00')));
    const yeni = Math.min(23 * 60, Math.max(5 * 60, simdi + fark));
    guvenli(() => gunGuncelle.mutateAsync({ id: gun.id, start_time: `${dakikaSaat(yeni)}:00` }));
  };
  const sureDegistir = (d: Durak, fark: number) => {
    const yeni = Math.min(480, Math.max(15, d.minutes + fark));
    if (yeni !== d.minutes) guvenli(() => durakGuncelle.mutateAsync({ id: d.id, minutes: yeni }));
  };
  const mekanSuresi = (m: Mekan, fark: number) => {
    const d = durakIle.get(m.id);
    if (d) return sureDegistir(d, fark);
    const yeni = Math.min(480, Math.max(15, m.default_minutes + fark));
    if (yeni !== m.default_minutes) guvenli(() => mekanGuncelle.mutateAsync({ id: m.id, default_minutes: yeni }));
  };
  // #905 KK1 (kanvas `Plan_v31_GunKaldir`): gün menüsü sayfası — gün detayının "Düzenle"si, genel bakışın ⋯ "Günü kaldır"ı ve
  // haritada gün çipine uzun basma açar (#554'ün onay çekmecesinin yerine; onay yerine 5 sn "Geri al"). 1 günlük gezide
  // "Bu günü kaldır" pasif (KK2).
  const [menuGun, setMenuGun] = useState<Gun | null>(null);
  const tekGun = gunler.length <= 1;
  // #570 KK8: iOS'ta kapanmakta olan Modal'ın üstüne ikinci Modal açılmayabilir; ⋯'den gelen gün menüsü ve gün menüsünden
  // gelen gün seçimi, ilk Modal'ın `onDismiss`'inde (500 ms yedekli) açılır.
  const gunMenusuAcici = useModalKapaninca(setMenuGun);
  const menudenGunMenusu = (g: Gun) => {
    if (Platform.OS === 'ios') gunMenusuAcici.iste(g);
    else setMenuGun(g);
  };
  const [tasinacakGun, setTasinacakGun] = useState<Gun | null>(null);
  const tasiAcici = useModalKapaninca(setTasinacakGun);
  // KK3 · KK4: "3. gün kaldırıldı · Geri al" / "3. gün eklendi · Geri al" (5 sn).
  const [gunBandi, setGunBandi] = useState<{ metin: string; geriAl: () => Promise<unknown>; sayac: number } | null>(null);
  useEffect(() => {
    if (!gunBandi) return;
    const z = setTimeout(() => setGunBandi(null), GUN_GERI_AL_MS);
    return () => clearTimeout(z);
  }, [gunBandi]);
  const gunBandiGoster = (metin: string, geriAl: () => Promise<unknown>) => {
    // #1597 öz-inceleme 1: aynı anda iki bant yok.
    setGoogleEklendi(null);
    setGunBandi((o) => ({ metin, geriAl, sayac: (o?.sayac ?? 0) + 1 }));
  };
  const gunBandiniGeriAl = () => {
    const b = gunBandi;
    setGunBandi(null);
    if (b) guvenli(b.geriAl, (e) => gunHataMetni(e, 'geriAl'));
  };
  // KK2: gün sunucuda kaldırılır (durakları Listem'e, sonrakiler bir öne, bitiş bir gün geri); KK3: Geri al eski yerine koyar.
  const gunuKaldir = (g: Gun) => {
    setMenuGun(null);
    if (tekGun) return;
    // #667: gün detayından kaldırılan gün başka bir günün detayına düşürmesin; genel bakışa dönülür.
    setGunDetayi(false);
    if (seciliGunId === g.id) setSeciliGunId(null);
    guvenli(async () => {
      const kayit = await gunuKaldirMut.mutateAsync(g.id);
      gunBandiGoster(gunGeriAlMetni('kaldirildi', g.index), () => gunGeriAlMut.mutateAsync(kayit));
    });
  };
  // KK4: gün eklenince "N. gün eklendi · Geri al"; Geri al eklenen günü kaldırır. #1005 KK5: ekleme bitişi uzatır, Geri al
  // eklemeden önceki bitişi geri koyar.
  const gunEkleGeriAlinir = () =>
    guvenli(async () => {
      const yeni = await gunEkle.mutateAsync();
      gunBandiGoster(gunGeriAlMetni('eklendi', yeni.index), () => gunEklemeyiGeriAlMut.mutateAsync(yeni));
    }, (e) => gunHataMetni(e, 'ekle'));
  // KK1: "Durakları başka güne taşı" — gün seçimi (diğer günler), duraklar aynı sırayla hedef günün sonuna.
  const duraklariTasi = (g: Gun) => {
    setMenuGun(null);
    if (Platform.OS === 'ios') tasiAcici.iste(g);
    else setTasinacakGun(g);
  };
  const tasiSecenekleri: SecimSecenegi[] = tasinacakGun
    ? gunler
        .filter((g) => g.id !== tasinacakGun.id)
        .map((g) => ({
          etiket: `${t('program.guneAl', { n: g.index })} · ${gunBasligi(g)}`,
          onPress: () =>
            guvenli(() =>
              duraklariTasiMut.mutateAsync({
                duraklar: duraklar.filter((d) => d.day_id === tasinacakGun.id),
                hedefGunId: g.id,
                hedefDuraklar: duraklar.filter((d) => d.day_id === g.id),
              }),
            ),
        }))
    : [];
  const menuDurakSayisi = menuGun ? gundekiDurakSayisi(duraklar, mekanlar, menuGun.id) : 0;

  // #140 KK10 "Gerideyiz": yalnız konum açıkken. Buradaysan gerçek varış (arrived_at), yoldaysan şu an + kalan yol (kuş uçuşu
  // kestirimi, seçilen mod). "Saatleri kaydır": önceki durağın ayrılışı (ilk durakta günün başlangıcı) geri çekilir.
  const geriKalma = useMemo(() => geriKalmaHesapla({ prog, konum, gunDurak, buradaId: buradaId ?? null, tz: seyahat.tz }), [prog, konum, gunDurak, buradaId, seyahat.tz]);
  const saatleriKaydir = () => {
    if (!geriKalma || !gun) return;
    const y = kaydirmaYazimi(geriKalma, gun, seyahat.tz, session?.user.id ?? null);
    if (y.tur === 'durak') {
      guvenli(() => durakGuncelle.mutateAsync({ id: y.id, completed_at: y.completed_at, completed_by: y.completed_by, auto_completed: false }));
    } else {
      guvenli(() => gunGuncelle.mutateAsync({ id: y.id, start_time: y.start_time }));
    }
  };

  // #120 KK2: "Başka güne al" menüde hedef günleri doğrudan listeler ("Başka güne al → Cmt 17"); durağın kendi günü dışarıda.
  const guneAlSecenekleri = (d: Durak): SecimSecenegi[] =>
    gunler.filter((g) => g.id !== d.day_id).map((g) => ({ etiket: t('program.baskaGuneAlHedef', { gun: gunHucresi(g, 0).ust }), onPress: () => baskaGuneAl(d, g) }));
  // Uzun bas menüsü: Başka güne al → gün / Atla / Günden çıkar (+ Tamamlamayı geri al, #43 KK3).
  const menuSecenekleri: SecimSecenegi[] = menuDurak
    ? [
        ...(menuDurak.completed_at ? [{ etiket: t('program.tamamlamayiGeriAl'), onPress: () => tamamla(menuDurak, true) }] : []),
        ...guneAlSecenekleri(menuDurak),
        { etiket: menuDurak.skipped ? t('program.menuAtlama') : t('program.menuAtla'), onPress: () => atla(menuDurak) },
        { etiket: t('harcama.duraktanEkle'), onPress: () => setHarcamaDuragi(menuDurak.id) },
        { etiket: t('program.menuCikar'), onPress: () => gundenCikar(menuDurak), tehlike: true },
      ]
    : [];
  // #582 KK3: "Başka güne taşı" — mekanın kapalı olduğu günler listede yok (saat bilinmiyorsa hepsi).
  const gunSecMekan = gunSecDurak ? mekanIle.get(gunSecDurak.place_ref) : undefined;
  const gunSecenekleri: SecimSecenegi[] =
    gunSecDurak && gun
      ? tasinabilirGunler(gunler, gun.id, gunSecMekan ? periyotlari(gunSecMekan) : undefined).map((g) => ({ etiket: `${t('program.guneAl', { n: g.index })} · ${gunBasligi(g)}`, onPress: () => baskaGuneAl(gunSecDurak, g) }))
      : [];

  // #55 §C10: planlama aşamasında (Bitti'ye basılmamış) durağa ya da pine uzun bas → Başka güne al · Günden çıkar ·
  // Listeden sil. Tamamlanmış durakta eski menü (Tamamlamayı geri al vb.).
  const uzunBas = (mekanId: string) => {
    const m = mekanIle.get(mekanId);
    if (!m) return;
    const d = durakIle.get(mekanId);
    if (d?.completed_at) {
      setMenuDurak(d);
      return;
    }
    setUzunBasilan(m);
  };
  const listedenSil = async (m: Mekan) => {
    const onay = await onayIste(t('program.listedenSil'), t('program.listedenSilMetin', { ad: bilinen.icerikAdi(m.place_id) ?? yerler.data?.[m.place_id]?.ad ?? '…' }), t('program.listedenSil'), t('genel.vazgec'));
    if (!onay) return;
    if (seciliMekanId === m.id) setSeciliMekanId(null);
    guvenli(() => mekanSil.mutateAsync(m.id));
  };
  const uzunDurak = uzunBasilan ? durakIle.get(uzunBasilan.id) : undefined;
  const uzunBasMenusu: SecimSecenegi[] = uzunBasilan
    ? [
        ...(uzunDurak
          ? [
              ...guneAlSecenekleri(uzunDurak),
              { etiket: t('harcama.duraktanEkle'), onPress: () => setHarcamaDuragi(uzunDurak.id) },
              { etiket: t('program.menuCikar'), onPress: () => gundenCikar(uzunDurak) },
            ]
          : []),
        { etiket: t('program.listedenSil'), onPress: () => listedenSil(uzunBasilan), tehlike: true },
      ]
    : [];

  // #80 KK12: detay sayfası kalktı — liste satırı / menü "Detay" mekan panelini açar.
  const paneliAc = (mekanId: string) => {
    if (mekanIle.has(mekanId)) {
      setSeciliMekanId(mekanId);
    }
  };

  // #1565 KK2: Plan ve Gezi günü haritasında Google yerine dokunuş — Yer ekle'deki küçük yer kartı (#909). Yer listemizdeyse
  // (#909 KK4 gibi) o mekanın paneli açılır; değilse kart. "+ Ekle" yeri seçili günün (gezi gününde bugünün) sonuna ekler; Ayrıntı
  // mekan panelini Google yeriyle açar. Ad ve konum yalnız ekranda.
  const [googleSecim, setGoogleSecim] = useState<{ id: string; dokunus: { ad: string; konum: Konum } | null; panel: boolean; dakika: number | null } | null>(null);
  // #1565 KK2: eklemenin hatası haritanın üstünde (kart açıkken alt sayfanın bandı görünmez); çift dokunuşa karşı ref.
  const [googleHata, setGoogleHata] = useState<string | null>(null);
  const guneEkleKanca = useGuneEkle(seyahat.id);
  const googleEkleniyor = useRef(false);
  // #1597 öz-inceleme 2: kartın yüksekliği yer kimliğiyle saklanır; yeni yerin kartı ölçülmeden eski yükseklik kullanılmaz.
  const [googleKartOlcu, setGoogleKartOlcu] = useState<{ id: string; h: number } | null>(null);
  const googleKartH = googleSecim && !googleSecim.panel && googleKartOlcu?.id === googleSecim.id ? googleKartOlcu.h : 0;
  // #1597 Ürün (b): haritadan eklenince Gezi sayfasındaki (#579 / #539) bildirim — "{ad} bugüne eklendi · Geri al" ya da
  // "{ad} Cuma'ya eklendi · Geri al"; 4 sn. Geri al bu eklemenin durağını çıkarır, mekan yalnız bu ekleme listeye soktuysa silinir.
  const [googleEklendi, setGoogleEklendi] = useState<{ metin: string; ad: string; ekleme: GunEklemesi; sayac: number } | null>(null);
  useEffect(() => {
    if (!googleEklendi) return;
    const z = setTimeout(() => setGoogleEklendi(null), GUN_BILDIRIMI_MS);
    return () => clearTimeout(z);
  }, [googleEklendi]);
  const googleGeriAlMut = useGunEklemesiniGeriAl(seyahat.id);
  const googleEklemeyiGeriAl = () => {
    const b = googleEklendi;
    if (!b) return;
    setGoogleEklendi(null);
    googleGeriAlMut.mutateAsync(b.ekleme).catch(() => setGoogleHata(t('kesfet.geriAlinamadi')));
  };
  const googleYerBas = (placeId: string, dokunus?: YerDokunusu) => {
    // #955 KK3 ile aynı: boş ya da eksik kimlik — hiçbir şey yapılmaz.
    if (typeof placeId !== 'string' || placeId.trim() === '') return;
    setGoogleHata(null);
    setKartDurakId(null);
    setAcikBacak(null);
    setGunHapiMekanId(null);
    const listedeki = mekanlar.find((m) => m.place_id === placeId);
    if (listedeki) {
      setGoogleSecim(null);
      return setSeciliMekanId(listedeki.id);
    }
    setSeciliMekanId(null);
    setGoogleSecim({ id: placeId, dokunus: dokunus?.ad && dokunus.konum ? { ad: dokunus.ad, konum: dokunus.konum } : null, panel: false, dakika: null });
  };
  const googleKapat = () => {
    setGoogleSecim(null);
    setGoogleHata(null);
  };
  const googleHataYaz = useCallback((m: string) => setGoogleHata(m), []);
  // Başka bir yoldan mekan paneli açıldı: Google seçimi düşer (panel kapanınca eski kart geri gelmesin).
  if (seciliMekanId && googleSecim) setGoogleSecim(null);
  // Ayrıntı (panel) ve kalış süresi kartın `tam-yer` sorgusundan (aynı anahtar; yeni istek yok, cevap gelince yeniden çizilir).
  const googleTam = useTamYer(googleSecim?.id, seyahat.tz);
  const googleVerisi = (placeId: string) => (googleTam.data?.place_id === placeId ? googleTam.data : null);
  const googleDakika = (placeId: string) => googleSecim?.dakika ?? varsayilanDakika(googleVerisi(placeId)?.primary_type ?? null);
  const googleGunEtiketi = gun ? gunEkleEtiketi(gun, bugunIndex) : null;
  const googleEkle = (veri: Pick<TamYer, 'place_id' | 'ad' | 'primary_type' | 'lat' | 'lng'>) => {
    if (!gun || googleEkleniyor.current) return;
    googleEkleniyor.current = true;
    setGoogleHata(null);
    setGoogleEklendi(null);
    // #1597 öz-inceleme 1 (Gezi #539 inceleme 1, Yer ekle #599 KK2 gibi): açık "Günden çıkar" ve gün bandı eklemeyle kapanır
    // (bekleyen çıkarma kesinleşir); aynı anda iki bant yok, ekleme bildirimi görünür.
    if (geriAlinabilir.simdikiBant()) geriAlinabilir.kapat();
    setGunBandi(null);
    const hedefGun = gun;
    guneEkleKanca.mutate(
      { yer: { place_id: veri.place_id, yerId: null, primary_type: veri.primary_type, lat: veri.lat, lng: veri.lng, dakika: googleSecim?.dakika ?? undefined }, gunId: gun.id, gunDuraklari: gunDurak },
      {
        // #909 KK5 ile aynı: eklenince kart (ya da panel) kapanır, yer günün pini olur.
        // #1597 Ürün (b): Gezi sayfasındaki gibi "… eklendi · Geri al" bildirimi.
        onSuccess: (ekleme) => {
          setGoogleSecim((g) => (g?.id === veri.place_id ? null : g));
          setGoogleEklendi((o) => ({ metin: gunEklendiMetni(veri.ad, hedefGun, bugunIndex), ad: veri.ad, ekleme, sayac: (o?.sayac ?? 0) + 1 }));
        },
        // gezi.tsx #702 ile aynı metinler: listeye girdiyse "{ad} listeye eklendi, güne eklenemedi.", değilse "Güne eklenemedi.".
        onError: (e) =>
          setGoogleHata(e instanceof GuneEklenemedi && e.listeyeGirdi ? t('kesfet.listeyeEklendiGuneEklenemedi', { ad: veri.ad }) : e instanceof GuneEklenemedi ? t('kesfet.guneEklenemedi') : t('kesfet.ekleHata')),
        onSettled: () => {
          googleEkleniyor.current = false;
        },
      },
    );
  };



  // ---------------------------------------------------------------- harita
  const satirlar = useMemo(() => prog?.canli.satirlar ?? [], [prog]);
  const tamamlananMekanIds = useMemo(() => {
    const s = new Set<string>();
    if (!prog?.bugun) return s;
    for (const x of satirlar) if (x.durum === 'gecildi') s.add(gunDurak.find((d) => d.id === x.durak.id)?.place_ref ?? '');
    return s;
  }, [prog?.bugun, satirlar, gunDurak]);
  // Geçilen bacak sayısı: baştan ardışık tamamlanan (atlanmamış) durak sayısı.
  let gecilenBacak = 0;
  if (prog?.bugun) for (const x of satirlar.filter((y) => y.durum !== 'atlandi' && y.durak.id !== gizliDurak)) if (x.durum === 'gecildi') gecilenBacak++; else break;
  // #99 KK1: seçili günün durak kartları (otel yok); açık kart durak silinince/taşınınca kendiliğinden kapanır (türetilmiş).
  // #168 KK3: Açık / Kapalı varış anında, o günün hafta günüyle (tarihsiz günde gösterilmez).
  const kartHaftaGunu = gun?.date ? googleGunu(haftaGunu(gun.date)) : null;
  // #1256: kartta da bizim içeriğimizdeki ad (il listesi, rehber) Google adından önce; tür il listesindeki kategori.
  const { icerikAdi, tur: durakTuruAdi } = bilinen;
  const kartlar = useMemo(
    () =>
      kartListesi({ gunDurak, mekanIle, adlar: yerler.data, satirlar, haftaGunu: kartHaftaGunu }).map((k) => {
        const m = mekanIle.get(k.mekanId);
        return m ? { ...k, ad: gorunenAd(icerikAdi(k.placeId), k.ad), kategori: durakTuruAdi(m, yerler.data?.[k.placeId]?.primary_type ?? m.primary_type) } : k;
      }),
    [gunDurak, mekanIle, yerler.data, satirlar, kartHaftaGunu, icerikAdi, durakTuruAdi],
  );
  const acikKart = kartDurakId ? kartlar.find((k) => k.durakId === kartDurakId) : undefined;
  // #310 (kanvas `Harita_GeziGunu`): gezi gününde (seçili gün bugün) alt kart hep SIRADAKİ (ya da buradasın) durağı gösterir —
  // yana kaydırılan kartlar yok. Kart açık/kapalı `kartDurakId` ile (boş haritaya dokununca kapanır); vurgu haritada kalır (KK1).
  const geziModu = !!prog?.bugun;
  // #873 KK6: Geri al süresinde çıkarılan durak sıradakiyse kart, pin vurgusu ve konum çizgisi bir sonrakine geçer.
  const geziSiradakiId = geziModu ? gizliyleSiradakiId(satirlar, siradakiId, gizliDurak) : null;
  const geziSiradakiHam = geziSiradakiId ? kartlar.find((k) => k.durakId === geziSiradakiId) : undefined;
  const siradakiKart = geziSiradakiHam && geziSiradakiHam.durum !== 'siradaki' && geziSiradakiHam.durum !== 'buradasin' ? { ...geziSiradakiHam, durum: 'siradaki' as const } : geziSiradakiHam;
  const geziKartlari = useMemo(() => (gizliDurak ? kartlar.filter((k) => k.durakId !== gizliDurak) : kartlar), [kartlar, gizliDurak]);
  const geziKartiAcik = !!siradakiKart && !!kartDurakId;
  // Kart ekranda (mekan paneli açıkken kart çizilmez).
  const geziKartiGorunur = geziKartiAcik && !seciliMekan;
  const [geziKartiH, setGeziKartiH] = useState(0);
  // Çıkar'ın ve günün (#905) Geri al bantları: haritada gezi kartı açıkken kartın üstünde, yoksa sekme çubuğunun üstünde.
  // #1597 öz-inceleme 3: Google yerinin kartı açıkken bant kartın üstünde (Ekle düğmesini ve Konumum'u örtmez).
  // Gezi gününde kartın üstünde Konumum da var: bant onun da üstünde.
  const googleKartUstu = googleKartH + KONUMUM_PANEL_ARASI + (geziModu ? KONUMUM_BOYUT + KONUMUM_PANEL_ARASI : 0);
  const geriAlBandiAlt = harita && googleKartH > 0 ? googleKartUstu : harita && geziKartiAcik ? 12 + (geziKartiH || GEZI_KARTI_TAHMINI) + 8 : 80;
  // #1597 öz-inceleme 6: plan haritasında Çıkar bandı çizilmez; görünmeyen bant öbür bantları gizlemez.
  const cikarBandiGorunur = (!harita || geziModu) && !!geriAlinabilir.bekleyen;
  // #871: yalnız kartın yüksekliği (Konumum hariç) — harita alt dolgusu (Google logosu kartın üstünde).
  const [geziKartH, setGeziKartH] = useState(0);
  const kartAc = (durakId: string) => {
    const k = kartlar.find((x) => x.durakId === durakId);
    if (!k) return;
    setSeciliMekanId(null);
    setKartDurakId(durakId);
    // KK2: kamera pine yumuşak kayar; pin kartın üstünde kalır (merkez güneye kaydırılır). #318: koordinatsız durakta kamera kalır.
    const kartKonumu = k.konum;
    if (!kartKonumu) return;
    const kamera = kartKamerasi({ konum: kartKonumu, zoom: sonZoom.current, ekranYukseklik: ekran.height, kartYukseklik: geziModu ? geziKartiH || GEZI_KARTI_TAHMINI : undefined });
    setOdak((o) => odakIstegi(o, kamera.konum, kamera.zoom));
  };
  // #873 KK7: sabit kimlik — GeziKarti'nin sürükleme yakalayıcısı (PanResponder) her çizimde yeniden kurulmaz.
  const kartKapat = useCallback(() => setKartDurakId(null), []);
  const kartDuragi = (k: DurakKarti) => gunDurak.find((d) => d.id === k.durakId);
  const pinDuraklari = useMemo(() => (gizliDurak ? duraklar.filter((d) => d.id !== gizliDurak) : duraklar), [duraklar, gizliDurak]);
  // Kart açıkken pin iğne (#67) — mekan paneli seçimiyle aynı yol.
  // #310 KK1: gezi gününde sıradaki durak kart açık olsun olmasın vurgulu (Mandalina kare + numara + ad); kart artık hep o durak.
  // #907: harita katmanları sabit kimlikli (girdileri değişmedikçe harita pin ve çizgileri yeniden kurmaz).
  const pinSeciliMekanId = seciliMekanId ?? (geziModu ? null : (acikKart?.mekanId ?? null));
  const siradakiMekanId = siradakiKart?.mekanId ?? null;
  const pinler = useMemo(
    () =>
      programPinleri({
        gunUclari: verisi.gunUclari,
        mekanlar,
        duraklar: pinDuraklari,
        gunler,
        tempolar: verisi.tempolar,
        adlar: yerler.data,
        // #1437: pinin altındaki ad alt sayfadaki listeyle aynı kaynaktan (bizim içeriğimiz önce).
        icerikAdi: bilinen.icerikAdi,
        seciliGunId: gun?.id,
        seciliMekanId: pinSeciliMekanId,
        siradakiMekanId,
        tamamlananMekanIds,
        konum,
      }),
    [verisi.gunUclari, mekanlar, pinDuraklari, gunler, verisi.tempolar, yerler.data, bilinen.icerikAdi, gun?.id, pinSeciliMekanId, siradakiMekanId, tamamlananMekanIds, konum],
  );
  // #873 KK6: Geri al süresinde çıkarılan durağın noktası çizgiden de düşer (komşu iki durak arası önbellekte yoksa kuş uçuşu;
  // yeni istek yok — matris ve rota sorguları süzülmemiş listeyle kalır).
  const gizliKey = gizliDurak ? mekanIle.get(duraklar.find((d) => d.id === gizliDurak)?.place_ref ?? '')?.place_id : undefined;
  const cizgiNoktalari = useMemo(() => (gizliKey ? verisi.seciliNoktalar.filter((n) => n.key !== gizliKey) : verisi.seciliNoktalar), [verisi.seciliNoktalar, gizliKey]);
  // #91 A: yalnız seçili günün rotası (diğer günler için hiçbir çizgi üretilmez).
  const rotaCizgileri = useMemo(
    () => programCizgileri({ gunler, tempolar: verisi.tempolar, seciliGunId: gun?.id, seciliNoktalar: cizgiNoktalari, rotalar: verisi.rotalar, bacak: verisi.bacak, gecilenBacak }),
    [gunler, verisi.tempolar, gun?.id, cizgiNoktalari, verisi.rotalar, verisi.bacak, gecilenBacak],
  );
  // #904 KK3: gerçek yol istendi ama en az bir bacak kuş uçuşu kaldı → gün başlığında bir kez not.
  const yolCizgisiNotu = yolCizgisiAlinamadi({ istendi: verisi.rotaIstendi, yukleniyor: verisi.rotaYukleniyor, cizgiler: rotaCizgileri }) ? t('program.yolCizgisiHata') : null;
  // #904 KK3: gün detayı haritası otel bacaklarını çizmez; bandın yol çizgisi notu yalnız görünen çizgilerden.
  const gunDetayiUyarisi =
    hata ?? (yolCizgisiAlinamadi({ istendi: verisi.rotaIstendi, yukleniyor: verisi.rotaYukleniyor, cizgiler: gunHaritasiCizgileri(rotaCizgileri) }) ? t('program.yolCizgisiHata') : null);
  // #1241 KK2 · #1246 KK3: ekranda gerçekten görünen bant duyurulur. Genel bakış yalnız eylem hatasını gösterir (seçili günün
  // sıra bandı orada görünmez, duyurulmaz). Bant çıkınca, metni değişince ya da yeni bir eylem hatası düşünce (metin aynı olsa da)
  // bir kez; eylem hatası temizlenip altındaki sıra bandı görünür kalırsa yeniden duyurulmaz (#1261: metinler artık farklı; eylem
  // hatası ve sıra bandı anahtarda tek "hata" sayılır).
  // #1252 KK1: gün detayının bandı yol çizgisi uyarısını da taşır (web `aria-live` okur); native duyuru da aynı metne bağlı.
  const gorunenHata = harita ? hata : gunDetayi && gun ? gunDetayiUyarisi : eylemHata;
  const duyuruTuru = gorunenHata == null ? '' : gorunenHata === hata ? 'hata' : gorunenHata;
  useOlayDuyurusu(gorunenHata, `${duyuruTuru}#${eylemHataOlayi}`);
  // #310 KK2: gezi gününde konumdan sıradaki durağa Mandalina kesik çizgi (önbellekteki yürüme yolu ya da kuş uçuşu).
  const siradakiHedef = geziModu && siradakiKart?.durum === 'siradaki' ? siradakiKart : null;
  const siradakiYol = useMemo(
    () => (siradakiHedef ? konumYolu({ konum, hedef: { key: siradakiHedef.placeId, konum: siradakiHedef.konum }, seciliNoktalar: cizgiNoktalari, rotalar: verisi.rotalar }) : null),
    // Kart nesnesi her çizimde yeniden kurulur; çizgi yalnız hedefin kimliği ve konumu değişince yeniden hesaplanır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [siradakiHedef?.placeId, siradakiHedef?.konum?.lat, siradakiHedef?.konum?.lng, konum, cizgiNoktalari, verisi.rotalar],
  );
  const siradakiCizgi = useMemo(() => konumCizgisiYolu(siradakiYol), [siradakiYol]);
  const siradakiKatmani = useMemo(() => (siradakiCizgi ? [siradakiCizgi] : undefined), [siradakiCizgi]);
  // #873 KK3: çizgi önbellekteki yolu izliyorsa kart kalan mesafe ve süreyi o yolun kalan uzunluğundan yazar (çizgi ile aynı yol).
  const kalanYolM = siradakiYol?.yoldan ? yolUzunluguM(siradakiYol.noktalar) : null;
  const cizgiler = siradakiCizgi ? [...rotaCizgileri, siradakiCizgi] : rotaCizgileri;
  // #91 B: açık gün hapı — durak başka günde değilse (taşındı, silindi, gün değişti) kendiliğinden kapanır.
  const hapMekan = gunHapiMekanId ? mekanIle.get(gunHapiMekanId) : undefined;
  const gunHapi = gunHapiVerisi({
    mekanId: gunHapiMekanId,
    durak: gunHapiMekanId ? durakIle.get(gunHapiMekanId) : undefined,
    konum: konumu(hapMekan) ?? undefined,
    gunler,
    seciliGunId: gun?.id,
    hafif: hapMekan ? yerler.data?.[hapMekan.place_id] : undefined,
    icerikAdi: hapMekan ? bilinen.icerikAdi(hapMekan.place_id) : null,
    dugme: t('program.guneGit'),
  });
  // KK2: "Güne git" — o günün sekmesine geç (rotası çizilir), dokunulan durak seçili pin (iğne) olur.
  const guneGit = (gunId: string, mekanId: string) => {
    setGunHapiMekanId(null);
    setSeciliGunId(gunId);
    setSeciliMekanId(mekanId);
  };

  // #55 §A5: gün seçilince ve panel hal değiştirince harita otel + günün duraklarını sığdırır; kenar boşluğu üstte
  // başlık + gün seçici, altta panel (harita dolgusu zaten panel yüksekliği kadar). #1321: alt pay işaretçinin alt kenarına göre.
  const sigdirImza = gun && panel !== 'tam' ? `${gun.id}:${panel}:${ustYukseklik}:${gunMekanlari.map((m) => m.id).join(',')}` : '';
  const sigdirma = useMemo((): HaritaSigdirma | undefined => {
    if (!sigdirImza) return undefined;
    const noktalar = [...(otel ? [otel] : []), ...gunMekanlari.filter(konumVar).map((m) => ({ lat: m.lat, lng: m.lng })), ...(bitisOtel ? [bitisOtel] : [])];
    return gunSigdirmasi(noktalar, ustYukseklik);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sigdirImza]);
  // #310 KK4: "Konumum" — konumu ve sıradaki durağı birlikte sığdırır (sıradaki yoksa konuma kayar). İzin sorulmadıysa sistem
  // penceresi, reddedildiyse Ayarlar (#242 izin akışı). Gün değişince günün sığdırmasına dönülür.
  // Gün, panel hali ya da durak kümesi değişince (sığdırma imzası) yeniden günün sığdırması geçerli: istek imzasıyla saklanır.
  const [konumSigdirIstek, setKonumSigdir] = useState<{ imza: string; sigdir: HaritaSigdirma } | null>(null);
  const konumSigdir = konumSigdirIstek?.imza === sigdirImza ? konumSigdirIstek.sigdir : null;
  const konumIzniYok = izin === 'sorulmadi' || izin === 'reddedildi';
  // #873 KK1: izin var ama konum henüz gelmediyse Konumum'a dokunuş saklanır, düğmede dönen gösterge olur; konum gelince bir kez
  // sığdırılır. Bekleyen istek 10 sn'de düşer (gösterge ikona döner); harita elle kaydırılınca, gün, alt sayfa hali ya da mekan
  // paneli değişince iptal (imzası tutmaz).
  const konumumImza = `${gun?.id ?? ''}:${panel}:${seciliMekanId ?? ''}:${googleSecim ? `${googleSecim.id}:${googleSecim.panel}` : ''}`;
  const [konumumIstek, setKonumumIstek] = useState<string | null>(null);
  const konumumBekliyor = geziModu && izin === 'verildi' && konumumIstek === konumumImza;
  const konumaSigdir = (k: Konum) => {
    const hedef = siradakiKart?.konum;
    // #873 KK2: mekan paneli açıkken alt pay Konumum'un ölçülen yeriyle aynı kaynaktan (panelin yarım hali + 12) + 4.
    // #1597 Ürün (a): Google yerinin kartı açıkken düğme kartın 12 üstünde (aynı kaynaktan); Google paneli mekan paneliyle aynı.
    const alt =
      seciliMekan || googleSecim?.panel
        ? (panelUstuAlt || konumumPanelUstuAlt(ekran.height, 0)) + 4
        : googleSecim && googleKartH > 0
          ? googleKartH + KONUMUM_PANEL_ARASI + 4
          : geziKartiAcik
            ? (geziKartiH || GEZI_KARTI_TAHMINI) + 16
            : 24;
    if (hedef) setKonumSigdir({ imza: sigdirImza, sigdir: { noktalar: [k, hedef], ust: ustYukseklik + 16, alt } });
    else setOdak((o) => odakIstegi(o, k, Math.max(15, sonZoom.current)));
  };
  const konumumaGit = () => {
    if (izin === 'sorulmadi') return konumIste();
    if (izin === 'reddedildi') return konumAyarlari();
    if (!konum) return setKonumumIstek(konumumImza);
    setKonumumIstek(null);
    konumaSigdir(konum);
  };
  useEffect(() => {
    if (!konumumBekliyor || !konum) return;
    // Dış olay (konum servisi) gelince tek seferlik kamera komutu: istek düşer, harita sığdırılır.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setKonumumIstek(null);
    konumaSigdir(konum);
    // Yalnız konum gelince ya da istek doğunca: sığdırma o anki kart / panel ölçüsüyle yapılır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [konumumBekliyor, konum]);
  useEffect(() => {
    if (!konumumBekliyor) return;
    const zaman = setTimeout(() => setKonumumIstek(null), KONUMUM_BEKLEME_MS);
    return () => clearTimeout(zaman);
  }, [konumumBekliyor]);
  const konumumDugmesi = geziModu && izin !== 'bekliyor' ? { onPress: konumumaGit, izinYok: konumIzniYok, yukleniyor: konumumBekliyor && !konum } : null;

  // ---------------------------------------------------------------- üst
  const siradaki = satirlar.find((x) => x.durum === 'siradaki' || x.durum === 'buradasin');
  const puanlanmamis = satirlar.filter((x) => {
    if (x.durum !== 'gecildi') return false;
    const ref = gunDurak.find((d) => d.id === x.durak.id)?.place_ref;
    return !!ref && !puanim(ref);
  });
  // #140 KK5 (kanvas 10 · 12): sağ üstte plan modunda günün saat aralığı ("09:45 – 13:00", dokununca liste), gezi modunda
  // "● Bugün · N. gün"; yanında grup yüzleri (#137 Grup penceresi). #871 (kanvas `Harita_GeziGunu`): gezi modunda üstte
  // yalnız "‹ Gezi" ve gün hapı; grup yüzleri yok.
  const tempo = gun ? verisi.tempolar.get(gun.id) : undefined;
  const gunAraligi = gun && prog && tempo && tempo.durakSayisi > 0 ? gunSaatCipi(prog.canli, bitisBekleniyor) : null;
  const sagUst = (
    <View style={s.sagUst}>
      {prog?.bugun ? (
        // #310 (20:51): "Bugün · N. gün" yerine gün renginde "N. gün · x / y gezildi" (44 pt, köşe 22, beyaz 15/800).
        // #873 KK5: ekran okuyucu "2. gün, 6 duraktan 2'si gezildi" okur.
        <View
          accessible
          accessibilityRole="text"
          accessibilityLabel={gunIlerlemesiEtiketi(gun?.index ?? 1, prog.canli.tamamlanan, prog.canli.toplam)}
          style={[s.gunIlerleme, { backgroundColor: gunRengi(gun?.index ?? 1) }]}>
          <Text style={s.gunIlerlemeMetin} numberOfLines={1}>
            {gunIlerlemesi(gun?.index ?? 1, prog.canli.tamamlanan, prog.canli.toplam)}
          </Text>
        </View>
      ) : gunAraligi ? (
        // #312 KK3: çip 32 pt görünür, dokunma alanı 44 pt (pay, grup yüzlerinin 44 pt satırının içinde kalır).
        <Pressable testID="saat-cipi" accessibilityRole="button" accessibilityLabel={t('program.paneliAc')} onPress={() => setPanel('yari')} hitSlop={SAAT_CIPI_PAYI} style={[s.saatCip, s.golge]}>
          <Text style={s.saatCipMetin}>{gunAraligi}</Text>
        </Pressable>
      ) : null}
      {geziModu ? null : (
        <Pressable accessibilityRole="button" accessibilityLabel={gezidekilerEtiketi(uyeler.data?.length)} onPress={() => setGrupAcik(true)} style={[s.avatarlar, s.golge]}>
          {(uyeler.data ?? []).slice(0, 3).map((u, i) => (
            <View key={u.user_id} style={[s.avatarCerceve, i > 0 && { marginLeft: -8 }]}>
              <Avatar ad={u.display_name} url={u.photo_url} boyut={26} arkaPlan={yuzRenkleri[i % yuzRenkleri.length]} />
            </View>
          ))}
        </Pressable>
      )}
    </View>
  );

  // ---------------------------------------------------------------- panel
  const bittiMi = !!prog?.bugun && prog.simdiDk !== null && prog.canli.toplam > 0 && !siradaki;
  // #53 §5: katlı panelin üst kenarında yeşil ilerleme çizgisi (tamamlanan/toplam; seyahat günü dışında boş).
  const ilerleme = prog?.bugun && prog.canli.toplam > 0 ? prog.canli.tamamlanan / prog.canli.toplam : 0;
  // #53 §5 → #140 (kanvas 11): liste satırları — saat · numara · ad + "Kategori · süre · 10:51'e kadar"; aralarda bacak hapı,
  // açılışı bekleyen durakta sebepli boşluk çipi.
  let numara = 0;
  // #101 KK3: her satır için önceki noktanın anahtarı (başlangıç oteli → … ); atlanan durak zinciri bozmaz.
  const oncekiAnahtarlar: (string | null)[] = [];
  {
    let onceki: string | null = seciliUclar.baslangic?.key ?? null;
    for (const x of satirlar) {
      oncekiAnahtarlar.push(onceki);
      const d = gunDurak.find((dd) => dd.id === x.durak.id);
      const m = d ? mekanIle.get(d.place_ref) : undefined;
      if (x.durum !== 'atlandi' && m) onceki = m.place_id;
    }
  }
  const siralaSatirlari: SiralaSatiri[] = satirlar.map((x, i) => {
    const d = gunDurak.find((dd) => dd.id === x.durak.id);
    const m = d ? mekanIle.get(d.place_ref) : undefined;
    const atlandi = x.durum === 'atlandi';
    if (!atlandi) numara++;
    // Bacak kimliği = çift (önceki nokta → bu durak); geçilen bacakta seçici açılmaz (KK5).
    const oncekiKey = oncekiAnahtarlar[i];
    const bacakId = !atlandi && m && oncekiKey && !(prog?.bugun && x.durum === 'gecildi') ? bacakAnahtari(oncekiKey, m.place_id) : undefined;
    // #1256: il listesindeki yerde listedeki kategori ("Doğa"); değilse birincil tipin etiketi.
    const kategori = m ? bilinen.tur(m, yerler.data?.[m.place_id]?.primary_type ?? m.primary_type) : kategoriEtiketi(null);
    const y = x.yuruyus;
    // #140 KK2: yeni çiftin süresi henüz yoksa hapta "hesaplanıyor…" (saatler o arada kuş uçuşu kestirimiyle akar).
    const hesaplaniyor = !!y && y.kestirim && (y.mod === 'taksi' ? verisi.matrisYukleniyor || verisi.rotaYukleniyor : verisi.matrisYukleniyor);
    return {
      id: x.durak.id,
      ad: m ? gorunenAd(bilinen.icerikAdi(m.place_id), yerler.data?.[m.place_id]?.ad) : '…',
      saat: atlandi ? null : dakikaSaat(x.varisDk),
      alt: atlandi ? t('program.atlandi') : t('program.liste.satirAlt', { kategori, sure: sureMetni(d?.minutes ?? 0), saat: saatEkli(dakikaSaat(x.ayrilisDk), 'yonelme') }),
      // #1088 KK4: uyarılı satırda önce tür kısalır.
      altTur: atlandi ? null : kategori,
      numara: atlandi ? null : numara,
      tamam: prog?.bugun ? x.durum === 'gecildi' : false,
      vurgu: !!prog?.bugun && (x.durum === 'siradaki' || x.durum === 'buradasin'),
      atlandi,
      bacak: y
        ? { metin: hesaplaniyor ? t('program.liste.hesaplaniyor') : `${y.kestirim ? '~' : ''}${yuruyusDk(y)} dk · ${mesafeMetni(y.m)}`, ikon: y.mod === 'taksi' ? 'araba' : 'yurume', id: bacakId }
        : undefined,
      bosluk: x.bosluk ? t('program.liste.bosluk', { dk: x.bosluk.dk, saat: saatEkli(x.bosluk.saat, 'bulunma') }) : null,
      // #1060 KK2: gün detayındaki kapalı uyarısı (#582 KK3 ile aynı kural) sıralama satırında da.
      ...(() => {
        const k = m && !atlandi && !konumsuzHal(m) && !(prog?.bugun && x.durum === 'gecildi') && !d?.completed_at ? kapaliUyarisi(gun?.date ?? null, periyotlari(m)) : null;
        const tasinabilir = !!k && !!gun && !!m && tasinabilirGunler(gunler, gun.id, periyotlari(m)).length > 0;
        return { kapali: k?.kisa ?? null, kapaliUzun: k?.uzun ?? null, onBaskaGuneTasi: tasinabilir && d ? () => setGunSecDurak(d) : null };
      })(),
    };
  });
  // #101: açık bacağın seçenekleri (yürüme matris/rota, araba rota `drive_seconds` — yoksa yükleniyor/kestirim) ve başlığı.
  const noktaIle = useMemo(() => new Map(verisi.seciliNoktalar.map((n) => [n.key, n])), [verisi.seciliNoktalar]);
  const bacakAc = (from: string, to: string, kaynak: 'harita' | 'panel') => {
    const a = noktaIle.get(from);
    const b = noktaIle.get(to);
    if (!a || !b) return;
    setAcikBacak((o) => (o && o.from.key === from && o.to.key === to && o.kaynak === kaynak ? null : { from: a, to: b, kaynak }));
  };
  const bacakKapat = () => setAcikBacak(null);
  const acikCift = acikBacak ? bacakAnahtari(acikBacak.from.key, acikBacak.to.key) : null;
  const acikSecenekler = acikBacak
    ? (() => {
        const a = { lat: acikBacak.from.lat, lng: acikBacak.from.lng };
        const b = { lat: acikBacak.to.lat, lng: acikBacak.to.lng };
        const c = verisi.yuruyus(acikBacak.from.key, acikBacak.to.key);
        return seciciSecenekleri({ yurumeSn: bilinenYurumeSn(c), yurumeKestirimSn: kestirimYuruyusSn(a, b), arabaSn: verisi.rotalar[acikCift!]?.drive_seconds ?? null, arabaKestirimSn: kestirimAracSn(a, b), arabaYukleniyor: verisi.aracYukleniyor, etkin: bacakModu(a, b, verisi.bacak(a, b)).mod });
      })()
    : [];
  const bacakAdi = (key: string): { no: number | 'O'; ad: string } => {
    if (key.startsWith('stay:')) return { no: 'O', ad: (key === seciliUclar.baslangic?.key ? seciliUclar.baslangic.konaklama.label : seciliUclar.bitis?.konaklama.label) ?? t('program.bacak.otel') };
    const satir = siralaSatirlari.find((x) => mekanIle.get(gunDurak.find((d) => d.id === x.id)?.place_ref ?? '')?.place_id === key);
    return { no: satir?.numara ?? 0, ad: satir?.ad ?? '…' };
  };
  const bacakSec = (mod: BacakSecimi) => {
    if (!acikBacak) return;
    const mevcut = bacakSecimi(modlar.data, { from: acikBacak.from.key, to: acikBacak.to.key });
    bacakKaydet.mutate({ from: acikBacak.from.key, to: acikBacak.to.key, mod: mevcut === mod ? 'otomatik' : mod });
    if (acikBacak.kaynak === 'harita') bacakKapat();
  };
  const seciciCizgisi = acikBacak?.kaynak === 'harita' && gun ? cizgiler.find((c) => c.id === `rota:${gun.id}:${acikCift}`) : undefined;
  const seciciKonum = seciciCizgisi ? cizgiOrtasi(seciciCizgisi.noktalar) : null;
  const siralaTasi = (from: number, to: number) => {
    const a = gunDurak.findIndex((d) => d.id === siralaSatirlari[from]?.id);
    const b = gunDurak.findIndex((d) => d.id === siralaSatirlari[to]?.id);
    return a >= 0 && b >= 0 ? tasi(a, b) : false;
  };
  const baslangicSaati = gun ? saatKisa(gun.start_time, saatKisa(seyahat.day_start, '09:00')) : '09:00';

  // Puanlanan durağın fotoğrafı.
  const puanDurak = puanDurakId ? gunDurak.find((d) => d.id === puanDurakId) : undefined;
  const puanMekan = puanDurak ? mekanIle.get(puanDurak.place_ref) : undefined;
  const puanSatir = puanDurakId ? satirlar.find((x) => x.durak.id === puanDurakId) : undefined;
  // #939 KK1: puan sayfası da öteki sayfalar gibi 200 ms solarak kapanır; kapanırken son durak, yer ve saatler çizili kalır.
  const puanDegeri = useMemo(() => (puanDurak && puanMekan && puanSatir ? { durak: puanDurak, mekan: puanMekan, satir: puanSatir } : null), [puanDurak, puanMekan, puanSatir]);
  const puanTutucu = useKapanisTutucu(puanDegeri, { birak: true });
  const puanFoto = useOnizleme(puanTutucu.son?.mekan.place_id);

  // #80: mekan paneli (kanvas PlacePanel9) en üst katmanda; harita dolgusu değişmez. CTA seçili güne göre: güne ekle / günden çıkar.
  const seciliDurak = seciliMekan ? durakIle.get(seciliMekan.id) : undefined;
  const seciliGunde = !!seciliDurak && !!gun && seciliDurak.day_id === gun.id;
  const mekanPaneli = seciliMekan ? (
    <MekanPaneli
      placeId={seciliMekan.place_id}
      tz={seyahat.tz}
      hafif={yerler.data?.[seciliMekan.place_id]}
      icerikAdi={bilinen.icerikAdi(seciliMekan.place_id)}
      ekleyenAd={uyeAdi(seciliMekan.added_by)}
      dakika={seciliDurak?.minutes ?? seciliMekan.default_minutes}
      onSure={(fark) => mekanSuresi(seciliMekan, fark)}
      baglam="program"
      icinde={seciliGunde}
      mesgul={ata.isPending || durakKaldir.isPending || mekanSil.isPending}
      onCta={() => (seciliGunde && seciliDurak ? gundenCikar(seciliDurak) : gun && guneAta(seciliMekan, gun))}
      onYolTarifi={() =>
        Linking.openURL(
          `https://www.google.com/maps/dir/?api=1&destination=${yolTarifiHedefi(seciliMekan, yerler.data?.[seciliMekan.place_id]?.ad ?? '')}&destination_place_id=${encodeURIComponent(seciliMekan.place_id)}&travelmode=walking`,
        )
      }
      onKapat={() => setSeciliMekanId(null)}
      onHal={setMekanPanelHali}
      gunSecici={{ gunler, mevcutGunId: seciliDurak?.day_id ?? null, onGunSec: (g) => guneAta(seciliMekan, g) }}
    />
  ) : googleSecim?.panel ? (
    // #1565 KK2: Google yerinin kartındaki Ayrıntı — mekan paneli Google yeriyle (Yer ekle'deki gibi); düğme günün "… ekle"si.
    <MekanPaneli
      placeId={googleSecim.id}
      tz={seyahat.tz}
      dakika={googleDakika(googleSecim.id)}
      onSure={(fark) => setGoogleSecim((g) => (g ? { ...g, dakika: Math.min(480, Math.max(15, googleDakika(g.id) + fark)) } : g))}
      baglam="program"
      icinde={false}
      mesgul={guneEkleKanca.isPending}
      onCta={() => {
        const v = googleVerisi(googleSecim.id);
        if (v) googleEkle(v);
      }}
      ctaMetni={googleGunEtiketi}
      onYolTarifi={() => {
        const v = googleVerisi(googleSecim.id);
        if (v) Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${yolTarifiHedefi(v, v.ad)}&destination_place_id=${encodeURIComponent(v.place_id)}&travelmode=walking`);
      }}
      onKapat={googleKapat}
      onHal={setMekanPanelHali}
    />
  ) : null;

  // #56 §1 → #140 (kanvas 11): listenin başlangıç / bitiş satırları (saat sütunu; otel yoksa kesikli "Otel ekle"). Başlangıç
  // saatine dokununca başlangıç saati seçimi.
  const bitisSaati = prog ? dakikaSaat(prog.canli.bitisDk) : '';
  // #318 inceleme 3: satırın varlığı ve adı konum süzgeci olmadan (koordinatı boşalmış otel "otel yok" görünmez).
  const otelSatirlari = otelUcSatirlari(verisi.seciliOteller);
  const otelAdi = (k: Konaklama | null) => (k ? (k.label ?? t('otel.adsiz')) : null);
  const otelAc = () => setOtelSayfasi(true);
  // #939 KK1: gün oteli sayfası da 200 ms solarak kapanır; kapanırken son gün çizili kalır, her açılış temiz kurulur, kapanış
  // bitince çizimden kalkar (gizli sayfanın otel araması ve odak etkisi sürmez).
  const otelTutucu = useKapanisTutucu(otelSayfasi && gun ? gun : null, { birak: true });
  const basOtelSatiri = <OtelUcSatiri tur="baslangic" ad={otelAdi(otelSatirlari.baslangic)} saat={baslangicSaati} onPress={otelAc} onSaat={() => setBaslangicMenu(true)} />;
  const sonOtelSatiri = !otelSatirlari.son ? undefined : <OtelUcSatiri tur={otelSatirlari.son} ad={otelAdi(otelSatirlari.bitis)} saat={bitisSaati} onPress={otelAc} />;
  // #318 inceleme 4: seyahat merkezi boşsa şehir kimliğinden anlık konum (saklanmaz); yedek merkezde ülke ölçeği.
  const acilisMerkezi = otel ?? haritaMerkezi(seyahatMerkezi, gunMekanlari.find(konumVar), mekanlar.find(konumVar));
  const haritaAcilis = { merkez: acilisMerkezi, zoom: otel ? 14 : yedekMerkezMi(acilisMerkezi) ? YEDEK_ZOOM : 13 };
  // #318: ortalama yalnız koordinatlı mekanlardan.
  const gunKonumlari = gunMekanlari.filter(konumVar);
  const gunMerkezi = gunKonumlari.length
    ? { lat: gunKonumlari.reduce((a, m) => a + m.lat, 0) / gunKonumlari.length, lng: gunKonumlari.reduce((a, m) => a + m.lng, 0) / gunKonumlari.length }
    : null;
  // #140 KK4: güne atanmamış mekanlar haritada yok → Listem (#141). #553 KK5: kesikli kutu yerine listedeki satır (#534 KK7).
  const atanmamisSayisi = mekanlar.filter((m) => !durakIle.has(m.id)).length;
  // #539 KK3: bir günün içinden açılınca `gun` (gün sırası) geçer; Listem'in Güne ekle sayfası o günü üstte ve vurgulu açar (#532 KK4).
  const listemeGit = () => router.navigate({ pathname: '/seyahat/[id]/listem', params: gun ? { id: seyahat.id, gun: String(gun.index) } : { id: seyahat.id } });
  const atanmamisKutusu = atanmamisSayisi > 0 ? <ListemBekliyorSatiri n={atanmamisSayisi} onPress={listemeGit} /> : null;
  // #1060 KK1 · KK2: ara gün detayı kalktı; onun "+ Durak ekle"si (aynı bileşen, Yer ekle o gün seçili; #534 KK7 `yerEkleAc` ile aynı
  // hedef). #1088 KK1: kayan listenin sonunda değil, eski gün detayındaki yerinde — panelin altında sabit, alt menünün 12 pt üstünde
  // (#667 KK4, `PlanV13` `altDugme`); yarı açık panelde de görünür. Gezi süren günde (#1060 KK4) eskisi gibi yok.
  // Büyük yazıda düğme 52 pt'den uzun olabilir: liste payı ölçülen yükseklik (en az 8 + 52 + 12).
  const [durakEkleH, durakEkleOlc] = useOlculenYukseklik(!prog?.bugun, DURAK_EKLE_PAYI);
  const durakEkleSatiri = prog?.bugun ? null : (
    <View style={s.durakEkleKap} onLayout={durakEkleOlc}>
      {/* #1577 KK3: 40 pt ikincil (kenarlı) düğme; metin aynı. */}
      <Pressable
        testID="durakEkleDugmesi"
        accessibilityRole="button"
        accessibilityLabel={t('planV13.durakEkleEtiket')}
        onPress={() => {
          if (!gun) return;
          if (gundenAcildi.current) yerEkleyeGidildi.current = true;
          router.navigate({ pathname: '/seyahat/[id]/(sekmeler)/kesfet', params: { id: seyahat.id, gun: String(gun.index), n: String(Date.now()) } });
        }}
        // 40 pt görünür; dokunma alanı 44 pt (kabın üst 8 / alt 12 boşluğuna taşar).
        hitSlop={{ top: 2, bottom: 2 }}
        style={({ pressed }) => [s.durakEkleDugme, pressed && { opacity: 0.8 }]}>
        <Text style={s.durakEkleMetin} numberOfLines={1}>
          {t('planV13.durakEkle')}
        </Text>
      </Pressable>
    </View>
  );

  // #55 §B7 → #140 (kanvas 11): alt sayfa üst şeridi. Katlı: ilerleme çizgisi + "Sırayı gör ve düzenle ˄". Açık: gün noktası
  // (gün rengi) · "Cmt 26 Aralık" (#1439) · "09:45 – 13:00 · 3 durak · 26 dk yol" · ··· · [Haritaya dön] + "Kaydedildi ✓".
  const yolDk = prog ? prog.canli.satirlar.reduce((t0, x) => t0 + (x.yuruyus ? yuruyusDk(x.yuruyus) : 0), 0) + (prog.canli.oteleDonus ? yuruyusDk(prog.canli.oteleDonus) : 0) : 0;
  // #1439 KK3: alt satır uzundan kısaya; sütuna sığmayan parça sondan düşer: önce "· {yol} dk yol", sonra "· {n} durak".
  // Saat aralığı her zaman kalır (`GunBasligi` ölçer). #1463 KK2: boş gün ve hesaplanıyor metni sığmazsa kısa hali.
  const ozetP = prog ? { bas: dakikaSaat(prog.canli.baslangicDk), bit: dakikaSaat(prog.canli.bitisDk), n: prog.canli.toplam, yol: yolDk } : null;
  const listeOzetleri = gunOzetAdaylari(ozetP, bitisBekleniyor);
  const ustSerit = (
    <View style={s.serit}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={panel === 'katli' ? t('program.paneliAc') : t('program.paneliKapat')}
        onPress={() => setPanel((h) => (h === 'katli' ? 'yari' : 'katli'))}
        hitSlop={8}
        style={s.tutamakDokunma}>
        {panel === 'katli' ? (
          <View style={s.ilerlemeIz}>
            <View style={[s.ilerlemeDolu, { width: `${Math.round(ilerleme * 100)}%` }]} />
          </View>
        ) : (
          <View style={s.tutamakCizgi} />
        )}
      </Pressable>
      {panel === 'katli' ? (
        // #53 §5: katlı = "Sırayı gör ve düzenle" + ˄ (dokununca yarı açık).
        <Pressable accessibilityRole="button" accessibilityLabel={t('program.paneliAc')} onPress={() => setPanel('yari')} style={s.seritSatir}>
          <Text style={s.katliMetin}>{t('program.sirayiGor')}</Text>
          <Ikon ad="yukari" boyut={20} renk={renk.ana} kalinlik={2.4} />
        </Pressable>
      ) : (
        <View style={s.listeBaslik}>
          {gun ? (
            // #1577 Ürün kararı: numara yok, yalnız gün rengi nokta ("1. gün" başlıkta yazıyor); ekran okuyucu atlar.
            <View testID="gunNokta" style={[s.gunNokta, { backgroundColor: gunRengi(gun.index) }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden />
          ) : null}
          <GunBasligi gun={gun} ozetler={listeOzetleri} kaydedildi={kaydedildi > 0} />
          <Pressable accessibilityRole="button" accessibilityLabel={t('program.diger')} onPress={() => setListeMenuAcik(true)} hitSlop={{ top: 2, bottom: 2 }} style={s.ikonDugme}>
            <Ikon ad="daha" boyut={20} renk={renk.ana} kalinlik={2.4} />
          </Pressable>
          {/* #562 KK3: dokunma alanı 44 pt; görünen hap 36 pt. #1577 KK2: "Kaydedildi" artık başlığın alt satırında, hap hep ortalı. */}
          <View style={haritayaDonYerlesimi(false).kap}>
            <Pressable testID="haritayaDon" accessibilityRole="button" onPress={() => setPanel('katli')} style={({ pressed }) => [haritayaDonYerlesimi(false).alan, pressed && { opacity: 0.8 }]}>
              <View style={s.haritayaDon}>
                <Text style={s.haritayaDonMetin}>{t('program.liste.haritayaDon')}</Text>
              </View>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
  // #926 KK4: yürüyüş süreleri ve yol çizgisi birlikte alınamadıysa (429'da ikisi de) tek satır.
  const haritaUyarisiK = haritaUyarisiAnahtari({ matrisHata: verisi.matrisHata, matrisSiniri: verisi.matrisSiniri, yolCizgisiHata: !!yolCizgisiNotu });
  const haritaUyarisi = haritaUyarisiK ? t(haritaUyarisiK) : null;
  // #746 (kanvas 23d-D): seyahat gününde izin henüz sorulmadıysa da satır ("Konuma izin ver"); reddedildiyse 23d-C.
  const izinUyarisiGorunur = bugun && (izin === 'reddedildi' || izin === 'sorulmadi');
  // #1025 KK4 / #1032 KK11: üst satırların ölçülen yükseklikleri (büyük yazıda birden çok satır); satır kaybolunca en küçüğe döner.
  // Panel katlıyken gövde çizilmez; ölçümler de sıfırlanır.
  const govdeAcik = !(panel === 'katli' || !gun || !prog);
  // Boş günün gövdesi (otel satırı, "henüz boş" metni, Listende bekleyenler); düğmeli kapta ya da (bugün) kayan kapta çizilir.
  const bosGunGovdesi = gun ? (
    <View testID="bosGunGovdesi" style={s.bosGunGovde}>
      {basOtelSatiri}
      <Text style={s.uyariMetin}>{t('program.ozetGunBos', { gun: gunEtiketKisa(gun) })}</Text>
      {/* #562 KK4: kabın `gap: 10`'u tek boşluk; satır kendi üst boşluğunu eklemez. */}
      {atanmamisSayisi > 0 ? <ListemBekliyorSatiri n={atanmamisSayisi} onPress={listemeGit} kapBosluklu /> : null}
    </View>
  ) : null;
  const [uyariSatiriH, uyariSatiriOlc] = useOlculenYukseklik(govdeAcik && !!haritaUyarisi, UYARI_SATIRI_MIN);
  const [hataSatiriH, hataSatiriOlc] = useOlculenYukseklik(govdeAcik && !!hata, HATA_SATIRI_MIN);
  const [izinUyarisiH, izinUyarisiOlc] = useOlculenYukseklik(govdeAcik && izinUyarisiGorunur, IZIN_UYARISI_MIN);
  const ustUyari = ustUyariPayi({ uyari: !!haritaUyarisi, uyariH: uyariSatiriH, hata: !!hata, hataH: hataSatiriH, izin: izinUyarisiGorunur, izinH: izinUyarisiH });
  const govde = (yukseklik: number) =>
    !govdeAcik ? null : (
      <>
        {haritaUyarisi ? (
          // #1025 KK4 / #1032 KK9: büyük yazıda birden çok satıra inebilir, kesilmez; liste payı ölçülen yükseklik (en az 20 pt).
          // #1511 KK1: panel üstündeki satırlar listeyle aynı yatay 16'da (kanvas `Plan_v13_Gun`).
          <HaritaUyariSatiri metin={haritaUyarisi} onLayout={uyariSatiriOlc} style={s.ustSatir} />
        ) : null}
        {/* #242 KK4 (kanvas 23d-C): metin + "Ayarları aç". #746 (23d-D): sorulmadıysa "Konuma izin ver". */}
        {izinUyarisiGorunur ? (
          <View testID="konumIzniSatiri" style={[s.ustSatir, { paddingTop: 6 }]} onLayout={izinUyarisiOlc}>
            {izin === 'sorulmadi' ? (
              <KonumIzniUyarisi izin="sorulmadi" onAyarlar={konumAyarlari} onIzinVer={konumIste} />
            ) : (
              <KonumIzniUyarisi izin="reddedildi" onAyarlar={konumAyarlari} />
            )}
          </View>
        ) : null}
        {hata ? (
          // #1241 KK2: bant ekran okuyucuya duyurulur. #403 kalıbı: native'de `useOlayDuyurusu` (iOS'ta canlı bölge yok, Android'de
          // yeni açılan görünümün canlı bölgesi okunmuyor, #387), web'de `aria-live="polite"`.
          <Text testID="programHataSatiri" style={[s.hata, s.ustSatir]} onLayout={hataSatiriOlc} {...webCanliBolge}>
            {hata}
          </Text>
        ) : null}
        {siralaSatirlari.length === 0 ? (
          // #1088 KK1: boş günde de düğme gövdenin altında, hep görünür: içerik kalan yüksekliğe sığmazsa (büyük yazı) kırpılır, düğme itilmez.
          // #1096 KK3 · #1122 KK2: düğme yokken (bugün) kap aynı yükseklikte ama kayar — büyük yazıda sayfa gövdesine sığmayan
          // içerik kesilmez, kaydırılarak ulaşılır; normal yazıda içerik sığar, görünüm aynı.
          durakEkleSatiri ? (
            <View style={{ height: Math.max(0, yukseklik - ustUyari) }}>
              <View style={s.bosGunIcerik}>{bosGunGovdesi}</View>
              {durakEkleSatiri}
            </View>
          ) : (
            <SayfaKaydirici testID="bosGunKaydirma" style={{ height: Math.max(0, yukseklik - ustUyari) }} showsVerticalScrollIndicator={false}>
              {bosGunGovdesi}
            </SayfaKaydirici>
          )
        ) : (
          <>
          <SiralaListesi
            satirlar={siralaSatirlari}
            bas={basOtelSatiri}
            son={sonOtelSatiri}
            alt={atanmamisKutusu}
            // #1088 KK1: düğmeli halde alt sınır daha küçük — küçük ekranda yarı açık panelde düğme panelin dışına itilmesin.
            yukseklik={durakEkleSatiri ? Math.max(LISTE_EN_AZ_DUGMELI, yukseklik - ustUyari - durakEkleH) : Math.max(120, yukseklik - ustUyari)}
            numaraRengi={gunRengi(gun.index)}
            acikBacakId={acikBacak?.kaynak === 'panel' ? acikCift : null}
            onBacakBas={(id) => {
              const i = id.indexOf('>');
              if (i > 0) bacakAc(id.slice(0, i), id.slice(i + 1), 'panel');
            }}
            bacakSecici={acikBacak ? <BacakSegmenti mesafe={verisi.yuruyus(acikBacak.from.key, acikBacak.to.key)?.m !== undefined ? mesafeMetni(verisi.yuruyus(acikBacak.from.key, acikBacak.to.key)!.m) : null} secenekler={acikSecenekler} onSec={bacakSec} /> : null}
            onTasi={siralaTasi}
            onSatirBas={(durakId) => {
              const d = gunDurak.find((x) => x.id === durakId);
              if (d) setSeciliMekanId(d.place_ref);
            }}
            onUzunBas={(durakId) => {
              const d = gunDurak.find((x) => x.id === durakId);
              if (d) uzunBas(d.place_ref);
            }}
          />
          {durakEkleSatiri}
          </>
        )}
      </>
    );

  // #140 KK10: gezi modunda başlığın altında (#871: gün kartları gezi modunda yok) "Plana göre 16 dk gerideyiz · Saatleri kaydır";
  // #629 KK1: eşik Gezi sayfasıyla aynı (> 15 dk, `gecikmeBandiGorunur`). Buradayken az gecikmede yalnız bilgi ("· sorun yok").
  const geriBandiTuru = planGeriBandi(geriKalma);
  const geriBandi =
    geriKalma && geriBandiTuru ? (
      <View style={s.geriBant} testID="plan-geri-bandi">
        <Text style={s.geriMetin} numberOfLines={1}>
          {geriBandiTuru === 'kaydir' ? t('program.gerideyiz', { dk: geriKalma.dk }) : t('program.gerideyizSorunYok', { dk: geriKalma.dk })}
        </Text>
        {geriBandiTuru === 'kaydir' ? (
          <Pressable
            accessibilityRole="button"
            // #1384 KK2: Gezi bandındaki (`GecikmeBandi`) gibi açık etiket.
            accessibilityLabel={t('durakCekmecesi.saatleriKaydir')}
            // #1364 KK3: bağlantı yokken Gezi bandındaki gibi pasif ve aynı ipucu (`GecikmeBandi`, opaklık 0,4).
            accessibilityHint={cevrimdisi ? t('durakCekmecesi.saatleriKaydirCevrimdisi') : undefined}
            accessibilityState={{ disabled: cevrimdisi }}
            disabled={cevrimdisi}
            onPress={saatleriKaydir}
            // #1384 KK1: 32 pt düğme, dokunma alanı 44 pt (bant en az 48 pt, dikeyde 6+6 bandın içinde kalır).
            hitSlop={GERI_DUGME_HIT_SLOP}
            style={({ pressed }) => [s.geriDugme, cevrimdisi && s.geriDugmePasif, pressed && { opacity: 0.85 }]}
            testID="plan-saatleri-kaydir">
            <Text style={s.geriDugmeMetin}>{t('durakCekmecesi.saatleriKaydir')}</Text>
          </Pressable>
        ) : null}
      </View>
    ) : null;

  // #140 KK8: saate göre odak — açılışta (bir kez) gezi gününde buradasın / sıradaki durağın kartı öne gelir (kamera kayar);
  // plan gününde ilk durağın kartı açılır (harita günü sığdırmaya devam eder).
  const [odakAcildi, setOdakAcildi] = useState(false);
  if (harita && !odakAcildi && !gundenAcik && kartlar.length > 0 && prog) {
    setOdakAcildi(true);
    const k = odakKarti(kartlar, prog.bugun);
    if (k) {
      setKartDurakId(k.durakId);
      // #310: gezi günü kartı (Konumum düğmesiyle) daha uzun — pin kartın üstünde kalsın.
      if (prog.bugun && k.konum) {
        const kamera = kartKamerasi({ konum: k.konum, zoom: 15, ekranYukseklik: ekran.height, kartYukseklik: GEZI_KARTI_TAHMINI });
        setOdak(odakIstegi(undefined, kamera.konum, kamera.zoom));
      }
    }
  }

  // ---------------------------------------------------------------- #182 Plan listesi (kanvas 24)
  const sehirYerleri = useSehirYerleri(sehir?.id);
  // #895 KK2: Plan hazır kapağı kartlarla aynı kuraldan (taslak şehrin BO kapağı dahil).
  const sehirKapaklari = useSehirKapaklari();
  const [aksamEklenenler, setAksamEklenenler] = useState<Set<string>>(() => new Set());
  // #536 inceleme 5: çevrimdışıyken akşam satırlarının + düğmesi pasif (`cevrimdisi` yukarıda, #1261 sıra yeniden denemesiyle ortak).
  const planSatir = useMemo(() => planSatirlari(gunDetayDurak, mekanIle, satirlar), [gunDetayDurak, mekanIle, satirlar]);
  // #1071: "Planı kur"un kapalılık yüzünden bu güne aldığı yerlerin gerekçesi (bu cihazın belleğinde; gün değişince düşer).
  const nedenSurumu = useNedenBuGunSurumu();
  const bilinenAd = (mekanId: string) => {
    const m = mekanIle.get(mekanId);
    return m ? (bilinen.icerikAdi(m.place_id) ?? yerler.data?.[m.place_id]?.ad ?? bilinen.ad(m) ?? null) : null;
  };
  // #534 KK5: durak satırı — saat sütunu (varış), gün renginde numara (gezildiyse yeşil ✓), alt satır "tür · süre" (gezildiyse
  // "· gezildi"). KK6: bacak "süre · mesafe", yürüme ya da araç ikonu.
  const nedenMetni = (mekanId: string): string | null => {
    void nedenSurumu;
    const g = gun ? nedenBuGun(seyahat.id, mekanId, gun.id, gunDurak) : null;
    return g ? gerekceMetni(g, bilinenAd) : null;
  };
  const satirGorunumleri: PlanSatirGorunumu[] = planSatir.map((r) => {
    // Ad bilinmiyorsa başlık zaten kategori; alt satırda tekrar etmez.
    const adBilinen = !!(yerler.data?.[r.mekan.place_id]?.ad ?? bilinen.ad(r.mekan));
    const gecildi = !!prog?.bugun && r.durum === 'gecildi';
    const atlandi = r.numara === null;
    // #554 KK2: atlanan durakta "· atlandı" yok; sağdaki "Atlandı" hapı söyler.
    // #1256: il listesinden eklenen yerde listedeki kategori ("Doğa"); tipi boş olduğu için "Mekan" yazıyordu.
    const altTur = adBilinen ? bilinen.tur(r.mekan) : null;
    const alt = [altTur, sureMetni(r.durak.minutes), gecildi ? t('plan.gezildi') : null]
      .filter(Boolean)
      .join(' · ');
    // #329 KK1: koordinatı boş durak — alt satır "Konum güncellenemedi · haritada yok" (404'te "Konum bulunamadı").
    const konumsuz = konumsuzHal(r.mekan);
    // #582 KK3: gezilen ya da atlanan durakta uyarı yok. #329: konumsuz durağın alt satırı konum durumunu söyler.
    const kapali = !konumsuz && !gecildi && !atlandi && !r.durak.completed_at ? kapaliUyarisi(gun?.date ?? null, periyotlari(r.mekan)) : null;
    const dk = r.gelis ? yuruyusDk(r.gelis) : 0;
    return {
      id: r.durak.id,
      mekanId: r.mekan.id,
      numara: r.numara,
      numaraRengi: r.yemek ? YEMEK_RENGI : gunRengi(gun?.index ?? 1),
      saat: r.varisDk !== null ? dakikaSaat(r.varisDk) : null,
      ad: adGoster(r.mekan),
      // #329 inceleme 6: konumsuz satırda da ziyaret süresi kalır (tür yerine konum durumu); #862 KK2: "· gezildi" yok.
      alt: konumsuz
        ? konumsuzAlt(konumsuz, r.durak.minutes)
        : alt,
      altTur: konumsuz ? null : altTur,
      konumsuz,
      gelis: r.gelis ? { metin: t('plan.bacak', { dk: `${r.gelis.kestirim ? '~' : ''}${dk}`, mesafe: kmMetni(r.gelis.m) }), araba: r.gelis.mod === 'taksi' } : null,
      gelisBilinmiyor: r.yolBilinmiyor,
      vurgulu: !!prog?.bugun && (r.durum === 'buradasin' || r.durum === 'siradaki'),
      buradasin: !!prog?.bugun && r.durum === 'buradasin',
      gecildi,
      atlandi,
      kapali: kapali?.kisa ?? null,
      kapaliUzun: kapali?.uzun ?? null,
      tasinabilir: !!gun && tasinabilirGunler(gunler, gun.id, periyotlari(r.mekan)).length > 0,
      neden: nedenMetni(r.mekan.id),
    };
  });
  // #532 KK3: kesik çizgili "Akşam boş · Öner" kutusu kalktı; aynı koşulda (son durak 17:00'den önce bitiyor) "Akşam için
  // yakında" başlığı ve en çok 2 satır. + o günün sonuna ekler; Güne ekle sayfası açılmaz. 17:00'den sonra (trips.tz) akşam
  // kuralı: doğa/manzara çıkar, yemek, tatlı-kahve, çarşı, müze öne.
  const aksamReferansi = useMemo(() => aksamBoslugu(planSatir), [planSatir]);
  // #536 inceleme 3: bölümün başlığı "Akşam için"; Plan'da akşam kuralı saatten bağımsız hep geçerli.
  const aksamAdaylariHam = useMemo(
    () =>
      aksamReferansi && gun
        ? yakindaAdaylari({ mekanlar, duraklar, ilYerleri: ilYerleri.data ?? [], rehberYerleri: sehirYerleri.data ?? [], referans: aksamReferansi, aksam: true, adet: 2, icerikSiniriM: REHBER_YAKIN_M })
        : [],
    [aksamReferansi, gun, mekanlar, duraklar, ilYerleri.data, sehirYerleri.data],
  );
  // KK2: eklenen satır ✓ ile yerinde kalır (eklenince yeni hesapta düşer); eklenirken görünen sırası tutulur.
  const [sabitAksamAdaylari, setSabitAksamAdaylari] = useState<Map<string, { aday: YakinAday; sira: number }>>(() => new Map());
  const aksamAdaylari = useMemo(() => eklenenleriSabitle(sabitAksamAdaylari, aksamAdaylariHam, 2), [sabitAksamAdaylari, aksamAdaylariHam]);
  const aksamAdi = (a: YakinAday) => (a.kaynak === 'liste' ? adGoster(a.mekan) : a.ad);
  const aksamEkle = (placeId: string) => {
    const a = aksamAdaylari.find((x) => x.place_id === placeId);
    // #536 inceleme 5: çift dokunuşta ikinci ekleme yok.
    if (!a || !gun || aksamEklenenler.has(placeId)) return;
    setAksamEklenenler((e) => new Set(e).add(placeId));
    setSabitAksamAdaylari((m) => new Map(m).set(placeId, { aday: a, sira: aksamAdaylari.indexOf(a) }));
    guneEkleKanca.mutate(
      a.kaynak === 'liste'
        ? { mekan: a.mekan, gunId: gun.id, gunDuraklari: gunDurak }
        : { yer: { place_id: a.place_id, yerId: a.yerId, primary_type: a.tip, lat: a.lat, lng: a.lng }, gunId: gun.id, gunDuraklari: gunDurak },
      {
        onError: () => {
          setAksamEklenenler((e) => {
            const y = new Set(e);
            y.delete(placeId);
            return y;
          });
          setSabitAksamAdaylari((m) => {
            const y = new Map(m);
            y.delete(placeId);
            return y;
          });
          // #1227 · #1234 KK6: eylem hatası; seçili günün sıra bandı ayrı tutulur, yalnız başarılı sıra yazımıyla kalkar.
          eylemHatasi(t('program.hata'));
        },
      },
    );
  };
  const aksamSatirlari = aksamAdaylari.map((a) => ({
    id: a.place_id,
    ad: aksamAdi(a),
    foto: a.kaynak === 'liste' ? bilinen.foto(a.place_id) : null,
    alt: [a.ilKategori ? kategoriAdi(a.ilKategori) : kategoriEtiketi(a.tip), a.mesafeM !== null ? mesafeMetni(Math.round(a.mesafeM / 10) * 10) : null].filter(Boolean).join(' · '),
  }));
  const haritayiAc = () => {
    // ⋯ "Sırayı düzenle" gün görünümünün içinden seçilirse görünüm gün görünümü olarak kalır (#667 KK3 kuralı sürer).
    if (!harita) gundenAcikYap(false);
    setHaritaGezidenAcildi(false);
    setGorunum('harita');
  };
  const sirayiDuzenle = () => {
    haritayiAc();
    setPanel('tam');
  };
  const haritaKapat = useCallback(() => {
    gundenAcikYap(false);
    setGoogleSecim(null);
    setGoogleHata(null);
    setKartDurakId(null);
    setAcikBacak(null);
    setPanel('katli');
    setGorunum('liste');
    if (haritaGezidenAcildi) {
      setHaritaGezidenAcildi(false);
      geziyeGit(seyahat.id);
    }
  }, [haritaGezidenAcildi, seyahat.id, gundenAcikYap]);
  // Android geri tuşu haritadan listeye döner.
  useEffect(() => {
    if (!harita) return;
    const abonelik = BackHandler.addEventListener('hardwareBackPress', () => {
      haritaKapat();
      return true;
    });
    return () => abonelik.remove();
  }, [harita, haritaKapat]);

  // #667 KK3: Plan sekmesi genel bakışla açılır — sekmeden çıkınca ve açık sekmeye yeniden basınca gün detayı kapanır. Gezi
  // sayfasının gün kartından (`gun` + `n`) gelince istek deseni detayı yeniden açar.
  // #672 (inceleme 2): detayın "+ Durak ekle"si Yer ekle'ye gidince dönüşte aynı gün açık kalır (`yerEkleyeGidildi`); arada
  // başka bir sekmeye geçilirse genel bakışa dönülür. Kararlar `gunDetayiOlayKarari`'nda (testli).
  const olayaGore = useCallback((olay: GunDetayiOlayi) => {
    const karar = gunDetayiOlayKarari(olay, yerEkleyeGidildi.current);
    yerEkleyeGidildi.current = karar.bayrak;
    if (!karar.kapat) return;
    setGunDetayi(false);
    if (gundenAcildi.current) {
      gundenAcikYap(false);
      setKartDurakId(null);
      setAcikBacak(null);
      setPanel('katli');
      setGorunum('liste');
      // #1106 KK3: Gezi'den açılan düzenleme görünümü kapanınca "‹ Gezi" bayrağı da sıfırlanır. Savunma amaçlı: bugün haritayı
      // açan her yol (`haritayiAc`, istek deseni) bayrağı zaten yeniden yazıyor; yeni bir giriş eklenirse eski bayrak sızmasın.
      setHaritaGezidenAcildi(false);
    }
  }, [gundenAcikYap]);
  // #674 KK8: Plan'a sekme değişmeden (yığındaki bir sayfadan, ör. "Haritadan seç") dönülünce bayrak iner; detay açık kalır.
  useFocusEffect(
    useCallback(() => {
      olayaGore({ tur: 'odak' });
      return () => olayaGore({ tur: 'cikis' });
    }, [olayaGore]),
  );
  const sekmeGezinme = useNavigation();
  useEffect(() => {
    // tabPress gezinmeden önce gelir: isFocused() basılmadan önceki durumu gösterir.
    const basma = sekmeGezinme.addListener('tabPress' as never, () => olayaGore({ tur: 'sekmeBasildi', planOdakta: sekmeGezinme.isFocused() }));
    const durumu = sekmeGezinme.addListener('state' as never, () => {
      const durum = sekmeGezinme.getState();
      olayaGore({ tur: 'sekme', odakli: durum?.routes[durum.index]?.name });
    });
    return () => {
      basma();
      durumu();
    };
  }, [sekmeGezinme, olayaGore]);

  // #667 KK4: Android geri tuşu gün detayından genel bakışa döner.
  useEffect(() => {
    if (harita || !gunDetayi) return;
    const abonelik = BackHandler.addEventListener('hardwareBackPress', () => {
      setGunDetayi(false);
      return true;
    });
    return () => abonelik.remove();
  }, [harita, gunDetayi]);

  // #534 KK7: "+ Bu güne yer ekle" ve "Akşam için yakında · Tümü ›" Yer ekle'yi o gün seçili açar (#532 KK4).
  const yerEkleAc = () => {
    if (gun && gunDetayi) yerEkleyeGidildi.current = true;
    if (gun) router.navigate({ pathname: '/seyahat/[id]/(sekmeler)/kesfet', params: { id: seyahat.id, gun: String(gun.index), n: String(Date.now()) } });
  };
  const listemAc = () => router.navigate({ pathname: '/seyahat/[id]/listem', params: { id: seyahat.id } });
  const etkinDurak = planSatir.filter((r) => r.numara !== null).length;

  // ---------------------------------------------------------------- #667 Plan v13: genel bakış (KK3) ve gün detayı (KK4)
  const uyeListesi = useMemo(() => uyeler.data ?? [], [uyeler.data]);
  const yuzV13 = (u: (typeof uyeListesi)[number], sira: number): YuzV13 => ({ id: u.user_id, ad: u.display_name, url: u.photo_url ?? null, ...yuzRengiV13(sira) });
  const siraliGunler = useMemo(() => [...gunler].sort((a, b) => a.index - b.index), [gunler]);
  // KK3: her günün rotası kendi renginde (kuş uçuşu, Google'a istek yok); lejant yalnız durağı olan günler.
  const genelHarita = useMemo(() => genelHaritaVerisi({ gunler, duraklar, mekanlar }), [gunler, duraklar, mekanlar]);
  // #1254: gün kartları (ve "Planın hazır" çubukları) gün ekranının üst satırıyla aynı hesaptan: her günün programı, aynı
  // bacaklar ve aynı açılış saatleri (`gunSaatleri`). Aynı gün iki ekranda iki ayrı saat göstermez. Bacaklar rota önbelleğindeki
  // bütün günlerden (`kartYuruyus`; yalnız seçili gün değil): gerçek yolu görülmüş gün başka güne geçince tahmine dönmez; yolu
  // henüz olmayan gün "~" önekli tahmin gösterir.
  const kartSureleri = useMemo(
    () => gunKartSureleri({ seyahat, gunler, duraklar, mekanlar, yuruyus: verisi.kartYuruyus, an, gunUclari: verisi.gunUclari, saatler: gunSaatleri }),
    [seyahat, gunler, duraklar, mekanlar, verisi.kartYuruyus, verisi.gunUclari, an, gunSaatleri],
  );
  // #1254 (öz-inceleme 2): davetiye kartı sunucuya yazılır; açılış saatleri oturum önbelleğine (üyeden üyeye farklı) bağlı
  // olmasın diye saatsiz hesaplanır (eskisi gibi kararlı). Aynı program hesabı, aynı bacaklar.
  const davetiyeSureleri = useMemo(
    () => gunKartSureleri({ seyahat, gunler, duraklar, mekanlar, yuruyus: verisi.kartYuruyus, an, gunUclari: verisi.gunUclari }).plan,
    [seyahat, gunler, duraklar, mekanlar, verisi.kartYuruyus, verisi.gunUclari, an],
  );
  const genelKartlar = siraliGunler.map((g) => {
    const o = gunKartiOzeti(g, kartSureleri.canli.get(g.id), gundekiDurakSayisi(duraklar, mekanlar, g.id));
    return { id: g.id, renk: gunRengi(g.index), baslik: gunBasligiV13(g), alt: o.bos ? '' : o.hepsiAtlandi ? t('plan.hepsiAtlandi') : gunKartiAlt(o), oran: o.oran, bos: o.bos };
  });
  const gunDetayiniAc = (gunId: string) => {
    setSeciliGunId(gunId);
    setGunDetayi(true);
  };
  // #1060 KK1 · KK3 · KK4: Plan'da güne dokunmak doğrudan düzenlenebilir günü açar (gün haritası + sürüklenir sıra listesi, yarı
  // açık panel); ara gün detayı yok, geri tek adımda Plan'a döner (`haritaKapat`). Gezi süren günün (bugün) davranışı değişmez.
  const gunuAc = (gunId: string) => {
    const g = gunler.find((x) => x.id === gunId);
    if (!g || g.index === bugunIndex) return gunDetayiniAc(gunId);
    setSeciliGunId(gunId);
    setGunDetayi(false);
    setGunHapiMekanId(null);
    setKartDurakId(null);
    setAcikBacak(null);
    haritayiAc();
    setPanel('yari');
    // Açılışta ilk durağın kartı açılmaz (kart açıkken liste gizlenir); #140 KK8 odak kartı yalnız haritaya doğrudan açılışta.
    gundenAcikYap(true);
  };
  // KK3: "+ Doldur" Yer ekle'yi o gün seçili açar (#534 KK7 ile aynı bağlam).
  const doldur = (gunId: string) => {
    const g = gunler.find((x) => x.id === gunId);
    if (g) router.navigate({ pathname: '/seyahat/[id]/(sekmeler)/kesfet', params: { id: seyahat.id, gun: String(g.index), n: String(Date.now()) } });
  };

  // KK5: bugünün gün detayında durağa dokununca Gezi sayfasındaki durak çekmecesi (#580): Gezdim · Yol tarifi · Atla · Yarına
  // taşı · Çıkar (5 sn Geri al). Diğer günlerde dokunuş eskisi gibi mekan panelini açar.
  const [cekmeceDurakId, setCekmeceDurakId] = useState<string | null>(null);
  const [cekmeceAcik, setCekmeceAcik] = useState(false);
  const cekmeceKart = cekmeceDurakId ? (kartlar.find((k) => k.durakId === cekmeceDurakId) ?? null) : null;
  const cekmeceMekan = cekmeceKart ? mekanIle.get(cekmeceKart.mekanId) : undefined;
  const cekmeceAd = cekmeceMekan ? adGoster(cekmeceMekan) : '…';
  const cekmeceSimdi = !!cekmeceKart && cekmeceKart.durakId === siradaki?.durak.id;
  const yarin = yarinHedefi(gunler, gun);
  const cekmeceyiKapat = () => setCekmeceAcik(false);
  const cekmeceDuragi = () => (cekmeceKart ? gunDurak.find((d) => d.id === cekmeceKart.durakId) : undefined);
  const cekmeceGezdim = () => {
    if (!cekmeceKart) return;
    cekmeceyiKapat();
    guvenli(() => durakGuncelle.mutateAsync({ ...gezdimEylemi(cekmeceKart, { an: new Date(), benId: session?.user.id ?? null }).yazim, iyimser: true }));
  };
  const cekmeceAtla = () => {
    if (!cekmeceKart) return;
    cekmeceyiKapat();
    guvenli(() => durakGuncelle.mutateAsync({ id: cekmeceKart.durakId, skipped: true }));
  };
  // #580 KK3: hedef günün sonuna (Gezi sayfasındaki gibi; sıra anahtarı günün sonu).
  const cekmeceYarina = () => {
    const d = cekmeceDuragi();
    const m = cekmeceMekan;
    if (!yarin || !d || !m) return;
    cekmeceyiKapat();
    guvenli(() => ata.mutateAsync({ mekan: m, gunId: yarin.id, mevcut: d, gunDuraklari: duraklar.filter((x) => x.day_id === yarin.id) }));
  };
  const cekmeceCikar = () => {
    if (!cekmeceKart) return;
    cekmeceyiKapat();
    // #1597 öz-inceleme 1: aynı anda iki bant yok (Gezi sayfasındaki `cikar` gibi).
    setGoogleEklendi(null);
    geriAlinabilir.cikar(cekmeceKart.durakId, cekmeceAd);
  };
  const cekmeceYolTarifi = () => {
    const d = cekmeceDuragi();
    if (d) yolTarifi(d, cekmeceKart?.gelis?.mod);
  };

  // KK4: satırlar — gün renginde numara, bacakta araçla eki, sağda ekleyenin yüzü; Çıkar'ın Geri al bandı açıkken durak gizli.
  const detaySatirlari: PlanSatirGorunumu[] = satirGorunumleri
    .filter((r) => r.id !== gizliDurak)
    .map((r) => {
      const ps = planSatir.find((x) => x.durak.id === r.id);
      const ekleyen = ekleyenYuzu(ps?.mekan.added_by ?? null, uyeListesi);
      return {
        ...r,
        numaraRengi: gunRengi(gun?.index ?? 1),
        gelis: ps?.gelis ? { metin: bacakMetniV13({ dk: yuruyusDk(ps.gelis), m: ps.gelis.m, araba: ps.gelis.mod === 'taksi', kestirim: ps.gelis.kestirim }), araba: ps.gelis.mod === 'taksi' } : null,
        yuz: ekleyen
          ? {
              ...yuzV13(ekleyen.uye, ekleyen.sira),
              etiket: ekleyen.uye.user_id === session?.user.id ? t('planV13.sen') : t('planV13.ekledi', { ad: ekleyen.uye.display_name }),
            }
          : null,
      };
    });
  // KK4: numaralı gün haritası — günün atlanmamış durakları gün renginde, çizgiler önbellekteki rota ya da kuş uçuşu.
  const detayPinleri = planSatir.flatMap((r) => {
    const k = r.numara !== null && r.durak.id !== gizliDurak ? konumu(r.mekan) : null;
    return k ? [gunDuragiPini({ id: `gd:${r.durak.id}`, konum: k, gunNo: gun?.index ?? 1, sira: r.numara, tamam: !!prog?.bugun && r.durum === 'gecildi' })] : [];
  });
  const detayOzeti =
    planSatir.length === 0
      ? t('plan.bosGun')
      : gunDetayOzeti({
          durak: durakOzeti(planSatir),
          aralik:
            prog && etkinDurak > 0
              ? bitisBekleniyor
                ? t('plan.saatAraligiHesaplaniyor', { bas: dakikaSaat(prog.canli.baslangicDk) })
                : t('plan.saatAraligi', { bas: dakikaSaat(prog.canli.baslangicDk), bit: dakikaSaat(prog.canli.bitisDk) })
              : null,
          metre: planSatir.reduce((t0, r) => t0 + (r.gelis?.m ?? 0), 0),
        });

  // ---------------------------------------------------------------- #667 KK1: "Planın hazır" tam ekranı
  // #689 KK3: üye listesi (davet satırı) ve kapak kararı (şehir kapakları listesi; kapak yoksa yer tutucu) gelince açılır; en çok
  // ~1 sn beklenir, sonra mevcut halle. Böylece kart açılışta boy değiştirmez, kapak yer tutucudan fotoğrafa atlamaz.
  const hazirVerisi = !uyeler.isPending && !sehirKapaklari.isPending;
  const hazirAcik = useAcilisBekle(planHazirAcik && gunler.length > 0, hazirVerisi);
  // #1267 KK5: ekrandaki çubuklar Plan gün kartıyla aynı kaynaktan (`kartSureleri`); sunucuya yazılan davetiye saatsiz kalır.
  const { cubuklar: hazirGunleri, davetiye: davetiyeGunleri } = planHazirCubuklari({
    gunler,
    ekran: kartSureleri.canli,
    davetiye: davetiyeSureleri,
    toplamDurak: (gunId) => gundekiDurakSayisi(duraklar, mekanlar, gunId),
  });
  // KK2: linki açan kişide (web davet sayfası, önizleme görseli) aynı kart: çubukların sayıları sunucuya (yalnız değişince).
  useDavetiyeKartiniYaz(seyahat.id, davetiyeGunleri, !verisi.matrisYukleniyor && !verisi.rotaYukleniyor);
  // Davet eden: oturumdaki üye (yüz rengi üye sırasından, genel bakıştaki yüzlerle aynı); adı yoksa satır yok.
  const benSira = uyeListesi.findIndex((u) => u.user_id === session?.user.id);
  const ben = benSira >= 0 ? uyeListesi[benSira] : undefined;
  // #1447 KK4: kartta yalnız ilk ad (#530, kanvas `Plan_v13_Hazir` "Ece seni İzmir'e çağırıyor"); avatar harfi tam addan.
  const benIlkAd = ilkAd(ben?.display_name);
  const davetEden = ben?.display_name && benIlkAd ? { ad: ben.display_name, url: ben.photo_url ?? null, ...yuzRengiV13(benSira), metin: cagiriyorMetni(benIlkAd, seyahat.city_label) } : null;
  // Ekran göründü (Modal `onShow`; iOS'ta kayma animasyonu bitti): paylaşım ancak bundan sonra açılır.
  const [hazirGorundu, setHazirGorundu] = useState(false);
  // #689 KK2: ekran kapalıyken "göründü" sayılmaz (kapanış hareketinde gelen geç `onShow` dahil): bağlantı gelince paylaşım
  // yalnız ekran hâlâ açıksa açılır.
  if (!hazirAcik && hazirGorundu) setHazirGorundu(false);
  // X ve "Plana geç" (Android geri dahil): Plan genel bakış.
  const genelBakisaGec = () => {
    // #689 KK2: parametreler her durumda temizlenir (çevrimdışıyken paylaşım effect'i temizlemeden dönüyordu): sekme yeniden
    // kurulunca ekran ve paylaşım tekrar açılmaz. Bağlantı gelince paylaşım yalnız ekran hâlâ açıksa açılır (`hazirGorundu`).
    if (planKuruldu || davetAc) router.setParams({ davet: undefined, planKuruldu: undefined });
    setPlanHazirAcik(false);
    setHazirGorundu(false);
    setGunDetayi(false);
    setGorunum('liste');
    // #1122 KK3: "‹ Gezi" bayrağı da sıfırlanır (#1106 KK3 ile tutarlı). Savunma amaçlı: haritayı açan her yol bayrağı zaten yeniden yazıyor.
    setHaritaGezidenAcildi(false);
  };
  // #574: gezi oluşturulurken "+" (link) seçildiyse paylaşım bir kez açılır; çevrimdışıyken açılmaz, bağlantı gelince açılır.
  // Ardından `planKuruldu` ve `davet` parametreleri temizlenir: sekme yeniden kurulunca ekran ve paylaşım tekrar açılmaz.
  const hazirDavetAcildi = useRef(false);
  useEffect(() => {
    if (!hazirGorundu) return;
    if (davetAc) {
      if (cevrimdisi || hazirDavetAcildi.current) return;
      hazirDavetAcildi.current = true;
      void davet.paylas();
    }
    if (planKuruldu) router.setParams({ davet: undefined, planKuruldu: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hazirGorundu, davetAc, cevrimdisi, planKuruldu]);

  const listeGorunumu = harita ? null : gunDetayi && gun ? (
    <PlanGunDetayi
      baslik={gunBasligiV13(gun)}
      onGeri={() => setGunDetayi(false)}
      // #905 KK1: "Düzenle" gün menüsünü açar (boş günde de: yanlışlıkla eklenen gün kaldırılabilsin). Tek günlük gezide
      // menüde yapılabilecek bir şey yok (iki satır da pasif): "Düzenle" gizli.
      onDuzenle={tekGun ? null : () => setMenuGun(gun)}
      harita={
        <PlanHaritasi
          boy={GUN_HARITA_BOY}
          merkez={detayPinleri[0]?.konum ?? haritaAcilis.merkez}
          pinler={detayPinleri}
          cizgiler={gunHaritasiCizgileri(rotaCizgileri)}
          noktalar={detayPinleri.map((x) => x.konum)}
          onPress={haritayiAc}
        />
      }
      ozet={detayOzeti}
      // #534 KK4 → #667: otel varsa "Otel: ad" ve çıkış saati (dokununca başlangıç saati); yoksa "Otel ekle".
      otel={otelSatirlari.baslangic ? { baslik: t('planV13.otel', { ad: otelAdi(otelSatirlari.baslangic) ?? t('otel.adsiz') }), saat: baslangicSaati, onPress: () => setBaslangicMenu(true) } : { baslik: t('plan.otelEkle'), saat: null, onPress: otelAc }}
      bugun={!!prog?.bugun}
      satirlar={detaySatirlari}
      onDurak={(mekanId) => {
        const d = prog?.bugun ? durakIle.get(mekanId) : undefined;
        if (d && d.day_id === gun.id) {
          setCekmeceDurakId(d.id);
          setCekmeceAcik(true);
        } else setSeciliMekanId(mekanId);
      }}
      onDurakUzunBas={uzunBas}
      onBaskaGuneTasi={(durakId) => setGunSecDurak(gunDurak.find((d) => d.id === durakId) ?? null)}
      bosGun={
        planSatir.length === 0
          ? { baslik: t('plan.bosGunBaslik', { gun: gun.date ? GUNLER[haftaGunu(gun.date)] : t('geziSayfasi.gunNo', { n: gun.index }) }), metin: bosGunAciklamasi(atanmamisSayisi) }
          : null
      }
      // KK4: "Akşam için yakında" yalnız bugünün gün detayında.
      aksam={prog?.bugun && aksamSatirlari.length > 0 ? { yerler: aksamSatirlari, eklenenler: aksamEklenenler, onEkle: aksamEkle, pasif: cevrimdisi, onTumu: yerEkleAc } : null}
      onDurakEkle={yerEkleAc}
      uyari={gunDetayiUyarisi}
      // #242 KK4 (kanvas 23d-C): reddedilmiş izin uyarısı ve "Ayarları aç". #746 (23d-D): sorulmadıysa "Konuma izin ver".
      konumIzni={bugun && (izin === 'reddedildi' || izin === 'sorulmadi') ? { izin, onAyarlar: konumAyarlari, onIzinVer: konumIste } : null}
    />
  ) : (
    <PlanGenel
      yuzler={uyeListesi.map(yuzV13)}
      onYuzler={() => setGrupAcik(true)}
      onDaha={() => setListeMenuAcik(true)}
      harita={
        <PlanHaritasi
          boy={GENEL_HARITA_BOY}
          merkez={genelHarita.noktalar[0] ?? haritaAcilis.merkez}
          zoom={haritaAcilis.zoom}
          pinler={genelHarita.pinler}
          cizgiler={genelHarita.cizgiler}
          noktalar={genelHarita.noktalar}
          onPress={haritayiAc}
          lejant={genelHarita.lejant.map((l) => ({ id: l.gunId, renk: l.renk, etiket: l.etiket }))}
        />
      }
      gunsuz={atanmamisSayisi}
      onYerlestir={listemAc}
      kartlar={genelKartlar}
      kaydirma={genelKaydirmaDeposu}
      onKart={gunuAc}
      onDoldur={doldur}
      // #1234 KK6: genel bakış güne bağlı değil; sıra bandı yalnız kendi gününde görünür.
      uyari={eylemHata}
    />
  );

  return (
    <>
      {listeGorunumu ?? (
      <HaritaEkrani
        // #140 (kanvas 10) / #141 KK1: sol üstte "‹ {seyahat adı}" hapı. #182: harita Plan listesinden açılır; geri → liste.
        // #310 (kanvas `Harita_GeziGunu`): Gezi sayfasından açılınca geri hapı "‹ Gezi" (geri de oraya döner).
        baslik={t(haritaGezidenAcildi ? 'seyahatMenusu.gezi' : 'plan.baslik')}
        geri={haritaKapat}
        sagUst={
          <View style={s.sagUst}>
            {panel === 'tam' && !seciliMekan ? (
              // Tam ekranda sağ üstte beyaz harita düğmesi.
              <Pressable accessibilityRole="button" accessibilityLabel={t('program.haritadaGor')} onPress={() => setPanel('katli')} style={[s.haritaDugme, s.golge]}>
                <Ikon ad="harita" boyut={20} renk={renk.ana} kalinlik={2.2} />
              </Pressable>
            ) : null}
            {sagUst}
          </View>
        }
        altMenuVar
        onUstYukseklik={setUstYukseklik}
        altSerbest={
          panel !== 'tam' && !seciliMekan && !googleSecim ? (
            <>
              {panel === 'katli' && bittiMi && puanlanmamis.length > 0 ? (
                <View style={s.puanlaSatir} pointerEvents="box-none">
                  {/* #312 KK3: hap 30 pt görünür, dokunma alanı 44 pt (pay, satırın dolgusunun içinde). */}
                  <Pressable testID="ilkini-puanla" accessibilityRole="button" onPress={() => setPuanDurakId(puanlanmamis[0].durak.id)} hitSlop={PUANLA_HAP_PAYI} style={[s.puanlaHap, s.golge]}>
                    <Text style={s.puanlaHapMetin}>{t('program.ilkiniPuanla')}</Text>
                  </Pressable>
                </View>
              ) : null}
              {/* #310 KK4: kart kapalıyken "Konumum" alt sayfanın üstünde, sağda. */}
              {konumumDugmesi && !geziKartiAcik ? (
                <View style={s.konumumSatir} pointerEvents="box-none">
                  <KonumumDugmesi {...konumumDugmesi} />
                </View>
              ) : null}
            </>
          ) : null
        }
        altSayfa={{ hal: panel, onHal: setPanel, ust: ustSerit, govde, yariOran: PLAN_YARI_ORAN, govdeYalnizUstten: true }}
        ustEk={
          <View>
            {/* #871 (kanvas `Harita_GeziGunu`): gezi modunda gün kartları yok; gün değiştirmek için "‹ Gezi" ile dönülür. */}
            {geziModu ? null : (
              <GunKartlari
                gunler={gunler}
                duraklar={duraklar}
                seciliId={gun?.id}
                bugunIndex={bugunIndex}
                onSec={(id) => {
                  setGunHapiMekanId(null);
                  setGoogleSecim(null);
                  setGoogleHata(null);
                  setKartDurakId(null);
                  setAcikBacak(null);
                  setSeciliGunId(id);
                }}
                // #1005 KK-ek2 (#570 KK4): tek günlük gezide gün çipine uzun basma menü açmaz.
                onUzunBas={tekGun ? undefined : setMenuGun}
                onEkle={gunEkleGeriAlinir}
                ekleniyor={gunEkle.isPending}
              />
            )}
            {geriBandi}
          </View>
        }
        hata={
          googleHata ? (
            <View style={s.googleHataKutu} accessibilityRole="alert" accessibilityLiveRegion="polite">
              <Text style={s.googleHataMetin}>{googleHata}</Text>
            </View>
          ) : undefined
        }
        altSayfaGizli={!!seciliMekan || !!googleSecim || (geziModu ? geziKartiAcik : !!acikKart)}
        ustKatman={
          <>
            {googleSecim && !googleSecim.panel && !seciliMekan ? (
              // #1565 KK2: Google yerinin küçük kartı (Yer ekle'deki #909 kartı); alt sayfanın yerinde, gezi / durak kartının önünde.
              <View style={[s.googleKart, s.golge]} testID="plan-google-kart">
                <GoogleYerKarti
                  key={googleSecim.id}
                  placeId={googleSecim.id}
                  dokunus={googleSecim.dokunus}
                  tz={seyahat.tz}
                  otel={otel ?? null}
                  listede={mekanlar.some((m) => m.place_id === googleSecim.id)}
                  mesgul={guneEkleKanca.isPending}
                  ekleEtiketi={(ad) => (googleGunEtiketi ? t('program.googleYerEkleEtiketi', { ad, eylem: googleGunEtiketi }) : null)}
                  onEkle={googleEkle}
                  onAyrinti={() => setGoogleSecim((g) => (g ? { ...g, panel: true } : g))}
                  onKapat={googleKapat}
                  onHata={googleHataYaz}
                  onYukseklik={(h) => setGoogleKartOlcu({ id: googleSecim.id, h })}
                />
              </View>
            ) : geziKartiGorunur && siradakiKart ? (
              <GeziKarti
                kart={siradakiKart}
                kartlar={geziKartlari}
                konum={konum}
                kalanYolM={kalanYolM}
                konumum={konumumDugmesi}
                onLayout={(e) => setGeziKartiH(Math.round(e.nativeEvent.layout.height))}
                onKartLayout={(e) => setGeziKartH(Math.round(e.nativeEvent.layout.height))}
                onRehber={() => paneliAc(siradakiKart.mekanId)}
                onYolTarifi={() => {
                  const d = kartDuragi(siradakiKart);
                  const satir = satirlar.find((x) => x.durak.id === siradakiKart.durakId);
                  if (d) yolTarifi(d, satir?.yuruyus?.mod);
                }}
                onMenu={() => {
                  const d = kartDuragi(siradakiKart);
                  if (d) setMenuDurak(d);
                }}
                onKapat={kartKapat}
              />
            ) : !geziModu && acikKart && gun ? (
              <DurakKartlari
                kartlar={kartlar}
                seciliDurakId={acikKart.durakId}
                gezi={!!prog?.bugun}
                tz={seyahat.tz}
                konum={konum}
                gunRenk={gunRengi(gun.index)}
                onSec={kartAc}
                onRehber={(k) => paneliAc(k.mekanId)}
                onYolTarifi={(k) => {
                  const d = kartDuragi(k);
                  const satir = satirlar.find((x) => x.durak.id === k.durakId);
                  if (d) yolTarifi(d, satir?.yuruyus?.mod);
                }}
                onMenu={(k) => {
                  const d = kartDuragi(k);
                  if (d) setMenuDurak(d);
                }}
                onKapat={kartKapat}
              />
            ) : null}
            {/* #873 KK2: mekan paneli açıkken (kart açık olsun olmasın) Konumum panelin üstünde kalır. */}
            {/* #1597 Ürün (a): Google yerinin Ayrıntı paneli de mekan paneli gibi. */}
            {konumumDugmesi && (seciliMekan || googleSecim?.panel) ? <PanelUstuKonumum konumum={konumumDugmesi} gizli={mekanPanelHali !== 'yari'} onAlt={setPanelUstuAlt} /> : null}
            {/* #1597 Ürün (a): Google yerinin küçük kartı açıkken Konumum kartın 12 üstünde, sağdan 16 (#873 KK2 gibi). */}
            {konumumDugmesi && googleSecim && !googleSecim.panel && !seciliMekan && googleKartH > 0 ? (
              <View testID="google-kart-ustu-konumum" style={[s.googleKonumum, { bottom: googleKartH + KONUMUM_PANEL_ARASI }]} pointerEvents="box-none">
                <KonumumDugmesi {...konumumDugmesi} />
              </View>
            ) : null}
            {mekanPaneli}
          </>
        }
        harita={{
          merkez: haritaAcilis.merkez,
          zoom: haritaAcilis.zoom,
          // #907: katmanlar — gün durakları (diğer günler soluk), otel ve konum tek pin katmanında; seçili günün çizgisi;
          // gezi gününde konumdan sıradaki durağa çizgi.
          katmanlar: [
            { ad: 'program', pinler },
            { ad: 'gunCizgisi', cizgiler: rotaCizgileri },
            { ad: 'konumCizgisi', cizgiler: siradakiKatmani },
          ],
          sigdir: konumSigdir ?? sigdirma,
          // #310 KK5: gezi gününde ara sokak adları açık.
          // #1565 KK1: plan gününde de Google yerleri açık (`plan`).
          stil: geziModu ? 'gezi' : 'plan',
          // #1565 KK2: Google yerine dokununca küçük yer kartı (yer listemizdeyse o mekanın paneli).
          onYerBas: googleYerBas,
          // #55 §A6: başlık alanına düşen rota hapları gizlenir.
          ustBosluk: ustYukseklik,
          // #871: gezi kartı açıkken harita dolgusu kart kadar (Google logosu kartın altında kalmaz); değilse kabuk hesaplar.
          // #1565 KK2: Google yerinin kartı açıkken dolgu kart kadar (dokunulan yer kartın altında kalmaz).
          altBosluk: googleSecim && !googleSecim.panel && googleKartH > 0 ? googleKartH : geziKartiGorunur ? geziKartiAltBoslugu(geziKartH) : undefined,
          // #55 §C10: pine uzun bas → menü.
          onPinUzunBas: (pinId) => {
            if (pinId.startsWith('m:')) uzunBas(pinId.slice(2));
          },
          daireler: otel ? [{ id: 'yurume', merkez: otel, yaricapM: YURUME_YARICAPI_M, renk: renk.metin }] : [],
          // KK6: pine dokununca harita kaymaz (Harita bileşeni), panel pin paneline döner.
          onPinBas: (pinId) => {
            setGoogleSecim(null);
            setGoogleHata(null);
            // #101 KK2: bacak hapına dokunma → seçici hapın üstünde (geçilen bacakta hap yok → açılmaz).
            if (pinId.startsWith('bacak:')) {
              const cift = gun ? hapCifti(pinId, gun.id) : null;
              if (cift) bacakAc(cift.from, cift.to, 'harita');
              return;
            }
            // #91 KK3: başka pine dokununca hap kapanır (aynı noktaya ikinci dokunuş aşağıda "Güne git").
            if (!pinId.startsWith('m:') || pinId.slice(2) !== gunHapiMekanId) setGunHapiMekanId(null);
            // #56: ev pinine dokununca günün oteli alt sayfası.
            if (pinId.startsWith('otel:')) return otelAc();
            if (!pinId.startsWith('m:')) return;
            const mekanId = pinId.slice(2);
            const m = mekanIle.get(mekanId);
            if (!m) return;
            // #53 §6: gün seçiliyken atanmamış pine dokunmak doğrudan o günün sonuna ekler; seçili günün durağı → pin paneli;
            // #91 B: diğer günün noktası → gün hapı; hap açıkken aynı noktaya (ya da hapa) dokunmak → "Güne git".
            const karar = pinDokunusu({ durak: durakIle.get(mekanId), seciliGunId: gun?.id, gunSecili: !!gun, hapAcikMekanId: gunHapiMekanId, mekanId });
            // #140 KK4: atanmamış mekan Program haritasında yok; gelirse (eski önbellek) panel açılır.
            if (karar.tur === 'hizliEkle') setSeciliMekanId(mekanId);
            else if (karar.tur === 'kart') {
              // #99 KK5: seçili günün durağı → önce kart; Detay ile panel.
              const d = durakIle.get(mekanId);
              if (!d) return;
              // #310: gezi gününde kart hep sıradaki durak — sıradakine dokununca kart açılır; diğer duraklar (gezilen, sonraki)
              // Gezi sayfasındaki durak çekmecesini (#580: Gezdim · Yol tarifi · Atla · Yarına taşı · Çıkar) açar.
              if (geziModu && d.id !== siradakiKart?.durakId) {
                setCekmeceDurakId(d.id);
                setCekmeceAcik(true);
              } else kartAc(d.id);
            } else if (karar.tur === 'guneGit') guneGit(karar.gunId, mekanId);
            else if (karar.tur === 'hapAc') {
              setSeciliMekanId(null);
              setGunHapiMekanId(mekanId);
            } else {
              setSeciliMekanId(mekanId);
            }
          },
          // Haritaya dokununca pin paneli ve "güne eklendi" kartı kapanır.
          onHaritaBas: () => {
            setSeciliMekanId(null);
            setGoogleSecim(null);
            setGoogleHata(null);
            setKartDurakId(null);
            setAcikBacak(null);
            setGunHapiMekanId(null);
          },
          hap: gunHapi,
          // #101 KK2: seçili hap 2,5 px çerçeve (`seciliId`), seçici hapın üstünde React görünümü.
          seciliId: seciciCizgisi ? hapPinId(seciciCizgisi.id) : null,
          secici:
            acikBacak && seciciKonum
              ? { konum: seciciKonum, genislik: SECICI_GENISLIK, icerik: <BacakSecici baslik={seciciBasligi(bacakAdi(acikBacak.from.key), bacakAdi(acikBacak.to.key))} secenekler={acikSecenekler} onSec={bacakSec} /> }
              : null,
          odak,
          onBolgeDegisti: (b) => {
            sonZoom.current = b.zoom;
          },
          // #873 KK1: kullanıcı haritayı kendisi kaydırınca bekleyen Konumum isteği düşer (kamera sonradan kaymaz).
          onKaydir: () => setKonumumIstek(null),
        }}
      />
      )}
      {/* #182: listede mekan paneli ekranın üstünde (haritada `ustKatman` içinde). */}
      {!harita && mekanPaneli ? <View style={StyleSheet.absoluteFill}>{mekanPaneli}</View> : null}
      <SecimMenusu acik={!!menuDurak} baslik={menuDurak ? adi(menuDurak.id) : undefined} secenekler={menuSecenekleri} onKapat={() => setMenuDurak(null)} />
      <SecimMenusu
        acik={!!uzunBasilan}
        baslik={uzunBasilan ? (bilinen.icerikAdi(uzunBasilan.place_id) ?? yerler.data?.[uzunBasilan.place_id]?.ad ?? undefined) : undefined}
        secenekler={uzunBasMenusu}
        onKapat={() => setUzunBasilan(null)}
      />
      <SecimMenusu acik={!!gunSecDurak} baslik={t('mekan.gunSecBaslik')} secenekler={gunSecenekleri} onKapat={() => setGunSecDurak(null)} />
      <SecimMenusu
        acik={listeMenuAcik}
        gorunus="v7p"
        // #667: ⋯ genel bakışta da açılır; başlık hangi günün ayarı olduğunu söyler ("1. gün · Per 7 Ocak").
        baslik={gun ? gunBasligiV13(gun) : undefined}
        secenekler={
          gun
            ? [
                // #534 KK1: ⋯ → Sırayı düzenle ve gün ayarları.
                { etiket: t('plan.sirayiDuzenle'), onPress: sirayiDuzenle },
                { etiket: t('plan.gunEkle'), onPress: gunEkleGeriAlinir },
                { etiket: t('program.kisaRota'), onPress: enKisaRotayaDiz, pasif: !gun.order_manual },
                { etiket: t('program.liste.baslangic'), onPress: () => setBaslangicMenu(true) },
                { etiket: t('gunOteli.menu'), onPress: otelAc },
                // #554 KK4: en altta çizgiyle ayrık, kırmızı satır → #905 KK1: gün menüsü. #1005 KK1: adı "Günü kaldır" (açtığı
                // sayfadaki eylemle aynı fiil). #570 KK4: tek günlük gezide pasif, ipucu "Tek gün kaldırılamaz.".
                { etiket: t('gunler.gunuKaldir'), onPress: () => menudenGunMenusu(gun), tehlike: true, ayrac: true, pasif: tekGun, ipucu: tekGun ? t('gunler.sonGun') : undefined },
              ]
            : []
        }
        onKapat={() => setListeMenuAcik(false)}
        onKapandi={gunMenusuAcici.kapandi}
      />
      <GunMenusuSayfasi
        acik={!!menuGun}
        baslik={menuGun ? gunMenusuBasligi(menuGun) : ''}
        renkNokta={gunRengi(menuGun?.index ?? 1)}
        durakSayisi={menuDurakSayisi}
        aciklama={gunMenusuAciklamasi(menuDurakSayisi, gunler.length)}
        tasiPasif={menuDurakSayisi === 0 || tekGun}
        kaldirPasif={tekGun}
        onTasi={() => menuGun && duraklariTasi(menuGun)}
        onKaldir={() => menuGun && gunuKaldir(menuGun)}
        onKapat={() => setMenuGun(null)}
        onKapandi={tasiAcici.kapandi}
      />
      <SecimMenusu acik={!!tasinacakGun} gorunus="v7p" baslik={t('gunMenusu.hedefGun')} secenekler={tasiSecenekleri} onKapat={() => setTasinacakGun(null)} />
      {/* #140: başlangıç saati — 15 dk adımla (kalış süresi gibi); saatler yuvarlanmadan yeniden akar. */}
      <SecimMenusu
        acik={baslangicMenu}
        baslik={`${t('program.liste.baslangic')} · ${baslangicSaati}`}
        secenekler={[-30, -15, 15, 30].map((fark) => ({
          etiket: t('program.liste.baslangicSec', { saat: dakikaSaat(saatDakika(baslangicSaati) + fark), fark: `${fark > 0 ? '+' : '−'}${Math.abs(fark)} dk` }),
          onPress: () => baslangicDegistir(fark),
        }))}
        onKapat={() => setBaslangicMenu(false)}
      />
      {otelTutucu.son ? (
        <GunOteliSayfasi
          key={`${otelTutucu.son.id}:${otelTutucu.anahtar}`}
          acik={otelTutucu.acik}
          seyahat={seyahat}
          gun={otelTutucu.son}
          gunler={gunler}
          konaklamalar={konaklamalar}
          referans={gunMerkezi}
          onKapat={() => setOtelSayfasi(false)}
          onSayfadanCikis={() => {
            // Bugünün gün detayı da, bugün olmayan günün düzenleme görünümü de (#1060, `gundenAcildi`) dönüşte açık kalır.
            if (gunDetayi || gundenAcildi.current) yerEkleyeGidildi.current = true;
          }}
          onKaydet={(v) => gunOteliKaydet.mutateAsync({ gunler, konaklamalar, gunId: otelTutucu.son!.id, ...v })}
        />
      ) : null}
      {puanTutucu.son ? (
        <PuanSayfasi
          key={`${puanTutucu.son.durak.id}:${puanTutucu.anahtar}`}
          acik={puanTutucu.acik}
          ad={bilinen.icerikAdi(puanTutucu.son.mekan.place_id) ?? yerler.data?.[puanTutucu.son.mekan.place_id]?.ad ?? '…'}
          placeId={puanTutucu.son.mekan.place_id}
          foto={puanFoto.data?.foto_uri}
          bas={dakikaSaat(puanTutucu.son.satir.varisDk)}
          bit={dakikaSaat(puanTutucu.son.satir.ayrilisDk)}
          kalinanDk={Math.max(0, puanTutucu.son.satir.ayrilisDk - puanTutucu.son.satir.varisDk)}
          mevcut={puanim(puanTutucu.son.mekan.id)}
          kaydediliyor={puanKaydet.isPending}
          onKaydet={(v) => puanKaydet.mutateAsync({ place_ref: puanTutucu.son!.mekan.id, ...v })}
          onKapat={() => setPuanDurakId(null)}
        />
      ) : null}
      {/* #667 KK5: bugünün gün detayında durak çekmecesi ve Çıkar'ın Geri al bandı (Gezi sayfasındakiyle aynı). #310: gezi günü
          haritasında da (diğer durağın pini çekmeceyi açar). */}
      {cikarBandiGorunur && geriAlinabilir.bekleyen ? <GeriAlBandi metin={geriAlinabilir.bekleyen.metin} olay={geriAlinabilir.bekleyen} onGeriAl={geriAlinabilir.geriAl} alt={geriAlBandiAlt} /> : null}
      {/* #905 KK3 · KK4: gün kaldırıldı / eklendi — Plan'daki Çıkar'ın Geri al bandıyla aynı (kanvas 21). */}
      {gunBandi && !cikarBandiGorunur ? <GeriAlBandi metin={gunBandi.metin} olay={gunBandi.sayac} onGeriAl={gunBandiniGeriAl} alt={geriAlBandiAlt} /> : null}
      {/* #1597 Ürün (b): haritadan Google yeri eklendi — Gezi sayfasındaki bildirimle aynı (kanvas `Dalga1_BuguneEkle`, yalnız ad kesilir). */}
      {googleEklendi && !cikarBandiGorunur && !gunBandi ? (
        <GeriAlBandi metin={googleEklendi.metin} kesilen={googleEklendi.ad} olay={googleEklendi.sayac} onGeriAl={googleEklemeyiGeriAl} alt={geriAlBandiAlt} yazili />
      ) : null}
      <DurakCekmecesi
        acik={cekmeceAcik && !!cekmeceKart}
        onKapat={cekmeceyiKapat}
        durak={cekmeceKart ? { numara: cekmeceKart.numara, ad: cekmeceAd, alt: cekmeceAltSatiri(cekmeceKart, cekmeceSimdi), renk: gunRengi(gun?.index ?? 1) } : null}
        gezdim={cekmeceKart ? gezdimEylemi(cekmeceKart, { an: new Date(), benId: session?.user.id ?? null }) : { metin: '', geriAl: false }}
        yolAlt={yolAltSatiri(cekmeceKart?.gelis?.dk ?? null, cekmeceKart?.gelis?.mod === 'taksi')}
        yarinAlt={yarinAltSatiri(yarin)}
        yarinPasif={!yarin}
        pasif={cevrimdisi}
        onGezdim={cekmeceGezdim}
        onYolTarifi={cekmeceYolTarifi}
        onAtla={cekmeceAtla}
        onYarina={cekmeceYarina}
        onCikar={cekmeceCikar}
      />
      <GrupPenceresi acik={grupAcik} onKapat={() => setGrupAcik(false)} seyahat={seyahat} uyeler={uyeler.data ?? []} mekanlar={mekanlar} />
      <HarcamaFormu acik={!!harcamaDuragi} onKapat={() => setHarcamaDuragi(null)} seyahat={seyahat} uyeler={uyeler.data ?? []} durakId={harcamaDuragi} />
      <PlanHazirV13
        acik={hazirAcik}
        kapak={planHazirKapagi(seyahat, sehirKapaklari.data)}
        kapakKimlik={seyahat.id}
        ad={seyahatAdi(seyahat)}
        tarih={hazirTarihSatiri(seyahat, gunler.length)}
        cubuklar={hazirGunleri}
        davetEden={davetEden}
        bosMetni={bosGunMetni(hazirGunleri)}
        onGonder={() => {
          // #396 KK7: ölçüm; paylaşma sayfası davet linkiyle (davet_paylasildi ayrıca yazılır). Ekran açık kalır ("Plana geç").
          // #702: ölçüm de tek seferde korumasında; paylaşım sürerken çift dokunuş olayı iki kez yazmaz.
          if (hazirGonderiyor.current) return;
          hazirGonderiyor.current = true;
          olayYaz('plan_hazir_davet', seyahat.id);
          void Promise.resolve(davet.paylas()).finally(() => {
            hazirGonderiyor.current = false;
          });
        }}
        onPlanaGec={genelBakisaGec}
        onKapat={genelBakisaGec}
        onGorundu={() => setHazirGorundu(true)}
        bildirim={hazirBildirim}>
        {/* Profil onayı tam ekranın üstünde açılsın diye modalın içinde. */}
        {hazirAcik ? <ProfilOnayi acik={davet.onayAcik} onKapat={davet.onayKapat} onGonder={davet.onayla} /> : null}
      </PlanHazirV13>
      {hazirAcik ? null : <ProfilOnayi acik={davet.onayAcik} onKapat={davet.onayKapat} onGonder={davet.onayla} />}
      <OtelSayfasi
        acik={nereKaliyorAcik}
        seyahat={seyahat}
        geceSayisi={Math.max(1, gunler.length - 1)}
        konaklamalar={konaklamalar}
        onKapat={() => setNereKaliyorAcik(false)}
        onSimdiDegil={() => {
          setNereKaliyorAcik(false);
          otelSeridiniGizle();
        }}
        onKaydet={(otel) => tumGunlereOtel.mutateAsync(otel)}
        onAyriSec={() => {
          setNereKaliyorAcik(false);
          router.push({ pathname: '/seyahat/[id]/geceler', params: { id: seyahat.id } });
        }}
      />
      <KatilimSayfasi
        acik={karsilamaAcik && !!uyeler.data}
        seyahat={seyahat}
        uyeler={uyeler.data ?? []}
        gunSayisi={gunler.length}
        mekanSayisi={mekanlar.length}
        onProgram={() => setKarsilamaAcik(false)}
        onMekanEkle={() => {
          setKarsilamaAcik(false);
          router.navigate({ pathname: '/seyahat/[id]/(sekmeler)/kesfet', params: { id: seyahat.id } });
        }}
      />
    </>
  );
}

// #1384 KK1: "Saatleri kaydır" kanvasta 32 pt; dokunma alanı hitSlop ile 44 pt'ye tamamlanır.
const GERI_DUGME_Y = 32;
const GERI_DUGME_HIT_SLOP = { top: (44 - GERI_DUGME_Y) / 2, bottom: (44 - GERI_DUGME_Y) / 2 };

/** #312 KK3: saat çipi ve "İlkini puanla" hapının görünen yüksekliği (kanvas) ve 44 pt'ye tamamlayan dokunma payı. */
const SAAT_CIPI_H = 32;
const SAAT_CIPI_PAYI = dikeyDokunmaPayi(SAAT_CIPI_H);
const PUANLA_HAP_H = 30;
const PUANLA_HAP_PAYI = dikeyDokunmaPayi(PUANLA_HAP_H);

const s = StyleSheet.create({
  sagUst: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // #1088 KK1: sabit "+ Durak ekle" — yanlarda 16, listeyle arası 8, alt menüyle 12 (kanvas 84 + 12, `PlanV13` `altDugme`). KK5: boş
  // günde içerik kabın kalanını alır, düğmeyle arası yalnız bu 8 + `bosGunIcerik` 2 = 10 (kabın `gap`'i kadar) — çift boşluk yok.
  durakEkleKap: { paddingTop: 8, paddingBottom: 12, paddingHorizontal: 16 },
  // #1577 KK3: ikincil düğme — 40 pt, tam yuvarlak, 1,5 Gece kenar, beyaz zemin, Gece 15/800 (`CerceveliDugme` deseni, 48 → 40).
  durakEkleDugme: { minHeight: DURAK_EKLE_H, paddingHorizontal: 20, borderRadius: DURAK_EKLE_H / 2, borderWidth: 1.5, borderColor: renk.ana, backgroundColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  durakEkleMetin: { fontFamily: yazi.ekstra, fontSize: 15, color: renk.ana },
  // #1447 KK3: boş günde de başlangıç satırı, metin ve "Listende bekliyor" listedeki gibi soldan ve sağdan 16 pt.
  bosGunGovde: { gap: 10, paddingHorizontal: LISTE_YATAY },
  // #1511 KK1: harita uyarısı, konum izni ve hata satırı listeyle hizalı.
  ustSatir: { paddingHorizontal: LISTE_YATAY },
  bosGunIcerik: { flex: 1, minHeight: 0, overflow: 'hidden', paddingBottom: 2 },
  golge: { shadowColor: renk.metin, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.12, shadowRadius: 12, elevation: 4 },
  // #1565 KK2: Google yerinin kartı alt sayfanın yerinde (Yer ekle kartıyla aynı üst köşeler).
  // #1565 KK2: Yer ekle'nin harita hata kutusuyla aynı (kesfet `hataKutu`, #464: uyarı zemini ve yazısı).
  googleHataKutu: { marginHorizontal: bosluk.kenar, padding: 10, borderRadius: 12, backgroundColor: renk.uyariZemin },
  googleHataMetin: { fontFamily: yazi.yari, fontSize: 12, color: renk.uyariMetin, textAlign: 'center' },
  googleKonumum: { position: 'absolute', right: 16 },
  googleKart: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: renk.zemin },
  avatarlar: { flexDirection: 'row', minHeight: minDokunma, alignItems: 'center', paddingHorizontal: 6, borderRadius: 999, backgroundColor: renk.zemin },
  avatarCerceve: { borderWidth: 2, borderColor: renk.zemin, borderRadius: 15 },
  // #140 KK5 (kanvas 10 · 12): sağ üst çipler.
  saatCip: { height: SAAT_CIPI_H, paddingHorizontal: 10, borderRadius: 10, backgroundColor: renk.zemin, justifyContent: 'center' },
  saatCipMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.ana },
  // #310 (kanvas `Harita_GeziGunu`): gün ilerleme hapı — 44 pt, köşe 22, gün rengi, beyaz 15/800, gölge 0 4 14 %14.
  gunIlerleme: { height: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', flexShrink: 1, shadowColor: renk.metin, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.14, shadowRadius: 14, elevation: 4 },
  gunIlerlemeMetin: { fontFamily: yazi.ekstra, fontSize: 15, color: renk.zemin },
  // #140 KK10: Gerideyiz bandı.
  // #310 (kanvas `Harita_GeziGunu`): en az 48 pt, köşe 14, #FFF4EB zemin, 1,5 pt #FFB067 kenar, gölge 0 4 14 %10; metin 14/800;
  // "Saatleri kaydır" (#1384, kanvas `Ekran12GeziSirasinda`): 32 pt Gece, iç boşluk 0 10, köşe 10, 12/800 beyaz.
  geriBant: { minHeight: 48, marginBottom: 8, paddingLeft: 14, paddingRight: 6, borderRadius: 14, backgroundColor: geziHaritasi.bantZemin, borderWidth: 1.5, borderColor: geziHaritasi.bantKenar, flexDirection: 'row', alignItems: 'center', gap: 8, shadowColor: renk.metin, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 14, elevation: 3 },
  geriMetin: { flex: 1, fontFamily: yazi.ekstra, fontSize: 14, color: renk.metin },
  geriDugme: { height: GERI_DUGME_Y, paddingHorizontal: 10, borderRadius: 10, backgroundColor: renk.ana, justifyContent: 'center' },
  geriDugmeMetin: { fontFamily: yazi.ekstra, fontSize: 12, color: renk.zemin },
  geriDugmePasif: { opacity: 0.4 },
  tutamakCizgi: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: renk.ayrac, marginTop: -6 },
  puanlaHap: { alignSelf: 'flex-start', height: PUANLA_HAP_H, paddingHorizontal: 12, borderRadius: 999, backgroundColor: renk.yuzey, justifyContent: 'center' },
  puanlaHapMetin: { fontFamily: yazi.kalin, fontSize: 12, color: renk.ana },
  uyariMetin: { fontFamily: yazi.normal, fontSize: 11, color: renk.ikincil, paddingTop: 6 },
  gezidenBildirim: { position: 'absolute', left: 20, right: 20, top: 110, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 14, backgroundColor: renk.ana, shadowColor: renk.metin, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.2, shadowRadius: 12, elevation: 8 },
  gezidenBildirimMetin: { fontFamily: yazi.kalin, fontSize: 13, color: renk.zemin, textAlign: 'center' },
  hata: { fontFamily: yazi.yari, fontSize: 12, textAlign: 'center', color: renk.uyari },
  ikonDugme: { width: 40, height: 40, borderRadius: kose.alan, backgroundColor: renk.yuzey, alignItems: 'center', justifyContent: 'center' },
  haritaDugme: { width: 44, height: 44, borderRadius: 22, backgroundColor: renk.zemin, alignItems: 'center', justifyContent: 'center' },
  // #55 §B7 alt sayfa üst şeridi: tutamak / ilerleme + satır.
  serit: { paddingHorizontal: 16 },
  tutamakDokunma: { height: 10, justifyContent: 'center' },
  seritSatir: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  ilerlemeIz: { height: 3, borderRadius: 1.5, backgroundColor: renk.ayrac, overflow: 'hidden' },
  ilerlemeDolu: { height: '100%', backgroundColor: renk.basari },
  katliMetin: { flex: 1, fontFamily: yazi.ekstra, fontSize: 15, color: renk.metin },
  // #312 KK3: üst dolgu hapın dokunma payı kadar (satır alttan yaslı; hap yerinde kalır, pay Android'de kesilmez).
  puanlaSatir: { alignItems: 'flex-start', paddingHorizontal: 16, paddingTop: PUANLA_HAP_PAYI.top, paddingBottom: Math.max(8, PUANLA_HAP_PAYI.bottom) },
  // #310 KK4 (kanvas `Harita_GeziGunu`): Konumum sağdan 16.
  konumumSatir: { alignItems: 'flex-end', paddingHorizontal: 16, paddingBottom: 12 },
  // #140 (kanvas 11): liste başlığı.
  // #1577 KK2: tek ince satır, 44 pt (önce 2 + 58 + 4); gün karesi yerine 10 pt gün rengi nokta (Ürün kararı).
  listeBaslik: { minHeight: GUN_BASLIK_H, flexDirection: 'row', alignItems: 'center', gap: 10 },
  gunNokta: { width: 10, height: 10, borderRadius: 5 },
  // #562 KK3 (kanvas 11): 44 pt dokunma alanı ve hizası `haritayaDonYerlesimi`'nde. "Kaydedildi" varken hap üstte:
  // 2 + 40 + 13 = 55 ≤ 58, başlık satırından taşmaz; yokken hap ortalı.
  haritayaDon: { height: HARITAYA_DON_HAP, paddingHorizontal: 12, borderRadius: kose.alan, backgroundColor: renk.yuzey, justifyContent: 'center' },
  haritayaDonMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.ana },
});
