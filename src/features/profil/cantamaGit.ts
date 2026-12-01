// #869 KK6: Ayarlar'daki "Eşya listem" satırı kalktı; eşya listesi Profil › Çantam sekmesinde. Çantadaki "Eşya listeme git" ve
// eski `/esya-listem` adresi kendi profilini Çantam sekmesiyle açar.
import { router } from 'expo-router';

import { profilSekmesiniSec } from './sonSekme';

export function cantamaGit(kullanici: string | undefined, { yerine = false }: { yerine?: boolean } = {}) {
  if (kullanici) profilSekmesiniSec(kullanici, 'cantam');
  if (yerine) router.replace('/(tabs)/profil');
  else router.navigate('/(tabs)/profil');
}
