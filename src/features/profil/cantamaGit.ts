// #869 KK6: Ayarlar'daki "Eşya listem" satırı kalktı; eşya listesi Profil › Çantam sekmesinde. Çantadaki "Eşya listeme git" ve
// eski `/esya-listem` adresi kendi profilini Çantam sekmesiyle açar.
// #898 KK1: çantadan gelince (`it`) profil gezi ekranlarını kapatmaz; kök yığına itilir (`/kisi/[id]`, kendi kimliğinle: aynı
// Profil v12 ekranı, `kendi` sunucudan; Çantam `sekme` parametresiyle) ve Geri çantaya döner. Eski adres (`yerine`) ve diğer girişler eskisi gibi.
import { router } from 'expo-router';

import { profilSekmesiniSec } from './sonSekme';

export function cantamaGit(kullanici: string | undefined, { yerine = false, it = false }: { yerine?: boolean; it?: boolean } = {}) {
  // #898 KK1: itilen ekran sekmeyi kendi parametresiyle alır; alttaki açık profil ve son sekme kaydı değişmez.
  if (it && kullanici) return router.push({ pathname: '/kisi/[id]', params: { id: kullanici, sekme: 'cantam' } });
  if (kullanici) profilSekmesiniSec(kullanici, 'cantam');
  if (yerine) router.replace('/(tabs)/profil');
  else router.navigate('/(tabs)/profil');
}
