// node --test scripts/il-tablosu.test.mjs (CI `uygulama` işinde): #777 KK1.4 il/ilçe tablosu kuralları ve repodaki dosyanın güncelliği.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { anahtar, CIKTI, dosyaMetni, ilDosyalari, tabloUret } from './il-tablosu.mjs';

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
    { il: 'Muğla', slug: 'mugla', oneriler: [{ ilce: 'Fethiye' }, { ilce: 'Ortaca' }, { ilce: 'Ula' }] },
  ]);
  assert.deepEqual(t.ilceler.camlihemsin, { il: 'rize', ilce: 'Çamlıhemşin' });
  assert.equal(t.ilceler.pazar, undefined);
  assert.equal(t.ilceler.merkez, undefined);
  assert.deepEqual(t.belirsiz, ['merkez', 'pazar']);
  assert.deepEqual(t.ilceler.goreme, { il: 'nevsehir', ilce: 'Merkez' });
});

test('81 il; repodaki src/features/icerik/ilTablosu.ts güncel', () => {
  const t = tabloUret(ilDosyalari());
  assert.equal(Object.keys(t.iller).length, 81);
  assert.equal(readFileSync(CIKTI, 'utf8'), dosyaMetni(t), 'güncel değil: npm run icerik:il-tablosu');
});
