// #656 KK1: migration sürümleri benzersiz olmalı. Canlıda `scripts/supabase-migrate.mjs` sürümü dosya adının `_`'dan
// önceki önekinden alır ve `supabase_migrations.schema_migrations.version` birincil anahtardır; aynı önekli ikinci dosya
// ya iş akışını düşürür ya da "uygulanmış" sanılıp sessizce atlanır. `supabase/tests/run.sh` dosyaları sürüm tablosu
// olmadan uyguladığı için bunu yakalamaz; bu bekçi CI'ın `veritabani` işinde ondan önce çalışır.
// Kullanım: node scripts/migration-surum.mjs [klasör]   (varsayılan supabase/migrations)
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Aynı sürüm önekini paylaşan dosyalar: [[sürüm, [dosya, dosya, …]], …]. Yalnız `.sql` dosyalarına bakar. */
export function cakisanSurumler(dosyalar) {
  const gruplar = new Map();
  for (const dosya of [...dosyalar].filter((d) => d.endsWith('.sql')).sort()) {
    const surum = dosya.split('_')[0];
    gruplar.set(surum, [...(gruplar.get(surum) ?? []), dosya]);
  }
  return [...gruplar].filter(([, liste]) => liste.length > 1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const kok = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const klasor = path.resolve(process.argv[2] ?? path.join(kok, 'supabase', 'migrations'));
  const dosyalar = await readdir(klasor);
  const cakisan = cakisanSurumler(dosyalar);
  for (const [surum, liste] of cakisan) {
    console.error(`::error::migration sürümü ${surum} benzersiz değil: ${liste.join(', ')}`);
  }
  if (cakisan.length > 0) {
    console.error('Birini yeni ve sonraki bir zaman damgasıyla yeniden adlandırın (schema_migrations.version birincil anahtar).');
    process.exit(1);
  }
  console.log(`${dosyalar.filter((d) => d.endsWith('.sql')).length} migration, sürümler benzersiz`);
}
