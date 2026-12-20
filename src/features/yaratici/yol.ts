// #1570: yol tahmini. Motor plan kurarken Google'a istek atmaz; varsayılan tahmin Plan'ın gün programıyla aynıdır
// (`schedule/tempo`: 40 dk'yı aşan yürüyüş araç sayılır), böylece yaratıcının saatleri Plan'da görünen saatlerle tutar.
// İl başına hazırlanan bölgeler arası süre tablosu gelince `YaraticiGirdisi.yol` ile verilir.
import { mesafeM } from '@/components/harita/geo';
import type { Konum } from '@/components/harita/tipler';
import { kestirimAracSn, kestirimYuruyusSn, TAKSI_ESIGI_SN } from '@/schedule/tempo';

import type { Yol, YolKaynagi } from './tipler';

/** Aynı nokta sayılan uzaklık (m): yol yok. */
const AYNI_NOKTA_M = 1;

export function ayniNokta(a: Konum, b: Konum): boolean {
  return mesafeM(a, b) <= AYNI_NOKTA_M;
}

/** Kuş uçuşu tahmini: yürüyüş 40 dk'yı aşmıyorsa yürüyüş, aşıyorsa araç. */
export function kestirimYol(a: Konum, b: Konum): Yol {
  const yuru = kestirimYuruyusSn(a, b);
  return yuru <= TAKSI_ESIGI_SN ? { dk: yuru / 60, arac: false } : { dk: kestirimAracSn(a, b) / 60, arac: true };
}

/** `kaynak`tan yol; aynı noktada 0 dk. */
export function yolu(kaynak: YolKaynagi, a: Konum, b: Konum): Yol {
  return ayniNokta(a, b) ? { dk: 0, arac: false } : kaynak(a, b);
}
