import { useRef } from 'react';

import { IlDugme } from './IlCalismaOrtak';

/** #1574 B6b: kanvas `BO_v53_3B` › Ekle › "Ada sayfası yükle (.html)". Düğme gizli dosya seçiciyi açar. */
export function AdaDosyaSec({
  baslik,
  yukleniyor,
  devreDisi,
  onSec,
}: {
  baslik: string;
  yukleniyor?: boolean;
  devreDisi?: boolean;
  onSec: (dosya: { ad: string; boyut: number; veri: Blob }) => void;
}) {
  const girdi = useRef<HTMLInputElement>(null);
  return (
    <>
      <IlDugme baslik={baslik} buyuk yukleniyor={yukleniyor} devreDisi={devreDisi} onPress={() => girdi.current?.click()} />
      <input
        ref={girdi}
        type="file"
        accept=".html,.htm,text/html"
        hidden
        data-testid="ada-dosya-girdi"
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (f) onSec({ ad: f.name, boyut: f.size, veri: f });
        }}
      />
    </>
  );
}
