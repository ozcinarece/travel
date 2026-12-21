import { useQueryClient } from '@tanstack/react-query';
import { Link, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MetinKutusu } from '@/components/yonetim/Form';
import { MekanArama, type MekanKimligi } from '@/components/yonetim/gezi/MekanArama';
import { IlDugme, IlSekmeleri, Rozet, SuzgecCipi, yCalisma } from '@/components/yonetim/il/IlCalismaOrtak';
import { IlArastirma } from '@/components/yonetim/il/IlArastirma';
import { IlAda } from '@/components/yonetim/il/IlAda';
import { IlGeziler } from '@/components/yonetim/il/IlGeziler';
import { IlIlgiAlanlari } from '@/components/yonetim/il/IlIlgiAlanlari';
import { IlOnaylar } from '@/components/yonetim/il/IlOnaylar';
import { IlYerPaneli } from '@/components/yonetim/il/IlYerPaneli';
import { IlYerTablosu } from '@/components/yonetim/il/IlYerTablosu';
import { Aciklama, YonetimSayfasi } from '@/components/yonetim/Kabuk';
import { yRenk } from '@/components/yonetim/tema';
import { arastirmaGorunumu, arastirmaZamani, istekGirdisi, type ArastirmaOdagi } from '@/features/yonetim/ilArastirma';
import { ilArastirmaAnahtari, ilArastirmaIste, useIlArastirma } from '@/features/yonetim/ilArastirmaSorgulari';
import { useIlGeziOzeti, useIlGezileri } from '@/features/yonetim/ilGeziSorgulari';
import { ornekPlan } from '@/features/yonetim/ornekPlan';
import { FOTO_DURUMLARI, YER_DURUMLARI, suzgecSayilari, yerleriSuz, type FotoDurumu, type IlYeri, type YerDurumu } from '@/features/yonetim/ilCalisma';
import {
  ilgiAlaniAcikYaz,
  ilgiAlaniKarar,
  ilIlgiAnahtari,
  ilTanitimAnahtari,
  ilPlanKurallariAnahtari,
  ilYerleriAnahtari,
  tanitimOnayla,
  useIlIlgiAlanlari,
  useIlIlgiEslemeleri,
  useIlPlanKurallari,
  useIlTanitim,
  useIlYerleri,
  yerDurumuYaz,
} from '@/features/yonetim/ilCalismaSorgulari';
import { bekleyenIlgi, bekleyenTanitim, fotoBekleyenler, onaySayilari, yeniYerler, type TanitimAlani } from '@/features/yonetim/ilOnaylar';
import { kategoriTahmini, silindiSirasi, yeniSira } from '@/features/yonetim/ilOneri';
import {
  IL_LISTELERI,
  ilListesiYayinla,
  ilOneriEkle,
  ilOneriGuncelle,
  ilOneriSil,
  useIlListeleri,
  type IlOneriAlanlari,
} from '@/features/yonetim/ilOneriSorgulari';
import { useYonetimSehirleri } from '@/features/yonetim/geziSorgulari';
import { ty } from '@/features/yonetim/metin';
import { onayliKopyaSil, useYerFotoAdaylari, YER_FOTO_ADAYLARI } from '@/features/yonetim/yerFotoSorgulari';
import { konumu } from '@/lib/konum';
import { yazi } from '@/theme';

type SekmeAnahtari = 'onaylar' | 'yerler' | 'ilgi' | 'geziler' | 'ada' | 'arastirma';

