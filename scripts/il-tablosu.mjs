// #777 KK1.4: il ve ilçe → il tablosu. Kaynak yalnız kendi içeriğimiz: icerik/iller/*.json (`il`, `slug`, önerilerin `ilce`
// alanı). Google'a istek yok. Çıktı: src/features/icerik/ilTablosu.ts (repoda; elle düzenlenmez).
// Çalıştırma: npm run icerik:il-tablosu   ·   Denetim (CI): node scripts/il-tablosu.mjs --denetle (dosya güncel değilse 1 ile çıkar)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const kok = join(dirname(fileURLToPath(import.meta.url)), '..');
export const CIKTI = join(kok, 'src/features/icerik/ilTablosu.ts');
const ILLER_KLASORU = join(kok, 'icerik/iller');

const TR = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' };

/** Uygulamanın `slugUret`'i ile aynı kural (src/features/yonetim/gezi.ts; 80 karakter kesmesi ve "gezi" yedeği hariç). */
export function anahtar(ad) {
  return ad
    .toLocaleLowerCase('tr-TR')
    .replace(/[çğıöşü]/g, (h) => TR[h])
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * İlçe olmayan ama seyahat adı olarak sık kurulan beldeler (il listelerinde `ilce` olarak geçmez). Her biri listede var olan bir
 * ilçeye bağlanır; ilçe o ilin listesinde yoksa betik hata verir.
 */
export const BELDELER = [
  { ad: 'Göreme', il: 'nevsehir', ilce: 'Merkez' },
  { ad: 'Uçhisar', il: 'nevsehir', ilce: 'Merkez' },
  { ad: 'Uzungöl', il: 'trabzon', ilce: 'Çaykara' },
  { ad: 'Ayder', il: 'rize', ilce: 'Çamlıhemşin' },
  { ad: 'Ölüdeniz', il: 'mugla', ilce: 'Fethiye' },
  { ad: 'Dalyan', il: 'mugla', ilce: 'Ortaca' },
  { ad: 'Akyaka', il: 'mugla', ilce: 'Ula' },
];

/** İl dosyaları → { iller: slug → ad, ilceler: anahtar → { il, ilce }, belirsiz: birden çok ilde geçen ilçe adları }. */
export function tabloUret(dosyalar) {
  const iller = {};
  const ilIlceleri = {};
  const adaGore = new Map();
  for (const { il, slug, oneriler } of dosyalar) {
    if (!il || !slug) throw new Error(`il ya da slug eksik: ${JSON.stringify({ il, slug })}`);
    if (anahtar(il) !== slug) throw new Error(`${il}: slug ${slug}, beklenen ${anahtar(il)}`);
    iller[slug] = il;
    ilIlceleri[slug] = new Set();
    for (const { ilce } of oneriler ?? []) {
      const ad = (ilce ?? '').trim();
      if (!ad) continue;
      ilIlceleri[slug].add(ad);
      const k = anahtar(ad);
      if (!adaGore.has(k)) adaGore.set(k, new Map());
      adaGore.get(k).set(slug, ad);
    }
  }
  const ilceler = {};
  const belirsiz = [];
  for (const [k, iller_] of adaGore) {
    // "Merkez" her ilde var; birden çok ilde geçen ad (Gölbaşı, Edremit…) hangi il olduğunu söylemez: tabloya girmez.
    if (k === 'merkez' || iller_.size > 1) {
      belirsiz.push(k);
      continue;
    }
    const [[il, ilce]] = [...iller_];
    ilceler[k] = { il, ilce };
  }
  for (const b of BELDELER) {
    if (!ilIlceleri[b.il]?.has(b.ilce)) throw new Error(`belde ${b.ad}: ${b.il} listesinde "${b.ilce}" ilçesi yok`);
    const k = anahtar(b.ad);
    if (ilceler[k] || belirsiz.includes(k)) throw new Error(`belde ${b.ad} zaten ilçe adı`);
    ilceler[k] = { il: b.il, ilce: b.ilce };
  }
  return { iller, ilceler, belirsiz: belirsiz.sort() };
}

const sirali = (o) => Object.keys(o).sort();

export function dosyaMetni({ iller, ilceler }) {
  const s = (v) => JSON.stringify(v).replace(/"/g, "'");
  return [
    '// ÜRETİLMİŞ DOSYA — elle düzenleme. Kaynak: icerik/iller/*.json (`il`, `slug`, `ilce`) ve scripts/il-tablosu.mjs `BELDELER`.',
    '// Yeniden üret: npm run icerik:il-tablosu (CI `node --test scripts/*.test.mjs` güncelliği denetler). #777 KK1.',
    '',
    '/** İl slug\'ı → il adı (81 il). */',
    'export const ILLER: Readonly<Record<string, string>> = {',
    ...sirali(iller).map((k) => `  ${s(k)}: ${s(iller[k])},`),
    '};',
    '',
    '/** İlçe (ya da belde) adının anahtarı (`slugUret`) → il slug\'ı ve il listesindeki `ilce` adı. Belirsiz adlar ve "Merkez" yok. */',
    'export const ILCE_ILI: Readonly<Record<string, { il: string; ilce: string }>> = {',
    ...sirali(ilceler).map((k) => `  ${s(k)}: { il: ${s(ilceler[k].il)}, ilce: ${s(ilceler[k].ilce)} },`),
    '};',
    '',
  ].join('\n');
}

export function ilDosyalari() {
  return readdirSync(ILLER_KLASORU)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(ILLER_KLASORU, f), 'utf8')));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const tablo = tabloUret(ilDosyalari());
  const metin = dosyaMetni(tablo);
  if (process.argv.includes('--denetle')) {
    if (readFileSync(CIKTI, 'utf8') !== metin) {
      console.error('src/features/icerik/ilTablosu.ts güncel değil: npm run icerik:il-tablosu');
      process.exit(1);
    }
    console.log('il tablosu güncel');
  } else {
    writeFileSync(CIKTI, metin);
    console.log(`${Object.keys(tablo.iller).length} il, ${Object.keys(tablo.ilceler).length} ilçe/belde; belirsiz: ${tablo.belirsiz.join(', ')}`);
  }
}
