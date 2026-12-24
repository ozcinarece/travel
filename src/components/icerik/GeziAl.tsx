// #143 KK5 · #144 KK2: "Seyahatime al" akışı — alt sayfa (`SeyahatimeAl`), aktarım ve dönüş. Gezi sayfası ile Kaydettiklerim'deki
// gezi satırı aynı akışı kullanır; Kaydettiklerim yalnız slug bilir (`GeziAlYukleyici` detayı yükler). #193: "Yeni seyahat"
// sihirbaza gitmez — seyahat ve plan tek işlemde açılır (KK2–KK3). Dönüş: plan → o seyahatin Plan sekmesi, eklenen ilk gün
// seçili ve kısa bildirim (KK4 · KK7). Keşfet'e gidilmez. #408 KK6: "Yalnız mekanlar" yolu kalktı (tek durak satırın "+"sıyla).
// #1095 (kanvas 19d · 19e): arkadaşla gelişte seçim "Kimlerle?" satırında (`useKimlerle`, "Bunu seç" çekmecesiyle aynı kanca);
// davet yalnız yeni seyahatte seçili kişilere gider, ardından "{Gezi} hazır" çekmecesi (`DavetGonderildi`) açılır; "Geziye git"
// Plan'a döner. Kesikli "+" (davet linki) seçiliyse seyahat açılınca link paylaşımı da açılır (önce "{Gezi} hazır", kişi yoksa
// doğrudan; web'de kendiliğinden açılmaz). Google'a yeni istek yok.
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { DavetGonderildi } from '@/components/davet/DavetGonderildi';
import { ProfilOnayi } from '@/components/davet/ProfilOnayi';
import { HareketliModal } from '@/components/ui/HareketliModal';
import { Buton } from '@/components/ui/Buton';
import { useArkadaslarim } from '@/features/arkadaslar/sorgular';
import type { AktarmaPlani } from '@/features/icerik/aktar';
import { useGeziAktar, useGezidenSeyahatAc } from '@/features/icerik/aktarSorgu';
import { useIcerikCanli } from '@/features/icerik/fotolar';
import { useDavetPaylas } from '@/features/davet/paylas';
import { davetHataMetni, kisiDurumu, useDavetGonder, useGonderilenDavetler } from '@/features/davet/uygulamaIci';
import { eklemeHatasi, hepsiListedeBilgisi, type EklemeDurumu } from '@/features/ekleme/eklemeDurumu';
import { giristekiler, useKimlerle, type KimlerleKisi } from '@/features/geziKur/kimlerle';
import { useGezi } from '@/features/icerik/sorgular';
import { hedefSeyahatler, varsayilanHedef } from '@/features/icerik/yerEkle';
import { useSeyahat, useSeyahatler } from '@/features/seyahatler/sorgular';
import { t } from '@/i18n';
import type { GeziDetay, GeziDuragi } from '@/lib/tipler';
import { renk, yazi } from '@/theme';

import { SeyahatimeAl, type AlSecenegi, type YeniSeyahatIstegi } from './SeyahatimeAl';

type Props = {
  /** #921: üst bileşen kapanış hareketi için sayfayı çizili tutar; `false` iken solarak kapanır. */
  acik?: boolean;
  gezi: GeziDetay;
  kimlik: (d: GeziDuragi) => string | null;
  /** Açılışta seçili seyahat; verilmezse aynı şehirdeki en yakın tarihli. */
  ilkHedefId?: string | null;
  onKapat: () => void;
  /** Gezi sayfası kendini Program'la değiştirir; sekmeden açılınca Program üstüne itilir. */
  gecis?: 'replace' | 'push';
  /** #681 KK1: "Değiştir" — seçici açık gelir; seçilen seyahat çağırana bildirilir. */
  seciciAcik?: boolean;
  onSeyahatSec?: (seyahatId: string) => void;
  /**
   * #1058 (#574): "Nasıl bir gezi?"de seçili yol arkadaşları (virgüllü kimlikler). Yalnız yeni seyahat açılınca onlara uygulama
   * içi davet gider (sihirbazdaki gibi); mevcut seyahate alınınca davet yok. Davet düşerse seyahat yine açılır, genel hata söylenir.
   * #1095: kişiler "Yeni seyahat"teki "Kimlerle?" satırında seçili gelir ve değiştirilebilir; davet satırda seçili olanlara gider.
   */
  arkadas?: string;
};

