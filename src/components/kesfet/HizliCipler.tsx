// #164 KK3 / #165 KK6: Keşfet hızlı çiplerinin adı — Turistik · Yemek · Kafe · Park · Alışveriş · Tümü. #850 KK4: eski çip
// şeridi kalktı; ad #835 KK10'daki v24 sekmelerinde kullanılır.
import type { HizliCip } from '@/features/yerler/filtre';
import { t } from '@/i18n';

/** Hızlı çipin adı (#835 KK10: il listesi olmayan Yer ekle'de v24 sekmesinin adı). */
export function hizliCipAdi(cip: HizliCip): string {
  return cip === 'tumu' ? t('kesfet.tumu') : cip === 'turistik' ? t('kesfet.filtre.turistik') : t(`kesfet.filtre.kategoriler.${cip}`);
}
