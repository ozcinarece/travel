// #137 Davetle katılma — /r/{token} (uygulama + web). Giriş gerektirmeden plan özeti (salt-okunur); oturum yoksa
// Apple/Google ile katıl (token cihazda bekler, giriş/profil sonrası ana sayfa buraya döner); hesap + profil varsa
// açılır açılmaz üyelik yazılır ve seyahatin Program'ı "Katıldın ✓" alt sayfasıyla açılır. Zaten üyeyse doğrudan seyahat.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DavetiyeKarti } from '@/components/plan/DavetiyeKarti';
import { Ikon } from '@/components/ui/Ikon';
import { Buton } from '@/components/ui/Buton';
import { appleIleGiris, appleKullanilabilir, girisHataAnahtari, googleIleGiris, iptalMi, tarayiciUygunDegilMi } from '@/features/auth/giris';
import { davetAdimi } from '@/features/davet/katilim';
import { davetiyeKartiModeli } from '@/features/davet/davetiyeKarti';
import { DAVET_KANALI, bekleyenDavetiSil, bekleyenDavetiYaz, useDavetKarsilandi, useDavetOzeti, useDavetleKatil } from '@/features/davet/sorgular';
import { olayYaz } from '@/features/icerik/sorgular';
import { useProfil } from '@/features/profil/sorgular';
import { t } from '@/i18n';
import { acilisKarariniKapat } from '@/lib/acilis';
import { useOturum } from '@/lib/oturum';
import { baslikStili, bosluk, renk, yazi } from '@/theme';

type Saglayici = 'google' | 'apple';