/**
 * #1574 B2a (kanvas UX önerileri r57 `BO_v54_Yerler`, not `nBO54`): /yonetim/il-calisma/<il>. Başlıkta il adı, Taslak/Yayında
 * rozeti, yer sayısı ve taslak ilde "Uygulamada yayınla". Sekmeler parça parça gelir; bu parçada Yerler: ilin BÜTÜN yerleri
 * (öneri, aday, yeni, elendi) tek tabloda, durum ve fotoğraf süzgeçleri, Ara, + Yer ekle; satıra basınca sağda fotoğraf
 * adayları ve durum düğmeleri. Eski "İl önerileri" sayfası sekmeler birleşene kadar durur (sürükleyerek sıralama orada).
 * #1574 B2b (`BO_v54_Onaylar`): ilk sekme Onaylar, rozetinde bekleyen karar sayısı; başlıkta "n yer · m onay bekliyor".
 * #1574 B5 (`BO_v53_Geziler`): Geziler sekmesi; ilin hazır gezileri ve kullanıcı gezilerinin yalnız toplu özeti.
 * #1574 B3a (`BO_v53_Arastirma`): Araştırma sekmesi; başlıkta "Araştırmayı başlat / ↻ yenile" (maliyet onayıyla), 6 adımlı
 * ilerleme. İsteği çalıştıran iş #1592 kararıyla gelir.
 * #1574 B4 (`BO_v53_IlgiAlanlari`): İlgi alanları sekmesi; Soru 1 seçenekleri (aç/kapa), plana soktukları yerler, plan
 * kuralları ve açık alanlardan anında 3 günlük örnek plan.
 * #1574 B4b: Geziler'de "Örnek plandan" aynı planı taslak geziye çevirir.
 * #1574 B6 (`BO_v53_3B`): 3B ada sekmesi; adası olan ilde sayfanın kendisi, olmayanda yer tutucu ve durum.
 */
