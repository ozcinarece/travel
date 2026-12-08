// #837 (#644 Ece kararı C): `supabase/ertelenen/*.sql` otomatik migration akışından çıkarılmış VERİ SİLEN adımlardır
// (Google 30 gün temizliği: ilk boşaltmalar ve gece işine bağlama). `supabase-migrate` bu klasörü okumaz. Mağaza yayınından
// önce, Ece onayıyla, `supabase-ertelenen` iş akışından (workflow_dispatch, yalnız main) çalıştırılır.
//
// - Kuru (varsayılan): hiçbir şey yazmaz. Bekleyen ertelenen dosyaları, bekçinin (`scripts/veri-silen.mjs`, kural aynı) sonucunu
//   ve kuru sayımları (`KURU`, yalnız sayı döner) yazar.
// - Uygula (`ERTELENEN_UYGULA=1`): `ERTELENEN_ONAY` tam olarak `ONAY_METNI` olmalı (bekçi veri silen dosya buldu: Ece onayı).
//   Önce `supabase/migrations`'ın tamamı canlıda olmalı (ertelenen dosyalar o şemaya dayanır). Her dosya tek istekte (tek işlem)
//   uygulanır ve `supabase_migrations.ertelenen`'e yazılır: yeniden çalıştırmak güvenlidir, uygulanmış dosya atlanır.
//   Ardından kuru sayımlar yeniden çalışır (boşalacak/süresi geçen 0 olmalı).
// Gerekli ortam: SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_REF. Loga yalnız dosya adı, sayı ve maskeli hata yazılır.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hataMaskele } from './hata-maskele.mjs';
import { bekciSonuclari } from './veri-silen.mjs';

export const ONAY_METNI = 'ECE-ONAYLADI-644';

/** Kuru sayımlar (yalnız `select`, yalnız sayı döner). Sıra ertelenen dosyalarınkiyle aynı. */
export const KURU = [
  'scripts/changes-koordinat-kuru.sql',
  'scripts/icerik-koordinat-kuru.sql',
  'scripts/bilinen-kuru.sql',
  'scripts/bilinen-suresi-gecen-kuru.sql',
  'scripts/changes-uye-adi-kuru.sql',
  'scripts/yol-mesafesi-kuru.sql',
  'scripts/rota-yolu-kuru.sql',
];

const surum = (dosya) => dosya.split('_')[0];

/**
 * Ne yapılacağını söyler (veritabanına dokunmaz). `migrationlar` / `ertelenenler`: sıralı `[{ ad, sql }]`;
 * `uygulanmisSurumler`: canlıdaki `schema_migrations.version`; `uygulanmisErtelenen`: `supabase_migrations.ertelenen.dosya`.
 * Döner: `{ bekleyen, riskli, eksikMigration, hata }`; `hata` varsa uygulanmaz.
 */
export function planla({ migrationlar, ertelenenler, uygulanmisSurumler, uygulanmisErtelenen, uygula, onay }) {
  const eksikMigration = migrationlar.filter((m) => !uygulanmisSurumler.has(surum(m.ad))).map((m) => m.ad);
  const bekleyen = ertelenenler.filter((e) => !uygulanmisErtelenen.has(e.ad)).map((e) => e.ad);
  // Bekçi kuralı migrate ile aynı: her dosya kendisinden önceki bütün dosyaların fonksiyon haritasıyla değerlendirilir.
  // Ertelenenler bütün migration'lardan sonra çalışır.
  const sonuc = bekciSonuclari([...migrationlar, ...ertelenenler.map((e) => ({ ad: `ertelenen/${e.ad}`, sql: e.sql }))]);
  const riskli = bekleyen.filter((ad) => sonuc.get(`ertelenen/${ad}`));
  let hata = null;
  if (uygula) {
    if (eksikMigration.length > 0) {
      hata = `önce supabase-migrate yeşil bitmeli; canlıda olmayan migration: ${eksikMigration.join(', ')}`;
    } else if (riskli.length > 0 && onay !== ONAY_METNI) {
      hata = `veri silen ertelenen adım: Ece onayı gerekli, onay alanına ${ONAY_METNI} yazın (${riskli.join(', ')})`;
    }
  }
  return { bekleyen, riskli, eksikMigration, hata };
}

