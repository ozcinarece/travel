// #995 Test kullanıcısı: yalnız `test-kullanicisi` iş akışı çalıştırır (normal CI e2e'si bu klasörü atlar, kök playwright.config.ts).
//   TK_ADRES=https://… TK_OTURUM=… npx playwright test -c e2e/test-kullanicisi/playwright.config.ts
// İz (trace) kapalı: istek başlıkları ve tarayıcı deposu (oturum) artifact'a girmesin (KK5). Video bütün koşu boyunca açık.
import path from 'node:path';

import { defineConfig } from '@playwright/test';

import { TELEFON } from './cihaz';

const CIKTI = path.resolve(process.env.TK_CIKTI ?? 'test-kullanicisi-cikti');

export default defineConfig({
  testDir: '.',
  testMatch: /senaryolar\.spec\.ts$/,
  timeout: 25 * 60_000,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  outputDir: path.join(CIKTI, 'video'),
  use: {
    ...TELEFON,
    baseURL: process.env.TK_ADRES,
    video: { mode: 'on', size: { width: 390, height: 844 } },
    screenshot: 'off',
    trace: 'off',
    actionTimeout: 20_000,
    navigationTimeout: 45_000,
  },
  projects: [{ name: 'telefon', use: { browserName: 'chromium' } }],
});
