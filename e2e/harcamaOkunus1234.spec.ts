// #1234 KK2 · KK5: web'de ekran okuyucu. `accessibilityElementsHidden` / `importantForAccessibility` react-native-web'de
// etkisiz; salt-okunur tutar ("Tutar: 60 euro") ve kur satırı tek öğe okunmalı, içteki alan ve "€ EUR" ayrıca okunmamalı.
// Ödeyen düğmesi seçim listesinin açık olup olmadığını `aria-expanded` ile söyler. Supabase taklit (supabaseTaklidi.ts);
// sentetik seyahat, Google verisi yok. `HARCAMA_1234_KANIT=<klasör>` verilirse erişilebilirlik ağacı ve görüntü oraya yazılır.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import tr from '../src/i18n/tr.json';
import { DEPO_ANAHTARI, oturum, SEYAHAT, SUPABASE, supabaseTaklidi } from './supabaseTaklidi';

const BEN = oturum().user.id;
const ARKADAS = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';

const SEYAHAT_SATIRI = {
  id: SEYAHAT,
  name: 'Test · harcama-1234',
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
// Ben üyeyim (sahip değil): Deneme'nin harcaması salt-okunur açılır.
const UYELER = [
  { trip_id: SEYAHAT, user_id: BEN, guest: false, display_name: 'Test Kişi', role: 'member', joined_at: '2026-11-01T00:00:00Z' },
  { trip_id: SEYAHAT, user_id: ARKADAS, guest: false, display_name: 'Deneme', role: 'owner', joined_at: '2026-11-02T00:00:00Z' },
];
/** Kanvas 25f-C örneği: 60 € · 1 € = 50 ₺ → 3.000 ₺, ikiye eşit. */
const HARCAMA = {
  id: 'cccccccc-dddd-4eee-8fff-000000001234',
  trip_id: SEYAHAT,
  aciklama: 'Tekne turu',
  tutar_kurus: 6000,
  para_birimi: 'EUR',
  tl_kurus: 300000,
  kategori: 'bilet',
  odeyen_id: ARKADAS,
  stop_id: null,
  fis_yolu: null,
  olusturan: ARKADAS,
  bolusum_modu: 'esit',
  created_at: '2026-12-12T10:00:00Z',
  updated_at: '2026-12-12T10:00:00Z',
  harcama_paylari: [
    { user_id: BEN, pay_kurus: 150000, pay_sayisi: null },
    { user_id: ARKADAS, pay_kurus: 150000, pay_sayisi: null },
  ],
};

const json = (govde: unknown) => ({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(govde) });

test.use({ viewport: { width: 390, height: 844 } });

async function harcamaSekmesi(page: Page) {
  await supabaseTaklidi(page);
  await page.route(`${SUPABASE}/rest/v1/trips*`, (r) => {
    if (r.request().method() !== 'GET') return r.fallback();
    const tek = (r.request().headers()['accept'] ?? '').includes('vnd.pgrst.object');
    return r.fulfill(json(tek ? SEYAHAT_SATIRI : [SEYAHAT_SATIRI]));
  });
  await page.route(`${SUPABASE}/rest/v1/members*`, (r) => (r.request().method() === 'GET' ? r.fulfill(json(UYELER)) : r.fallback()));
  await page.route(`${SUPABASE}/rest/v1/harcamalar*`, (r) => (r.request().method() === 'GET' ? r.fulfill(json([HARCAMA])) : r.fallback()));
  const o = oturum();
  await page.addInitScript(([anahtar, deger]) => window.localStorage.setItem(anahtar, deger), [DEPO_ANAHTARI, JSON.stringify(o)] as const);
  await page.goto(`/seyahat/${SEYAHAT}/harcama`);
  const ekle = page.getByRole('button', { name: tr.harcama.ekle, exact: true });
  await expect(ekle).toBeVisible({ timeout: 45_000 });
  return ekle;
}

/** Chromium'un ekran okuyucuya verdiği ağaç (CDP): yok sayılmayan düğümlerin rolü ve adı, girintili. */
async function tarayiciAgaci(page: Page, testId: string) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('Accessibility.enable');
  const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: `[data-testid="${testId}"]` });
  const { nodes } = await cdp.send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false });
  const kok = nodes[0];
  const tum = (await cdp.send('Accessibility.getFullAXTree', {})).nodes;
  const ile = new Map(tum.map((n) => [n.nodeId, n]));
  const satirlar: string[] = [];
  const gez = (id: string, derinlik: number) => {
    const n = ile.get(id);
    if (!n) return;
    const yeni = n.ignored ? derinlik : derinlik + 1;
    if (!n.ignored) satirlar.push(`${'  '.repeat(derinlik)}- ${n.role?.value ?? '?'}${n.name?.value ? ` "${n.name.value}"` : ''}`);
    for (const c of n.childIds ?? []) gez(c, yeni);
  };
  gez(kok.nodeId, 0);
  await cdp.detach();
  return satirlar.join('\n');
}

