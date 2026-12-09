import { Tabs } from 'expo-router';
import { useState } from 'react';
import type { ColorValue } from 'react-native';

import { SekmePerdesiSaglayici } from '@/components/ui/sekmePerdesi';
import { SeyahatMenusu, type SeyahatSekmesi } from '@/components/ui/SeyahatMenusu';
import { useSeyahatId } from '@/features/seyahatler/baglam';
import { useOkunmamis } from '@/features/sohbet/sorgular';
import { SEKME_GECISI } from '@/ui/hareket';

// #181 KK1: seyahat içi alt menü Gezi · Plan · Keşfet · Harcama · Sohbet; açılış Gezi (ana sayfa). KK2: Listem ve Rehber artık
// sekme değil, Gezi sayfasından yığına açılır. #137 KK6: Grup ayrı ekran değil, yüzlere dokununca açılan pencere (GrupPenceresi).
// #79: sekmeler arası geçişte pasif ekran pencereden AYRILMAZ (detachInactiveScreens=false) — ayrılırsa react-native-maps
// Android haritayı ve işaretçileri kendi kopyasından yeniden kurar (hayalet / kırmızı pin; yenidenKurulum.ts). Keşfet ve
// Program haritaları bağlı kalır; pasif sekme görünmez (display none) ve çizilmez. Sekmeler ilk açılışta kurulur (lazy): Gezi
// sayfasıyla açılan seyahatte harita ve Google istekleri (Keşfet, Plan) dokunulana kadar başlamaz (KK13).
// #184 KK8: Sohbet sekmesinde okunmamış mesaj rozeti (sohbet açılınca sıfırlanır).
// #1307 KK1 · KK3: ekrandan açılan modal sayfanın perdesi (Keşfet'in bölge seçicisi, `useSekmePerdesi`) sekme çubuğunu da örter;
// perde açıkken sekme değiştirilemez.
export default function SeyahatSekmeleri() {
  const okunmamis = useOkunmamis(useSeyahatId()).data ?? 0;
  const [perde, setPerde] = useState<ColorValue | null>(null);
  return (
    <SekmePerdesiSaglayici value={setPerde}>
      <Tabs
        initialRouteName="gezi"
        detachInactiveScreens={false}
        // #921: sekme değişimi anında, kayma yok.
        screenOptions={{ headerShown: false, ...SEKME_GECISI }}
        tabBar={({ state, navigation }) => (
          <SeyahatMenusu
            aktif={state.routes[state.index]?.name ?? 'gezi'}
            perde={perde}
            onSec={(ad: SeyahatSekmesi) => {
              if (perde != null) return;
              // #667 KK3: zaten açık sekmeye yeniden basma ekrana `tabPress` olarak iletilir (Plan gün detayından genel bakışa döner).
              const hedef = state.routes.find((r) => r.name === ad);
              if (hedef) navigation.emit({ type: 'tabPress', target: hedef.key, canPreventDefault: true });
              navigation.navigate(ad);
            }}
            rozetler={{ sohbet: okunmamis }}
          />
        )}>
        <Tabs.Screen name="gezi" />
        <Tabs.Screen name="program" />
        <Tabs.Screen name="kesfet" />
        <Tabs.Screen name="harcama" />
        <Tabs.Screen name="sohbet" />
      </Tabs>
    </SekmePerdesiSaglayici>
  );
}
