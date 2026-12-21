// #1144: test kullanıcısı adımı "Önerilerden 3 yer ekle" (senaryolar.spec.ts) — sihirbazın "Neleri görmek istersin?" listesinden
// art arda "+ Ekle". Ayrı dosyada: aynı döngü web uçtan uca testinde (e2e/sihirbazEkle1144.spec.ts) taklit Supabase'e karşı da
// koşar, böylece betik değişince ürünle birlikte denenir.
//
// Neden koordinatla dokunuluyor: satırlar alt sayfanın içinde, taşması gizli (`overflow: hidden`) bir kapta. Playwright'ın
// `scrollIntoViewIfNeeded`'i (locator.tap() da kendisi çağırır) bu gizli kabı programla ~340 px kaydırıyordu (koşu 8): bölge
// hapları ekrandan çıkar, sayfa kısa / yarım / tam yüksekliklerinden hiçbirinde değilken dokunulur. Bu, kullanıcının
// göremeyeceği bir düzen; sonuç ürünü değil betiği ölçer. Artık satır kullanıcının yoluyla görünür alana gelir (tutamak: kısa →
// yarım → tam; tamda liste tekerlekle kaydırılır) ve dokunuş, ekrandaki o noktada gerçekten "+ Ekle" düğmesi varsa yapılır.
import { expect, type Locator, type Page } from '@playwright/test';

import tr from '../../src/i18n/tr.json';
import { sablonDeseni, yerSayisi } from './yardimcilar.mjs';

const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type EklemeDenemesi = {
  /** Gezideki yer sayısı (alt çubuğun "N yer"i) adımdan önce ve sonra. */
  once: number;
  sonra: number;
  /** Eklenmemiş öneri satırı sayısı (adımın başında). */
  oneri: number;
  hedef: number;
  /** Dokunuldu ama sayı 10 sn'de artmadı. */
  artmadi: number;
  /** Satır, düğmesi parmakla dokunulabilir yere getirilemedi (çubuğun arkasında ya da başka öğe üstünde). */
  erisilemedi: number;
};

/**
 * Listeden en çok `istenen` yer ekler. `ilkDokunus` verilirse ilk dokunuş onunla sarılır (Kayit.olc: görünür değişiklik süresi).
 * Eklenmeyen satır bir daha denenmez, sonrakine geçilir; en çok `hedef + 3` deneme.
 */