test('salt-okunur tutar ve kur satırı web ekran okuyucuda tek öğe; içteki alan ve "€ EUR" okunmaz (#1234 KK2)', async ({ page }) => {
  await harcamaSekmesi(page);
  await page.getByRole('button', { name: /Tekne turu/ }).first().tap();
  const kutu = page.getByTestId('harcama-tutar-kutu');
  await expect(kutu).toBeVisible();
  await page.waitForTimeout(800);

  const tutarAgaci = await tarayiciAgaci(page, 'harcama-tutar-grubu');
  const bolusumAgaci = [await tarayiciAgaci(page, 'harcama-bolusum-salt'), await tarayiciAgaci(page, `kisi-salt-${BEN}`)].join('\n');
  const aria = await page.getByTestId('harcama-form-govde').ariaSnapshot();
  if (process.env.HARCAMA_1234_KANIT) {
    mkdirSync(process.env.HARCAMA_1234_KANIT, { recursive: true });
    writeFileSync(join(process.env.HARCAMA_1234_KANIT, 'tarayici-agaci.txt'), `# harcama-tutar-grubu\n${tutarAgaci}\n\n# bolusum + kisi satiri\n${bolusumAgaci}\n`);
    writeFileSync(join(process.env.HARCAMA_1234_KANIT, 'aria-snapshot.yml'), aria);
    await page.screenshot({ path: join(process.env.HARCAMA_1234_KANIT, 'salt-okunur.png') });
  }

  // Tutar: kutu tek öğe; içteki alan ve "€ EUR" ağaçta yok, okunuş tek metin.
  await expect(page.getByRole('textbox', { name: tr.harcama.form.tutar, exact: true })).toHaveCount(0);
  expect(tutarAgaci).not.toContain('€ EUR');
  expect(tutarAgaci).not.toMatch(/textbox/);
  expect(tutarAgaci).not.toMatch(/StaticText "60"/);
  expect(tutarAgaci).toContain('StaticText "Tutar: 60 euro"');
  // Kur satırı: tek ad, görünen "1 EUR = 50,00 ₺ · ≈ 3.000 ₺" ayrıca okunmaz.
  expect(tutarAgaci).toContain('StaticText "Kur: 1 euro 50 lira, toplam yaklaşık 3.000 lira"');
  expect(tutarAgaci).not.toContain('1 EUR = 50,00');
  // #1178: Bölüşüm ve kişi satırı da tek öğe.
  expect(bolusumAgaci).toContain('StaticText "Bölüşüm, Eşit"');
  expect(bolusumAgaci).toContain('StaticText "Sen, 30 €"');
  // Avatarın adı ("Test Kişi") satırda ayrıca okunmaz.
  expect(bolusumAgaci).not.toContain('Test Kişi');
  // Ödeyen satırı da tek metin; avatarların adı ve "€ EUR" formun hiçbir yerinde ayrıca okunmaz.
  expect(aria).toContain('Ödeyen, Deneme');
  expect(aria).not.toMatch(/€ EUR|"Deneme"|"Test Kişi"/);
  // Okunuş tek satır: harf harf bölünmez (ekran okuyucu satır satır gezerken tek parça).
  expect(tutarAgaci.match(/InlineTextBox/g)?.length ?? 0).toBeLessThanOrEqual(2);
  expect(bolusumAgaci).not.toMatch(/StaticText "(Bölüşüm|Eşit|Sen|30 €)"/);
});

test('Ödeyen düğmesi listenin açık olduğunu aria-expanded ile söyler (#1234 KK5)', async ({ page }) => {
  const ekle = await harcamaSekmesi(page);
  await ekle.tap();
  const dugme = page.getByTestId('harcama-odeyen-dugme');
  await expect(dugme).toHaveAttribute('aria-expanded', 'false');
  await dugme.tap();
  await expect(dugme).toHaveAttribute('aria-expanded', 'true');
  await dugme.tap();
  await expect(dugme).toHaveAttribute('aria-expanded', 'false');
});
