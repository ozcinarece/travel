// #1144 (test kullanıcısı koşu 8): sihirbazın "Neleri görmek istersin?" listesinde art arda "+ Ekle" — her dokunuş satırı
// "Eklendi" yapar, alt çubuğun "N yer"i her seferinde artar. Web, 390×844 dokunmatik (test kullanıcısının telefonu, cihaz.ts).
// Döngü test kullanıcısının adımıyla aynı (`test-kullanicisi/oneriEkle.ts`). Supabase taklit (supabaseTaklidi.ts) + bu
// senaryonun tabloları: rehberli "Bolu" şehri ve il listesi. Satırların adı, ilçesi ve kategorisi bizim içeriğimizden
// (icerik/iller/bolu.json); kimlikler ve konumlar sentetik (Google verisi değil). `places` eklemeleri bellekte tutulur.
import { expect, test, type Page, type Route } from '@playwright/test';

import boluIl from '../icerik/iller/bolu.json';
import tr from '../src/i18n/tr.json';
import { DEPO_ANAHTARI, oturum, SUPABASE, supabaseTaklidi } from './supabaseTaklidi';
import { TELEFON } from './test-kullanicisi/cihaz';
import { onerilerdenEkle } from './test-kullanicisi/oneriEkle';

test.use({ ...TELEFON });

const SEHIR_ID = 'sehir-bolu-1144';
const TRIP = '12345678-1144-4144-8144-114411441144';
const SEHIR = { id: SEHIR_ID, ad: 'Bolu', slug: 'bolu', kapak_url: null, kapak_atif: null, lat: 40.7356, lng: 31.6061, google_fetched_at: new Date().toISOString(), ozet: null, place_id: 'test-sehir-bolu', tz: 'Europe/Istanbul', ulke_kodu: 'TR', geziler: [{ count: 0 }] };
/** İlçelerin yaklaşık yerleşimi (elle; ilçe dışı satır il merkezine yakın bir noktaya). */
const ILCE: Record<string, [number, number]> = { Merkez: [40.735, 31.607], Mudurnu: [40.464, 31.207], Mengen: [40.938, 32.076], Göynük: [40.399, 30.783], Seben: [40.411, 31.574], Gerede: [40.8, 32.19] };
type Satir = { sira: number; ad: string; kategori: string; ilce: string; merkeze_km: number | null; osm?: string | null; place_id?: string | null };

/** Bolu il listesi; `konumsuz` verilirse o sıradaki satırların konumu boş (OSM'siz, Google konumu dolmamış). */
function ilListesi(konumsuz: (s: Satir) => boolean) {
  return (boluIl as { oneriler: Satir[] }).oneriler.map((y) => {
    const [lat, lng] = ILCE[y.ilce] ?? ILCE.Merkez;
    const bos = konumsuz(y);
    return { id: `il-${y.sira}`, sira: y.sira, ad: y.ad, kategori: y.kategori, ilce: y.ilce, merkeze_km: y.merkeze_km, neden: null, place_id: y.place_id ? `test-yer-${y.sira}` : null, primary_type: null, lat: bos ? null : lat + y.sira * 0.001, lng: bos ? null : lng + y.sira * 0.001 };
  });
}

