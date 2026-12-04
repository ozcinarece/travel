import { Platform } from 'react-native';

import { t } from '@/i18n';

/**
 * #1122 KK1: "Başka güne taşı" özel eyleminin ekran okuyucu ipucu, platforma göre. TalkBack (Android) özel eylemleri menüden
 * açar; VoiceOver (iOS) menü göstermez, eylem yukarı/aşağı kaydırmayla seçilir. Web ve diğerleri Android metnini kullanır.
 */
export function baskaGuneTasiIpucu(os: string = Platform.OS): string {
  return t(os === 'ios' ? 'plan.baskaGuneTasiIpucuIos' : 'plan.baskaGuneTasiIpucu');
}
