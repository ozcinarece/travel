// #932 Çanta v36 (UX önerileri kanvası r46 `Canta_v36_ProfilGruplu` · `Canta_v36_KategoriyeEkle`, not `nCanta36`): Profil ›
// Çantam — kategori başlıklı liste (#869/#893 tablosunun yerine; sekmenin gövdesi, başlık ve sayı sekmede: "Çantam (N)").
// - KK1: her kategori renkli bantla (#900 v29: ikon + BÜYÜK HARF ad + eşya sayısı), altında o kategorinin eşyaları. "Tümü"de
//   boş kategori bandı da ("0" ve artısıyla) dolu bantlardan sonra görünür; süzgeç seçiliyken boş kalan bant gizlenir (KK3).
// - KK2: satır eşya adı, sağda gezi türü etiketleri (kısa ad, ince çerçeve); türü yoksa düz "Her gezi". Satıra dokununca düzenleme
//   sayfası (#800, "Sil" ile); kaydırınca sil (#806 KK+T5: onaysız, bantta "{ad} silindi" + "Geri al", bant kapanınca yazılır).
// - KK3: sayılı süzgeç hapları aynen (Tümü, Her gezi, sonra kullanılan etiketler). KK4: üstteki "Yeni eşya yaz…" kutusu yok.
// - KK5–KK10: bandın artısı o bandın altında satır içi kutuyu açar (`KategoriyeEkle`); "Hangi gezilerde?" ön seçimi süzgeçten ya
//   da kategoriden (KK7), "+ Tür" gezi türü seçicisini açar.
// Liste ilk açılışta boşsa başlangıç listesi yüklenir (useEsyalar, #800 KK2). Kullanıcı hepsini sildiyse (#869 madde 1) haplar ve boş
// bantlar yerinde, bantların üstünde "Eşya listen boş" bloğu. Google ya da AI isteği yok.
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KaydirilirSatir } from '@/components/listem/KaydirilirSatir';
import {
  etiketAdi,
  etiketKisaAdi,
  ETIKETLER,
  grupSecimi,
  kategorideAyni,
  onSecimTurleri,
  profilGruplari,
  sabitSirala,
  suz,
  suzgecAdi,
  suzgecler,
  vurguAnahtari,
  yenilerOnde,
  type Esya,
  type Suzgec,
} from '@/features/canta/canta';
import { useEsyaKaydet, useEsyalar, useEsyaSil, useKategoriEkle, useOzelKategoriler } from '@/features/canta/sorgular';
import { useGeriAlinabilirIslem } from '@/features/mekanlar/geriAlinabilirSil';
import { t } from '@/i18n';
import { klavyeyiKapatanAlan } from '@/lib/klavye';
import { cantaV20, renk, yazi } from '@/theme';

import { CantaBandi, cantaStil } from './CantaParcalari';
import { EsyaSayfasi, type EsyaKaydi } from './EsyaSayfasi';
import { GeziTuruSecici } from './GeziTuruSecici';
import { EklendiYazisi, RenkliKategoriBandi, SatirIciKutu, TurEtiketi, useBandKorumasi, useKategoriyeEkle, useKlavyeOrtusmesi, useKutuKaydirma, vurguZemini } from './KategoriyeEkle';

/**
 * Gezi türü metni (ekran okuyucu ve düzenleme): etiketler sabit sırada; etiketsiz "Her gezi". Varsayılan kısa ad ("Deniz · Kamp",
 * #893); `ad` ile uzun ad ("Deniz tatili").
 */
export function geziTuruMetni(etiketler: readonly string[], ad: (e: string) => string = etiketKisaAdi): string {
  return etiketler.length ? ETIKETLER.filter((x) => etiketler.includes(x)).map(ad).join(t('canta.v28.ayrac')) : t('canta.herGezi');
}

/**
 * #898 KK6: listenin alt boşluğu. Bant varsa bandın üstünde biter (bant klavyeyle kalkar); yoksa klavye açıkken klavyenin örttüğü
 * kadar (+8) olur (son satırlar ve açık kutu klavyenin altında kalmaz; klavye güvenli alanı zaten örter), kapalıyken güvenli alan.
 */
