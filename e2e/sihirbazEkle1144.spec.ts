// #1144 (test kullanıcısı koşu 8): sihirbazın "Neleri görmek istersin?" listesinde art arda "+ Ekle" — her dokunuş satırı
// "Eklendi" yapar, alt çubuğun "N yer"i her seferinde artar. Web, 390×844 dokunmatik (test kullanıcısının telefonu, cihaz.ts).
// Döngü test kullanıcısının adımıyla aynı (`test-kullanicisi/oneriEkle.ts`). Supabase taklit (supabaseTaklidi.ts) + bu
// senaryonun tabloları: rehberli "Bolu" şehri ve il listesi. Satırların adı, ilçesi ve kategorisi bizim içeriğimizden
// (icerik/iller/bolu.json); kimlikler ve konumlar sentetik (Google verisi değil). `places` eklemeleri bellekte tutulur.
import { expect, test, type Page } from '@playwright/test';

import tr from '../src/i18n/tr.json';
import { ilListesi, onerilereGel, senaryoTaklidi } from './sihirbazTaklidi';
import { TELEFON } from './test-kullanicisi/cihaz';
import { onerilerdenEkle } from './test-kullanicisi/oneriEkle';

test.use({ ...TELEFON });

/** Satırın kaydırılan (taşması gizli) atalarından kaydırılmış olanlar: kullanıcı bu kapları kaydıramaz. */
const kayanAtalar = (page: Page) =>
  page
    .locator('[data-testid^="tm-satir-"]')
    .first()
    .evaluate((e) => {
      const k: number[] = [];
      for (let n = e.parentElement; n; n = n.parentElement) if (n.scrollTop > 0 && getComputedStyle(n).overflowY === 'hidden') k.push(n.scrollTop);
      return k;
    });

test('#1144: art arda üç "+ Ekle" — her biri satırı Eklendi yapar, alt çubuk 1 → 2 → 3', async ({ page }) => {
  const { yazilan, hafifIstenen, gidis, donus } = await senaryoTaklidi(page, ilListesi(() => false));
  await onerilereGel(page, gidis, donus);
  const d = await onerilerdenEkle(page);
  expect(d).toMatchObject({ once: 0, sonra: 3, hedef: 3, artmadi: 0, erisilemedi: 0 });
  // #1571: il listesinde haritasız "Tripmate önerileri"; alt çubuk "3 yer seçtin", satırlar "Seçildi".
  await expect(page.getByTestId('tm-cubuk')).toContainText(tr.sihirbaz.tm.secilen.replace('{n}', '3'));
  expect(yazilan.map((y) => y.place_id)).toEqual(['test-yer-1', 'test-yer-2', 'test-yer-3']);
  for (const n of [1, 2, 3]) await expect(page.getByTestId(`tm-sec-il-${n}`)).toContainText(tr.sihirbaz.tm.secildi);
  // Konumlu satırlar için places-light'a gidilmez.
  expect(hafifIstenen.filter((id) => !['test-yer-1', 'test-yer-2', 'test-yer-3'].includes(id))).toEqual([]);
  // Betik taşması gizli kabı kaydırmadı (koşu 8'deki scrollIntoViewIfNeeded ~340 px kaydırıyordu).
  expect(await kayanAtalar(page)).toEqual([]);
});

test('#1144: konumu boş il satırının "+ Ekle"si de ekler (konum places-light\'tan), sessiz kalmaz', async ({ page }) => {
  // Listenin başındaki iki satır konumsuz (Bolu'da OSM'siz satırlar gibi).
  const { yazilan, gidis, donus } = await senaryoTaklidi(page, ilListesi((y) => y.sira <= 2));
  await onerilereGel(page, gidis, donus);
  const d = await onerilerdenEkle(page);
  expect(d).toMatchObject({ sonra: 3, artmadi: 0, erisilemedi: 0 });
  expect(yazilan.map((y) => y.place_id)).toEqual(['test-yer-1', 'test-yer-2', 'test-yer-3']);
  // Konumsuz satır, places-light'ın verdiği konumla yazılır.
  expect(yazilan[0]).toMatchObject({ lat: 40.6, lng: 31.4 });
  expect(yazilan[1]).toMatchObject({ lat: 40.6, lng: 31.4 });
});
