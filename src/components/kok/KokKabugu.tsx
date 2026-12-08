// #550: kök düzenin rota ağacından bağımsız parçaları. Uygulamanın kök düzeni (`src/app/_layout.tsx`) ve web davet
// girişi (`src/davet-web/_layout.tsx`, yalnız /r/{token} ve /r/g/{token}) aynı sağlayıcıları, aynı açılış kapısını ve aynı
// hata ekranını buradan alır; iki girişte görünen hiçbir şey ayrışmaz. Gesture-handler, Reanimated ve gezinme yığını
// burada değil, uygulamanın kendi kök düzeninde kalır (davet girişine girmesinler).
import { useFonts } from '@expo-google-fonts/figtree/useFonts';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import type { ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { HataKarti, HataSiniri } from '@/components/ui/HataSiniri';
import { Buton } from '@/components/ui/Buton';
import { useProfil, useProfilHazirla } from '@/features/profil/sorgular';
import { GunlukSinir } from '@/features/yerler/api';
import { t } from '@/i18n';
import { hataBildir } from '@/lib/hataRaporu';
import { renk, yazi } from '@/theme';
import { baglantiyiIzle } from '@/lib/baglanti';
import { kaliciSecenekler, profilKilitli, saklananlariAyarla } from '@/lib/kaliciOnbellek';
import { OturumSaglayici, useOturum } from '@/lib/oturum';
import { webAcilisiKaldir } from '@/lib/webAcilis';

import { FIGTREE } from './fontlar';
import { CIZIM_SIGORTASI } from './sigorta';

let queryClient: QueryClient | null = null;

/**
 * Sorgu istemcisini kurar (bir kez). Kök düzen modül düzeyinde, main'deki sırayla çağırır: hata raporu ve açılış ekranı
 * hazırlandıktan sonra (#550 öz-inceleme 3).
 */
export function kokuBaslat(): QueryClient {
  if (queryClient) return queryClient;
  // #226 KK4: günlük Places sınırı (429) yeniden denenmez; diğer hatalarda varsayılan (3 deneme).
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: (n, e) => !(e instanceof GunlukSinir) && n < 3 } } });
  // #243 KK1: profil, seyahatler, günler, duraklar ve kendi içeriğimiz cihazda 7 gün tutulur (`src/lib/kaliciOnbellek.ts`).
  saklananlariAyarla(queryClient);
  // #243 KK3: bağlantı durumu sorgu sonuçlarından (NetInfo yok); geri gelince sorgular yenilenir.
  baglantiyiIzle(queryClient);
  return queryClient;
}

/** #85 KK3: hata sınırı en dışta — yakalanmamış render hatasında gri ekran yerine "Yeniden dene" kartı. */
export function KokSaglayicilari({ children }: { children: ReactNode }) {
  return (
    <HataSiniri>
      <PersistQueryClientProvider client={kokuBaslat()} persistOptions={kaliciSecenekler}>
        <OturumSaglayici>{children}</OturumSaglayici>
      </PersistQueryClientProvider>
    </HataSiniri>
  );
}

/**
 * #931: açılış animasyonu katmanının sözleşmesi. `yuklendi`: uygulama hazır; `onBasladi`: animasyon başladı (bir daha
 * başlamaz); `onBitti`: katman kalktı.
 */
export type AcilisKatmaniProps = { yuklendi: boolean; onBasladi: () => void; onBitti: () => void };

// #931 KK8: animasyon JS süreci başına bir kez (soğuk açılış), başladığı anda işaretlenir. Arka plandan dönüşte kök yeniden
// kurulmaz; Android'de geri tuşuyla çıkıp dönünce ya da hata sınırı kapıyı yeniden kurunca (animasyon sırasında bile)
// animasyon baştan oynamaz (bugünkü açılış).
let acilisOynadi = false;

