// #184 (kanvas 26): Sohbet — üstte "‹ {seyahat}", yüzler ve "Gezidekiler ve konumlar"; tarih ayraçlı zaman çizelgesi: balonlar
// (benim sağda Gece, diğerleri solda beyaz + avatar ve ad; saat, kendi mesajımda "okundu"), mekan kartı, oylama, fotoğraf ve plan /
// harcama değişikliklerinin gri satırları (changes akışından; aynı kişinin 2 dk içindekiler tek satır, "Geri al"). Altta hızlı ekler
// (Mekan · Oylama · Fotoğraf · Harcama) ve giriş + Mandalina gönder. Ekran açıkken okundu işaretlenir (rozet sıfırlanır).
import AsyncStorage from '@react-native-async-storage/async-storage';

import { Foto } from '@/components/ui/Foto';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, ActivityIndicator, AppState, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GrupPenceresi } from '@/components/davet/GrupPenceresi';
import { HarcamaFormu } from '@/components/harcama/HarcamaFormu';
import { GeriHapi } from '@/components/harita/HaritaEkrani';
import { SecimMenusu } from '@/components/program/SecimMenusu';
import { CevrimdisiSeridi } from '@/components/gezi/CevrimdisiSeridi';
import { SeyahatYukleme } from '@/components/seyahatler/SeyahatYukleme';
import { FotoOnizleme } from '@/components/sohbet/FotoOnizleme';
import { MekanKarti } from '@/components/sohbet/MekanKarti';
import { MekanSecici } from '@/components/sohbet/MekanSecici';
import { MesajBalonu, SistemSatiri, TarihAyraci } from '@/components/sohbet/MesajParcalari';
import { OylamaFormu } from '@/components/sohbet/OylamaFormu';
import { OylamaKarti } from '@/components/sohbet/OylamaKarti';
import { YolSohbetKarti, yolKartiErisim } from '@/components/sohbet/YolSohbetKarti';
import { Avatar } from '@/components/ui/Avatar';
import { useKapanisTutucu } from '@/components/ui/HareketliModal';
import { Ikon, type IkonAdi } from '@/components/ui/Ikon';
import { BildirimKatmani } from '@/components/ui/KisaBildirim';
import { useBilinenMekanlar, useDurakIlYerleri, useSeyahatIlYerleri } from '@/features/gezi/bilinenMekanlar';
import { mekanAdi as mekanAdiYaDaKategori } from '@/features/gezi/geziOzeti';
import { geziyeGit } from '@/features/gezi/gezinti';
import { useDuraklar, useGunler } from '@/features/gunler/sorgular';
import { paraMetni, type Harcama } from '@/features/harcama/hesap';
import { kisiler as kisiKaynagi } from '@/features/harcama/metin';
import { useHarcamalar } from '@/features/harcama/sorgular';
import { useDegisikligiGeriAl } from '@/features/listem/sorgular';
import { useMekanEkle, useMekanlar, useUyeler } from '@/features/mekanlar/sorgular';
import { BILDIRIM_BOSLUGU } from '@/components/yerler/GuneYerlestirBildirimi';
import { useGuneYerlestir } from '@/components/yerler/useGuneYerlestir';
import { degisiklikGruplari, degisiklikKimi, geriAlinabilir, geriAlmaYetkisi, grupMetni, type DegisiklikGrubu } from '@/features/program/degisiklikMetni';
import { useSimdi } from '@/features/program/useProgram';
import { useSeyahatId } from '@/features/seyahatler/baglam';
import { useOylamaAdlari } from '@/features/sohbet/oylamaAdlari';
import { useSeyahat } from '@/features/seyahatler/sorgular';
import { seyahatAdi } from '@/features/sihirbaz/sihirbaz';
import {
  kapanisZamani,
  kutuyaGeriKoy,
  okunduMu,
  oylamaOzeti,
  saatMetni,
  sistemSatirlari,
  tarihEtiketi,
  taslagiEkle,
  zamanCizelgesi,
  type CizelgeOgesi,
  type Mesaj,
  type Oylama,
  type OylamaSecenegi,
  type SistemSatiri as SistemSatiriTipi,
} from '@/features/sohbet/sohbet';
import {
  sohbetFotoSec,
  sohbetFotoSil,
  sohbetFotoYukle,
  useGonderilemeyenler,
  useMesajGonder,
  useMesajlar,
  useMesajOkumalari,
  useMesajSil,
  useOylamaOlustur,
  useOylamaOyu,
  useOylamalar,
  DEGISIKLIK_SINIRI,
  useSohbetDegisiklikleri,
  useSohbetFotoAdresi,
  useSohbetOkundu,
  useTekrarGonder,
  type SecilenFoto,
} from '@/features/sohbet/sorgular';
import { useHafifYerler } from '@/features/yerler/api';
import { gunIpucuMetni, gunOnerici } from '@/features/yerler/gunBaglami';
import { sohbetYolOzeti } from '@/features/yol/hesap';
import { useYolCanli, useYolOylari } from '@/features/yol/sorgular';
import { t } from '@/i18n';
import { useCevrimdisi } from '@/lib/baglanti';
import { useOturum } from '@/lib/oturum';
import type { Mekan, Seyahat, Uye } from '@/lib/tipler';
import { yerelTarih } from '@/lib/zaman';
import { kestirimYuruyusSn } from '@/schedule/tempo';
import { renk, yazi } from '@/theme';
import { konumu } from '@/lib/konum';
import { gezidekilerEtiketi } from '@/features/davet/gezidekiler';

/** #227 KK3: "Fotoğraf gönderildi · Geri al" bu kadar görünür. */
export const FOTO_GERI_AL_MS = 5000;
/** Ekran okuyucu açıkken Geri al'a ulaşmak için daha uzun (WCAG 2.2.1). */
export const FOTO_GERI_AL_OKUYUCU_MS = 15000;
/** #227 KK4: "basılı tut" ipucu Tamam'a basılınca bir daha gösterilmez (cihazda). */
export const UZUN_BAS_IPUCU_ANAHTARI = 'sohbet.uzunBasIpucu';

/** Aynı kişinin art arda mesajları (bu süre içinde) tek kümede: avatar ve ad yalnız ilkinde. */
const KUME_MS = 5 * 60 * 1000;

export default function SohbetSekmesi() {
  const id = useSeyahatId();
  const seyahat = useSeyahat(id);
  const uyeler = useUyeler(id);
  const mesajlar = useMesajlar(id);
  const oylamalar = useOylamalar(id);
  if (!id || !seyahat.data || !uyeler.data || !mesajlar.data || !oylamalar.data) {
    return <SeyahatYukleme sorgular={[seyahat, uyeler, mesajlar, oylamalar]} kimlikYok={!id} />;
  }
  return <Sohbet seyahat={seyahat.data} uyeler={uyeler.data} mesajlar={mesajlar.data} oylamalar={oylamalar.data} seyahatGuncellendi={seyahat.dataUpdatedAt} />;
}

