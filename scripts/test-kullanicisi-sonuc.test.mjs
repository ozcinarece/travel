// node --test scripts/test-kullanicisi-sonuc.test.mjs (CI `uygulama` işinde çalışır) — #1021 sonuç dalı push öncesi denetimi.
import { Buffer } from 'node:buffer';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { enYavasSatiri, klasorDenetle, klasorMaskele, ozetCiktisi, ozetDenetle, ozetMaskele, ozetMetni, sifreliMi, tirnakliDegerVar, tirnakMaskele } from './test-kullanicisi-sonuc.mjs';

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

// #1375 KK1: gün haritası adımı `tamam_ms` yerine `harita_ms` ve `bacak_ms` yazar; özet "en yavaş"ta ikisini ayrı gösterir.
const gunHaritasi = (ek = {}) =>
  adim({ no: 30, senaryo: '4-plan', adim: 'Gün haritası (1. gün)', durum: 'tamam', sure_ms: 139, tamam_ms: null, hata: null, harita_ms: 820, bacak_ms: 2504, ...ek });

test('ara süreler (harita_ms, bacak_ms) denetimden geçer; boş da olabilir, sayı dışı reddedilir', () => {
  assert.deepEqual(ozetDenetle(ozet({ adimlar: [gunHaritasi()] })), []);
  assert.deepEqual(ozetDenetle(ozet({ adimlar: [gunHaritasi({ bacak_ms: null })] })), []);
  assert.deepEqual(ozetDenetle(ozet({ adimlar: [gunHaritasi({ harita_ms: '820' })] })), ['ozet.json adimlar[0].harita_ms: tür']);
});

test('en yavaş satırı sonuç, harita ve bacak sürelerini ayrı yazar', () => {
  const adimlar = [adim({ no: 29, adim: 'Plan sekmesi', durum: 'tamam', hata: null, tamam_ms: 1200 }), gunHaritasi()];
  assert.equal(enYavasSatiri(adimlar), '- en yavaş: sonuç 1200 ms (29. Plan sekmesi) · harita 820 ms (30. Gün haritası (1. gün)) · bacak 2504 ms (30. Gün haritası (1. gün))');
  // Bacak gelmediyse (boş) yalnız gelenler yazılır; hiç ölçüm yoksa satır yok.
  assert.equal(enYavasSatiri([gunHaritasi({ bacak_ms: null })]), '- en yavaş: harita 820 ms (30. Gün haritası (1. gün))');
  assert.equal(enYavasSatiri([adim()]), null);
});

test('özet tablosunda ara süreli adımın sonuç sütunu iki süre gösterir', () => {
  const m = ozetMetni(ozet({ adimlar: [adim({ tamam_ms: 300 }), gunHaritasi({ bacak_ms: null })] }));
  assert.match(m, /^- en yavaş: sonuç 300 ms .* · harita 820 ms /m);
  assert.match(m, /\| 30 \| 4-plan \| Gün haritası \(1\. gün\) \| tamam \| 139 ms \| harita 820 ms · bacak - \|/);
  assert.match(m, /\| 1 \| 2-kur \| .* \| hata \| 120 ms \| 300 ms \|/);
});

// #1542 KK5: gün haritası adımı o adımda giden route-legs ve route-matrix sayısını ayrı yazar (yalnız sayı).
test('gün haritası adımının rota istek sayıları (route_legs, route_matrix) denetimden geçer ve özette görünür', () => {
  assert.deepEqual(ozetDenetle(ozet({ adimlar: [gunHaritasi({ route_legs: 1, route_matrix: 1 })] })), []);
  assert.deepEqual(ozetDenetle(ozet({ adimlar: [gunHaritasi({ route_legs: 'iki', route_matrix: 1 })] })), ['ozet.json adimlar[0].route_legs: tür']);
  const m = ozetMetni(ozet({ adimlar: [gunHaritasi({ route_legs: 1, route_matrix: 1 })] }));
  assert.match(m, /\| 30 \| 4-plan \| Gün haritası \(1\. gün\) \| tamam \| 139 ms \| harita 820 ms · bacak 2504 ms · route-legs 1 · route-matrix 1 \|/);
});

