// #1439: jest'te yazı ölçümü yok; sığma testleri metin genişliğini uygulamanın yüklediği Figtree TTF'lerinin kendi glif
// ilerlemelerinden (cmap biçim 4 + hmtx) hesaplar. Kerning (GPOS) ve şekillendirme yok sayılır; Figtree'de bunun etkisi bu
// boylarda birkaç pt'yi geçmez, testler payı ayrıca bırakır.
import { readFileSync } from 'fs';
import { join } from 'path';

type Olcer = (metin: string, boyut: number, harfAraligi?: number) => number;

function olcerYukle(dosya: string): Olcer {
  const b = readFileSync(dosya);
  const tablo: Record<string, number> = {};
  for (let i = 0; i < b.readUInt16BE(4); i++) {
    const o = 12 + i * 16;
    tablo[b.toString('ascii', o, o + 4)] = b.readUInt32BE(o + 8);
  }
  const birim = b.readUInt16BE(tablo.head + 18);
  const ilerlemeSayisi = b.readUInt16BE(tablo.hhea + 34);
  const ilerleme = (g: number) => b.readUInt16BE(tablo.hmtx + 4 * Math.min(g, ilerlemeSayisi - 1));
  // cmap: Windows Unicode BMP (3, 1) biçim 4 alt tablosu.
  const c = tablo.cmap;
  let alt = -1;
  for (let i = 0; i < b.readUInt16BE(c + 2); i++) {
    const kayit = c + 4 + i * 8;
    const ofs = c + b.readUInt32BE(kayit + 4);
    if (b.readUInt16BE(kayit) === 3 && b.readUInt16BE(kayit + 2) === 1 && b.readUInt16BE(ofs) === 4) alt = ofs;
  }
  if (alt < 0) throw new Error(`cmap (3,1,4) yok: ${dosya}`);
  const n = b.readUInt16BE(alt + 6) / 2;
  const sonlar = alt + 14;
  const baslar = sonlar + 2 * n + 2;
  const farklar = baslar + 2 * n;
  const ofslar = farklar + 2 * n;
  const glif = (kod: number): number => {
    for (let i = 0; i < n; i++) {
      if (kod > b.readUInt16BE(sonlar + 2 * i)) continue;
      const bas = b.readUInt16BE(baslar + 2 * i);
      if (kod < bas) return 0;
      const fark = b.readInt16BE(farklar + 2 * i);
      const ro = b.readUInt16BE(ofslar + 2 * i);
      if (!ro) return (kod + fark) & 0xffff;
      const g = b.readUInt16BE(ofslar + 2 * i + ro + 2 * (kod - bas));
      return g ? (g + fark) & 0xffff : 0;
    }
    return 0;
  };
  return (metin, boyut, harfAraligi = 0) =>
    [...metin].reduce((t, k) => {
      const g = glif(k.codePointAt(0) ?? 0);
      if (!g) throw new Error(`Figtree'de glif yok: ${k}`);
      return t + (ilerleme(g) / birim) * boyut + harfAraligi;
    }, 0);
}

const KOK = join(__dirname, '../../node_modules/@expo-google-fonts/figtree');
const yuklu: Record<string, Olcer> = {};
const AILE: Record<string, string> = {
  Figtree_400Regular: '400Regular',
  Figtree_600SemiBold: '600SemiBold',
  Figtree_700Bold: '700Bold',
  Figtree_800ExtraBold: '800ExtraBold',
};

/** Tek satır metnin genişliği (pt): `fontFamily` uygulamanın Figtree adlarından biri (`yazi.*`). */
export function metinGenisligi(metin: string, stil: { fontFamily?: unknown; fontSize?: unknown; letterSpacing?: unknown }): number {
  const aile = String(stil.fontFamily);
  const klasor = AILE[aile];
  if (!klasor) throw new Error(`bilinmeyen yazı: ${aile}`);
  yuklu[aile] ??= olcerYukle(join(KOK, klasor, `${aile}.ttf`));
  return yuklu[aile](metin, Number(stil.fontSize), typeof stil.letterSpacing === 'number' ? stil.letterSpacing : 0);
}
