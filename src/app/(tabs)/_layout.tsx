import { Stack } from 'expo-router';

import { yiginGecisi } from '@/features/geziKur/gecis';
import { useYiginSecenekleri } from '@/ui/hareket';

// #275 → #405 (UX önerileri kanvası, `Ana_v6_Kesfet` · `Ana_v6_Seyahatlerim`): uygulama alt menüsü geri geldi. Yığının
// ilk ekranı `(menu)` sekmeleri (Keşfet · Seyahatlerim · Profil); sihirbaz ve Kaydettiklerim sekmelerin üstüne açılır, alt menü
// orada görünmez. Seyahatin içi (kök yığındaki `seyahat/[id]`) kendi 5 sekmesiyle açılır (KK1). Android geri tuşu ve iOS
// kaydırma bir önceki ekrana döner. Yeni seyahat sihirbazı tam ekran (#98).
// #624 KK1–KK3 (kanvas `Profil_v12_Kendi`): kendi profilin de bu yığında; alt menü yok, iOS kenardan kaydırma ve Android geri
// tuşu açıldığı ekrana döner (sağ üstteki yuvarlaktan Keşfet'e, seyahatin içinden seyahate).
// #633 KK2: yığının çapası `(menu)`. Uygulama doğrudan `/profil` (ya da `/kaydettiklerim`) ile açılınca altına Keşfet konur;
// Android geri tuşu, iOS kaydırma ve ekrandaki ok aynı yere, Keşfet'e gider. Expo Router 57'de adı `anchor`
// (`initialRouteName` eski adı); yalnız bu yığını etkiler, kök yığındaki `kisi/[id]`, `r/[token]` değişmez.
export const unstable_settings = { anchor: '(menu)' };

export default function AnaYiginLayout() {
  const secenekler = useYiginSecenekleri();
  return (
    <Stack screenOptions={secenekler}>
      <Stack.Screen name="(menu)" />
      {/* #870 KK1 · KK4 · KK5: ana sayfa kutusundan gelince yatay kayma yok; geçişi Kur kendisi yapar, yığın yalnız kısa solma
          (geri de solmayla). Hareketi azalt açıksa geçiş yok. Diğer girişler varsayılan geçişte. */}
      <Stack.Screen name="yeni" options={({ route }) => yiginGecisi((route.params as { gecis?: string } | undefined)?.gecis) ?? {}} />
      <Stack.Screen name="kaydettiklerim" />
      <Stack.Screen name="profil" />
    </Stack>
  );
}