// #1448 KK1: "Kur" adımı zemin süresini (`zemin_ms`) ve `zamaninda` / `gec` işaretini yazar; özet sonuç sütununda gösterir.
const kur = (ek = {}) => adim({ no: 9, adim: 'Kur (Devam: gezi oluşur)', durum: 'tamam', hata: null, tamam_ms: 900, zemin_ms: 420, zemin: 'zamaninda', ...ek });

test('zemin alanları denetimden geçer; bilinmeyen zemin değeri reddedilir', () => {
  assert.deepEqual(ozetDenetle(ozet({ adimlar: [kur()] })), []);
  assert.deepEqual(ozetDenetle(ozet({ adimlar: [kur({ zemin_ms: null, zemin: 'gec' })] })), []);
  assert.deepEqual(ozetDenetle(ozet({ adimlar: [kur({ zemin: 'yavas' })] })), ['ozet.json adimlar[0].zemin: değer']);
  assert.deepEqual(ozetDenetle(ozet({ adimlar: [kur({ zemin_ms: '420' })] })), ['ozet.json adimlar[0].zemin_ms: tür']);
});

test('özet tablosunda zemin süresi ve geç işareti görünür', () => {
  assert.match(ozetMetni(ozet({ adimlar: [kur()] })), /\| 9 \| 2-kur \| .* \| tamam \| 120 ms \| 900 ms · zemin 420 ms \|/);
  assert.match(ozetMetni(ozet({ adimlar: [kur({ zemin_ms: 2300, zemin: 'gec' })] })), /\| 900 ms · zemin 2300 ms \(geç\) \|/);
  assert.match(ozetMetni(ozet({ adimlar: [kur({ zemin_ms: null, zemin: 'gec' })] })), /\| 900 ms · zemin - \(geç\) \|/);
});

// #1504 KK1: "Şehri seç" adımı `tamam_ms` yanında `cozum_ms` yazar; özet sonuç sütununda gösterir.
const sehirSec = (ek = {}) => adim({ no: 5, adim: 'Şehri seç', durum: 'tamam', hata: null, tamam_ms: 640, cozum_ms: 210, not: '2', ...ek });

test('cozum_ms denetimden geçer; boş da olabilir, sayı dışı reddedilir', () => {
  assert.deepEqual(ozetDenetle(ozet({ adimlar: [sehirSec()] })), []);
  assert.deepEqual(ozetDenetle(ozet({ adimlar: [sehirSec({ cozum_ms: null })] })), []);
  assert.deepEqual(ozetDenetle(ozet({ adimlar: [sehirSec({ cozum_ms: '210' })] })), ['ozet.json adimlar[0].cozum_ms: tür']);
  assert.ok('metin' in ozetCiktisi(JSON.stringify(ozet({ adimlar: [sehirSec()] }))));
});

test('özet tablosunda çözüm süresi sonucun yanında görünür', () => {
  assert.match(ozetMetni(ozet({ adimlar: [sehirSec()] })), /\| 5 \| 2-kur \| Şehri seç \| tamam \| 120 ms \| 640 ms · çözüm 210 ms \|/);
  assert.match(ozetMetni(ozet({ adimlar: [sehirSec({ cozum_ms: null })] })), /\| 640 ms · çözüm - \|/);
  // Alanı olmayan adımda çözüm yazılmaz.
  assert.match(ozetMetni(ozet({ adimlar: [kur()] })), /\| 900 ms · zemin 420 ms \|/);
});

// #1396 KK3: `ozet` komutu herkese açık iş özetine basmadan önce denetler; sorun varsa hiçbir şey basılmaz, çıkış 1.
const BETIK = fileURLToPath(new URL('./test-kullanicisi-sonuc.mjs', import.meta.url));
const ozetKomutu = (icerik) => {
  const k = mkdtempSync(path.join(tmpdir(), 'tk-ozet-'));
  const f = path.join(k, 'ozet.json');
  writeFileSync(f, icerik);
  // #1400 KK1: artifact klasöründe ozet.json'un yanında şifreli görüntü arşivi de var; o hep kalır.
  writeFileSync(path.join(k, 'goruntuler.tar.gz.enc'), Buffer.concat([Buffer.from('Salted__'), Buffer.alloc(16)]));
  const r = spawnSync(process.execPath, [BETIK, 'ozet', f], { encoding: 'utf8' });
  return { ...r, ozetKaldi: existsSync(f), arsivKaldi: existsSync(path.join(k, 'goruntuler.tar.gz.enc')) };
};
// Uydurma gizli değerler (gerçek değil): e-posta ve tırnaklı yer adı.
const SIZINTI = ['gizli-kisi@ornek.test', 'Örnek Gizli Yer'];