export default function IlCalismaSayfasi() {
  const { il: slug } = useLocalSearchParams<{ il: string }>();
  const qc = useQueryClient();
  const listeler = useIlListeleri();
  const liste = listeler.data?.find((l) => l.il_slug === slug);
  const yerSorgu = useIlYerleri(slug);
  const fotoSorgu = useYerFotoAdaylari(slug);
  const tanitimSorgu = useIlTanitim(slug);
  const ilgiSorgu = useIlIlgiAlanlari(slug);
  const [sekme, setSekme] = useState<SekmeAnahtari>('onaylar');
  const sehirler = useYonetimSehirleri();
  const [durum, setDurum] = useState<YerDurumu | null>(null);
  const [foto, setFoto] = useState<FotoDurumu | null>(null);
  const [metin, setMetin] = useState('');
  const [aramaAcik, setAramaAcik] = useState(false);
  const [eklemeAcik, setEklemeAcik] = useState(false);
  // PRD §7: seçilen yerden yalnız kimlik ve tür tutulur; listede görünecek ad Ece'nin yazdığı metindir.
  const [secilenMekan, setSecilenMekan] = useState<MekanKimligi | null>(null);
  const [yeniAd, setYeniAd] = useState('');
  const [seciliId, setSeciliId] = useState<string | null>(null);
  const [hata, setHata] = useState(false);
  const [yayinMesgul, setYayinMesgul] = useState(false);
  const [silinemeyen, setSilinemeyen] = useState<{ yol: string; ad: string } | null>(null);
  const [yenidenMesgul, setYenidenMesgul] = useState(false);

  const yerler = useMemo(() => yerSorgu.data ?? [], [yerSorgu.data]);
  const bekleyen = useMemo(() => fotoSorgu.data?.yerler ?? [], [fotoSorgu.data]);
  const adresler = fotoSorgu.data?.adresler ?? {};
  const adaySayilari = useMemo(() => new Map(bekleyen.map((b) => [b.oneri_id, b.adaylar.length] as const)), [bekleyen]);
  const suzgec = { durum, foto, metin };
  const gorunen = yerleriSuz(yerler, suzgec, adaySayilari);
  const sayilar = suzgecSayilari(yerler, suzgec, adaySayilari);
  // Seçili yer süzgeçten düşse de (ör. "Yeni" süzgecinde Ele) panel o yerde kalır; hata ve sonuç orada görünür.
  const secili = (seciliId ? yerler.find((y) => y.id === seciliId) : null) ?? gorunen[0] ?? null;
  const anahtar = ilYerleriAnahtari(slug);
  const sehir = sehirler.data?.find((s) => s.slug === slug);
  const geziSorgu = useIlGezileri(sehir?.id);
  // Özet yalnız sekme açılınca istenir (seyahat tablolarını sayar).
  const ozetSorgu = useIlGeziOzeti(sekme === 'geziler' ? slug : undefined);
  const arastirmaSorgu = useIlArastirma(slug);
  // Eşleme ve kurallar yalnız sekme açılınca istenir.
  // Geziler'deki "Örnek plandan" (B4b) da aynı eşlemeden planı kurar.
  const eslemeSorgu = useIlIlgiEslemeleri(sekme === 'ilgi' || sekme === 'geziler' ? slug : undefined);
  const kuralSorgu = useIlPlanKurallari(sekme === 'ilgi' ? slug : undefined);
  const [planYenileniyor, setPlanYenileniyor] = useState(false);
  const geziOrnekPlani = useMemo(
    () => (sekme === 'geziler' && eslemeSorgu.data && yerSorgu.data ? ornekPlan(eslemeSorgu.data, yerSorgu.data) : null),
    [sekme, eslemeSorgu.data, yerSorgu.data],
  );
  const arastirma = arastirmaSorgu.data ?? null;
  const arastirmaHali = arastirmaGorunumu(arastirma);
  const [odak, setOdak] = useState<ArastirmaOdagi[]>([]);
  const [odakNotu, setOdakNotu] = useState('');
  const [arastirmaMesgul, setArastirmaMesgul] = useState(false);
  const [arastirmaHata, setArastirmaHata] = useState(false);
  const [arastirmaTavan, setArastirmaTavan] = useState(false);
  const [arastirmaMevcut, setArastirmaMevcut] = useState(false);

  const onay = useMemo(() => {
    const g = {
      yer: yeniYerler(yerler),
      foto: fotoBekleyenler(yerler, bekleyen),
      tanitim: bekleyenTanitim(tanitimSorgu.data ?? []),
      ilgi: bekleyenIlgi(ilgiSorgu.data ?? []),
    };
    return { ...g, sayilar: onaySayilari(g) };
  }, [yerler, bekleyen, tanitimSorgu.data, ilgiSorgu.data]);
  const onayHazir = !!yerSorgu.data && !!fotoSorgu.data && !!tanitimSorgu.data && !!ilgiSorgu.data;

  const kucukResim = (y: IlYeri): string | null => {
    if (y.foto_url) return y.foto_url;
    const ilk = bekleyen.find((b) => b.oneri_id === y.id)?.adaylar[0];
    return ilk ? (adresler[ilk.yol] ?? null) : null;
  };

  /** Yazar, önbelleği tazeler (il listeleri öneki il önerileri sayfasını da kapsar). */
  const yaz = async (is: () => Promise<void>, iyimser?: (l: IlYeri[]) => IlYeri[], firlat = false): Promise<boolean> => {
    setHata(false);
    if (iyimser) await qc.cancelQueries({ queryKey: anahtar });
    if (iyimser) qc.setQueryData<IlYeri[]>(anahtar, (l) => (l ? iyimser(l) : l));
    let tamam = true;
    try {
      await is();
    } catch (e) {
      tamam = false;
      if (firlat) {
        await qc.invalidateQueries({ queryKey: IL_LISTELERI });
        throw e;
      }
      setHata(true);
    }
    await qc.invalidateQueries({ queryKey: IL_LISTELERI });
    return tamam;
  };

  const durumYaz = async (id: string, d: YerDurumu) => {
    setSeciliId(id);
    await yaz(
      () => yerDurumuYaz(id, d),
      (l) => l.map((y) => (y.id === id ? { ...y, durum: d, gorunur: d === 'oneri' } : y)),
      true,
    );
  };
  const degis = (id: string, alanlar: IlOneriAlanlari) =>
    void yaz(
      () => ilOneriGuncelle(id, alanlar),
      (l) => l.map((y) => (y.id === id ? { ...y, ...alanlar } : y)),
    );
  const sil = (id: string) => {
    if (!slug) return;
    const kalan = silindiSirasi(yerler, id);
    setSeciliId(null);
    void yaz(
      () => ilOneriSil(slug, id, kalan),
      (l) => kalan.map((k, i) => ({ ...l.find((y) => y.id === k)!, sira: i + 1 })),
    );
  };
  const fotoDegisti = () => Promise.all([qc.invalidateQueries({ queryKey: YER_FOTO_ADAYLARI }), qc.invalidateQueries({ queryKey: anahtar })]);

  const eklemeKapat = () => {
    setEklemeAcik(false);
    setSecilenMekan(null);
    setYeniAd('');
  };
  const ekle = async () => {
    const ad = yeniAd.trim();
    if (!slug || !secilenMekan || !ad) return;
    const mekan = secilenMekan;
    // Alanlar yalnız yazma başarılıysa temizlenir; hata olursa yazılan ad kutuda kalır.
    if (await yaz(() => ilOneriEkle(slug, { place_id: mekan.place_id, tip: mekan.tip, ad }, kategoriTahmini(mekan.tip, null), yeniSira(yerler)))) eklemeKapat();
  };
  const yayinla = async () => {
    if (!slug || !window.confirm(ty('ilCalisma.yayinlaOnay', { il: liste?.il ?? slug }))) return;
    setYayinMesgul(true);
    await yaz(() => ilListesiYayinla(slug));
    setYayinMesgul(false);
  };

  const tanitimYaz = async (alan: TanitimAlani, deger: unknown, duzenlendi: boolean) => {
    if (!slug) return;
    await tanitimOnayla(slug, alan, deger, duzenlendi);
    await qc.invalidateQueries({ queryKey: ilTanitimAnahtari(slug) });
  };
  // Onaylar'da iyimser yazma yok: satır istek bitmeden listeden düşerse hatası görünmez; başarıda tazelenince düşer.
  const onayDurumYaz = async (id: string, d: YerDurumu) => {
    await yerDurumuYaz(id, d);
    await qc.invalidateQueries({ queryKey: anahtar });
  };
  const ilgiYaz = async (id: string, karar: 'onay' | 'ret') => {
    await ilgiAlaniKarar(id, karar);
    await qc.invalidateQueries({ queryKey: ilIlgiAnahtari(slug) });
  };
  const ilgiAcikYaz = async (id: string, acik: boolean) => {
    await ilgiAlaniAcikYaz(id, acik);
    await qc.invalidateQueries({ queryKey: ilIlgiAnahtari(slug) });
  };
  /** "Örnek planı yenile": plan yerel hesaplanır; yenile, başka sekmede ya da oturumda değişen eşleme, yer ve kuralları tazeler. */
  const planYenile = async () => {
    setPlanYenileniyor(true);
    try {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ilIlgiAnahtari(slug) }),
        qc.invalidateQueries({ queryKey: anahtar }),
        qc.invalidateQueries({ queryKey: ilPlanKurallariAnahtari(slug) }),
      ]);
    } finally {
      setPlanYenileniyor(false);
    }
  };

  /** Maliyetli iş: önce tahmini maliyet ve süre onaylanır; istek yalnız kuyruğa yazılır. */
  const arastirmaBaslat = async () => {
    const m = (k: 'aiTutar' | 'konumTutar' | 'sureTutar') => ty(`ilCalisma.arastirma.maliyet.${k}`);
    if (!slug || arastirmaMesgul || !window.confirm(ty('ilCalisma.arastirma.onay', { il: liste?.il ?? slug, ai: m('aiTutar'), konum: m('konumTutar'), sure: m('sureTutar') }))) return;
    setArastirmaMesgul(true);
    setArastirmaHata(false);
    setArastirmaTavan(false);
    setArastirmaMevcut(false);
    try {
      const g = istekGirdisi(odak, odakNotu);
      const onceki = arastirma?.id;
      const donen = await ilArastirmaIste(slug, g.odak, g.not);
      qc.setQueryData(ilArastirmaAnahtari(slug), donen);
      // Sunucu var olan isteği döndürdüyse (başka admin açtı ya da bugün bitti) odak eklenmedi: söylenir, kutular kalır.
      if (donen.durum !== 'istendi' || donen.id === onceki) setArastirmaMevcut(true);
      else {
        setOdak([]);
        setOdakNotu('');
      }
    } catch (e) {
      // #1592: ayda en çok 10 il (veritabanı 54000).
      setArastirmaTavan((e as { code?: string } | null)?.code === '54000');
      setArastirmaHata(true);
    } finally {
      setArastirmaMesgul(false);
      void qc.invalidateQueries({ queryKey: ilArastirmaAnahtari(slug) });
    }
  };
  const arastirmaDugmesi =
    sekme !== 'arastirma' || arastirmaSorgu.isPending || arastirmaSorgu.isError ? null
    : arastirmaHali.tur === 'baslat' ? ty('ilCalisma.arastirma.baslat')
    : arastirmaHali.tur === 'yenile' ? ty('ilCalisma.arastirma.yenile')
    : null;
  const arastirmaOzeti =
    sekme === 'arastirma' && arastirma
      ? arastirma.aday_sayisi != null
        ? ty('ilCalisma.arastirma.ozetAday', { zaman: arastirmaZamani(arastirma.baslandi_at ?? arastirma.istendi_at), n: arastirma.aday_sayisi })
        : ty('ilCalisma.arastirma.ozet', { zaman: arastirmaZamani(arastirma.baslandi_at ?? arastirma.istendi_at) })
      : null;

  const sekmeler = [
    { anahtar: 'onaylar' as SekmeAnahtari, etiket: ty('ilCalisma.sekme.onaylar'), rozet: onayHazir ? onay.sayilar.hepsi : undefined },
    { anahtar: 'yerler' as SekmeAnahtari, etiket: ty('ilCalisma.sekme.yerler', { n: yerler.length }) },
    { anahtar: 'ilgi' as SekmeAnahtari, etiket: ilgiSorgu.data ? ty('ilCalisma.sekme.ilgi', { n: ilgiSorgu.data.length }) : ty('ilCalisma.sekme.ilgiSayisiz') },
    { anahtar: 'geziler' as SekmeAnahtari, etiket: geziSorgu.data ? ty('ilCalisma.sekme.geziler', { n: geziSorgu.data.length }) : ty('ilCalisma.sekme.gezilerSayisiz') },
    { anahtar: 'ada' as SekmeAnahtari, etiket: ty('ilCalisma.sekme.ada') },
    { anahtar: 'arastirma' as SekmeAnahtari, etiket: ty('ilCalisma.sekme.arastirma') },
  ];

  return (
    <YonetimSayfasi
      baslik={liste?.il ?? slug ?? ''}
      ust=""
      kirinti={
        <Link href={'/yonetim/il-calisma' as never} asChild>
          <Pressable accessibilityRole="link" hitSlop={{ top: 14, bottom: 14, left: 4, right: 4 }}>
            <Text style={s.kirinti}>{ty('ilCalisma.kirinti')}</Text>
          </Pressable>
        </Link>
      }
      rozet={
        liste ? (
          <View style={s.baslikYani}>
            <Rozet metin={ty(liste.yayinda ? 'ilCalisma.yayinda' : 'ilCalisma.taslak')} renk={liste.yayinda ? 'yesil' : 'turuncu'} />
            {yerSorgu.data ? (
              <Text style={s.ozet}>
                {arastirmaOzeti
                  ? onayHazir && onay.sayilar.hepsi
                    ? ty('ilCalisma.arastirma.ozetOnay', { arastirma: arastirmaOzeti, m: onay.sayilar.hepsi })
                    : arastirmaOzeti
                  : onayHazir && onay.sayilar.hepsi
                    ? ty('ilCalisma.ozetOnay', { n: yerler.length, m: onay.sayilar.hepsi })
                    : ty('ilCalisma.ozet', { n: yerler.length })}
              </Text>
            ) : null}
          </View>
        ) : undefined
      }
      eylemler={
        liste && (arastirmaDugmesi || !liste.yayinda) ? (
          <View style={s.eylemler}>
            {arastirmaDugmesi ? <IlDugme buyuk baslik={arastirmaDugmesi} yukleniyor={arastirmaMesgul} onPress={() => void arastirmaBaslat()} /> : null}
            {!liste.yayinda ? <IlDugme buyuk vurgu baslik={ty('ilCalisma.yayinla')} yukleniyor={yayinMesgul} onPress={() => void yayinla()} /> : null}
          </View>
        ) : undefined
      }>
      {listeler.isPending || (liste && yerSorgu.isPending) ? <Aciklama>{ty('ilCalisma.yukleniyor')}</Aciklama> : null}
      {listeler.isError || yerSorgu.isError ? <Aciklama>{ty('ilCalisma.yuklenemedi')}</Aciklama> : null}
      {listeler.data && !liste ? <Aciklama>{ty('ilCalisma.ilYok')}</Aciklama> : null}
      {liste ? (
        <View style={s.govde}>
          <IlSekmeleri sekmeler={sekmeler} secili={sekme} onSec={setSekme} />
          {sekme === 'arastirma' ? (
            arastirmaSorgu.isError ? (
              <Aciklama>{ty('ilCalisma.arastirma.yuklenemedi')}</Aciklama>
            ) : arastirmaSorgu.isPending ? (
              <Aciklama>{ty('ilCalisma.yukleniyor')}</Aciklama>
            ) : (
              <IlArastirma
                istek={arastirma}
                odak={odak}
                not={odakNotu}
                onOdak={(o) => setOdak((l) => (l.includes(o) ? l.filter((x) => x !== o) : [...l, o]))}
                onNot={setOdakNotu}
                onTekrar={() => void arastirmaBaslat()}
                mesgul={arastirmaMesgul}
                hata={arastirmaHata}
                tavan={arastirmaTavan}
                mevcut={arastirmaMevcut}
              />
            )
          ) : sekme === 'ilgi' ? (
            eslemeSorgu.isError || yerSorgu.isError ? (
              <Aciklama>{ty('ilCalisma.ilgi.yuklenemedi')}</Aciklama>
            ) : !eslemeSorgu.data || !yerSorgu.data ? (
              <Aciklama>{ty('ilCalisma.yukleniyor')}</Aciklama>
            ) : (
              <IlIlgiAlanlari
                ilAdi={liste.il}
                alanlar={eslemeSorgu.data}
                yerler={yerler}
                kurallar={kuralSorgu.data}
                kuralHata={kuralSorgu.isError}
                onAcik={ilgiAcikYaz}
                onYenile={() => void planYenile()}
                yenileniyor={planYenileniyor}
              />
            )
          ) : sekme === 'geziler' ? (
            sehirler.isError || geziSorgu.isError ? (
              <Aciklama>{ty('ilCalisma.geziler.yuklenemedi')}</Aciklama>
            ) : !sehirler.data || (sehir && !geziSorgu.data) ? (
              <Aciklama>{ty('ilCalisma.yukleniyor')}</Aciklama>
            ) : (
              <IlGeziler
                ilAdi={liste.il}
                sehirId={sehir?.id ?? null}
                geziler={geziSorgu.data ?? []}
                ozet={ozetSorgu.data}
                ozetHata={ozetSorgu.isError}
                ornekPlan={geziOrnekPlani}
              />
            )
          ) : sekme === 'ada' ? (
            <IlAda ilAdi={liste.il} slug={liste.il_slug} />
          ) : sekme === 'onaylar' ? (
            yerSorgu.isError || tanitimSorgu.isError || ilgiSorgu.isError || fotoSorgu.isError ? (
              <Aciklama>{ty('ilCalisma.onaylar.yuklenemedi')}</Aciklama>
            ) : !onayHazir ? (
              <Aciklama>{ty('ilCalisma.yukleniyor')}</Aciklama>
            ) : (
              <IlOnaylar
                yayinda={liste.yayinda}
                yerler={yerler}
                yeni={onay.yer}
                foto={onay.foto}
                adresler={adresler}
                tanitim={onay.tanitim}
                ilgi={onay.ilgi}
                sayilar={onay.sayilar}
                onDurum={onayDurumYaz}
                onFotoDegisti={fotoDegisti}
                onTanitim={tanitimYaz}
                onIlgi={ilgiYaz}
              />
            )
          ) : (
            <>
            <View style={s.cipler}>
              <SuzgecCipi etiket={ty('ilCalisma.hepsi', { n: sayilar.hepsi })} secili={!durum} onPress={() => setDurum(null)} />
              {YER_DURUMLARI.map((d) => (
                <SuzgecCipi
                  key={d}
                  etiket={ty('ilCalisma.durumSayi', { durum: ty(`ilCalisma.durum.${d}`), n: sayilar.durum[d] })}
                  secili={durum === d}
                  onPress={() => setDurum(durum === d ? null : d)}
                />
              ))}
              <View style={s.ayrac} />
              <Text style={s.cipEtiketi}>{ty('ilCalisma.fotoEtiket')}</Text>
              {FOTO_DURUMLARI.map((f) => (
                <SuzgecCipi
                  key={f}
                  etiket={ty('ilCalisma.durumSayi', { durum: ty(`ilCalisma.fotoSuzgec.${f}`), n: sayilar.foto[f] })}
                  secili={foto === f}
                  onPress={() => setFoto(foto === f ? null : f)}
                />
              ))}
              <View style={s.sag}>
                <IlDugme
                  baslik={ty('ilCalisma.ara')}
                  onPress={() => {
                    if (aramaAcik) setMetin('');
                    setAramaAcik(!aramaAcik);
                  }}
                />
                <IlDugme baslik={ty('ilOneri.yerEkle')} onPress={() => (eklemeAcik ? eklemeKapat() : setEklemeAcik(true))} />
              </View>
            </View>
            {aramaAcik ? (
              <MetinKutusu
                value={metin}
                onChangeText={setMetin}
                autoFocus
                maxLength={60}
                placeholder={ty('ilCalisma.araYerTutucu')}
                accessibilityLabel={ty('ilCalisma.ara')}
                style={s.arama}
              />
            ) : null}
            {eklemeAcik ? (
              <View style={s.ekleme}>
                <MekanArama
                  merkez={konumu(sehir) ?? undefined}
                  onKimlik={(m) => {
                    setSecilenMekan({ place_id: m.place_id, tip: m.tip });
                    setYeniAd('');
                  }}
                  onKimlikBirak={() => setSecilenMekan(null)}
                  seciliKimlik={secilenMekan?.place_id ?? null}
                  etiket={ty('ilOneri.ara')}
                />
                {secilenMekan ? (
                  <View style={s.yeniSatir}>
                    <MetinKutusu
                      value={yeniAd}
                      onChangeText={setYeniAd}
                      maxLength={120}
                      autoFocus
                      placeholder={ty('ilOneri.adYerTutucu')}
                      accessibilityLabel={ty('ilOneri.ad')}
                      onSubmitEditing={() => void ekle()}
                      style={s.yeniAd}
                    />
                    {yeniAd.trim() ? <IlDugme vurgu baslik={ty('ilOneri.kaydet')} onPress={() => void ekle()} /> : null}
                    <IlDugme baslik={ty('ilOneri.vazgec')} onPress={eklemeKapat} />
                  </View>
                ) : null}
              </View>
            ) : null}
            {hata ? (
              <Text style={s.hata} accessibilityRole="alert">
                {ty('ilCalisma.kaydedilemedi')}
              </Text>
            ) : null}
            {silinemeyen ? (
              <View style={s.kopyaHata}>
                <Text style={s.hata} accessibilityRole="alert">
                  {ty('yerFoto.kopyaSilinemedi', { ad: silinemeyen.ad })}
                </Text>
                <IlDugme
                  baslik={ty('yerFoto.kopyaYeniden')}
                  erisimEtiketi={ty('yerFoto.kopyaYenidenErisim', { ad: silinemeyen.ad })}
                  yukleniyor={yenidenMesgul}
                  onPress={() =>
                    void (async () => {
                      setYenidenMesgul(true);
                      try {
                        await onayliKopyaSil(silinemeyen.yol);
                        setSilinemeyen(null);
                      } catch {
                        // Satır kalır; yeniden denenebilir.
                      } finally {
                        setYenidenMesgul(false);
                      }
                    })()
                  }
                />
              </View>
            ) : null}
            {fotoSorgu.isError ? <Text style={s.hata}>{ty('yerFoto.adaylarYuklenemedi')}</Text> : null}
            <View style={s.izgara}>
              <View style={s.tablo}>
                {yerSorgu.data && !gorunen.length ? (
                  <Aciklama>{ty(yerler.length ? 'ilCalisma.suzgecBos' : 'ilCalisma.yerYok')}</Aciklama>
                ) : (
                  <IlYerTablosu yerler={gorunen} adaylar={adaySayilari} kucukResim={kucukResim} seciliId={secili?.id ?? null} onSec={setSeciliId} />
                )}
              </View>
              {secili ? (
                <View style={s.panel}>
                  <IlYerPaneli
                    key={secili.id}
                    yer={secili}
                    adaylar={bekleyen.find((b) => b.oneri_id === secili.id)?.adaylar ?? []}
                    adresler={adresler}
                    onDurum={(d) => durumYaz(secili.id, d)}
                    onDegis={(a) => degis(secili.id, a)}
                    onSil={() => sil(secili.id)}
                    onFotoDegisti={fotoDegisti}
                    onKopyaSilinemedi={setSilinemeyen}
                  />
                </View>
              ) : null}
            </View>
            <Text style={s.yardim}>{ty('ilCalisma.yerler.yardim')}</Text>
            </>
          )}
        </View>
      ) : null}
    </YonetimSayfasi>
  );
}

