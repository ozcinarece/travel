// #800 Çanta v20 Parça 1: seyahat menüsü (⋯) › Çanta. Çantam boşsa önce "Çantanı listenden doldur" (KK5) gelir; sonra Benim
// çantam (KK6). Başlık menüsündeki "Listelerimden doldur" doldurma sayfasını yeniden açar. Kişisel maddeler yalnız bana görünür.
import { router } from 'expo-router';
import { useRef, useState } from 'react';

import { BenimCantam } from '@/components/canta/BenimCantam';
import { EsyaSayfasi, type EsyaKaydi } from '@/components/canta/EsyaSayfasi';
import { ListedenDoldur } from '@/components/canta/ListedenDoldur';
import { SecimMenusu } from '@/components/program/SecimMenusu';
import { SeyahatYukleme } from '@/components/seyahatler/SeyahatYukleme';
import { adaGoreTekil, type CantaMaddesi, type OzelKategori, type UyanEsya } from '@/features/canta/canta';
import {
  useCantam,
  useCantaTuru,
  useCantaTuruKaydet,
  useEsyaKaydet,
  useEsyalar,
  useKategoriEkle,
  useMaddeCikar,
  useMaddeIsaretle,
  useMaddeleriEkle,
  useOzelKategoriler,
} from '@/features/canta/sorgular';
import { useSeyahatId } from '@/features/seyahatler/baglam';
import { useSeyahat } from '@/features/seyahatler/sorgular';
import { seyahatAdi } from '@/features/sihirbaz/sihirbaz';
import { t } from '@/i18n';
import type { Seyahat } from '@/lib/tipler';

export default function CantaEkrani() {
  const id = useSeyahatId();
  const seyahat = useSeyahat(id);
  const cantam = useCantam(id);
  const tur = useCantaTuru(id);
  const ozel = useOzelKategoriler();
  if (!id || !seyahat.data || !cantam.data || !tur.data || !ozel.data) {
    return <SeyahatYukleme sorgular={[seyahat, cantam, tur, ozel]} kimlikYok={!id} />;
  }
  return <Canta key={id} seyahat={seyahat.data} maddeler={cantam.data} turler={tur.data} ozelKategoriler={ozel.data} />;
}

type Kip = 'doldur' | 'benim';

function Canta({ seyahat, maddeler, turler, ozelKategoriler }: { seyahat: Seyahat; maddeler: CantaMaddesi[]; turler: string[]; ozelKategoriler: OzelKategori[] }) {
  const esyalar = useEsyalar();
  const turKaydet = useCantaTuruKaydet(seyahat.id);
  const ekle = useMaddeleriEkle(seyahat.id);
  const isaretle = useMaddeIsaretle(seyahat.id);
  const cikar = useMaddeCikar(seyahat.id);
  const esyaKaydet = useEsyaKaydet();
  const kategoriEkle = useKategoriEkle();
  // KK5: çanta ilk açıldığında (çantam boş) doldurma sayfası gelir; "Boş başla" ya da ekledikten sonra Benim çantam.
  const [ilkKip] = useState<Kip>(() => (maddeler.length === 0 ? 'doldur' : 'benim'));
  const [kip, setKip] = useState<Kip>(ilkKip);
  const [menuAcik, setMenuAcik] = useState(false);
  const [sayfa, setSayfa] = useState(0);
  const [hata, setHata] = useState<string | null>(null);
  const gonderiliyor = useRef(false);
  // "Eşya listeme de kaydet": listeye yazılan eşya (madde eklenemezse yeniden denemede listeye ikinci kez yazılmasın).
  const kaydedilenEsya = useRef<string | null>(null);
  const geziAdi = seyahatAdi(seyahat);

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
        onSuccess: () => setKip('benim'),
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
    setKip('benim');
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
          turler={turler}
          mesgul={ekle.isPending}
          hata={hata}
          onGeri={() => (ilkKip === 'doldur' ? geri() : setKip('benim'))}
          onEkle={doldur}
          onBosBasla={bosBasla}
        />
      ) : (
        <BenimCantam
          geziAdi={geziAdi}
          turler={turler}
          maddeler={maddeler}
          ozelKategoriler={ozelKategoriler}
          hata={sayfa ? null : hata}
          onGeri={geri}
          onMenu={() => setMenuAcik(true)}
          onIsaretle={(m) => isaretle.mutate({ id: m.id, cantada: !m.cantada }, { onError: () => setHata(t('canta.benim.degistirilemedi')) })}
          onCikar={(m) => cikar.mutate(m.id, { onError: () => setHata(t('canta.benim.degistirilemedi')) })}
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
    </>
  );
}
