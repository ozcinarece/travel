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
];

/**
 * Türkiye'nin resmî ilçe listesinde (İçişleri, 973 ilçe) birden çok ilde geçen ilçe adları. İl listelerimizde yalnız birinde
 * geçse bile adın hangi il olduğu belli değildir (ör. Ereğli: Konya ve Zonguldak): tabloya girmez, eşleşme null (Google yedeği).
 * "Akyaka" Kars'ın ilçesi ve Muğla'da belde; "Ortahisar" Trabzon'un ilçesi ve Kapadokya'da (Ürgüp) belde: onlar da belirsiz.
 */
export const RESMI_BELIRSIZ = [
  'Aksu', // Antalya, Isparta
  'Akyaka', // Kars (ilçe), Muğla/Ula (belde)
  'Altınyayla', // Burdur, Sivas
  'Ayvacık', // Çanakkale, Samsun
  'Aydıncık', // Mersin, Yozgat
  'Bayat', // Afyonkarahisar, Çorum
  'Bozkurt', // Denizli, Kastamonu
  'Edremit', // Balıkesir, Van
  'Ereğli', // Konya, Zonguldak
  'Gölbaşı', // Adıyaman, Ankara
  'Gönen', // Balıkesir, Isparta
  'Kale', // Denizli, Malatya
  'Kemer', // Antalya, Burdur
  'Köprübaşı', // Manisa, Trabzon
  'Ortaköy', // Aksaray, Çorum
  'Ortahisar', // Trabzon (ilçe), Nevşehir/Ürgüp (belde) — #787 KK4
  'Pazar', // Rize, Tokat
  'Pınarbaşı', // Kastamonu, Kayseri
  'Saray', // Tekirdağ, Van
  'Ulubey', // Ordu, Uşak
  'Yenice', // Çanakkale, Karabük
  'Yenipazar', // Aydın, Bilecik
  'Yenişehir', // Bursa, Diyarbakır, Mersin
  'Yeşilyurt', // Malatya, Tokat
];

/**
 * #777 KK1.4: rehber bölge adları (il olmayan rehber şehirleri) şehir adı yolunda da ile çözülür; rehber listesi
 * yüklenmemişken "Kapadokya" seyahati de Nevşehir'i bulur. Uygulamadaki `REHBER_ILI` ile aynı olduğu testte denetlenir.
 */
export const BOLGELER = [
  { ad: 'Kapadokya', il: 'nevsehir', ilceler: ['Merkez', 'Ürgüp', 'Avanos', 'Derinkuyu', 'Gülşehir'] },
  { ad: 'Safranbolu', il: 'karabuk', ilceler: ['Safranbolu'] },
  { ad: 'Amasra', il: 'bartin', ilceler: ['Amasra'] },
  { ad: 'Sapanca', il: 'sakarya', ilceler: ['Sapanca'] },
];

/**
 * İl dosyaları → { iller: slug → ad, ilceler: anahtar → { il, ilceler }, belirsiz }. Belirsiz: "Merkez", listelerimizde birden
 * çok ilde geçen ve resmî listede birden çok ilde geçen (`RESMI_BELIRSIZ`) adlar.
 */
export function tabloUret(dosyalar, { beldeler = BELDELER, bolgeler = BOLGELER } = {}) {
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
  const ilBaglamli = {};
  const resmi = new Set(RESMI_BELIRSIZ.map(anahtar));
  const belirsiz = new Set(resmi);
  belirsiz.add('merkez');
  for (const [k, iller_] of adaGore) {
    // "Merkez" her ilde var; birden çok ilde geçen ad (Gölbaşı, Ereğli…) hangi il olduğunu söylemez: tabloya girmez.
    if (belirsiz.has(k) || iller_.size > 1) {
      belirsiz.add(k);
      // #787: il de yazılmışsa ("Kemer, Antalya") ad o ilde çözülür; "Merkez" her ilde ilçe değil, tutulmaz.
      if (k !== 'merkez') ilBaglamli[k] = Object.fromEntries(iller_);
      continue;
    }
    const [[il, ilce]] = [...iller_];
    ilceler[k] = { il, ilceler: [ilce] };
  }
  const ekle = (ad, il, ilceListesi, tur) => {
    for (const ilce of ilceListesi) if (!ilIlceleri[il]?.has(ilce)) throw new Error(`${tur} ${ad}: ${il} listesinde "${ilce}" ilçesi yok`);
    const k = anahtar(ad);
    if (belirsiz.has(k)) throw new Error(`${tur} ${ad} belirsiz bir ad`);
    if (ilceler[k] && ilceler[k].il !== il) throw new Error(`${tur} ${ad} başka ilin ilçesi (${ilceler[k].il})`);
    ilceler[k] = { il, ilceler: [...ilceListesi] };
  };
  for (const b of beldeler) {
    if (ilceler[anahtar(b.ad)]) throw new Error(`belde ${b.ad} zaten ilçe adı`);
    ekle(b.ad, b.il, [b.ilce], 'belde');
  }
  // Bölge adı aynı adlı ilçeyle (Safranbolu, Amasra, Sapanca) çakışabilir: aynı ilde olmalı; bölgenin ilçe kümesi geçerli.
  for (const b of bolgeler) ekle(b.ad, b.il, b.ilceler, 'bölge');
  return { iller, ilceler, ilBaglamli, belirsiz: [...belirsiz].sort() };
}

const sirali = (o) => Object.keys(o).sort();

export function dosyaMetni({ iller, ilceler, ilBaglamli = {} }) {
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
    '/**',
    ' * İlçe, belde ya da rehber bölgesi adının anahtarı (`slugUret`) → il slug\'ı ve il listesindeki `ilce` adları (KK2\'de önce',
    ' * gelir). Belirsiz adlar (birden çok ilde geçen ilçeler) ve "Merkez" yok.',
    ' */',
    'export const ILCE_ILI: Readonly<Record<string, { il: string; ilceler: readonly string[] }>> = {',
    ...sirali(ilceler).map((k) => `  ${s(k)}: { il: ${s(ilceler[k].il)}, ilceler: ${s(ilceler[k].ilceler).replace(/,/g, ', ')} },`),
    '};',
    '',
    '/**',
    ' * #787: belirsiz ilçe adının anahtarı → il slug\'ı → o ilin listesindeki `ilce` adı. Yalnız il de bilinirken kullanılır',
    ' * ("Kemer, Antalya"); tek başına bu adlar eşleşmez (Google yedeği).',
    ' */',
    'export const IL_BAGLAMLI_ILCE: Readonly<Record<string, Readonly<Record<string, string>>>> = {',
    ...sirali(ilBaglamli).map((k) => `  ${s(k)}: { ${sirali(ilBaglamli[k]).map((il) => `${s(il)}: ${s(ilBaglamli[k][il])}`).join(', ')} },`),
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
