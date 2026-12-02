// node --test scripts/test-kullanicisi.test.mjs (CI `uygulama` işinde çalışır) — #995 giriş betiğinin saf yardımcıları.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { depoAnahtari, oturumParcasi, profilHazirla, testEpostasiMi } from './test-kullanicisi.mjs';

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