/** #118 KK4: hiçbir şey eklenmediyse sebep (ilk çözülemeyen mekan ya da "hepsi zaten listende"). */
/** #118 KK4 → #388: hiçbir şey eklenmediyse sebep. Hepsi zaten listedeyse bilgi (KK3); sunucunun ham sebebi gösterilmez (KK2). */
function eklenmediSebebi(cozumsuzler: { ad: string; sebep: string }[]): EklemeDurumu {
  const ilkHata = cozumsuzler[0];
  if (!ilkHata) return hepsiListedeBilgisi();
  // #388 inceleme: hiç eklenmediyse yalnız ilk cümle (mekan adıyla ikinci cümle tekrar ediyordu).
  if (ilkHata.sebep === 'bulunamadi') return { metin: t('gezi.hicEklenmedi'), tur: 'hata' };
  return { metin: t('anasayfa.ekleHata'), tur: 'hata' };
}

type Hedef = Parameters<typeof router.push>[0];
/** Seyahat verisi gelmeden `useDavetPaylas`'a verilen boş seyahat ("Bunu seç" çekmecesindeki gibi). */
const BOS_SEYAHAT = { id: '', invite_token: '', city_label: '' };
/** "Bunu seç" çekmecesiyle aynı: kayan sayfa yerine oturunca paylaşım. */
const OTOMATIK_PAYLASIM_MS = 400;

