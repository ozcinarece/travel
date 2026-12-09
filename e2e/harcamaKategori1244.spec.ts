// #1244 KK2: harcama formunda kategori çiplerinin seçili hali web'de ekran okuyucuya duyurulur. react-native-web
// `accessibilityState`'i yok sayar; çip `aria-pressed` taşır. Seçimden önce ve sonra hem DOM özniteliği hem Chromium'un
// erişilebilirlik ağacındaki "pressed" durumu sınanır. Supabase taklit (supabaseTaklidi.ts); sentetik seyahat, Google verisi yok.
// `HARCAMA_1244_KANIT=<klasör>` verilirse önce/sonra erişilebilirlik ağacı oraya yazılır.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import tr from '../src/i18n/tr.json';
import { DEPO_ANAHTARI, oturum, SEYAHAT, SUPABASE, supabaseTaklidi } from './supabaseTaklidi';

const BEN = oturum().user.id;

const SEYAHAT_SATIRI = {
  id: SEYAHAT,
  name: 'Test · harcama-1244',
  city_label: 'Eskişehir',
  country_code: 'TR',
  lat: null,
  lng: null,
  city_place_id: null,
  tz: 'Europe/Istanbul',
  start_date: '2026-12-12',
  end_date: '2026-12-13',
  day_start: '09:00:00',
  day_end: '21:00:00',
  invite_token: 'Ab3dE5gH',
  kaynak_paylasim: null,
};
const UYELER = [{ trip_id: SEYAHAT, user_id: BEN, guest: false, display_name: 'Test Kişi', role: 'owner', joined_at: '2026-11-01T00:00:00Z' }];

const json = (govde: unknown) => ({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(govde) });

test.use({ viewport: { width: 390, height: 844 } });

async function yeniHarcama(page: Page) {
  await supabaseTaklidi(page);
  await page.route(`${SUPABASE}/rest/v1/trips*`, (r) => {
    if (r.request().method() !== 'GET') return r.fallback();
    const tek = (r.request().headers()['accept'] ?? '').includes('vnd.pgrst.object');
    return r.fulfill(json(tek ? SEYAHAT_SATIRI : [SEYAHAT_SATIRI]));
  });
  await page.route(`${SUPABASE}/rest/v1/members*`, (r) => (r.request().method() === 'GET' ? r.fulfill(json(UYELER)) : r.fallback()));
  await page.route(`${SUPABASE}/rest/v1/harcamalar*`, (r) => (r.request().method() === 'GET' ? r.fulfill(json([])) : r.fallback()));
  const o = oturum();
  await page.addInitScript(([anahtar, deger]) => window.localStorage.setItem(anahtar, deger), [DEPO_ANAHTARI, JSON.stringify(o)] as const);
  await page.goto(`/seyahat/${SEYAHAT}/harcama`);
  const ekle = page.getByRole('button', { name: tr.harcama.ekle, exact: true });
  await expect(ekle).toBeVisible({ timeout: 45_000 });
  await ekle.tap();
  await expect(page.getByTestId('harcama-kategori-seridi')).toBeVisible();
}

/** Chromium'un ekran okuyucuya verdiği ağaç (CDP): şeritteki düğmelerin adı ve "pressed" durumu. */
async function ciplerAgaci(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Accessibility.enable');
  const { nodes } = await cdp.send('Accessibility.getFullAXTree', {});
  await cdp.detach();
  const adlar = new Set(Object.values(tr.harcama.kategori));
  return nodes
    .filter((n) => !n.ignored && n.role?.value === 'button' && adlar.has(String(n.name?.value ?? '')))
    .map((n) => `- button "${n.name?.value}" pressed=${n.properties?.find((p) => p.name === 'pressed')?.value.value ?? 'yok'}`)
    .join('\n');
}

test('kategori çipinin seçili hali web ekran okuyucuda duyurulur; seçim değişince durum da değişir (#1244 KK2)', async ({ page }) => {
  await yeniHarcama(page);
  const cip = (kat: keyof typeof tr.harcama.kategori) => page.getByTestId(`kategori-cip-${kat}`);

  // Önce: yeni harcamada varsayılan Diğer basılı, diğerleri değil.
  await expect(cip('diger')).toHaveAttribute('aria-pressed', 'true');
  for (const kat of ['yemek', 'ulasim', 'konaklama', 'bilet'] as const) await expect(cip(kat)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: tr.harcama.kategori.diger, exact: true, pressed: true })).toHaveCount(1);
  const once = await ciplerAgaci(page);
  expect(once).toContain(`button "${tr.harcama.kategori.diger}" pressed=true`);
  expect(once).toContain(`button "${tr.harcama.kategori.yemek}" pressed=false`);

  // Sonra: Yemek seçilir; Yemek basılı, Diğer artık değil.
  await cip('yemek').tap();
  await expect(cip('yemek')).toHaveAttribute('aria-pressed', 'true');
  await expect(cip('diger')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: tr.harcama.kategori.yemek, exact: true, pressed: true })).toHaveCount(1);
  await expect(page.getByRole('button', { name: tr.harcama.kategori.diger, exact: true, pressed: false })).toHaveCount(1);
  const sonra = await ciplerAgaci(page);
  expect(sonra).toContain(`button "${tr.harcama.kategori.yemek}" pressed=true`);
  expect(sonra).toContain(`button "${tr.harcama.kategori.diger}" pressed=false`);

  if (process.env.HARCAMA_1244_KANIT) {
    mkdirSync(process.env.HARCAMA_1244_KANIT, { recursive: true });
    writeFileSync(join(process.env.HARCAMA_1244_KANIT, 'cip-agaci.txt'), `# önce\n${once}\n\n# Yemek seçildikten sonra\n${sonra}\n`);
  }
});