export default function DavetEkrani() {
  const { token: ham } = useLocalSearchParams<{ token: string | string[] }>();
  const token = Array.isArray(ham) ? ham[0] : ham;
  const { hazir, hesapli } = useOturum();
  const profil = useProfil();
  const ozet = useDavetOzeti(token);
  const katil = useDavetleKatil();
  const [appleVar, setAppleVar] = useState(false);
  const [mesgul, setMesgul] = useState<Saglayici | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  // #561 KK3: "Tarayıcıda aç" metni görünürken altındaki "burada katıl" notu çelişir; gizlenir.
  const [tarayiciUygunDegil, setTarayiciUygunDegil] = useState(false);
  // Katılım sırasında token yenilendiyse (P0002) ya da ağ hatası: sonsuz bekleme yok — geçersiz ekranı ya da "Tekrar dene".
  const [katilimHatasi, setKatilimHatasi] = useState<'gecersiz' | 'ag' | null>(null);
  const [deneme, setDeneme] = useState(0);
  const karsilandi = useDavetKarsilandi();

  useEffect(() => {
    appleKullanilabilir().then(setAppleVar);
  }, []);

  const hamAdim = davetAdimi({ ozet: ozet.data, ozetBekliyor: ozet.isPending, ozetHata: ozet.isError, hazir, hesapli, profilVar: hesapli ? (profil.isPending ? undefined : !!profil.data) : undefined });
  const adim = katilimHatasi === 'gecersiz' ? 'gecersiz' : hamAdim;

  // Olay: davet açıldı (hesaplıysa bir kez; anon yazamaz, giriş sonrası aynı sayfaya dönünce yazılır).
  const acildiYazildi = useRef(false);
  useEffect(() => {
    if (!hesapli || !ozet.data || acildiYazildi.current) return;
    acildiYazildi.current = true;
    olayYaz('davet_acildi', ozet.data.trip_id, { kanal: DAVET_KANALI });
  }, [hesapli, ozet.data]);

  // Hesap + profil hazırsa katılım kendiliğinden; zaten üyeyse doğrudan seyahat.
  const katilimBasladi = useRef(false);
  useEffect(() => {
    if (!token || katilimBasladi.current) return;
    if (adim === 'uye') {
      katilimBasladi.current = true;
      bekleyenDavetiSil();
      const tripId = ozet.data!.trip_id;
      // Web'de katılıp linki uygulamada açan: karşılama damgası şimdi (sonradan bir kez daha karşılanmasın).
      if (DAVET_KANALI === 'app') karsilandi(tripId);
      router.replace({ pathname: '/seyahat/[id]/(sekmeler)/gezi', params: { id: tripId } });
      return;
    }
    if (adim !== 'katil' || katilimHatasi) return;
    katilimBasladi.current = true;
    katil
      .mutateAsync(token)
      .then((sonuc) => {
        bekleyenDavetiSil();
        router.replace({ pathname: '/seyahat/[id]/(sekmeler)/gezi', params: sonuc.zaten_uye ? { id: sonuc.trip_id } : { id: sonuc.trip_id, katildin: '1' } });
      })
      .catch((e: unknown) => {
        katilimBasladi.current = false;
        if ((e as { code?: string } | null)?.code === 'P0002') {
          bekleyenDavetiSil();
          setKatilimHatasi('gecersiz');
        } else {
          setKatilimHatasi('ag');
          setHata(t('davet.hata'));
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adim, token, deneme]);
  const tekrarDene = () => {
    setHata(null);
    setKatilimHatasi(null);
    ozet.refetch();
    setDeneme((n) => n + 1);
  };

  useEffect(() => {
    if (adim === 'gecersiz') bekleyenDavetiSil();
  }, [adim]);

  const girisYap = async (saglayici: Saglayici, giris: () => Promise<void>) => {
    if (!token) return;
    setHata(null);
    setTarayiciUygunDegil(false);
    setMesgul(saglayici);
    await bekleyenDavetiYaz(token);
    try {
      await giris();
    } catch (e) {
      // #552/#557/#565: depolamasız ya da gömülü tarayıcıda Google dönüşü kurulamaz; tekrar denemek işe yaramaz, duruma göre yönlendir.
      if (!iptalMi(e)) {
        setTarayiciUygunDegil(tarayiciUygunDegilMi(e));
        setHata(t(girisHataAnahtari(e, 'davet')));
      }
    } finally {
      setMesgul(null);
    }
  };
  // #276 KK-ek6: davet bağlantısıyla soğuk açılışta açılış kuralı hâlâ açık; davet geçersiz olsa da "Ana sayfa"ya basan
  // kullanıcı Keşfet'e gelir, Gezi'ye atılmaz.
  const anaSayfa = () => {
    acilisKarariniKapat();
    router.replace('/(tabs)');
  };

  if (adim === 'yukleniyor') {
    return (
      <SafeAreaView style={s.ekran}>
        <ActivityIndicator color={renk.metin} style={{ marginTop: 80 }} />
      </SafeAreaView>
    );
  }
  // #239 (kanvas 3d): A · özet isteği başarısız → "Bağlanamadık" + Tekrar dene (girişli/girişsiz aynı);
  // B · istek başarılı ama davet yok → "Bu davet geçersiz"; girişsiz kişi giriş ekranına, girişli ana sayfaya gider.
  if (adim === 'ag' || adim === 'gecersiz' || !ozet.data) {
    const ag = adim === 'ag';
    return (
      <SafeAreaView style={s.hataEkran}>
        <View style={s.hataIcerik}>
          <View style={s.hataUst}>
            <View style={[s.ikonKutu, { backgroundColor: ag ? renk.yuzey : renk.dikkatZemin }]} accessible={false} importantForAccessibility="no-hide-descendants">
              <Ikon ad={ag ? 'wifiKapali' : 'kirikBag'} boyut={26} renk={ag ? renk.ana : renk.dikkat} kalinlik={2.2} />
            </View>
            <Text accessibilityRole="header" style={s.baslik}>
              {t(ag ? 'davet.agBaslik' : 'davet.gecersizBaslik')}
            </Text>
            <Text style={s.alt}>{t(ag ? 'davet.agMetin' : 'davet.gecersizMetin')}</Text>
          </View>
          <View style={s.hataAlt}>
            {ag ? (
              <Buton baslik={t('davet.tekrarDene')} boy="buyuk" onPress={() => ozet.refetch()} yukleniyor={ozet.isFetching} />
            ) : hesapli ? (
              <Buton baslik={t('davet.anaSayfa')} boy="buyuk" onPress={anaSayfa} />
            ) : (
              <Buton baslik={t('davet.gozAt')} boy="buyuk" onPress={() => router.replace('/giris')} />
            )}
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const o = ozet.data;
  // #667 KK2: linki açan kişi, davet edenin uygulamada gördüğü "Planın hazır" davetiye kartının aynısını görür (aynı bileşen).
  const kart = davetiyeKartiModeli(o);
  const katiliyor = (adim === 'katil' || adim === 'uye') && !katilimHatasi;
  return (
    <SafeAreaView style={s.ekran}>
      <ScrollView contentContainerStyle={s.icerik}>
        {/* KK1'deki gibi kart kenardan 24. */}
        <View style={s.kartKenar}>
          <DavetiyeKarti {...kart} baslik />
        </View>
        <Text style={s.planNot}>{t('davet.planNot')}</Text>

        <View style={s.altKisim}>
          {hata ? (
            <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.hata}>
              {hata}
            </Text>
          ) : null}
          {katilimHatasi === 'ag' ? (
            <Buton baslik={t('davet.tekrarDene')} onPress={tekrarDene} />
          ) : katiliyor || adim === 'profil' ? (
            // #138: profil sunucuda kendiliğinden oluşur (kök düzen); bu arada "katılıyorsun".
            <View style={s.katiliyor}>
              <ActivityIndicator color={renk.ana} />
              <Text style={s.katiliyorMetin}>{adim === 'uye' ? t('davet.zatenUye') : t('davet.katiliyor')}</Text>
            </View>
          ) : (
            <>
              {appleVar ? <Buton baslik={t('davet.katilApple')} boy="buyuk" onPress={() => girisYap('apple', appleIleGiris)} yukleniyor={mesgul === 'apple'} pasif={mesgul !== null && mesgul !== 'apple'} /> : null}
              <Buton baslik={t('davet.katilGoogle')} tur={appleVar ? 'cerceveli' : 'birincil'} boy="buyuk" onPress={() => girisYap('google', googleIleGiris)} yukleniyor={mesgul === 'google'} pasif={mesgul !== null && mesgul !== 'google'} />
              {Platform.OS === 'web' && !tarayiciUygunDegil ? <Text style={s.not}>{t('davet.webNot')}</Text> : null}
              <Text style={s.not}>{t('giris.kosullar')}</Text>
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: renk.zemin },
  icerik: { flexGrow: 1, padding: bosluk.kenar, paddingTop: 28, gap: 12, maxWidth: 520, width: '100%', alignSelf: 'center' },
  baslik: { ...baslikStili(28), lineHeight: 32, color: renk.metin },
  alt: { fontFamily: yazi.normal, fontSize: 15, lineHeight: 22, color: renk.ikincil },
  kartKenar: { marginHorizontal: 24 - bosluk.kenar },
  planNot: { fontFamily: yazi.normal, fontSize: 11, lineHeight: 15, color: renk.soluk, textAlign: 'center' },
  hataEkran: { flex: 1, backgroundColor: renk.haritaZemin },
  hataIcerik: { flex: 1, paddingHorizontal: 24, paddingTop: 96, paddingBottom: 34, maxWidth: 520, width: '100%', alignSelf: 'center' },
  hataUst: { gap: 14 },
  ikonKutu: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  hataAlt: { marginTop: 'auto', gap: 10 },
  altKisim: { marginTop: 'auto', paddingTop: 16, gap: 10 },
  katiliyor: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 52 },
  katiliyorMetin: { fontFamily: yazi.kalin, fontSize: 14, color: renk.metin },
  not: { fontFamily: yazi.normal, fontSize: 11, lineHeight: 16, textAlign: 'center', color: renk.ikincil },
  hata: { fontFamily: yazi.yari, fontSize: 12, textAlign: 'center', color: renk.uyari },
});
