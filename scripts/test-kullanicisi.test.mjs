// node --test scripts/test-kullanicisi.test.mjs (CI `uygulama` işinde çalışır) — #995 giriş betiğinin ve #1021 senaryonun
// (e2e/test-kullanicisi/yardimcilar.mjs) saf yardımcıları.
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { depoAnahtari, oturumParcasi, profilHazirla, TEST_ESYALARI, testEpostasiMi, testEsyalariniSil } from './test-kullanicisi.mjs';
import { agBosalinca, birakmaUst, cozumSuresi, eklemeSonucu, googleFarki, gunKartiDeseni, hataSiniriHatasi, hedefUst, istekSayaci, sayfaHali, sablonDeseni, secimGecti, seciliSekme, tumIlKaniti, yerSayisi, zeminSonucu } from '../e2e/test-kullanicisi/yardimcilar.mjs';

const tr = JSON.parse(readFileSync(new URL('../src/i18n/tr.json', import.meta.url), 'utf8'));

test('oturum dönüş adresinin parçasından okunur', () => {
  const o = oturumParcasi('https://gezi-web.pages.dev/#access_token=a.b.c&expires_at=2000000000&expires_in=3600&refresh_token=r1&token_type=bearer&type=magiclink');
  assert.deepEqual(o, { access_token: 'a.b.c', refresh_token: 'r1', expires_in: 3600, expires_at: 2000000000, token_type: 'bearer' });
});

test('eksik ya da hatalı parça oturum değildir', () => {
  assert.equal(oturumParcasi('https://gezi-web.pages.dev/#error=access_denied&error_code=otp_expired'), null);
  assert.equal(oturumParcasi('https://gezi-web.pages.dev/?code=x'), null);
  assert.equal(oturumParcasi('https://gezi-web.pages.dev/#access_token=a&refresh_token=r&expires_in=0'), null);
  assert.equal(oturumParcasi(''), null);
});

test('expires_at yoksa expires_in ile hesaplanır', () => {
  const o = oturumParcasi('https://x.test/#access_token=a&refresh_token=r&expires_in=60');
  assert.ok(o && Math.abs(o.expires_at - (Math.floor(Date.now() / 1000) + 60)) <= 1);
});

test('supabase-js depo anahtarı proje kimliğinden', () => {
  assert.equal(depoAnahtari('https://xwqeobelyeuzoxyuvauw.supabase.co'), 'sb-xwqeobelyeuzoxyuvauw-auth-token');
});

test('yalnız test-kullanicisi adresleri kabul edilir', () => {
  for (const e of ['test-kullanicisi@gezi-web.pages.dev', 'Test-Kullanicisi@ornek.test', 'test-kullanicisi+2@ornek.test']) {
    assert.equal(testEpostasiMi(e), true, e);
  }
  for (const e of ['ece@ornek.test', 'xtest-kullanicisi@ornek.test', 'test-kullanicisi.x@ornek.test', 'test-kullanicisi+@ornek.test',
    'test-kullanicisi@', 'test-kullanicisi@ornek', 'test-kullanicisi@a@b.test', '', undefined]) {
    assert.equal(testEpostasiMi(e), false, String(e));
  }
});

// Sahte Supabase: profiller bellekte; her çağrı kaydedilir.
function sahte(profiller) {
  const cagrilar = [];
  const cevap = (status, govde) => ({ ok: status >= 200 && status < 300, status, json: async () => govde });
  const f = async (url, secenek = {}) => {
    const u = new URL(url);
    const yontem = secenek.method ?? 'GET';
    cagrilar.push(`${yontem} ${u.pathname}`);
    const id = (u.searchParams.get('id') ?? '').replace(/^eq\./, '');
    if (u.pathname === '/rest/v1/rpc/profil_hazirla') {
      if (secenek.headers?.authorization !== 'Bearer kullanici-tokeni') return cevap(401, {});
      profiller.set('u1', profiller.get('u1') ?? { id: 'u1', test_hesabi: false });
      return cevap(200, profiller.get('u1'));
    }
    if (u.pathname === '/rest/v1/profiles' && yontem === 'GET') return cevap(200, profiller.has(id) ? [profiller.get(id)] : []);
    if (u.pathname === '/rest/v1/profiles' && yontem === 'PATCH') {
      if (!profiller.has(id)) return cevap(200, []);
      Object.assign(profiller.get(id), JSON.parse(secenek.body));
      return cevap(200, [profiller.get(id)]);
    }
    return cevap(404, {});
  };
  return { f, cagrilar };
}
const girdi = { taban: 'https://p.supabase.co', anon: 'anon', servis: { apikey: 'servis' }, token: 'kullanici-tokeni', userId: 'u1' };

