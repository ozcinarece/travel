// #800 Çanta v20: seyahat menüsü (⋯) › Çanta. Bu gezide ilk açılışta (çantam boşken) önce "Listemden doldur" (KK5) gelir; sonra
// Benim çantam (KK6). Başlıktaki ⋯ menüsü (#806 KK+T1) ve boş haldeki düğme doldurma sayfasını yeniden açar. Kişisel maddeler yalnız
// bana görünür. Parça 2: "Benim çantam / Ortak" seçici; ortak liste (KK7), "Kim getirecek?" (KK8), "Başkasına ver" (KK9). Ortak
// listeye ekleme ve atama sohbete düşmez (KK10).
// #806: doldurma sayfası gezi ve kullanıcı başına bir kez kendiliğinden gelir (KK3, bayrak veritabanında); tür dokunuşta yazılır
// (KK2). Ekran hataları alttaki koyu bantta, "Tekrar dene" ile (KK1, KK+T4, KK+P2-2). Ortak maddeyi silme ve "Başkasına ver" bantta
// 5 sn "Geri al" ile (KK+P2-1, KK+P2-3): işlem bant kapanınca yazılır (Listem'deki mekan çıkarma gibi, #387); Geri al basılırsa
// hiçbir şey yazılmaz, madde herkes için olduğu gibi (getiren ve "çantada" dahil) kalır.
// #817 (kanvas r40 `Canta_v21_*`): "Başkasına ver" yalnız verilecek biri varsa sunulur (KK2: tek kişilik gezide kaydırmada "Ver"
// ve uzun basma yok); çekmece "Kime verilsin?" (KK3).
// #869 (kanvas r39 `Canta_v28_Benim` · `Canta_v28_HizliEkle`, not `nProf28`): başlık gezi adı, "18–20 Eylül · türler", "N / M
// hazır" ve ince çubuk; alt çizgili sekmeler "Benim çantam (N) · Ortak liste (N)" (KK8). Satırdaki "↗ Ortak" maddeyi benim
// adıma ortak listeye geçirir; bantta "{ad} ortağa geçti · Geri al" (5 sn; işlem bant kapanınca yazılır). "+ Eşya ekle" ve ortak
// listedeki ekleme Hızlı ekle'yi açar (KK9). Başlıktaki ⋯ menüsü kanvasta yok: "Listemden doldur" (ve gezinin türü) ilk
// açılışta, boş haldeki düğmede ve başlığın "tarih · türler" satırına dokununca açılır.
// #932 KK11 (kanvas r46 `Canta_v36_GeziArti`): Benim çantam'da kategori bandının artısı bandın altında satır içi kutuyu açar.
// Eklenen eşya bu gezinin çantasına (işaretsiz) ve Eşya listeme bu gezinin türüyle girer (aynı adlı eşya listede varsa o
// kullanılır, ikinci kez yazılmaz). Aynı ad bu kategoride çantada varsa eklenmez, mevcut satır vurgulanır (KK10).
// #968 (kanvas r47 `Canta_v37_Ortak` · `Canta_v37_KimGetirecek`): ortak liste Benim çantam düzeninde; bant artısı ortak listeye o
// kategoride, üstlenilmemiş ekler (KK1). "Sen ⌄" hapı "Kim getirecek?"i açar; seçim hemen atanmış görünür, bantta 5 sn "Ayşe'ye
// verildi · Geri al" (işlem bant kapanınca yazılır, KK4). Başkasının üstlendiğini yalnız o kişi ya da gezi yöneticisi değiştirir
// (KK5; veritabanında `canta_maddeleri_ustlenen_yetkisi`). Bildirim kanalı yok (KK6 ayrı iş).
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';

import { BenimCantam } from '@/components/canta/BenimCantam';
import { CantaBandi, CantaBasligiV28, CantaSekmeleri, type CantaKipi } from '@/components/canta/CantaParcalari';
import { HizliEkle, type YeniEsya } from '@/components/canta/HizliEkle';
import { useBandKorumasi, useKategoriyeEkle } from '@/components/canta/KategoriyeEkle';
import { BaskasinaVerSayfasi, KimGetirecekSayfasi, OrtakSayfasi } from '@/components/canta/KimGetirecek';
import { ListedenDoldur } from '@/components/canta/ListedenDoldur';
import { OrtakListe } from '@/components/canta/OrtakListe';
import { SeyahatYukleme } from '@/components/seyahatler/SeyahatYukleme';
import {
  adAnahtari,
  adaGoreTekil,
  cantaAltSatiri,
  cantaKisileri,
  CIFT_DOKUNUS_MS,
  ETIKETLER,
  GECICI_ONEK,
  getirenAyrildi,
  getireniDegistirebilir,
  ilerleme,
  kategorideAyni,
  kategoriGruplari,
  ortakGruplari,
  ortakKategorili,
  ortakOzeti,
  ortakSilinebilir,
  ustlendiklerim,
  ustlenmeSayilari,
  type CantaMaddesi,
  type Esya,
  type OzelKategori,
  type UyanEsya,
} from '@/features/canta/canta';
import {
  useBaskasinaVer,
  useCantam,
  useCantaTuru,
  useCantaTuruKaydet,
  useDoldurmaGosterildi,
  useDoldurmaGosterildiYaz,
  useEsyaKaydet,
  useEsyalar,
  useMaddeCikar,
  useMaddeIsaretle,
  useMaddeleriEkle,
  useOrtak,
  useOrtakEkle,
  useOrtakGuncelle,
  useOrtakSil,
  useOrtakUstlen,
  useOrtagaGec,
  useOzelKategoriler,
  UstlenildiHatasi,
} from '@/features/canta/sorgular';
import { GERI_AL_MS, useGeriAlinabilirIslem } from '@/features/mekanlar/geriAlinabilirSil';
import { useUyeler } from '@/features/mekanlar/sorgular';
import { cantamaGit, useCantamaGitKilidi } from '@/features/profil/cantamaGit';
import { useSeyahatId } from '@/features/seyahatler/baglam';
import { useSeyahat } from '@/features/seyahatler/sorgular';
import { seyahatAdi } from '@/features/sihirbaz/sihirbaz';
import { t } from '@/i18n';
import { kisiYonelmeEkli } from '@/lib/ek';
import { useOturum } from '@/lib/oturum';
import type { Seyahat, Uye } from '@/lib/tipler';
import { cantaV20 } from '@/theme';

