import Constants from 'expo-constants';

// #1562: 3B ada haritası. Sayfalar `public/ada/{il}.html` (web yayınıyla Cloudflare Pages'e gider); uygulama aynı adresi açar.
// Şimdilik yalnız Bolu var; yeni il eklendikçe listeye girer.
const ADALAR = ['bolu'] as const;
export type AdaIli = (typeof ADALAR)[number];

/** Seyahatin şehir etiketinden ("Bolu", "Bolu, Türkiye") adası olan ili bulur; yoksa null. */
export function adaIli(sehir: string | null | undefined): AdaIli | null {
  const ad = (sehir ?? '').trim().toLocaleLowerCase('tr-TR');
  return ADALAR.find((il) => ad === il || ad.startsWith(`${il},`) || ad.startsWith(`${il} `)) ?? null;
}

/** Web'de göreli yol; uygulamada web yayınının alan adı (app.config `extra.appDomain`). Alan adı yoksa null. */
export function adaAdresi(
  il: AdaIli,
  web: boolean,
  alanAdi: string | undefined = (Constants.expoConfig?.extra as { appDomain?: string } | undefined)?.appDomain,
): string | null {
  if (web) return `/ada/${il}.html`;
  return alanAdi ? `https://${alanAdi}/ada/${il}.html` : null;
}