test('yeni hesap: profil yok → profil_hazirla → test_hesabi işaretlenir', async () => {
  const profiller = new Map();
  const { f, cagrilar } = sahte(profiller);
  assert.equal(await profilHazirla({ ...girdi, yeni: true }, f), 'isaretlendi');
  assert.deepEqual(cagrilar, ['POST /rest/v1/rpc/profil_hazirla', 'PATCH /rest/v1/profiles']);
  assert.equal(profiller.get('u1').test_hesabi, true);
});

test('profil_hazirla olmadan PATCH 0 satır döner ve hata verir (eski davranış)', async () => {
  const { f } = sahte(new Map());
  const kirik = async (url, s) => (new URL(url).pathname.includes('profil_hazirla') ? { ok: true, status: 204, json: async () => ({}) } : f(url, s));
  await assert.rejects(profilHazirla({ ...girdi, yeni: true }, kirik), /işaretlenemedi/);
});

test('var olan hesap zaten test hesabıysa dokunulmaz', async () => {
  const profiller = new Map([['u1', { id: 'u1', test_hesabi: true }]]);
  const { f, cagrilar } = sahte(profiller);
  assert.equal(await profilHazirla({ ...girdi, yeni: false }, f), 'var');
  assert.deepEqual(cagrilar, ['GET /rest/v1/profiles']);
});

test('var olan ama işaretsiz ya da profilsiz hesapta durulur, işaretlenmez', async () => {
  for (const profiller of [new Map([['u1', { id: 'u1', test_hesabi: false }]]), new Map()]) {
    const { f, cagrilar } = sahte(profiller);
    await assert.rejects(profilHazirla({ ...girdi, yeni: false }, f), /işaretli değil/);
    assert.deepEqual(cagrilar, ['GET /rest/v1/profiles']);
    assert.notEqual(profiller.get('u1')?.test_hesabi, true);
  }
});