test('ozet: temiz özet basılır (çıkış 0)', () => {
  const r = ozetKomutu(JSON.stringify(ozet()));
  assert.equal(r.status, 0);
  assert.equal(r.stdout, `${ozetMetni(ozet())}\n`);
  assert.ok(r.ozetKaldi, 'temiz ozet.json artifact için yerinde kalır');
  assert.ok(r.arsivKaldi);
  assert.deepEqual(ozetCiktisi(JSON.stringify(ozet())), { metin: ozetMetni(ozet()) });
});

test('ozet: denetimden geçmeyen özet basılmaz, iş hata verir; değer loga da girmez', () => {
  const kirli = ozet({ adimlar: [adim({ hata: `giriş: ${SIZINTI[0]}`, not: `"${SIZINTI[1]}" bulunamadı` })] });
  // #1029 KK5: tırnaklı değer maskelenir; e-posta yine reddedilir.
  assert.deepEqual(ozetCiktisi(JSON.stringify(kirli)), { sorunlar: ['ozet.json adimlar[0].hata: eposta'] });
  const r = ozetKomutu(JSON.stringify(kirli));
  assert.equal(r.status, 1);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /::error::özet denetimi: ozet\.json adimlar\[0\]\.hata: eposta/);
  for (const d of SIZINTI) assert.ok(!r.stderr.includes(d), d);
  // #1400 KK1: kirli ozet.json silinir ("Artifact" adımı yüklemez); şifreli arşiv yerinde.
  assert.equal(r.ozetKaldi, false);
  assert.ok(r.arsivKaldi);
  // Bilinmeyen alan (yeni içerik) da özete girmez.
  const r2 = ozetKomutu(JSON.stringify(ozet({ yerler: [SIZINTI[1]] })));
  assert.equal(r2.status, 1);
  assert.equal(r2.stdout, '');
  assert.equal(r2.ozetKaldi, false);
});

test('ozet: bozuk JSON basılmaz, ham içerik loga girmez', () => {
  const r = ozetKomutu(`{"sehir": "${SIZINTI[1]}", bozuk`);
  assert.equal(r.status, 1);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /ozet\.json okunamadı/);
  assert.ok(!r.stderr.includes(SIZINTI[1]));
  assert.equal(r.ozetKaldi, false);
  assert.ok(r.arsivKaldi);
});

// #1400 KK1: iş akışında "Özet" adımı (silen betik) "Artifact" adımından önce, ikisi de `if: always()`, aynı klasör.
test('iş akışı: Özet adımı Artifact adımından önce aynı ozet.json üzerinde çalışır', () => {
  const yml = readFileSync(fileURLToPath(new URL('../.github/workflows/test-kullanicisi.yml', import.meta.url)), 'utf8');
  const adim = (ad) => {
    const i = yml.indexOf(`      - name: ${ad}\n`);
    assert.ok(i >= 0, ad);
    const son = yml.indexOf('\n      - ', i + 1);
    return { i, metin: yml.slice(i, son < 0 ? undefined : son) };
  };
  const o = adim('Özet');
  const a = adim('Artifact');
  assert.ok(o.i < a.i);
  assert.match(o.metin, /if: always\(\)/);
  assert.match(o.metin, /f="\$TK_CIKTI\/ozet\.json"/);
  assert.match(o.metin, /node scripts\/test-kullanicisi-sonuc\.mjs ozet "\$f"/);
  assert.match(a.metin, /if: always\(\)/);
  assert.match(yml, /TK_CIKTI: test-kullanicisi-cikti\n/);
  assert.match(a.metin, /path: test-kullanicisi-cikti\/\n/);
});