/** Testler için: modül durumunu sıfırlar. */
export function acilisDurumunuSifirla(): void {
  acilisOynadi = false;
}

/**
 * Açılış kapısı: fontlar, oturum ve (hesaplıysa) profil hazır olana kadar hiçbir şey çizmez; sonra açılış ekranını ve web
 * davet katmanını (#549) kaldırır ve `children(girisTamam)`ı çizer. Profil okunamazsa "Tekrar dene".
 *
 * #931: `katman` verilirse (uygulamanın kök düzeni, yalnız logosuz gömülü açılış ekranlı derlemede) açılış animasyonu ilk
 * kareden itibaren uygulamanın üstünde oynar; yükleme arkada sürer, katman kendisi kalkar. Verilmezse (web davet girişi, eski
 * runtime) bugünkü davranış aynen.
 */
export function AcilisKapisi({
  children,
  katman: Katman,
}: {
  children: (girisTamam: boolean) => ReactNode;
  katman?: ComponentType<AcilisKatmaniProps> | null;
}) {
  const [katmanAcik, setKatmanAcik] = useState(() => !!Katman && !acilisOynadi);
  const katmanBasladi = () => {
    acilisOynadi = true;
  };
  const katmanBitti = () => {
    acilisOynadi = true;
    setKatmanAcik(false);
  };
  // #1185 KK1: katman hiç başlamazsa (ilk yerleşme gelmezse) uygulama arkasında ekran okuyucudan gizli kalmasın; çizim
  // sigortası süresinde başlamamış katman kapanır. Başlamışsa sigortayı katmanın kendisi tutar.
  useEffect(() => {
    if (!katmanAcik) return;
    const z = setTimeout(() => {
      if (!acilisOynadi) setKatmanAcik(false);
    }, CIZIM_SIGORTASI);
    return () => clearTimeout(z);
  }, [katmanAcik]);
  // #307: tek aile Figtree (metin 400–600, düğme 700, başlık 800). JS varlığı — OTA ile gider, yerel derleme gerekmez.
  // Logo yazısı "tripmate" font değil, SVG yolu (Logo.tsx).
  // #643: native paketin TTF'leri (`fontlar.ts`), web woff2 alt küme (`fontlar.web.ts`); aile adları aynı.
  const [fontlar, fontHatasi] = useFonts(FIGTREE);
  const { hazir, hesapli, session } = useOturum();
  const profil = useProfil();
  // #138 KK1: "Profilini kur" ekranı yok — hesap var, profil yoksa sunucu kendiliğinden oluşturur (ad/foto sağlayıcıdan).
  const hazirla = useProfilHazirla();
  const hazirlaMutate = hazirla.mutate;
  const profilYok = hesapli && profil.isSuccess && profil.data === null;
  const uid = session?.user.id ?? null;
  const denenen = useRef<string | null>(null);
  useEffect(() => {
    if (!profilYok || !uid || denenen.current === uid) return;
    denenen.current = uid;
    hazirlaMutate();
  }, [profilYok, uid, hazirlaMutate]);

  // Profil okunamadı (ör. açılışta çevrimdışı) ya da oluşturulamadı: oturumu olan kullanıcıya giriş ekranı açılamaz →
  // "Tekrar dene". Hata ekranı deneme sürerken de (yükleniyor halinde) kalır; boş ekran yok.
  // Profil hiç okunamadıysa; arka plan yenilemesi düşerse (veri korunur) kullanıcı bulunduğu ekrandan atılmaz.
  // #243 KK2: cihazdaki önbellekte profil varsa (bağlantısız açılış) okuma hatası uygulamayı kilitlemez.
  const hataVar = hesapli && profilKilitli({ hata: profil.isError, profil: profil.data, olusturulamadi: profilYok && hazirla.isError });
  const deneniyor = profil.isFetching || hazirla.isPending;
  const [hataModu, setHataModu] = useState(false);
  if (hataVar && !hataModu) setHataModu(true);
  if (hataModu && !hataVar && !deneniyor) setHataModu(false);
  const hataEkrani = hataVar || hataModu;

  // Açılış ekranı fontlar, oturum ve (hesaplıysa) profil hazır olana kadar durur.
  const profilBekleniyor = hesapli && (profil.isPending || (profilYok && !hazirla.isError));
  const yuklendi = (fontlar || !!fontHatasi) && hazir && (!profilBekleniyor || hataEkrani);
  useEffect(() => {
    if (!yuklendi) return;
    // #931: katman varken gömülü ekranı katman animasyon başlarken kapatmıştır (KK6); bu çağrı o zaman etkisizdir.
    // #1213: o durumda (ya da gömülü ekran hiç yoksa) söz reddedilebilir; ret yutulur, `KokHataEkrani` ve `HataSiniri` gibi.
    SplashScreen.hideAsync().catch(() => {});
    webAcilisiKaldir();
  }, [yuklendi]);

  let icerik: ReactNode = null;
  if (yuklendi && hataEkrani) {
    const tekrarDene = () => (profil.isError ? profil.refetch() : hazirlaMutate());
    icerik = (
      <View style={k.hata}>
        {deneniyor ? <ActivityIndicator color={renk.ana} /> : <Text style={k.hataMetin}>{t('giris.profilHata')}</Text>}
        <Buton baslik={t('genel.yenidenDene')} onPress={tekrarDene} yukleniyor={deneniyor} />
      </View>
    );
  } else if (yuklendi) {
    // Hesap + profil tamamsa uygulama; değilse giriş.
    icerik = children(hesapli && !!profil.data);
  }

  // Ağaç yapısı katman açıkken de kapalıyken de aynı (içerik ilk sırada): katman kalkınca uygulama yeniden kurulmaz.
  // `katman` verilmişse (bileşen ömrü boyunca sabit) içerik bir sarmalayıcıda: katman açıkken ekran okuyucudan gizli (KK10).
  // Verilmemişse (web davet girişi, eski runtime) bugünkü ağaç aynen.
  return (
    <>
      {Katman ? (
        <View
          style={k.kok}
          accessibilityElementsHidden={katmanAcik}
          importantForAccessibility={katmanAcik ? 'no-hide-descendants' : 'auto'}
        >
          {icerik}
        </View>
      ) : (
        icerik
      )}
      {katmanAcik && Katman ? <Katman yuklendi={yuklendi} onBasladi={katmanBasladi} onBitti={katmanBitti} /> : null}
    </>
  );
}

