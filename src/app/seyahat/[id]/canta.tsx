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
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { BenimCantam } from '@/components/canta/BenimCantam';
import { CantaBandi, CantaBasligi, CantaSecici, type CantaKipi } from '@/components/canta/CantaParcalari';
import { EsyaSayfasi, type EsyaKaydi } from '@/components/canta/EsyaSayfasi';
import { BaskasinaVerSayfasi, OrtakSayfasi } from '@/components/canta/KimGetirecek';
import { ListedenDoldur } from '@/components/canta/ListedenDoldur';
import { OrtakListe } from '@/components/canta/OrtakListe';
import { SecimMenusu } from '@/components/program/SecimMenusu';
import { SeyahatYukleme } from '@/components/seyahatler/SeyahatYukleme';
import { adaGoreTekil, cantaKisileri, ortakOzeti, ustlendiklerim, type CantaMaddesi, type OzelKategori, type UyanEsya } from '@/features/canta/canta';
import {
  useBaskasinaVer,
  useCantam,
  useCantaTuru,
  useCantaTuruKaydet,
  useDoldurmaGosterildi,
  useDoldurmaGosterildiYaz,
  useEsyaKaydet,
  useEsyalar,
  useKategoriEkle,
  useMaddeCikar,
  useMaddeIsaretle,
  useMaddeleriEkle,
  useOrtak,
  useOrtakEkle,
  useOrtakGuncelle,
  useOrtakSil,
  useOrtakUstlen,
  useOzelKategoriler,
  UstlenildiHatasi,
} from '@/features/canta/sorgular';
import { useGeriAlinabilirIslem } from '@/features/mekanlar/geriAlinabilirSil';
import { useUyeler } from '@/features/mekanlar/sorgular';
import { useSeyahatId } from '@/features/seyahatler/baglam';
import { useSeyahat } from '@/features/seyahatler/sorgular';
import { seyahatAdi } from '@/features/sihirbaz/sihirbaz';
import { t } from '@/i18n';
import { kisiRengi } from '@/lib/kisiRengi';
import { useOturum } from '@/lib/oturum';
import type { Seyahat, Uye } from '@/lib/tipler';
import { cantaV20 } from '@/theme';

