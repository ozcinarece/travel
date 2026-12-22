// #1614 KK1: Çanta artık "Bavul" ve gezinin alt menüsünde bir sekme (`(sekmeler)/bavul`). Bu rota yalnız eski bağlantıları oraya
// yönlendirir.
import { Redirect } from 'expo-router';

import { useSeyahatId } from '@/features/seyahatler/baglam';

export default function CantaYonlendirme() {
  const id = useSeyahatId();
  return <Redirect href={{ pathname: '/seyahat/[id]/(sekmeler)/bavul', params: { id: id ?? '' } }} />;
}
