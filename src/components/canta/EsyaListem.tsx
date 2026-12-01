// #869 Parça 2 (UX önerileri kanvası r39 `Profil_v28_Cantam`, not `nProf28`; not görselin önüne geçer): Profil › Çantam —
// eşya listesi tablosu. #800'ün `Canta_v20_Listem` listesinin yerine; sekmenin gövdesi (başlık ve sayı sekmede: "Çantam (N)").
// - KK5: üstte "Yeni eşya yaz…" kutusu ve turuncu "Ekle". Kategori addan tahmin edilir (`kategoriTahmini`: profil listesi,
//   başlangıç listesi, basit sözlük; bulunamazsa "Diğer"); gezi türü varsayılan "Her gezi". Altındaki iki seçici (Kategori tek,
//   Gezi türü çoklu) yalnız değiştirmek için. Ekleyince kutu boşalır, odak kalır; seçiciler tahmine ve "Her gezi"ye döner.
// - KK4: sayılı haplar (Tümü, Her gezi, sonra kullanılan etiketler, en çok eşyada geçenden aza); tablo Eşya · Kategori · Gezi türü,
//   sık satırlar (≈36 pt). Satıra dokununca mevcut düzenleme sayfası (#800, "Sil" ile); kaydırınca sil. #806 KK+T5: silme
//   onaysız, bantta "{ad} silindi" + "Geri al" (5 sn), bant kapanınca yazılır; silinemezse "Kaydedilemedi" + "Tekrar dene".
// Liste ilk açılışta boşsa başlangıç listesi yüklenir (useEsyalar, #800 KK2). Google ya da AI isteği yok.
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Dimensions, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KaydirilirSatir } from '@/components/listem/KaydirilirSatir';
import { SecimMenusu } from '@/components/program/SecimMenusu';
import { Ikon } from '@/components/ui/Ikon';
import {
  AD_EN_COK,
  adAnahtari,
  etiketAdi,
  etiketKisaAdi,
  ETIKETLER,
  kategoriAdi,
  SECICI_KATEGORILERI,
  suz,
  suzgecAdi,
  suzgecler,
  trBuyuk,
  type Esya,
  type KategoriSecimi,
  type Suzgec,
} from '@/features/canta/canta';
import { kategoriTahmini } from '@/features/canta/kategoriTahmini';
import { useEsyaKaydet, useEsyalar, useEsyaSil, useKategoriEkle, useOzelKategoriler } from '@/features/canta/sorgular';
import { useGeriAlinabilirIslem } from '@/features/mekanlar/geriAlinabilirSil';
import { t } from '@/i18n';
import { klavyeyiKapatanAlan } from '@/lib/klavye';
import { cantaV20, renk, yazi } from '@/theme';

import { CantaBandi, cantaStil } from './CantaParcalari';
import { EsyaSayfasi, type EsyaKaydi } from './EsyaSayfasi';
import { GeziTuruSecici } from './GeziTuruSecici';

/**
 * Gezi türü metni: etiketler sabit sırada; etiketsiz "Her gezi". Tablo satırı kısa adla ("Deniz · Kamp", #893, kanvas
 * `Profil_v28_Cantam`); kutunun altındaki seçici uzun adla ("Deniz tatili").
 */
export function geziTuruMetni(etiketler: readonly string[], ad: (e: string) => string = etiketKisaAdi): string {
  return etiketler.length ? ETIKETLER.filter((x) => etiketler.includes(x)).map(ad).join(t('canta.v28.ayrac')) : t('canta.herGezi');
}

/**
 * #893 (KK5): klavyenin bu görünümün altını ne kadar örttüğü (pt; kapalıyken 0); bant klavyenin üstüne bu kadar kalkar.
 * Örtüşme = max(0, kökün penceredeki alt kenarı − klavyenin üst kenarı). Kök klavye açıkken yeniden yerleşirse (Android
 * adjustResize: pencere klavyeden sonra küçülür) `onLayout` ile yeniden ölçülür; böylece bant iki kez kalkmaz. Ölçülemezse
 * pencerenin altı sayılır. Yeni native paket yok (RN `Keyboard`).
 */
