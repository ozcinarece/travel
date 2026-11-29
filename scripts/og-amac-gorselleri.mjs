// #715 (#432 KK4): kapaksız ya da atıf gereken kapaklı gezinin paylaşım önizlemesi (`og:image`) için amaç zemini görselleri.
// Kanvas: Marka kimliği, "3f · Paylaşım linki önizleme görseli, kapaksız" (`Ekran03fPaylasimOnizleme.dc.html`) A · B · C.
// Zemin, %85 opak tepe deseni ve daire `AmacKapagi` ile aynı (`src/theme.ts` `amacTonlari`, `AMAC_IKON_YOLLARI`; eşlik testi
// src/features/paylasim/__tests__/ogAmac715.test.ts). 1200×630 kart; tepe deseni 358×230 görünüm kutusuyla esner (kartla
// aynı). Kanvastaki ölçüler: daire 121 px (köşe 60), içinde 71 px beyaz ikon (2,2 çizgi), sol alttan 38 px; logo işareti
// 121×72 kutuda sağ üstten 38 px. Görselde metin yok (başlık og:title'da).
// PNG'ler depoda (assets/og/); web derlemesi (scripts/web-davet-og.mjs) dist/og/'ye kopyalar: /og/amac-<ton>.png.
// Yeniden üretmek: node scripts/og-amac-gorselleri.mjs   (@playwright/test'in Chromium'u; çıktı assets/og/)
import { mkdirSync } from 'node:fs';
import path from 'node:path';

/** `src/theme.ts` `amacTonlari` ile aynı (sıra da). */
export const AMAC_OG_TONLARI = {
  kultur_tarih: { zemin: '#E6E0FA', tepe: '#A48BE8', daire: '#5B34B8' },
  lezzet: { zemin: '#FFE2CC', tepe: '#FF9A4D', daire: '#C25200' },
  doga: { zemin: '#D7F0E6', tepe: '#6CC59C', daire: '#16703C' },
  yavas: { zemin: '#D3F0EF', tepe: '#62C2C2', daire: '#0E6B73' },
  gece: { zemin: '#DDE1EF', tepe: '#7C88BC', daire: '#152A6B' },
  cocuklu: { zemin: '#FFF0C2', tepe: '#F5C04A', daire: '#8A5300' },
  yok: { zemin: '#ECEEF2', tepe: '#C3C9D6', daire: '#4B5563' },
};

/** `src/components/ortak/AmacKapagi.tsx` `AMAC_IKON_YOLLARI` ile aynı (24×24 görünüm kutusu). */
export const AMAC_OG_IKONLARI = {
  kultur_tarih: 'M4 9.5L12 4l8 5.5M5.5 10v8M10 10v8M14 10v8M18.5 10v8M3.5 20.5h17',
  lezzet: 'M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 1.5-2 6 0 8v10',
  doga: 'M12 3l5.5 8h-3.5l4.5 7h-13l4.5-7H6.5zM12 18v3.5',
  yavas: 'M5 9.5h11v4.5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 11h1.5a2.5 2.5 0 0 1 0 5H16M9 6.5c-1-1 1-2 0-3.5M12.5 6.5c-1-1 1-2 0-3.5',
  gece: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z',
  cocuklu: 'M12 2.5c-3.6 0-6.5 2.7-6.5 6.2 0 3.6 3 6.8 6.5 6.8s6.5-3.2 6.5-6.8c0-3.5-2.9-6.2-6.5-6.2zM10.5 17.5h3L12 15.5zM12 17.5c-1.5 1.2 1.5 2.3 0 3.5s1 1.5 0 2',
  yok: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM15.5 8.5l-2 5-5 2 2-5z',
};

/** Kanvas 3f A · B (1200×630 kart) ölçüleri. */
export const OG_OLCU = { genislik: 1200, yukseklik: 630, kenar: 38, daire: 121, daireKose: 60, ikon: 71, logoGenislik: 121, logoYukseklik: 72 };

