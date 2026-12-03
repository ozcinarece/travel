// node --test scripts/test-kullanicisi-sonuc.test.mjs (CI `uygulama` işinde çalışır) — #1021 sonuç dalı push öncesi denetimi.
import { Buffer } from 'node:buffer';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { klasorDenetle, ozetDenetle, sifreliMi, tirnakliDegerVar } from './test-kullanicisi-sonuc.mjs';

const adim = (ek = {}) => ({
  no: 1,
  senaryo: '2-kur',
  adim: 'Kur (Devam: gezi oluşur)',
  durum: 'hata',
  sure_ms: 120,
  tamam_ms: null,
  hata: 'locator.tap: Timeout 20000ms exceeded. · waiting for getByRole("…", { name: "…" }).and(getByTestId(\'kendi-rota\'))',
  not: null,
  konsol_hatalari: ['pageerror: "…" is not defined', 'Failed to load resource: https://x.supabase.co/functions/v1/places-nearby'],
  ekran_goruntusu: '08-2-kur-kur.png',
  ...ek,
});
const ozet = (ek = {}) => ({
  senaryo: 'hepsi',
  sehir: 'Bolu',
  boyut: '390x844 dokunmatik',
  kosu: '12',
  kosu_id: '46981697019',
  sha: 'a'.repeat(40),
  dal: 'main',
  baslangic: '2026-12-03T01:07:00.000Z',
  toplam_ms: 132000,
  sonuc: { tamam: 6, hata: 1, atlandi: 1 },
  google: { maps_js: 1, places: 2, rota: 0, otomatik_tamamlama: 0, diger_fonksiyon: 3 },
  adimlar: [adim()],
  ...ek,
});

test('temiz özet geçer', () => {
  assert.deepEqual(ozetDenetle(ozet()), []);
});

test('koşu numarası ve SHA zorunlu, biçimleri doğru', () => {
  const { kosu: _k, sha: _s, ...eksik } = ozet();
  assert.deepEqual(ozetDenetle(eksik).sort(), ['ozet.json: kosu yok', 'ozet.json: sha yok']);
  assert.ok(ozetDenetle(ozet({ sha: 'abc' })).includes('ozet.json: sha biçimi'));
  assert.ok(ozetDenetle(ozet({ kosu: '12a' })).includes('ozet.json: kosu biçimi'));
});

test('bilinmeyen alan reddedilir (yer adı gibi yeni içerik sızmasın)', () => {
  assert.ok(ozetDenetle(ozet({ yerler: ['x'] })).includes('ozet.json: bilinmeyen üst alan'));
  assert.ok(ozetDenetle(ozet({ adimlar: [adim({ yer_adi: 'x' })] })).includes('ozet.json adimlar[0]: bilinmeyen alan'));
  assert.ok(ozetDenetle(ozet({ google: { maps_js: 1, yerler: 2 } })).length > 0);
});

test('gizli değer biçimleri reddedilir, maskelenmiş hali geçer', () => {
  const kotu = [
    'eyJhbGciOiJIUzI1.eyJzdWIiOiIxMjM0.imza',
    'sb_secret_abcdef',
    'AIzaSyA1234567890123456789012345678901',
    'https://x.test/a?access_token=abc',
    'https://gezi-web.pages.dev/r/AbCdEf12',
    'https://x.test/a#frag',
  ];
  for (const m of kotu) assert.ok(ozetDenetle(ozet({ adimlar: [adim({ hata: m })] })).length > 0, m);
  for (const m of ['token=***', 'https://gezi-web.pages.dev/r/***', 'key=***']) {
    assert.deepEqual(ozetDenetle(ozet({ adimlar: [adim({ not: m })] })), [], m);
  }
});

test('atlatma denemeleri: e-posta, GitHub token, Bearer, fonksiyon yolu kimliği (hata, not, konsol)', () => {
  const kotu = [
    ['eposta', 'giriş: test-kullanicisi@gezi-web.pages.dev'],
    ['github-token', `ghs_${'A1'.repeat(12)}`],
    ['github-token', `gho_${'b2'.repeat(12)}`],
    ['github-token', `github_pat_${'c3'.repeat(12)}`],
    ['bearer', 'authorization: Bearer abcdefgh.ijk'],
    ['fonksiyon-yolu', 'Failed to load resource: https://x.supabase.co/functions/v1/places-details/ChIJabcdef123'],
  ];
  for (const alan of ['hata', 'not']) {
    for (const [kural, m] of kotu) {
      assert.ok(ozetDenetle(ozet({ adimlar: [adim({ [alan]: m })] })).includes(`ozet.json adimlar[0].${alan}: ${kural}`), `${alan} ${m}`);
    }
  }
  for (const [kural, m] of kotu) {
    assert.ok(ozetDenetle(ozet({ adimlar: [adim({ konsol_hatalari: [m] })] })).includes(`ozet.json adimlar[0].konsol_hatalari[0]: ${kural}`), m);
  }
  // gizle'nin maskelenmiş biçimleri geçer.
  for (const m of ['<eposta>', 'Bearer ***', '<anahtar>', 'https://x.supabase.co/functions/v1/places-details/***', 'https://x.supabase.co/functions/v1/places-nearby']) {
    assert.deepEqual(ozetDenetle(ozet({ adimlar: [adim({ not: m })] })), [], m);
  }
});

