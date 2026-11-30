// #800 Çanta v20: seyahat menüsü (⋯) › Çanta. Çantam boşsa önce "Çantanı listenden doldur" (KK5) gelir; sonra Benim çantam
// (KK6). Başlık menüsündeki "Listelerimden doldur" doldurma sayfasını yeniden açar. Kişisel maddeler yalnız bana görünür.
// Parça 2: "Benim çantam / Ortak" seçici; ortak liste (KK7), "Kim getirecek?" (KK8), "Başkasına ver" (KK9). Ortak listeye ekleme
// ve atama sohbete düşmez (KK10).
import { router } from 'expo-router';
import { useRef, useState } from 'react';

import { BenimCantam } from '@/components/canta/BenimCantam';
import { CantaBasligi, CantaSecici, type CantaKipi } from '@/components/canta/CantaParcalari';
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
import { useUyeler } from '@/features/mekanlar/sorgular';
import { useSeyahatId } from '@/features/seyahatler/baglam';
import { useSeyahat } from '@/features/seyahatler/sorgular';
import { seyahatAdi } from '@/features/sihirbaz/sihirbaz';
import { t } from '@/i18n';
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
  if (!id || !seyahat.data || !cantam.data || !ortak.data || !uyeler.data || !tur.data || !ozel.data) {
    return <SeyahatYukleme sorgular={[seyahat, cantam, ortak, uyeler, tur, ozel]} kimlikYok={!id} />;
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
    />
  );
}

type Kip = 'doldur' | CantaKipi;

type Props = { seyahat: Seyahat; maddeler: CantaMaddesi[]; ortak: CantaMaddesi[]; uyeler: Uye[]; benId: string | undefined; turler: string[]; ozelKategoriler: OzelKategori[] };