function tarih(gun: number): string {
  const s = new Date(Date.now() + gun * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(s);
}

async function senaryoTaklidi(page: Page, ilYerleri: ReturnType<typeof ilListesi>) {
  await supabaseTaklidi(page);
  const gidis = tarih(14);
  const donus = tarih(15);
  const seyahat = { id: TRIP, owner_id: oturum().user.id, name: 'Bolu', city_place_id: SEHIR.place_id, city_label: 'Bolu', country_code: 'TR', lat: SEHIR.lat, lng: SEHIR.lng, google_fetched_at: SEHIR.google_fetched_at, tz: 'Europe/Istanbul', start_date: gidis, end_date: donus, created_at: new Date().toISOString(), kapak_url: null };
  const gunler = [
    { id: 'gun-1', trip_id: TRIP, index: 1, date: gidis },
    { id: 'gun-2', trip_id: TRIP, index: 2, date: donus },
  ];
  const yazilan: Record<string, unknown>[] = [];
  const hafifIstenen: string[] = [];
  const json = (route: Route, govde: unknown, status = 200) =>
    route.fulfill({ status, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(govde) });
  const tek = (route: Route) => (route.request().headers()['accept'] ?? '').includes('vnd.pgrst.object');
  // Sonra kurulan yönlendirme önce çalışır: bu tablolar supabaseTaklidi'nin genel yanıtının önüne geçer.
  await page.route(`${SUPABASE}/rest/v1/**`, async (route) => {
    const istek = route.request();
    const yol = new URL(istek.url()).pathname.replace('/rest/v1/', '');
    const yontem = istek.method();
    if (yontem === 'OPTIONS') return route.fallback();
    if (yol === 'sehirler') return json(route, tek(route) ? SEHIR : [SEHIR]);
    if (yol === 'il_oneriler') return json(route, ilYerleri);
    if (yol === 'trips') {
      if (yontem === 'POST') return json(route, tek(route) ? { id: TRIP } : [{ id: TRIP }], 201);
      // Ana sayfanın gezi listesi boş (yeni kullanıcı); sihirbaz tek seyahati okur.
      if (yontem === 'GET') return json(route, tek(route) ? seyahat : []);
      return json(route, null, 204);
    }
    if (yol === 'days') return json(route, gunler);
    if (yol === 'stops') return json(route, []);
    if (yol === 'places') {
      if (yontem === 'POST') {
        // Gerçek ağ gibi: ekleme bir süre sürer.
        await new Promise((r) => setTimeout(r, 300));
        const g = JSON.parse(istek.postData() ?? '{}') as Record<string, unknown>;
        yazilan.push(g);
        return route.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*' }, body: '' });
      }
      if (yontem === 'GET') return json(route, yazilan.map((g, i) => ({ id: `p-${i + 1}`, note: null, google_fetched_at: new Date().toISOString(), created_at: new Date().toISOString(), ...g })));
    }
    return route.fallback();
  });
  // places-light (Edge Function): kimlik başına sentetik temel kayıt (konum Bolu merkezi civarı).
  await page.route(`${SUPABASE}/functions/v1/places-light`, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    const ids = ((JSON.parse(route.request().postData() ?? '{}') as { ids?: string[] }).ids ?? []);
    hafifIstenen.push(...ids);
    return json(route, { yerler: ids.map((id) => ({ place_id: id, ad: 'Deneme', lat: 40.6, lng: 31.4, primary_type: null, tz: 'Europe/Istanbul', puan: null, puan_sayisi: null, acik: null, ulke_kodu: 'TR' })) });
  });
  await page.addInitScript(([anahtar, deger]) => window.localStorage.setItem(anahtar, deger), [DEPO_ANAHTARI, JSON.stringify(oturum())] as const);
  return { yazilan, hafifIstenen, gidis, donus };
}

/** Sihirbaz: şehir seçili Nereye → tarih (iki gün) → Devam (gezi oluşur) → "Neleri görmek istersin?". */
async function onerilereGel(page: Page, gidis: string, donus: string) {
  await page.goto(`/yeni?sehir=${SEHIR_ID}&adim=nezaman`);
  // Nereye listesi şehirle dolu açılır; satıra dokunmak tarih adımını açar (#1058 KK2).
  await page.getByTestId('nereye-satir-0').tap();
  await expect(page.getByText(tr.sihirbaz.nezaman.baslik, { exact: true })).toBeVisible({ timeout: 20_000 });
  for (const gun of [gidis, donus]) {
    const hucre = page.getByTestId(`gun-${gun}`);
    for (let i = 0; i < 2 && !(await hucre.isVisible().catch(() => false)); i += 1) await page.getByRole('button', { name: tr.sihirbaz.nezaman.sonrakiAy }).tap();
    await hucre.tap();
  }
  await page.getByRole('button', { name: tr.sihirbaz.devam }).tap();
  await expect(page.getByText(tr.sihirbaz.onerilenler.baslik, { exact: true })).toBeVisible({ timeout: 30_000 });
}

/** Satırın kaydırılan (taşması gizli) atalarından kaydırılmış olanlar: kullanıcı bu kapları kaydıramaz. */
const kayanAtalar = (page: Page) =>
  page
    .locator('[data-testid^="satir-"]')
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
  await expect(page.getByTestId('plan-cubugu-v24').filter({ visible: true }).first()).toContainText(tr.sihirbaz.onerilenler.ozetYer.replace('{n}', '3'));
  expect(yazilan.map((y) => y.place_id)).toEqual(['test-yer-1', 'test-yer-2', 'test-yer-3']);
  for (const n of [1, 2, 3]) await expect(page.getByTestId(`eklendi-dairesi-test-yer-${n}`)).toBeVisible();
  // Konumlu satırlar için places-light'a gidilmez (yalnız çubuğun fotoğrafları için; konum isteği yok).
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
