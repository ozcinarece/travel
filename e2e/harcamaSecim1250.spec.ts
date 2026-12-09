// #1250: harcama formunda (web) KK1 Ödeyen satırlarının seçili hali `aria-pressed` ile duyurulur (#1244 kategori çipi
// kalıbı; react-native-web `accessibilityState`'i yok sayar), KK2 kategori şeridi adlı bir grup ("Kategori"), KK4 açılışta
// görünmez çıkış duyurusu alanı boş. Durak satırları Jest'te (harcamaEkranlari.test.tsx, aynı öznitelik). Supabase taklit
// (supabaseTaklidi.ts); sentetik seyahat, Google verisi yok.
import { expect, test, type Page } from '@playwright/test';

import tr from '../src/i18n/tr.json';
import { DEPO_ANAHTARI, oturum, SEYAHAT, SUPABASE, supabaseTaklidi } from './supabaseTaklidi';

const BEN = oturum().user.id;
const ARKADAS = '99999999-8888-4777-8666-555555555555';

const SEYAHAT_SATIRI = {
  id: SEYAHAT,
  name: 'Test · harcama-1250',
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
  { trip_id: SEYAHAT, user_id: ARKADAS, guest: false, display_name: 'Deneme Arkadaş', role: 'member', joined_at: '2026-11-02T00:00:00Z' },
];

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

test('Ödeyen listesinde seçili satır web ekran okuyucuda duyurulur; seçim değişince durum da değişir (#1250 KK1)', async ({ page }) => {
  await yeniHarcama(page);
  const satir = (id: string) => page.getByTestId(`odeyen-secim-${id}`);
  const ac = () => page.getByTestId('harcama-odeyen-dugme').tap();

  // Önce: ödeyen ben.
  await ac();
  await expect(satir(BEN)).toHaveAttribute('aria-pressed', 'true');
  await expect(satir(ARKADAS)).toHaveAttribute('aria-pressed', 'false');
  // Chromium'un erişilebilirlik ağacında da. #1259 KK2: satırın adı yalnız görünen ad (avatar gizli); ad iki kez okunursa düşer.
  await expect(page.getByRole('button', { name: 'Deneme Arkadaş', exact: true, pressed: false })).toHaveCount(1);
  await expect(page.getByRole('button', { name: tr.harcama.form.sen, exact: true, pressed: true })).toHaveCount(1);

  // Sonra: arkadaş seçilir, liste kapanır; yeniden açılınca arkadaş basılı, ben değil.
  await satir(ARKADAS).tap();
  await expect(satir(ARKADAS)).toHaveCount(0);
  await ac();
  await expect(satir(ARKADAS)).toHaveAttribute('aria-pressed', 'true');
  await expect(satir(BEN)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: 'Deneme Arkadaş', exact: true, pressed: true })).toHaveCount(1);
  await expect(page.getByRole('button', { name: tr.harcama.form.sen, exact: true, pressed: false })).toHaveCount(1);
});

test('kategori şeridi web\'de adlı bir grup; çipler grubun içinde (#1250 KK2)', async ({ page }) => {
  await yeniHarcama(page);
  const serit = page.getByTestId('harcama-kategori-seridi');
  await expect(serit).toHaveAttribute('role', 'group');
  await expect(serit).toHaveAttribute('aria-label', tr.harcama.form.kategoriGrubu);
  const grup = page.getByRole('group', { name: tr.harcama.form.kategoriGrubu, exact: true });
  await expect(grup).toHaveCount(1);
  await expect(grup.getByRole('button', { name: tr.harcama.kategori.yemek, exact: true })).toHaveCount(1);
});

test('form açılışında görünmez çıkış duyurusu alanı yerinde ve boş (#1250 KK4)', async ({ page }) => {
  await yeniHarcama(page);
  const alan = page.getByTestId('harcama-cikis-duyurusu');
  await expect(alan).toHaveCount(1);
  await expect(alan).toHaveAttribute('aria-live', 'polite');
  await expect(alan).toHaveText('');
  // Pay moduna geçmek de duyuru yazmaz.
  await page.getByRole('tab', { name: tr.harcama.form.payModu, exact: true }).tap();
  await expect(page.getByRole('button', { name: tr.harcama.form.payArtir.replace('{ad}', 'Deneme Arkadaş'), exact: true })).toHaveCount(1);
  await expect(alan).toHaveText('');
});
