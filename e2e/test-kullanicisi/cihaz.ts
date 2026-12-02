// #995: test kullanıcısının telefonu (KK1: 390×844, dokunmatik). Yapılandırma ve oturumsuz önizleme bağlamı aynı ölçüyü kullanır.
import { devices } from '@playwright/test';

export const TELEFON = {
  userAgent: devices['Pixel 7'].userAgent,
  viewport: { width: 390, height: 844 },
  screen: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'tr-TR',
  timezoneId: 'Europe/Istanbul',
  // Seçilen şehrin yakını (Bolu merkez); konum izni penceresi senaryoyu kesmesin.
  geolocation: { latitude: 40.7356, longitude: 31.6061 },
  permissions: ['geolocation'],
};
