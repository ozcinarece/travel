// #1143 (test kullanıcısı koşu 8): web'de Harcama ekle formu açılınca kaydırılabilir bölüm sola kayıyordu. Tutar kutusu
// (36 px yazı) tarayıcının varsayılan genişliğiyle satıra sığmıyor, otomatik odak gövdeyi yatay kaydırıyordu; çevresinde de
// tarayıcının köşeli siyah odak çizgisi vardı. Supabase taklit (supabaseTaklidi.ts); sentetik seyahat, Google verisi yok.
import { expect, test, type Page } from '@playwright/test';

import tr from '../src/i18n/tr.json';
import { DEPO_ANAHTARI, oturum, SEYAHAT, SUPABASE, supabaseTaklidi } from './supabaseTaklidi';

const BEN = oturum().user.id;
const ARKADAS = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';

const SEYAHAT_SATIRI = {
  id: SEYAHAT,
  name: 'Test · harcama-1143',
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
const UYELER = [
  { trip_id: SEYAHAT, user_id: BEN, guest: false, display_name: 'Test Kişi', role: 'owner', joined_at: '2026-11-01T00:00:00Z' },
  { trip_id: SEYAHAT, user_id: ARKADAS, guest: false, display_name: 'Deneme', role: 'member', joined_at: '2026-11-02T00:00:00Z' },
];

const json = (govde: unknown) => ({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(govde) });

// Koşu 8'in ekranı (Pixel 7'nin 412 px'i yerine).
test.use({ viewport: { width: 390, height: 844 } });

async function harcamaSekmesi(page: Page) {
  await supabaseTaklidi(page);
  await page.route(`${SUPABASE}/rest/v1/trips*`, (r) => {
    if (r.request().method() !== 'GET') return r.fallback();
    const tek = (r.request().headers()['accept'] ?? '').includes('vnd.pgrst.object');
    return r.fulfill(json(tek ? SEYAHAT_SATIRI : [SEYAHAT_SATIRI]));
  });
  await page.route(`${SUPABASE}/rest/v1/members*`, (r) => (r.request().method() === 'GET' ? r.fulfill(json(UYELER)) : r.fallback()));
  const o = oturum();
  await page.addInitScript(([anahtar, deger]) => window.localStorage.setItem(anahtar, deger), [DEPO_ANAHTARI, JSON.stringify(o)] as const);
  await page.goto(`/seyahat/${SEYAHAT}/harcama`);
  const ekle = page.getByRole('button', { name: tr.harcama.ekle, exact: true });
  await expect(ekle).toBeVisible({ timeout: 45_000 });
  return ekle;
}

test('Harcama ekle formu açılınca gövde yatay kaymaz; tutar kutusu ekranın içinde, tarayıcı odak çizgisi yok', async ({ page }) => {
  const ekle = await harcamaSekmesi(page);
  await ekle.tap();

  const girdi = page.getByLabel(tr.harcama.form.tutar, { exact: true });
  await expect(girdi).toBeFocused();
  // Sayfanın yay girişi otursun (kayma odakla ve girişle birlikte oluyordu).
  await page.waitForTimeout(800);

  const govde = page.getByTestId('harcama-form-govde');
  expect(await govde.evaluate((e) => e.scrollLeft)).toBe(0);
  // Gövdenin hiçbir çocuğu yatayda taşmıyor.
  expect(await govde.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);

  const genislik = page.viewportSize()!.width;
  const baslik = await page.getByRole('heading', { name: tr.harcama.form.baslik }).boundingBox();
  const kutu = await page.getByTestId('harcama-tutar-kutu').boundingBox();
  expect(baslik!.x).toBeGreaterThanOrEqual(16);
  expect(kutu!.x).toBeGreaterThanOrEqual(16);
  expect(kutu!.x + kutu!.width).toBeLessThanOrEqual(genislik - 16);
  // Sol ve sağ kenar boşluğu eşit (±1 px).
  expect(Math.abs(kutu!.x - (genislik - kutu!.x - kutu!.width))).toBeLessThanOrEqual(1);

  // Odak kutunun kendi 2 px mavi kenarında; metin kutusunda tarayıcının köşeli çizgisi yok.
  expect(await girdi.evaluate((e) => getComputedStyle(e).outlineStyle)).toBe('none');
  expect(await page.getByTestId('harcama-tutar-kutu').evaluate((e) => getComputedStyle(e).borderTopColor)).toBe('rgb(44, 100, 245)');
});

// #1153 KK2: kur, açıklama ve kişi tutarı kutularında da tarayıcı çizgisi yok; odak kutunun 2 px Odak (#2C64F5) kenarında.
// KK3: 390×844 görüntüsü PR'da kanvas 25b ile yan yana (`HARCAMA_1153_GORUNTU` verilirse oraya yazılır).
test('Harcama ekle: kur, açıklama ve kişi tutarında web odağı tek biçim (#1153)', async ({ page }) => {
  const ekle = await harcamaSekmesi(page);
  await ekle.tap();
  await expect(page.getByLabel(tr.harcama.form.tutar, { exact: true })).toBeFocused();
  await page.waitForTimeout(800);
  if (process.env.HARCAMA_1153_GORUNTU) await page.screenshot({ path: process.env.HARCAMA_1153_GORUNTU });

  const odakta = async (kutu: ReturnType<Page['getByLabel']>) => {
    await kutu.focus();
    await expect(kutu).toBeFocused();
    expect(await kutu.evaluate((e) => getComputedStyle(e).outlineStyle)).toBe('none');
    await expect.poll(() => kutu.evaluate((e) => [getComputedStyle(e).borderTopColor, getComputedStyle(e).borderTopWidth].join(' '))).toBe('rgb(44, 100, 245) 2px');
  };

  // Açıklama: odakta değilken 1,5 px Çizgi kenarı (kanvas 25b).
  const aciklama = page.getByLabel(tr.harcama.form.aciklama, { exact: true });
  expect(await aciklama.evaluate((e) => getComputedStyle(e).borderTopColor)).toBe('rgb(221, 227, 246)');
  await odakta(aciklama);

  // Kişi tutarı (Tutar modu).
  await page.getByLabel(tr.harcama.form.tutar, { exact: true }).fill('550');
  await page.getByRole('tab', { name: tr.harcama.form.tutarModu }).tap();
  await odakta(page.getByLabel(tr.harcama.form.kisiTutari.replace('{ad}', 'Deneme'), { exact: true }));

  // Kur (TRY dışı para birimi).
  await page.getByRole('button', { name: tr.harcama.form.paraBirimi }).tap();
  await page.getByRole('button', { name: /EUR/ }).tap();
  await odakta(page.getByLabel(tr.harcama.form.kurEtiketi.replace('{para}', 'EUR'), { exact: true }));
});
