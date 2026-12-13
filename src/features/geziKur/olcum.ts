// #1504 KK1: test kullanıcısı ölçümü için "Nasıl bir gezi?"den sihirbazın açılma çağrısının anı (yalnız web). Senaryo dokunuştan
// bu ana kadarki süreyi `cozum_ms` olarak yazar (e2e/test-kullanicisi/senaryolar.spec.ts, "Şehri seç"). Ekranda görünmez; kullanıcı
// verisi, yer adı ya da kimlik taşımaz (yalnız sayaç ve sayfa saati). Native'de hiçbir şey yapmaz.
import { Platform } from 'react-native';

/** `window` üzerindeki işaretin adı; e2e/test-kullanicisi/yardimcilar.mjs `SIHIRBAZ_ISARETI` ile aynı. */
export const SIHIRBAZ_ISARETI = '__sihirbazAcilis';
export type SihirbazIsareti = { sayi: number; son: number };

/** Sihirbazın açılma çağrısı (`onKendiRota`) yapılırken çağrılır. */
export function sihirbazAcilisIsaretle() {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof performance === 'undefined') return;
  const w = window as unknown as Record<string, SihirbazIsareti | undefined>;
  w[SIHIRBAZ_ISARETI] = { sayi: (w[SIHIRBAZ_ISARETI]?.sayi ?? 0) + 1, son: performance.now() };
}
