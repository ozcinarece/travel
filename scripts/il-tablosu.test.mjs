// node --test scripts/il-tablosu.test.mjs (CI `uygulama` işinde): #777 KK1.4 il/ilçe tablosu kuralları ve repodaki dosyanın güncelliği.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { anahtar, BELDELER, BOLGELER, CIKTI, dosyaMetni, ilDosyalari, RESMI_BELIRSIZ, tabloUret } from './il-tablosu.mjs';

test('anahtar: Türkçe harf ve büyük harf (İ, Ğ) slug kuralıyla', () => {
  assert.equal(anahtar('Muğla'), 'mugla');
  assert.equal(anahtar('MUĞLA'), 'mugla');
  assert.equal(anahtar('İZMİR'), 'izmir');
  assert.equal(anahtar('Iğdır'), 'igdir');
  assert.equal(anahtar('Şanlıurfa'), 'sanliurfa');
  assert.equal(anahtar(' Göreme '), 'goreme');
});

test('birden çok ilde geçen ilçe ve "Merkez" tabloya girmez', () => {
  const t = tabloUret([
    { il: 'Rize', slug: 'rize', oneriler: [{ ilce: 'Pazar' }, { ilce: 'Merkez' }, { ilce: 'Çamlıhemşin' }] },
    { il: 'Tokat', slug: 'tokat', oneriler: [{ ilce: 'Pazar' }, { ilce: 'Merkez' }] },
    { il: 'Nevşehir', slug: 'nevsehir', oneriler: [{ ilce: 'Merkez' }] },
    { il: 'Trabzon', slug: 'trabzon', oneriler: [{ ilce: 'Çaykara' }] },
    { il: 'Muğla', slug: 'mugla', oneriler: [{ ilce: 'Fethiye' }, { ilce: 'Ortaca' }] },
  ], { bolgeler: [] });
  assert.deepEqual(t.ilceler.camlihemsin, { il: 'rize', ilceler: ['Çamlıhemşin'] });
  assert.equal(t.ilceler.pazar, undefined);
  assert.equal(t.ilceler.merkez, undefined);
  assert.ok(t.belirsiz.includes('merkez') && t.belirsiz.includes('pazar'));
  assert.deepEqual(t.ilceler.goreme, { il: 'nevsehir', ilceler: ['Merkez'] });
});

test('resmî listede birden çok ilde geçen ad, listelerimizde tek ilde olsa da belirsiz (Ereğli, Kemer)', () => {
  const t = tabloUret([
    { il: 'Zonguldak', slug: 'zonguldak', oneriler: [{ ilce: 'Ereğli' }] },
    { il: 'Antalya', slug: 'antalya', oneriler: [{ ilce: 'Kemer' }, { ilce: 'Kaş' }] },
  ], { beldeler: [], bolgeler: [] });
  assert.equal(t.ilceler.eregli, undefined);
  assert.equal(t.ilceler.kemer, undefined);
  assert.ok(t.belirsiz.includes('eregli') && t.belirsiz.includes('kemer'));
  assert.deepEqual(t.ilceler.kas, { il: 'antalya', ilceler: ['Kaş'] });
  assert.ok(RESMI_BELIRSIZ.length >= 20);
});

test('bölge adları (Kapadokya…) tabloda, ilçe kümesiyle', () => {
  const t = tabloUret(ilDosyalari());
  for (const b of BOLGELER) assert.deepEqual(t.ilceler[anahtar(b.ad)], { il: b.il, ilceler: b.ilceler });
  for (const ad of ['eregli', 'kemer', 'yenisehir', 'akyaka']) assert.equal(t.ilceler[ad], undefined);
});

test('81 il; repodaki src/features/icerik/ilTablosu.ts güncel', () => {
  const t = tabloUret(ilDosyalari());
  assert.equal(Object.keys(t.iller).length, 81);
  assert.equal(readFileSync(CIKTI, 'utf8'), dosyaMetni(t), 'güncel değil: npm run icerik:il-tablosu');
});

// #602 KK8: profil haritası (SQL `il_etiketten`) aynı bölge, belde ve belirsiz ad listesini kullanır. #1137: canlıdaki tanım,
// `il_etiketten`'i tanımlayan en son migration'dır.
test('SQL il_etiketten: bölge, belde ve belirsiz adlar bu dosyayla aynı', () => {
  const klasor = new URL('../supabase/migrations/', import.meta.url);
  const tanim = /create (or replace )?function public\.il_etiketten/i;
  const dosyalar = readdirSync(klasor)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => ({ ad: f, metin: readFileSync(new URL(f, klasor), 'utf8') }));
  // #1147 KK3: yeniden adlandırılan ya da düşürülen tanımı bu test izleyemez (en son `create` artık canlıdaki tanım değildir).
  // drop function/routine (çok adlı ve tırnaklı yazım dahil) ya da alter … rename; owner/set gibi zararsız alter sayılmaz.
  const degistiren =
    /\bdrop\s+(function|routine)\b[^;]*\bil_etiketten\b|\balter\s+(function|routine)\s+[^;]*\bil_etiketten\b[^;]*\brename\b/i;
  const yorumsuz = (m) => m.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
  const yasak = dosyalar.filter((d) => degistiren.test(yorumsuz(d.metin))).map((d) => d.ad);
  assert.deepEqual(
    yasak,
    [],
    `il_etiketten'i alter/drop eden migration var (${yasak.join(', ')}); bu test yalnız create … function tanımını izler, ` +
      'adı ya da imzayı değiştirmek yerine create or replace kullanın ya da testi yeni tanıma göre güncelleyin',
  );
  const sql = dosyalar
    .map((d) => d.metin)
    .filter((m) => tanim.test(m))
    .at(-1);
  assert.ok(sql, 'il_etiketten tanımı bulunamadı');
  const govde = sql.slice(sql.search(tanim), sql.indexOf('revoke all on function public.il_etiketten'));
  const sabit = [...govde.slice(govde.indexOf('sabit (k, il_slug)'), govde.indexOf('belirsiz (k)')).matchAll(/\('([a-z]+)', '([a-z]+)'\)/g)]
    .map(([, k, il]) => `${k}:${il}`)
    .sort();
  const belirsiz = [...govde.slice(govde.indexOf('belirsiz (k)'), govde.indexOf('select coalesce')).matchAll(/'([a-z]+)'/g)]
    .map(([, k]) => k)
    .sort();
  assert.deepEqual(sabit, [...BELDELER, ...BOLGELER].map((b) => `${anahtar(b.ad)}:${b.il}`).sort());
  assert.deepEqual(belirsiz, ['merkez', ...RESMI_BELIRSIZ.map(anahtar)].sort());
});
