// #550: paylaşılan gezinin haritası. Yerelde doğrudan harita çekirdeği (#907); web'de `PaylasimHaritasi.web.tsx`
// haritayı ayrı parça olarak yalnız "Haritada gör"e basınca indirir.
import { HaritaCekirdegi, type HaritaCekirdegiProps } from '@/components/harita/cekirdek/HaritaCekirdegi';

export function PaylasimHaritasi(props: HaritaCekirdegiProps) {
  return <HaritaCekirdegi {...props} />;
}