const s = StyleSheet.create({
  eylemler: { flexDirection: 'row', gap: 8 },
  baslikYani: { flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1, minWidth: 0 },
  kirinti: { fontFamily: yazi.normal, fontSize: 13, color: yCalisma.ikincil },
  kopyaHata: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  ozet: { fontFamily: yazi.normal, fontSize: 13, color: yCalisma.ikincil },
  govde: { gap: 14 },
  cipler: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  ayrac: { width: 1, height: 22, backgroundColor: yCalisma.cizgi, marginHorizontal: 6 },
  cipEtiketi: { fontFamily: yazi.ekstra, fontSize: 12, color: yCalisma.ikincil, marginRight: 2 },
  sag: { marginLeft: 'auto', flexDirection: 'row', gap: 6 },
  arama: { maxWidth: 360 },
  ekleme: { maxWidth: 520, gap: 8, zIndex: 2 },
  yeniSatir: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  yeniAd: { flex: 1 },
  izgara: { flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
  tablo: { flex: 1, minWidth: 0 },
  panel: { width: 392, flexShrink: 0 },
  hata: { fontFamily: yazi.kalin, fontSize: 13, color: yRenk.hata },
  yardim: { fontFamily: yazi.normal, fontSize: 13, color: yCalisma.ikincil },
});