export default function CantaEkrani() {
  // #957 KK1: "Eşya listeme git" kilidi çanta yeniden odaklanınca açılır.
  useCantamaGitKilidi();
  const id = useSeyahatId();
  const { session } = useOturum();
  const seyahat = useSeyahat(id);
  const cantam = useCantam(id);
  const ortak = useOrtak(id);
  const uyeler = useUyeler(id);
  const tur = useCantaTuru(id);
  const ozel = useOzelKategoriler();
  const gosterildi = useDoldurmaGosterildi(id);
  if (!id || !seyahat.data || !cantam.data || !ortak.data || !uyeler.data || !tur.data || !ozel.data || gosterildi.data === undefined) {
    return <SeyahatYukleme sorgular={[seyahat, cantam, ortak, uyeler, tur, ozel, gosterildi]} kimlikYok={!id} />;
  }
  return (
    <Canta
      key={id}
      seyahat={seyahat.data}
      maddeler={cantam.data}
      ortak={ortak.data}
      uyeler={uyeler.data}
      benId={session?.user.id}
      turler={tur.data}
      ozelKategoriler={ozel.data}
      doldurmaGosterildi={gosterildi.data}
    />
  );
}

type Kip = 'doldur' | 'hizli' | CantaKipi;

type Props = {
  seyahat: Seyahat;
  maddeler: CantaMaddesi[];
  ortak: CantaMaddesi[];
  uyeler: Uye[];
  benId: string | undefined;
  turler: string[];
  ozelKategoriler: OzelKategori[];
  /** #806 KK3: doldurma sayfası bu gezide bana daha önce kendiliğinden gösterildi mi. */
  doldurmaGosterildi: boolean;
};

/**
 * Bantta "Geri al" ile bekleyen işlem: ortak maddeyi silme, "Başkasına ver", (#869 KK8) "↗ Ortak" ya da (#968 KK4) "Kim
 * getirecek?" ataması (`kisiId` boş = üstlenilmedi).
 */
type Bekleyen =
  | { metin: string; tip: 'sil'; madde: CantaMaddesi }
  | { metin: string; tip: 'ver'; madde: CantaMaddesi; kisiId: string }
  | { metin: string; tip: 'ata'; madde: CantaMaddesi; kisiId: string | null }
  | { metin: string; tip: 'ortaga'; madde: CantaMaddesi };
/**
 * Ekran hatası: bantta metin ve (varsa) "Tekrar dene". `sureli`: (#968 KK5) eylemsiz bilgi bandı, 5 sn sonra kendiliğinden kapanır
 * ("Mert getiriyor · yalnız Mert ya da gezi yöneticisi değiştirebilir").
 */
type Hata = { metin: string; tekrar?: () => void; olay: number; sureli?: boolean };

const YUZ_RENKLERI = { ben: cantaV20.ben, palet: cantaV20.yuzler };

