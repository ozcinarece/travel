// #1185 KK1: açılış katmanının sigorta süreleri. Reanimated'siz (kök kabuğu web davet girişinde de kullanılır).
import { ACILIS_SURE } from '@/ui/acilisSuresi';
import { SURE } from '@/ui/hareketTemel';

/** Geri çağrıların gelmeme payı (ms). */
export const SIGORTA_PAYI = 1500;
/** Çizim sigortası = çizim süresi + pay (2050 + 1500 ms). Başlamamış katman da bu sürede kapanır. */
export const CIZIM_SIGORTASI = ACILIS_SURE + SIGORTA_PAYI;
/** Çıkış solmasının sigortası, solma başladıktan sonra (200 + 1500 ms). */
export const CIKIS_SIGORTASI = SURE.kapanis + SIGORTA_PAYI;
