// #907: paylaşılan gezi (alıcı ekranı, mobil ve web) haritasının katmanları — pin ve çizgi harita çekirdeğinden. Paylaşımda
// rota verisi yok (Google isteği yapılmaz): bacaklar çekirdeğin kuş uçuşu kesik çizgisiyle, duraklar gün renginde numaralı.
import { kusUcusuBacaklari } from '@/components/harita/cekirdek/cizgiler';
import { durakPini } from '@/components/harita/cekirdek/pinler';
import type { HaritaCizgisi, HaritaPini, Konum } from '@/components/harita/tipler';

import type { PaylasimDuragi } from './alici';

export const paylasimKonumlu = (d: PaylasimDuragi): d is PaylasimDuragi & Konum =>
  typeof d.lat === 'number' && typeof d.lng === 'number' && Math.abs(d.lat) <= 90 && Math.abs(d.lng) <= 180;

/** Seçili günün pinleri (sıra numarası durağın gündeki sırası; konumsuz durak pin olmaz ama numarası korunur) ve çizgileri. */
export function paylasimHaritaVerisi(duraklar: PaylasimDuragi[], gunNo: number): { pinler: HaritaPini[]; cizgiler: HaritaCizgisi[] } {
  const pinler = duraklar.flatMap((d, i): HaritaPini[] => (paylasimKonumlu(d) ? [durakPini(`pd:${gunNo}:${i}`, { lat: d.lat, lng: d.lng }, gunNo, { etiket: String(i + 1) })] : []));
  return { pinler, cizgiler: kusUcusuBacaklari(`pc:${gunNo}`, pinler.map((p) => p.konum), gunNo) };
}
