import { router, useNavigation } from 'expo-router';
import { useLayoutEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { DavetLinkAlani } from '@/components/DavetLinkAlani';
import { GeriAlBandi } from '@/components/listem/GeriAlBandi';
import { PaylasimCekmecesi } from '@/components/paylasim/PaylasimCekmecesi';
import { GezilerimIskeleti } from '@/components/seyahatler/GezilerimIskeleti';
import { SecimEkrani, secimBildirimAlti } from '@/components/seyahatler/SecimModu';
import { BolumBasligi, BosHal, DavetKartiV14, GecmisSatiriV14, Izgara, SimdiKarti, TumDavetlerBag, YaklasanKarti, YeniGeziDugmesi } from '@/components/seyahatler/GezilerimV14';
import { Buton } from '@/components/ui/Buton';
import { KisaBildirim, useBantVarkenBeklet, useKisaBildirim } from '@/components/ui/KisaBildirim';
import { karsilamaKapaklari, useKarsilamaKapagi } from '@/features/anasayfa/karsilama';
import { seyahatKapagi, yedekKapak } from '@/features/anasayfa/v9';
import { useArkadasPaylasimlari } from '@/features/arkadaslar/sorgular';
import { anaSayfaBasligi, davetEtiketi, dugmeIpuclari, useDavetEylemleri } from '@/features/davet/uygulamaIci';
import { useSehirKapaklari, type SehirKapagi } from '@/features/icerik/sehirKapaklari';
import { useProfil } from '@/features/profil/sorgular';
import { useSeyahatEylemleri } from '@/features/seyahatler/eylemler';
import { useKaydirmaYeri } from '@/features/seyahatler/kaydirmaYeri';
import {
  arkadaslarNerede,
  arkadaslarNeredeMetni,
  bosMu,
  davetAltV14,
  davetleriBol,
  ekipKisileri,
  gecmisAltV14,
  gezilerimBolumleri,
  simdiBasligi,
  uyeYuzleri,
  yaklasanAltV14,
} from '@/features/seyahatler/gezilerim';
import { useSeyahatler } from '@/features/seyahatler/sorgular';
import { useOdakDonusu, useTopluSecim } from '@/features/seyahatler/topluSecim';
import { yeniGirisNo } from '@/features/sihirbaz/girisler';
import { seyahatAdi } from '@/features/sihirbaz/sihirbaz';
import { t } from '@/i18n';
import { useAnaSayfaBolumleri } from '@/lib/anaSayfa';
import { useCevrimdisi } from '@/lib/baglanti';
import { useOturum } from '@/lib/oturum';
import type { SeyahatOzet } from '@/lib/tipler';
import { gunSayisi } from '@/lib/zaman';
import { renk, yazi } from '@/theme';
import { IskeletIcerik, IskeletKapsayici, sorgularBekleniyor, useIskelet, veriBekleniyor } from '@/ui/Iskelet';

/**
 * #687 Gezilerim v14 (UX önerileri kanvası › "Gezilerim v14 · ONAYLI": `Gezilerim_v14_Dolu` · `Gezilerim_v14_Bos`, not
 * `nGez14`). Alt menünün Gezilerim sekmesi:
 * - KK1: "Gezilerim" (28/800), sağda lacivert çerçeveli "+ Yeni gezi" → gezi oluşturma (#574, her girişte yeni `n`).
 * - KK2: #573'ün bekleyen davetleri en üstte; en çok 2, fazlası "Tüm davetler".
 * - KK3: süren gezi 168 pt fotoğraflı kart ("Şimdi", "{şehir} · N. gün" `trips.tz` ile, yüzler, "Aç").
 * - KK4: Yaklaşan ikili ızgara (176 pt): "tarih · N gün kaldı"; tarihsizler "Tarih bekliyor", en sonda.
 * - KK5: Geçmiş yeniden eskiye, ilk 3 + "Tümü (N)" (her zaman; eski liste düzenine yol, KK8); en son gezide "Bu ekiple yine git" (KK7), diğerlerinde "Paylaş" (#454).
 * - KK6: gezi yoksa boş hal (karşılama görseli dönüşümlü, "+ Yeni gezi başlat", "Geziye katıl", arkadaşlar satırı).
 * - KK7: "Bu ekiple yine git" gezi oluşturmayı eski gezinin (misafir olmayan) üyeleri "Kimlerle?"de seçili açar; gezi kurulunca
 *   #574'ün yolu bu kişilere #573 daveti yollar (`davet_gonder`). Kimse otomatik eklenmez; her biri "Katıl" der.
 * - KK8: eski liste düzeni "Tümü" ekranında (`/gezilerim-tumu`).
 * - #754 (Gezilerim v17): karta basılı tutunca çoklu seçim (`SecimEkrani`); ekrandaki bütün geziler satır olarak listelenir,
 *   toplu silme / ayrılma onay sayfasıyla. Modda alt menü gizlenir (`Gezilerim_v17_Secim`'de yok; `AltMenu` `tabBarStyle`
 *   `display: 'none'`'a uyar). Ekran okuyucu eylemleri tek kart için aynen kalır.
 * - #1000 KK2 · KK4 (kanvas r49 `Iskelet_v49_Gezilerim`): geziler ve davetler 300 ms'de gelmezse iskelet; ikisi birlikte
 *   bitince tek seferde kalkar (kapaklar beklenmez, kendi bloğunda solar; hesapsız oturumda liste boş kabul edilir), içerik (davet kartı dahil) yerinde solarak gelir. Başlık ve "+ Yeni gezi" beklerken de gerçek.
 * Google'a istek yok: kapaklar BO'dan, yüzler baş harf.
 */
export default function GezilerimEkrani() {
  const seyahatler = useSeyahatler();
  const bildirim = useKisaBildirim();
  const davet = useDavetEylemleri(bildirim.goster);
  const { session, hazir, hesapli } = useOturum();
  const benId = session?.user.id;
  // #895 KK3: kapaklar taslak şehirlerden de (yalnız kapak alanları).
  const sehirler = useSehirKapaklari();
  const profil = useProfil();
  const cevrimdisi = useCevrimdisi();
  const { eylemler, tekrarKur } = useSeyahatEylemleri(bildirim.goster);
  const [paylasilan, setPaylasilan] = useState<SeyahatOzet | null>(null);

  // #1000 inceleme 2: hesapsız oturumda (oturum hazır, hesap yok) liste sorgusu kapalıdır (`enabled: hesapli`) ve hiç gelmez;
  // liste boş kabul edilir: iskelet yerine boş hal (`BosBolum`, hesapsız haliyle).
  const liste = seyahatler.data ?? (hazir && !hesapli ? BOS_LISTE : undefined);
  const bolumler = useMemo(() => gezilerimBolumleri(liste ?? []), [liste]);
  // #754 KK1: seçim modunda ekrandaki geziler (süren, yaklaşan, Geçmiş'in görünen ilk 3'ü) bu sırayla satır olur.
  const secilebilir = useMemo(() => [...bolumler.simdi, ...bolumler.yaklasan, ...bolumler.gecmis], [bolumler]);
  const gecmisIdler = useMemo(() => new Set(bolumler.gecmis.map((sy) => sy.id)), [bolumler]);
  const secim = useTopluSecim(secilebilir, bildirim.goster);
  // #607 KK5: "Geri al" bandı çizildiği sürece (seçim modunda bant yok) gelen bildirim bant kapanınca gösterilir.
  useBantVarkenBeklet(bildirim.askida, !!davet.bekleyen && !secim.acik);
  const kaydirma = useKaydirmaYeri(secim.acik);
  // #840 KK4: ✕ / "Seçimi kaldır" ile moddan çıkınca ekran okuyucu odağı modu açan karta döner.
  const odakRef = useOdakDonusu(secim);
  const alan = useSafeAreaInsets();
  const gezinme = useNavigation();
  // Boyamadan önce: mod açıldığı ilk karede menü görünmesin.
  useLayoutEffect(() => {
    gezinme.setOptions({ tabBarStyle: secim.acik ? { display: 'none' } : undefined });
  }, [gezinme, secim.acik]);
  const bos = !!liste && bosMu(bolumler);
  // #1000 KK2: davetler ve geziler birlikte beklenir; davet kartı sonradan gelip içeriği itmez. Kapaklar (`sehirler`) beklenmez:
  // fotoğraf kendi bloğunun üstünde solarak gelir (inceleme 2 · 1). Gezi listesi gelmeden (hata da yokken) ekran çizilemez:
  // iskelet. Hesapsız oturumda liste boş.
  // #1018 KK1: soğuk açılışta ağ yoksa sorgu bekletilir (`fetchStatus: 'paused'`) ve liste hiç gelmez: sonsuz iskelet yerine
  // hata satırının yerinde çevrimdışı metni ("Bağlantı yok. Bağlanınca tekrar dene.") + Tekrar dene; bağlantı gelince sorgu
  // kendiliğinden sürer ve liste solarak gelir.
  const cevrimdisiBos = !liste && !seyahatler.isError && seyahatler.fetchStatus === 'paused';
  const iskelet = useIskelet(!cevrimdisiBos && (veriBekleniyor({ data: liste, isError: seyahatler.isError }) || sorgularBekleniyor(seyahatler, davet.yukleniyor)));
  // İçerikten sonra liste yeniden boşalırsa (ör. sorgu anahtarı sıfırlandı) çizilen iskelet de beklemedir: nabız ve `aria-busy`.
  const yenidenBekliyor = iskelet.evre === 'icerik' && !liste && !seyahatler.isError && !cevrimdisiBos;
  const davetler = davetleriBol(davet.davetler);

  const yeni = () => router.push({ pathname: '/(tabs)/yeni', params: { n: yeniGirisNo() } });
  const ac = (id: string) => router.push({ pathname: '/seyahat/[id]', params: { id } });
  const kapak = (sy: SeyahatOzet) => seyahatKapagi(sy, sehirler.data);
  const yineGit = (ekip: string[]) => router.push({ pathname: '/(tabs)/yeni', params: { arkadas: ekip.join(','), n: yeniGirisNo() } });

  if (secim.acik)
    return (
      <SafeAreaView style={s.ekran} edges={['top']}>
        <SecimEkrani secim={secim} liste={secilebilir} kapak={kapak} tekrarKurulur={gecmisIdler} onTekrarKur={tekrarKur} />
        {/* #763 KK2: hata sonrası mod açık kaldığında sonuç bildirimi alt çubuğun üstünde görünür. */}
        <KisaBildirim metin={bildirim.metin} alt={secimBildirimAlti(alan.bottom)} />
      </SafeAreaView>
    );

  return (
    <SafeAreaView style={s.ekran} edges={['top']}>
      <IskeletKapsayici evre={iskelet.evre} etiket={t('iskelet.gezilerim')} style={s.kapsayici} testID="gezilerim-kapsayici" bolumBekliyor={yenidenBekliyor}>
        <ScrollView {...kaydirma} contentContainerStyle={s.icerik} refreshControl={<RefreshControl refreshing={seyahatler.isRefetching} onRefresh={() => Promise.all([seyahatler.refetch(), davet.yenile()])} />}>
          <View style={s.ust}>
            <Text accessibilityRole="header" style={s.baslik}>
              {t('seyahatlerim.baslik')}
            </Text>
            {/* KK6: boş halde üstte düğme yok (kanvas `Gezilerim_v14_Bos`); turuncu "+ Yeni gezi başlat" aşağıda. */}
            {bos ? null : <YeniGeziDugmesi onPress={yeni} />}
          </View>

          {iskelet.evre === 'iskelet' ? <GezilerimIskeleti /> : null}
          {iskelet.evre === 'icerik' ? (
            <IskeletIcerik solarak={iskelet.solarak} testID="gezilerim-icerik">
              {davetler.gorunen.map((d) => (
                <DavetKartiV14
                  key={d.id}
                  testID={`davet-satiri-${d.id}`}
                  baslik={anaSayfaBasligi(d)}
                  etiket={davetEtiketi(d)}
                  alt={davetAltV14(d)}
                  // Adı boş kişi atlanır (`uyeYuzleri` gibi).
                  yuzler={d.kisiler.filter((k) => k.ad?.trim()).slice(0, 3).map((k) => ({ id: String(k.sira), ad: k.ad!.trim(), foto: k.foto }))}
                  ipucu={dugmeIpuclari(d)}
                  mesgul={davet.katilan === d.id}
                  onSimdiDegil={() => davet.reddet(d)}
                  onKatil={() => davet.katil(d)}
                />
              ))}
              {davetler.fazla ? <TumDavetlerBag onPress={() => router.push({ pathname: '/gezilerim-tumu', params: { bolum: 'davetler' } })} /> : null}

              {!liste ? (
                seyahatler.isError || cevrimdisiBos ? (
                  // #405 inceleme 2: veri yokken boş başlık "seyahatlerim silindi" sanılmasın; #388 kalıbı, ham hata gösterilmez.
                  // #1018 KK1: çevrimdışı bekletilen ilk yüklemede aynı satır, bağlantı metniyle.
                  <View style={s.hata} testID={cevrimdisiBos ? 'gezilerim-cevrimdisi' : undefined}>
                    <Text style={s.hataMetin}>{t(cevrimdisiBos ? 'seyahatlerim.cevrimdisi' : 'seyahatlerim.hata')}</Text>
                    <Buton baslik={t('seyahatlerim.tekrarDene')} tur="ikincil" onPress={() => seyahatler.refetch()} yukleniyor={seyahatler.isFetching} />
                  </View>
                ) : (
                  // İçerikten sonra liste yeniden boşalırsa (ör. sorgu anahtarı sıfırlandı) boş ekran yerine iskelet; kapsayıcı
                  // `yenidenBekliyor` ile meşgul ve nabız atar (inceleme 2 · 5).
                  <GezilerimIskeleti />
                )
              ) : bos ? (
                <BosBolum sehirler={sehirler.data} hesapli={hesapli} onYeni={yeni} />
              ) : (
                <>
                  {bolumler.simdi.map((sy) => (
                    <SimdiKarti
                      key={sy.id}
                      kimlik={sy.id}
                      kapak={kapak(sy)}
                      baslik={simdiBasligi(sy)}
                      yuzler={uyeYuzleri(sy.members, benId, 4)}
                      eylemler={eylemler(sy, false)}
                      onAc={() => ac(sy.id)}
                      onUzunBas={() => secim.baslat(sy.id)}
                      odakRef={odakRef(sy.id)}
                    />
                  ))}

                  {bolumler.yaklasan.length > 0 ? (
                    <>
                      <BolumBasligi baslik={t('gezilerimV14.yaklasan')} />
                      <Izgara>
                        {bolumler.yaklasan.map((sy) => (
                          <YaklasanKarti
                            key={sy.id}
                            kimlik={sy.id}
                            kapak={kapak(sy)}
                            ad={seyahatAdi(sy)}
                            alt={yaklasanAltV14(sy)}
                            yuzler={uyeYuzleri(sy.members, benId, 3)}
                            eylemler={eylemler(sy, false)}
                            onAc={() => ac(sy.id)}
                            onUzunBas={() => secim.baslat(sy.id)}
                            odakRef={odakRef(sy.id)}
                          />
                        ))}
                      </Izgara>
                    </>
                  ) : null}

                  {bolumler.gecmisToplam > 0 ? (
                    <>
                      <BolumBasligi
                        baslik={t('gezilerimV14.gecmis')}
                        sag={t('gezilerimV14.tumu', { n: bolumler.gecmisToplam })}
                        sagEtiket={t('gezilerimV14.tumuEtiket', { n: bolumler.gecmisToplam })}
                        onSag={() => router.push({ pathname: '/gezilerim-tumu', params: { bolum: 'gecmis' } })}
                      />
                      {bolumler.gecmis.map((sy, i) => {
                        const ekip = i === 0 ? ekipKisileri(sy, benId) : [];
                        const ad = seyahatAdi(sy);
                        // KK5 · KK7: en son gezide "Bu ekiple yine git"; ekip yoksa (yalnız gittiysen) o satırda da "Paylaş".
                        const eylem =
                          ekip.length > 0
                            ? { metin: t('gezilerimV14.yineGit'), ipucu: t('gezilerimV14.yineGitIpucu'), onPress: () => yineGit(ekip) }
                            : { metin: t('gezilerimV14.paylas'), ipucu: t('gezilerimV14.paylasIpucu', { ad }), onPress: () => setPaylasilan(sy) };
                        return (
                          <GecmisSatiriV14
                            key={sy.id}
                            kimlik={sy.id}
                            kapak={kapak(sy)}
                            ad={ad}
                            alt={gecmisAltV14(sy)}
                            yuzler={uyeYuzleri(sy.members, benId, 3)}
                            eylemler={eylemler(sy, true)}
                            onAc={() => ac(sy.id)}
                            onUzunBas={() => secim.baslat(sy.id)}
                            odakRef={odakRef(sy.id)}
                            eylem={eylem}
                          />
                        );
                      })}
                    </>
                  ) : null}
                </>
              )}
            </IskeletIcerik>
          ) : null}
        </ScrollView>
      </IskeletKapsayici>
      {paylasilan ? (
        <PaylasimCekmecesi
          acik
          onKapat={() => setPaylasilan(null)}
          seyahat={{ id: paylasilan.id, city_label: paylasilan.city_label, name: paylasilan.name }}
          benimAdim={profil.data?.name ?? null}
          gunSayisi={gunSayisi(paylasilan.start_date, paylasilan.end_date)}
          durakSayisi={paylasilan.places[0]?.count ?? 0}
          kisiSayisi={paylasilan.members.length}
          kisiKip="gezdi"
          onArkadasEkle={() => {
            const id = paylasilan.id;
            setPaylasilan(null);
            ac(id);
          }}
          cevrimdisi={cevrimdisi}
        />
      ) : null}
      {davet.bekleyen ? <GeriAlBandi metin={t('davet.kutu.geriCevirdin')} olay={davet.bekleyen} onGeriAl={davet.geriAl} /> : <KisaBildirim metin={bildirim.metin} />}
    </SafeAreaView>
  );
}

/**
 * KK6: boş hal. Görsel BO'nun `karsilama` bölümünden (#586/#590), ana sayfayla aynı sırayla dönüşümlü (her açılışta sıradaki);
 * bölüm yoksa Eskişehir'in BO kapağı. "Geziye katıl" link ya da kod yapıştırma alanını açar (`DavetLinkAlani`, davet sayfasına
 * gider). Arkadaş satırı Arkadaşlar akışından 2 kişi; akış boşsa (ya da misafirsen) satır yok.
 */
function BosBolum({ sehirler, hesapli, onYeni }: { sehirler: SehirKapagi[] | undefined; hesapli: boolean; onYeni: () => void }) {
  const bolumler = useAnaSayfaBolumleri();
  const kapaklar = useMemo(() => karsilamaKapaklari(bolumler.data), [bolumler.data]);
  const secilen = useKarsilamaKapagi(kapaklar);
  const kapak = bolumler.isPending ? null : kapaklar.length > 0 ? secilen : yedekKapak(sehirler);
  const akis = useArkadasPaylasimlari(hesapli);
  const arkadaslar = useMemo(() => arkadaslarNerede(akis.data), [akis.data]);
  const [katilAcik, setKatilAcik] = useState(false);
  return (
    <BosHal
      kapak={kapak}
      onYeni={onYeni}
      onKatilAc={() => setKatilAcik((a) => !a)}
      katilAcik={katilAcik}
      katilAlani={katilAcik ? <DavetLinkAlani onToken={(token) => router.push({ pathname: '/r/[token]', params: { token } })} /> : null}
      arkadaslar={arkadaslar}
      arkadasMetni={arkadaslarNeredeMetni(arkadaslar)}
      onArkadaslar={() => router.navigate('/(tabs)/arkadaslar')}
    />
  );
}

/** Hesapsız oturumda liste (sabit: `useMemo` her çizimde yeniden hesaplamasın). */
const BOS_LISTE: SeyahatOzet[] = [];

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.zemin },
  kapsayici: { flex: 1 },
  icerik: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24 },
  // Kanvas: başlık satırı alttan 6; "+ Yeni gezi" 38 pt.
  ust: { minHeight: 44, paddingBottom: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  baslik: { fontFamily: yazi.ekstra, fontSize: 28, letterSpacing: -0.28, color: renk.metin },
  hata: { paddingTop: 24, gap: 12, alignItems: 'flex-start' },
  hataMetin: { fontFamily: yazi.normal, fontSize: 15, lineHeight: 21, color: renk.metin },
});
