// #1440 (test kullanıcısı koşu 26–28, adım 25): Yer ekle haritasının üç yükseklikli alt sayfası (`UcYukseklikliSayfa`) web'de
// işaretçi olaylarıyla sürüklenir. KK1: parmakla (CDP dokunmatik → pointer olayları) kısa → yarım → tam ve geri; bırakınca en
// yakın yüksekliğe oturur. Fareyle sürüklemenin sonundaki `click` tutamağın dokunuşu sayılıp sayfayı başka yüksekliğe taşımaz.
// "N. güne eklendi" bildirimi kısa sayfanın tutamağının üstündeyken de sürükleme sayfaya gider (koşudaki asıl neden).
// KK2: tutamağa dokunma ve sürüklemeyi bırakma sonrası geçiş ≤ 350 ms (#921), sayfa içinde kare kare ölçülür.
// Web, 390×844 dokunmatik (test kullanıcısının telefonu). Supabase taklit (sihirbazTaklidi.ts); harita anahtarı yok.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

import tr from '../src/i18n/tr.json';
import { ilListesi, onerilereGel, senaryoTaklidi, TRIP } from './sihirbazTaklidi';
import { TELEFON } from './test-kullanicisi/cihaz';
import { sablonDeseni } from './test-kullanicisi/yardimcilar.mjs';

test.use({ ...TELEFON });

/** #921: hiçbir geçiş bundan uzun değil. */
const EN_UZUN_MS = 350;
type Hal = 'kisa' | 'yarim' | 'tam';
type Olcum = { ilk: number | null; son: number | null };

const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));
const tutamakBul = (page: Page) => page.getByTestId('v33-tutamak').filter({ visible: true }).first();

async function yerEkleyeGel(page: Page) {
  const { gidis, donus } = await senaryoTaklidi(page, ilListesi(() => false));
  await onerilereGel(page, gidis, donus);
  await page.goto(`/seyahat/${TRIP}/kesfet`);
  await tutamakBul(page).waitFor({ timeout: 30_000 });
  await sabitle(page);
}

/** Sayfanın üst kenarı (px); küçük = uzun sayfa. */
async function ust(page: Page) {
  const b = await page.getByTestId('v33-sayfa').boundingBox();
  if (!b) throw new Error('alt sayfa yok');
  return b.y;
}

/**
 * Sayfa yerine oturana kadar (üst kenar art arda 8 karede aynı) bekler; üst kenarı döner. `once` verilirse önce sayfanın oradan
 * kımıldamasını bekler (en çok 1 sn; dokunuştan sonra ilk kare gelmeden "oturdu" sanılmasın).
 */
async function sabitle(page: Page, once?: number) {
  return page.evaluate(async (once) => {
    const el = document.querySelector('[data-testid="v33-sayfa"]')!;
    const bas = performance.now();
    while (once !== null && Math.abs(el.getBoundingClientRect().top - once) < 1 && performance.now() - bas < 1000) await new Promise((r) => requestAnimationFrame(r));
    let son = NaN;
    let ayni = 0;
    for (let i = 0; i < 300 && ayni < 8; i += 1) {
      await new Promise((r) => requestAnimationFrame(r));
      const y = el.getBoundingClientRect().top;
      ayni = Math.abs(y - son) < 0.5 ? ayni + 1 : 0;
      son = y;
    }
    return son;
  }, once ?? null);
}

/**
 * Parmakla sürükleme (test kullanıcısının yolu): tutamaktan tutulur, sayfanın üst kenarı `hedefUst`e gelecek kadar 10 px'lik
 * adımlarla (≤ 400 px/sn, fırlatma eşiğinin altında) çekilir, durulur ve bırakılır. Bırakmadan hemen önceki üst kenarı döner.
 */
async function parmakla(page: Page, context: BrowserContext, hedefUst: number) {
  const b = await tutamakBul(page).boundingBox();
  if (!b) throw new Error('tutamak yok');
  const x = b.x + b.width / 2;
  const y0 = b.y + 6;
  const y1 = y0 + (hedefUst - (await ust(page)));
  const cdp = await context.newCDPSession(page);
  try {
    const dokun = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x, y }] });
    await dokun('touchStart', y0);
    const adim = Math.max(4, Math.ceil(Math.abs(y1 - y0) / 10));
    for (let i = 1; i <= adim; i += 1) {
      await dokun('touchMove', y0 + ((y1 - y0) * i) / adim);
      await bekle(25);
    }
    await bekle(150);
    const birakilan = await ust(page);
    await dokun('touchEnd');
    return birakilan;
  } finally {
    await cdp.detach().catch(() => undefined);
  }
}

