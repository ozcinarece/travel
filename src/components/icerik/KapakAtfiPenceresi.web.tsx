// #667 KK2 (web): "Fotoğraf hakkında" penceresi ilk dokunuşta ayrı parça olarak iner. Web davet sayfasının küçük paketine
// (#550) AltPencere ve gesture-handler girmez; davetiye kartının kapak atfı yine dokunulabilir. İndikten sonra bağlı kalır.
import { lazy, Suspense, useState } from 'react';

import type { KapakAtfiPenceresiProps } from './KapakAtfiPenceresiIcerik';

const Icerik = lazy(() => import('./KapakAtfiPenceresiIcerik'));

export function KapakAtfiPenceresi(p: KapakAtfiPenceresiProps) {
  const [istendi, setIstendi] = useState(p.acik);
  if (p.acik && !istendi) setIstendi(true);
  if (!istendi) return null;
  return (
    <Suspense fallback={null}>
      <Icerik {...p} />
    </Suspense>
  );
}
