// #931 eski runtime koruması. Açılış animasyonu boş Gece zeminden başlar; bu yalnız gömülü açılış ekranı logosuz olan
// derlemelerde doğrudur (`app.config.ts` 0.2.0, KK4). Eski derlemede (0.1.0) gömülü ekranda logo var: animasyon oynarsa logo
// görünüp kaybolur. Bu yüzden JS, çalıştığı yerel derlemenin runtime sürümüne bakar; 0.2.0'dan eskiyse ya da bilinmiyorsa
// (Expo Go, web) animasyon oynamaz ve bugünkü davranış (yükleme bitince gömülü ekran kapanır) aynen kalır.
//
// Kaynak `expo-updates`'in `runtimeVersion`'ı: yerel derlemeye gömülü runtime (politika `appVersion` → derleme anındaki
// `version`). `Constants.expoConfig.version` değil: o, çalışan JS paketinin (OTA güncellemesinin ya da geliştirme
// sunucusunun) yapılandırmasıdır ve yeni JS eski bir derlemede çalışırken 0.2.0 diyebilir.
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

/** Gömülü açılış ekranının logosuz olduğu ilk runtime (`app.config.ts` `version`). */
export const LOGOSUZ_ACILIS_RUNTIME = '0.2.0';

/** "1.2.3" → [1, 2, 3]; sürüm biçiminde değilse (ör. Expo Go'nun `exposdk:57.0.0`) null. */
export function surumParcalari(surum: string | null | undefined): [number, number, number] | null {
  const eslesme = /^(\d+)\.(\d+)\.(\d+)$/.exec(surum?.trim() ?? '');
  if (!eslesme) return null;
  return [Number(eslesme[1]), Number(eslesme[2]), Number(eslesme[3])];
}

/**
 * Açılış animasyonu oynasın mı? Yalnız yerel (iOS/Android) derlemede ve runtime ≥ 0.2.0 iken. Diğer her durumda
 * (eski runtime, runtime okunamadı, Expo Go, web) hayır: bugünkü açılış korunur.
 */
export function acilisAnimasyonuOynarMi({ platform, runtimeSurumu }: { platform: string; runtimeSurumu: string | null | undefined }): boolean {
  if (platform !== 'ios' && platform !== 'android') return false;
  const surum = surumParcalari(runtimeSurumu);
  const esik = surumParcalari(LOGOSUZ_ACILIS_RUNTIME);
  if (!surum || !esik) return false;
  for (let i = 0; i < 3; i++) {
    if (surum[i] !== esik[i]) return surum[i] > esik[i];
  }
  return true;
}

/** Çalışan derleme için karar (bir kez okunur; runtime süreç boyunca değişmez). */
export function buDerlemedeAcilisAnimasyonu(): boolean {
  let runtimeSurumu: string | null = null;
  try {
    runtimeSurumu = Updates.runtimeVersion;
  } catch {
    // Yerel modül yoksa runtime bilinmiyor: bugünkü açılış.
  }
  return acilisAnimasyonuOynarMi({ platform: Platform.OS, runtimeSurumu });
}
