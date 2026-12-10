import { t } from '@/i18n';

/**
 * #1352: grup penceresini açan yüz düğmelerinin ekran okuyucu etiketi. Üye sayısı henüz yokken (yükleniyor ya da hata) yalnız
 * "Gezidekiler" der; gezide en az bir kişi (sen) olduğu için "0 kişi" yanlış bilgi olurdu. Sayı gelince "Gezidekiler, {n} kişi".
 */
export function gezidekilerEtiketi(n: number | undefined): string {
  return n && n > 0 ? t('seyahatV7.seyahattekiler', { n }) : t('seyahatV7.seyahattekilerSayisiz');
}