export default function CantaEkrani() {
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

type Kip = 'doldur' | CantaKipi;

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

/** Bantta "Geri al" ile bekleyen işlem: ortak maddeyi silme ya da "Başkasına ver". */
type Bekleyen = { metin: string; tip: 'sil'; madde: CantaMaddesi } | { metin: string; tip: 'ver'; madde: CantaMaddesi; kisiId: string };
/** Ekran hatası: bantta metin ve (varsa) "Tekrar dene". */
type Hata = { metin: string; tekrar?: () => void; olay: number };

const yuzRengi = (kimlik: string) => kisiRengi(kimlik, cantaV20.yuzler);

function Canta({ seyahat, maddeler: sunucuMaddeler, ortak: sunucuOrtak, uyeler, benId, turler, ozelKategoriler, doldurmaGosterildi }: Props) {
  const esyalar = useEsyalar();
  const turKaydet = useCantaTuruKaydet(seyahat.id);
  const ekle = useMaddeleriEkle(seyahat.id);
  const isaretleMaddesi = useMaddeIsaretle(seyahat.id);
  const cikar = useMaddeCikar(seyahat.id);
  const esyaKaydet = useEsyaKaydet();
  const kategoriEkle = useKategoriEkle();
  const ortakEkle = useOrtakEkle(seyahat.id);
  const ortakGuncelle = useOrtakGuncelle(seyahat.id);
  const ortakSil = useOrtakSil(seyahat.id);
  const ortakUstlen = useOrtakUstlen(seyahat.id);
  const baskasinaVer = useBaskasinaVer(seyahat.id);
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
  // Doldurma sayfasından dönülecek sekme.
  const [sekme, setSekme] = useState<CantaKipi>('benim');
  const [menuAcik, setMenuAcik] = useState(false);
  const [sayfa, setSayfa] = useState(0);
  // "Eşya ekle" sayfasındaki hata (sayfanın içinde, Kaydet'in üstünde).
  const [esyaHata, setEsyaHata] = useState<string | null>(null);
  // Ekran hatası (alttaki koyu bant).
  const [hata, setHataDurumu] = useState<Hata | null>(null);
  // KK8: "Ortak listeye ekle" / satıra dokununca "Kim getirecek?" (`anahtar` her açılışta sayfayı yeniden kurar).
  const [ortakSayfa, setOrtakSayfa] = useState<{ anahtar: number; madde: CantaMaddesi | null } | null>(null);
  const [ortakHata, setOrtakHata] = useState<string | null>(null);
  // KK9: "Başkasına ver" seçimi açık olan madde.
  const [verilecek, setVerilecek] = useState<CantaMaddesi | null>(null);
  const gonderiliyor = useRef(false);

  const hataGoster = (tekrar?: () => void, metin = t('canta.bant.kaydedilemedi')) => setHataDurumu({ metin, tekrar, olay: Date.now() });
  const hataKapat = () => setHataDurumu(null);

  // KK+P2-1 / KK+P2-3: bant kapanınca (5 sn, ekrandan çıkış, arka plan ya da ikinci işlem) yazılır.
  const yaz = (b: Bekleyen) => {
    const tekrar = () => yaz(b);
    if (b.tip === 'sil') {
      ortakSil.mutate(b.madde.id, { onError: () => hataGoster(tekrar) });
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
  if (bekleyen && (bekleyen.tip === 'sil' || bekleyen.madde.kapsam === 'kisisel')) gizli.add(bekleyen.madde.id);
  if (ortakSil.isPending && ortakSil.variables) gizli.add(ortakSil.variables);
  if (baskasinaVer.isPending && baskasinaVer.variables) gizli.add(baskasinaVer.variables.id);
  const maddeler = gizli.size ? sunucuMaddeler.filter((m) => !gizli.has(m.id)) : sunucuMaddeler;
  const ortak = sunucuOrtak
    .filter((m) => !gizli.has(m.id))
    .map((m) => (bekleyen?.tip === 'ver' && bekleyen.madde.id === m.id ? { ...m, getiren_id: bekleyen.kisiId, cantada: false } : m));
  // "Eşya listeme de kaydet": listeye yazılan eşya (madde eklenemezse yeniden denemede listeye ikinci kez yazılmasın).
  const kaydedilenEsya = useRef<string | null>(null);
  const geziAdi = seyahatAdi(seyahat);
  const kisiler = cantaKisileri(uyeler, benId, yuzRengi);
  // KK9: verilecek kişiler — ben ve (ortak maddede) bugünkü getiren hariç. #817 KK2: kimse yoksa "Ver" sunulmaz.
  const verAdaylari = (m: CantaMaddesi | null) => kisiler.filter((k) => !k.ben && k.id !== m?.getiren_id);
  const verilecekKisiler = verAdaylari(verilecek);
  const digerUyeVar = kisiler.some((k) => !k.ben);
  const benimOrtak = ustlendiklerim(ortak, benId);
  const ozet = ortakOzeti(ortak);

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
        onSuccess: () => setKip(sekme),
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
    hataKapat();
    setKip('doldur');
  };
  const esyaEkle = async (k: EsyaKaydi) => {
    if (gonderiliyor.current) return;
    gonderiliyor.current = true;
    setEsyaHata(null);
    const kategori = k.kategori ? { kategori: k.kategori, kategori_id: null } : { kategori: null, kategori_id: k.kategori_id! };
    try {
      // "Eşya listeme de kaydet": önce profildeki listeye, sonra (kaynağıyla) çantaya.
      if (k.listemeKaydet && !kaydedilenEsya.current) {
        kaydedilenEsya.current = (await esyaKaydet.mutateAsync({ id: null, ad: k.ad, etiketler: k.etiketler, ...kategori })).id;
      }
      await ekle.mutateAsync([{ ad: k.ad, esya_id: k.listemeKaydet ? kaydedilenEsya.current : null, ...kategori }]);
      kaydedilenEsya.current = null;
      setSayfa(0);
    } catch {
      setEsyaHata(t('canta.esya.kaydedilemedi'));
    } finally {
      gonderiliyor.current = false;
    }
  };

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
  // KK+P2-1: kaydırıp Sil — satır düşer, bantta "{ad} silindi" + "Geri al" (5 sn).
  const ortakMaddeyiSil = (m: CantaMaddesi) => bekleyenBaslat({ tip: 'sil', madde: m, metin: t('canta.bant.silindi', { ad: m.ad }) });
  const sekmeSec = (k: CantaKipi) => {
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
  const secici = <CantaSecici kip={kip === 'ortak' ? 'ortak' : 'benim'} benimSayi={maddeler.length + benimOrtak.length} ortakSayi={ozet.toplam} ustlenilmedi={ozet.ustlenilmedi} onSec={sekmeSec} />;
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
          onListemeGit={() => router.push('/esya-listem')}
          onEkle={doldur}
          onBosBasla={bosBasla}
        />
      ) : kip === 'ortak' ? (
        <OrtakListe
          ortak={ortak}
          kisiler={kisiler}
          benId={benId}
          ust={
            <>
              <CantaBasligi geziAdi={geziAdi} turler={turler} onGeri={geri} />
              {secici}
            </>
          }
          bant={bant}
          onUstlen={ustlen}
          onIsaretle={isaretle}
          onAc={(m) => {
            setOrtakHata(null);
            setOrtakSayfa({ anahtar: Date.now(), madde: m });
          }}
          onVer={setVerilecek}
          verilebilir={(m) => verAdaylari(m).length > 0}
          onSil={ortakMaddeyiSil}
          onEkle={() => {
            setOrtakHata(null);
            setOrtakSayfa({ anahtar: Date.now(), madde: null });
          }}
        />
      ) : (
        <BenimCantam
          geziAdi={geziAdi}
          turler={turler}
          maddeler={maddeler}
          ustlendiklerim={benimOrtak}
          ozelKategoriler={ozelKategoriler}
          secici={secici}
          bant={bant}
          onGeri={geri}
          onMenu={() => setMenuAcik(true)}
          onDoldur={doldurAc}
          onIsaretle={isaretle}
          onCikar={(m) => cikarMaddeyi(m.id)}
          onVer={digerUyeVar ? setVerilecek : undefined}
          onEsyaEkle={() => {
            setEsyaHata(null);
            kaydedilenEsya.current = null;
            setSayfa(1);
          }}
        />
      )}
      {/* #806 KK+T1 (kanvas r38 `Canta_v20_Haller` 1): başlıksız çekmece, tek satır "Listemden doldur", altında Vazgeç. */}
      <SecimMenusu acik={menuAcik} gorunus="v7p" onKapat={() => setMenuAcik(false)} secenekler={[{ etiket: t('canta.benim.listedenDoldur'), onPress: doldurAc }]} />
      {sayfa > 0 ? (
        <EsyaSayfasi
          key={sayfa}
          acik
          onKapat={() => setSayfa(0)}
          ozelKategoriler={ozelKategoriler}
          mod="canta"
          geziTurleri={turler}
          mesgul={ekle.isPending || esyaKaydet.isPending}
          hata={esyaHata}
          onKaydet={(k) => void esyaEkle(k)}
          onKategoriEkle={(ad) => kategoriEkle.mutateAsync(ad)}
        />
      ) : null}
      {ortakSayfa ? (
        <OrtakSayfasi
          key={ortakSayfa.anahtar}
          acik
          onKapat={() => setOrtakSayfa(null)}
          madde={ortakSayfa.madde}
          kisiler={kisiler}
          mesgul={ortakEkle.isPending}
          hata={ortakHata}
          onKaydet={ortakKaydet}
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