/** Üç yüksekliğin üst kenarları: kısa açılış; tutamak dokunuşu kısa → yarım → tam (sayfa tamda kalır). */
async function yukseklikler(page: Page) {
  const kisa = await sabitle(page);
  await tutamakBul(page).tap();
  const yarim = await sabitle(page, kisa);
  await tutamakBul(page).tap();
  const tam = await sabitle(page, yarim);
  expect(kisa).toBeGreaterThan(yarim);
  expect(yarim).toBeGreaterThan(tam);
  return { kisa, yarim, tam };
}

/**
 * Sayfa içinde ölçüm: bir sonraki `pointerup`tan sayfanın ilk kımıldadığı kareye (`ilk`) ve son kez kımıldadığı kareye
 * (`son`: oturdu) kadar geçen süre (ms). Dönen işlev sonucu bekler.
 */
async function gecisOlcumunuKur(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { olcum?: Promise<{ ilk: number | null; son: number | null }> };
    w.olcum = new Promise((coz) => {
      window.addEventListener(
        'pointerup',
        (e) => {
          const t0 = e.timeStamp;
          const el = document.querySelector('[data-testid="v33-sayfa"]')!;
          let onceki = el.getBoundingClientRect().top;
          let ilk: number | null = null;
          let son: number | null = null;
          let durgun = 0;
          const kare = (t: number) => {
            const y = el.getBoundingClientRect().top;
            if (Math.abs(y - onceki) >= 0.5) {
              if (ilk === null) ilk = t - t0;
              son = t - t0;
              durgun = 0;
            } else durgun += 1;
            onceki = y;
            if (durgun >= 20 || t - t0 > 3000) coz({ ilk, son });
            else requestAnimationFrame(kare);
          };
          requestAnimationFrame(kare);
        },
        { capture: true, once: true },
      );
    });
  });
  return (): Promise<Olcum> => page.evaluate(() => (window as unknown as { olcum: Promise<Olcum> }).olcum);
}

test('#1440 KK1: parmakla sürükleme kısa → yarım → tam → yarım → kısa; bırakınca en yakın yüksekliğe oturur', async ({ page, context }) => {
  await yerEkleyeGel(page);
  const u = await yukseklikler(page);
  // Tamdan kısaya inip yeniden tama çıkar; her bırakış hedefin 30 px ötesinde: sayfa en yakın yüksekliğe oturur.
  const yol: [Hal, number][] = [
    ['yarim', u.yarim - 30],
    ['kisa', u.kisa - 30],
    ['yarim', u.yarim + 30],
    ['tam', u.tam + 30],
    ['yarim', u.yarim - 30],
    ['kisa', u.kisa - 30],
  ];
  for (const [hedef, birakma] of yol) {
    const birakilan = await parmakla(page, context, birakma);
    // Sürüklerken sayfa parmağı izler (sürükleme sayfaya gidiyor); fark en çok jestin başlama eşiği (8 px) + bir adım.
    expect(Math.abs(birakilan - birakma)).toBeLessThan(20);
    expect(Math.abs((await sabitle(page)) - u[hedef])).toBeLessThan(1);
  }
});

test('#1440 KK1: fareyle sürükleyip bırakınca sayfa oturduğu yükseklikte kalır (tutamağın tıklaması yükseklik değiştirmez)', async ({ page }) => {
  await yerEkleyeGel(page);
  const u = await yukseklikler(page);
  const fareyle = async (hedefUst: number) => {
    const b = (await tutamakBul(page).boundingBox())!;
    const x = b.x + b.width / 2;
    const y0 = b.y + 6;
    await page.mouse.move(x, y0);
    await page.mouse.down();
    await page.mouse.move(x, y0 + (hedefUst - (await ust(page))), { steps: 30 });
    await bekle(150);
    await page.mouse.up();
    return sabitle(page);
  };
  // Tam → kısa (eskiden tıklama kısadan yarıma çıkarırdı), kısa → tam (eskiden tamdan yarıma inerdi).
  // Tıklamanın yaptığı geçiş ~40 ms sonra başlar: oturduktan sonra yarım saniye daha yerinde kalmalı.
  expect(Math.abs((await fareyle(u.kisa)) - u.kisa)).toBeLessThan(1);
  await bekle(500);
  expect(Math.abs((await sabitle(page)) - u.kisa)).toBeLessThan(1);
  expect(Math.abs((await fareyle(u.tam)) - u.tam)).toBeLessThan(1);
  await bekle(500);
  expect(Math.abs((await sabitle(page)) - u.tam)).toBeLessThan(1);
  // Sürüklemeden sonraki gerçek dokunuş yine çalışır (tam → yarım).
  await tutamakBul(page).tap();
  expect(Math.abs((await sabitle(page, u.tam)) - u.yarim)).toBeLessThan(1);
});

