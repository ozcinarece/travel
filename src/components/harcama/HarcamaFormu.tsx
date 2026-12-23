// #183 KK4 (kanvas 25b): "Harcama ekle" alt penceresi — büyük tutar + para birimi (TRY dışında elle kur, ₺ karşılığı canlı),
// açıklama, kategori çipleri, durağa bağla (Plan'dan açılınca dolu; değiştirilebilir), ödeyen (varsayılan sen), bölüşüm (Eşit ·
// Tutar · Pay; kişi başına onay kutusu ve hesaplanan pay), fiş fotoğrafı, Kaydet. Kuruş farkı ödeyene yazılır. Var olan harcama
// aynı formda açılır: ekleyen ya da sahip düzenler/siler, diğer üyeler yalnız görür. Seçimler (para birimi, ödeyen, durak)
// iç içe pencere açmadan formun içinde açılır.
// #224 (kanvas 25d): fiş ve Kaydet pencerenin altında sabit bir çubukta; klavye açıkken klavyenin hemen üstünde durur, form arkada
// kayar. Kaydet kullanılamıyorsa nedeni çubukta tek satırla yazar; tutar alanı odaktayken 2 px vurgu kenarı alır.
// #1153 (kanvas 25b · 25d): kategori çiplerinde ikon (seçili olmayan Buz dolgu), Bölüşüm seçicisi başlığın sağında küçük, açıklama
// 1,5 px çerçeveli, fişte kamera; başlık 24, yan boşluk 22. Web'de kur, açıklama ve kişi tutarı da odağı 2 px kenarla gösterir.
// #1162: çip şeridi baştan başlar (düzenlemede seçili çip ekran dışındaysa onu gösterecek kadar kayar); bölüm boşluğu 16, Kapat
// köşesi 11, tutar dolgusu 14/16, "Bölüşüm" 14 px.
// #1178 (kanvas 25f): salt-okunurda seçici yok; para birimi, açıklama, ödeyen ve bölüşüm modu düz metin, yalnız seçili kategori
// tek çip, kişi satırında onay kutusu ve giriş yok (pay modunda "{n} pay"). Ekran okuyucu Bölüşüm'ü ve kişi satırını tek öğe okur.
// #1200 (kanvas 25f-C): salt-okunurda kur kutusu yok; tutarın 8 px altında tek satır düz metin ("1 EUR = 50,00 ₺ · ≈ 3.000 ₺").
// Ekran okuyucu tutarı ("Tutar: 60 euro") ve kur satırını tek öğe okur.
// #1234: web'de de tek öğe (görünen parçalar aria-hidden, okunuş görünmez metin); Ödeyen düğmesi listenin açık olduğunu söyler.
import { HareketliModal } from '@/components/ui/HareketliModal';
import { Foto } from '@/components/ui/Foto';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, type LayoutChangeEvent, Platform, Pressable, ScrollView, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/Avatar';
import { Cip } from '@/components/ui/Cip';
import { Ikon, type IkonAdi } from '@/components/ui/Ikon';
import { SegmentSecici } from '@/components/ui/SegmentSecici';
import { CekilenSayfa, modalKokuStili, SayfaKaydirici, SayfaMetinAlani } from '@/components/ui/sayfaCekme';
import { mekanAdi, gunEtiketi } from '@/features/gezi/geziOzeti';
import { useBilinenMekanlar, useDurakIlYerleri, useSeyahatIlYerleri } from '@/features/gezi/bilinenMekanlar';
import { useDuraklar, useGunler } from '@/features/gunler/sorgular';
import {
  ilkBolusum,
  KATEGORILER,
  kurAyristir,
  kurMetni,
  paraMetni,
  paraSecenekleri,
  paraSimgesi,
  paylariHesapla,
  sayiBicimi,
  sonKur,
  tlKarsiligi,
  tlyeCevir,
  tutarAyristir,
  tutarMetni,
  type BolusumModu,
  type Harcama,
  type HarcamaKategorisi,
} from '@/features/harcama/hesap';
import { kaydetEngeli, type KaydetEngeli } from '@/features/harcama/kaydetEngeli';
import { kisiler as kisiKaynagi } from '@/features/harcama/metin';
import { fisSecVeYukle, fisSil, useFisAdresi, useHarcamaKaydet, useHarcamalar, useHarcamaSil } from '@/features/harcama/sorgular';
import { useMekanlar } from '@/features/mekanlar/sorgular';
import { t } from '@/i18n';
import { useOlayDuyurusu } from '@/lib/duyuru';
import { onayIste } from '@/lib/onay';
import { useOturum } from '@/lib/oturum';
import type { Seyahat, Uye } from '@/lib/tipler';
import { baslikStili, renk, yazi } from '@/theme';

import { durakKategorisi, KATEGORI_GORUNUMU } from './kategori';

type Props = {
  acik: boolean;
  onKapat: () => void;
  seyahat: Pick<Seyahat, 'id' | 'country_code' | 'city_label' | 'lat' | 'lng'>;
  uyeler: Uye[];
  /** Açılan harcama (yoksa yeni). */
  harcama?: Harcama | null;
  /** Plan'dan açılınca bağlanacak durak. */
  durakId?: string | null;
  onBildirim?: (metin: string) => void;
};

const KREM = '#fff6e6';
/** Kanvas 25d: tutar alanının odak kenarı ve Kaydet'in neden satırı (ikonu ve yazısı). */
const ODAK = '#2c64f5';
const NEDEN = '#b4531a';

/** Klavye açık mı (alt çubuk klavyenin üstündeyken ev çubuğu payı eklenmez). */
function useKlavyeAcik() {
  // #771 KK3: form klavye açıkken açılırsa (ör. tutar alanından sohbetten gelinince) ilk karede de doğru.
  const [acik, setAcik] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const goster = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setAcik(true));
    const gizle = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setAcik(false));
    return () => {
      goster.remove();
      gizle.remove();
    };
  }, []);
  return acik;
}

function engelMetni(e: NonNullable<KaydetEngeli>, para: string) {
  switch (e.tur) {
    case 'tutar':
      return t('harcama.form.nedenTutar');
    case 'kur':
      return t('harcama.form.nedenKur', { para });
    case 'kalan':
      return t('harcama.form.kalan', { tutar: paraMetni(e.kurus, para) });
    case 'fazla':
      return t('harcama.form.fazla', { tutar: paraMetni(e.kurus, para) });
    case 'kisi':
      return t('harcama.form.nedenKisi');
    case 'pay':
      return t('harcama.form.nedenPay');
  }
}

export function HarcamaFormu(p: Props) {
  return (
    <HareketliModal visible={p.acik} onRequestClose={p.onKapat} perde={PERDE}>
      <GestureHandlerRootView style={modalKokuStili}>
        {/* #224 KK1: Android'de de klavye kadar kalk (#117: Modal içinde pencere yeniden boyutlanmaz), alt çubuk klavyenin üstünde kalsın. */}
        <KeyboardAvoidingView style={s.perde} behavior="padding">
          <Pressable style={StyleSheet.absoluteFill} onPress={p.onKapat} accessibilityLabel={t('harcama.form.kapat')} />
          <CekilenSayfa onKapat={p.onKapat} style={s.sayfa}>
            <View style={s.tutamac} />
            {/* Üyeler gelmeden form açılmaz (bölüşüm kişileri ilk çizimde belirlenir). */}
            {p.acik ? p.uyeler.length ? <FormIcerigi key={`${p.harcama?.id ?? 'yeni'}:${p.durakId ?? ''}`} {...p} /> : <ActivityIndicator style={{ margin: 40 }} color={renk.ana} /> : null}
          </CekilenSayfa>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </HareketliModal>
  );
}

