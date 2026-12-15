// #1058 KK1 · KK6 (UX önerileri kanvası r50 `Kur_v39_Nereye`): "Nereye" kutusuna yazınca tek liste, web'de. Supabase taklit
// (supabaseTaklidi.ts); rehberli şehirler, hazır geziler ve il önerileri kendi içeriğimizden (icerik/), Google verisi yok.
// Ekran görüntüleri PR kanıtı: docs/ekran/1058-*.png (390 pt).
import { readFileSync } from 'node:fs';

import { expect, test, type Page } from '@playwright/test';

import tr from '../src/i18n/tr.json';
import { DEPO_ANAHTARI, oturum, SUPABASE, supabaseTaklidi } from './supabaseTaklidi';

const SEHIRLER = [
  { id: 's-bolu', ad: 'Bolu', slug: 'bolu' },
  { id: 's-kap', ad: 'Kapadokya', slug: 'kapadokya' },
  { id: 's-esk', ad: 'Eskişehir', slug: 'eskisehir' },
].map((s) => ({ ...s, kapak_url: null, kapak_atif: null, lat: null, lng: null, google_fetched_at: null, ozet: null, place_id: null, tz: null, ulke_kodu: null, geziler: [{ count: 2 }] }));

const gezi = (id: string, sehir: (typeof SEHIRLER)[number], baslik: string, duraklar: number[], sira: number) => ({
  id,
  sehir_id: sehir.id,
  baslik,
  slug: id,
  kapak_url: null,
  kapak_atif: null,
  ozet: null,
  yazar_ad: null,
  gun_sayisi: duraklar.length,
  mekan_sayisi: duraklar.reduce((a, b) => a + b, 0),
  sira,
  created_at: '2026-11-01T00:00:00Z',
  amaclar: [],
  sehirler: { ad: sehir.ad, slug: sehir.slug, kapak_url: null },
  gezi_gunleri: duraklar.map((n, i) => ({ sira: i + 1, gezi_duraklari: [{ count: n }] })),
});
const [BOLU, KAP, ESK] = SEHIRLER;
const GEZILER = [
  gezi('boluda-iki-gun', BOLU, "Bolu'da iki gün", [5, 4], 1),
  gezi('goynuk-ve-sunnet-golu', BOLU, 'Göynük ve Sünnet Gölü', [6], 2),
  gezi('yedigoller-ve-mengen', BOLU, 'Yedigöller ve Mengen', [5], 3),
  gezi('kapadokyada-bir-gun', KAP, "Kapadokya'da bir gün", [7], 4),
  gezi('kapadokyada-iki-gun', KAP, "Kapadokya'da iki gün", [6, 6], 5),
  gezi('eskisehirde-uc-gun', ESK, "Eskişehir'de üç gün", [5, 5, 4], 6),
];

/** İl önerileri: icerik/iller'deki kendi listemiz (ad ve sıra). Google kimliği gönderilmez: kimlikli satıra sahte `test-yer-N`
 *  (sihirbazTaklidi.ts gibi), kimliksiz satıra null; gizli satır (`gorunur: false`) sunucudaki `gorunur=eq.true` süzgeci gibi düşer (#1546). */
function ilOnerileri(slug: string) {
  try {
    const d = JSON.parse(readFileSync(`icerik/iller/${slug}.json`, 'utf8')) as { oneriler: { sira: number; ad: string; kategori: string; ilce: string | null; place_id?: string | null; gorunur?: boolean }[] };
    return d.oneriler.filter((o) => o.gorunur !== false).map((o) => ({ id: `${slug}-${o.sira}`, sira: o.sira, ad: o.ad, kategori: o.kategori, ilce: o.ilce, merkeze_km: null, neden: null, place_id: o.place_id ? `test-yer-${o.sira}` : null, primary_type: null, lat: null, lng: null, il_listeleri: { yayinda: true } }));
  } catch {
    return [];
  }
}

async function ac(page: Page) {
  await supabaseTaklidi(page);
  const json = (body: unknown) => ({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(body) });
  await page.route(`${SUPABASE}/rest/v1/sehirler*`, (r) => (r.request().method() === 'GET' ? r.fulfill(json(SEHIRLER)) : r.fallback()));
  await page.route(`${SUPABASE}/rest/v1/geziler*`, (r) => (r.request().method() === 'GET' ? r.fulfill(json(GEZILER)) : r.fallback()));
  await page.route(`${SUPABASE}/rest/v1/il_oneriler*`, (r) => {
    if (r.request().method() !== 'GET') return r.fallback();
    const slug = (new URL(r.request().url()).searchParams.get('il_slug') ?? '').replace(/^eq\./, '');
    return r.fulfill(json(ilOnerileri(slug)));
  });
  await page.addInitScript(([anahtar, deger]) => window.localStorage.setItem(anahtar, deger), [DEPO_ANAHTARI, JSON.stringify(oturum())] as const);
  await page.goto('/');
  await expect(page.getByTestId('kesfet-kapsayici')).toHaveAttribute('aria-busy', 'false', { timeout: 45_000 });
  await page.getByTestId('ana-arama-alani').tap();
}

const yaz = async (page: Page, metin: string) => {
  const kutu = page.getByLabel(tr.geziKur.sehirEtiket, { exact: true }).filter({ visible: true });
  await kutu.tap();
  await kutu.pressSequentially(metin, { delay: 30 });
};

test.use({ viewport: { width: 390, height: 844 } });

test('"Bolu": vurgulu il satırı ve BOLU İÇİN HAZIR GEZİLER; ara satır yok', async ({ page }) => {
  await ac(page);
  await yaz(page, 'Bolu');
  const ilk = page.getByTestId('nereye-satir-0');
  await expect(ilk.getByText(/^İl · 43 öneri · /)).toBeVisible({ timeout: 10_000 });
  await expect(ilk.getByText(tr.geziKur.nereye.sec)).toBeVisible();
  await expect(page.getByText('BOLU İÇİN HAZIR GEZİLER')).toBeVisible();
  await expect(page.getByTestId('nereye-hazirlar').getByText(tr.geziKur.nereye.gor)).toHaveCount(3);
  await expect(page.getByTestId('kendi-rota').filter({ visible: true })).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'docs/ekran/1058-1-bolu-390.png' });
});

test('"Kap": Kapadokya bölge satırı ve KAPADOKYA İÇİN HAZIR GEZİLER', async ({ page }) => {
  await ac(page);
  await yaz(page, 'Kap');
  await expect(page.getByTestId('nereye-satir-0').getByText('Nevşehir · bölge')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('KAPADOKYA İÇİN HAZIR GEZİLER')).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'docs/ekran/1058-2-kapadokya-390.png' });
});

test('hazır gezisi olmayan il ("Adana"): satır var, hazır geziler bölümü yok', async ({ page }) => {
  await ac(page);
  await yaz(page, 'Adana');
  await expect(page.getByTestId('nereye-satir-0').getByText(/^İl · \d+ öneri · /)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('nereye-hazirlar')).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'docs/ekran/1058-3-hazirsiz-il-390.png' });
});
