import { useLocalSearchParams } from 'expo-router';

import { ProfilV12 } from '@/components/profil/ProfilV12';
import { gecerliSekme } from '@/features/profil/sonSekme';

/**
 * #578 KK1 (kanvas `Profil_v12_Arkadas`): birlikte gezdiğin kişinin profili. Arkadaşlar sekmesindeki yüzlerden ve gezi ile
 * sohbetteki yüzlerin açtığı grup penceresinden açılır. Sunucu birlikte gezmediğin kişi için profil döndürmez.
 */
export default function KisiProfiliEkrani() {
  // #898 KK1: `sekme` (çantadan "Eşya listeme git": kendi profilin Çantam'la) ilk sekme; geçersizse yok sayılır.
  // #957 KK2: itilen ekran; kendi profiliyse son sekme kaydını okumaz, yazmaz (kayıt yalnız Profil sekmesinin).
  const { id, sekme } = useLocalSearchParams<{ id: string; sekme?: string }>();
  return id ? <ProfilV12 kisi={id} ilkSekme={gecerliSekme(sekme)} itilen /> : null;
}
