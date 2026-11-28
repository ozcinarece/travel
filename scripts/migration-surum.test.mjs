// node --test scripts/migration-surum.test.mjs (CI `uygulama` işinde çalışır; bekçinin kendisi `veritabani` işinde)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { cakisanSurumler } from './migration-surum.mjs';

const calistir = promisify(execFile);
const betik = new URL('./migration-surum.mjs', import.meta.url).pathname;
const klasor = new URL('../supabase/migrations/', import.meta.url).pathname;

test('aynı önekli iki dosya çakışma sayılır (#654 örneği)', () => {
  assert.deepEqual(
    cakisanSurumler(['20261218000000_a.sql', '20261217000000_b.sql', '20261218000000_otel_takma_ad_kisit.sql']),
    [['20261218000000', ['20261218000000_a.sql', '20261218000000_otel_takma_ad_kisit.sql']]],
  );
});

test('farklı önekler ve .sql olmayan dosyalar çakışma değil', () => {
  assert.deepEqual(cakisanSurumler(['20261218000000_a.sql', '20261218200000_a.sql', '20261218000000_not.md']), []);
});

test('bugünkü migration listesi geçer', async () => {
  assert.deepEqual(cakisanSurumler(await readdir(klasor)), []);
  const { stdout } = await calistir('node', [betik]);
  assert.match(stdout, /sürümler benzersiz/);
});

test('çakışan klasörde iş düşer ve iki dosyanın adını yazar', async () => {
  const gecici = await mkdtemp(path.join(tmpdir(), 'migration-surum-'));
  await writeFile(path.join(gecici, '20261218000000_bir.sql'), 'select 1;');
  await writeFile(path.join(gecici, '20261218000000_iki.sql'), 'select 2;');
  await assert.rejects(calistir('node', [betik, gecici]), (hata) => {
    assert.equal(hata.code, 1);
    assert.match(hata.stderr, /20261218000000_bir\.sql, 20261218000000_iki\.sql/);
    return true;
  });
});
