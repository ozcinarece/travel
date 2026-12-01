import { Stack } from 'expo-router';

import { useYiginAyari } from '@/lib/hareket';
import { useOturum } from '@/lib/oturum';

// Oturum yoksa 0.1 karşılama. #138: profil kurulum ekranı kalktı (profil sunucuda kendiliğinden oluşur, kök düzen bekler).
export default function GirisLayout() {
  const { hesapli } = useOturum();
  const ayar = useYiginAyari();
  return (
    <Stack screenOptions={ayar}>
      <Stack.Protected guard={!hesapli}>
        <Stack.Screen name="giris" />
      </Stack.Protected>
    </Stack>
  );
}