type Acik = 'mekan' | 'oylama' | 'harcama' | 'grup' | null;

function Sohbet({ seyahat, uyeler, mesajlar: sunucuMesajlari, oylamalar, seyahatGuncellendi }: { seyahat: Seyahat; uyeler: Uye[]; mesajlar: Mesaj[]; oylamalar: Oylama[]; seyahatGuncellendi: number }) {
  // #1291 KK1: gönderilemeyen mesajlar ("Gruba sor") zaman çizelgesinde kendi yerinde, "Gönderilemedi · Tekrar dene" balonuyla.
  const gonderilemeyenler = useGonderilemeyenler(seyahat.id);
  const tekrarGonder = useTekrarGonder(seyahat.id);
  const gonderilemeyenIdleri = useMemo(() => new Set(gonderilemeyenler.map((g) => g.mesaj.id)), [gonderilemeyenler]);
  const mesajlar = useMemo(
    () => (gonderilemeyenler.length === 0 ? sunucuMesajlari : [...sunucuMesajlari, ...gonderilemeyenler.map((g) => g.mesaj)].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))),
    [sunucuMesajlari, gonderilemeyenler],
  );
  // #293 KK5: bağlantı yokken en üstte 23c şeridi; giriş kutusu ve gönder pasif (yazılan metin silinmez, gönderilmez).
  const cevrimdisi = useCevrimdisi();
  const { session } = useOturum();
  const benId = session?.user.id ?? null;
  const kenar = useSafeAreaInsets();
  const an = useSimdi(true);
  const okumalar = useMesajOkumalari(seyahat.id);
  const degisiklikler = useSohbetDegisiklikleri(seyahat.id);
  const mekanlarQ = useMekanlar(seyahat.id);
  const duraklarQ = useDuraklar(seyahat.id);
  const gunlerQ = useGunler(seyahat.id);
  const harcamalarQ = useHarcamalar(seyahat.id);
  const mekanlar = useMemo(() => mekanlarQ.data ?? [], [mekanlarQ.data]);
  const duraklar = useMemo(() => duraklarQ.data ?? [], [duraklarQ.data]);
  const gunler = useMemo(() => gunlerQ.data ?? [], [gunlerQ.data]);
  // Şeridin "son güncelleme" saati Gezi'deki kaynaktan: mesajların zamanı iyimser gönderimle (setQueryData) ilerler.
  const guncellendi = Math.max(seyahatGuncellendi, gunlerQ.dataUpdatedAt, duraklarQ.dataUpdatedAt);
  const k = useMemo(() => kisiKaynagi(uyeler), [uyeler]);
  const sahip = uyeler.some((u) => u.user_id === benId && u.role === 'owner');

  const gonder = useMesajGonder(seyahat.id);
  const sil = useMesajSil(seyahat.id);
  const oyVer = useOylamaOyu(seyahat.id);
  const oylamaOlustur = useOylamaOlustur(seyahat.id);
  const okundu = useSohbetOkundu(seyahat.id);
  const geriAl = useDegisikligiGeriAl(seyahat.id);
  const mekanEkle = useMekanEkle(seyahat.id);

  const [metin, setMetin] = useState('');
  // #230 KK2: Bakiyeler'deki "Sohbette iste" hazır metni yazı alanına koyar; gönderilmez. Yarım yazılmış metin ezilmez:
  // hazır metin onun altına yeni satırla eklenir (#779 KK1). Alan odaklanır, klavye açılır (#779 KK4, kanvas 25e-B).
  // Parametre bir kez okunup silinir (aynı metin sonra yine gelebilsin).
  const { taslak } = useLocalSearchParams<{ taslak?: string }>();
  const girisRef = useRef<TextInput>(null);
  const cevrimdisiRef = useRef(cevrimdisi);
  useEffect(() => {
    cevrimdisiRef.current = cevrimdisi;
  }, [cevrimdisi]);
  const [okunanTaslak, setOkunanTaslak] = useState<string | undefined>(undefined);
  // Her yeni hazır metinde artar; odak ayrı etkide verilir ki parametre silinince (taslak → undefined) zamanlayıcı iptal olmasın.
  const [odakIstegi, setOdakIstegi] = useState(0);
  if (taslak !== okunanTaslak) {
    setOkunanTaslak(taslak);
    if (taslak) {
      setMetin((m) => taslagiEkle(m, taslak));
      setOdakIstegi((n) => n + 1);
    }
  }
  useEffect(() => {
    if (taslak) router.setParams({ taslak: undefined });
  }, [taslak]);
  useEffect(() => {
    if (odakIstegi === 0) return;
    // Sekme geçişi bitsin diye kısa gecikme; çevrimdışıyken alan yazılamaz, odak verilmez.
    const z = setTimeout(() => {
      if (!cevrimdisiRef.current) girisRef.current?.focus();
    }, 50);
    return () => clearTimeout(z);
  }, [odakIstegi]);
  const [acik, setAcik] = useState<Acik>(null);
  const [menuMesaj, setMenuMesaj] = useState<Mesaj | null>(null);
  const [fotoYukleniyor, setFotoYukleniyor] = useState(false);
  const [bildirim, setBildirim] = useState<string | null>(null);
  const bildir = (m: string) => {
    setBildirim(m);
    setTimeout(() => setBildirim(null), 2500);
  };
  // #903 KK1: listeye eklenen yer için "Hangi güne koyalım?" (#927 KK4: mekan kartının gün önerisi de aynı `dengeliGun`).
  const yerlestir = useGuneYerlestir(seyahat.id, bildir, { sureHerZaman: true });

  // #227 KK1: seçilen fotoğraf önce önizlemede; KK3: gönderilen fotoğrafın 5 sn "Geri al"ı; KK4: bir kezlik basılı tut ipucu.
  const [secilenFoto, setSecilenFoto] = useState<SecilenFoto | null>(null);
  // #921: önizleme kapanırken solarak gitsin diye son foto tutulur.
  const onizleme = useKapanisTutucu(secilenFoto);
  const [geriAlinacak, setGeriAlinacak] = useState<{ id: string; fotoYolu: string } | null>(null);
  const geriAlZamani = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canli = useRef(true);
  useEffect(() => {
    canli.current = true;
    return () => {
      canli.current = false;
      if (geriAlZamani.current) clearTimeout(geriAlZamani.current);
    };
  }, []);
  const geriAlGoster = async (id: string, fotoYolu: string) => {
    const okuyucu = await AccessibilityInfo.isScreenReaderEnabled().catch(() => false);
    if (!canli.current) return;
    if (geriAlZamani.current) clearTimeout(geriAlZamani.current);
    setGeriAlinacak({ id, fotoYolu });
    // iOS'ta canlı bölge yok: bildirim ayrıca okunur.
    AccessibilityInfo.announceForAccessibility(`${t('sohbet.foto.gonderildi')} · ${t('sohbet.foto.geriAl')}`);
    geriAlZamani.current = setTimeout(() => setGeriAlinacak(null), okuyucu ? FOTO_GERI_AL_OKUYUCU_MS : FOTO_GERI_AL_MS);
  };
  const [altYukseklik, setAltYukseklik] = useState(0);
  // null: cihazdan henüz okunmadı (ipucu gösterilmez).
  const [ipucuGoruldu, setIpucuGoruldu] = useState<boolean | null>(null);
  useEffect(() => {
    let canli = true;
    AsyncStorage.getItem(UZUN_BAS_IPUCU_ANAHTARI)
      .then((v) => canli && setIpucuGoruldu(v === '1'))
      .catch(() => canli && setIpucuGoruldu(false));
    return () => {
      canli = false;
    };
  }, []);
  const ipucuKapat = () => {
    setIpucuGoruldu(true);
    AsyncStorage.setItem(UZUN_BAS_IPUCU_ANAHTARI, '1').catch(() => undefined);
  };

  // KK8: ekran açıkken (ve yeni mesaj geldikçe) okundu. Uygulama arka plandayken gelen mesaj okunmuş sayılmaz; öne gelince işaretlenir.
  const [odakta, setOdakta] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setOdakta(true);
      return () => setOdakta(false);
    }, []),
  );
  const [onde, setOnde] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  useEffect(() => {
    const abonelik = AppState.addEventListener('change', (durum) => setOnde(durum === 'active'));
    return () => abonelik.remove();
  }, []);
  const sonMesaj = mesajlar[0]?.id;
  const okunduIsaretle = okundu.mutate;
  useEffect(() => {
    if (odakta && onde) okunduIsaretle();
  }, [odakta, onde, sonMesaj, okunduIsaretle]);

  // ---------------------------------------------------------------- adlar (DB / oturum önbelleği; listede olmayan mekanlar places-light)
  const mesajYerleri = useMemo(() => {
    const ids = new Set<string>();
    for (const m of mesajlar) if (m.tur === 'mekan' && m.place_id) ids.add(m.place_id);
    for (const o of oylamalar) for (const sc of o.oylama_secenekleri) if (sc.place_id) ids.add(sc.place_id);
    return [...ids];
  }, [mesajlar, oylamalar]);
  const sohbetYerleri = useMemo(() => [...mekanlar.map((m) => m.place_id), ...mesajYerleri], [mekanlar, mesajYerleri]);
  // #1273 KK2: yer kartında ve adı bilinmeyen mekanda tür il listesindeki kategori (seyahatin ili, yoksa diğer iller).
  const ilHaritasi = useDurakIlYerleri(useSeyahatIlYerleri(seyahat), sohbetYerleri);
  const bilinen = useBilinenMekanlar(sohbetYerleri, false, ilHaritasi);
  // Liste gelmeden istenmez (listedeki mekanın konumu ve türü zaten bizde; yalnız listede olmayanlar places-light'tan).
  const listedeOlmayan = useMemo(
    () => (mekanlarQ.data ? mesajYerleri.filter((p) => !mekanlar.some((m) => m.place_id === p)) : []),
    [mekanlarQ.data, mesajYerleri, mekanlar],
  );
  const hafif = useHafifYerler(listedeOlmayan, { puan: false, foto: true });
  const mekanIle = useMemo(() => new Map(mekanlar.map((m) => [m.id, m])), [mekanlar]);
  const yerIle = useMemo(() => new Map(mekanlar.map((m) => [m.place_id, m])), [mekanlar]);
  // #248 Ş3: oylama seçeneklerinin adı listedeki mekanlar için de canlı (Gezi'deki kartla aynı sorgu).
  // Listede olmayan oylama mekanı yukarıdaki fotoğraflı istekle aynı grupla istenir: o kimlik için tek istek (#248 inceleme 3).
  const fotoIle = useMemo(() => (mekanlarQ.data ? new Set(listedeOlmayan) : null), [mekanlarQ.data, listedeOlmayan]);
  const oylamaAdlari = useOylamaAdlari(oylamalar, (p) => yerIle.get(p)?.primary_type, fotoIle, cevrimdisi);
  // #927 KK4: gün verisi bir kez kurulur (her kartta ve her tuşta değil).
  // #1267 KK2: gün önerisi Güne yerleştir bildirimiyle aynı süreden (Plan gün kartı).
  const gunSureleri = yerlestir.sureler;
  const gunOnerisi = useMemo(() => gunOnerici(gunler, duraklar, mekanlar, kestirimYuruyusSn, gunSureleri), [gunler, duraklar, mekanlar, gunSureleri]);

  const yerBilgisi = (placeId: string) => {
    const liste = yerIle.get(placeId);
    const hy = hafif.data?.[placeId];
    const tip = liste?.primary_type ?? hy?.primary_type ?? null;
    const tur = bilinen.tur({ place_id: placeId, primary_type: tip });
    const ad = bilinen.ad({ place_id: placeId }) ?? hy?.ad ?? tur;
    const konum = konumu(liste) ?? (hy ? { lat: hy.lat, lng: hy.lng } : null);
    // #927 KK4: gün önerisi "Hangi güne koyalım?" bildirimiyle aynı (`dengeliGun`). #961 KK1: önerilen günde konumlu durak yoksa
    // "N. gün boş"; önerilecek gün yoksa ipucu yok.
    const oneri = konum ? gunOnerisi(konum) : null;
    const puan = hy?.puan ? `★ ${hy.puan.toFixed(1).replace('.', ',')}` : null;
    const alt = [tur, puan, gunIpucuMetni(oneri)].filter(Boolean).join(' · ');
    return { ad, tip, konum, alt, foto: bilinen.foto(placeId) ?? hy?.foto_uri ?? null, liste, planda: !!liste && duraklar.some((d) => d.place_ref === liste.id) };
  };
  const listeyeEkle = (placeId: string) => {
    const b = yerBilgisi(placeId);
    if (!b.konum || b.liste) return;
    const konum = b.konum;
    // #903 KK1: gün bağlamı yok — yeni eklenen yerden sonra "Hangi güne koyalım?" (gezinin günü yoksa eski kısa bildirim).
    mekanEkle.mutate(
      { place_id: placeId, primary_type: b.tip, lat: konum.lat, lng: konum.lng },
      {
        onSuccess: (e) => {
          if (e?.yeni && gunler.length > 0) yerlestir.goster({ place_id: placeId, ad: b.ad, lat: konum.lat, lng: konum.lng });
          else bildir(t('sohbet.listeyeEklendi'));
        },
        onError: () => {
          yerlestir.kapat();
          bildir(t('sohbet.gonderilemedi'));
        },
      },
    );
  };
  const planaEkle = (sc: OylamaSecenegi) => {
    if (!sc.place_id) return;
    const b = yerBilgisi(sc.place_id);
    const listemeGit = () => router.push({ pathname: '/seyahat/[id]/listem', params: { id: seyahat.id, segment: 'atanmamis' } });
    if (b.liste) return listemeGit();
    if (!b.konum) return;
    mekanEkle.mutate({ place_id: sc.place_id, primary_type: b.tip, lat: b.konum.lat, lng: b.konum.lng }, { onSuccess: listemeGit, onError: () => bildir(t('sohbet.gonderilemedi')) });
  };

  // ---------------------------------------------------------------- sistem satırları (changes)
  const gruplar = useMemo(() => degisiklikGruplari(degisiklikler.data ?? [], DEGISIKLIK_SINIRI), [degisiklikler.data]);
  const sistem = useMemo(() => sistemSatirlari(gruplar), [gruplar]);
  const enYeniler = useMemo(() => {
    const goruldu = new Set<string>();
    const ids = new Set<number>();
    for (const g of gruplar) {
      const anahtar = `${g.entity}:${g.entity_id}`;
      if (!goruldu.has(anahtar)) ids.add(g.id);
      goruldu.add(anahtar);
    }
    return ids;
  }, [gruplar]);
  const harcamaIle = useMemo(() => new Map((harcamalarQ.data ?? []).map((h) => [h.id, h])), [harcamalarQ.data]);
  const metinKaynagi = {
    mekanAdi: (placesId: string | null | undefined) => {
      const m = placesId ? mekanIle.get(placesId) : undefined;
      return m ? mekanAdiYaDaKategori(m, bilinen.ad, bilinen.tur) : '…';
    },
    gunNo: (dayId: string) => gunler.find((g) => g.id === dayId)?.index ?? null,
    durakMekani: (durakId: string) => duraklar.find((d) => d.id === durakId)?.place_ref ?? null,
    // #1549 KK2: adlı harcama değişikliği.
    harcama: (harcamaId: string) => harcamaIle.get(harcamaId),
  };
  const satirCumlesi = (satir: SistemSatiriTipi) => {
    const tek = grupCumlesi(satir.gruplar[0], metinKaynagi, harcamaIle, benId);
    return satir.gruplar.length > 1 ? t('sohbet.veDaha', { cumle: tek, n: satir.gruplar.length - 1 }) : tek;
  };
  const satirGeriAlinir = (satir: SistemSatiriTipi) => {
    const g = satir.gruplar[0];
    return enYeniler.has(g.id) && geriAlinabilir(g) && geriAlmaYetkisi(g, benId, sahip);
  };
  const geriAlBas = (g: DegisiklikGrubu) => geriAl.mutate(g.id, { onError: () => bildir(t('davet.grup.geriAlHata')) });

  // ---------------------------------------------------------------- zaman çizelgesi
  const cizelge = useMemo(() => zamanCizelgesi(mesajlar, sistem, seyahat.tz), [mesajlar, sistem, seyahat.tz]);
  const ustler = useMemo(() => {
    const ust = new Set<string>();
    let onceki: CizelgeOgesi | null = null;
    for (const o of cizelge) {
      if (o.tur === 'mesaj') {
        const ayni = onceki?.tur === 'mesaj' && onceki.mesaj.user_id === o.mesaj.user_id && Date.parse(o.mesaj.created_at) - Date.parse(onceki.mesaj.created_at) < KUME_MS;
        if (!ayni) ust.add(o.anahtar);
      }
      onceki = o;
    }
    return ust;
  }, [cizelge]);
  const tersCizelge = useMemo(() => [...cizelge].reverse(), [cizelge]);
  // KK4: ipucu, uzun basılabilen (silinebilir) en yeni kendi mesajımın altında.
  const ipucuMesajId = useMemo(
    () => (ipucuGoruldu === false ? (mesajlar.find((m) => m.user_id === benId && !m.silindi_at && !m.id.startsWith('gecici-'))?.id ?? null) : null),
    [ipucuGoruldu, mesajlar, benId],
  );
  const oylamaIle = useMemo(() => new Map(oylamalar.map((o) => [o.id, o])), [oylamalar]);
  const uyeIdleri = k.uyeIdleri;
  // #780 KK5: yol kartı yalnız `yol_oylari`'ndan okur; sorgu ve canlı kanal yalnız sohbette (silinmemiş) yol kartı varken.
  const yolKartiVar = useMemo(() => mesajlar.some((m) => m.tur === 'yol' && !m.silindi_at), [mesajlar]);
  const yolOylari = useYolOylari(seyahat.id, yolKartiVar);
  useYolCanli(seyahat.id, yolKartiVar, 'yol-sohbet');
  // Oylar yüklenmeden "Henüz oy yok" denmez: özet null, alt satır boş; okunamazsa (#797 KK1) "Oylar yüklenemedi".
  const yolOzeti = useMemo(() => (yolOylari.data ? sohbetYolOzeti(yolOylari.data, uyeIdleri) : null), [yolOylari.data, uyeIdleri]);
  // #797 KK1: veri yokken yeniden çekme hatayı silip `pending`'e döner; sayaç sıfırlanmadığı için metin denemeler sırasında kaybolmaz.
  const yolOyHata = !yolOylari.data && yolOylari.errorUpdateCount > 0;
  const bugun = yerelTarih(an, seyahat.tz);

  const ogeCiz = ({ item }: { item: CizelgeOgesi }) => {
    if (item.tur === 'ayrac') return <TarihAyraci metin={tarihEtiketi(item.tarih, bugun, { bugun: t('sohbet.bugun'), dun: t('sohbet.dun') })} />;
    if (item.tur === 'sistem') {
      const g = item.satir.gruplar[0];
      // #383: kimi boş satır silinmiş hesabın; her yerde aynı söz ("Ayrılan üye"). #714 KK5: üyelik satırında "Bir üye".
      const kimAdi = uyeler.find((u) => item.satir.kim && u.user_id === item.satir.kim)?.display_name;
      return <SistemSatiri kim={degisiklikKimi(g.entity, kimAdi)} cumle={satirCumlesi(item.satir)} geriAl={satirGeriAlinir(item.satir)} onGeriAl={() => geriAlBas(g)} />;
    }
    const m = item.mesaj;
    const benim = m.user_id === benId;
    const silindi = !!m.silindi_at;
    const gonderilemedi = gonderilemeyenIdleri.has(m.id);
    let ek: ReactNode = null;
    if (m.tur === 'mekan' && m.place_id) {
      const b = yerBilgisi(m.place_id);
      ek = <MekanKarti ad={b.ad} alt={b.alt} tip={b.tip} foto={b.foto} listede={!!b.liste} ekleniyor={mekanEkle.isPending || !b.konum} onListeye={() => listeyeEkle(m.place_id!)} />;
    } else if (m.tur === 'oylama' && m.oylama_id) {
      const o = oylamaIle.get(m.oylama_id);
      if (o) {
        const ozet = oylamaOzeti(o, uyeIdleri, benId, an);
        const kz = o.kapanis_at ? kapanisZamani(o.kapanis_at, an, seyahat.tz) : null;
        const kapanis = o.kapanis_at ? (kz ? t(`sohbet.oylama.kapanir_${kz.gun}`, { saat: kz.saat, tarih: tarihEtiketi(kz.tarih, bugun, { bugun: '', dun: '' }) }) : t('sohbet.oylama.kapandi')) : null;
        const adlar = oylamaAdlari.adlar(o);
        const yuklenen = oylamaAdlari.yuklenenler(o);
        const kazananPlanda = ozet.kazanan?.place_id ? yerBilgisi(ozet.kazanan.place_id).planda : true;
        ek = (
          <OylamaKarti
            oylama={o}
            ozet={ozet}
            k={k}
            benId={benId}
            kapanis={kapanis}
            secenekAdi={(sc) => adlar.get(sc.id) ?? sc.metin}
            yukleniyor={(sc) => yuklenen.has(sc.id)}
            onOy={(secenekId) => oyVer.mutate({ oylamaId: o.id, secenekId }, { onError: () => bildir(t('sohbet.oyVerilemedi')) })}
            onPlanaEkle={kazananPlanda ? undefined : planaEkle}
          />
        );
      }
    } else if (m.tur === 'foto' && m.foto_yolu) {
      // KK2: not, fotoğrafla aynı balonda, fotoğrafın altında (kanvas 26b-B).
      ek = <FotoMesaji yol={m.foto_yolu} not={m.metin} benim={benim} />;
    } else if (m.tur === 'yol') {
      // #780 KK1–KK4: balon yerine oylama kartı ailesinden yol kartı (kanvas `Yol_v15_SohbetKarti`). Silinmişse "silindi" balonu.
      ek = <YolSohbetKarti ozet={yolOzeti} k={k} hata={yolOyHata} />;
    }
    const fotoMu = m.tur === 'foto' && !!m.foto_yolu;
    const yolKarti = m.tur === 'yol' && !silindi;
    // #383: yazanı silinmiş (user_id boş) mesaj da "Ayrılan üye"; sistem satırı ve Harcama ile aynı söz.
    const ad = m.user_id ? k.ad(m.user_id) : t('harcama.ayrilan');
    return (
      <View style={{ alignSelf: benim ? 'flex-end' : 'stretch' }}>
        <MesajBalonu
          benim={benim}
          ad={ad}
          avatarRenk={m.user_id ? k.renk(m.user_id) : renk.anaAcik}
          foto={m.user_id ? k.foto(m.user_id) : null}
          ust={ustler.has(item.anahtar)}
          metin={fotoMu || yolKarti ? '' : m.metin}
          silindi={silindi}
          saat={saatMetni(m.created_at, seyahat.tz)}
          okundu={benim && !silindi && !gonderilemedi && okunduMu(m, okumalar.data ?? [], uyeIdleri, benId)}
          onTekrarDene={gonderilemedi ? () => tekrarGonder(m.id) : undefined}
          mesajId={m.id}
          ek={ek}
          onUzunBas={benim && !silindi && !m.id.startsWith('gecici-') ? () => setMenuMesaj(m) : undefined}
          // #737 KK10 · #780 KK4: kartın tamamına dokununca yol ekranı; ekran okuyucu kartın özetini okur.
          onPress={yolKarti ? () => router.push({ pathname: '/seyahat/[id]/yol', params: { id: seyahat.id } }) : undefined}
          ipucu={yolKarti ? t('yol.sohbetKartiIpucu') : undefined}
          etiket={yolKarti ? yolKartiErisim(yolOzeti, benim ? t('sohbet.sen') : ad, saatMetni(m.created_at, seyahat.tz), yolOyHata) : undefined}
          alt={m.id === ipucuMesajId ? <UzunBasIpucu onTamam={ipucuKapat} /> : undefined}
        />
      </View>
    );
  };

  // ---------------------------------------------------------------- gönderme
  const metniGonder = () => {
    const temiz = metin.trim();
    if (!temiz || cevrimdisi) return;
    setMetin('');
    gonder.mutate(
      { tur: 'metin', metin: temiz.slice(0, 2000) },
      {
        onError: () => {
          // #868 KK3: gönderim sürerken kutuya yazılan yeni metin silinmez; kutu boşsa gönderilen metin geri gelir.
          setMetin((m) => kutuyaGeriKoy(m, temiz));
          bildir(t('sohbet.gonderilemedi'));
        },
      },
    );
  };
  const mekanGonder = (placeId: string) => {
    setAcik(null);
    const not = metin.trim();
    setMetin('');
    gonder.mutate(
      { tur: 'mekan', place_id: placeId, metin: not.slice(0, 2000) },
      {
        onError: () => {
          setMetin((m) => kutuyaGeriKoy(m, not));
          bildir(t('sohbet.gonderilemedi'));
        },
      },
    );
  };
  // KK1: galeriden seçim yalnız önizlemeyi açar; hiçbir şey yüklenmez.
  // #775 KK3: önizleme açılırken ana kutudaki metin (notun ön dolumu); Gönder'de not bununla karşılaştırılır.
  const [onizlemeOnDolum, setOnizlemeOnDolum] = useState('');
  const fotoSec = async () => {
    const onDolum = metin.trim();
    try {
      const foto = await sohbetFotoSec();
      if (foto) {
        setOnizlemeOnDolum(onDolum);
        setSecilenFoto(foto);
      }
    } catch {
      bildir(t('sohbet.fotoYuklenemedi'));
    }
  };
  // KK1: yükleme ancak Gönder'e basılınca başlar. #775 KK2: önizleme mesaj satırı yazılınca kapanır; yükleme ya da satır düşerse
  // fotoğraf ve not önizlemede kalır, hata orada görünür; kovaya yüklenen dosya silinir, yeni deneme yeniden yükler.
  // #775 KK3: ana kutu yalnız not ön dolumla (ana kutudaki metin) aynı kaldıysa boşalır. Çift dokunuş ikinci yüklemeyi başlatmaz.
  const fotoGonderiliyor = useRef(false);
  const fotoGonder = async (foto: SecilenFoto, not: string, onDolum: string) => {
    if (fotoGonderiliyor.current || cevrimdisi) return;
    fotoGonderiliyor.current = true;
    setFotoYukleniyor(true);
    try {
      let yol: string;
      try {
        yol = await sohbetFotoYukle(seyahat.id, foto);
      } catch {
        if (canli.current) bildir(t('sohbet.fotoYuklenemedi'));
        return;
      }
      let mesajId: string | null;
      try {
        // mutateAsync: ekrandan çıkılsa da sonuç gelir; yazılamayan mesajın dosyası kovada kalmaz.
        mesajId = await gonder.mutateAsync({ tur: 'foto', foto_yolu: yol, metin: not.slice(0, 2000) });
      } catch {
        void sohbetFotoSil(yol);
        if (canli.current) bildir(t('sohbet.gonderilemedi'));
        return;
      }
      if (canli.current) {
        setSecilenFoto(null);
        // #298 KK8: yükleme sürerken kutuya yeni metin gelebilir ("Sohbette iste" taslağı); kutu yalnız hâlâ ön dolumsa boşalır.
        if (not === onDolum) setMetin((m) => (m.trim() === onDolum ? '' : m));
      }
      // KK3 (#227): gerçek mesaj kimliğiyle "Geri al".
      if (mesajId) void geriAlGoster(mesajId, yol);
    } finally {
      fotoGonderiliyor.current = false;
      if (canli.current) setFotoYukleniyor(false);
    }
  };
  // KK3: Geri al, uzun basma menüsündeki silmeyle aynı yol (mesaj silinir, dosya kovadan gider).
  const fotoyuGeriAl = () => {
    const g = geriAlinacak;
    if (!g) return;
    if (geriAlZamani.current) clearTimeout(geriAlZamani.current);
    setGeriAlinacak(null);
    sil.mutate({ id: g.id, fotoYolu: g.fotoYolu }, { onError: () => bildir(t('sohbet.gonderilemedi')) });
  };

  const ekler: { ad: string; ikon: IkonAdi; onPress: () => void }[] = [
    { ad: t('sohbet.ek.mekan'), ikon: 'pin', onPress: () => setAcik('mekan') },
    { ad: t('sohbet.ek.oylama'), ikon: 'grafik', onPress: () => setAcik('oylama') },
    { ad: t('sohbet.ek.foto'), ikon: 'galeri', onPress: () => void fotoSec() },
    { ad: t('sohbet.ek.harcama'), ikon: 'cuzdan', onPress: () => setAcik('harcama') },
  ];

  return (
    <KeyboardAvoidingView style={s.ekran} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[s.ust, { paddingTop: kenar.top + 8 }]}>
        <View style={{ flexShrink: 1 }}>
          <GeriHapi baslik={seyahatAdi(seyahat)} onPress={() => geziyeGit(seyahat.id)} duz />
        </View>
        <View style={s.ustSag}>
          <Pressable accessibilityRole="button" accessibilityLabel={gezidekilerEtiketi(uyeler.length)} onPress={() => setAcik('grup')} hitSlop={YUZ_PAYI} style={{ flexDirection: 'row' }}>
            {uyeler.slice(0, 4).map((u, i) => (
              <View key={u.user_id} style={[s.yuz, i > 0 && { marginLeft: -8 }]}>
                <Avatar ad={u.display_name} url={u.photo_url} boyut={28} arkaPlan={k.renk(u.user_id)} />
              </View>
            ))}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('sohbet.konumlar')} onPress={() => setAcik('grup')} hitSlop={KONUM_PAYI} style={s.konum}>
            <Ikon ad="goz" boyut={18} renk={renk.ana} kalinlik={2.3} />
          </Pressable>
        </View>
      </View>

      {cevrimdisi ? <CevrimdisiSeridi guncellendi={guncellendi} tz={seyahat.tz} an={an} style={s.serit} /> : null}

      <FlatList
        inverted
        data={tersCizelge}
        keyExtractor={(o) => o.anahtar}
        renderItem={ogeCiz}
        contentContainerStyle={s.liste}
        keyboardShouldPersistTaps="handled"
        ListFooterComponent={
          cizelge.length === 0 ? (
            <View style={s.bos}>
              <Ikon ad="sohbet" boyut={26} renk={renk.ana} kalinlik={2.2} />
              <Text style={s.bosMetin}>{t('sohbet.bos')}</Text>
            </View>
          ) : null
        }
      />

      <View style={[s.alt, { paddingBottom: 10 }]} onLayout={(e) => setAltYukseklik(e.nativeEvent.layout.height)}>
        <View style={s.ekler}>
          {ekler.map((e) => (
            <Pressable
              key={e.ad}
              accessibilityRole="button"
              accessibilityState={{ disabled: cevrimdisi || (e.ikon === 'galeri' && fotoYukleniyor) }}
              accessibilityHint={cevrimdisi ? t('geziSayfasi.cevrimdisi.baglantiYok') : undefined}
              hitSlop={EK_PAYI}
              onPress={e.onPress}
              disabled={cevrimdisi || (e.ikon === 'galeri' && fotoYukleniyor)}
              style={({ pressed }) => [s.ek, cevrimdisi && { opacity: 0.4 }, pressed && { opacity: 0.8 }]}
            >
              {e.ikon === 'galeri' && fotoYukleniyor ? <ActivityIndicator size="small" color={renk.ana} /> : <Ikon ad={e.ikon} boyut={14} renk={renk.ana} kalinlik={2.4} />}
              <Text style={s.ekMetin}>{e.ad}</Text>
            </Pressable>
          ))}
        </View>
        <View style={s.girisSatiri}>
          <TextInput
            ref={girisRef}
            value={metin}
            onChangeText={setMetin}
            placeholder={t('sohbet.yaz')}
            placeholderTextColor={renk.ikincil}
            multiline
            maxLength={2000}
            accessibilityLabel={t('sohbet.yaz')}
            accessibilityState={{ disabled: cevrimdisi }}
            accessibilityHint={cevrimdisi ? t('geziSayfasi.cevrimdisi.baglantiYok') : undefined}
            editable={!cevrimdisi}
            style={[s.giris, cevrimdisi && { opacity: 0.4 }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('sohbet.gonder')}
            accessibilityState={{ disabled: cevrimdisi || !metin.trim() }}
            accessibilityHint={cevrimdisi ? t('geziSayfasi.cevrimdisi.baglantiYok') : undefined}
            disabled={cevrimdisi || !metin.trim()}
            onPress={metniGonder}
            style={({ pressed }) => [s.gonder, !metin.trim() && { opacity: 0.5 }, cevrimdisi && { opacity: 0.4 }, pressed && { opacity: 0.85 }]}
          >
            <Ikon ad="gonder" boyut={20} renk={renk.metin} kalinlik={2.4} />
          </Pressable>
        </View>
      </View>

      {geriAlinacak ? (
        <View style={[s.geriAlBildirim, { bottom: altYukseklik + BILDIRIM_BOSLUGU }]} accessibilityLiveRegion="polite">
          <Text style={s.geriAlMetin} accessibilityRole="text">
            {t('sohbet.foto.gonderildi')}
          </Text>
          <Pressable accessibilityRole="button" onPress={fotoyuGeriAl} hitSlop={GERI_AL_PAYI} style={({ pressed }) => [s.geriAlDugme, pressed && { opacity: 0.8 }]}>
            <Text style={s.geriAlDugmeMetin}>{t('sohbet.foto.geriAl')}</Text>
          </Pressable>
        </View>
      ) : null}

      {onizleme.son ? (
        <FotoOnizleme
          key={onizleme.anahtar}
          acik={onizleme.acik}
          foto={onizleme.son}
          seyahatAdi={seyahatAdi(seyahat)}
          ilkNot={onizlemeOnDolum}
          gonderiliyor={fotoYukleniyor}
          cevrimdisi={cevrimdisi}
          bildirim={bildirim}
          onVazgec={(not) => {
            if (fotoGonderiliyor.current) return;
            setSecilenFoto(null);
            // #785 KK2, #827 KK1: Vazgeç notu kaybetmez (hatadan sonra da, hatasız da). Not boşsa ya da ön dolumla aynıysa
            // kutuya dokunulmaz. Ana kutuda başka metin varsa üzerine yazılmaz; kutu hâlâ notun ön dolumuysa yerine not gelir.
            setMetin((m) => kutuyaGeriKoy(m, not, onizlemeOnDolum));
          }}
          onGonder={(not) => {
            // Kapanırken (foto seçimi boşaldıysa) gönderilmez.
            if (secilenFoto) void fotoGonder(secilenFoto, not, onizlemeOnDolum);
          }}
        />
      ) : null}

      {yerlestir.acik && !secilenFoto ? (
        // #927 KK5: fotoğraf Geri al bandı açıksa bildirim bandın üstüne çıkar (üst üste binmez). #976 KK1: yalnız bant payı kayar;
        // klavye ya da yazı alanı yüksekliği (`altYukseklik`) değişince bildirim anında yerine gelir.
        yerlestir.bildirim(altYukseklik + BILDIRIM_BOSLUGU, geriAlinacak ? GERI_AL_USTU - BILDIRIM_BOSLUGU : 0)
      ) : bildirim && !secilenFoto ? (
        <BildirimKatmani style={[s.bildirim, geriAlinacak && { bottom: altYukseklik + GERI_AL_USTU }]} pointerEvents="none">
          <Text style={s.bildirimMetin}>{bildirim}</Text>
        </BildirimKatmani>
      ) : null}

      <MekanSecici
        acik={acik === 'mekan'}
        onKapat={() => setAcik(null)}
        merkez={konumu(seyahat)}
        mekanlar={mekanlar}
        ad={(m) => mekanAdiYaDaKategori(m, bilinen.ad, bilinen.tur)}
        foto={bilinen.foto}
        onSec={mekanGonder}
      />
      <OylamaFormu
        acik={acik === 'oylama'}
        onKapat={() => setAcik(null)}
        tz={seyahat.tz}
        mekanlar={mekanlar}
        ad={(m) => mekanAdiYaDaKategori(m, bilinen.ad, bilinen.tur)}
        icerikAdi={(m) => bilinen.icerikAdi(m.place_id)}
        gonderiliyor={oylamaOlustur.isPending}
        onGonder={(o) => oylamaOlustur.mutate(o, { onSuccess: () => setAcik(null), onError: () => bildir(t('sohbet.gonderilemedi')) })}
      />
      <HarcamaFormu acik={acik === 'harcama'} onKapat={() => setAcik(null)} seyahat={seyahat} uyeler={uyeler} onBildirim={bildir} />
      <GrupPenceresi acik={acik === 'grup'} onKapat={() => setAcik(null)} seyahat={seyahat} uyeler={uyeler} mekanlar={mekanlar} />
      <SecimMenusu
        acik={!!menuMesaj}
        onKapat={() => setMenuMesaj(null)}
        secenekler={menuMesaj ? [{ etiket: t('sohbet.mesajiSil'), tehlike: true, onPress: () => sil.mutate({ id: menuMesaj.id, fotoYolu: menuMesaj.foto_yolu }, { onError: () => bildir(t('sohbet.gonderilemedi')) }) }] : []}
      />
    </KeyboardAvoidingView>
  );
}

