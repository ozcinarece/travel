import { t } from '@/i18n';

/** #562 KK2: ekran okuyucu metninde görünen " · " ayıracı ", " okunur (görünen metin değişmez).
 * Yalnız iki yanı boşluklu ayıraç: yer adındaki boşluksuz "·" (Katalanca "Paral·lel") olduğu gibi kalır. */
export function okunurAyrac(metin: string): string {
  return metin.replace(/\s+·\s+/g, ', ');
}

/**
 * #908 KK10 · #725 KK2: kestirim ve süre metni ekran okuyucuda sözle — "~4 dk" / "~1 sa 10 dk" → "yaklaşık 4 dakika" /
 * "yaklaşık 1 saat 10 dakika" ("~" "tilde" diye okunmasın). Görünen metin değişmez; metnin geri kalanı olduğu gibi kalır.
 */
export function okunurSure(metin: string): string {
  return metin
    .replace(/~\s*/g, `${t('harita.yaklasik')} `)
    .replace(/(\d+) sa\b/g, (_m, n: string) => t('harita.saat', { n }))
    .replace(/(\d+) dk\b/g, (_m, n: string) => t('harita.dakika', { n }));
}
