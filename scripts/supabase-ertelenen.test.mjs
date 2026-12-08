// node --test scripts/supabase-ertelenen.test.mjs (CI `uygulama` işinde çalışır). Veritabanına bağlanmaz: yalnız `planla`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access, readdir, readFile } from 'node:fs/promises';
import { KURU, ONAY_METNI, planla } from './supabase-ertelenen.mjs';

const kok = new URL('../', import.meta.url);

async function oku(yol) {
  const klasor = new URL(yol, kok);
  const adlar = (await readdir(klasor)).filter((a) => a.endsWith('.sql')).sort();
  return Promise.all(adlar.map(async (ad) => ({ ad, sql: await readFile(new URL(ad, klasor), 'utf8') })));
}

const migrationlar = await oku('supabase/migrations/');
const ertelenenler = await oku('supabase/ertelenen/');
const hepsiCanlida = new Set(migrationlar.map((m) => m.ad.split('_')[0]));
const temel = { migrationlar, ertelenenler, uygulanmisSurumler: hepsiCanlida, uygulanmisErtelenen: new Set() };

test('#837 KK2: ertelenen yedi dosyanın hepsi bekçide veri silen sayılır', () => {
  const plan = planla({ ...temel, uygula: false, onay: '' });
  assert.equal(plan.bekleyen.length, 7);
  assert.deepEqual(plan.riskli, plan.bekleyen);
  assert.equal(plan.hata, null, 'kuru çalıştırma onay istemez');
});

test('#837 KK2: onaysız uygulama durur', () => {
  for (const onay of ['', 'evet', ` ${ONAY_METNI}`, ONAY_METNI.toLowerCase()]) {
    const plan = planla({ ...temel, uygula: true, onay });
    assert.match(plan.hata ?? '', /Ece onayı gerekli/, JSON.stringify(onay));
  }
  assert.equal(planla({ ...temel, uygula: true, onay: ONAY_METNI }).hata, null);
});

test('#837: canlıda olmayan migration varken onayla da uygulanmaz', () => {
  const eksik = new Set(hepsiCanlida);
  eksik.delete('20270101000000');
  const plan = planla({ ...temel, uygulanmisSurumler: eksik, uygula: true, onay: ONAY_METNI });
  assert.match(plan.hata ?? '', /önce supabase-migrate/);
  assert.deepEqual(plan.eksikMigration, ['20270101000000_canta.sql']);
});

test('#837: uygulanmış ertelenen dosya bekleyen sayılmaz; hepsi uygulanmışsa onay gerekmez', () => {
  const ilk = ertelenenler[0].ad;
  const plan = planla({ ...temel, uygulanmisErtelenen: new Set([ilk]), uygula: false, onay: '' });
  assert.ok(!plan.bekleyen.includes(ilk));
  assert.equal(plan.bekleyen.length, ertelenenler.length - 1);
  const bitti = planla({
    ...temel,
    uygulanmisErtelenen: new Set(ertelenenler.map((e) => e.ad)),
    uygula: true,
    onay: '',
  });
  assert.deepEqual(bitti.bekleyen, []);
  assert.equal(bitti.hata, null);
});

test('#837: kuru sayım dosyaları var ve yalnız okur', async () => {
  for (const dosya of KURU) {
    await access(new URL(dosya, kok));
    const sql = (await readFile(new URL(dosya, kok), 'utf8')).replace(/--.*$/gm, '').toLowerCase();
    assert.doesNotMatch(sql, /\b(insert|update|delete|truncate|drop|alter|create|merge|grant|revoke)\b/, dosya);
  }
});

// #837 öz-inceleme: ertelenen dosyalar fonksiyonları tam gövdeyle yeniden yazar ve bütün migration'lardan sonra
// çalışır. Daha yeni bir migration aynı fonksiyonu yeniden tanımlarsa ertelenen onu sessizce geri alır.
test('#837: ertelenenin tanımladığı fonksiyonu daha yeni bir migration yeniden tanımlamaz', () => {
  const tanimlar = (sql) =>
    new Set(
      [...sql.toLowerCase().matchAll(/\bcreate\s+(?:or\s+replace\s+)?(?:function|procedure)\s+(?:public\.)?"?(\w+)"?\s*\(/g)].map(
        (e) => e[1],
      ),
    );
  const ihlaller = [];
  for (const e of ertelenenler) {
    const surum = e.ad.split('_')[0];
    const adlar = tanimlar(e.sql);
    for (const m of migrationlar) {
      if (m.ad.split('_')[0] <= surum) continue;
      for (const ad of tanimlar(m.sql)) if (adlar.has(ad)) ihlaller.push(`${m.ad} → ${ad} (${e.ad})`);
    }
  }
  assert.deepEqual(ihlaller, [], 'ertelenen dosyadaki tanımı da güncelleyin');
});
