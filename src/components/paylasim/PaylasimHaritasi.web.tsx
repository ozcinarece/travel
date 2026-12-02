// #550 (KK1): web'de harita ayrı parça; davet girişinin ilk paketine girmez, "Haritada gör"e basınca iner.
// Parça inene kadar 220 px'lik harita kutusu kendi zemin rengiyle görünür (görünüm aynı). #907: parça harita çekirdeğidir;
// #907 KK6: web haritası Map ID kararından (#887) bağımsız — `Harita.web` yer tutucu `mapId` ile çalışmayı sürdürür.
import { Suspense, lazy } from 'react';

import type { HaritaCekirdegiProps } from '@/components/harita/HaritaCekirdegi';

const HaritaCekirdegi = lazy(() => import('@/components/harita/HaritaCekirdegi').then((m) => ({ default: m.HaritaCekirdegi })));

export function PaylasimHaritasi(props: HaritaCekirdegiProps) {
  return (
    <Suspense fallback={null}>
      <HaritaCekirdegi {...props} />
    </Suspense>
  );
}