function Canta({ seyahat, maddeler, ortak, uyeler, benId, turler, ozelKategoriler }: Props) {
  const esyalar = useEsyalar();
  const turKaydet = useCantaTuruKaydet(seyahat.id);
  const ekle = useMaddeleriEkle(seyahat.id);
  const isaretle = useMaddeIsaretle(seyahat.id);
  const cikar = useMaddeCikar(seyahat.id);
  const esyaKaydet = useEsyaKaydet();
  const kategoriEkle = useKategoriEkle();
  const ortakEkle = useOrtakEkle(seyahat.id);
  const ortakGuncelle = useOrtakGuncelle(seyahat.id);
  const ortakSil = useOrtakSil(seyahat.id);
  const ortakUstlen = useOrtakUstlen(seyahat.id);
  const baskasinaVer = useBaskasinaVer(seyahat.id);
  // KK5: çanta ilk açıldığında (çantam boş) doldurma sayfası gelir; "Boş başla" ya da ekledikten sonra Benim çantam.
  const [ilkKip] = useState<Kip>(() => (maddeler.length === 0 ? 'doldur' : 'benim'));
  const [kip, setKip] = useState<Kip>(ilkKip);
  // Doldurma sayfasından dönülecek sekme.
  const [sekme, setSekme] = useState<CantaKipi>('benim');
  const [menuAcik, setMenuAcik] = useState(false);
  const [sayfa, setSayfa] = useState(0);
  const [hata, setHata] = useState<string | null>(null);
  // KK8: "Ortak listeye ekle" / satıra dokununca "Kim getirecek?" (`anahtar` her açılışta sayfayı yeniden kurar).
  const [ortakSayfa, setOrtakSayfa] = useState<{ anahtar: number; madde: CantaMaddesi | null } | null>(null);
  const [ortakHata, setOrtakHata] = useState<string | null>(null);
  // KK9: "Başkasına ver" seçimi açık olan madde.
  const [verilecek, setVerilecek] = useState<CantaMaddesi | null>(null);
  const [verHata, setVerHata] = useState<string | null>(null);
  const gonderiliyor = useRef(false);
  // "Eşya listeme de kaydet": listeye yazılan eşya (madde eklenemezse yeniden denemede listeye ikinci kez yazılmasın).
  const kaydedilenEsya = useRef<string | null>(null);
  const geziAdi = seyahatAdi(seyahat);
  const kisiler = cantaKisileri(uyeler, benId, cantaV20.yuzler);
  // KK9: verilecek kişiler — ben ve (ortak maddede) bugünkü getiren hariç.
  const verilecekKisiler = kisiler.filter((k) => !k.ben && k.id !== verilecek?.getiren_id);
  const benimOrtak = ustlendiklerim(ortak, benId);
  const ozet = ortakOzeti(ortak);

  const geri = () => (router.canGoBack() ? router.back() : router.navigate({ pathname: '/seyahat/[id]/(sekmeler)/gezi', params: { id: seyahat.id } }));
  const turuYaz = (yeni: string[]) => {
    const ayni = yeni.length === turler.length && yeni.every((x) => turler.includes(x));
    if (!ayni) turKaydet.mutate(yeni);
  };
  const doldur = (secilen: UyanEsya[], yeniTurler: string[]) => {
    if (gonderiliyor.current) return;
    gonderiliyor.current = true;
    setHata(null);
    turuYaz(yeniTurler);
    ekle.mutate(
      adaGoreTekil(secilen).map((e) => ({ ad: e.ad, esya_id: e.id, ...(e.kategori ? { kategori: e.kategori, kategori_id: null } : { kategori: null, kategori_id: e.kategori_id! }) })),
      {
        onSuccess: () => setKip(sekme),
        onError: () => setHata(t('canta.doldur.eklenemedi')),
        onSettled: () => {
          gonderiliyor.current = false;
        },
      },
    );
  };
  const bosBasla = (yeniTurler: string[]) => {
    turuYaz(yeniTurler);
    setHata(null);
    setKip(sekme);
  };
  const esyaEkle = async (k: EsyaKaydi) => {
    if (gonderiliyor.current) return;
    gonderiliyor.current = true;
    setHata(null);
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
      setHata(t('canta.esya.kaydedilemedi'));
    } finally {
      gonderiliyor.current = false;
    }
  };

  // Ortak madde değişikliği (iyimser): hata olursa satır geri döner, listenin altında hata yazar.
  const ortakDegistir = (d: { id: string; ad?: string; getiren_id?: string | null; cantada?: boolean }) => {
    setOrtakHata(null);
    setHata(null);
    ortakGuncelle.mutate(d, {
      onError: () => {
        setOrtakHata(t('canta.ortak.degistirilemedi'));
        setHata(t('canta.benim.degistirilemedi'));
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
  const ver = (kisiId: string) => {
    const m = verilecek;
    if (!m) return;
    setVerHata(null);
    if (m.kapsam === 'ortak') {
      ortakDegistir({ id: m.id, getiren_id: kisiId });
      setVerilecek(null);
      return;
    }
    baskasinaVer.mutate({ id: m.id, getiren_id: kisiId }, { onSuccess: () => setVerilecek(null), onError: () => setVerHata(t('canta.ver.verilemedi')) });
  };
  const sekmeSec = (k: CantaKipi) => {
    setHata(null);
    setOrtakHata(null);
    setSekme(k);
    setKip(k);
  };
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
          hata={hata}
          onGeri={() => (ilkKip === 'doldur' ? geri() : setKip(sekme))}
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
          hata={ortakSayfa ? null : ortakHata}
          onUstlen={(m) => {
            setOrtakHata(null);
            ortakUstlen.mutate(m.id, {
              onError: (e) => {
                // Başka cihazımdan üstlendiysem hata yok; liste yenilenir.
                if (e instanceof UstlenildiHatasi && e.getiren_id === benId) return;
                setOrtakHata(e instanceof UstlenildiHatasi && e.getiren_id ? t('canta.ortak.azOnceUstlendi', { ad: kisiAdi(e.getiren_id) }) : t('canta.ortak.degistirilemedi'));
              },
            });
          }}
          onIsaretle={(m) => ortakDegistir({ id: m.id, cantada: !m.cantada })}
          onAc={(m) => {
            setOrtakHata(null);
            setOrtakSayfa({ anahtar: Date.now(), madde: m });
          }}
          onVer={(m) => {
            setVerHata(null);
            setVerilecek(m);
          }}
          onSil={(m) => ortakSil.mutate(m.id, { onError: () => setOrtakHata(t('canta.ortak.degistirilemedi')) })}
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
          hata={sayfa ? null : hata}
          onGeri={geri}
          onMenu={() => setMenuAcik(true)}
          onIsaretle={(m) =>
            m.kapsam === 'ortak'
              ? ortakDegistir({ id: m.id, cantada: !m.cantada })
              : isaretle.mutate({ id: m.id, cantada: !m.cantada }, { onError: () => setHata(t('canta.benim.degistirilemedi')) })
          }
          onCikar={(m) => cikar.mutate(m.id, { onError: () => setHata(t('canta.benim.degistirilemedi')) })}
          onVer={(m) => {
            setVerHata(null);
            setVerilecek(m);
          }}
          onEsyaEkle={() => {
            setHata(null);
            kaydedilenEsya.current = null;
            setSayfa(1);
          }}
        />
      )}
      <SecimMenusu
        acik={menuAcik}
        gorunus="v7p"
        baslik={t('canta.benim.baslik')}
        onKapat={() => setMenuAcik(false)}
        secenekler={[
          {
            etiket: t('canta.benim.listedenDoldur'),
            onPress: () => {
              setHata(null);
              setKip('doldur');
            },
          },
        ]}
      />
      {sayfa > 0 ? (
        <EsyaSayfasi
          key={sayfa}
          acik
          onKapat={() => setSayfa(0)}
          ozelKategoriler={ozelKategoriler}
          mod="canta"
          mesgul={ekle.isPending || esyaKaydet.isPending}
          hata={hata}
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
      {verilecek ? (
        <BaskasinaVerSayfasi
          key={verilecek.id}
          acik
          onKapat={() => setVerilecek(null)}
          maddeAdi={verilecek.ad}
          kisiler={verilecekKisiler}
          mesgul={baskasinaVer.isPending}
          hata={verHata}
          onVer={ver}
        />
      ) : null}
    </>
  );
}
