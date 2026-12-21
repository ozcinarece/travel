import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AcilisAnimasyonu } from '@/components/kok/AcilisAnimasyonu';
import { AcilisKapisi, KokHataEkrani, KokSaglayicilari, kokuBaslat } from '@/components/kok/KokKabugu';
import { ilkAcilisiKaydet } from '@/features/olcum/ilkAcilis';
import { acilisGecisi } from '@/lib/acilis';
import { buDerlemedeAcilisAnimasyonu } from '@/lib/acilisKorumasi';
import { hataRaporunuBaslat, hataRaporuyla } from '@/lib/hataRaporu';
import { useYiginSecenekleri } from '@/ui/hareket';

hataRaporunuBaslat();
SplashScreen.preventAutoHideAsync();
// Sorgu istemcisi, kalıcı önbellek ve bağlantı izleme: main'deki sırayla, hata raporu ve açılış ekranından sonra.
kokuBaslat();
// #795 KK1: cihazda ilk açılışın anı (bir kez; ilk planın süresi için).
void ilkAcilisiKaydet();

// #931: açılış logo animasyonu yalnız gömülü açılış ekranı logosuz derlemede (runtime ≥ 0.2.0); eski derlemede (gömülü
// ekranda logo) ve Expo Go / web'de bugünkü açılış. Karar süreç başına bir kez.
const ACILIS_KATMANI = buDerlemedeAcilisAnimasyonu() ? AcilisAnimasyonu : null;

// #550: sağlayıcılar, açılış kapısı ve kök hata ekranı `KokKabugu`'nda; web davet girişi (`src/davet-web`) de onları kullanır.
function Kok() {
  return <AcilisKapisi katman={ACILIS_KATMANI}>{(girisTamam) => <Yigin girisTamam={girisTamam} />}</AcilisKapisi>;
}

// #921 KK1: yığın geçişleri (sağdan ~280 ms, yavaşlayan; hareketi azaltta kısa solma) `src/ui/hareket.ts`'ten.
function Yigin({ girisTamam }: { girisTamam: boolean }) {
  const secenekler = useYiginSecenekleri();
  return (
    <Stack screenOptions={secenekler}>
      <Stack.Protected guard={!girisTamam}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={girisTamam}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="hesap-sil" />
        {/* #98: yalnız sihirbaz / günün oteli "Haritadan" seçimi (secim=1); 3.3 tek başına akış kalktı. */}
        <Stack.Screen name="yeni/otel" />
        {/* #283 inceleme 2 · 2: açılış kuralının Gezi'ye geçişi (`acilis=1`) animasyonsuz. */}
        <Stack.Screen name="seyahat/[id]" options={({ route }) => (acilisGecisi(route.params) ? { animation: 'none' } : {})} />
        {/* #97: ana sayfa içerik rotaları. */}
        <Stack.Screen name="ara" />
        <Stack.Screen name="geziler" />
        <Stack.Screen name="gezi/[slug]" />
        <Stack.Screen name="yerler" />
        {/* #138: Profil › Düzenle. */}
        <Stack.Screen name="profil-duzenle" />
        {/* #578: arkadaşın profili (Profil v12), Profil › Düzenle (ayarlar) ve Lisanslar. */}
        <Stack.Screen name="kisi/[id]" />
        <Stack.Screen name="ayarlar" />
        <Stack.Screen name="lisanslar" />
        {/* #800: Profil › Ayarlar › Eşya listem. */}
        <Stack.Screen name="esya-listem" />
        {/* #687: Gezilerim v14 "Tümü (N)" ve "Tüm davetler" (eski liste düzeni). */}
        <Stack.Screen name="gezilerim-tumu" />
      </Stack.Protected>
      <Stack.Screen name="r/[token]" />
      {/* #432 2/3b: paylaşılan gezi (girişsiz de açılır). */}
      <Stack.Screen name="r/g/[token]" />
      {/* #803: hazır gezi paylaş linki (girişsiz de açılır; girişli `gezi/[slug]`'a gider). */}
      <Stack.Screen name="r/h/[slug]" />
    </Stack>
  );
}

// #85 KK3: hata sınırı en dışta — yakalanmamış render hatasında gri ekran yerine "Yeniden dene" kartı; hata Sentry'ye gider.
// #164: alt sayfaların içerikten çekilmesi gesture-handler jestleriyle; kök görünüm onları etkinleştirir.
function KokLayout() {
  return (
    <GestureHandlerRootView style={k.kok}>
      {/* Ece 20 Aralık: telefon karanlık temadayken saat ve şarj simgeleri beyaz kalıyor, açık zeminde görünmüyordu.
          Uygulama hep açık temada (app.config `userInterfaceStyle: 'light'`), durum çubuğu da hep koyu simgeli. Koyu
          zeminli ekran (3B ada) kendi `StatusBar`ı ile açık simgeye geçer. */}
      <StatusBar style="dark" />
      <KokSaglayicilari>
        <Kok />
      </KokSaglayicilari>
    </GestureHandlerRootView>
  );
}

export default hataRaporuyla(KokLayout);

// #552: kök düzenin kendisi çökerse Expo Router bunu gösterir (web davet katmanını da kaldırır).
export const ErrorBoundary = KokHataEkrani;

const k = StyleSheet.create({
  kok: { flex: 1 },
});
