// #1039 KK1–KK3 (test kullanıcısı koşu 6): Keşfet iskeleti, Kur şehir kutusunun yer tutucusu ve web odak çerçevesi, web'de.
// Supabase taklit (supabaseTaklidi.ts); `gecikmeMs` yanıtları bekletir.
import { expect, test, type Page } from '@playwright/test';

import tr from '../src/i18n/tr.json';
import { DEPO_ANAHTARI, oturum, supabaseTaklidi } from './supabaseTaklidi';

async function girisliAc(page: Page, gecikmeMs: number) {
  await supabaseTaklidi(page, { gecikmeMs });
  const o = oturum();
  await page.addInitScript(([anahtar, deger]) => window.localStorage.setItem(anahtar, deger), [DEPO_ANAHTARI, JSON.stringify(o)] as const);
}

const sehirKutusu = (page: Page) => page.getByLabel(tr.geziKur.sehirEtiket, { exact: true }).filter({ visible: true });

test('KK1: veri 300 ms içinde gelmezse Keşfet iskeleti görünür, veri gelince içerik', async ({ page }) => {
  // Yanıt 4 sn bekler: iskeletin görünme penceresi CI yükünde de kaçmaz (ölçüt aynı: 300 ms'de iskelet).
  await girisliAc(page, 4000);
  await page.goto('/', { waitUntil: 'commit' });
  const alan = page.getByTestId('ana-arama-alani');
  await expect(alan).toBeVisible({ timeout: 45_000 });
  const kapsayici = page.getByTestId('kesfet-kapsayici');
  // Arama alanı beklerken de gerçek: göründüğü an ekran hâlâ ilk 300 ms'de olabilir (iskelet yok, kasıtlı). Hemen ardından
  // bloklar gelir. Test kullanıcısının koşu 6 görüntüsü (girişten 1.240 ms sonra) bu aralıkta alınmıştı.
  await expect(kapsayici.getByTestId('iskelet-blok').first()).toBeVisible({ timeout: 3_000 });
  await expect(kapsayici).toHaveAttribute('aria-busy', 'false', { timeout: 10_000 });
  await expect(kapsayici.getByTestId('iskelet-blok')).toHaveCount(0);
});

test('KK2: Kur açılışında eski ve yeni yer tutucu aynı satırda (üst üste iki satır yok)', async ({ page }) => {
  await girisliAc(page, 0);
  await page.goto('/');
  await expect(page.getByTestId('kesfet-kapsayici')).toHaveAttribute('aria-busy', 'false', { timeout: 45_000 });
  await page.getByTestId('ana-arama-alani').tap();
  const eski = page.getByTestId('kur-eski-yer-tutucu').getByText(tr.anasayfa.v9.ara);
  await expect(eski).toBeAttached();
  const girdi = page.getByTestId('kur-sehir-girdi');
  const [a, b] = await Promise.all([eski.boundingBox(), girdi.boundingBox()]);
  expect(a && b).toBeTruthy();
  // Dikey ortaları aynı (±3 px): yazılar birbirinin yerine solar.
  expect(Math.abs(a!.y + a!.height / 2 - (b!.y + b!.height / 2))).toBeLessThanOrEqual(3);
});

test('KK3: dokununca odak çerçevesi yok; klavyeyle odakta kutunun köşesinde 2 px Gece', async ({ page }) => {
  await girisliAc(page, 0);
  await page.goto('/');
  await expect(page.getByTestId('kesfet-kapsayici')).toHaveAttribute('aria-busy', 'false', { timeout: 45_000 });
  await page.getByTestId('ana-arama-alani').tap();
  const kutu = page.getByTestId('kur-sehir-kutu');
  const girdi = sehirKutusu(page);
  const cerceve = (l: typeof kutu) => l.evaluate((e) => getComputedStyle(e).outlineStyle + ' ' + getComputedStyle(e).outlineWidth + ' ' + getComputedStyle(e).outlineColor);

  await girdi.tap();
  await expect(girdi).toBeFocused();
  // Tarayıcının köşeli siyah çizgisi metin kutusunda kapalı; dokunuşta kutuda da çerçeve yok.
  expect(await cerceve(girdi)).toMatch(/^none /);
  expect(await cerceve(kutu)).toMatch(/^none /);

  // Klavyeyle: odak dışarı alınır, Tab ile yeniden kutuya gelinir.
  await girdi.blur();
  await page.getByRole('button', { name: tr.genel.geri }).focus();
  await page.keyboard.press('Tab');
  await expect(girdi).toBeFocused();
  expect(await cerceve(kutu)).toBe('solid 2px rgb(21, 42, 107)');
  expect(await kutu.evaluate((e) => getComputedStyle(e).borderRadius)).toBe('16px');
  expect(await cerceve(girdi)).toMatch(/^none /);
});