export function GeziAl({ acik = true, gezi, kimlik, ilkHedefId, onKapat, gecis = 'replace', seciciAcik, onSeyahatSec, arkadas }: Props) {
  const seyahatler = useSeyahatler();
  const hedefler = useMemo(() => hedefSeyahatler(seyahatler.data), [seyahatler.data]);
  const ilk = ilkHedefId !== undefined ? ilkHedefId : (varsayilanHedef(hedefler, gezi.sehirler?.ad)?.id ?? null);
  const aktar = useGeziAktar();
  const yeni = useGezidenSeyahatAc();
  const [hata, setHata] = useState<EklemeDurumu | null>(null);
  // KK3: "plan kuruldu" süresi sayfanın açılışından ölçülür (sihirbazla aynı).
  const [acilis] = useState(() => Date.now());
  const davetGonder = useDavetGonder();
  // #1095 KK1: "Kimlerle?" seçimi; girişteki kişiler seçili gelir. Yalnız birlikte gezilen, misafir olmayan kişiler (sunucu biri
  // tutmazsa hiçbirini yazmaz). Arkadaşsız gelişte satır yok.
  const kimlerle = useKimlerle(arkadas);
  const arkadasla = giristekiler(arkadas).length > 0;
  // #1112 KK2: aynı sorgu (`useKimlerle` de okur); yüklenirken "Seyahati aç" meşgul. `isLoading`: çevrimdışı duraklayan sorgu düğmeyi sonsuz meşgul tutmaz (bağlantı yok ipucu görünür). Hata hâlinde girişteki kimliklerle davet gider (#1083 KK7).
  const kisilerYukleniyor = useArkadaslarim().isLoading;
  // Kanvas 19d: kesikli "+" (davet linki; "Bunu seç" çekmecesindeki gibi).
  const [davet, setDavet] = useState(false);
  // KK3: davet gittiyse "{Gezi} hazır" çekmecesi; "Geziye git" Plan'a döner. `link`: "+" seçiliydi, paylaşım kendiliğinden açılır.
  const [gonderildi, setGonderildi] = useState<{ id: string; kisiler: KimlerleKisi[]; hedef: Hedef; link: boolean } | null>(null);
  // "+" seçili ama uygulama içi davet gitmedi: Plan'a geçmeden önce link paylaşımı.
  const [linkIcin, setLinkIcin] = useState<{ id: string; hedef: Hedef } | null>(null);
  /** Davet gittiyse gidenler; gitmediyse (kimse yok ya da hata) boş. */
  const davetEt = async (seyahatId: string): Promise<KimlerleKisi[]> => {
    if (!arkadasla) return [];
    const kisiler = kimlerle.secilenler;
    // #1083 KK7: kimlikler `kimlerleSecilenIdleri`'nden; arkadaş listesi henüz gelmediyse girişteki kişiler atlanmaz.
    const idler = kimlerle.secilenIdleri;
    if (idler.length === 0) return [];
    try {
      await davetGonder.mutateAsync({ tripId: seyahatId, kisiler: idler });
      return kisiler;
    } catch (e) {
      // #1268 KK1: ret beklemesi kendi metniyle.
      Alert.alert(t('genel.hataBaslik'), davetHataMetni(e));
      return [];
    }
  };

  const git = (hedef: Hedef) => {
    if (gecis === 'replace') router.replace(hedef);
    else router.push(hedef);
  };

  // Aktarım sonrası Plan, eklenen ilk gün seçili; saatler Plan açılınca yeniden hesaplanır.
  const al = async (seyahatId: string, plan: AktarmaPlani, secenek: AlSecenegi, ekGunler?: string[]) => {
    setHata(null);
    try {
      const sonuc = await aktar.mutateAsync({ seyahatId, geziId: gezi.id, sehirAdi: gezi.sehirler?.ad ?? '', plan, secenek, gunler: gezi.gezi_gunleri, ekGunler });
      // #118 KK4: sessiz başarısızlık yok — hiçbir şey eklenmediyse sayfa açık kalır ve sebep söylenir.
      if (sonuc.eklenenMekan === 0 && sonuc.eklenenDurak === 0) {
        setHata(eklenmediSebebi(sonuc.cozumsuzler));
        return;
      }
      onKapat();
      git({
        pathname: '/seyahat/[id]/(sekmeler)/program',
        params: { id: seyahatId, eklenenDurak: String(sonuc.eklenenDurak), eklenenMekan: String(sonuc.eklenenMekan + sonuc.zatenVar), atlanan: String(sonuc.cozumsuz), ...(sonuc.ilkGunIndex !== null ? { gun: String(sonuc.ilkGunIndex) } : {}) },
      });
    } catch (e) {
      setHata(eklemeHatasi(e, 'gezi-al', () => void al(seyahatId, plan, secenek, ekGunler)));
    }
  };
  // KK2–KK4: yeni seyahat akışın içinde; bitince Plan (1. gün).
  const yeniSeyahat = async (istek: YeniSeyahatIstegi) => {
    setHata(null);
    try {
      const sonuc = await yeni.mutateAsync({ gezi, ...istek, baslangicAni: acilis });
      if (!sonuc.seyahatId) {
        setHata(eklenmediSebebi(sonuc.cozumsuzler));
        return;
      }
      const hedef = {
        pathname: '/seyahat/[id]/(sekmeler)/program',
        params: { id: sonuc.seyahatId, gun: '1', eklenenGun: String(sonuc.gun), eklenenDurak: String(sonuc.eklenenDurak), atlanan: String(sonuc.cozumsuz) },
      } as const;
      const gidenler = await davetEt(sonuc.seyahatId);
      // Web'de tarayıcı paylaşımı dokunuş ister: kendiliğinden açılmaz ("Linki de paylaş" hazır kalır).
      const link = arkadasla && davet && Platform.OS !== 'web';
      if (gidenler.length > 0) {
        setGonderildi({ id: sonuc.seyahatId, kisiler: gidenler, hedef, link });
        return;
      }
      if (link) {
        setLinkIcin({ id: sonuc.seyahatId, hedef });
        return;
      }
      onKapat();
      git(hedef);
    } catch (e) {
      setHata(eklemeHatasi(e, 'gezi-al-yeni', () => void yeniSeyahat(istek)));
    }
  };
  if (gonderildi) {
    return (
      <GeziHazir
        acik={acik}
        gezi={gezi.baslik}
        seyahatId={gonderildi.id}
        kisiler={gonderildi.kisiler}
        otomatikLink={gonderildi.link}
        onGeziyeGit={() => {
          onKapat();
          git(gonderildi.hedef);
        }}
      />
    );
  }
  if (linkIcin) {
    return (
      <LinkPaylasimi
        seyahatId={linkIcin.id}
        onBitti={() => {
          onKapat();
          git(linkIcin.hedef);
        }}
      />
    );
  }
  return (
    <SeyahatimeAl
      acik={acik}
      gezi={gezi}
      seyahatler={hedefler}
      ilkHedefId={ilk}
      kimlik={kimlik}
      onKapat={onKapat}
      onAl={al}
      onYeni={yeniSeyahat}
      hata={hata}
      yukleniyor={seyahatler.isLoading}
      seciciAcik={seciciAcik}
      onSeyahatSec={onSeyahatSec}
      kimlerle={arkadasla ? { ...kimlerle, davet, onDavet: () => setDavet((d) => !d), yukleniyor: kisilerYukleniyor } : undefined}
    />
  );
}