test('test adresi değilse betik ağa çıkmadan durur ve adresi loga yazmaz', () => {
  const betik = fileURLToPath(new URL('./test-kullanicisi.mjs', import.meta.url));
  const env = { PATH: process.env.PATH, TK_EPOSTA: 'gercek.kisi@ornek.test', SUPABASE_ANON_KEY: 'a', TK_ADRES: 'https://x.test', TK_OTURUM: '/dev/null' };
  const r = spawnSync(process.execPath, [betik, 'hazirla'], { env, encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /test adresi değil/);
  assert.doesNotMatch(r.stdout + r.stderr, /gercek\.kisi|SUPABASE_ACCESS_TOKEN/);
});

// ---------------------------------------------------------------- #1021 senaryo yardımcıları (koşu 6 notları)

test('tr.json kalıbı düzenli ifadeye: yer tutucular değişir, nokta kaçışlanır', () => {
  assert.equal(sablonDeseni('{n}. gün', { n: '2' }), '2\\. gün');
  assert.equal(sablonDeseni('{a} · {b}'), '.+? · .+?');
});

test('adım 9: yer sayısı alt çubuğun "N yer" metninden', () => {
  const k = tr.sihirbaz.onerilenler.ozetYer;
  assert.equal(yerSayisi("1 yer\n2 günün 1'i dolu\nPlanı kur", k), 1);
  assert.equal(yerSayisi('3 yer\n2 gün doldu · 1 yer sığmıyor', k), 3);
  assert.equal(yerSayisi(`${tr.sihirbaz.onerilenler.ozetBosV24}\nPlanı kur`, k), 0);
  assert.equal(yerSayisi('', k), 0);
  assert.equal(yerSayisi('12 yerleri', k), 0);
});

test('adım 9: not gerçekte eklenen sayıyı yazar; hedeften az eklendiyse adım hata', () => {
  // Koşu 6: üç satır denendi, gezide 1 yer vardı → artık hata ve gerçek sayı.
  assert.deepEqual(eklemeSonucu({ hedef: 3, once: 0, sonra: 1, oneri: 12 }), { tamam: false, metin: '3 yer hedeflendi, 1 yer eklendi; gezide 1 yer' });
  assert.deepEqual(eklemeSonucu({ hedef: 3, once: 0, sonra: 3, oneri: 12 }), { tamam: true, metin: '3 yer eklendi; gezide 3 yer' });
  // Listede önceden yer varsa (giriş planı) yalnız fark sayılır.
  assert.deepEqual(eklemeSonucu({ hedef: 3, once: 2, sonra: 5, oneri: 12 }), { tamam: true, metin: '3 yer eklendi; gezide 5 yer' });
  // Öneri azsa hedef öneri sayısı; not bunu söyler.
  assert.deepEqual(eklemeSonucu({ hedef: 2, once: 0, sonra: 2, oneri: 2 }), { tamam: true, metin: '2 yer eklendi; gezide 2 yer (yalnız 2 öneri vardı)' });
  assert.equal(eklemeSonucu({ hedef: 0, once: 0, sonra: 0, oneri: 0 }).tamam, false);
  // #1144: eksik kaldıysa eklenmeyen denemelerin nedeni (dokunuldu ama artmadı / düğmeye ulaşılamadı).
  assert.deepEqual(eklemeSonucu({ hedef: 3, once: 0, sonra: 1, oneri: 46, artmadi: 2, erisilemedi: 1 }), {
    tamam: false,
    metin: "3 yer hedeflendi, 1 yer eklendi; gezide 1 yer (2 satırda dokunuldu, sayı 10 sn içinde artmadı; 1 satırın düğmesi dokunulabilir yere gelmedi)",
  });
  // Tepkisiz satır atlanıp sonrakilerle hedefe varılsa da adım hata (düzeltilen hatayı gizlemesin).
  assert.deepEqual(eklemeSonucu({ hedef: 3, once: 0, sonra: 3, oneri: 46, artmadi: 1 }), {
    tamam: false,
    metin: '3 yer eklendi; gezide 3 yer, ama tepkisiz + Ekle vardı (1 satırda dokunuldu, sayı 10 sn içinde artmadı)',
  });
  // Yalnız ulaşılamayan satır (betik yerleşimi) hedefe varınca adımı düşürmez; not nedeni söyler.
  assert.deepEqual(eklemeSonucu({ hedef: 3, once: 0, sonra: 3, oneri: 46, erisilemedi: 1 }), {
    tamam: true,
    metin: '3 yer eklendi; gezide 3 yer (1 satırın düğmesi dokunulabilir yere gelmedi)',
  });
});

test('adım 20–22: yükseklik sayfanın üst kenarından (küçük y = uzun sayfa)', () => {
  // Koşu 6 ölçüleri: kısa 687, yarım 420, tam 62 px (alan 0–777 px).
  const alan = { alanUst: 0, alanBoy: 777 };
  assert.equal(sayfaHali({ ust: 687, ...alan }), 'kisa');
  assert.equal(sayfaHali({ ust: 420, ...alan }), 'yarim');
  assert.equal(sayfaHali({ ust: 62, ...alan }), 'tam');
  // Alan ekranın üstünden başlamıyorsa oran alana göre.
  assert.equal(sayfaHali({ ust: 60 + 420, alanUst: 60, alanBoy: 777 }), 'yarim');
  assert.equal(sayfaHali({ ust: null, ...alan }), null);
  assert.equal(sayfaHali({ ust: 400, alanUst: 0, alanBoy: 0 }), null);
});

test('adım 20–22: sürükleme hedefi adındaki yüksekliğe düşer', () => {
  const alan = { alanUst: 0, alanBoy: 777 };
  for (const hal of ['kisa', 'yarim', 'tam']) assert.equal(sayfaHali({ ust: hedefUst(hal, alan), ...alan }), hal);
  assert.equal(hedefUst('yarim', alan), 420);
  assert.ok(hedefUst('tam', alan) < hedefUst('yarim', alan) && hedefUst('yarim', alan) < hedefUst('kisa', alan));
});

test('#1440 adım 25–27: bırakma noktası hedefe varmadan, en yakın yükseklik hedef (sayfa bırakınca kendisi oturur)', () => {
  // Koşu 28 ölçüleri (alan 0–777 px gibi): kısa üst kenar 711 → görünen 66, yarım 357 (%46), tam 112 → 665. Uygulama bırakınca en
  // yakın yüksekliğe oturur (haritaV33 `oturmaHali33`, yavaş bırakış).
  const alan = { alanUst: 0, alanBoy: 777 };
  const gorunen = { kisa: 777 - 711, yarim: Math.round(777 * 0.46), tam: 777 - 112 };
  const enYakin = (/** @type {number} */ g) => /** @type {const} */ (['kisa', 'yarim', 'tam']).reduce((a, b) => (Math.abs(gorunen[b] - g) < Math.abs(gorunen[a] - g) ? b : a));
  const yollar = /** @type {const} */ ([['kisa', 'tam'], ['tam', 'yarim'], ['yarim', 'kisa'], ['kisa', 'yarim'], ['yarim', 'tam'], ['tam', 'kisa']]);
  for (const [once, hedef] of yollar) {
    const g = alan.alanUst + alan.alanBoy - birakmaUst(hedef, once, alan);
    assert.equal(enYakin(g), hedef, `${once} → ${hedef}`);
    // Hedefe varılmadan bırakılır: bırakınca sayfa hedefe doğru hareket eder (ölçülecek görünür değişiklik var).
    assert.notEqual(g, gorunen[hedef], `${once} → ${hedef}`);
    assert.ok(Math.sign(gorunen[hedef] - g) === Math.sign(gorunen[hedef] - gorunen[once]), `${once} → ${hedef}: geldiği yönde önce`);
  }
});

test('adım 25–26: gün kartı seçicisi boş günü de bulur; gün çipini ve Doldur düğmesini almaz', () => {
  const v = tr.planV13;
  const gun2 = gunKartiDeseni(2, v);
  const kart = (baslik, alt) => v.kartEtiket.replace('{baslik}', baslik).replace('{alt}', alt);
  // Koşu 6: 2. gün boş ("+ Doldur").
  assert.match(kart('2. gün · Per 17 Aralık', v.bosGun), gun2);
  assert.match(kart('2. gün', v.bosGun), gun2);
  assert.match(kart('2. gün · Per 17 Aralık', '1 durak · 1 / 8 sa'), gun2);
  assert.doesNotMatch(kart('1. gün · Çar 16 Aralık', '1 durak · 1 / 8 sa'), gun2);
  assert.doesNotMatch(kart('12. gün · Per 17 Aralık', v.bosGun), gun2);
  assert.doesNotMatch(`${tr.program.gunSec.replace('{n}', '2')} · ${tr.gunler.durakSayisi.replace('{n}', '0')}`, gun2);
  assert.doesNotMatch(v.doldurEtiket.replace('{gun}', '2. gün · Per 17 Aralık'), gun2);
  assert.match(kart('1. gün · Çar 16 Aralık', '1 durak · 1 / 8 sa'), gunKartiDeseni(1, v));
});

test('#1070 KK2: hata sınırı konsolda ya da sayfada görünürse adım hata sayılır', () => {
  // Koşu 7, adım 25: konsolda hata sınırı satırı (gizle'den geçmiş biçim).
  const kosu7 = 'hata-siniri: C TypeError: Cannot read properties of undefined (reading "…")\n    at a (https://gezi-web.pages.dev/_expo/static/js/web/entry-c0651dc1.js:22:2863697)';
  assert.match(hataSiniriHatasi(['Failed to load resource', kosu7], false), /^hata sınırı: hata-siniri: C TypeError/);
  assert.equal(hataSiniriHatasi([kosu7], false).includes('\n'), false);
  // Konsol satırı kaçsa da sayfadaki başlık yeter.
  assert.match(hataSiniriHatasi([], true), /^hata sınırı: /);
  // Hata sınırı yoksa adım olduğu gibi kalır.
  assert.equal(hataSiniriHatasi(['pageerror: findNodeHandle is not supported on web.'], false), null);
  assert.equal(hataSiniriHatasi([], false), null);
  assert.equal(tr.genel.hataBaslik, 'Bir şeyler ters gitti');
});

test('#1078 KK1: bölüm sınırı konsolda ya da sayfada görünürse adım hata sayılır', () => {
  // `BolumSiniri.tsx` `componentDidCatch` → `hataBildir(hata, "bolum: <ad> · <bileşen>")` → konsolda bu satır.
  const satir = 'bolum: gezi-harita · HaritaListe TypeError: Cannot read properties of undefined\n    at b (entry.js:1:2)';
  assert.match(hataSiniriHatasi(['Failed to load resource', satir], false), /^bölüm sınırı: bolum: gezi-harita · HaritaListe TypeError/);
  assert.equal(hataSiniriHatasi([satir], false).includes('\n'), false);
  // Konsol satırı kaçsa da sayfadaki bölüm kartı metni yeter.
  assert.match(hataSiniriHatasi([], false, true), /^bölüm sınırı: /);
  // Kök hata sınırı önce gelir (sayfa tümden düştü).
  assert.match(hataSiniriHatasi([satir, 'hata-siniri: C'], false, true), /^hata sınırı: hata-siniri/);
  // Satır ortasında geçen "bolum:" bölüm sınırı değildir.
  assert.equal(hataSiniriHatasi(['Uncaught x bolum: y'], false), null);
  assert.equal(hataSiniriHatasi([], false, false), null);
  assert.equal(tr.genel.bolumHata, 'Bu bölüm şu an açılamadı; sayfanın geri kalanı çalışıyor.');
});

/** Sahte saat: `bekle` zamanı ilerletir; `olaylar` [an, bekleyen] çiftleri (o andan sonra bekleyen istek sayısı). */
function sahteAg(olaylar) {
  let an = 0;
  return {
    simdi: () => an,
    bekle: async (ms) => {
      an += ms;
    },
    bekleyen: () => olaylar.filter(([t]) => t <= an).at(-1)?.[1] ?? 0,
  };
}

test('#1078 KK2: istek sayacı biten, düşen, yönlenen istekleri ve kapanan sayfayı doğru sayar', () => {
  const sayac = istekSayaci();
  const p1 = new EventEmitter();
  const p2 = new EventEmitter();
  sayac.dinle(p1);
  sayac.dinle(p2);
  const [a, b, c, d] = [{}, {}, {}, {}];
  p1.emit('request', a);
  p1.emit('request', b);
  assert.equal(sayac.bekleyen(), 2);
  p1.emit('requestfinished', a);
  p1.emit('requestfailed', b);
  assert.equal(sayac.bekleyen(), 0);
  // Yönlendirme: eski istek biter, yenisi başlar.
  p1.emit('request', c);
  p1.emit('requestfinished', c);
  p1.emit('request', d);
  assert.equal(sayac.bekleyen(), 1);
  // Eşsiz bitiş olayı gerçek bekleyeni silmez.
  p1.emit('requestfinished', {});
  assert.equal(sayac.bekleyen(), 1);
  // İkinci sayfa açık istekle kapanır: bitiş olayı gelmese de sayılmaz.
  p2.emit('request', {});
  assert.equal(sayac.bekleyen(), 2);
  p2.emit('close');
  assert.equal(sayac.bekleyen(), 1);
  p1.emit('requestfinished', d);
  assert.equal(sayac.bekleyen(), 0);
});

test('#1078 KK2: adım sonu ağ boşalana dek bekler, en çok 1 sn; boş ağda eski 150 ms', async () => {
  // Boş ağ: eski sabit bekleme kadar (150 ms).
  assert.deepEqual(await agBosalinca(sahteAg([])), { bosaldi: true, ms: 150 });
  // Geç yanıt 600 ms'de geliyor: hatası bu adımda kalsın diye o gelene dek, sonra 150 ms sessizlik.
  assert.deepEqual(await agBosalinca(sahteAg([[0, 1], [600, 0]])), { bosaldi: true, ms: 750 });
  // Arada yeni istek: sessizlik sayacı baştan.
  assert.deepEqual(await agBosalinca(sahteAg([[0, 0], [100, 1], [300, 0]])), { bosaldi: true, ms: 450 });
  // Hiç boşalmayan ağ (karo akışı, açık istek): 1 sn'de biter, adım düşmez.
  assert.deepEqual(await agBosalinca(sahteAg([[0, 2]])), { bosaldi: false, ms: 1000 });
  // Son sessizlik sınırı aşsa da 1 sn'de kesilir.
  assert.deepEqual(await agBosalinca(sahteAg([[0, 1], [950, 0]])), { bosaldi: false, ms: 1000 });
});

// #1021 (koşu 8): web'de `accessibilityState.selected` DOM'a aria-selected olarak yazılmaz; seçim görünümden okunur.
const SECILI = 'koyu kalın|çizgi';
const DUZ = 'gri orta|şeffaf';
const d = (imza, secili = null) => ({ secili, imza });

test('adım 24: seçili kategori sekmesi aria-selected varsa ondan, yoksa görünümü ayrılan tek sekmeden', () => {
  assert.equal(seciliSekme([d(DUZ, 'false'), d(DUZ, 'true'), d(DUZ, 'false')]), 1);
  assert.equal(seciliSekme([d(DUZ, 'false'), d(DUZ, 'false')]), null);
  assert.equal(seciliSekme([d(SECILI), d(DUZ), d(DUZ), d(DUZ)]), 0);
  assert.equal(seciliSekme([d(DUZ), d(DUZ), d(SECILI)]), 2);
  // İki sekmede, hepsi aynı görünümde ya da üç ayrı görünümde bilinmez.
  assert.equal(seciliSekme([d(SECILI), d(DUZ)]), null);
  assert.equal(seciliSekme([d(DUZ), d(DUZ), d(DUZ)]), null);
  assert.equal(seciliSekme([d(SECILI), d(DUZ), d('başka')]), null);
});

test('adım 24 ve 31: dokunulan sekme seçili görünümü alırsa tamam; ürün tepki vermezse hata kalır', () => {
  const once = [d(SECILI), d(DUZ), d(DUZ)];
  assert.equal(secimGecti(once, [d(DUZ), d(SECILI), d(DUZ)], 1, 0).tamam, true);
  // Dokunuş seçimi değiştirmedi (ürün hatası): adım hata.
  const degismedi = secimGecti(once, once, 1, 0);
  assert.equal(degismedi.tamam, false);
  assert.match(degismedi.neden, /değişmedi/);
  // İkisi birden seçili görünüyor.
  assert.equal(secimGecti(once, [d(SECILI), d(SECILI), d(DUZ)], 1, 0).tamam, false);
  // Başka bir görünüme geçti ama seçili görünüm değil.
  assert.equal(secimGecti(once, [d(DUZ), d('basılı'), d(DUZ)], 1, 0).tamam, false);
  // Sekme sayısı değişti ya da önceki seçili bilinmiyor.
  assert.equal(secimGecti(once, [d(DUZ), d(SECILI)], 1, 0).tamam, false);
  assert.equal(secimGecti(once, [d(DUZ), d(SECILI), d(DUZ)], 1, null).tamam, false);
  // Çanta (2 sekme, Benim çantam önce seçili): "Ortak liste (0)" adı sayıdan bağımsız; görünüm yer değiştirir.
  assert.equal(secimGecti([d(SECILI), d(DUZ)], [d(DUZ), d(SECILI)], 1, 0).tamam, true);
  // Öznitelik varsa o okunur.
  assert.equal(secimGecti([d(DUZ, 'true'), d(DUZ, 'false')], [d(DUZ, 'false'), d(DUZ, 'true')], 1, 0).tamam, true);
  assert.equal(secimGecti([d(DUZ, 'true'), d(DUZ, 'false')], [d(DUZ, 'true'), d(DUZ, 'false')], 1, 0).tamam, false);
});

test('koşu 8 senaryosunun kullandığı metinler tr.json\'da', () => {
  for (const m of [tr.davet.onay.baslik, tr.davet.onay.gonder, tr.canta.esyaEkle, tr.canta.ortak.bosEkle, tr.canta.ortak.ekle, tr.canta.hizli.yerTutucu, tr.canta.geri, tr.genel.geri, tr.plan.baslik, tr.planV13.geri]) {
    assert.equal(typeof m, 'string');
    assert.ok(m.length > 0);
  }
  assert.match(tr.canta.v28.sekmeOrtak, /\{n\}/);
});

// #1056 KK4: sihirbaz haritası "Tüm Bolu" ≥ 20 yer, ≥ 4 ilçe. İlçeler il listesi dosyasından (kendi içeriğimiz).
const bolu = JSON.parse(readFileSync(new URL('../icerik/iller/bolu.json', import.meta.url), 'utf8'));
const BOLU_ILCE = new Map(bolu.oneriler.filter((o) => o.place_id).map((o) => [o.place_id, o.ilce ?? null]));
const tumIl = (n, satirlar, il = 'Bolu') => tumIlKaniti({ hapMetni: `Tüm ${il} · ${n}`, sablon: tr.kesfet.v24.tumIl, il, satirlar, ilceler: BOLU_ILCE });

test('#1056 KK4: Bolu il dosyasının bütün satırları okunursa ≥ 20 yer, ≥ 4 ilçe; not yalnız sayı taşır', () => {
  const ids = [...BOLU_ILCE.keys()];
  const s = tumIl(ids.length, ids);
  assert.equal(s.tamam, true, s.metin);
  assert.equal(s.sayi, ids.length);
  assert.ok(s.sayi >= 20 && s.ilce >= 4);
  assert.equal(s.metin, `Tüm Bolu · ${ids.length}: ${s.ilce} ilçeden yer`);
  // Not yer adı ya da kimlik taşımaz (ozet.json herkese açık dalda).
  for (const id of ids) assert.ok(!s.metin.includes(id));
  for (const o of bolu.oneriler) assert.ok(!s.metin.includes(o.ad));
});

test('#1056 KK4: ilçe yerleri süzülürse (yalnız Merkez) ya da 20 yerden azsa adım hata', () => {
  const merkez = [...BOLU_ILCE].filter(([, ilce]) => ilce === 'Merkez').map(([id]) => id);
  const s = tumIl(merkez.length, merkez);
  assert.equal(s.tamam, false);
  assert.match(s.metin, /^KK4: 20 yerden az, 4 ilçeden az · /);
  const az = [...BOLU_ILCE.keys()].slice(0, 12);
  assert.equal(tumIl(12, az).tamam, false);
  // Hap 46 diyor ama liste yalnız Merkez'i gösteriyor: yine hata (ilçe şartı listede okunan satırlardan).
  const yalniz = tumIl(46, merkez);
  assert.equal(yalniz.tamam, false);
  assert.match(yalniz.metin, /4 ilçeden az/);
  assert.match(yalniz.metin, /UYARI: listede yalnız \d+\/46 satır okunabildi/);
  // Kısa liste tek başına düşürmez (yanlış alarm riski) ama notta uyarı olarak kalır.
  const ids = [...BOLU_ILCE.keys()];
  const kisa = tumIl(ids.length + 5, ids);
  assert.equal(kisa.tamam, true);
  assert.match(kisa.metin, new RegExp(`UYARI: listede yalnız ${ids.length}/${ids.length + 5} satır`));
});

test('#1056 KK4: hap okunamazsa ya da başka ilin hapıysa hata; il dosyasında olmayan kimlik ilçe saymaz, notta yazar', () => {
  const ids = [...BOLU_ILCE.keys()];
  assert.equal(tumIlKaniti({ hapMetni: '', sablon: tr.kesfet.v24.tumIl, il: 'Bolu', satirlar: ids, ilceler: BOLU_ILCE }).tamam, false);
  assert.equal(tumIlKaniti({ hapMetni: `Tüm Düzce · ${ids.length}`, sablon: tr.kesfet.v24.tumIl, il: 'Bolu', satirlar: ids, ilceler: BOLU_ILCE }).sayi, null);
  const s = tumIl(ids.length + 2, [...ids, 'yeni-1', 'yeni-2', 'yeni-1']);
  assert.equal(s.tamam, true);
  assert.match(s.metin, /\(2 satırın ilçesi il dosyasında yok\)$/);
});

test('#1159 KK3: yalnız test eşyası adları, kullanıcının token\'ıyla silinir', async () => {
  const cagrilar = [];
  const f = async (url, secenek = {}) => {
    cagrilar.push({ url: new URL(url), secenek });
    return { ok: true, status: 200, json: async () => [{ id: 'e1' }] };
  };
  const n = await testEsyalariniSil({ taban: 'https://p.supabase.co', anon: 'anon', token: 'kullanici-tokeni', userId: 'u1' }, f);
  assert.equal(n, 1);
  assert.equal(cagrilar.length, 1);
  const { url, secenek } = cagrilar[0];
  assert.equal(secenek.method, 'DELETE');
  assert.equal(url.pathname, '/rest/v1/esyalar');
  assert.equal(url.searchParams.get('user_id'), 'eq.u1');
  assert.equal(url.searchParams.get('ad'), `in.(${TEST_ESYALARI.map((a) => `"${a}"`).join(',')})`);
  assert.equal(secenek.headers.authorization, 'Bearer kullanici-tokeni');
  assert.deepEqual(TEST_ESYALARI, ['Test şarj kablosu']);
});

test('#1159 KK3: eşya silme düşerse null (koşu sürer)', async () => {
  const f = async () => ({ ok: false, status: 500, json: async () => ({}) });
  assert.equal(await testEsyalariniSil({ taban: 'https://p.supabase.co', anon: 'a', token: 't', userId: 'u1' }, f), null);
});

test('#1159 KK3: kullanıcı kimliği yoksa istek atılmaz (süzgeçsiz silme yok)', async () => {
  let cagri = 0;
  const f = async () => {
    cagri += 1;
    return { ok: true, status: 200, json: async () => [] };
  };
  for (const userId of [undefined, '', null]) assert.equal(await testEsyalariniSil({ taban: 'https://p.supabase.co', anon: 'a', token: 't', userId }, f), null);
  assert.equal(cagri, 0);
});

test('#1159 KK3: senaryonun eklediği test eşyası silinecekler listesinde', () => {
  const senaryo = readFileSync(fileURLToPath(new URL('../e2e/test-kullanicisi/senaryolar.spec.ts', import.meta.url)), 'utf8');
  for (const ad of TEST_ESYALARI) assert.ok(senaryo.includes(`esyaEkle('${ad}'`), ad);
});

// #1448 KK1 · KK4: "Kur" adımının zemin süresi başlıktan `tilesloaded`a; 1,5 sn'yi aşan ya da hiç gelmeyen zemin "geç".
test('zemin süresi başlıktan ölçülür; sınırı aşan ya da gelmeyen zemin geçtir', () => {
  assert.deepEqual(zeminSonucu({ once: 0, baslik: 1000, isaret: { sayi: 1, son: 1420.4 } }), { zemin_ms: 420, zemin: 'zamaninda' });
  assert.deepEqual(zeminSonucu({ once: 0, baslik: 1000, isaret: { sayi: 1, son: 2500 } }), { zemin_ms: 1500, zemin: 'zamaninda' });
  assert.deepEqual(zeminSonucu({ once: 0, baslik: 1000, isaret: { sayi: 2, son: 3300 } }), { zemin_ms: 2300, zemin: 'gec' });
  // Başlıktan önce gelen zemin 0 ms (ön yükleme ve karolar başlıktan önce bitti).
  assert.deepEqual(zeminSonucu({ once: 0, baslik: 1000, isaret: { sayi: 1, son: 900 } }), { zemin_ms: 0, zemin: 'zamaninda' });
  // Dokunuştan sonra yeni işaret yok (önceki haritanın zemini sayılmaz) ya da işaret hiç yok.
  assert.deepEqual(zeminSonucu({ once: 3, baslik: 1000, isaret: { sayi: 3, son: 1100 } }), { zemin_ms: null, zemin: 'gec' });
  assert.deepEqual(zeminSonucu({ once: 0, baslik: 1000, isaret: null }), { zemin_ms: null, zemin: 'gec' });
});

// #1466 KK3: sığdırmadan sonra gelen ikinci `tilesloaded` süreyi uzatmaz; süre ilk olaydan.
test('iki olaylı zeminde süre ilk olaydan hesaplanır', () => {
  assert.deepEqual(zeminSonucu({ once: 0, baslik: 1000, isaret: { sayi: 2, ilk: 1400, son: 2900 } }), { zemin_ms: 400, zemin: 'zamaninda' });
  // Önceki haritanın olayları sayılmaz (`once`); ilk an dokunuştan sonraki ilk olay.
  assert.deepEqual(zeminSonucu({ once: 3, baslik: 1000, isaret: { sayi: 5, ilk: 1200, son: 2600 } }), { zemin_ms: 200, zemin: 'zamaninda' });
  // İlk olay da geçse geç.
  assert.deepEqual(zeminSonucu({ once: 0, baslik: 1000, isaret: { sayi: 2, ilk: 2600, son: 3000 } }), { zemin_ms: 1600, zemin: 'gec' });
});

// #1504 KK1: dokunuştan sihirbazın açılma çağrısına; işaret dokunuştan sonra artmadıysa süre yok (uydurulmaz).
test('#1504 cozum_ms sihirbaz işaretinden; yeni işaret yoksa boş', () => {
  assert.equal(cozumSuresi({ once: 0, t0: 1000, isaret: { sayi: 1, son: 1042.6 } }), 43);
  assert.equal(cozumSuresi({ once: 2, t0: 1000, isaret: { sayi: 3, son: 5369 } }), 4369);
  assert.equal(cozumSuresi({ once: 1, t0: 1000, isaret: { sayi: 1, son: 900 } }), null);
  assert.equal(cozumSuresi({ once: 0, t0: 1000, isaret: null }), null);
});

// #1504 KK3: adımdaki Google isteği yalnız sayı olarak nota.
test('#1504 adımın Google isteği farkı yalnız sayı taşır', () => {
  const once = { maps_js: 1, places: 0, rota: 0, otomatik_tamamlama: 0, diger_fonksiyon: 0 };
  assert.equal(googleFarki(once, { ...once, places: 1, otomatik_tamamlama: 1 }), 'Google isteği: places 1, otomatik_tamamlama 1');
  assert.equal(googleFarki(once, { ...once }), 'Google isteği yok');
});
