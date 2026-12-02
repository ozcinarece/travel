// node --test scripts/test-kullanicisi.test.mjs (CI `uygulama` işinde çalışır) — #995 giriş betiğinin saf yardımcıları.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { depoAnahtari, oturumParcasi } from './test-kullanicisi.mjs';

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