test('hata ve notta tırnaklı yer adı reddedilir; testID ve yer tutucu geçer', () => {
  const kotu = [
    "locator.tap: Timeout · waiting for getByText('Örnek Kale', { exact: true })",
    'ortak listeye "Örnek Yer" eklendi',
    '“Örnek Yer” bulunamadı',
    "getByText('örnek yer')",
  ];
  for (const alan of ['hata', 'not']) {
    for (const m of kotu) {
      assert.ok(ozetDenetle(ozet({ adimlar: [adim({ [alan]: m })] })).includes(`ozet.json adimlar[0].${alan}: tırnaklı değer`), `${alan} ${m}`);
    }
  }
  for (const m of ["waiting for getByTestId('harita-liste').getByTestId('harita-kap')", 'locator("…").and(locator("kimlerle-"))', 'getByText("…", { exact: true })', 'Kimlerle? satırı yok']) {
    assert.equal(tirnakliDegerVar(m), false, m);
    assert.deepEqual(ozetDenetle(ozet({ adimlar: [adim({ hata: m, not: m })] })), [], m);
  }
});

test('konsol iletisinde tırnaklı değer kalmışsa reddedilir', () => {
  const s = ozetDenetle(ozet({ adimlar: [adim({ konsol_hatalari: ['yer bulunamadı: "Örnek Yer"'] })] }));
  assert.deepEqual(s, ['ozet.json adimlar[0].konsol_hatalari[0]: tırnaklı değer']);
  // gizle'nin yer tutucuları (ve ikisinin arası) değer değildir.
  assert.deepEqual(ozetDenetle(ozet({ adimlar: [adim({ konsol_hatalari: ['TypeError: "…" is not "…"'] })] })), []);
});

test('şifreli arşiv openssl başlığıyla başlar', () => {
  assert.equal(sifreliMi(Buffer.concat([Buffer.from('Salted__'), Buffer.alloc(40, 1)])), true);
  assert.equal(sifreliMi(Buffer.from([0x1f, 0x8b, 8, 0, ...Array(40).fill(0)])), false);
  assert.equal(sifreliMi(Buffer.from('Salted__')), false);
});

test('klasörde yalnız ozet.json ve şifreli arşiv olabilir', () => {
  const k = mkdtempSync(path.join(tmpdir(), 'tk-sonuc-'));
  writeFileSync(path.join(k, 'ozet.json'), JSON.stringify(ozet()));
  assert.deepEqual(klasorDenetle(k), []);
  writeFileSync(path.join(k, 'goruntuler.tar.gz.enc'), Buffer.concat([Buffer.from('Salted__'), Buffer.alloc(64, 7)]));
  assert.deepEqual(klasorDenetle(k), []);
  writeFileSync(path.join(k, 'goruntuler.tar.gz.enc'), Buffer.from([0x1f, 0x8b, ...Array(64).fill(0)]));
  assert.deepEqual(klasorDenetle(k), ['goruntuler.tar.gz.enc şifreli değil']);
  writeFileSync(path.join(k, 'goruntuler.tar.gz.enc'), Buffer.concat([Buffer.from('Salted__'), Buffer.alloc(64, 7)]));
  writeFileSync(path.join(k, '01-1-giris.png'), 'x');
  mkdirSync(path.join(k, 'video'));
  assert.deepEqual(klasorDenetle(k).sort(), ['izinsiz dosya', 'izinsiz klasör']);
});

test('ozet.json yoksa ya da bozuksa reddedilir', () => {
  const k = mkdtempSync(path.join(tmpdir(), 'tk-sonuc-'));
  assert.deepEqual(klasorDenetle(k), ['ozet.json yok']);
  writeFileSync(path.join(k, 'ozet.json'), '{');
  assert.deepEqual(klasorDenetle(k), ['ozet.json okunamadı']);
});
