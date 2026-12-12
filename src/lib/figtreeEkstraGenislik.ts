// #1454: Figtree ExtraBold (800) harf genişlikleri, 1000 birimlik em'de (fontun `hmtx` tablosundan; kerning yok).
// Dar raf kartının başlığında bir kelimenin satıra sığıp sığmadığını her platformda aynı ölçmek için.
// Fontun kendisi: `assets/fonts/figtree/Figtree_800ExtraBold.woff2` (web) ve `@expo-google-fonts/figtree` (iOS/Android).
const HARFLER = " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~çÇğĞıİöÖşŞüÜâÂîÎûÛéèêëáàäíóúñ’‘“”–—…·";
const GENISLIKLER = [234, 319, 454, 632, 550, 825, 649, 266, 396, 396, 491, 636, 272, 404, 267, 452, 652, 426, 588, 561, 639, 584, 586, 564, 611, 586, 324, 326, 636, 636, 636, 518, 993, 732, 613, 727, 705, 587, 559, 735, 749, 297, 570, 692, 545, 863, 773, 792, 614, 793, 654, 603, 599, 702, 736, 996, 709, 666, 628, 353, 452, 353, 595, 432, 283, 540, 600, 548, 600, 560, 404, 608, 575, 276, 301, 562, 258, 881, 573, 582, 605, 598, 398, 479, 414, 573, 573, 859, 564, 599, 471, 398, 256, 398, 713, 548, 727, 608, 735, 276, 297, 582, 792, 486, 603, 573, 702, 537, 732, 276, 297, 573, 702, 561, 561, 561, 561, 537, 537, 537, 276, 582, 573, 573, 236, 236, 454, 454, 550, 1100, 754, 263];

/** Tabloda olmayan harf için en geniş harf: ölçü sığmayacak tarafta yanılsın, kelime yine bölünmesin. */
const BILINMEYEN = 1100;

const TABLO = new Map<string, number>();
Array.from(HARFLER).forEach((h, i) => TABLO.set(h, GENISLIKLER[i]));

/** Metnin `boyut` pt'deki genişliği (Figtree 800). */
export function ekstraGenislik(metin: string, boyut: number): number {
  let toplam = 0;
  for (const h of metin) toplam += TABLO.get(h) ?? BILINMEYEN;
  return (toplam * boyut) / 1000;
}