function Canta({ seyahat, maddeler: sunucuMaddeler, ortak: sunucuOrtak, uyeler, benId, turler, ozelKategoriler, doldurmaGosterildi }: Props) {
  const esyalar = useEsyalar();
  const turKaydet = useCantaTuruKaydet(seyahat.id);
  const ekle = useMaddeleriEkle(seyahat.id);
  const isaretleMaddesi = useMaddeIsaretle(seyahat.id);
  const cikar = useMaddeCikar(seyahat.id);
  const esyaKaydet = useEsyaKaydet();
  const ortakEkle = useOrtakEkle(seyahat.id);
  const ortakGuncelle = useOrtakGuncelle(seyahat.id);
  const qc = useQueryClient();
  const ortakSil = useOrtakSil(seyahat.id);
  const ortakUstlen = useOrtakUstlen(seyahat.id);
  const baskasinaVer = useBaskasinaVer(seyahat.id);
  const ortagaGec = useOrtagaGec(seyahat.id);
  const gosterildiYaz = useDoldurmaGosterildiYaz(seyahat.id);
  // KK5 · #806 KK3: doldurma sayfası bu gezide bana yalnız ilk açılışta (çantam boşken) kendiliğinden gelir. İlk açılışta bayrak
  // yazılır (çanta doluyken de: ilk açılış geçti); sonra çanta boşalsa da gelmez, ⋯ menüsünden ya da boş haldeki düğmeden açılır.
  const [ilkKip] = useState<Kip>(() => (!doldurmaGosterildi && sunucuMaddeler.length === 0 ? 'doldur' : 'benim'));
  const [kip, setKip] = useState<Kip>(ilkKip);
  const [bayrakYazilacak] = useState(!doldurmaGosterildi);
  const gosterildiMutate = gosterildiYaz.mutate;
  useEffect(() => {
    if (bayrakYazilacak) gosterildiMutate();
  }, [bayrakYazilacak, gosterildiMutate]);
  // Doldurma ve Hızlı ekle sayfasından dönülecek sekme.
  const [sekme, setSekme] = useState<CantaKipi>('benim');
  // #869 KK8: "Profil listenden otomatik doldu" yalnız ilk açılışta, doldurma bu açılışta eşya eklediyse.
  const [otomatikDoldu, setOtomatikDoldu] = useState(false);
  // Hızlı ekle her açılışta yeniden kurulur (kutu boş, "az önce eklendi" boş).
  const [hizliAnahtar, setHizliAnahtar] = useState(0);
  // Ekran hatası (alttaki koyu bant).
  const [hata, setHataDurumu] = useState<Hata | null>(null);
  // KK8: "Ortak listeye ekle" / satıra dokununca "Kim getirecek?" (`anahtar` her açılışta sayfayı yeniden kurar).
  const [ortakSayfa, setOrtakSayfa] = useState<{ anahtar: number; madde: CantaMaddesi | null } | null>(null);
  const [ortakHata, setOrtakHata] = useState<string | null>(null);
  // KK9: "Başkasına ver" seçimi açık olan madde.
  const [verilecek, setVerilecek] = useState<CantaMaddesi | null>(null);
  // #968 KK4: "Kim getirecek?" açık olan madde.
  const [kimGetirecek, setKimGetirecek] = useState<CantaMaddesi | null>(null);
  const gonderiliyor = useRef(false);
  // #1053 KK5: az önce boşaltılan ortak eşya; "Ben getiririm"i `CIFT_DOKUNUS_MS` boyunca kapalı.
  const [yeniBosalan, setYeniBosalan] = useState<string | null>(null);
  useEffect(() => {
    if (!yeniBosalan) return;
    const z = setTimeout(() => setYeniBosalan(null), CIFT_DOKUNUS_MS);
    return () => clearTimeout(z);
  }, [yeniBosalan]);

  const hataGoster = (tekrar?: () => void, metin = t('canta.bant.kaydedilemedi'), sureli?: boolean) => setHataDurumu({ metin, tekrar, olay: Date.now(), sureli });
  const hataKapat = () => setHataDurumu(null);
  // #968 KK5: süreli bilgi bandı 5 sn sonra kapanır (yerine başka bant geldiyse ona dokunmaz).
  useEffect(() => {
    if (!hata?.sureli) return;
    const olay = hata.olay;
    const z = setTimeout(() => setHataDurumu((h) => (h?.olay === olay ? null : h)), GERI_AL_MS);
    return () => clearTimeout(z);
  }, [hata]);

  // KK+P2-1 / KK+P2-3: bant kapanınca (5 sn, ekrandan çıkış, arka plan ya da ikinci işlem) yazılır.
  const yaz = (b: Bekleyen) => {
    const tekrar = () => yaz(b);
    if (b.tip === 'sil') {
      ortakSil.mutate(b.madde.id, {
        onError: (e) => {
          // #993 KK4: liste eskiyken başkası üstlendiyse satır geri gelir, bantta kimin getirdiği (tekrar denenmez).
          if (e instanceof UstlenildiHatasi && e.getiren_id) hataGoster(undefined, t('canta.v37.kimGetiriyor', { kisi: kisiAdi(e.getiren_id) }), true);
          else hataGoster(tekrar);
        },
      });
    } else if (b.tip === 'ortaga') {
      ortagaGec.mutate(b.madde, { onError: () => hataGoster(tekrar) });
    } else if (b.tip === 'ata') {
      // #968 KK5: bu arada başkası değiştirdiyse (yetki 42501) tekrar denenmez; liste yenilenir (mutasyonun `onSettled`'ı), satır
      // bugünkü getireniyle görünür.
      ortakGuncelle.mutate(
        { id: b.madde.id, getiren_id: b.kisiId },
        {
          onError: (e) => {
            if ((e as { code?: string } | null)?.code !== '42501') hataGoster(tekrar);
          },
        },
      );
    } else if (b.madde.kapsam === 'ortak') {
      ortakGuncelle.mutate({ id: b.madde.id, getiren_id: b.kisiId }, { onError: () => hataGoster(tekrar) });
    } else {
      baskasinaVer.mutate({ id: b.madde.id, getiren_id: b.kisiId }, { onError: () => hataGoster(tekrar) });
    }
  };
  const islem = useGeriAlinabilirIslem<Bekleyen>(seyahat.id, yaz);
  const bekleyen = islem.bekleyen;
  const bekleyenBaslat = (b: Bekleyen) => {
    hataKapat();
    islem.baslat(b);
  };
  // Bant açıkken (ve yazılırken) ekranda işlem yapılmış gibi: silinen ve verilen kişisel madde düşer, devredilen ortak maddenin
  // getireni değişir.
  const gizli = new Set<string>();
  if (bekleyen && (bekleyen.tip === 'sil' || (bekleyen.tip !== 'ata' && bekleyen.madde.kapsam === 'kisisel'))) gizli.add(bekleyen.madde.id);
  if (ortakSil.isPending && ortakSil.variables) gizli.add(ortakSil.variables);
  if (baskasinaVer.isPending && baskasinaVer.variables) gizli.add(baskasinaVer.variables.id);
  if (ortagaGec.isPending && ortagaGec.variables) gizli.add(ortagaGec.variables.id);
  const maddeler = gizli.size ? sunucuMaddeler.filter((m) => !gizli.has(m.id)) : sunucuMaddeler;
  // #869 KK8: "↗ Ortak" bandı açıkken (ve yazılırken) madde ortak listede benim adıma görünür (özel kategori düşer).
  const gecen = bekleyen?.tip === 'ortaga' ? bekleyen.madde : ortagaGec.isPending ? ortagaGec.variables : undefined;
  const ortak = [
    ...sunucuOrtak
      .filter((m) => !gizli.has(m.id))
      .map((m) => ((bekleyen?.tip === 'ver' || bekleyen?.tip === 'ata') && bekleyen.madde.id === m.id ? { ...m, getiren_id: bekleyen.kisiId, cantada: false } : m)),
    // Geçici satır (`GECICI_ONEK`): gerçek kimlik yazılınca gelir; o zamana kadar satır etkileşimsiz. Özel kategori "Diğer" olur
    // (veritabanıyla aynı).
    ...(gecen && benId
      ? [{ ...gecen, id: `${GECICI_ONEK}${gecen.id}`, kapsam: 'ortak' as const, sahip_id: null, getiren_id: benId, kategori: gecen.kategori ?? 'diger', kategori_id: null, esya_id: null }]
      : []),
  ];
  // "Profilime de kaydet": listeye yazılan eşya (madde eklenemezse yeniden denemede listeye ikinci kez yazılmasın).
  const kaydedilenEsya = useRef<{ ad: string; id: string } | null>(null);
  const geziAdi = seyahatAdi(seyahat);
  const kisiler = cantaKisileri(uyeler, benId, YUZ_RENKLERI);
  // KK9: verilecek kişiler — ben ve (ortak maddede) bugünkü getiren hariç. #817 KK2: kimse yoksa "Ver" sunulmaz.
  const verAdaylari = (m: CantaMaddesi | null) => kisiler.filter((k) => !k.ben && k.id !== m?.getiren_id);
  const verilecekKisiler = verAdaylari(verilecek);
  const digerUyeVar = kisiler.some((k) => !k.ben);
  const benimOrtak = ustlendiklerim(ortak, benId);
  const ozet = ortakOzeti(ortak);
  // #968 KK1: ortak listedeki "kategori|ad" anahtarları ("zaten var"; kategorisiz eski madde "Diğer") ve bant anahtarları (kutu
  // koruması).
  const ortakBantlari = ortakGruplari(ortak).map((g) => g.anahtar);
  // #968 KK5: gezi yöneticisi (sahip) başkasının üstlendiğini de değiştirir.
  const yonetici = uyeler.some((u) => u.user_id === benId && u.role === 'owner');

  const geri = () => (router.canGoBack() ? router.back() : router.navigate({ pathname: '/seyahat/[id]/(sekmeler)/gezi', params: { id: seyahat.id } }));
  // #822 KK4: art arda dokunuşta yazımlar sıralı, son seçim yazılır (`useCantaTuruKaydet`).
  const turuYaz = (yeni: string[]) => {
    const ayni = yeni.length === turler.length && yeni.every((x) => turler.includes(x));
    if (!ayni) turKaydet.mutate(yeni, { onError: () => hataGoster(() => turuYaz(yeni)) });
  };
  const doldur = (secilen: UyanEsya[], yeniTurler: string[]) => {
    if (gonderiliyor.current) return;
    gonderiliyor.current = true;
    hataKapat();
    turuYaz(yeniTurler);
    ekle.mutate(
      adaGoreTekil(secilen).map((e) => ({ ad: e.ad, esya_id: e.id, ...(e.kategori ? { kategori: e.kategori, kategori_id: null } : { kategori: null, kategori_id: e.kategori_id! }) })),
      {
        onSuccess: () => {
          if (ilkKip === 'doldur' && secilen.length > 0) setOtomatikDoldu(true);
          setKip(sekme);
        },
        onError: () => hataGoster(() => doldur(secilen, yeniTurler)),
        onSettled: () => {
          gonderiliyor.current = false;
        },
      },
    );
  };
  const bosBasla = (yeniTurler: string[]) => {
    turuYaz(yeniTurler);
    hataKapat();
    setKip(sekme);
  };
  const doldurAc = () => {
    // #932 KK9: açık satır içi kutu kapanır (Listemden doldur'da görünmeyen kutu geri tuşunu yutmasın).
    kutulariKapat();
    hataKapat();
    setKip('doldur');
  };
  // #869 KK9: Hızlı ekle. Benim çantam'da eşleşen profil eşyası kaynağıyla çantama; ortak listede getireni boş ("Üstlenilmedi").
  const hizliKip: CantaKipi = sekme;
  const esyalarim = esyalar.data ?? [];
  const hizliEsyaEkle = async (e: Esya) => {
    if (hizliKip === 'ortak') {
      await ortakEkle.mutateAsync({ ad: e.ad, getiren_id: null, kategori: e.kategori });
      return;
    }
    await ekle.mutateAsync([{ ad: e.ad, esya_id: e.id, ...(e.kategori ? { kategori: e.kategori, kategori_id: null } : { kategori: null, kategori_id: e.kategori_id! }) }]);
  };
  // Yeni eşya: "Profilime de kaydet" önce profildeki listeye (aynı adlı eşya varsa o kullanılır), sonra hedef listeye. "Ortak
  // listeye ekle" (yalnız Benim çantam'dan): ortak listeye benim adıma (KK8'deki "↗ Ortak" gibi).
  const hizliYeniEkle = async ({ ad, secim, profilimeKaydet, ortaga }: YeniEsya) => {
    let esyaId: string | null = null;
    if (profilimeKaydet) {
      const varOlan = esyalarim.find((e) => adAnahtari(e.ad) === adAnahtari(ad));
      if (varOlan) esyaId = varOlan.id;
      else if (kaydedilenEsya.current && adAnahtari(kaydedilenEsya.current.ad) === adAnahtari(ad)) esyaId = kaydedilenEsya.current.id;
      else {
        esyaId = (await esyaKaydet.mutateAsync({ id: null, ad, etiketler: [], ...secim })).id;
        kaydedilenEsya.current = { ad, id: esyaId };
      }
    }
    if (hizliKip === 'ortak' || ortaga) {
      await ortakEkle.mutateAsync({ ad, getiren_id: hizliKip === 'ortak' ? null : (benId ?? null), kategori: secim.kategori });
    } else {
      await ekle.mutateAsync([{ ad, esya_id: esyaId, ...secim }]);
    }
    kaydedilenEsya.current = null;
  };
  // #932 KK11: bant artısıyla kategoriye ekleme. Önce Eşya listeme (aynı adlı eşya varsa o; yoksa bu gezinin türüyle), sonra bu
  // gezinin çantasına işaretsiz. Madde eklenemeyip yeniden denenince eşya listeye ikinci kez yazılmaz.
  const kategoriyeYazilan = useRef<{ ad: string; id: string } | null>(null);
  // #951 KK5: ortaktan üstlendiğim aynı kategorideki eşya da "zaten var" sayılır (çantamda, "Üstlendiklerin" bandında).
  const cantamdakiler = useMemo(() => [...maddeler, ...benimOrtak], [maddeler, benimOrtak]);
  const ekleme = useKategoriyeEkle({
    // Eşya listesi yüklenmediyse (ya da okunamadıysa) ekleme sırasında okunur; okunamazsa bantta "Kaydedilemedi · Tekrar dene"
    // (Ekle sessiz kalmaz).
    hazir: true,
    mevcut: (ad, k) => kategorideAyni(cantamdakiler, ad, k)?.ad,
    // #959 KK1: aynı ad yalnız "Üstlendiğin ortak eşyalar"daysa uyarı orayı söyler.
    varMetni: (ad, k) => t(kategorideAyni(maddeler, ad, k) ? 'canta.v36.zatenVar' : 'canta.v36.zatenUstlendin', { ad }),
    ekle: async (ad, k) => {
      hataKapat();
      let liste = esyalar.data;
      if (!liste) {
        const okunan = await esyalar.refetch();
        if (!okunan.data) throw okunan.error ?? new Error('esyalar');
        liste = okunan.data;
      }
      let esyaId = liste.find((e) => adAnahtari(e.ad) === adAnahtari(ad))?.id ?? null;
      if (!esyaId && kategoriyeYazilan.current && adAnahtari(kategoriyeYazilan.current.ad) === adAnahtari(ad)) esyaId = kategoriyeYazilan.current.id;
      if (!esyaId) {
        esyaId = (await esyaKaydet.mutateAsync({ id: null, ad, etiketler: ETIKETLER.filter((x) => turler.includes(x)), ...k })).id;
        kategoriyeYazilan.current = { ad, id: esyaId };
      }
      await ekle.mutateAsync([{ ad, esya_id: esyaId, ...k }]);
      kategoriyeYazilan.current = null;
    },
    onHata: (tekrar) => hataGoster(tekrar),
  });
  // Açık kutunun bandı kalkarsa (son eşya çıkarıldı ya da ortağa geçti) kutu kapanır.
  useBandKorumasi(
    ekleme,
    kategoriGruplari(maddeler, ozelKategoriler).map((g) => g.anahtar),
  );
  // #968 KK1: ortak listede bant artısı — eşya ortak listeye o kategoride, üstlenilmemiş girer (Hızlı ekle'deki ortak ekleme gibi;
  // Eşya listeme yazılmaz). Aynı ad o kategoride ortak listede varsa eklenmez, mevcut satır vurgulanır.
  const ortakEkleme = useKategoriyeEkle({
    hazir: true,
    mevcut: (ad, k) => kategorideAyni(ortakKategorili(ortak), ad, k)?.ad,
    varMetni: (ad) => t('canta.v36.zatenVar', { ad }),
    ekle: async (ad, k) => {
      hataKapat();
      await ortakEkle.mutateAsync({ ad, getiren_id: null, kategori: k.kategori });
    },
    onHata: (tekrar) => hataGoster(tekrar),
  });
  useBandKorumasi(
    ortakEkleme,
    ortakBantlari,
  );
  const kutulariKapat = () => {
    ekleme.kapat();
    ortakEkleme.kapat();
  };
  // #869: sekme değişince ve Hızlı ekle açılınca bekleyen "↗ Ortak" hemen yazılır (geçici satır ortak listede işlem görmesin).
  const ortagiKesinlestir = () => {
    if (islem.bekleyen?.tip === 'ortaga') islem.kapat();
  };
  const hizliAc = () => {
    kutulariKapat();
    ortagiKesinlestir();
    hataKapat();
    kaydedilenEsya.current = null;
    setHizliAnahtar((x) => x + 1);
    setKip('hizli');
  };
  // #869 KK8 "↗ Ortak": satır hemen düşer, ortak listede benim adıma görünür; bantta "{ad} ortağa geçti" + Geri al (5 sn).
  const ortaga = (m: CantaMaddesi) => bekleyenBaslat({ tip: 'ortaga', madde: m, metin: t('canta.v28.ortagaGecti', { ad: m.ad }) });

  // Ortak madde değişikliği (iyimser): hata olursa satır geri döner, bantta "Kaydedilemedi" + "Tekrar dene".
  const ortakDegistir = (d: { id: string; ad?: string; getiren_id?: string | null; cantada?: boolean }) => {
    hataKapat();
    ortakGuncelle.mutate(d, { onError: () => hataGoster(() => ortakDegistir(d)) });
  };
  const isaretle = (m: CantaMaddesi) => {
    if (m.kapsam === 'ortak') {
      ortakDegistir({ id: m.id, cantada: !m.cantada });
      return;
    }
    const d = { id: m.id, cantada: !m.cantada };
    const yazIsaret = () => {
      hataKapat();
      isaretleMaddesi.mutate(d, { onError: () => hataGoster(yazIsaret) });
    };
    yazIsaret();
  };
  const cikarMaddeyi = (id: string) => {
    hataKapat();
    cikar.mutate(id, { onError: () => hataGoster(() => cikarMaddeyi(id)) });
  };
  const ustlen = (m: CantaMaddesi) => {
    hataKapat();
    ortakUstlen.mutate(m.id, {
      onError: (e) => {
        // Başka cihazımdan üstlendiysem hata yok; liste yenilenir.
        if (e instanceof UstlenildiHatasi && e.getiren_id === benId) return;
        if (e instanceof UstlenildiHatasi && e.getiren_id) hataGoster(undefined, t('canta.ortak.azOnceUstlendi', { ad: kisiAdi(e.getiren_id) }));
        else hataGoster(() => ustlen(m));
      },
    });
  };
  const ortakKaydet = ({ ad, getiren_id }: { ad: string; getiren_id: string | null }) => {
    const madde = ortakSayfa?.madde;
    setOrtakHata(null);
    if (madde) {
      // Değişiklik yoksa istek atılmaz, sayfa kapanır.
      if (ad === madde.ad && getiren_id === madde.getiren_id) {
        setOrtakSayfa(null);
        return;
      }
      ortakDegistir({ id: madde.id, ...(ad !== madde.ad ? { ad } : {}), ...(getiren_id !== madde.getiren_id ? { getiren_id } : {}) });
      setOrtakSayfa(null);
      return;
    }
    if (gonderiliyor.current) return;
    gonderiliyor.current = true;
    ortakEkle.mutate(
      { ad, getiren_id },
      {
        onSuccess: () => setOrtakSayfa(null),
        onError: () => setOrtakHata(t('canta.ortak.eklenemedi')),
        onSettled: () => {
          gonderiliyor.current = false;
        },
      },
    );
  };
  // KK+P2-3: sayfa kapanır, bantta "{ad} → {kişi} getirecek" + "Geri al" (5 sn).
  const ver = (kisiId: string) => {
    const m = verilecek;
    if (!m) return;
    setVerilecek(null);
    bekleyenBaslat({ tip: 'ver', madde: m, kisiId, metin: t('canta.ver.verildi', { ad: m.ad, kisi: kisiAdi(kisiId) }) });
  };
  // #968 KK4: seçince sayfa kapanır, satır hemen o kişiye geçmiş görünür; bantta "Ayşe'ye verildi" + "Geri al" (5 sn; işlem bant
  // kapanınca yazılır).
  const ata = (kisiId: string | null) => {
    const m = kimGetirecek;
    if (!m) return;
    setKimGetirecek(null);
    const ad = kisiId ? kisiAdi(kisiId) : '';
    // Ad harfle bitmiyorsa (yönelme eki kurulamaz) ekten bağımsız "{eşya} → {kişi} getirecek".
    const kisiye = kisiId ? kisiYonelmeEkli(ad) : null;
    const metin = !kisiId
      ? t('canta.v37.birakildi', { ad: m.ad })
      : kisiId === benId
        ? t('canta.v37.sanaVerildi')
        : kisiye
          ? t('canta.v37.verildi', { kisiye })
          : t('canta.ver.verildi', { ad: m.ad, kisi: ad });
    bekleyenBaslat({ tip: 'ata', madde: m, kisiId, metin });
  };
  // #968 KK5 (Ürün kararı, #992 madde 2): değiştiremediğim hapa dokununca sayfa açılmaz; alttaki bantta 5 sn kimin getirdiği. Açık
  // "Geri al" bandı kapanır, bekleyen işlem yazılır (#599: iki bant aynı anda görünmez).
  const kimGetiriyorGoster = (m: CantaMaddesi) => {
    if (!m.getiren_id) return;
    islem.kapat();
    hataGoster(undefined, t('canta.v37.kimGetiriyor', { kisi: kisiAdi(m.getiren_id) }), true);
  };
  // #1032 KK2 (Ürün kararı B, Geri al'sız): getiren artık gezide değilse yönetici olmayan üye hapa ya da kutuya dokununca bant
  // yerine eşya doğrudan "Üstlenilmedi"ye döner; kısa bilgi bandı "{eşya} artık üstlenilmedi" (5 sn). Geri al yok: RLS bu üyeye
  // yalnız boşaltma izni veriyor, eski kişiyi geri yazmak 42501 ile düşer. Yetkiden düşerse (üye listesi bayat: getiren aslında
  // gezide) tekrar denenmez: bilgi bandı kalkar (yanlış söylemesin), satır eski getirenine döner, liste ve üyeler yenilenir.
  // #1053 KK1: bildirim, kendi "bırak" akışındaki "{eşya} artık üstlenilmedi"den ayrı: getirenin gezide olmadığını söyler.
  // #1053 KK4: yetkiden düşünce üyeler yenilenir; yenilenen listede getiren gezideyse o eşya için bugünkü "{kişi} getiriyor"
  // bandı (`kimGetiriyorGoster` ile aynı metin) çıkar. Hâlâ gezide değilse hiçbir şey gösterilmez.
  // #1053 KK5: boşaltmadan sonraki 600 ms o satırın "Ben getiririm"i kapalı (aynı köşeye hızlı ikinci dokunuş üstlendirmesin).
  const getireniBosalt = (m: CantaMaddesi) => {
    islem.kapat();
    const bilgi = t('canta.v37.ayrilanBosaldi', { ad: m.ad });
    const yaz = () =>
      ortakGuncelle.mutate(
        { id: m.id, getiren_id: null },
        {
          onError: (e) => {
            if ((e as { code?: string } | null)?.code !== '42501') return hataGoster(yaz);
            setHataDurumu((h) => (h?.metin === bilgi ? null : h));
            const anahtar = ['uyeler', seyahat.id];
            void qc.invalidateQueries({ queryKey: anahtar }).then(() => {
              const getiren = cantaKisileri(qc.getQueryData<Uye[]>(anahtar) ?? [], benId, YUZ_RENKLERI).find((k) => k.id === m.getiren_id);
              if (!getiren) return;
              // Geç gelir: açık "Geri al" kesinleştirilmez (bant onu bitince görünür), başka bir bandın üstüne yazılmaz.
              setHataDurumu((h) => h ?? { metin: t('canta.v37.kimGetiriyor', { kisi: getiren.ad }), olay: Date.now(), sureli: true });
            });
          },
        },
      );
    hataGoster(undefined, bilgi, true);
    setYeniBosalan(m.id);
    yaz();
  };
  const kimGetiriyorDokun = (m: CantaMaddesi) => (getirenAyrildi(m, benId, yonetici, kisiler) ? getireniBosalt(m) : kimGetiriyorGoster(m));
  // KK+P2-1: kaydırıp Sil — satır düşer, bantta "{ad} silindi" + "Geri al" (5 sn). #993 KK4: başkasının üstlendiğini yalnız getiren
  // ya da gezi yöneticisi siler (`canta_maddeleri_delete`). #1025 KK1: yetkisiz üyede "Sil" zaten çıkmaz; bu yalnız
  // bayat liste için savunma: satır yerinde kalır, bantta kimin getirdiği (#968 KK5). Sunucu yarışı `UstlenildiHatasi` yolunda.
  const ortakMaddeyiSil = (m: CantaMaddesi) => {
    if (!ortakSilinebilir(m, benId, yonetici, kisiler)) {
      kimGetiriyorGoster(m);
      return;
    }
    bekleyenBaslat({ tip: 'sil', madde: m, metin: t('canta.bant.silindi', { ad: m.ad }) });
  };
  const sekmeSec = (k: CantaKipi) => {
    if (k !== kip) {
      ortagiKesinlestir();
      kutulariKapat();
    }
    hataKapat();
    setSekme(k);
    setKip(k);
  };
  const bant = bekleyen ? (
    <CantaBandi metin={bekleyen.metin} olay={bekleyen} eylem={{ metin: t('canta.bant.geriAl'), onPress: islem.geriAl }} />
  ) : hata ? (
    <CantaBandi
      metin={hata.metin}
      olay={hata.olay}
      eylem={
        hata.tekrar
          ? {
              metin: t('canta.bant.tekrarDene'),
              onPress: () => {
                const tekrar = hata.tekrar!;
                hataKapat();
                tekrar();
              },
            }
          : undefined
      }
    />
  ) : null;
  const ust = (
    <>
      <CantaBasligiV28
        baslik={geziAdi}
        alt={cantaAltSatiri(seyahat, turler)}
        onGeri={geri}
        ilerleme={ilerleme([...benimOrtak, ...maddeler])}
        // Tarih · türler satırı "Listemden doldur"u açar (tür orada değişir); ⋯ menüsü kanvasta yok.
        onAlt={() => {
          ortagiKesinlestir();
          doldurAc();
        }}
      />
      <CantaSekmeleri kip={kip === 'ortak' ? 'ortak' : 'benim'} benimSayi={maddeler.length + benimOrtak.length} ortakSayi={ozet.toplam} onSec={sekmeSec} />
    </>
  );
  const kisiAdi = (id: string) => kisiler.find((k) => k.id === id)?.ad ?? t('canta.ortak.birUye');

  return (
    <>
      {kip === 'doldur' ? (
        <ListedenDoldur
          geziAdi={geziAdi}
          esyalar={esyalar.data ?? null}
          esyaHatasi={esyalar.isError}
          onTekrar={() => void esyalar.refetch()}
          ozelKategoriler={ozelKategoriler}
          maddeler={maddeler}
          ortak={ortak}
          benId={benId}
          kisiAdi={kisiAdi}
          turler={turler}
          mesgul={ekle.isPending}
          bant={bant}
          onGeri={() => (ilkKip === 'doldur' ? geri() : setKip(sekme))}
          onTurDegistir={turuYaz}
          onListemeGit={() => cantamaGit(benId, { it: true })}
          onEkle={doldur}
          onBosBasla={bosBasla}
        />
      ) : kip === 'hizli' ? (
        <HizliEkle
          key={hizliAnahtar}
          kip={hizliKip}
          geziAdi={geziAdi}
          esyalar={esyalarim}
          ozelKategoriler={ozelKategoriler}
          mevcutAdlar={(hizliKip === 'ortak' ? ortak : [...maddeler, ...benimOrtak]).map((m) => m.ad)}
          mevcutEsyaIdleri={hizliKip === 'ortak' ? [] : maddeler.flatMap((m) => (m.esya_id ? [m.esya_id] : []))}
          onGeri={() => setKip(sekme)}
          onEsyaEkle={hizliEsyaEkle}
          onYeniEkle={hizliYeniEkle}
        />
      ) : kip === 'ortak' ? (
        <OrtakListe
          ortak={ortak}
          kisiler={kisiler}
          benId={benId}
          yonetici={yonetici}
          ust={ust}
          bant={bant}
          onUstlen={ustlen}
          ustlenKapali={yeniBosalan}
          onIsaretle={isaretle}
          onAc={(m) => {
            setOrtakHata(null);
            setOrtakSayfa({ anahtar: Date.now(), madde: m });
          }}
          onKimGetirecek={setKimGetirecek}
          onKimGetiriyor={kimGetiriyorDokun}
          onSil={ortakMaddeyiSil}
          onEkle={hizliAc}
          ekleme={ortakEkleme}
        />
      ) : (
        <BenimCantam
          maddeler={maddeler}
          ustlendiklerim={benimOrtak}
          ozelKategoriler={ozelKategoriler}
          ust={ust}
          bant={bant}
          otomatikDoldu={otomatikDoldu}
          onDoldur={doldurAc}
          onIsaretle={isaretle}
          onCikar={(m) => cikarMaddeyi(m.id)}
          onOrtaga={ortaga}
          onVer={digerUyeVar ? setVerilecek : undefined}
          onEsyaEkle={hizliAc}
          ekleme={ekleme}
        />
      )}
      {ortakSayfa ? (
        <OrtakSayfasi
          key={ortakSayfa.anahtar}
          acik
          onKapat={() => setOrtakSayfa(null)}
          madde={ortakSayfa.madde}
          kisiler={kisiler}
          kisiKilitli={!!ortakSayfa.madde && !getireniDegistirebilir(ortakSayfa.madde, benId, yonetici)}
          mesgul={ortakEkle.isPending}
          hata={ortakHata}
          onKaydet={ortakKaydet}
        />
      ) : null}
      {kimGetirecek ? (
        <KimGetirecekSayfasi
          key={kimGetirecek.id}
          acik
          onKapat={() => setKimGetirecek(null)}
          madde={kimGetirecek}
          kisiler={kisiler}
          sayilar={ustlenmeSayilari(ortak)}
          onSec={ata}
        />
      ) : null}
      {verilecek && verilecekKisiler.length > 0 ? (
        <BaskasinaVerSayfasi
          key={verilecek.id}
          acik
          onKapat={() => setVerilecek(null)}
          maddeAdi={verilecek.ad}
          kisiler={verilecekKisiler}
          onVer={ver}
        />
      ) : null}
    </>
  );
}