// #552: kök düzenin kendisi (sağlayıcılar, HataSiniri'nin dışı) çökerse Expo Router bunu gösterir. Web davet
// katmanı (#549) kaldırılır; yoksa "Sayfayı kapatma" notu hata kartının üstünde sonsuza dek kalır.
// #1205 KK1: gömülü açılış ekranı da kapanır. Kök düzen `HataSiniri` dışında çökerse `AcilisKapisi` hiç çizilmez, `hideAsync`'i
// çağıran kalmaz; kart açılış ekranının arkasında kalır, kullanıcı boş lacivert ekranı görür.
export function KokHataEkrani({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    webAcilisiKaldir();
    SplashScreen.hideAsync().catch(() => {});
  }, []);
  // #403 KK2: kartta yayında hata özeti yok; sebep Sentry'ye gider.
  useEffect(() => {
    hataBildir(error, 'kok-duzen');
  }, [error]);
  return <HataKarti hata={error} onYenidenDene={() => void retry()} />;
}

const k = StyleSheet.create({
  kok: { flex: 1 },
  hata: { flex: 1, backgroundColor: renk.zemin, justifyContent: 'center', padding: 24, gap: 16 },
  hataMetin: { fontFamily: yazi.yari, fontSize: 15, lineHeight: 22, textAlign: 'center', color: renk.metin },
});
