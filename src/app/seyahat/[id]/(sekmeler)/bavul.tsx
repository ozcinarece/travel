// #1614 Bavul v55 (UX önerileri kanvası r58 `Bavul_v55_Benim` · `_Ekle` · `_Yeni` · `_SatirMenu` · `_Ortak`, not `nBavul55`; Ece 22
// Aralık): Çanta artık "Bavul" ve gezinin alt menüsünde kendi sekmesi (KK1). Kişisel maddeler yalnız bana görünür (RLS).
// - KK3: başlık "Bavul", gezi adı · tarih · tür ve sağda "8 / 12 bavulda" (Ortak'ta "4 / 6 alındı"); altında iki bölüm "Benim
//   bavulum · n" | "Ortak · n" (+ "k boşta").
// - KK4: tek ekleme yolu "+ Eşya ekle" (`EsyaEkleSayfasi`): açıldığı bölüme ekler — Benim'den bavuluma, Ortak'tan ortak listeye
//   boşta. Yeni gezide (bavulum boşken, bu gezide ilk açılışta) bavul profil listesinden kendiliğinden dolar (#806 KK3 bayrağı).
// - KK5: satır menüsü (⋯ ya da uzun bas): "Ortak listeye taşı" eşyayı BOŞTA taşır (`canta_ortaga_gec`, getiren boş), Ortak bölümüne
//   geçilir, satır krem renkte; bildirim "X ortak listeye taşındı · boşta · Geri al" (5 sn; işlem bildirim kapanınca yazılır).
//   "Birine ver…" `canta_baskasina_ver` ile (aynı Geri al). "Bu geziden çıkar".
// - KK6: Ortak'ta önce Boşta ("Ben getiririm", yarış koruması), sonra Getirilenler.
// Hata ve Geri al alttaki koyu bildirimde. Ortak listeye ekleme ve atama sohbete düşmez (#800 KK10). Google isteği yok.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { BavulBasligi, BavulBildirimi, BavulSecici, bavulStil, BILDIRIM_BOSLUGU, EsyaEkleGirisi, type BavulKipi } from '@/components/canta/BavulParcalari';
import { BenimBavulum, OrtakBavul } from '@/components/canta/BavulListeleri';
import { EsyaEkleSayfasi, type EklenecekEsyalar } from '@/components/canta/EsyaEkleSayfasi';
import { BaskasinaVerSayfasi, KimGetirecekSayfasi } from '@/components/canta/KimGetirecek';
import { SatirMenusu } from '@/components/canta/SatirMenusu';
import { SeyahatYukleme } from '@/components/seyahatler/SeyahatYukleme';
import { bavulAltSatiri, bavulSayaci, geziAyi } from '@/features/canta/bavul';
import {
  adAnahtari,
  adaGoreTekil,
  cantaKisileri,
  CIFT_DOKUNUS_MS,
  ETIKETLER,
  GECICI_ONEK,
  getirenAyrildi,
  kategoriAlanlari,
  ortakSilinebilir,
  ortakOzeti,
  ustlendiklerim,
  ustlenmeSayilari,
  uyanEsyalar,
  type CantaMaddesi,
  type Esya,
  type OzelKategori,
} from '@/features/canta/canta';
import {
  esyaAnahtari,
  useBaskasinaVer,
  useCantam,
  useCantaTuru,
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
import { useCantamaGitKilidi } from '@/features/profil/cantamaGit';
import { useSeyahatId } from '@/features/seyahatler/baglam';
import { useSeyahat } from '@/features/seyahatler/sorgular';
import { seyahatAdi } from '@/features/sihirbaz/sihirbaz';
import { t } from '@/i18n';
import { kisiYonelmeEkli } from '@/lib/ek';
import { useOturum } from '@/lib/oturum';
import type { Seyahat, Uye } from '@/lib/tipler';
import { cantaV20 } from '@/theme';

export default function BavulEkrani() {
  // #957 KK1: "Eşya listeme git" kilidi bavul yeniden odaklanınca açılır.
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
    <Bavul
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

type Props = {
  seyahat: Seyahat;
  maddeler: CantaMaddesi[];
  ortak: CantaMaddesi[];
  uyeler: Uye[];
  benId: string | undefined;
  turler: string[];
  ozelKategoriler: OzelKategori[];
  /** #806 KK3: bavul bu gezide bana daha önce açıldı mı (kendiliğinden dolma yalnız ilk açılışta). */
  doldurmaGosterildi: boolean;
};

/** Bildirimde "Geri al" ile bekleyen işlem: ortak eşyayı silme, "Birine ver…", "Ortak listeye taşı" ya da "Kim getirecek?" ataması. */
type Bekleyen =
  | { metin: string; tip: 'sil'; madde: CantaMaddesi }
  | { metin: string; tip: 'ver'; madde: CantaMaddesi; kisiId: string }
  | { metin: string; tip: 'ata'; madde: CantaMaddesi; kisiId: string | null }
  | { metin: string; tip: 'ortaga'; madde: CantaMaddesi };
/** Ekran hatası ya da bilgi: metin ve (varsa) "Tekrar dene"; `sureli` 5 sn sonra kendiliğinden kapanır. */
type Hata = { metin: string; tekrar?: () => void; olay: number; sureli?: boolean };

const YUZ_RENKLERI = { ben: cantaV20.ben, palet: cantaV20.yuzler };
/** Bildirim olayı kimliği (her gösterimde yeni; ekran okuyucu duyurusu ve süreli kapanış bunu izler). */
let sonOlay = 0;
const yeniOlay = () => ++sonOlay;

function Bavul({ seyahat, maddeler: sunucuMaddeler, ortak: sunucuOrtak, uyeler, benId, turler, ozelKategoriler, doldurmaGosterildi }: Props) {
  const qc = useQueryClient();
  const esyalar = useEsyalar();
  const ekle = useMaddeleriEkle(seyahat.id);
  const isaretleMaddesi = useMaddeIsaretle(seyahat.id);
  const cikar = useMaddeCikar(seyahat.id);
  const esyaKaydet = useEsyaKaydet();
  const ortakEkle = useOrtakEkle(seyahat.id);
  const ortakGuncelle = useOrtakGuncelle(seyahat.id);
  const ortakSil = useOrtakSil(seyahat.id);
  const ortakUstlen = useOrtakUstlen(seyahat.id);
  const baskasinaVer = useBaskasinaVer(seyahat.id);
  const ortagaGec = useOrtagaGec(seyahat.id);
  const gosterildiYaz = useDoldurmaGosterildiYaz(seyahat.id);

  const [kip, setKip] = useState<BavulKipi>('benim');
  const [ekleAcik, setEkleAcik] = useState<{ anahtar: number; kip: BavulKipi } | null>(null);
  const [menu, setMenu] = useState<CantaMaddesi | null>(null);
  const [verilecek, setVerilecek] = useState<CantaMaddesi | null>(null);
  const [kimGetirecek, setKimGetirecek] = useState<CantaMaddesi | null>(null);
  const [hata, setHataDurumu] = useState<Hata | null>(null);
  // #1053 KK5: az önce boşaltılan ortak eşya; "Ben getiririm"i `CIFT_DOKUNUS_MS` boyunca kapalı.
  const [yeniBosalan, setYeniBosalan] = useState<string | null>(null);
  useEffect(() => {
    if (!yeniBosalan) return;
    const z = setTimeout(() => setYeniBosalan(null), CIFT_DOKUNUS_MS);
    return () => clearTimeout(z);
  }, [yeniBosalan]);

  const hataGoster = (tekrar?: () => void, metin = t('canta.bant.kaydedilemedi'), sureli?: boolean) => setHataDurumu({ metin, tekrar, olay: yeniOlay(), sureli });
  const hataKapat = () => setHataDurumu(null);
  useEffect(() => {
    if (!hata?.sureli) return;
    const olay = hata.olay;
    const z = setTimeout(() => setHataDurumu((h) => (h?.olay === olay ? null : h)), GERI_AL_MS);
    return () => clearTimeout(z);
  }, [hata]);

  const kisiler = cantaKisileri(uyeler, benId, YUZ_RENKLERI);
  const kisiAdi = (id: string) => kisiler.find((k) => k.id === id)?.ad ?? t('canta.ortak.birUye');
  const yonetici = uyeler.some((u) => u.user_id === benId && u.role === 'owner');
  const digerUyeVar = kisiler.some((k) => !k.ben);

  // Bildirim kapanınca (5 sn, ekrandan çıkış, arka plan ya da ikinci işlem) yazılır; "Geri al"da hiçbir şey yazılmaz.
  const yaz = (b: Bekleyen) => {
    const tekrar = () => yaz(b);
    if (b.tip === 'sil') {
      ortakSil.mutate(b.madde.id, {
        onError: (e) => {
          if (e instanceof UstlenildiHatasi && e.getiren_id) hataGoster(undefined, t('canta.v37.kimGetiriyor', { kisi: kisiAdi(e.getiren_id) }), true);
          else hataGoster(tekrar);
        },
      });
    } else if (b.tip === 'ortaga') {
      ortagaGec.mutate(b.madde, { onError: () => hataGoster(tekrar) });
    } else if (b.tip === 'ata') {
      ortakGuncelle.mutate(
        { id: b.madde.id, getiren_id: b.kisiId },
        {
          onError: (e) => {
            if ((e as { code?: string } | null)?.code !== '42501') hataGoster(tekrar);
          },
        },
      );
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

  // Bildirim açıkken (ve yazılırken) ekranda işlem yapılmış gibi: verilen ve taşınan kişisel madde düşer, silinen ortak madde
  // düşer, atanan ortak maddenin getireni değişir.
  const gizli = new Set<string>();
  if (bekleyen && bekleyen.tip !== 'ata') gizli.add(bekleyen.madde.id);
  if (ortakSil.isPending && ortakSil.variables) gizli.add(ortakSil.variables);
  if (baskasinaVer.isPending && baskasinaVer.variables) gizli.add(baskasinaVer.variables.id);
  if (ortagaGec.isPending && ortagaGec.variables) gizli.add(ortagaGec.variables.id);
  const maddeler = gizli.size ? sunucuMaddeler.filter((m) => !gizli.has(m.id)) : sunucuMaddeler;
  // KK5: taşınan madde yazılana kadar ortak listede boşta görünür (geçici satır etkileşimsiz; özel kategori "Diğer" olur).
  const gecen = bekleyen?.tip === 'ortaga' ? bekleyen.madde : ortagaGec.isPending ? ortagaGec.variables : undefined;
  const verilen = bekleyen?.tip === 'ver' ? bekleyen : null;
  const ortak: CantaMaddesi[] = [
    ...sunucuOrtak.filter((m) => !gizli.has(m.id)).map((m) => (bekleyen?.tip === 'ata' && bekleyen.madde.id === m.id ? { ...m, getiren_id: bekleyen.kisiId, cantada: false } : m)),
    ...(gecen ? [{ ...gecen, id: `${GECICI_ONEK}${gecen.id}`, kapsam: 'ortak' as const, sahip_id: null, getiren_id: null, cantada: false, kategori: gecen.kategori ?? 'diger', kategori_id: null, esya_id: null }] : []),
    ...(verilen ? [{ ...verilen.madde, id: `${GECICI_ONEK}${verilen.madde.id}`, kapsam: 'ortak' as const, sahip_id: null, getiren_id: verilen.kisiId, cantada: false, kategori: verilen.madde.kategori ?? 'diger', kategori_id: null, esya_id: null }] : []),
  ];
  // KK6: az önce taşınan satır krem; yazıldıktan sonra kısa süre daha (aynı adlı yeni satır).
  const [tasinan, setTasinan] = useState<{ ad: string; zaman: number } | null>(null);
  useEffect(() => {
    if (!tasinan) return;
    const z = setTimeout(() => setTasinan(null), GERI_AL_MS + 1500);
    return () => clearTimeout(z);
  }, [tasinan]);
  const kremOrtak = tasinan ? (ortak.find((m) => !m.getiren_id && adAnahtari(m.ad) === adAnahtari(tasinan.ad))?.id ?? null) : null;

  const benimOrtak = ustlendiklerim(ortak, benId);
  const ozet = ortakOzeti(ortak);

  // KK4: yeni gezide bavul profil listesinden kendiliğinden dolar — bu gezide bana ilk açılışta, bavulum boşken, listeden bu gezinin
  // türüne uyan eşyalarla (#806 KK3 bayrağı veritabanında; bir kez). Bayrak dolma bitince yazılır (bavul doluysa ya da eklenecek yoksa
  // hemen); ekleme düşerse bildirimde "Tekrar dene", bayrak yazılmadığından sonraki açılışta da denenir.
  const [ilkAcilis] = useState(!doldurmaGosterildi);
  const doldu = useRef(false);
  const gosterildiMutate = gosterildiYaz.mutate;
  const liste = esyalar.data;
  useEffect(() => {
    if (!ilkAcilis || doldu.current || !liste) return;
    doldu.current = true;
    const uyan = sunucuMaddeler.length > 0 ? [] : adaGoreTekil(uyanEsyalar(liste, turler, [], sunucuOrtak, benId));
    if (uyan.length === 0) {
      gosterildiMutate();
      return;
    }
    const doldur = () =>
      ekle.mutate(
        uyan.map((e) => ({ ad: e.ad, esya_id: e.id, ...kategoriAlanlari(e) })),
        {
          onSuccess: () => {
            gosterildiMutate();
            hataGoster(undefined, t('bavul.otomatikDoldu'), true);
          },
          onError: () => hataGoster(doldur),
        },
      );
    doldur();
    // Yalnız eşya listesi geldiğinde bir kez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liste]);

  const isaretle = (m: CantaMaddesi) => {
    hataKapat();
    if (m.kapsam === 'ortak') {
      const d = { id: m.id, cantada: !m.cantada };
      const yazOrtak = () => ortakGuncelle.mutate(d, { onError: () => hataGoster(yazOrtak) });
      yazOrtak();
      return;
    }
    const d = { id: m.id, cantada: !m.cantada };
    const yazIsaret = () => isaretleMaddesi.mutate(d, { onError: () => hataGoster(yazIsaret) });
    yazIsaret();
  };
  const cikarMaddeyi = (m: CantaMaddesi) => {
    hataKapat();
    const yazCikar = () => cikar.mutate(m.id, { onError: () => hataGoster(yazCikar) });
    yazCikar();
  };
  const ustlen = (m: CantaMaddesi) => {
    hataKapat();
    ortakUstlen.mutate(m.id, {
      onError: (e) => {
        if (e instanceof UstlenildiHatasi && e.getiren_id === benId) return;
        if (e instanceof UstlenildiHatasi && e.getiren_id) hataGoster(undefined, t('canta.ortak.azOnceUstlendi', { ad: kisiAdi(e.getiren_id) }));
        else hataGoster(() => ustlen(m));
      },
    });
  };
  const kimGetiriyorGoster = (m: CantaMaddesi) => {
    if (!m.getiren_id) return;
    islem.kapat();
    hataGoster(undefined, t('canta.v37.kimGetiriyor', { kisi: kisiAdi(m.getiren_id) }), true);
  };
  // #1032 KK2 · #1053 KK1/KK4/KK5: getiren artık gezide değilse yönetici olmayan üye dokununca eşya boşa düşer (Geri al yok).
  const getireniBosalt = (m: CantaMaddesi) => {
    islem.kapat();
    const bilgi = t('canta.v37.ayrilanBosaldi', { ad: m.ad });
    const yazBosalt = () =>
      ortakGuncelle.mutate(
        { id: m.id, getiren_id: null },
        {
          onError: (e) => {
            if ((e as { code?: string } | null)?.code !== '42501') return hataGoster(yazBosalt);
            setHataDurumu((h) => (h?.metin === bilgi ? null : h));
            const anahtar = ['uyeler', seyahat.id];
            void qc.invalidateQueries({ queryKey: anahtar }).then(() => {
              const getiren = cantaKisileri(qc.getQueryData<Uye[]>(anahtar) ?? [], benId, YUZ_RENKLERI).find((k) => k.id === m.getiren_id);
              if (!getiren) return;
              setHataDurumu((h) => h ?? { metin: t('canta.v37.kimGetiriyor', { kisi: getiren.ad }), olay: yeniOlay(), sureli: true });
            });
          },
        },
      );
    hataGoster(undefined, bilgi, true);
    setYeniBosalan(m.id);
    yazBosalt();
  };
  const kimGetiriyorDokun = (m: CantaMaddesi) => (getirenAyrildi(m, benId, yonetici, kisiler) ? getireniBosalt(m) : kimGetiriyorGoster(m));
  const ortakMaddeyiSil = (m: CantaMaddesi) => {
    if (!ortakSilinebilir(m, benId, yonetici, kisiler)) {
      kimGetiriyorGoster(m);
      return;
    }
    bekleyenBaslat({ tip: 'sil', madde: m, metin: t('canta.bant.silindi', { ad: m.ad }) });
  };
  // KK5 "Ortak listeye taşı": satır bavulumdan düşer, Ortak bölümüne geçilir, eşya boşta ve krem; bildirimde Geri al (5 sn).
  const ortagaTasi = (m: CantaMaddesi) => {
    setMenu(null);
    setKip('ortak');
    setTasinan({ ad: m.ad, zaman: yeniOlay() });
    bekleyenBaslat({ tip: 'ortaga', madde: m, metin: t('bavul.tasindi', { ad: m.ad }) });
  };
  const ver = (kisiId: string) => {
    const m = verilecek;
    if (!m) return;
    setVerilecek(null);
    bekleyenBaslat({ tip: 'ver', madde: m, kisiId, metin: t('canta.ver.verildi', { ad: m.ad, kisi: kisiAdi(kisiId) }) });
  };
  const ata = (kisiId: string | null) => {
    const m = kimGetirecek;
    if (!m) return;
    setKimGetirecek(null);
    const ad = kisiId ? kisiAdi(kisiId) : '';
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

  // KK4: "+ Eşya ekle" sayfasının yazımı. Listeme kaydedilen eşya (ve ortak listeye eklenen ad) yeniden denemede ikinci kez yazılmaz.
  const yazilanEsya = useRef(new Map<string, string>());
  const eklenenOrtak = useRef(new Set<string>());
  const esyaKimligi = async (girdi: { ad: string; etiketler: string[] } & ReturnType<typeof kategoriAlanlari>): Promise<string> => {
    const a = adAnahtari(girdi.ad);
    let liste = qc.getQueryData<Esya[]>(esyaAnahtari(benId)) ?? esyalar.data;
    if (!liste) {
      const okunan = await esyalar.refetch();
      if (!okunan.data) throw okunan.error ?? new Error('esyalar');
      liste = okunan.data;
    }
    const varOlan = liste.find((e) => adAnahtari(e.ad) === a)?.id ?? yazilanEsya.current.get(a);
    if (varOlan) return varOlan;
    const yeni = (await esyaKaydet.mutateAsync({ id: null, ...girdi })).id;
    yazilanEsya.current.set(a, yeni);
    return yeni;
  };
  const esyalariEkle = async (hedef: BavulKipi, { listeden, oneriler, yeni }: EklenecekEsyalar) => {
    hataKapat();
    const geziTurleri = ETIKETLER.filter((x) => turler.includes(x));
    if (hedef === 'benim') {
      const girdiler = listeden.map((e) => ({ ad: e.ad, esya_id: e.id as string | null, ...kategoriAlanlari(e) }));
      for (const o of oneriler) {
        const k = { kategori: o.kategori, kategori_id: null } as const;
        girdiler.push({ ad: o.ad, esya_id: await esyaKimligi({ ad: o.ad, etiketler: o.etiketler, ...k }), ...k });
      }
      if (yeni) girdiler.push({ ad: yeni.ad, esya_id: yeni.listemeKaydet ? await esyaKimligi({ ad: yeni.ad, etiketler: geziTurleri, ...yeni.secim }) : null, ...yeni.secim });
      await ekle.mutateAsync(adaGoreTekil(girdiler));
      yazilanEsya.current.clear();
      return;
    }
    // Ortak listeye boşta (getiren yok); kendi kategorim ortakta "Diğer" (veritabanı kuralı).
    if (yeni?.listemeKaydet) await esyaKimligi({ ad: yeni.ad, etiketler: geziTurleri, ...yeni.secim });
    const ortakGirdiler = adaGoreTekil([
      ...listeden.map((e) => ({ ad: e.ad, kategori: e.kategori ?? 'diger' })),
      ...oneriler.map((o) => ({ ad: o.ad, kategori: o.kategori })),
      ...(yeni ? [{ ad: yeni.ad, kategori: yeni.secim.kategori ?? 'diger' }] : []),
    ]);
    for (const g of ortakGirdiler) {
      const a = adAnahtari(g.ad);
      if (eklenenOrtak.current.has(a)) continue;
      await ortakEkle.mutateAsync({ ad: g.ad, getiren_id: null, kategori: g.kategori });
      eklenenOrtak.current.add(a);
    }
    eklenenOrtak.current.clear();
    yazilanEsya.current.clear();
  };

  const sekmeSec = (k: BavulKipi) => {
    hataKapat();
    setKip(k);
  };
  const ekleyiAc = () => {
    hataKapat();
    yazilanEsya.current.clear();
    eklenenOrtak.current.clear();
    setEkleAcik({ anahtar: yeniOlay(), kip });
  };

  const benimHepsi = [...benimOrtak, ...maddeler];
  const sayac = kip === 'ortak' ? t('bavul.alindi', { n: ozet.toplam - ozet.ustlenilmedi, m: ozet.toplam }) : t('bavul.bavulda', bavulSayaci(benimHepsi));
  const ust = (
    <>
      <BavulBasligi alt={bavulAltSatiri(seyahatAdi(seyahat), seyahat, turler)} sayac={sayac} />
      <BavulSecici kip={kip} benimSayi={benimHepsi.length} ortakSayi={ozet.toplam} bosta={ozet.ustlenilmedi} onSec={sekmeSec} />
      <EsyaEkleGirisi metin={kip === 'ortak' ? t('bavul.ortakEsyaEkle') : t('bavul.esyaEkle')} onPress={ekleyiAc} />
    </>
  );
  const bildirim = bekleyen ? (
    <BavulBildirimi
      metin={bekleyen.metin}
      olay={bekleyen}
      eylem={{
        metin: t('canta.bant.geriAl'),
        onPress: () => {
          // Taşıma geri alınınca eşya bavulumda yerine döner; oraya geçilir.
          if (bekleyen.tip === 'ortaga') {
            setKip('benim');
            setTasinan(null);
          }
          islem.geriAl();
        },
      }}
    />
  ) : hata ? (
    <BavulBildirimi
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
  const altBosluk = 24 + (bildirim ? BILDIRIM_BOSLUGU : 0);
  const verilecekKisiler = kisiler.filter((k) => !k.ben);
  // #834 KK3: verilecek kimse kalmadıysa (son öteki üye ayrıldı) sayfa açılmaz; durum da dolu kalmaz, üye gelince kendiliğinden açılmaz.
  if (verilecek && verilecekKisiler.length === 0) setVerilecek(null);
  const ekleKipi = ekleAcik?.kip ?? kip;

  return (
    <View style={bavulStil.ekran}>
      {kip === 'ortak' ? (
        <OrtakBavul
          ust={ust}
          ortak={ortak}
          kisiler={kisiler}
          benId={benId}
          yonetici={yonetici}
          vurgulu={kremOrtak ?? (gecen ? `${GECICI_ONEK}${gecen.id}` : null)}
          ustlenKapali={yeniBosalan}
          altBosluk={altBosluk}
          onUstlen={ustlen}
          onIsaretle={isaretle}
          onKimGetirecek={setKimGetirecek}
          onKimGetiriyor={kimGetiriyorDokun}
          onSil={ortakMaddeyiSil}
        />
      ) : (
        <BenimBavulum
          ust={ust}
          maddeler={maddeler}
          ustlendiklerim={benimOrtak}
          ozelKategoriler={ozelKategoriler}
          vurgulu={menu?.id ?? null}
          altBosluk={altBosluk}
          onIsaretle={isaretle}
          onMenu={(m) => {
            islem.kapat();
            hataKapat();
            setMenu(m);
          }}
        />
      )}
      {bildirim}
      {ekleAcik ? (
        <EsyaEkleSayfasi
          key={ekleAcik.anahtar}
          acik
          kip={ekleKipi}
          onKapat={() => setEkleAcik(null)}
          esyalar={esyalar.data ?? []}
          esyaDurumu={esyalar.data ? 'hazir' : esyalar.isError ? 'hata' : 'yukleniyor'}
          onEsyaTekrar={() => void esyalar.refetch()}
          ozelKategoriler={ozelKategoriler}
          mevcutAdlar={(ekleKipi === 'ortak' ? ortak : benimHepsi).map((m) => m.ad)}
          turler={turler}
          ay={geziAyi(seyahat)}
          onEkle={(e) => esyalariEkle(ekleKipi, e)}
        />
      ) : null}
      {menu ? (
        <SatirMenusu
          acik
          ad={menu.ad}
          onKapat={() => setMenu(null)}
          onOrtaga={() => ortagaTasi(menu)}
          onVer={
            digerUyeVar
              ? () => {
                  setVerilecek(menu);
                  setMenu(null);
                }
              : undefined
          }
          onCikar={() => {
            cikarMaddeyi(menu);
            setMenu(null);
          }}
        />
      ) : null}
      {kimGetirecek ? (
        <KimGetirecekSayfasi key={kimGetirecek.id} acik onKapat={() => setKimGetirecek(null)} madde={kimGetirecek} kisiler={kisiler} sayilar={ustlenmeSayilari(ortak)} onSec={ata} />
      ) : null}
      {verilecek && verilecekKisiler.length > 0 ? (
        <BaskasinaVerSayfasi key={verilecek.id} acik onKapat={() => setVerilecek(null)} maddeAdi={verilecek.ad} kisiler={verilecekKisiler} onVer={ver} />
      ) : null}
    </View>
  );
}