/**
 * #1095 KK3: "{Gezi} hazır" çekmecesi ("Bunu seç" çekmecesindeki gibi): kişiler ve davet durumları; "Linki de paylaş" yeni
 * seyahatin davet linkiyle sistem paylaşımı (veri gelene kadar meşgul). Kapatmak da "Geziye git" gibi Plan'a döner.
 */
function GeziHazir({
  acik,
  gezi,
  seyahatId,
  kisiler,
  otomatikLink,
  onGeziyeGit,
}: {
  acik: boolean;
  gezi: string;
  seyahatId: string;
  kisiler: KimlerleKisi[];
  /** "+" seçiliydi: seyahat verisi gelince paylaşım bir kez kendiliğinden açılır. */
  otomatikLink: boolean;
  onGeziyeGit: () => void;
}) {
  const gonderilen = useGonderilenDavetler(seyahatId);
  const seyahat = useSeyahat(seyahatId);
  const link = useDavetPaylas(seyahat.data ?? BOS_SEYAHAT);
  // "Bunu seç" çekmecesi (#614 madde 1): çekmece kayarak açılırken iOS ikinci sayfa sunamaz; kısa bekleme, bir kez.
  const hazir = !!seyahat.data;
  const paylasRef = useRef(link.paylas);
  useEffect(() => {
    paylasRef.current = link.paylas;
  });
  const acildi = useRef(false);
  // #714 KK2: hata satırı yalnız link istendiyse ("+" seçiliydi ya da düğmeye basıldı).
  const [basildi, setBasildi] = useState(false);
  useEffect(() => {
    if (!otomatikLink || !hazir || acildi.current) return;
    acildi.current = true;
    const zaman = setTimeout(() => void paylasRef.current(), OTOMATIK_PAYLASIM_MS);
    return () => clearTimeout(zaman);
  }, [otomatikLink, hazir]);
  const durumlu = kisiler.map((k) => ({ ...k, durum: kisiDurumu(gonderilen.data?.get(k.id), false) }));
  return (
    <>
      <DavetGonderildi
        acik={acik}
        gezi={gezi}
        kisiler={durumlu}
        onGeziyeGit={onGeziyeGit}
        onKapat={onGeziyeGit}
        onLinkiPaylas={() => {
          setBasildi(true);
          if (seyahat.data) return void link.paylas();
          if (seyahat.isError) void seyahat.refetch();
        }}
        linkMesgul={!seyahat.data && !seyahat.isError}
        // #714 KK2: link istendiyse ve seyahat okunamadıysa hata düğmenin altında satır; yeniden basınca yeniden denenir.
        linkHatasi={(otomatikLink || basildi) && !seyahat.data && seyahat.isError ? t('davet.gonderildi.linkHatasi') : null}
      />
      {link.onayAcik ? <ProfilOnayi acik onKapat={link.onayKapat} onGonder={link.onayla} /> : null}
    </>
  );
}