type Acilan = 'para' | 'odeyen' | 'durak' | null;

function FormIcerigi({ onKapat, seyahat, uyeler, harcama, durakId, onBildirim }: Props) {
  const { session } = useOturum();
  const alan = useSafeAreaInsets();
  const klavyeAcik = useKlavyeAcik();
  const [tutarOdakta, setTutarOdakta] = useState(false);
  // #1153 KK2: web'de odaktaki öbür kutu (kur, açıklama, `kisi:<id>`); native'de kenar çizilmez.
  const [odak, setOdak] = useState<string | null>(null);
  const odakProps = (anahtar: string) => ({
    onFocus: () => setOdak(anahtar),
    onBlur: () => setOdak((e) => (e === anahtar ? null : e)),
  });
  const webOdakta = (anahtar: string) => WEB && odak === anahtar;
  const kategoriKaydirici = useRef<ScrollView>(null);
  // #1162 KK1: şeridin ve çiplerin yerleşimi; seçili çip görünmüyorsa (yalnız düzenlemede) bir kez kaydırılır.
  const kategoriKaydirildi = useRef(false);
  const kategoriGenisligi = useRef(0);
  const cipKonumlari = useRef<Partial<Record<HarcamaKategorisi, { x: number; genislik: number }>>>({});
  const benId = session?.user.id ?? '';
  const k = useMemo(() => kisiKaynagi(uyeler), [uyeler]);
  const harcamalar = useHarcamalar(seyahat.id);
  const duraklar = useDuraklar(seyahat.id);
  const gunler = useGunler(seyahat.id);
  const mekanlar = useMekanlar(seyahat.id);
  const mekanYerleri = useMemo(() => (mekanlar.data ?? []).map((m) => m.place_id), [mekanlar.data]);
  // #1273 KK2: Durak çipinde adı bilinmeyen durağın türü il listesindeki kategori (seyahatin ili, yoksa diğer iller).
  const ilHaritasi = useDurakIlYerleri(useSeyahatIlYerleri(seyahat), mekanYerleri);
  const bilinen = useBilinenMekanlar(mekanYerleri, false, ilHaritasi);
  const kaydet = useHarcamaKaydet(seyahat.id);
  const sil = useHarcamaSil(seyahat.id);

  const benSahip = uyeler.some((u) => u.user_id === benId && u.role === 'owner');
  const salt = !!harcama && harcama.olusturan !== benId && !benSahip;

  // Kişiler: üyeler + (düzenlemede) seyahatten ayrılmış ama bu harcamada payı olanlar.
  const kisiIdleri = useMemo(() => {
    const ids = uyeler.map((u) => u.user_id);
    for (const pay of harcama?.harcama_paylari ?? []) if (!ids.includes(pay.user_id)) ids.push(pay.user_id);
    if (harcama && !ids.includes(harcama.odeyen_id)) ids.push(harcama.odeyen_id);
    return ids;
  }, [uyeler, harcama]);

  const ilkDurak = harcama ? harcama.stop_id : (durakId ?? null);
  const durakMekani = (id: string | null) => {
    const d = id ? duraklar.data?.find((x) => x.id === id) : undefined;
    return d ? mekanlar.data?.find((m) => m.id === d.place_ref) : undefined;
  };

  const [tutarYazi, setTutarYazi] = useState(() => (harcama ? tutarMetni(harcama.tutar_kurus) : ''));
  const [para, setPara] = useState(harcama?.para_birimi ?? 'TRY');
  const [kurYazi, setKurYazi] = useState(() => (harcama && harcama.para_birimi !== 'TRY' ? String(Math.round((harcama.tl_kurus / harcama.tutar_kurus) * 10_000) / 10_000).replace('.', ',') : ''));
  const [aciklama, setAciklama] = useState(harcama?.aciklama ?? '');
  const [kategori, setKategori] = useState<HarcamaKategorisi>(() => harcama?.kategori ?? (durakId ? durakKategorisi(durakMekani(durakId)?.primary_type) : 'diger'));
  const [odeyen, setOdeyen] = useState(harcama?.odeyen_id ?? benId);
  const [durak, setDurak] = useState<string | null>(ilkDurak);
  const [fis, setFis] = useState<string | null>(harcama?.fis_yolu ?? null);
  const [fisYukleniyor, setFisYukleniyor] = useState(false);
  // Bu açılışta yüklenen ama kaydedilmeyen fişler form kapanınca silinir (kovada sahipsiz dosya kalmasın).
  const yuklenenler = useRef<string[]>([]);
  const kaydedilen = useRef<string | null | undefined>(undefined);
  // #1494: Kaydet sürerken form kapanabilir (X, arka plan, sürükleme, Android geri). Temizlik kaydın sonucunu bekler:
  // kaydedilen harcamanın fişi silinmez; kayıt başarısızsa eski davranış (yüklenenler silinir).
  const kayitSonucu = useRef<Promise<string | null | undefined> | null>(null);
  const bagli = useRef(true);
  // #1496 KK2: Kaydet'e yeniden giriş koruması (kayıt sürerken true).
  const kaydediliyor = useRef(false);
  useEffect(
    () => () => {
      bagli.current = false;
      const temizle = (korunan: string | null | undefined) => {
        for (const yol of yuklenenler.current) if (yol !== korunan) void fisSil(yol);
      };
      if (kayitSonucu.current) void kayitSonucu.current.then(temizle);
      else temizle(kaydedilen.current);
    },
    [],
  );
  const [acilan, setAcilan] = useState<Acilan>(null);
  const [hata, setHata] = useState<string | null>(null);

  // Bölüşüm: düzenlemede kayıtlı mod (#1199; Pay'da pay sayıları dolu); eski harcamada paylar eşitse Eşit, değilse Tutar
  // (harcama para biriminde; kuruş farkı ödeyene).
  const ilk = useMemo(() => {
    if (!harcama) return { mod: 'esit' as BolusumModu, secili: new Set(uyeler.map((u) => u.user_id)), tutarlar: {} as Record<string, string>, agirliklar: {} as Record<string, number> };
    const b = ilkBolusum(harcama, kisiIdleri);
    return { ...b, tutarlar: Object.fromEntries(Object.entries(b.tutarlar).map(([id, v]) => [id, tutarMetni(v)])) };
  }, [harcama, uyeler, kisiIdleri]);
  const [mod, setMod] = useState<BolusumModu>(ilk.mod);
  const [secili, setSecili] = useState<Set<string>>(ilk.secili);
  const [tutarlar, setTutarlar] = useState<Record<string, string>>(ilk.tutarlar);
  const [agirliklar, setAgirliklar] = useState<Record<string, number>>(ilk.agirliklar);
  // #1226 KK1 · #1239 KK3: pay "−" ile 0'a inen kişi (aynı karede iki "−" dahil) çizimden önce seçimden çıkar, payı 1'e
  // döner (yeniden seçilince 1 paydan başlar; 0 paylı kişi kaydedilmez). #1239 KK1: çıkış ekran okuyucuya duyurulur.
  const [cikis, setCikis] = useState<{ idler: string[]; n: number } | null>(null);
  const sifirlanan = Object.keys(agirliklar).filter((id) => agirliklar[id] <= 0);
  if (sifirlanan.length > 0) {
    setAgirliklar((e) => ({ ...e, ...Object.fromEntries(sifirlanan.map((id) => [id, 1])) }));
    setSecili((e) => {
      const kalan = new Set(e);
      for (const id of sifirlanan) kalan.delete(id);
      return kalan;
    });
    setCikis((e) => ({ idler: sifirlanan, n: (e?.n ?? 0) + 1 }));
  }
  const cikisDuyurusu = cikis ? cikis.idler.map((id) => t('harcama.form.bolusumdenCikarildi', { ad: k.ad(id) })).join('. ') : null;
  // iOS/Android: `announceForAccessibility` (#403 tek duyuru kalıbı); web'de o boş, aşağıdaki görünmez canlı alan okur.
  useOlayDuyurusu(WEB ? null : cikisDuyurusu, cikis?.n);

  // ---------------------------------------------------------------- hesap
  const tutar = tutarAyristir(tutarYazi);
  const kur = para === 'TRY' ? 1 : kurAyristir(kurYazi);
  const tl = tutar && kur ? (para === 'TRY' ? tutar : tlKarsiligi(tutar, kur)) : null;
  // #1200 KK1: salt-okunur kur satırı kayıttaki tutarlardan (yeniden hesap kuruş kaydırmasın).
  const saltKur = salt && harcama && para !== 'TRY' && harcama.tutar_kurus > 0 ? harcama.tl_kurus / harcama.tutar_kurus : null;
  const bolusumKisileri = kisiIdleri.map((id) => ({ id, secili: secili.has(id), tutar: tutarAyristir(tutarlar[id] ?? '') ?? 0, pay: agirliklar[id] ?? 1 }));
  // #1210: görünen ad ve ekran okuyucu etiketi aynı kaynaktan.
  const odeyenAdi = odeyen === benId ? t('harcama.form.sen') : k.ad(odeyen);
  // #1200 KK5 · #1178 KK9: salt-okunur satırların tek öğe okunuşları.
  const tutarOkunus = t('harcama.form.tutarOkunus', { tutar: tutar ? `${sayiBicimi(tutar)} ${paraAdi(para)}` : '' });
  const kurOkunus = (kur: number) => t('harcama.form.kurOkunus', { para: paraAdi(para), kur: kurMetni(kur, true), tl: sayiBicimi(harcama?.tl_kurus ?? 0) });
  const kurGorunen = (kur: number) => `${t('harcama.form.kur', { para })} ${kurMetni(kur)} ₺ · ≈ ${paraMetni(harcama?.tl_kurus ?? 0)}`;
  const odeyenOkunus = `${t('harcama.form.odeyen')}, ${odeyenAdi}`;
  const bolusumOkunus = `${t('harcama.form.bolusum')}, ${t(`harcama.form.modMetni.${mod}`)}`;
  const paylar = tutar ? paylariHesapla(tutar, mod, bolusumKisileri, odeyen) : null;
  const tlPaylar = paylar && tutar && tl && tl > 0 ? tlyeCevir(paylar, tutar, tl, odeyen) : null;
  const girilenToplam = bolusumKisileri.filter((x) => x.secili).reduce((a, x) => a + (x.tutar ?? 0), 0);
  const kalan = mod === 'tutar' && tutar ? tutar - girilenToplam : 0;
  const hazir = !salt && !!tutar && !!tl && !!tlPaylar && tlPaylar.size > 0 && !kaydet.isPending && !fisYukleniyor;
  const engel = salt || kaydet.isPending || fisYukleniyor ? null : kaydetEngeli({ tutar, kur, mod, kalan, seciliKisi: secili.size, payliKisi: tlPaylar?.size ?? 0 });

  const kaydetBas = () => {
    // #1496 KK2: isPending çizilmeden gelen ikinci dokunuş (aynı kare) ikinci kayıt başlatmaz.
    if (kaydediliyor.current) return;
    if (!hazir || !tutar || !tl || !tlPaylar) return;
    kaydediliyor.current = true;
    setHata(null);
    // #1494: mutateAsync — sonucu form kapanmış (gözlemci gitmiş) olsa da gelir; çağrı başına onSuccess'e bağlı değil.
    const kayitFisi = fis;
    const soz = kaydet.mutateAsync(
      {
        id: harcama?.id ?? null,
        aciklama: aciklama.trim(),
        tutar_kurus: tutar,
        para_birimi: para,
        tl_kurus: tl,
        kategori,
        odeyen_id: odeyen,
        stop_id: durak,
        fis_yolu: fis,
        bolusum_modu: mod,
        // #1199: Pay modunda kişinin pay sayısı da saklanır (yeniden açılınca "{n} pay").
        paylar: [...tlPaylar].map(([user_id, pay_kurus]) => (mod === 'pay' ? { user_id, pay_kurus, pay_sayisi: agirliklar[user_id] ?? 1 } : { user_id, pay_kurus })),
      },
    );
    kayitSonucu.current = soz.then(
      () => kayitFisi,
      () => kaydedilen.current,
    );
    soz.then(
      () => {
        kaydediliyor.current = false;
        kaydedilen.current = kayitFisi;
        // Fiş değiştiyse ya da kaldırıldıysa eski dosya silinir.
        if (harcama?.fis_yolu && harcama.fis_yolu !== kayitFisi) void fisSil(harcama.fis_yolu);
        onBildirim?.(harcama ? t('harcama.form.guncellendi') : t('harcama.form.eklendi'));
        if (bagli.current) onKapat();
      },
      () => {
        kaydediliyor.current = false;
        if (bagli.current) setHata(t('harcama.form.kaydedilemedi'));
      },
    );
  };

  const silBas = async () => {
    if (!harcama) return;
    const onay = await onayIste(t('harcama.form.silBaslik'), t('harcama.form.silMetin'), t('harcama.form.sil'), t('genel.vazgec'));
    if (!onay) return;
    sil.mutate({ id: harcama.id, fisYolu: harcama.fis_yolu }, {
      onSuccess: () => {
        onBildirim?.(t('harcama.form.silindi'));
        onKapat();
      },
      onError: () => setHata(t('harcama.form.kaydedilemedi')),
    });
  };

  const fisEkle = async () => {
    setFisYukleniyor(true);
    setHata(null);
    try {
      const yol = await fisSecVeYukle(seyahat.id);
      if (yol) {
        yuklenenler.current.push(yol);
        setFis(yol);
      }
    } catch {
      setHata(t('harcama.form.fisYuklenemedi'));
    } finally {
      setFisYukleniyor(false);
    }
  };
  const fisAdresi = useFisAdresi(fis);

  const paraSec = (yeni: string) => {
    setPara(yeni);
    setAcilan(null);
    if (yeni !== 'TRY' && !kurAyristir(kurYazi)) {
      const son = sonKur(harcamalar.data ?? [], yeni);
      setKurYazi(son ? String(son).replace('.', ',') : '');
    }
  };
  const kisiDegistir = (id: string) =>
    setSecili((e) => {
      const yeni = new Set(e);
      if (yeni.has(id)) yeni.delete(id);
      else yeni.add(id);
      return yeni;
    });
  // #1239 KK3: "+" gibi fonksiyonel güncelleyiciyle (aynı karede iki "−" render anındaki değeri iki kez okumasın). 0'a inen
  // kişinin seçimden çıkışı yukarıda, çizimden önce.
  const payAzalt = (id: string) => setAgirliklar((e) => ({ ...e, [id]: Math.max(0, (e[id] ?? 1) - 1) }));
  const ac = (a: Acilan) => setAcilan((e) => (e === a ? null : a));
  const durakSec = (id: string | null) => {
    setDurak(id);
    setAcilan(null);
  };
  const odeyenSec = (id: string) => {
    setOdeyen(id);
    setAcilan(null);
  };
  // Tutar'a geçerken boş kutular o anki paylarla dolar (kişi yalnız farkı düzeltir).
  const modDegistir = (yeni: BolusumModu) => {
    if (yeni === 'tutar' && paylar && Object.keys(tutarlar).length === 0) {
      setTutarlar(Object.fromEntries([...paylar].map(([id, v]) => [id, tutarMetni(v)])));
    }
    setMod(yeni);
  };

  const siraliDuraklar = useMemo(() => {
    const gunIle = new Map((gunler.data ?? []).map((g) => [g.id, g]));
    return (duraklar.data ?? [])
      .filter((d) => !d.skipped)
      .map((d) => ({ d, g: gunIle.get(d.day_id) }))
      .sort((a, b) => (a.g?.index ?? 0) - (b.g?.index ?? 0) || (a.d.order_key < b.d.order_key ? -1 : 1));
  }, [duraklar.data, gunler.data]);
  const durakEtiketi = (id: string) => {
    const x = siraliDuraklar.find((y) => y.d.id === id);
    const m = durakMekani(id);
    const ad = m ? mekanAdi(m, bilinen.ad, bilinen.tur) : t('harcama.form.durak');
    return x?.g ? `${ad} · ${gunEtiketi(x.g)}` : ad;
  };

  const seciliCipiGoster = () => {
    if (kategoriKaydirildi.current) return;
    // Yeni harcamada şerit hep baştan başlar (kartta olduğu gibi Yemek görünür).
    if (!harcama) {
      kategoriKaydirildi.current = true;
      return;
    }
    const cip = cipKonumlari.current[kategori];
    const genislik = kategoriGenisligi.current;
    if (!cip || !genislik) return;
    kategoriKaydirildi.current = true;
    const sag = cip.x + cip.genislik;
    if (sag > genislik) kategoriKaydirici.current?.scrollTo({ x: sag - genislik, animated: false });
  };

  const baslik = !harcama ? t('harcama.form.baslik') : salt ? t('harcama.form.gorBaslik') : t('harcama.form.duzenleBaslik');

  return (
    <>
      {/* #1239 KK1 (web): `announceForAccessibility` react-native-web'de boş; çıkış görünmez canlı alana yazılır (Iskelet kalıbı).
          Alan ilk çizimden beri yerinde, metni sonradan yazılınca okunur. Görsel yok. */}
      {WEB && !salt ? (
        <View role="status" aria-live="polite" style={s.webOkunus} testID="harcama-cikis-duyurusu">
          {/* Olaya bağlı anahtar: aynı kişi ikinci kez çıkarılınca metin yeni düğümle yeniden okunur. */}
          <Text key={cikis?.n ?? 0}>{cikisDuyurusu ?? ''}</Text>
        </View>
      ) : null}
      <SayfaKaydirici testID="harcama-form-govde" style={s.govde} contentContainerStyle={s.icerik} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={s.ustSatir}>
          <Text accessibilityRole="header" style={s.baslik}>
            {baslik}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('harcama.form.kapat')} onPress={onKapat} hitSlop={8} style={s.kapat}>
            <Ikon ad="kapat" boyut={18} renk={renk.metin} kalinlik={2.4} />
          </Pressable>
        </View>

        {/* Tutar + para birimi; salt-okunurda altında kur satırı (kanvas 25f-C: aralık 8) */}
        <View testID="harcama-tutar-grubu" style={s.tutarGrubu}>
          <View
            testID="harcama-tutar-kutu"
            // #1200 KK5: salt-okunurda kutu tek öğe okunur ("Tutar: 60 euro"); içteki alan ve metin ayrıca okunmaz (#1234 KK2: web dahil).
            {...(salt ? tekOge(tutarOkunus) : {})}
            style={[s.tutarKutu, salt && s.tutarKutuSalt, tutarOdakta && s.tutarOdak]}
          >
            <SayfaMetinAlani
              value={tutarYazi}
              onChangeText={setTutarYazi}
              // #1198 KK1: salt-okunurda odak bağlanmaz, alan sekmeyle odak almaz (`focusable` RNW'de eskidi; tabIndex -1).
              onFocus={salt ? undefined : () => setTutarOdakta(true)}
              onBlur={salt ? undefined : () => setTutarOdakta(false)}
              tabIndex={salt ? -1 : undefined}
              placeholder="0"
              placeholderTextColor={renk.soluk}
              keyboardType="decimal-pad"
              autoFocus={!harcama}
              editable={!salt}
              accessibilityLabel={t('harcama.form.tutar')}
              {...(salt ? SALT_GIZLI : {})}
              style={[s.tutarGirdi, webOdakCizgisiYok]}
            />
            {salt ? (
              <Text style={s.paraSalt} {...SALT_GIZLI}>
                {paraSimgesi(para)} {para}
              </Text>
            ) : null}
            {salt ? <WebOkunus metin={tutarOkunus} /> : (
              <Pressable accessibilityRole="button" accessibilityLabel={t('harcama.form.paraBirimi')} onPress={() => ac('para')} style={({ pressed }) => [s.paraDugme, pressed && { opacity: 0.8 }]}>
                <Text style={s.paraMetin}>
                  {paraSimgesi(para)} {para}
                </Text>
              </Pressable>
            )}
          </View>
          {saltKur ? (
            // #1200 KK1 · KK3 (kanvas 25f-C): kur kutusu yok; düz metin 13/600 ikincil, yan boşluk 2, tek öğe okunur.
            <Text testID="harcama-kur-salt" {...tekOge(kurOkunus(saltKur))} style={s.kurSalt}>
              {WEB ? (
                // #1234 KK2: web'de görünen satır gizli, okunuş görünmez metinde.
                <>
                  <Text aria-hidden>{kurGorunen(saltKur)}</Text>
                  <WebOkunus metin={kurOkunus(saltKur)} />
                </>
              ) : (
                kurGorunen(saltKur)
              )}
            </Text>
          ) : null}
        </View>
        {acilan === 'para' ? (
          <View style={s.ciplar}>
            {paraSecenekleri(seyahat.country_code).map((pb) => (
              <Cip key={pb} kucuk baslik={`${paraSimgesi(pb)} ${pb}`} secili={pb === para} onPress={() => paraSec(pb)} />
            ))}
          </View>
        ) : null}
        {!salt && para !== 'TRY' ? (
          <View style={s.kurSatiri}>
            <Text style={s.kurEtiket}>{t('harcama.form.kur', { para })}</Text>
            <SayfaMetinAlani
              value={kurYazi}
              onChangeText={setKurYazi}
              placeholder="0,00"
              placeholderTextColor={renk.soluk}
              keyboardType="decimal-pad"
              accessibilityLabel={t('harcama.form.kurEtiketi', { para })}
              {...odakProps('kur')}
              style={[s.kurGirdi, WEB && s.kurGirdiWeb, webOdakCizgisiYok, webOdakta('kur') && s.webOdak]}
            />
            <Text style={s.kurEtiket}>₺</Text>
            <Text style={s.kurSonuc} numberOfLines={1}>
              {tl ? `≈ ${paraMetni(tl)}` : t('harcama.form.kurGir')}
            </Text>
          </View>
        ) : null}

        {salt ? (
          <View style={s.aciklamaGrubu}>
            {aciklama ? <Text style={s.aciklamaSalt}>{aciklama}</Text> : null}
            <SeciliKategori kategori={kategori} />
          </View>
        ) : (
          <View style={s.aciklamaGrubu}>
            <SayfaMetinAlani
              value={aciklama}
              onChangeText={setAciklama}
              placeholder={t('harcama.form.aciklama')}
              placeholderTextColor={renk.soluk}
              maxLength={80}
              accessibilityLabel={t('harcama.form.aciklama')}
              {...odakProps('aciklama')}
              style={[s.aciklama, webOdakCizgisiYok, webOdakta('aciklama') && s.aciklamaOdak]}
            />

            {/* Kanvas 25b: çipler tek satır; sığmayan kaydırılır. */}
            <ScrollView
              ref={kategoriKaydirici}
              testID="harcama-kategori-seridi"
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={s.kategoriKaydirici}
              contentContainerStyle={s.kategoriSatiri}
              // #1250 KK2: web'de çipler adlı bir grup ("Kategori"). Yalnız web: native'de `role`/`aria-label` erişilebilirlik
              // rolüne ve etiketine dönüşür, oradaki okunuş değişmesin.
              {...(WEB ? { role: 'group' as const, 'aria-label': t('harcama.form.kategoriGrubu') } : {})}
              onLayout={(e) => {
                kategoriGenisligi.current = e.nativeEvent.layout.width;
                seciliCipiGoster();
              }}
            >
              {KATEGORILER.map((kat) => (
                <KategoriCipi
                  key={kat}
                  kategori={kat}
                  secili={kategori === kat}
                  onPress={() => setKategori(kat)}
                  onLayout={(e) => {
                    cipKonumlari.current[kat] = { x: e.nativeEvent.layout.x, genislik: e.nativeEvent.layout.width };
                    seciliCipiGoster();
                  }}
                />
              ))}
            </ScrollView>
          </View>
        )}

        {/* Durağa bağla */}
        {siraliDuraklar.length > 0 || durak ? (
          <View style={s.durak}>
            <Text style={s.durakMetin} numberOfLines={1}>
              {durak ? (
                <>
                  <Text style={s.durakEtiket}>{t('harcama.form.duragaBagli')} </Text>
                  {durakEtiketi(durak)}
                </>
              ) : (
                <Text style={s.durakEtiket}>{t('harcama.form.duragaBagla')}</Text>
              )}
            </Text>
            {!salt ? (
              <Pressable accessibilityRole="button" onPress={() => ac('durak')} hitSlop={8}>
                <Text style={s.degistir}>{durak ? t('harcama.form.degistir') : t('harcama.form.sec')}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {/* #1250 KK1: Durak ve Ödeyen satırları da kategori çipi gibi (#1244): react-native-web `accessibilityState`'i yok sayar,
            seçili satır web'de `aria-pressed` ile duyurulur (rol düğme kalır; `aria-selected`/`aria-checked` düğmede geçersiz). */}
        {acilan === 'durak' ? (
          <View style={s.secimListesi}>
            {durak ? (
              <Pressable accessibilityRole="button" onPress={() => durakSec(null)} style={s.secimSatiri}>
                <Text style={[s.secimMetin, { color: renk.ikincil }]}>{t('harcama.form.bagiKaldir')}</Text>
              </Pressable>
            ) : null}
            {siraliDuraklar.map(({ d }) => (
              <Pressable key={d.id} accessibilityRole="button" accessibilityState={{ selected: d.id === durak }} aria-pressed={d.id === durak} testID={`durak-secim-${d.id}`} onPress={() => durakSec(d.id)} style={s.secimSatiri}>
                <Text style={[s.secimMetin, d.id === durak && { color: renk.ana }]} numberOfLines={1}>
                  {durakEtiketi(d.id)}
                </Text>
                {d.id === durak ? <Ikon ad="tik" boyut={16} renk={renk.ana} /> : null}
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* Ödeyen */}
        <View style={[s.satir, salt && s.satirSalt]} {...(salt ? tekOge(odeyenOkunus) : { accessible: false })}>
          <Text style={s.etiket} aria-hidden={salt || undefined}>
            {t('harcama.form.odeyen')}
          </Text>
          {salt ? (
            <View testID="harcama-odeyen-salt" style={s.odeyenSalt} aria-hidden>
              {/* Kanvas 25f: 22 px avatarda harf 11 px. */}
              <Avatar ad={k.ad(odeyen)} url={k.foto(odeyen)} boyut={22} harfBoyutu={11} arkaPlan={k.renk(odeyen)} gizli />
              <Text style={s.odeyenSaltAd} numberOfLines={1}>
                {odeyenAdi}
              </Text>
            </View>
          ) : (
            <Pressable
              testID="harcama-odeyen-dugme"
              accessibilityRole="button"
              // #1210 KK1: ekran okuyucu seçili kişiyi duyar (kanvas 25b).
              accessibilityLabel={t('harcama.form.odeyenDegistir', { ad: odeyenAdi })}
              // #1234 KK5: seçim listesi açık mı. react-native-web `accessibilityState`'i yok sayar; web'e `aria-expanded` gider.
              accessibilityState={{ expanded: acilan === 'odeyen' }}
              aria-expanded={acilan === 'odeyen'}
              onPress={() => ac('odeyen')}
              style={({ pressed }) => [s.odeyenDugme, pressed && { opacity: 0.8 }]}
            >
              <Avatar ad={k.ad(odeyen)} url={k.foto(odeyen)} boyut={26} harfBoyutu={12} arkaPlan={k.renk(odeyen)} />
              <Text testID="harcama-odeyen-ad" style={s.odeyenDugmeAd} numberOfLines={1}>
                {odeyenAdi}
              </Text>
              <Ikon ad="asagi" boyut={12} renk={renk.ana} kalinlik={3} />
            </Pressable>
          )}
          {salt ? <WebOkunus metin={odeyenOkunus} /> : null}
        </View>
        {acilan === 'odeyen' ? (
          <View style={s.secimListesi}>
            {uyeler.map((u) => (
              <Pressable key={u.user_id} accessibilityRole="button" accessibilityState={{ selected: u.user_id === odeyen }} aria-pressed={u.user_id === odeyen} testID={`odeyen-secim-${u.user_id}`} onPress={() => odeyenSec(u.user_id)} style={s.secimSatiri}>
                {/* #1259 KK1: web'de satırın adı görünen addan gelir; avatarın etiketi ikinci kez okunmasın diye gizli (salt-okunur daldaki gibi).
                    Native okunuş değişmez: gizli yalnız web'de (Platform çizimde okunur, testte web de denenir). */}
                <Avatar ad={u.display_name} url={u.photo_url} boyut={26} arkaPlan={k.renk(u.user_id)} gizli={Platform.OS === 'web'} />
                <Text style={[s.secimMetin, u.user_id === odeyen && { color: renk.ana }]} numberOfLines={1}>
                  {u.user_id === benId ? t('harcama.form.sen') : u.display_name}
                </Text>
                {u.user_id === odeyen ? <Ikon ad="tik" boyut={16} renk={renk.ana} /> : null}
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* Bölüşüm */}
        <View style={{ gap: salt ? 6 : 10 }}>
          {salt ? (
            // #1178 KK6 · KK9: seçici yok; mod düz metin, ekran okuyucu "Bölüşüm, Paya göre" diye tek öğe okur.
            <View testID="harcama-bolusum-salt" {...tekOge(bolusumOkunus)} style={[s.satir, s.satirSalt]}>
              <Text style={s.etiket} aria-hidden>
                {t('harcama.form.bolusum')}
              </Text>
              <Text style={s.saltDeger} aria-hidden>
                {t(`harcama.form.modMetni.${mod}`)}
              </Text>
              <WebOkunus metin={bolusumOkunus} />
            </View>
          ) : (
            <View style={s.satir}>
              <Text style={s.etiket}>{t('harcama.form.bolusum')}</Text>
              <SegmentSecici
                kucuk
                secenekler={[
                  { deger: 'esit', etiket: t('harcama.form.esit') },
                  { deger: 'tutar', etiket: t('harcama.form.tutarModu') },
                  { deger: 'pay', etiket: t('harcama.form.payModu') },
                ]}
                deger={mod}
                onDeger={modDegistir}
              />
            </View>
          )}
          {kisiIdleri.map((id) => {
            const dahil = secili.has(id);
            const pay = paylar?.get(id) ?? 0;
            const ad = id === benId ? t('harcama.form.sen') : k.ad(id);
            if (salt) {
              // #1178 KK7 · KK9: onay kutusu, giriş, artı/eksi yok; satır tek öğe ("Ayşe, 1 pay, 110 ₺").
              const tutarMetin = dahil && pay ? paraMetni(pay, para) : null;
              const payAdedi = mod === 'pay' && dahil ? t('harcama.form.payAdedi', { n: agirliklar[id] ?? 1 }) : null;
              const okunus = [ad, payAdedi, tutarMetin ?? t('harcama.form.dahilDegil')].filter(Boolean).join(', ');
              return (
                <View key={id} testID={`kisi-salt-${id}`} {...tekOge(okunus)} style={s.kisi}>
                  <Avatar ad={k.ad(id)} url={k.foto(id)} boyut={32} arkaPlan={k.renk(id)} gizli />
                  <Text style={[s.kisiAd, !dahil && { color: renk.soluk }]} numberOfLines={1} aria-hidden>
                    {ad}
                  </Text>
                  {payAdedi ? (
                    <Text style={s.payAdedi} aria-hidden>
                      {payAdedi}
                    </Text>
                  ) : null}
                  <Text style={[s.kisiPay, !tutarMetin && { color: renk.soluk }]} aria-hidden>
                    {tutarMetin ?? '—'}
                  </Text>
                  <WebOkunus metin={okunus} />
                </View>
              );
            }
            return (
              <View key={id} style={s.kisi}>
                {/* #232 KK2: kişinin avatarı ve adı da onay kutusu gibi çalışır (satır ≥ 44 pt); ekran okuyucu için tek onay kutusu bu. */}
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: dahil }}
                  accessibilityLabel={k.ad(id)}
                  onPress={() => kisiDegistir(id)}
                  style={({ pressed }) => [s.kisiSec, pressed && { opacity: 0.7 }]}
                >
                  <Avatar ad={k.ad(id)} url={k.foto(id)} boyut={32} arkaPlan={k.renk(id)} />
                  <Text testID={`kisi-ad-${id}`} style={[s.kisiAd, s.kisiAdForm, !dahil && { color: renk.soluk }]} numberOfLines={1}>
                    {ad}
                  </Text>
                </Pressable>
                {mod === 'tutar' && dahil ? (
                  <SayfaMetinAlani
                    value={tutarlar[id] ?? ''}
                    onChangeText={(v) => setTutarlar((e) => ({ ...e, [id]: v }))}
                    placeholder="0"
                    placeholderTextColor={renk.soluk}
                    keyboardType="decimal-pad"
                    accessibilityLabel={t('harcama.form.kisiTutari', { ad: k.ad(id) })}
                    {...odakProps(`kisi:${id}`)}
                    style={[s.kisiGirdi, WEB && s.kisiGirdiWeb, webOdakCizgisiYok, webOdakta(`kisi:${id}`) && s.webOdak]}
                  />
                ) : mod === 'pay' && dahil ? (
                  <View style={s.agirlik}>
                    <Pressable accessibilityRole="button" accessibilityLabel={t((agirliklar[id] ?? 1) <= 1 ? 'harcama.form.payAzaltCikar' : 'harcama.form.payAzalt', { ad: k.ad(id) })} hitSlop={PAY_PAYI} onPress={() => payAzalt(id)} style={s.agirlikDugme}>
                      <Text style={s.agirlikIsaret}>−</Text>
                    </Pressable>
                    <Text testID={`pay-sayisi-${id}`} style={s.agirlikSayi}>{agirliklar[id] ?? 1}</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel={t('harcama.form.payArtir', { ad: k.ad(id) })} hitSlop={PAY_PAYI} onPress={() => setAgirliklar((e) => ({ ...e, [id]: Math.min(20, (e[id] ?? 1) + 1) }))} style={s.agirlikDugme}>
                      <Text style={s.agirlikIsaret}>+</Text>
                    </Pressable>
                  </View>
                ) : null}
                {mod !== 'tutar' ? (
                  <Text testID={`kisi-pay-${id}`} style={[s.kisiPay, s.kisiPayForm, !dahil && { color: renk.soluk }]}>{dahil && pay ? paraMetni(pay, para) : '—'}</Text>
                ) : null}
                {/* Görsel kutu: dokunulur (22 + 11 + 11 = 44 pt), ekran okuyucuda satırın başındaki onay kutusuyla tekrar etmesin diye gizli. */}
                <Pressable
                  accessible={false}
                  importantForAccessibility="no-hide-descendants"
                  accessibilityElementsHidden
                  testID={`kisi-kutu-${id}`}
                  hitSlop={KUTU_PAYI}
                  onPress={() => kisiDegistir(id)}
                  style={[s.kutu, dahil && s.kutuSecili]}
                >
                  {dahil ? <Ikon ad="tik" boyut={14} renk={renk.zemin} kalinlik={2.6} /> : null}
                </Pressable>
              </View>
            );
          })}
          {/* #1200 (kanvas 25f-C): salt-okunurda ₺ karşılığı kur satırında; not yalnız formda. */}
          {!salt && para !== 'TRY' && tl ? <Text style={s.ipucu}>{t('harcama.form.tlNotu', { tutar: paraMetni(tl) })}</Text> : null}
        </View>

        {fis && fisAdresi.data ? <Foto source={{ uri: fisAdresi.data }} style={s.fisOnizleme} contentFit="cover" accessibilityLabel={t('harcama.form.fis')} /> : null}
  
        {salt ? <Text style={[s.ipucu, { marginBottom: alan.bottom }]}>{t('harcama.form.yalnizEkleyen')}</Text> : null}
        {harcama && !salt ? (
          <Pressable accessibilityRole="button" onPress={() => void silBas()} hitSlop={8} style={{ alignSelf: 'center' }}>
            <Text style={s.sil}>{t('harcama.form.sil')}</Text>
          </Pressable>
        ) : null}
      </SayfaKaydirici>
      {!salt ? (
        <View testID="harcama-alt-cubuk" style={[s.altCubuk, { paddingBottom: 12 + (klavyeAcik ? 0 : alan.bottom) }]}>
          {/* Kaydetme / fiş hatası da Kaydet'in yanında görünsün (klavye açıkken gövdenin sonu ekran dışında kalır). */}
          {hata ? <Text style={[s.ipucu, { color: renk.uyari }]}>{hata}</Text> : null}
          {engel ? (
            <View style={s.neden} accessibilityLiveRegion="polite">
              <Ikon ad="bilgi" boyut={14} renk={NEDEN} kalinlik={2.3} />
              <Text style={s.nedenMetin}>{engelMetni(engel, para)}</Text>
            </View>
          ) : null}
          <View style={s.altSatir}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={fis ? t('harcama.form.fisDegistir') : t('harcama.form.fisEkle')}
              onPress={() => void fisEkle()}
              disabled={fisYukleniyor}
              style={({ pressed }) => [s.fisDugme, fis && s.fisVar, pressed && { opacity: 0.8 }]}
            >
              {fisYukleniyor ? <ActivityIndicator color={renk.ana} /> : <Ikon ad={fis ? 'tik' : 'hFis'} boyut={18} renk={fis ? renk.basariMetin : renk.ana} kalinlik={2.3} />}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !hazir }}
              accessibilityHint={engel ? engelMetni(engel, para) : undefined}
              disabled={!hazir}
              onPress={kaydetBas}
              style={({ pressed }) => [s.kaydet, !hazir && { opacity: 0.45 }, pressed && { opacity: 0.85 }]}
            >
              {kaydet.isPending ? <ActivityIndicator color={renk.zemin} /> : <Text style={s.kaydetMetin}>{t('harcama.form.kaydet')}</Text>}
            </Pressable>
          </View>
        </View>
      ) : null}
    </>
  );
}

/** #232 KK1: pay − / + 30 px görünüm + 7'şer yön = 44 pt (aralarında 6 + 18 + 6 px, çakışma yok). */
const PAY_PAYI = 7;
/** Onay kutusu 22 px: dikeyde 11'er; solda 8 (yanındaki tutar kutusuyla aralık 10, çakışma yok). */
const KUTU_PAYI = { top: 11, bottom: 11, left: 8, right: 11 };

const WEB = Platform.OS === 'web';
/** #1200 KK5: tek öğe okunan kutunun içindekiler ekran okuyucudan gizlenir; #1234 KK2: `aria-hidden` web'de de (RNW öbür ikisini yok sayar). */
const SALT_GIZLI = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants', 'aria-hidden': true } as const;

/**
 * #1234 KK2: bir satırın tek öğe okunuşu. iOS · Android'de kap `accessible` ve etiketli (içindekiler birleşir). Web'de rolsüz
 * bir `div`'in `aria-label`'ını ekran okuyucular çoğu zaman okumaz; orada kapta etiket yok, görünen parçalar `aria-hidden`,
 * okunuş da görünmez bir metin (`WebOkunus`).
 */
function tekOge(okunus: string) {
  return WEB ? {} : { accessible: true, accessibilityLabel: okunus };
}
/** Yalnız web: ekran okuyucunun okuduğu, görünmeyen metin (1 px, saydam, yerleşimin dışında). */
function WebOkunus({ metin }: { metin: string }) {
  return WEB ? <Text style={[s.webOkunus, tekSatir]}>{metin}</Text> : null;
}
/** 1 px kutuda metin harf harf satıra bölünmesin (ekran okuyucu satır satır gezerken tek parça okusun). */
// Görsel olarak gizli ama okunur: opacity yerine clip-path (bazı yardımcı teknolojiler opacity:0'ı atlar).
const tekSatir = WEB ? ({ whiteSpace: 'nowrap', clipPath: 'inset(50%)' } as unknown as TextStyle) : null;

/** Okunuşu sözlükte olan para birimleri (öbürleri kodla okunur: "CHF"). */
const OKUNAN_PARALAR = ['TRY', 'EUR', 'USD', 'GBP'] as const;
type OkunanPara = (typeof OKUNAN_PARALAR)[number];
const okunurMu = (para: string): para is OkunanPara => (OKUNAN_PARALAR as readonly string[]).includes(para);

/** Para biriminin okunuşu ("euro", "lira"); sözlükte yoksa kodu ("CHF"). */
function paraAdi(para: string): string {
  return okunurMu(para) ? t(`harcama.form.paraAdi.${para}`) : para;
}
/** #1143 · #1153 KK2: web'de odak kutunun 2 px kenarında (kanvas 25d); metin kutularında tarayıcının köşeli çizgisi çizilmez. */
const webOdakCizgisiYok = WEB ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;

/** Kanvas 25b: çip ikonunun rengi (seçiliyken beyaz). Yemek'in seçili olmayan hali kartta yok; liste rengi (`KATEGORI_GORUNUMU`). */
const CIP_IKONU: Record<HarcamaKategorisi, { ad: IkonAdi; renk: string }> = {
  yemek: { ad: 'hYemek', renk: KATEGORI_GORUNUMU.yemek.renk },
  ulasim: { ad: 'tramvay', renk: '#2c64f5' },
  konaklama: { ad: 'yatak', renk: renk.ana },
  bilet: { ad: 'bilet', renk: '#7b4fe0' },
  diger: { ad: 'hDiger', renk: renk.ikincil },
};

/** Çip 34 px: dikeyde 5'er = 44 pt (yanlarda aralık 6 px, çakışmasın diye pay yok). */
const CIP_PAYI = { top: 5, bottom: 5 };

/** Kanvas 25b: 34 px, köşe 10; seçili Gece dolu, diğerleri Buz dolgu, çerçevesiz. */
function KategoriCipi({ kategori, secili, onPress, onLayout }: { kategori: HarcamaKategorisi; secili: boolean; onPress: () => void; onLayout: (e: LayoutChangeEvent) => void }) {
  const ikon = CIP_IKONU[kategori];
  return (
    <Pressable
      accessibilityRole="button"
      // #1244 KK2: react-native-web `accessibilityState`'i yok sayar; seçili hal web'de `aria-pressed` ile duyurulur.
      // Native okuyucu `accessibilityState` ile okur (aria-pressed native'de tanınmaz, etkisiz).
      accessibilityState={{ selected: secili }}
      aria-pressed={secili}
      onPress={onPress}
      onLayout={onLayout}
      testID={`kategori-cip-${kategori}`}
      hitSlop={CIP_PAYI}
      style={[s.kategoriCip, secili && s.kategoriCipSecili]}
    >
      <Ikon ad={ikon.ad} boyut={14} renk={secili ? renk.zemin : ikon.renk} kalinlik={2.3} />
      <Text style={[s.kategoriMetin, secili && { color: renk.zemin }]}>{t(`harcama.kategori.${kategori}`)}</Text>
    </Pressable>
  );
}

/** #1178 KK3 (kanvas 25f): salt-okunurda yalnız seçili kategori; 30 px, köşe 10, Buz zemin, ikon kategorinin rengi, basılmaz. */
function SeciliKategori({ kategori }: { kategori: HarcamaKategorisi }) {
  const ikon = CIP_IKONU[kategori];
  return (
    <View testID="kategori-salt" style={s.kategoriSalt}>
      <Ikon ad={ikon.ad} boyut={14} renk={ikon.renk} kalinlik={2.3} />
      <Text style={s.kategoriMetin}>{t(`harcama.kategori.${kategori}`)}</Text>
    </View>
  );
}

/** #921: perde rengi; `HareketliModal` 200 ms'de soldurur (sayfayla kaymaz). */
const PERDE = 'rgba(14,20,48,0.45)';

const s = StyleSheet.create({
  perde: { flex: 1, justifyContent: 'flex-end' },
  sayfa: { backgroundColor: renk.zemin, borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingTop: 12, maxHeight: '92%' },
  tutamac: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: renk.ayrac },
  // Gövde kısalır (flexGrow 0; ScrollView'un flexShrink'i 1), alt çubuk pencerenin dibinde kalır.
  govde: { flexGrow: 0 },
  icerik: { paddingHorizontal: 22, paddingTop: 12, paddingBottom: 20, gap: 16 },
  ustSatir: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  baslik: { ...baslikStili(24), color: renk.metin },
  kapat: { width: 36, height: 36, borderRadius: 11, backgroundColor: renk.yuzey, alignItems: 'center', justifyContent: 'center' },
  // Kenar hep 2 px (saydam): odakta yalnız rengi değişir, alan zıplamaz.
  tutarKutu: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 18, backgroundColor: renk.yuzey, borderWidth: 2, borderColor: 'transparent' },
  // #1198 KK2: yalnız salt-okunurda (kanvas 25f) rakam ile "₺ TRY" düz metni taban çizgisine hizalı; 25b'de düğme ortada kalır.
  tutarKutuSalt: { alignItems: 'baseline' },
  tutarOdak: { borderColor: ODAK },
  // #1143: minWidth 0 — web'de 36 px yazılı girdinin tarayıcı genişliği satırdan büyük; küçülmezse otomatik odak gövdeyi yatay kaydırıyor.
  tutarGirdi: { flex: 1, minWidth: 0, ...baslikStili(36), color: renk.metin, paddingVertical: 0 },
  paraDugme: { height: 36, paddingHorizontal: 12, borderRadius: 11, backgroundColor: renk.zemin, justifyContent: 'center' },
  paraMetin: { fontFamily: yazi.ekstra, fontSize: 14, color: renk.ana },
  // #1178 KK2 · KK6: salt-okunur düz metinler (13/800 ikincil).
  paraSalt: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.ikincil },
  saltDeger: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.ikincil },
  // #1200 KK1 (kanvas 25f-C): salt-okunurda tutar kutusu ile kur satırı arası 8 (formda grupta yalnız kutu var).
  tutarGrubu: { gap: 8 },
  /** Yalnız web: görünmez ama ekran okuyucunun okuduğu alan (okunuş metni ve çıkış duyurusu; #1250 KK3: tek stil). */
  webOkunus: { position: 'absolute', width: 1, height: 1, margin: -1, padding: 0, borderWidth: 0, overflow: 'hidden' },
  kurSalt: { fontFamily: yazi.yari, fontSize: 13, color: renk.ikincil, paddingHorizontal: 2 },
  kurSatiri: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kurEtiket: { fontFamily: yazi.kalin, fontSize: 14, color: renk.metin },
  kurGirdi: { width: 96, height: 40, paddingHorizontal: 12, borderRadius: 12, backgroundColor: renk.yuzey, fontFamily: yazi.kalin, fontSize: 15, color: renk.metin },
  // Web: kenar hep 2 px (saydam), odakta yalnız rengi değişir; yazı yerinde kalsın diye dolgu 2 px az.
  kurGirdiWeb: { borderWidth: 2, borderColor: 'transparent', paddingHorizontal: 10 },
  webOdak: { borderColor: ODAK },
  kurSonuc: { flex: 1, textAlign: 'right', fontFamily: yazi.ekstra, fontSize: 14, color: renk.ikincil },
  aciklamaGrubu: { gap: 8 },
  aciklamaSalt: { fontFamily: yazi.kalin, fontSize: 16, color: renk.metin, paddingHorizontal: 2 },
  kategoriSalt: { alignSelf: 'flex-start', height: 30, paddingLeft: 8, paddingRight: 10, borderRadius: 10, backgroundColor: renk.yuzey, flexDirection: 'row', alignItems: 'center', gap: 5 },
  aciklama: { height: 46, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1.5, borderColor: renk.ayrac, backgroundColor: renk.zemin, fontFamily: yazi.yari, fontSize: 15, color: renk.metin },
  // Kenar 1,5 → 2 px: yazı kaymasın diye dolgu 0,5 px az.
  aciklamaOdak: { borderWidth: 2, borderColor: ODAK, paddingHorizontal: 13.5 },
  ciplar: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // Android hitSlop'u ScrollView sınırında keser: dikeyde 5'er px dolgu + eşit negatif kenar (çip 34 + 10 = 44 pt, yerleşim aynı).
  kategoriKaydirici: { marginVertical: -5 },
  kategoriSatiri: { gap: 6, paddingVertical: 5 },
  kategoriCip: { height: 34, paddingLeft: 8, paddingRight: 10, borderRadius: 10, backgroundColor: renk.yuzey, flexDirection: 'row', alignItems: 'center', gap: 5 },
  kategoriCipSecili: { backgroundColor: renk.ana },
  kategoriMetin: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.ana },
  durak: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 12, backgroundColor: KREM },
  durakMetin: { flex: 1, fontFamily: yazi.kalin, fontSize: 13, color: renk.metin },
  durakEtiket: { fontFamily: yazi.normal, color: renk.ikincil },
  degistir: { fontFamily: yazi.ekstra, fontSize: 13, color: renk.ana },
  secimListesi: { borderRadius: 14, borderWidth: 1.5, borderColor: renk.ayrac, overflow: 'hidden' },
  secimSatiri: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: renk.ayrac },
  secimMetin: { flex: 1, fontFamily: yazi.kalin, fontSize: 14, color: renk.metin },
  satir: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  satirSalt: { minHeight: 34 },
  odeyenSalt: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '65%' },
  // #1179 KK1: "Ödeyen" ve "Bölüşüm" aynı etiket (kanvas 25b: 14 px / 800).
  etiket: { fontFamily: yazi.ekstra, fontSize: 14, color: renk.metin },
  // Salt-okunur ödeyen (kanvas 25f): düz satır, ad Gece.
  odeyenSaltAd: { fontFamily: yazi.ekstra, fontSize: 14, color: renk.metin, flexShrink: 1 },
  // #1189 KK1 (kanvas 25b): 44 px, köşe 12, avatar 26 (harf 12), aralık 6, dolgu 9/12.
  // #1210 KK2: minHeight; büyük yazı boyutunda düğme uzar, ad kırpılmaz.
  odeyenDugme: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingLeft: 9, paddingRight: 12, borderRadius: 12, backgroundColor: renk.yuzey, maxWidth: '65%' },
  odeyenDugmeAd: { fontFamily: yazi.ekstra, fontSize: 14, color: renk.ana, flexShrink: 1 },
  kisi: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  kisiSec: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  kisiAd: { flex: 1, fontFamily: yazi.kalin, fontSize: 15, color: renk.metin },
  kisiPay: { fontFamily: yazi.ekstra, fontSize: 14, color: renk.metin },
  // #1189 KK2 (kanvas 25b): düzenlenebilir formda ad 14/800, pay 13/800 ikincil. Salt-okunur (25f) 15/700 ve 14/800 kalır.
  kisiAdForm: { fontFamily: yazi.ekstra, fontSize: 14 },
  kisiPayForm: { fontSize: 13, color: renk.ikincil },
  payAdedi: { fontFamily: yazi.yari, fontSize: 12, color: renk.ikincil },
  kisiGirdi: { width: 96, height: 38, paddingHorizontal: 10, borderRadius: 11, backgroundColor: renk.yuzey, fontFamily: yazi.kalin, fontSize: 15, color: renk.metin, textAlign: 'right' },
  kisiGirdiWeb: { borderWidth: 2, borderColor: 'transparent', paddingHorizontal: 8 },
  // hitSlop ebeveyn dışına taşıyor; arka plan, `testID` ya da `collapsable={false}` eklenirse Android'de alan küçülür.
  agirlik: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  agirlikDugme: { width: 30, height: 30, borderRadius: 9, backgroundColor: renk.yuzey, alignItems: 'center', justifyContent: 'center' },
  agirlikIsaret: { fontFamily: yazi.ekstra, fontSize: 16, color: renk.ana },
  agirlikSayi: { minWidth: 18, textAlign: 'center', fontFamily: yazi.ekstra, fontSize: 14, color: renk.metin },
  kutu: { width: 22, height: 22, borderRadius: 7, borderWidth: 2, borderColor: renk.ayrac, alignItems: 'center', justifyContent: 'center' },
  kutuSecili: { backgroundColor: renk.ana, borderColor: renk.ana },
  ipucu: { fontFamily: yazi.yari, fontSize: 12, color: renk.ikincil },
  fisOnizleme: { height: 140, borderRadius: 14, backgroundColor: renk.yuzey },
  altCubuk: { borderTopWidth: 1, borderTopColor: renk.ayrac, backgroundColor: renk.zemin, paddingTop: 10, paddingHorizontal: 22, gap: 8 },
  neden: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nedenMetin: { flex: 1, fontFamily: yazi.yari, fontSize: 13, color: NEDEN },
  altSatir: { flexDirection: 'row', gap: 8 },
  fisDugme: { width: 48, height: 48, borderRadius: 14, backgroundColor: renk.yuzey, alignItems: 'center', justifyContent: 'center' },
  fisVar: { backgroundColor: renk.basariZemin },
  kaydet: { flex: 1, height: 48, borderRadius: 12, backgroundColor: renk.ana, alignItems: 'center', justifyContent: 'center' },
  kaydetMetin: { fontFamily: yazi.ekstra, fontSize: 15, color: renk.zemin },
  sil: { fontFamily: yazi.ekstra, fontSize: 14, color: renk.uyari },
});