async function sqlDosyalari(klasor) {
  const adlar = (await readdir(klasor)).filter((d) => d.endsWith('.sql')).sort();
  return Promise.all(adlar.map(async (ad) => ({ ad, sql: await readFile(path.join(klasor, ad), 'utf8') })));
}

async function calistir() {
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  const ref = process.env.SUPABASE_PROJECT_REF;
  if (!token || !ref) {
    console.error('SUPABASE_ACCESS_TOKEN ve SUPABASE_PROJECT_REF gerekli');
    process.exit(1);
  }
  const uygula = process.env.ERTELENEN_UYGULA === '1';

  async function sorgu(sql) {
    const cevap = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ query: sql }),
    });
    const metin = await cevap.text();
    if (!cevap.ok) throw new Error(`HTTP ${cevap.status}: ${hataMaskele(metin).slice(0, 1000)}`);
    try {
      return JSON.parse(metin);
    } catch {
      return metin;
    }
  }

  async function kuruSayim(baslik) {
    console.log(`kuru sayım (${baslik}):`);
    for (const dosya of KURU) {
      try {
        console.log(`  ${path.basename(dosya)}: ${JSON.stringify(await sorgu(await readFile(dosya, 'utf8')))}`);
      } catch (e) {
        console.log(`  ${path.basename(dosya)}: HATA ${e.message}`);
      }
    }
  }

  const migrationlar = await sqlDosyalari(path.resolve('supabase/migrations'));
  const ertelenenler = await sqlDosyalari(path.resolve('supabase/ertelenen'));
  const uygulanmisSurumler = new Set(
    (await sorgu('select version from supabase_migrations.schema_migrations')).map((s) => s.version),
  );
  const [{ var: takipVar }] = await sorgu(
    "select to_regclass('supabase_migrations.ertelenen') is not null as var",
  );
  const uygulanmisErtelenen = new Set(
    takipVar ? (await sorgu('select dosya from supabase_migrations.ertelenen')).map((s) => s.dosya) : [],
  );

  const plan = planla({
    migrationlar,
    ertelenenler,
    uygulanmisSurumler,
    uygulanmisErtelenen,
    uygula,
    onay: process.env.ERTELENEN_ONAY ?? '',
  });
  console.log(`bekleyen ertelenen: ${plan.bekleyen.length ? plan.bekleyen.join(', ') : 'yok'}`);
  console.log(`bekçi (veri silen, Ece onayı ister): ${plan.riskli.length ? plan.riskli.join(', ') : 'yok'}`);
  if (plan.eksikMigration.length > 0) console.log(`canlıda olmayan migration: ${plan.eksikMigration.join(', ')}`);
  if (plan.bekleyen.length > 0) await kuruSayim('önce');
  if (!uygula) {
    console.log('kuru çalıştırma: hiçbir şey yazılmadı');
    return;
  }
  if (plan.hata) {
    console.error(`::error::${plan.hata}`);
    process.exit(1);
  }

  await sorgu(`
    create table if not exists supabase_migrations.ertelenen (
      dosya text primary key,
      uygulandi timestamptz not null default now()
    );
  `);
  for (const { ad, sql } of ertelenenler) {
    if (!plan.bekleyen.includes(ad)) {
      console.log(`atlandı (uygulanmış): ${ad}`);
      continue;
    }
    console.log(`uygulanıyor: ${ad}`);
    try {
      // Tek istek = tek işlem: dosya ve takip kaydı ya birlikte uygulanır ya da hiçbiri.
      await sorgu(`${sql}\n;\ninsert into supabase_migrations.ertelenen (dosya) values ('${ad.replace(/'/g, "''")}');`);
    } catch (e) {
      console.error(`HATA ${ad}: ${e.message}`);
      process.exit(1);
    }
  }
  console.log(`${plan.bekleyen.length} ertelenen adım uygulandı`);
  if (plan.bekleyen.length > 0) await kuruSayim('sonra');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await calistir();