/**
 * #1095: "+" seçili, uygulama içi davet gitmedi (kimse seçili değil ya da davet düştü): sayfa kapanır, yeni seyahatin davet
 * linkiyle paylaşım açılır; paylaşım (ya da profil onayı) bitince Plan açılır. Seyahat okunamazsa genel hata, yine Plan.
 */
function LinkPaylasimi({ seyahatId, onBitti }: { seyahatId: string; onBitti: () => void }) {
  const seyahat = useSeyahat(seyahatId);
  const bittiRef = useRef(onBitti);
  useEffect(() => {
    bittiRef.current = onBitti;
  });
  const bitti = useRef(false);
  const bitir = useCallback(() => {
    if (bitti.current) return;
    bitti.current = true;
    bittiRef.current();
  }, []);
  const link = useDavetPaylas(seyahat.data ?? BOS_SEYAHAT, bitir);
  const paylasRef = useRef(link.paylas);
  useEffect(() => {
    paylasRef.current = link.paylas;
  });
  const hazir = !!seyahat.data;
  const hatali = seyahat.isError;
  useEffect(() => {
    if (hatali) {
      Alert.alert(t('genel.hataBaslik'), t('genel.hataMetin'));
      bitir();
      return;
    }
    if (!hazir) return;
    // Sayfa solarak kapanırken iOS ikinci sayfa sunamaz; kısa bekleme.
    const zaman = setTimeout(() => void paylasRef.current().catch(bitir), OTOMATIK_PAYLASIM_MS);
    return () => clearTimeout(zaman);
  }, [hazir, hatali, bitir]);
  return link.onayAcik ? (
    <ProfilOnayi
      acik
      onKapat={() => {
        link.onayKapat();
        bitir();
      }}
      onGonder={link.onayla}
    />
  ) : null;
}

/** #144 KK2: slug'dan gezi detayı ve durakların Google kimlikleri yüklenir, sonra aynı alt sayfa. */
export function GeziAlYukleyici({ slug, onKapat, ilkHedefId }: { slug: string; onKapat: () => void; /** #181: seyahatin Gezi sayfasından açılınca o seyahat seçili. */ ilkHedefId?: string }) {
  const gezi = useGezi(slug);
  const duraklar = useMemo(() => gezi.data?.gezi_gunleri.flatMap((g) => g.gezi_duraklari) ?? [], [gezi.data]);
  // #172: yalnız Google kimlikleri gerekir — fotoğraf istenmez (places-light çağrılmaz).
  const canli = useIcerikCanli(duraklar, () => gezi.data?.sehirler?.ad ?? '', !!gezi.data, { foto: false });
  const kimlik = useCallback((d: GeziDuragi) => canli.data?.get(d.id)?.place_id ?? d.place_id ?? null, [canli.data]);
  if (gezi.data) return <GeziAl gezi={gezi.data} kimlik={kimlik} ilkHedefId={ilkHedefId} onKapat={onKapat} gecis="push" />;
  return (
    <HareketliModal visible onRequestClose={onKapat} tur="solma">
      <Pressable style={s.perde} onPress={onKapat} accessibilityLabel={t('genel.vazgec')}>
        <View style={s.kutu}>
          {gezi.isError ? (
            <>
              <Text style={s.hata}>{t('gezi.hata')}</Text>
              <Buton baslik={t('genel.geri')} tur="ikincil" onPress={onKapat} />
            </>
          ) : (
            <ActivityIndicator color={renk.ana} />
          )}
        </View>
      </Pressable>
    </HareketliModal>
  );
}

const s = StyleSheet.create({
  perde: { flex: 1, backgroundColor: 'rgba(14,20,48,0.5)', alignItems: 'center', justifyContent: 'center', padding: 40 },
  kutu: { minWidth: 120, padding: 24, borderRadius: 22, backgroundColor: renk.zemin, alignItems: 'center', gap: 12 },
  hata: { fontFamily: yazi.yari, fontSize: 13, color: renk.uyari, textAlign: 'center' },
});