export async function onerilerdenEkle(
  page: Page,
  { istenen = 3, ilkDokunus }: { istenen?: number; ilkDokunus?: (dokun: () => Promise<unknown>, artti: () => Promise<unknown>) => Promise<unknown> } = {},
): Promise<EklemeDenemesi> {
  // #1571: il listesi olan şehirde adım haritasız "Tripmate önerileri" listesi (`tm-cubuk`); haritalı eski adım il listesi
  // olmayan şehirde kaldı.
  const tm = page.getByTestId('tm-cubuk').filter({ visible: true }).first();
  const eski = page.getByTestId('plan-cubugu-v24').filter({ visible: true }).first();
  await tm.or(eski).first().waitFor({ timeout: 30_000 });
  if (await tm.isVisible()) return tmdenEkle(page, tm, istenen, ilkDokunus);
  const cubuk = eski;
  const sayi = async () => yerSayisi(await cubuk.innerText({ timeout: 2_000 }).catch(() => ''), tr.sihirbaz.onerilenler.ozetYer);
  // Eklenmemiş öneri satırları: öneri kutusu (`liste-foto-*`; fotoğrafsız kutuda #1285'ten beri rozet yok) var, tik dairesi yok.
  const adaylar = page
    .locator('[data-testid^="satir-"]:has([data-testid^="liste-foto-"]):not(:has([data-testid^="eklendi-dairesi-"]))')
    .filter({ visible: true });
  await adaylar.first().waitFor({ timeout: 30_000 });
  const tutamak = page.getByTestId('v33-tutamak').filter({ visible: true }).first();
  const sayfa = page.getByTestId('v33-sayfa');
  const ekleDeseni = new RegExp(`^${sablonDeseni(tr.ilOneri.ekle)}$`);

  /** Düğmenin ortası çubuğun üstünde ve o noktadaki en üst öğe düğmenin kendisi (ya da içi) ise o nokta; değilse null. */
  const dokunmaNoktasi = async (dugme: Locator) => {
    const cubukUst = (await cubuk.boundingBox())?.y ?? page.viewportSize()?.height ?? 844;
    return dugme
      .evaluate((el, alt) => {
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        if (r.height === 0 || r.top < 0 || r.bottom > alt) return null;
        const ust = document.elementFromPoint(x, y);
        return ust && el.contains(ust) ? { x, y } : null;
      }, cubukUst)
      .catch(() => null);
  };
  // Sayfa kısa açılır; tutamak dokunuşu kısa → yarım → tam (tamken yarıma iner). Bütün adımda en çok iki dokunuş: tama
  // varıldıktan sonra bir daha dokunulup sayfa küçültülmez. Tamda liste kaydırılır.
  let tutamakDokunusu = 0;
  const getir = async (satir: Locator) => {
    const dugme = satir.getByRole('button', { name: ekleDeseni });
    for (let kaydirma = 0; ; ) {
      const nokta = await dokunmaNoktasi(dugme);
      if (nokta) return nokta;
      if (tutamakDokunusu < 2) {
        // Tutamağa da ekrandaki noktasından (locator.tap, sayfa yerine otururken gizli kabı kaydırabiliyor); oturmasını bekle.
        let t = await dokunmaNoktasi(tutamak);
        for (let i = 0; !t && i < 6; i += 1) {
          await bekle(300);
          t = await dokunmaNoktasi(tutamak);
        }
        if (t) {
          await page.touchscreen.tap(t.x, t.y);
          tutamakDokunusu += 1;
          await bekle(700);
          continue;
        }
      }
      const s = await sayfa.boundingBox();
      const cubukUst = (await cubuk.boundingBox())?.y;
      if (kaydirma >= 8 || !s || !cubukUst) return null;
      // Parmakla kaydırma gibi: listenin görünen ortasında tekerlek (yalnız tamda liste kayar).
      await page.mouse.move(s.x + s.width / 2, (Math.max(s.y, 0) + cubukUst) / 2);
      await page.mouse.wheel(0, 160);
      kaydirma += 1;
      await bekle(400);
    }
  };

  const once = await sayi();
  const oneri = await adaylar.count();
  const hedef = Math.min(istenen, oneri);
  let atla = 0;
  let artmadi = 0;
  let erisilemedi = 0;
  for (let deneme = 0; deneme < hedef + 3 && (await sayi()) - once < hedef && atla < (await adaylar.count()); deneme += 1) {
    const onceki = await sayi();
    const nokta = await getir(adaylar.nth(atla));
    if (!nokta) {
      erisilemedi += 1;
      atla += 1;
      continue;
    }
    const dokun = () => page.touchscreen.tap(nokta.x, nokta.y);
    const artti = () => expect.poll(sayi, { timeout: 10_000 }).toBeGreaterThan(onceki);
    const sonuc = deneme === 0 && ilkDokunus ? ilkDokunus(dokun, artti) : dokun().then(artti);
    // Eklenmeyen satır bir daha denenmez; sonraki satıra geçilir. `artmadi` sayılır: hedefe sonrakilerle varılsa da adım hata
    // verir (`eklemeSonucu`), tepkisiz "+ Ekle" gizlenmez.
    if (!(await sonuc.then(() => true, () => false))) {
      artmadi += 1;
      atla += 1;
    }
    await bekle(300);
  }
  return { once, sonra: await sayi(), oneri, hedef, artmadi, erisilemedi };
}

/** #1571: "Tripmate önerileri" listesinde art arda "+ Seç" (liste kendi kayar; düğme görünür alana getirilip dokunulur). */
async function tmdenEkle(
  page: Page,
  cubuk: Locator,
  istenen: number,
  ilkDokunus?: (dokun: () => Promise<unknown>, artti: () => Promise<unknown>) => Promise<unknown>,
): Promise<EklemeDenemesi> {
  const sayi = async () => yerSayisi(await cubuk.innerText({ timeout: 2_000 }).catch(() => ''), tr.sihirbaz.tm.secilen);
  const secDeseni = new RegExp(`^${sablonDeseni(tr.sihirbaz.tm.secEtiket)}$`);
  const adaylar = page.getByRole('button', { name: secDeseni }).filter({ visible: true });
  await adaylar.first().waitFor({ timeout: 30_000 });
  const once = await sayi();
  const oneri = await adaylar.count();
  const hedef = Math.min(istenen, oneri);
  let artmadi = 0;
  let erisilemedi = 0;
  let atla = 0;
  for (let deneme = 0; deneme < hedef + 3 && (await sayi()) - once < hedef && atla < (await adaylar.count()); deneme += 1) {
    const onceki = await sayi();
    const dugme = adaylar.nth(atla);
    await dugme.scrollIntoViewIfNeeded().catch(() => undefined);
    const b = await dugme.boundingBox();
    const cubukUst = (await cubuk.boundingBox())?.y ?? page.viewportSize()?.height ?? 844;
    if (!b || b.y + b.height > cubukUst) {
      erisilemedi += 1;
      atla += 1;
      continue;
    }
    const dokun = () => page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    const artti = () => expect.poll(sayi, { timeout: 10_000 }).toBeGreaterThan(onceki);
    const sonuc = deneme === 0 && ilkDokunus ? ilkDokunus(dokun, artti) : dokun().then(artti);
    if (!(await sonuc.then(() => true, () => false))) {
      artmadi += 1;
      atla += 1;
    }
    await bekle(300);
  }
  return { once, sonra: await sayi(), oneri, hedef, artmadi, erisilemedi };
}