function useKlavyeOrtusmesi(kok: RefObject<View | null>): { ortusme: number; yerlesti: () => void } {
  const [klavyeUst, setKlavyeUst] = useState<number | null>(null);
  const [kokAlt, setKokAlt] = useState<number | null>(null);
  const olc = useCallback(() => {
    let olculdu = false;
    kok.current?.measureInWindow((_x, y, _w, h) => {
      if (!h) return;
      olculdu = true;
      setKokAlt(y + h);
    });
    if (!olculdu) setKokAlt(Dimensions.get('window').height);
  }, [kok]);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const ac = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      setKlavyeUst(e.endCoordinates.screenY);
      olc();
    });
    const kapa = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setKlavyeUst(null));
    return () => {
      ac.remove();
      kapa.remove();
    };
  }, [olc]);
  const acik = klavyeUst !== null;
  const yerlesti = useCallback(() => {
    if (acik) olc();
  }, [acik, olc]);
  const ortusme = acik && kokAlt !== null ? Math.max(0, Math.round(kokAlt - klavyeUst)) : 0;
  return { ortusme, yerlesti };
}

/**
 * #898 KK6: tablonun alt boşluğu. Bant varsa bandın üstünde biter (bant klavyeyle kalkar); yoksa klavye açıkken klavyenin örttüğü
 * kadar (+8) olur (son satırlar klavyenin altında kalmaz; klavye güvenli alanı zaten örter), kapalıyken güvenli alan.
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
  const ekle = useEsyaKaydet();
  const sil = useEsyaSil();
  const kategoriEkle = useKategoriEkle();
  const [secilen, setSecilen] = useState<Suzgec>('tumu');
  // Sayfa her açılışta yeniden kurulur (`n`): düzenlenen eşyanın değerleriyle.
  const [sayfa, setSayfa] = useState<{ esya: Esya; n: number } | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  // Silinemeyen eşya: bantta "Tekrar dene".
  const [silHatasi, setSilHatasi] = useState<{ esya: Esya; olay: number } | null>(null);
  const [ekleHatasi, setEkleHatasi] = useState<{ olay: number } | null>(null);

  // KK5: yeni eşya kutusu. Elle seçilen kategori yoksa addan tahmin; gezi türü boş = "Her gezi".
  const kutu = useRef<TextInput>(null);
  const [ad, setAd] = useState('');
  const adRef = useRef('');
  const adYaz = (x: string) => {
    adRef.current = x;
    setAd(x);
  };
  const [elle, setElle] = useState<KategoriSecimi | null>(null);
  const [turler, setTurler] = useState<string[]>([]);
  const [kategoriAcik, setKategoriAcik] = useState(false);
  const [turAcik, setTurAcik] = useState(false);
  const mesgul = useRef(false);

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
  const satirlar = suz(liste, suzgec);

  const temizAd = ad.trim().replace(/\s+/g, ' ');
  const secim: KategoriSecimi = elle ?? { kategori: kategoriTahmini(temizAd, esyalar.data ?? []), kategori_id: null };
  const zatenVar = !!temizAd && (esyalar.data ?? []).some((e) => adAnahtari(e.ad) === adAnahtari(temizAd));
  const yuklendi = !!esyalar.data && !!ozel.data;
  const eklenebilir = yuklendi && !!temizAd && !zatenVar && !ekle.isPending;

  const odakla = () => kutu.current?.focus();
  // #898 KK5: istek sürerken kutu odağı kaybettiyse (kullanıcı boş alana dokundu, klavyeyi kapattı) yanıt gelince klavye yeniden
  // açılmaz; odak yalnız kullanıcı kapatmadıysa geri verilir.
  const odakKaybedildi = useRef(false);
  // #898 KK5: istek sürerken "Bitti"yle yazılan ikinci ad sıraya alınır; istek bitince gönderilir (hata olursa sıra düşer).
  const [sirada, setSirada] = useState(false);
  /**
   * #898 KK5: klavyenin "Bitti" tuşu. Kutu boşken klavyeyi kapatır; ad eklenebilirse ekler ve kutu odakta kalır (hızlı ekleme);
   * istek sürerken ad sıraya alınır; ad listede zaten varsa ya da liste yüklenmediyse hiçbir şey yapmaz (klavye açık kalır,
   * "Ekle" sönük).
   */
  const bitti = () => {
    if (!temizAd) {
      setSirada(false);
      Keyboard.dismiss();
    } else if (zatenVar || !yuklendi) return;
    else if (ekle.isPending || mesgul.current) setSirada(true);
    else yeniEkle();
  };
  const yeniEkle = () => {
    if (!eklenebilir || mesgul.current) return;
    mesgul.current = true;
    odakKaybedildi.current = false;
    const gonderilen = adRef.current;
    setEkleHatasi(null);
    ekle.mutate(
      { id: null, ad: temizAd, etiketler: turler, ...secim },
      {
        onSuccess: () => {
          // Yazım sürerken başka bir ad yazıldıysa kutu boşalmaz.
          if (adRef.current === gonderilen) {
            adYaz('');
            setElle(null);
            setTurler([]);
          }
        },
        onError: () => {
          setSirada(false);
          setEkleHatasi({ olay: Date.now() });
        },
        onSettled: () => {
          mesgul.current = false;
          if (!odakKaybedildi.current) odakla();
        },
      },
    );
  };

  // Sıradaki ad: istek bitince (yeni değerlerle) gönderilir.
  useEffect(() => {
    if (!sirada || ekle.isPending || mesgul.current) return;
    setSirada(false);
    yeniEkle();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- yalnız sıra ve istek durumu değişince
  }, [sirada, ekle.isPending]);

  const ac = (esya: Esya) => {
    setHata(null);
    setSayfa((x) => ({ esya, n: (x?.n ?? 0) + 1 }));
  };
  const kapat = () => setSayfa(null);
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
    <CantaBandi metin={t('canta.bant.kaydedilemedi')} olay={ekleHatasi.olay} eylem={{ metin: t('canta.bant.tekrarDene'), onPress: yeniEkle }} />
  ) : null;
  const gorunenBant = sayfa ? null : bant;
  const altBant = Math.max(16, kenar.bottom + 8);
  // KK5: klavye açıkken bant klavyenin 8 pt üstünde ("Kaydedilemedi · Tekrar dene" görünür kalır).
  const bantAlti = klavye > 0 ? klavye + 8 : altBant;
  const tabloAlti = tabloAltBoslugu({ bant: !!gorunenBant, klavye, altKenar: kenar.bottom });

  const kategoriSecenekleri = [
    ...SECICI_KATEGORILERI.map((k) => ({ etiket: t(`canta.kategoriler.${k}`), secili: !secim.kategori_id && secim.kategori === k, onPress: () => setElle({ kategori: k, kategori_id: null }) })),
    ...ozelListe.map((k) => ({ etiket: k.ad, secili: secim.kategori_id === k.id, onPress: () => setElle({ kategori: null, kategori_id: k.id }) })),
  ];
  const kategoriMetni = kategoriAdi(secim, ozelListe);
  const turMetni = geziTuruMetni(turler, etiketAdi);

  return (
    <View ref={kok} onLayout={yerlesti} style={cantaStil.ekran} testID="esya-listem-kok" {...klavyeyiKapatanAlan}>
      <View style={s.ekleAlani}>
        <View style={s.ekleSatiri}>
          <TextInput
            ref={kutu}
            value={ad}
            onChangeText={adYaz}
            maxLength={AD_EN_COK}
            placeholder={t('canta.listem.yeniYerTutucu')}
            placeholderTextColor={cantaV20.ikincil}
            accessibilityLabel={t('canta.listem.yeniYerTutucu')}
            returnKeyType="done"
            submitBehavior="submit"
            onSubmitEditing={bitti}
            onBlur={() => {
              odakKaybedildi.current = true;
            }}
            style={s.kutu}
            testID="esya-yeni-kutu"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('canta.listem.ekle')}
            accessibilityState={{ disabled: !eklenebilir, busy: ekle.isPending }}
            disabled={!eklenebilir}
            onPress={yeniEkle}
            style={({ pressed }) => [s.ekle, !eklenebilir && { opacity: 0.4 }, pressed && { opacity: 0.85 }]}
            testID="esya-yeni-ekle">
            {ekle.isPending ? <ActivityIndicator color={renk.metin} /> : <Text style={s.ekleMetin}>{t('canta.listem.ekle')}</Text>}
          </Pressable>
        </View>
        <View style={s.seciciler}>
          <Secici metin={kategoriMetni} etiket={t('canta.listem.kategoriSecici', { kategori: kategoriMetni })} onPress={() => setKategoriAcik(true)} />
          <Secici metin={turMetni} etiket={t('canta.listem.turSecici', { tur: turMetni })} onPress={() => setTurAcik(true)} />
        </View>
      </View>

      {/* Özel kategorilerin adları gelmeden tablo çizilmez (boş hücre olmasın); ikisinden biri okunamazsa aynı hata hali. */}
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
          <View style={s.baslikSatiri} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Text style={[s.sutunBaslik, s.sutunAd]}>{trBuyuk(t('canta.listem.sutunEsya'))}</Text>
            <Text style={[s.sutunBaslik, s.sutunKategori]}>{trBuyuk(t('canta.listem.sutunKategori'))}</Text>
            <Text style={[s.sutunBaslik, s.sutunTur]}>{trBuyuk(t('canta.listem.sutunTur'))}</Text>
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={{ paddingBottom: tabloAlti }}
            showsVerticalScrollIndicator={false}
            testID="esya-tablosu">
            {satirlar.map((e) => {
              const kategori = kategoriAdi(e, ozelListe);
              const tur = geziTuruMetni(e.etiketler);
              // Ekran okuyucu uzun adı okur ("Deniz tatili"); görünen metin kısa (#893).
              const turUzun = geziTuruMetni(e.etiketler, etiketAdi);
              return (
                <KaydirilirSatir key={e.id} etiket={e.ad} metin={t('canta.listem.sil')} kose={0} onCikar={() => esyaSil(e)}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('canta.listem.satirEtiketi', { ad: e.ad, kategori, tur: turUzun })}
                    accessibilityHint={t('canta.esya.baslikDuzenle')}
                    onPress={() => ac(e)}
                    style={({ pressed }) => [s.satir, pressed && { backgroundColor: cantaV20.hapZemin }]}>
                    <Text style={[s.ad, s.sutunAd]} numberOfLines={2}>
                      {e.ad}
                    </Text>
                    <Text style={[s.kategori, s.sutunKategori]} numberOfLines={2}>
                      {kategori}
                    </Text>
                    <Text style={[e.etiketler.length ? s.tur : s.herGezi, s.sutunTur]} numberOfLines={2}>
                      {tur}
                    </Text>
                  </Pressable>
                </KaydirilirSatir>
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
          onKapat={kapat}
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
      <SecimMenusu acik={kategoriAcik} gorunus="v7p" baslik={t('canta.esya.kategori')} onKapat={() => setKategoriAcik(false)} secenekler={kategoriSecenekleri} />
      <GeziTuruSecici acik={turAcik} secili={turler} onDegistir={setTurler} onKapat={() => setTurAcik(false)} />
    </View>
  );
}

/** Kutunun altındaki seçici: 34 pt, köşe 8, beyaz, 1 pt `#E4E7EE` kenar; 14 Lacivert metin ve ⌄ 16. */
function Secici({ metin, etiket, onPress }: { metin: string; etiket: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={etiket} onPress={onPress} hitSlop={{ top: 5, bottom: 5 }} style={({ pressed }) => [s.secici, pressed && { opacity: 0.8 }]}>
      <Text style={s.seciciMetin} numberOfLines={1}>
        {metin}
      </Text>
      <Ikon ad="asagi" boyut={16} renk={renk.metin} kalinlik={2.4} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  // Kanvas: kutu ve seçiciler açık gri alanda; kutu 40 pt köşe 10, "Ekle" turuncu 40 pt köşe 10 (temada turuncu üstüne Lacivert).
  ekleAlani: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, gap: 8, backgroundColor: cantaV20.hapZemin, borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi },
  ekleSatiri: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kutu: { flex: 1, height: 40, borderRadius: 10, borderWidth: 1, borderColor: cantaV20.cizgi, backgroundColor: renk.zemin, paddingHorizontal: 12, paddingVertical: 0, fontFamily: yazi.normal, fontSize: 15, color: renk.metin },
  ekle: { height: 40, minWidth: 64, paddingHorizontal: 16, borderRadius: 10, backgroundColor: renk.vurgu, alignItems: 'center', justifyContent: 'center' },
  ekleMetin: { fontFamily: yazi.kalin, fontSize: 15, color: renk.metin },
  seciciler: { flexDirection: 'row', gap: 8 },
  secici: { flex: 1, height: 34, borderRadius: 8, borderWidth: 1, borderColor: cantaV20.cizgi, backgroundColor: renk.zemin, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  seciciMetin: { flexShrink: 1, fontFamily: yazi.yari, fontSize: 14, color: renk.metin },
  haplarKap: { flexGrow: 0 },
  // Sayılı haplar: 28 pt, köşe 8; seçili Gece zemin beyaz yazı, değilse `#F6F7FA` Lacivert.
  haplar: { gap: 6, paddingVertical: 10, paddingHorizontal: 16 },
  hap: { height: 28, paddingHorizontal: 10, borderRadius: 8, justifyContent: 'center' },
  hapSecili: { backgroundColor: renk.ana },
  hapBos: { backgroundColor: cantaV20.hapZemin },
  hapMetin: { fontFamily: yazi.yari, fontSize: 13, color: renk.metin },
  hapMetinSecili: { fontFamily: yazi.kalin, color: renk.zemin },
  // Tablo başlığı: ince gri bant (KategoriBandi gibi), 11/800 `#5B6178` Türkçe büyük harf.
  baslikSatiri: { height: 28, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, backgroundColor: cantaV20.hapZemin, borderTopWidth: 1, borderTopColor: cantaV20.cizgi, borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi },
  sutunBaslik: { fontFamily: yazi.ekstra, fontSize: 11, letterSpacing: 0.66, color: cantaV20.ikincil },
  sutunAd: { flex: 1.3 },
  sutunKategori: { flex: 1 },
  sutunTur: { flex: 1, textAlign: 'right' },
  // Sık satır ≈36 pt.
  satir: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: cantaV20.cizgi, backgroundColor: renk.zemin },
  ad: { fontFamily: yazi.normal, fontSize: 14, color: renk.metin },
  kategori: { fontFamily: yazi.normal, fontSize: 12, color: cantaV20.ikincil },
  tur: { fontFamily: yazi.yari, fontSize: 12, color: renk.ana },
  herGezi: { fontFamily: yazi.normal, fontSize: 12, color: cantaV20.ikincil },
  hataKutu: { paddingTop: 16, paddingHorizontal: 16, gap: 8 },
  bantYeri: { position: 'absolute', left: 16, right: 16 },
});
