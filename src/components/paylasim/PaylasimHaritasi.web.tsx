// #550 (KK1): web'de harita ayrı parça; davet girişinin ilk paketine girmez, "Haritada gör"e basınca iner.
// Parça inene kadar 220 px'lik harita kutusu kendi zemin rengiyle görünür (görünüm aynı). #907: parça harita çekirdeğidir; web
// haritası #887 (Map ID) kararından bağımsız çalışır (KK6): stil `Harita.web` içindeki `mapId` ile, çekirdek ona dokunmaz.
import { Suspense, lazy } from 'react';

import type { HaritaCekirdegiProps } from '@/components/harita/cekirdek/HaritaCekirdegi';

const HaritaCekirdegi = lazy(() => import('@/components/harita/cekirdek/HaritaCekirdegi').then((m) => ({ default: m.HaritaCekirdegi })));

export function PaylasimHaritasi(props: HaritaCekirdegiProps) {
  return (
    <Suspense fallback={null}>
      <HaritaCekirdegi {...props} />
    </Suspense>
  );
}