test('#1440 KK2: tutamağa dokunma ve sürüklemeyi bırakma sonrası geçiş ≤ 350 ms', async ({ page, context }) => {
  await yerEkleyeGel(page);
  const u = await yukseklikler(page);
  const sureler: string[] = [];
  // Dokunma: tam → yarım → tam → yarım (dokunuş kısaya inmez).
  for (let i = 0; i < 3; i += 1) {
    const sonuc = await gecisOlcumunuKur(page);
    await tutamakBul(page).tap();
    const { ilk, son } = await sonuc();
    sureler.push(`dokunma ${ilk?.toFixed(0)}/${son?.toFixed(0)}`);
    expect(ilk).not.toBeNull();
    expect(son!).toBeLessThanOrEqual(EN_UZUN_MS);
  }
  // Bırakma: hedefin 60 px ötesinde bırakılır; sayfa kalan yolu yayla alır.
  for (const [hedef, birakma] of [
    ['kisa', u.kisa - 60],
    ['yarim', u.yarim + 60],
    ['tam', u.tam + 60],
  ] as const) {
    const sonuc = await gecisOlcumunuKur(page);
    await parmakla(page, context, birakma);
    const { ilk, son } = await sonuc();
    sureler.push(`bırakma → ${hedef} ${ilk?.toFixed(0)}/${son?.toFixed(0)}`);
    expect(ilk).not.toBeNull();
    expect(son!).toBeLessThanOrEqual(EN_UZUN_MS);
    expect(Math.abs((await sabitle(page)) - u[hedef])).toBeLessThan(1);
  }
  test.info().annotations.push({ type: 'süreler (ilk kımıldama / oturma, ms)', description: sureler.join('; ') });
  console.log(`#1440 süreler (ilk kımıldama / oturma, ms): ${sureler.join('; ')}`);
});

test('#1440 KK1: "N. güne eklendi" bildirimi kısa sayfanın tutamağının üstündeyken de sürükleme sayfayı açar', async ({ page, context }) => {
  await yerEkleyeGel(page);
  const u = await yukseklikler(page);
  // Yarımda listeden bir yer ekle; bildirim gün sorar.
  await tutamakBul(page).tap();
  await sabitle(page, u.tam);
  await page.getByRole('button', { name: new RegExp(`^${sablonDeseni(tr.ilOneri.ekle)}$`) }).filter({ visible: true }).first().tap();
  const bildirim = page.getByTestId('gune-yerlestir-bildirimi');
  await bildirim.waitFor({ timeout: 8_000 });
  // Sayfayı kısaya indir (yarımdaki tutamak bildirimin üstünde kalır), sonra güne koy: bildirim "N. güne eklendi" olur.
  await parmakla(page, context, u.kisa - 30);
  expect(Math.abs((await sabitle(page)) - u.kisa)).toBeLessThan(1);
  await page.getByTestId('gune-yerlestir-kutular').getByRole('button').first().tap();
  await expect(bildirim).toContainText(new RegExp(sablonDeseni(tr.guneYerlestir.eklendi, { n: '\\d+' })), { timeout: 5_000 });
  // Bildirim, tutamağın tutulduğu noktanın üstünde (koşu 28'deki gibi).
  const b = (await tutamakBul(page).boundingBox())!;
  const k = (await bildirim.boundingBox())!;
  expect(b.y + 6).toBeGreaterThanOrEqual(k.y);
  expect(b.y + 6).toBeLessThanOrEqual(k.y + k.height);
  await parmakla(page, context, u.tam + 30);
  expect(Math.abs((await sabitle(page)) - u.tam)).toBeLessThan(1);
});