/** Sistem satırının cümlesi: harcama eklemesi "550 ₺ harcama ekledi · payın 183 ₺"; diğerleri Son değişiklikler'deki gibi. */
function grupCumlesi(g: DegisiklikGrubu, kaynak: Parameters<typeof grupMetni>[1], harcamaIle: Map<string, Harcama>, benId: string | null): string {
  const ilk = g.satirlar[0];
  if (g.entity === 'harcamalar' && !ilk.field && !ilk.old && ilk.new) {
    const yeni = ilk.new as { tl_kurus?: number };
    const pay = harcamaIle.get(g.entity_id)?.harcama_paylari.find((p) => p.user_id === benId)?.pay_kurus;
    const cumle = t('sohbet.harcamaEkledi', { tutar: paraMetni(Number(yeni.tl_kurus ?? 0)) });
    return pay ? `${cumle} · ${t('harcama.payin', { tutar: paraMetni(pay) })}` : cumle;
  }
  return grupMetni(g, kaynak);
}

/** #227 KK2 (kanvas 26b-B): fotoğraf ve notu tek balonda — 220 px, 4 px iç boşluk, fotoğraf 160 px köşe 13, not altta. */
function FotoMesaji({ yol, not, benim }: { yol: string; not: string; benim: boolean }) {
  const adres = useSohbetFotoAdresi(yol);
  const notVar = not.trim().length > 0;
  return (
    <View style={[s.fotoBalon, benim ? s.fotoBalonBenim : s.fotoBalonDiger]}>
      <View style={s.foto}>
        {adres.data ? (
          <Foto source={{ uri: adres.data }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel={t('sohbet.foto.gonderilen')} />
        ) : (
          <ActivityIndicator color={benim ? renk.zemin : renk.ana} />
        )}
      </View>
      {notVar ? <Text style={[s.fotoNot, benim && { color: renk.zemin }]}>{not}</Text> : null}
    </View>
  );
}

/** #227 KK4 (kanvas 26b-B): kişinin kendi mesajının altında bir kez; Tamam'a basılınca cihazda işaretlenir. */
function UzunBasIpucu({ onTamam }: { onTamam: () => void }) {
  return (
    <View style={s.ipucu}>
      <Text style={s.ipucuMetin}>{t('sohbet.foto.silmeIpucu')}</Text>
      <Pressable accessibilityRole="button" onPress={onTamam} hitSlop={TAMAM_PAYI} style={({ pressed }) => [s.ipucuTamam, pressed && { opacity: 0.8 }]}>
        <Text style={s.ipucuTamamMetin}>{t('sohbet.foto.tamam')}</Text>
      </Pressable>
    </View>
  );
}

/**
 * #232 KK1: dokunma alanı ≥ 44 pt, görünüm aynı. Hızlı ekler 30 + 7 + 7 (yanda 3'er; aralık 6, çakışma yok; üstte alt çubuğun
 * 10 px iç boşluğu, altta giriş satırına 8 px). Gezidekiler (28 px yüzler) 32 + 6 + 6; konumlar 36 + 4'er yön.
 */
const EK_PAYI = { top: 7, bottom: 7, left: 3, right: 3 };
const YUZ_PAYI = { top: 6, bottom: 6 };
const KONUM_PAYI = 4;
/** #227 KK4 ipucu zemini (kanvas 26b-B, açık Mandalina-krem). */
const IPUCU_ZEMIN = '#fff6e6';
/** #227: Geri al 36 + 4'er, Tamam 32 + 6'şar → 44 pt. */
const GERI_AL_PAYI = { top: 4, bottom: 4 };
/** #927 KK5: fotoğraf Geri al bandı açıkken bildirimin alttan boşluğu (48 pt bant + iki boşluk = 72). */
const GERI_AL_USTU = 48 + 2 * BILDIRIM_BOSLUGU;
const TAMAM_PAYI = { top: 6, bottom: 6, left: 4, right: 4 };

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.haritaZemin },
  ust: { paddingHorizontal: 20, paddingBottom: 12, backgroundColor: renk.zemin, borderBottomWidth: 1, borderBottomColor: renk.ayrac, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  // hitSlop ebeveyn dışına taşıyor; arka plan, `testID` ya da `collapsable={false}` eklenirse Android'de alan küçülür.
  ustSag: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  yuz: { borderRadius: 11, borderWidth: 2, borderColor: renk.zemin },
  konum: { width: 36, height: 36, borderRadius: 11, backgroundColor: renk.yuzey, alignItems: 'center', justifyContent: 'center' },
  liste: { paddingHorizontal: 16, paddingVertical: 14, gap: 12 },
  bos: { alignItems: 'center', gap: 8, paddingVertical: 40 },
  bosMetin: { fontFamily: yazi.normal, fontSize: 14, lineHeight: 20, color: renk.ikincil, textAlign: 'center', maxWidth: 280 },
  serit: { marginHorizontal: 16, marginTop: 10 },
  alt: { paddingHorizontal: 16, paddingTop: 10, backgroundColor: renk.zemin, borderTopWidth: 1, borderTopColor: renk.ayrac, gap: 8 },
  // Satır kırılırsa iki satırın dokunma alanları çakışmasın: 30 + 7 + 7, satır arası 14.
  // hitSlop ebeveyn dışına taşıyor; arka plan, `testID` ya da `collapsable={false}` eklenirse Android'de alan küçülür.
  ekler: { flexDirection: 'row', columnGap: 6, rowGap: 14, flexWrap: 'wrap' },
  ek: { height: 30, paddingLeft: 8, paddingRight: 10, borderRadius: 9, backgroundColor: renk.yuzey, flexDirection: 'row', alignItems: 'center', gap: 4 },
  ekMetin: { fontFamily: yazi.ekstra, fontSize: 12, color: renk.ana },
  girisSatiri: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  giris: { flex: 1, minHeight: 44, maxHeight: 120, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12, borderRadius: 14, backgroundColor: renk.haritaZemin, fontFamily: yazi.normal, fontSize: 14, color: renk.metin },
  gonder: { width: 44, height: 44, borderRadius: 14, backgroundColor: renk.vurgu, alignItems: 'center', justifyContent: 'center' },
  fotoBalon: { width: 220, padding: 4 },
  fotoBalonBenim: { backgroundColor: renk.ana, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderBottomLeftRadius: 16, borderBottomRightRadius: 4 },
  fotoBalonDiger: { backgroundColor: renk.zemin, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderBottomRightRadius: 16, borderBottomLeftRadius: 4 },
  foto: { height: 160, borderRadius: 13, overflow: 'hidden', backgroundColor: renk.anaAcik, alignItems: 'center', justifyContent: 'center' },
  fotoNot: { paddingTop: 6, paddingHorizontal: 8, paddingBottom: 4, fontFamily: yazi.normal, fontSize: 14, lineHeight: 19, color: renk.metin },
  geriAlBildirim: { position: 'absolute', left: 16, right: 16, height: 48, paddingLeft: 14, paddingRight: 8, borderRadius: 14, backgroundColor: renk.metin, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  geriAlMetin: { fontFamily: yazi.normal, fontSize: 14, color: renk.zemin },
  geriAlDugme: { height: 36, paddingHorizontal: 12, borderRadius: 10, justifyContent: 'center' },
  geriAlDugmeMetin: { fontFamily: yazi.ekstra, fontSize: 14, color: renk.vurgu },
  ipucu: { maxWidth: 260, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: IPUCU_ZEMIN, flexDirection: 'row', alignItems: 'center', gap: 10 },
  ipucuMetin: { flexShrink: 1, fontFamily: yazi.normal, fontSize: 13, lineHeight: 18, color: renk.metin },
  ipucuTamam: { height: 32, paddingHorizontal: 10, borderRadius: 10, backgroundColor: renk.zemin, justifyContent: 'center' },
  ipucuTamamMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.ana },
  bildirim: { position: 'absolute', left: 20, right: 20, bottom: 120, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14, backgroundColor: renk.metin },
  bildirimMetin: { fontFamily: yazi.yari, fontSize: 14, color: renk.zemin, textAlign: 'center' },
});