export function tabloAltBoslugu({ bant, klavye, altKenar }: { bant: boolean; klavye: number; altKenar: number }): number {
  const altBant = Math.max(16, altKenar + 8);
  const taban = klavye > 0 ? klavye + 8 : altBant;
  return bant ? taban + 72 : klavye > 0 ? taban : altBant + 8;
}

export function EsyaListem() {
  const kenar = useSafeAreaInsets();
  const kok = useRef<View>(null);
  const { ortusme: klavye, yerlesti } = useKlavyeOrtusmesi(kok);
  const esyalar = useEsyalar();
  const ozel = useOzelKategoriler();
  const kaydet = useEsyaKaydet();
  const ekleMut = useEsyaKaydet();
  const sil = useEsyaSil();
  const kategoriEkle = useKategoriEkle();
  const [secilen, setSecilen] = useState<Suzgec>('tumu');
  // Sayfa her açılışta yeniden kurulur (`n`): düzenlenen eşyanın değerleriyle.
  const [sayfa, setSayfa] = useState<{ esya: Esya; n: number } | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  // Silinemeyen eşya: bantta "Tekrar dene".
  const [silHatasi, setSilHatasi] = useState<{ esya: Esya; olay: number } | null>(null);
  const [ekleHatasi, setEkleHatasi] = useState<{ olay: number; tekrar: () => void } | null>(null);

  const silMutate = sil.mutate;
  const kesinSil = (e: Esya) =>
    silMutate(e.id, {
      onError: () => setSilHatasi({ esya: e, olay: Date.now() }),
    });
  const { bekleyen, baslat, geriAl } = useGeriAlinabilirIslem<{ metin: string; esya: Esya }>('esya-listem', (b) => kesinSil(b.esya));
  // Bant açıkken (ve silme yazılırken) satır listede görünmez.
  const gizli = bekleyen?.esya.id ?? (sil.isPending ? sil.variables : undefined);

  const liste = (esyalar.data ?? []).filter((e) => e.id !== gizli);
  const ozelListe = ozel.data ?? [];
  const haplar = suzgecler(liste);
  // Süzülen etiket listeden kalktıysa Tümü.
  const suzgec = haplar.includes(secilen) ? secilen : 'tumu';
  const yuklendi = !!esyalar.data && !!ozel.data;

  const ekleme = useKategoriyeEkle({
    hazir: yuklendi,
    // KK10: görünen listede ("silindi · Geri al" bandındaki satır sayılmaz).
    mevcut: (ad, k) => kategorideAyni(liste, ad, k)?.ad,
    // KK7: süzgeç seçiliyse o tür; değilse kategorinin varsayılanı. Süzgeç değişince (haplar elle değişmediyse) yeniden.
    onSecim: (k) => onSecimTurleri(k, suzgec),
    secimAnahtari: suzgec,
    // KK10: mevcut satır görünür alana kayar (olay anında; kaydırma aşağıda kurulur).
    onVar: (anahtar) => {
      if (cizilenler.has(anahtar)) satiraKaydir(anahtar);
    },
    ekle: async (ad, k, turler) => {
      setEkleHatasi(null);
      await ekleMut.mutateAsync({ id: null, ad, etiketler: turler, ...k });
    },
    onHata: (tekrar) => setEkleHatasi((x) => ({ olay: (x?.olay ?? 0) + 1, tekrar })),
  });
  const { kaydirma, kaydirmaOlaylari, grupYerlesti, kutuYerlesti, satirYerlesti, satiraKaydir } = useKutuKaydirma(ekleme.acik?.anahtar ?? null, klavye);
  // KK8: bu açılışta eklenenler süzgeçten bağımsız görünür (kutu kapanınca süzgece döner).
  // #951 KK3: bant sırası bu açılışta ve bu süzgeçte sabit (dolan ya da boşalan bant yerinde kalır); süzgeç değişince yeniden.
  // Sıra, liste ilk kez dolu geldiğinde tutulmaya başlar (başlangıç listesi yüklenirken boş haldeki sıra tutulmaz).
  const [sira, setSira] = useState<{ suzgec: Suzgec; anahtarlar: string[] }>({ suzgec, anahtarlar: [] });
  const ayniSuzgec = sira.suzgec === suzgec;
  const gruplar = sabitSirala(profilGruplari(liste, ozelListe, suzgec, ekleme.yeniler), ayniSuzgec ? sira.anahtarlar : null);
  const anahtarlar = gruplar.map((g) => g.anahtar);
  const tut = yuklendi && (liste.length > 0 || (ayniSuzgec && sira.anahtarlar.length > 0));
  if (tut ? !ayniSuzgec || anahtarlar.join('\n') !== sira.anahtarlar.join('\n') : sira.anahtarlar.length > 0 && !ayniSuzgec) {
    setSira({ suzgec, anahtarlar: tut ? anahtarlar : [] });
  }
  // KK3: süzgeç değişip kutunun bandı gizlenirse kutu kapanır.
  useBandKorumasi(ekleme, anahtarlar);
  const cizilenler = new Set(gruplar.flatMap((g) => g.ogeler.map(vurguAnahtari)));
  // KK10 · KK17: "zaten var" metni satır görünse de görünmese de kutunun altında.
  const uyari = ekleme.uyari?.metin ?? null;

  const ac = (esya: Esya) => {
    setHata(null);
    setSayfa((x) => ({ esya, n: (x?.n ?? 0) + 1 }));
  };
  const sayfaKapat = () => setSayfa(null);
  const kaydi = (k: EsyaKaydi) => {
    const kategori = k.kategori ? { kategori: k.kategori, kategori_id: null } : { kategori: null, kategori_id: k.kategori_id! };
    kaydet.mutate(
      { id: sayfa?.esya.id ?? null, ad: k.ad, etiketler: k.etiketler, ...kategori },
      { onSuccess: () => setSayfa(null), onError: () => setHata(t('canta.esya.kaydedilemedi')) },
    );
  };
  const esyaSil = (esya: Esya) => {
    setSilHatasi(null);
    baslat({ metin: t('canta.bant.silindi', { ad: esya.ad }), esya });
  };
  const bant = bekleyen ? (
    <CantaBandi metin={bekleyen.metin} olay={bekleyen} eylem={{ metin: t('canta.bant.geriAl'), onPress: geriAl }} />
  ) : silHatasi ? (
    <CantaBandi
      metin={t('canta.bant.kaydedilemedi')}
      olay={silHatasi.olay}
      eylem={{
        metin: t('canta.bant.tekrarDene'),
        onPress: () => {
          const e = silHatasi.esya;
          setSilHatasi(null);
          kesinSil(e);
        },
      }}
    />
  ) : ekleHatasi ? (
    <CantaBandi
      metin={t('canta.bant.kaydedilemedi')}
      olay={ekleHatasi.olay}
      eylem={{
        metin: t('canta.bant.tekrarDene'),
        onPress: () => {
          const tekrar = ekleHatasi.tekrar;
          setEkleHatasi(null);
          tekrar();
        },
      }}
    />
  ) : null;
  const gorunenBant = sayfa ? null : bant;
  const altBant = Math.max(16, kenar.bottom + 8);
  // Klavye açıkken bant klavyenin 8 pt üstünde ("Kaydedilemedi · Tekrar dene" görünür kalır).
  const bantAlti = klavye > 0 ? klavye + 8 : altBant;
  const listeAlti = tabloAltBoslugu({ bant: !!gorunenBant, klavye, altKenar: kenar.bottom });

  return (
    <View ref={kok} onLayout={yerlesti} style={cantaStil.ekran} testID="esya-listem-kok" {...klavyeyiKapatanAlan}>
      {/* Özel kategorilerin adları gelmeden liste çizilmez (boş başlık olmasın); ikisinden biri okunamazsa aynı hata hali. */}
      {esyalar.isError || ozel.isError ? (
        <View style={s.hataKutu}>
          <Text style={cantaStil.ikincil}>{t('canta.listem.yuklenemedi')}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              if (esyalar.isError) void esyalar.refetch();
              if (ozel.isError) void ozel.refetch();
            }}
            hitSlop={10}>
            <Text style={cantaStil.baglanti}>{t('canta.listem.tekrarDene')}</Text>
          </Pressable>
        </View>
      ) : !yuklendi ? (
        <ActivityIndicator color={cantaV20.ikincil} style={{ paddingTop: 24 }} />
      ) : (
        <>
          <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} style={s.haplarKap} contentContainerStyle={s.haplar}>
            {haplar.map((h) => {
              const metin = t('canta.listem.hap', { ad: suzgecAdi(h), n: suz(liste, h).length });
              const se = h === suzgec;
              return (
                <Pressable
                  key={h}
                  accessibilityRole="button"
                  accessibilityState={{ selected: se }}
                  accessibilityLabel={metin}
                  onPress={() => setSecilen(h)}
                  hitSlop={{ top: 8, bottom: 8 }}
                  style={[s.hap, se ? s.hapSecili : s.hapBos]}>
                  <Text style={[s.hapMetin, se && s.hapMetinSecili]} numberOfLines={1}>
                    {metin}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <ScrollView
            ref={kaydirma}
            {...kaydirmaOlaylari}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={{ paddingBottom: listeAlti }}
            showsVerticalScrollIndicator={false}
            testID="esya-tablosu">
            {/* #869 madde 1 (kanvas `Profil_v41_BosHaller` A): eşya yokken bantların üstünde kartsız, sol hizalı blok. */}
            {liste.length === 0 ? (
              <View style={s.bos} testID="esya-listem-bos">
                <Text accessibilityRole="header" style={s.bosBaslik}>
                  {t('canta.listem.bosBaslik')}
                </Text>
                <Text style={s.bosMetin}>{t('canta.listem.bosMetin')}</Text>
              </View>
            ) : null}
            {gruplar.map((g) => {
              const k = grupSecimi(g.anahtar);
              const acik = ekleme.acik?.anahtar === g.anahtar ? ekleme.acik : null;
              return (
                <View key={g.anahtar} onLayout={grupYerlesti(g.anahtar)} testID={`grup-${g.anahtar}`}>
                  <RenkliKategoriBandi
                    k={k}
                    baslik={g.baslik}
                    sayi={String(g.ogeler.length)}
                    etiket={t('canta.v36.bantEtiketi', { kategori: g.baslik, n: g.ogeler.length })}
                    onArti={() => ekleme.ac(k)}
                  />
                  {acik ? (
                    <SatirIciKutu
                      key={acik.n}
                      k={k}
                      baslik={g.baslik}
                      kutu={ekleme.kutu}
                      ad={ekleme.ad}
                      onAd={ekleme.adYaz}
                      onEkle={ekleme.gonder}
                      onFocus={() => ekleme.odakGeldi(acik.n)}
                      onBlur={() => ekleme.odakGitti(acik.n)}
                      mesgul={ekleme.mesgul}
                      turler={ekleme.turler}
                      onTurler={ekleme.setTurler}
                      onTurEkle={ekleme.turSeciciAc}
                      onLayout={kutuYerlesti}
                      uyari={uyari}
                    />
                  ) : null}
                  {yenilerOnde(g.ogeler, ekleme.yeniler).map((e) => {
                    const vurgu = ekleme.vurgular[vurguAnahtari(e)];
                    // Ekran okuyucu uzun adı okur ("Deniz tatili"); görünen etiket kısa (#893).
                    const turUzun = geziTuruMetni(e.etiketler, etiketAdi);
                    return (
                      <View key={e.id} onLayout={satirYerlesti(g.anahtar, vurguAnahtari(e))} testID={`satir-yeri-${e.id}`}>
                        <KaydirilirSatir etiket={e.ad} metin={t('canta.listem.sil')} kose={0} onCikar={() => esyaSil(e)}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={t(vurgu === 'eklendi' ? 'canta.v36.satirEklendi' : 'canta.v36.satirEtiketi', { ad: e.ad, tur: turUzun })}
                            accessibilityHint={t('canta.esya.baslikDuzenle')}
                            onPress={() => ac(e)}
                            style={({ pressed }) => [s.satir, vurguZemini(vurgu), pressed && { backgroundColor: cantaV20.hapZemin }]}
                            testID={`esya-satir-${e.id}`}>
                            <Text style={s.ad} numberOfLines={2}>
                              {e.ad}
                            </Text>
                            {vurgu === 'eklendi' ? <EklendiYazisi /> : null}
                            <View style={s.turler}>
                              {e.etiketler.length ? (
                                ETIKETLER.filter((x) => e.etiketler.includes(x)).map((x) => <TurEtiketi key={x} metin={etiketKisaAdi(x)} />)
                              ) : (
                                <Text style={s.herGezi}>{t('canta.herGezi')}</Text>
                              )}
                            </View>
                          </Pressable>
                        </KaydirilirSatir>
                      </View>
                    );
                  })}
                </View>
              );
            })}
          </ScrollView>
        </>
      )}

      {gorunenBant ? (
        <View pointerEvents="box-none" style={[s.bantYeri, { bottom: bantAlti }]} testID="canta-bant-yeri">
          {gorunenBant}
        </View>
      ) : null}

      {sayfa ? (
        <EsyaSayfasi
          key={sayfa.n}
          acik
          onKapat={sayfaKapat}
          esya={sayfa.esya}
          ozelKategoriler={ozelListe}
          mod="liste"
          mesgul={kaydet.isPending}
          hata={hata}
          onKaydet={kaydi}
          onSil={() => {
            const e = sayfa.esya;
            setSayfa(null);
            esyaSil(e);
          }}
          onKategoriEkle={(ad) => kategoriEkle.mutateAsync(ad)}
        />
      ) : null}
      <GeziTuruSecici acik={ekleme.turAcik} secili={ekleme.turler} onDegistir={ekleme.setTurler} onKapat={ekleme.turSeciciKapat} />
    </View>
  );
}

const s = StyleSheet.create({
  // #951 KK1: yatay hap şeridi dikeyde küçülmez (web'de haplar alttan kırpılıyordu).
  haplarKap: { flexGrow: 0, flexShrink: 0 },
  // Sayılı haplar (#869 KK4, aynen): 28 pt, köşe 8; seçili Gece zemin beyaz yazı, değilse `#F6F7FA` Lacivert.
  haplar: { gap: 6, paddingVertical: 10, paddingHorizontal: 16 },
  hap: { height: 28, paddingHorizontal: 10, borderRadius: 8, justifyContent: 'center' },
  hapSecili: { backgroundColor: renk.ana },
  hapBos: { backgroundColor: cantaV20.hapZemin },
  hapMetin: { fontFamily: yazi.yari, fontSize: 13, color: renk.metin },
  hapMetinSecili: { fontFamily: yazi.kalin, color: renk.zemin },
  // Kanvas `Canta_v36_ProfilGruplu`: satır dikey 9, yatay 16, aralık 8; ad 15; altta 1 pt `#E4E7EE`.
  satir: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi, backgroundColor: renk.zemin },
  ad: { flex: 1, fontFamily: yazi.normal, fontSize: 15, color: renk.metin },
  turler: { flexShrink: 1, maxWidth: '60%', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 4 },
  herGezi: { fontFamily: yazi.normal, fontSize: 12, color: cantaV20.ikincil },
  // Kanvas `Profil_v41_BosHaller` A: üst 10, yan 16, alt 18, aralık 4; başlık 16/800, metin 14/20 `#4A5274`.
  bos: { paddingTop: 10, paddingHorizontal: 16, paddingBottom: 18, gap: 4 },
  bosBaslik: { fontFamily: yazi.ekstra, fontSize: 16, color: renk.metin },
  bosMetin: { fontFamily: yazi.normal, fontSize: 14, lineHeight: 20, color: renk.ikincil },
  hataKutu: { paddingTop: 16, paddingHorizontal: 16, gap: 8 },
  bantYeri: { position: 'absolute', left: 16, right: 16 },
});
