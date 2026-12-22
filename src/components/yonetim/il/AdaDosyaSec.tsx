// #1574 B6b: BO yalnız web'de açılır ((yonetim)/_layout); uygulamada dosya seçici çizilmez.
export function AdaDosyaSec(_: {
  baslik: string;
  yukleniyor?: boolean;
  devreDisi?: boolean;
  onSec: (dosya: { ad: string; boyut: number; veri: Blob }) => void;
}) {
  return null;
}