/** AmacKapagi `TEPE` (358×230 görünüm kutusu). */
const TEPE = 'M0 230 L0 138 L70 87 L140 143 L220 69 L300 127 L358 97 L358 230 Z';

/** Bir amaç tonunun 1200×630 SVG'si (kanvas 3f'deki kartın aynısı, tek SVG'de). */
export function amacOgSvg(ton) {
  const r = AMAC_OG_TONLARI[ton];
  const yol = AMAC_OG_IKONLARI[ton];
  if (!r || !yol) throw new Error('bilinmeyen amaç tonu: ' + ton);
  const o = OG_OLCU;
  const daireX = o.kenar;
  const daireY = o.yukseklik - o.kenar - o.daire;
  const ikonX = daireX + (o.daire - o.ikon) / 2;
  const ikonY = daireY + (o.daire - o.ikon) / 2;
  const logoX = o.genislik - o.kenar - o.logoGenislik;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${o.genislik}" height="${o.yukseklik}" viewBox="0 0 ${o.genislik} ${o.yukseklik}">` +
    `<svg width="${o.genislik}" height="${o.yukseklik}" viewBox="0 0 358 230" preserveAspectRatio="none">` +
    `<rect width="358" height="230" fill="${r.zemin}"/><path d="${TEPE}" fill="${r.tepe}" opacity="0.85"/></svg>` +
    `<rect x="${daireX}" y="${daireY}" width="${o.daire}" height="${o.daire}" rx="${o.daireKose}" ry="${o.daireKose}" fill="${r.daire}"/>` +
    `<svg x="${ikonX}" y="${ikonY}" width="${o.ikon}" height="${o.ikon}" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="${yol}"/></svg>` +
    // Logo işareti (src/components/ui/Logo.tsx; kanvas 3f'deki gibi kesik çizgili).
    `<svg x="${logoX}" y="${o.kenar}" width="${o.logoGenislik}" height="${o.logoYukseklik}" viewBox="0 0 80 48">` +
    `<circle cx="24" cy="14" r="7" fill="#FF7A1A"/><circle cx="56" cy="14" r="7" fill="#152A6B"/>` +
    `<path d="M20 30 Q40 48 60 30" stroke="#FF7A1A" stroke-width="7" fill="none" stroke-dasharray="7 4.5"/></svg>` +
    `</svg>`
  );
}

/** Web'deki yol: /og/amac-<ton>.png (dosya adı da bu). */
export function amacOgDosyasi(ton) {
  return 'amac-' + ton + '.png';
}

async function uret(cikti) {
  const { chromium } = await import('@playwright/test');
  mkdirSync(cikti, { recursive: true });
  const tarayici = await chromium.launch();
  try {
    const sayfa = await tarayici.newPage({ viewport: { width: OG_OLCU.genislik, height: OG_OLCU.yukseklik }, deviceScaleFactor: 1 });
    for (const ton of Object.keys(AMAC_OG_TONLARI)) {
      await sayfa.setContent(`<!doctype html><html><head><style>html,body{margin:0;padding:0}svg{display:block}</style></head><body>${amacOgSvg(ton)}</body></html>`);
      const dosya = path.join(cikti, amacOgDosyasi(ton));
      await sayfa.screenshot({ path: dosya, clip: { x: 0, y: 0, width: OG_OLCU.genislik, height: OG_OLCU.yukseklik } });
      console.log(dosya);
    }
  } finally {
    await tarayici.close();
  }
}

// `import.meta` yok: Jest de içe aktarır (eşlik testi). Komut satırından çalışınca çıktı betiğin yanındaki ../assets/og/.
if (process.argv[1] && path.basename(process.argv[1]) === 'og-amac-gorselleri.mjs') {
  uret(process.argv[2] || path.join(path.dirname(path.resolve(process.argv[1])), '..', 'assets', 'og')).catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