test('#1066: ek görüntü adı (kesfet-yukleniyor) ve Keşfet uyarı notu denetimden geçer; bozuk ad reddedilir', () => {
  const not = '#1039: Keşfet 20 sn içinde yüklenmedi; görüntü yükleniyor halinde';
  assert.deepEqual(ozetDenetle(ozet({ adimlar: [adim({ no: 1, senaryo: '1-giris', not, ek_goruntu: '01-1-giris-ek-kesfet-yukleniyor.png' })] })), []);
  assert.deepEqual(ozetDenetle(ozet({ adimlar: [adim({ ek_goruntu: null })] })), []);
  assert.ok(ozetDenetle(ozet({ adimlar: [adim({ ek_goruntu: '../ekran/x.png' })] })).some((s) => s.endsWith('.ek_goruntu: ad')));
  assert.ok(ozetDenetle(ozet({ adimlar: [adim({ ek_goruntu: 3 })] })).some((s) => s.endsWith('.ek_goruntu: tür')));
});

// #1029 KK5 (#1027): tırnaklı yer ya da şehir adı dalı reddettirmez; "…" ile maskelenir, dal yine push edilir.
const tirnakliOzet = () =>
  ozet({
    adimlar: [
      adim({ hata: `locator.tap: Timeout · waiting for getByText('${SIZINTI[1]}', { exact: true })`, not: `“${SIZINTI[1]}” bulunamadı`, konsol_hatalari: [`yer yok: "${SIZINTI[1]}"`, 'getByTestId(\'harita-kap\')'] }),
    ],
  });

test('#1029 KK5: tırnakMaskele yer adını "…" yapar, testID ve yer tutucuyu bırakır', () => {
  assert.equal(tirnakMaskele("getByText('Örnek Kale', { exact: true })"), 'getByText("…", { exact: true })');
  assert.equal(tirnakMaskele('a "Örnek Yer" b "…" c'), 'a "…" b "…" c');
  assert.equal(tirnakMaskele("getByTestId('harita-kap')"), "getByTestId('harita-kap')");
  const { ozet: m, sayi } = ozetMaskele(tirnakliOzet());
  assert.equal(sayi, 3);
  assert.deepEqual(ozetDenetle(m), []);
  assert.ok(!JSON.stringify(m).includes(SIZINTI[1]));
  // Temiz özette hiçbir şey değişmez (aynı nesne).
  const temiz = ozet();
  assert.equal(ozetMaskele(temiz).ozet, temiz);
});

test('#1029 KK5: ozet komutu tırnaklı değeri maskeler, özeti basar, dosyayı maskelenmiş yazar; değer loga girmez', () => {
  const r = ozetKomutu(JSON.stringify(tirnakliOzet()));
  assert.equal(r.status, 0);
  assert.ok(r.ozetKaldi);
  assert.ok(!r.stdout.includes(SIZINTI[1]) && !r.stderr.includes(SIZINTI[1]));
  assert.match(r.stderr, /3 alanda tırnaklı değer/);
});

test('#1029 KK5: denetle komutu tırnaklı değerde dalı reddetmez; ozet.json maskelenir', () => {
  const k = mkdtempSync(path.join(tmpdir(), 'tk-denetle-'));
  writeFileSync(path.join(k, 'ozet.json'), JSON.stringify(tirnakliOzet()));
  const r = spawnSync(process.execPath, [BETIK, 'denetle', k], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /3 alanda tırnaklı değer "…" ile maskelendi/);
  assert.match(r.stdout, /sonuç dalı denetimi temiz/);
  const yazilan = readFileSync(path.join(k, 'ozet.json'), 'utf8');
  assert.ok(!yazilan.includes(SIZINTI[1]) && !r.stdout.includes(SIZINTI[1]));
  assert.deepEqual(ozetDenetle(JSON.parse(yazilan)), []);
  // İkinci kez: maskelenecek bir şey kalmadı.
  assert.equal(klasorMaskele(k), 0);
  // Gizli değer (e-posta) maskelenmez, yine reddedilir.
  writeFileSync(path.join(k, 'ozet.json'), JSON.stringify(ozet({ adimlar: [adim({ not: `'${SIZINTI[1]}' ${SIZINTI[0]}` })] })));
  const r2 = spawnSync(process.execPath, [BETIK, 'denetle', k], { encoding: 'utf8' });
  assert.equal(r2.status, 1);
  assert.ok(!r2.stdout.includes(SIZINTI[0]) && !r2.stdout.includes(SIZINTI[1]));
});
