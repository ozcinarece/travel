// #1088 KK1a (test kullanıcısı koşu 28, adım 31): Plan › gün haritası › Diğer › Günü kaldır ile gün menüsü (`GunMenusuSayfasi`) açıkken
// arkadaki durak listesi ve sabit "+ Durak ekle" menü açılmadan önceki halle aynı kalır (kanvas `Plan_v31_GunKaldir`: liste tam, düğme
// altta sabit). Koşu 28'de düğme ekranın ortasına çıkmış, liste 2. durakta kesilmişti. Web, 390×844 dokunmatik (test kullanıcısının
// telefonu). Supabase taklit (sihirbazTaklidi.ts + 5 duraklı 1. gün); harita anahtarı yok. Durak adları bizim içeriğimizden
// (icerik/iller/bolu.json), kimlik ve konumlar sentetik. `E2E_EKRAN=klasör` verilirse önce/sonra görüntüleri oraya yazılır.
import { expect, test, type Page } from '@playwright/test';

import tr from '../src/i18n/tr.json';
import { ilListesi, senaryoTaklidi, TRIP } from './sihirbazTaklidi';
import { SUPABASE } from './supabaseTaklidi';
import { TELEFON } from './test-kullanicisi/cihaz';

test.use({ ...TELEFON });

const DURAK = 5;
const EKRAN = process.env.E2E_EKRAN;

/** 1. güne `DURAK` durak (60 dk). Kimlikler `ilListesi`nin `test-yer-{sıra}` kimlikleri: adlar il listesinden gelir. */
async function planVerisi(page: Page) {
  const simdi = new Date().toISOString();
  const yerler = Array.from({ length: DURAK }, (_, i) => ({ id: `p-${i + 1}`, trip_id: TRIP, place_id: `test-yer-${i + 1}`, primary_type: 'museum', lat: 40.73 + i * 0.002, lng: 31.6 + i * 0.002, google_fetched_at: simdi, default_minutes: 60, added_by: null, note: null, created_at: simdi }));
  const duraklar = yerler.map((y, i) => ({ id: `s-${i + 1}`, trip_id: TRIP, day_id: 'gun-1', place_ref: y.id, order_key: `a${i}`, minutes: 60, arrived_at: null, arrived_by: null, completed_at: null, completed_by: null, auto_completed: false, skipped: false }));
  // Sonra kurulan yönlendirme önce çalışır: yalnız bu iki okuma; gerisi senaryoTaklidi'ne düşer.
  await page.route(`${SUPABASE}/rest/v1/**`, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const yol = new URL(route.request().url()).pathname.replace('/rest/v1/', '');
    const govde = yol === 'places' ? yerler : yol === 'stops' ? duraklar : null;
    if (!govde) return route.fallback();
    return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(govde) });
  });
}

/** Öğe art arda 8 karede yerinde durana kadar bekler (panel ve menü geçişi bitsin); kutusunu döner. */
async function oturmus(page: Page, testId: string) {
  return page.evaluate(async (id) => {
    const el = [...document.querySelectorAll(`[data-testid="${id}"]`)].find((e) => e.getBoundingClientRect().height > 0)!;
    let son = '';
    let ayni = 0;
    for (let i = 0; i < 300 && ayni < 8; i += 1) {
      await new Promise((r) => requestAnimationFrame(r));
      const r = el.getBoundingClientRect();
      const k = `${Math.round(r.top)},${Math.round(r.height)}`;
      ayni = k === son ? ayni + 1 : 0;
      son = k;
    }
    const r = el.getBoundingClientRect();
    return { ust: r.top, alt: r.bottom };
  }, testId);
}

/**
 * Durak listesinin kaydırma kabı (ilk durak yuvasının kırpan ilk atası): koşu 28'de satırlar yerinde kalıp kap kısalıyor, altı boş
 * kalıyordu. `boundingBox()` kırpmayı görmez; kabın kendisi ölçülür.
 */
async function listeKabi(page: Page) {
  return page.evaluate(() => {
    let el = document.querySelector('[data-testid="siraYuva:s-1"]')?.parentElement ?? null;
    while (el && !['auto', 'scroll', 'hidden'].includes(getComputedStyle(el).overflowY)) el = el.parentElement;
    if (!el) throw new Error('durak listesinin kaydırma kabı yok');
    const r = el.getBoundingClientRect();
    return { ust: r.top, alt: r.bottom };
  });
}

test('#1088 KK1a: gün menüsü açıkken arkadaki liste ve "+ Durak ekle" yerinde kalır', async ({ page }) => {
  await senaryoTaklidi(page, ilListesi(() => false));
  await planVerisi(page);
  const adlar = ilListesi(() => false);
  const ad = (n: number) => adlar.find((y) => y.place_id === `test-yer-${n}`)!.ad;

  await page.goto(`/seyahat/${TRIP}/program`);
  const gun1 = page.getByText(/^1\. gün · /).first();
  await gun1.waitFor({ timeout: 30_000 });
  await gun1.tap();
  const dugme = page.getByTestId('durakEkleDugmesi').filter({ visible: true }).first();
  await expect(dugme).toBeVisible({ timeout: 20_000 });
  const satir = (n: number) => page.getByText(ad(n), { exact: true }).filter({ visible: true }).first();
  await expect(satir(2)).toBeVisible();

  const dugmeOnce = await oturmus(page, 'durakEkleDugmesi');
  const satirOnce = await Promise.all([1, 2, 3].map(async (n) => (await satir(n).boundingBox())!.y));
  const kapOnce = await listeKabi(page);
  // Liste kabı düğmeye kadar iner (araya yalnız 8 pt boşluk).
  expect(dugmeOnce.ust - kapOnce.alt).toBeLessThan(16);
  // Düğme altta sabit: alt menünün hemen üstünde (ekranın alt çeyreğinde), ortada değil.
  expect(dugmeOnce.alt).toBeGreaterThan(TELEFON.viewport.height * 0.75);
  // Liste düğmeye kadar dolu: 3. durak düğmenin üstünde görünür (koşu 28'de liste 2. durakta kesiliyordu).
  expect(satirOnce[2]).toBeLessThan(dugmeOnce.ust);
  if (EKRAN) await page.screenshot({ path: `${EKRAN}/1088-gun-menusu-once-390.png` });

  await page.getByRole('button', { name: tr.program.diger, exact: true }).filter({ visible: true }).first().tap();
  await page.getByRole('button', { name: tr.gunler.gunuKaldir, exact: true }).filter({ visible: true }).last().tap();
  await expect(page.getByRole('button', { name: tr.gunMenusu.kaldir }).filter({ visible: true }).last()).toBeVisible({ timeout: 5_000 });

  const dugmeSonra = await oturmus(page, 'durakEkleDugmesi');
  const satirSonra = await Promise.all([1, 2, 3].map(async (n) => (await satir(n).boundingBox())!.y));
  const kapSonra = await listeKabi(page);
  expect(Math.abs(dugmeSonra.ust - dugmeOnce.ust)).toBeLessThan(1);
  expect(Math.abs(dugmeSonra.alt - dugmeOnce.alt)).toBeLessThan(1);
  satirSonra.forEach((y, i) => expect(Math.abs(y - satirOnce[i])).toBeLessThan(1));
  expect(Math.abs(kapSonra.ust - kapOnce.ust)).toBeLessThan(1);
  expect(Math.abs(kapSonra.alt - kapOnce.alt)).toBeLessThan(1);
  if (EKRAN) await page.screenshot({ path: `${EKRAN}/1088-gun-menusu-acik-390.png` });
});
