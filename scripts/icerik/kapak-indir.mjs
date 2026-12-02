// #882 KK2 · adım (a): kapak önerilerini indirir. icerik.yml'de SECRET'SIZ adımda çalışır (Supabase'e ve Google'a gitmez):
// plan dosyasındaki önerilerin biçimi ve Commons lisansı denetlenir, dosyalar yalnız Commons (upload/thumb.wikimedia.org) ve
// images.pexels.com'dan (≤ 5 MB, yönlendirme yok) `KAPAK_DIZIN/ham/`a yazılır. Adım (b) `gorsel-isle.cjs` WebP'ye çevirir,
// adım (c) hat.mjs secret'la kovaya koyar. Loga yalnız slug, sıra, kaynak ve sayı yazılır.
// Ortam: ISLEM (yukle | kapak-oneri), DOSYA, KAPAK_DIZIN.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { commonsBilgisi } from './kapak.mjs';
import { dosyaAdi, kapakOnerileriDenetle, onerileriHazirla, oneriIndir } from './kapakOneri.mjs';

const kacis = (x) => String(x).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const duyuru = (tur, baslik, satirlar) => satirlar.length && console.log(`::${tur} title=${baslik}::${kacis(satirlar.join('\n'))}`);

const dosya = (process.env.DOSYA ?? '').trim();
const dizin = process.env.KAPAK_DIZIN ?? '';
if (!/^icerik\/(geziler|kapaklar)\/[a-z0-9-]{2,80}\.json$/.test(dosya) || !dizin) {
  duyuru('error', 'Kapak önerisi indirme', ['DOSYA (icerik/geziler|kapaklar/<slug>.json) ve KAPAK_DIZIN gerekli']);
  process.exit(1);
}
await mkdir(path.join(dizin, 'ham'), { recursive: true });
const plan = JSON.parse(await readFile(dosya, 'utf8'));
const bicim = kapakOnerileriDenetle(plan);
if (bicim.length) {
  duyuru('error', `Kapak önerisi HATA (${bicim.length})`, bicim);
  process.exit(1);
}
const { istekler, hatalar } = await onerileriHazirla(plan, { commonsBilgisiFn: commonsBilgisi });
if (hatalar.length) {
  duyuru('error', `Kapak önerisi sorunu (${hatalar.length})`, hatalar);
  process.exit(1);
}
const inen = [];
const sorun = [];
for (const o of istekler) {
  try {
    await writeFile(path.join(dizin, 'ham', `${dosyaAdi(o.yol)}.bin`), await oneriIndir(o.indir));
    inen.push(dosyaAdi(o.yol));
  } catch (e) {
    sorun.push(`${o.hedef} ${o.slug} öneri ${o.sira} (${o.kaynak}): ${e.message}`);
  }
}
duyuru(sorun.length ? 'warning' : 'notice', 'Kapak önerisi indirme', [`${inen.length}/${istekler.length} öneri indirildi`, ...sorun]);
