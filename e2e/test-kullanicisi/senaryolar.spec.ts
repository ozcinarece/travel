// #995 Test kullanıcısı: gerçek web uygulamasında (yayındaki web çıktısı, gerçek Supabase, gerçek Google Haritalar web anahtarı)
// telefon boyutunda (390×844, dokunmatik) bir test hesabıyla senaryolar. Yalnız `test-kullanicisi` iş akışı çalıştırır
// (e2e/test-kullanicisi/playwright.config.ts); normal CI'daki e2e bu klasörü atlar.
//
// Ortam: TK_ADRES (uygulama), TK_OTURUM (scripts/test-kullanicisi.mjs hazirla'nın yazdığı oturum), TK_CIKTI (artifact klasörü),
// TK_SENARYO (`hepsi` ya da virgüllü numara/ad: `3,canta`), TK_SEHIR (varsayılan bolu).
// Senaryo 1 (giriş) ve 2 (gezi kurma) her koşuda çalışır: diğerleri onların kurduğu geziyi kullanır.
// Bir adım düşerse koşu durmaz: hata ozet.json'a yazılır, sonraki adıma geçilir. "(varsa)" adımları yoksa `atlandi` olur.
//
// Yeni senaryo eklemek: docs/ekip/test-kullanicisi.md.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test';

import boluIl from '../../icerik/iller/bolu.json';
import tr from '../../src/i18n/tr.json';
import { Atla, Kayit, varsaDokun } from './kayit';
import { TELEFON } from './cihaz';
import { onerilerdenEkle } from './oneriEkle';
import { betikleriKur } from './tarayici';
import { birakmaUst, cozumSuresi, eklemeSonucu, googleFarki, gunKartiDeseni, SIHIRBAZ_ISARETI, sablonDeseni, sayfaHali, secimGecti, seciliSekme, tumIlKaniti } from './yardimcilar.mjs';

const ADRES = process.env.TK_ADRES ?? '';
const CIKTI = path.resolve(process.env.TK_CIKTI ?? 'test-kullanicisi-cikti');
const SEHIR_GIRDI = (process.env.TK_SEHIR ?? 'bolu').trim() || 'bolu';
// ozet.json'daki hata ve not metinlerinde tırnak kullanılmaz: tırnaklı değer yer adı sayılır ve gizlenir (#1021 KK3).
const SEHIR = SEHIR_GIRDI.charAt(0).toLocaleUpperCase('tr') + SEHIR_GIRDI.slice(1).toLocaleLowerCase('tr');

// #1056 KK4: Bolu il listesinin (kendi içeriğimiz) kimlik → ilçe tablosu; sihirbaz haritasının ilçe sayısı bundan.
const BOLU_ILCELERI = new Map<string, string | null>(
  (boluIl as { oneriler: { place_id?: string | null; ilce?: string | null }[] }).oneriler.flatMap((o) => (o.place_id ? [[o.place_id, o.ilce ?? null] as const] : [])),
);

const SENARYOLAR = { harita: '3', plan: '4', canta: '5', harcama: '6', paylas: '7' } as const;
const secilen = (process.env.TK_SENARYO ?? 'hepsi').toLocaleLowerCase('tr');
function calissin(ad: keyof typeof SENARYOLAR): boolean {
  if (secilen === 'hepsi' || secilen === '') return true;
  const liste = secilen.split(/[\s,]+/);
  return liste.includes(ad) || liste.includes(SENARYOLAR[ad]);
}

/** tr.json kalıbından ("{n}. gün") düzenli ifade: değişkenler herhangi bir metin. */
function kalip(metin: string, tam = true): RegExp {
  const kacis = metin.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\?\{[a-z]+\\?\}|\{[a-z]+\}/gi, '.+?');
  return new RegExp(tam ? `^${kacis}$` : kacis);
}

const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Sanal listenin bütün satır kimlikleri (`satir-<place_id>`): kaydırılabilir kap sonuna kadar kaydırılarak okunur, sonra başa
 * dönülür (yalnız okuma). Kimlikler kayda yazılmaz; yalnız sayılır ve karşılaştırılır.
 */
function listeKimlikleri(liste: Locator, onek = 'satir-'): Promise<string[]> {
  return liste.evaluate(async (kok, onek) => {
    const kap = [kok, ...Array.from(kok.querySelectorAll('*'))].find((e) => e.scrollHeight > e.clientHeight + 4) ?? kok;
    const ids = new Set<string>();
    const oku = () => kok.querySelectorAll(`[data-testid^="${onek}"]`).forEach((e) => ids.add(e.getAttribute('data-testid')!.slice(onek.length)));
    oku();
    for (let i = 0, onceki = -1; i < 60 && kap.scrollTop !== onceki; i += 1) {
      onceki = kap.scrollTop;
      kap.scrollTop += Math.max(200, kap.clientHeight);
      await new Promise((r) => setTimeout(r, 250));
      oku();
    }
    kap.scrollTop = 0;
    await new Promise((r) => setTimeout(r, 250));
    return [...ids];
  }, onek);
}

/** İstanbul'a göre bugünden `gun` sonra, `YYYY-MM-DD`. */
function tarih(gun: number): string {
  const s = new Date(Date.now() + gun * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(s);
}

test.skip(!ADRES || !process.env.TK_OTURUM, 'yalnız test-kullanicisi iş akışı (TK_ADRES, TK_OTURUM)');
test.setTimeout(25 * 60_000);

test('test kullanıcısı senaryoları', async ({ page, context, browser }) => {
  const dosya = JSON.parse(readFileSync(process.env.TK_OTURUM!, 'utf8')) as { depoAnahtari: string; oturum: unknown };
  await betikleriKur(context, { anahtar: dosya.depoAnahtari, deger: JSON.stringify(dosya.oturum) });
  // #1021 KK4: ajan sonuç dalından doğru koşuyu aldığını koşu numarası ve commit SHA'sıyla bilir.
  const k = new Kayit(page, CIKTI, {
    senaryo: secilen,
    sehir: SEHIR,
    boyut: '390x844 dokunmatik',
    kosu: process.env.GITHUB_RUN_NUMBER ?? '',
    kosu_id: process.env.GITHUB_RUN_ID ?? '',
    sha: process.env.GITHUB_SHA ?? '',
    dal: process.env.GITHUB_REF_NAME ?? '',
  });

  const engeller = async () => {
    // Tanıtım / ipucu katmanları adımı kapatmasın.
    await varsaDokun(page.getByTestId('gezi-turu-tamam'));
  };
  const sekme = (ad: string) => page.getByRole('tab', { name: ad, exact: true });
  const dugme = (ad: string | RegExp) => page.getByRole('button', { name: ad });
  let seyahatId: string | null = null;
  const seyahatAdresi = () => {
    const m = /\/seyahat\/([0-9a-f-]{36})/.exec(page.url());
    if (m) seyahatId = m[1];
    return seyahatId;
  };
  const geziSekmesi = async () => {
    if (await sekme(tr.seyahatMenusu.gezi).isVisible().catch(() => false)) {
      await sekme(tr.seyahatMenusu.gezi).tap();
    } else if (seyahatId) {
      await page.goto(`/seyahat/${seyahatId}/gezi`);
    }
    await expect(dugme(tr.seyahatV7.menu)).toBeVisible({ timeout: 20_000 });
  };
  // #1021 (koşu 8, adım 24 ve 31): sekme seçimi. Uygulama seçimi `accessibilityState.selected` ile verir; react-native-web bunu
  // DOM'a `aria-selected` olarak yazmaz (koşu 8'de `[aria-selected]` arayan seçici 20 sn'de düştü, ekranda sekme seçiliydi).
  // Öznitelik varsa o, yoksa sekmenin seçimle değişen görünümü (yazı rengi / ailesi / kalınlığı, zemin, alt çizgi; metin ve
  // ölçü girmez) okunur: yardimcilar.mjs `seciliSekme` · `secimGecti`. Dokunuş seçimi değiştirmezse adım yine hata verir.
  const sekmeDurumlari = (sekmeler: Locator) =>
    sekmeler.evaluateAll((ogeler) =>
      ogeler.map((oge) => {
        const gorunum = (e: Element) => {
          const c = getComputedStyle(e);
          return [c.color, c.fontFamily, c.fontWeight, c.backgroundColor, c.borderBottomColor, c.borderBottomStyle, c.borderBottomWidth].join(' ');
        };
        return { secili: oge.getAttribute('aria-selected'), imza: [oge, ...Array.from(oge.querySelectorAll('*'))].map(gorunum).join('|') };
      }),
    );
  // #1285 KK8 (v40 çipleri): çipin içi kategoriye göre farklı (Hepsi ikonsuz, diğerleri renkli ikonlu); seçimle değişen tek ortak
  // görünüm çipin kendi zemini (beyaz → Lacivert). Yalnız o okunur.
  const cipDurumlari = (cipler: Locator) =>
    cipler.evaluateAll((ogeler) => ogeler.map((oge) => ({ secili: oge.getAttribute('aria-selected'), imza: getComputedStyle(oge).backgroundColor })));
  const sekmeyiSec = async (sekmeler: Locator, hedef: number, eski: number | null, oku: (l: Locator) => ReturnType<typeof sekmeDurumlari> = sekmeDurumlari) => {
    const once = await oku(sekmeler);
    let son = { tamam: false, neden: 'denenmedi' };
    await k.olc(
      () => sekmeler.nth(hedef).tap(),
      async () => {
        const t0 = Date.now();
        do {
          son = secimGecti(once, await oku(sekmeler), hedef, eski);
          if (son.tamam) return;
          await bekle(200);
        } while (Date.now() - t0 < 5_000);
      },
    );
    if (!son.tamam) throw new Error(`sekme seçili olmadı: ${son.neden}`);
    return son.neden;
  };

  // ---------------------------------------------------------------- 1. Giriş, ardından ana sayfa
  const girisTamam = await k.adim('1-giris', 'Giriş ve ana sayfa', async () => {
    await k.olc(
      () => page.goto('/', { waitUntil: 'commit' }),
      () => expect(page.getByTestId('ana-arama-alani')).toBeVisible({ timeout: 45_000 }),
      45_000,
    );
    if (/\/giris\b/.test(new URL(page.url()).pathname)) throw new Error('giriş ekranı göründü: oturum alınmadı');
    // #1066 KK2: içerik gelmeden önceki an (iskelet) de görülsün; ölçüme girmez. İskelet 300 ms eşikten sonra çizilir (`Iskelet.tsx`),
    // bu yüzden önce iskelet bloğu ya da içerik beklenir (en çok 3 sn). İçerik iskeletten önce geldiyse görüntü alınmaz.
    const kesfet = page.getByTestId('kesfet-kapsayici');
    await expect(kesfet.getByTestId(/^iskelet-/).filter({ visible: true }).first().or(page.locator('[data-testid="kesfet-kapsayici"][aria-busy="false"]')))
      .toBeVisible({ timeout: 3_000 })
      .catch(() => undefined);
    if ((await kesfet.getAttribute('aria-busy', { timeout: 1_000 }).catch(() => null)) === 'true') await k.ekGoruntu('kesfet-yukleniyor');
    // #1039 KK1: arama alanı beklerken de gerçek; göründüğü an ekran ilk 300 ms'de olabilir (iskelet kasıtlı olarak yok) ve
    // görüntü boş çıkıyordu (koşu 6). Adımın görüntüsü içerik gelince alınır (ölçüme girmez).
    // #1066 KK1: 20 sn'de gelmezse uyarı adımın notu olur (ozet.json), yalnız konsola yazılmaz; adım yine geçer.
    return expect(kesfet).toHaveAttribute('aria-busy', 'false', { timeout: 20_000 }).then(
      () => undefined,
      () => '#1039: Keşfet 20 sn içinde yüklenmedi; görüntü yükleniyor halinde',
    );
  });
  if (!girisTamam) {
    k.yaz();
    throw new Error('Giriş olmadı; senaryolar çalışmadı (ozet.json)');
  }

  // ---------------------------------------------------------------- 2. "Nereye gitmek istersin?" → şehir, tarih, kişi, Kur
  // #1021: etiket tam eşleşir. Varsayılan (parça) eşleşme ana sayfadaki "Şehir, gezi ya da yer ara" gibi etiketleri de alıyordu
  // (web'de önceki ekran DOM'da kalır): katı mod hatası, şehir yazılamadı, gezi kurulamadı (koşu 2, adım 3).
  const sehirKutusu = () => page.getByLabel(tr.geziKur.sehirEtiket, { exact: true }).filter({ visible: true });
  await k.adim('2-kur', '"Nereye gitmek istersin?" kutusu', async () => {
    await k.olc(
      () => page.getByTestId('ana-arama-alani').tap(),
      () => expect(sehirKutusu()).toBeVisible({ timeout: 15_000 }),
    );
  });
  await k.adim('2-kur', `Şehir yaz: ${SEHIR}`, async () => {
    const kutu = sehirKutusu();
    await kutu.tap();
    // Ölçüm son tuşla başlar: yazma süresi dokunuş → değişiklik süresine girmez.
    await kutu.pressSequentially(SEHIR.slice(0, -1), { delay: 60 });
    await k.olc(
      () => kutu.press(SEHIR.slice(-1)),
      () => expect(page.getByTestId('nereye-satir-0')).toBeVisible({ timeout: 15_000 }),
    );
  });
  // #1058 KK2: ara satır kalktı; listedeki ilk şehre dokunmak doğrudan tarih adımını açar. Nereye adımı açılırsa KK2 bozuk
  // sayılır (adım düşer); senaryonun kalanı için şehir bir sonraki adımda Nereye'den seçilir.
  // #1504 KK1: `tamam_ms` (dokunuştan "Ne zaman?"a) yanında `cozum_ms` (dokunuştan sihirbazın açılma çağrısına; uygulamanın
  // `__sihirbazAcilis` işareti, sayfa saati). Fark sihirbazın ilk çizimidir. Not: adımdaki Google isteği sayısı (KK3; yalnız sayı).
  await k.adim('2-kur', 'Şehri seç: doğrudan tarih', async () => {
    const neZaman = page.getByText(tr.sihirbaz.nezaman.belliMi, { exact: true });
    const nereye = page.getByText(tr.sihirbaz.nereye.baslik, { exact: true });
    const googleOnce = { ...k.google };
    // Dokunuşun sayfa saatindeki anı: yakalama aşamasında ilk `touchstart`/`pointerdown` (ölçümün kendi süresine girmez).
    const once = await page
      .evaluate((ad) => {
        const w = window as unknown as Record<string, unknown>;
        const g: { t0: number | null } = { t0: null };
        w[`${ad}Dokunus`] = g;
        const yaz = () => {
          if (g.t0 === null) g.t0 = performance.now();
        };
        for (const olay of ['touchstart', 'pointerdown']) window.addEventListener(olay, yaz, { capture: true, once: true });
        return (w[ad] as { sayi: number } | undefined)?.sayi ?? 0;
      }, SIHIRBAZ_ISARETI)
      .catch(() => null);
    await k.olc(
      () => page.getByTestId('nereye-satir-0').tap(),
      () => expect(neZaman.or(nereye)).toBeVisible({ timeout: 20_000 }),
    );
    const sonra = await page
      .evaluate((ad) => {
        const w = window as unknown as Record<string, unknown>;
        return { t0: (w[`${ad}Dokunus`] as { t0: number | null } | undefined)?.t0 ?? null, isaret: (w[ad] as { sayi: number; son: number } | undefined) ?? null };
      }, SIHIRBAZ_ISARETI)
      .catch(() => null);
    k.ekSure({ cozum_ms: once !== null && sonra?.t0 != null ? cozumSuresi({ once, t0: sonra.t0, isaret: sonra.isaret }) : null });
    if (await nereye.isVisible()) throw new Error('KK2: şehre dokununca tarih adımı yerine Nereye adımı açıldı');
    await expect(neZaman).toBeVisible();
    return googleFarki(googleOnce, k.google);
  });
  await k.adim('2-kur', 'Nereye yedeği (varsa)', async () => {
    const nereye = page.getByText(tr.sihirbaz.nereye.baslik, { exact: true });
    if (!(await nereye.isVisible())) throw new Atla('tarih adımı doğrudan açıldı');
    // Senaryonun kalanı için: arama önerilerinden (Google Autocomplete) şehir seçilir.
    const oneri = page.getByRole('button', { name: new RegExp(`^${SEHIR}`) }).first();
    await oneri.waitFor({ timeout: 15_000 });
    await oneri.tap();
    await dugme(tr.sihirbaz.devam).tap();
    await expect(page.getByText(tr.sihirbaz.nezaman.belliMi, { exact: true })).toBeVisible({ timeout: 20_000 });
    return 'şehir öneriden seçildi (nereye adımı)';
  });
  const gunSec = async (gun: string) => {
    const hucre = page.getByTestId(`gun-${gun}`);
    for (let i = 0; i < 2 && !(await hucre.isVisible().catch(() => false)); i += 1) {
      await dugme(tr.sihirbaz.nezaman.sonrakiAy).tap();
      await bekle(300);
    }
    return hucre;
  };
  await k.adim('2-kur', 'Tarih: gidiş günü', async () => {
    const hucre = await gunSec(tarih(14));
    await k.olc(() => hucre.tap(), () => expect(page.getByTestId('donus-ipucu')).toBeVisible({ timeout: 5_000 }).catch(() => undefined));
  });
  await k.adim('2-kur', 'Tarih: dönüş günü (2 gün)', async () => {
    const hucre = await gunSec(tarih(15));
    await k.olc(() => hucre.tap(), () => expect(dugme(tr.sihirbaz.devam)).toBeEnabled({ timeout: 5_000 }));
  });
  await k.adim('2-kur', 'Kişi (varsa)', async () => {
    const kisi = page.locator('[data-testid^="kimlerle-"]');
    if ((await kisi.count()) === 0) throw new Atla('Kimlerle? satırı yalnız arkadaşı olan hesapta çıkar; test hesabının arkadaşı yok (davet linki gönderilmedi)');
    await k.olc(() => kisi.first().tap());
  });
  await k.adim('2-kur', 'Kur (Devam: gezi oluşur)', async () => {
    // #1448 KK1 · KK4: görüntü haritanın zemini (tilesloaded) gelince ya da en çok 1,5 sn sonra; süre `zemin_ms`, geç ise `zemin: gec`.
    const zeminOnce = await k.zeminHazirla(tr.sihirbaz.tm.rozet);
    await k.olc(
      () => dugme(tr.sihirbaz.devam).tap(),
      () => expect(page.getByTestId('tm-rozet').or(page.getByText(tr.sihirbaz.onerilenler.baslik, { exact: true })).first()).toBeVisible({ timeout: 30_000 }),
      30_000,
    );
    await k.zeminBekle(zeminOnce);
  });
  // #1056 KK4 · KK5 (kapanış kanıtı): sihirbazın "Neleri görmek istersin?" haritası. "Tüm Bolu"da ≥ 20 yer ve en az 4 ilçeden
  // yer; ilçeler listede okunan satırların kimliğinden, il listesi dosyasıyla (kendi içeriğimiz; yer adı ya da kimlik nota
  // yazılmaz). İki adımın ekran görüntüsü (Tüm Bolu ve Merkez) KK5'in web görüntüsüdür; yalnız şifreli arşivde.
  let merkezSecildi = false;
  const sihirbazHapi = (id: string) => page.getByTestId(`bolge-${id}`).filter({ visible: true }).first();
  await k.adim('2-kur', 'Sihirbaz haritası: Tüm Bolu ≥ 20 yer, ≥ 4 ilçe', async () => {
    if (SEHIR_GIRDI.toLocaleLowerCase('tr') !== 'bolu') throw new Atla('yalnız Bolu gezisinde (#1056 KK4)');
    const tum = sihirbazHapi('tum');
    await tum.waitFor({ timeout: 30_000 });
    await page.locator('[data-testid^="satir-"]').filter({ visible: true }).first().waitFor({ timeout: 30_000 });
    // Sanal liste: kaydırılabilir kap sonuna kadar kaydırılarak bütün satırların kimliği okunur, sonra başa dönülür
    // (yalnız okuma; görüntü listenin başıyla alınır).
    const satirlar = await listeKimlikleri(page.getByTestId('v33-liste').filter({ visible: true }).first());
    const s = tumIlKaniti({ hapMetni: await tum.innerText(), sablon: tr.kesfet.v24.tumIl, il: 'Bolu', satirlar, ilceler: BOLU_ILCELERI });
    if (!s.tamam) throw new Error(s.metin);
    return s.metin;
  });
  await k.adim('2-kur', 'Sihirbaz haritası: Merkez hapı', async () => {
    if (SEHIR_GIRDI.toLocaleLowerCase('tr') !== 'bolu') throw new Atla('yalnız Bolu gezisinde (#1056 KK5)');
    const merkez = page
      .getByRole('button', { name: new RegExp(`^${sablonDeseni(tr.kesfet.v24.bolge, { ad: sablonDeseni(tr.kesfet.v24.merkez), n: '\\d+' })}$`) })
      .filter({ visible: true })
      .first();
    // #1056 KK5 (koşu 11–12): "Merkez hapı yok" iki kez geldi, ekranda hangi hapların olduğu okunamıyordu. Hata metni görünen
    // hapları sayar. Bölge hapı bir yerin kısa adını da taşıyabilir (Google adı olabilir, test-kullanicisi.md): yalnız "Tüm …",
    // "Merkez" ve Bolu ilçe adları yazılır, diğerleri "<yer>". Bölge hapı yalnız konumlu yerlerden çıkar: yalnız "Tüm Bolu" varsa
    // il listesinin konumları dolmamıştır (#966), seçici değil.
    if (!(await merkez.waitFor({ timeout: 5_000 }).then(() => true, () => false))) {
      const bilinen = new Set<string>([tr.kesfet.v24.merkez, ...[...BOLU_ILCELERI.values()].filter((x): x is string => !!x)]);
      const haplar = (
        await page.locator('[data-testid^="bolge-"]:not([data-testid="bolge-kume"])').filter({ visible: true }).allInnerTexts()
      ).map((h) => {
        const m = /^(.*?) · (\d+)$/.exec(h.trim());
        if (!m) return '<yer>';
        const ad = m[1].startsWith('Tüm ') || bilinen.has(m[1]) ? m[1] : '<yer>';
        return `${ad} · ${m[2]}`;
      });
      throw new Error(`Merkez hapı yok; görünen haplar (${haplar.length}): ${haplar.join(' | ') || '—'}`);
    }
    // Seçim web'de `aria-selected` olarak yazılmaz (#1021 koşu 8); görüntü harita o bölgeye sığdıktan sonra alınır.
    await k.olc(() => merkez.tap(), () => bekle(1_500));
    merkezSecildi = true;
  });
  await k.adim('2-kur', 'Sihirbaz haritası: Tüm Bolu hapına dön', async () => {
    if (SEHIR_GIRDI.toLocaleLowerCase('tr') !== 'bolu') throw new Atla('yalnız Bolu gezisinde');
    // Merkez seçiliyken "Tüm Bolu" hapı yoksa ürün hatası (sonraki adımlar Merkez listesiyle sürerdi); seçilmediyse dönüş gerekmez.
    if (!merkezSecildi) throw new Atla('Merkez hapı seçilmedi; dönüş gerekmez');
    if (!(await varsaDokun(sihirbazHapi('tum')))) throw new Error('Merkez seçiliyken Tüm Bolu hapı bulunamadı');
    await bekle(1_000);
  });
  // #1021 (koşu 6): not, denenen satır sayısını yazıyordu ("3 yer eklendi"); gezide 1 yer vardı. Sayı artık alt çubuğun
  // "N yer"inden (gezideki gerçek yer sayısı); her dokunuştan sonra artması beklenir. Alt sayfa kısayken satırlar alt çubuğun
  // arkasında kalıyordu: önce satır görünene kadar tutamağa dokunulur (kısa → yarım → tam).
  // #1144 (koşu 8): satır kullanıcının yoluyla getirilir ve ekrandaki noktaya dokunulur; scrollIntoViewIfNeeded (ve locator.tap)
  // taşması gizli kabı kaydırıp kullanıcının göremeyeceği bir düzen kuruyordu. Döngü `oneriEkle.ts`'te; web uçtan uca testi
  // (e2e/sihirbazEkle1144.spec.ts) aynısını taklit Supabase'e karşı koşar. Eksik kalırsa hata metni nedenleri de sayar.
  await k.adim('2-kur', 'Önerilerden 3 yer ekle', async () => {
    const d = await onerilerdenEkle(page, { ilkDokunus: (dokun, artti) => k.olc(dokun, artti) });
    const s = eklemeSonucu(d);
    if (!s.tamam) throw new Error(s.metin);
    return s.metin;
  });
  await k.adim('2-kur', 'Planı kur', async () => {
    await k.olc(
      () => dugme(tr.sihirbaz.onerilenler.planiKur).last().tap(),
      () => page.waitForURL(/\/seyahat\/[0-9a-f-]{36}/, { timeout: 45_000 }),
      45_000,
    );
    seyahatAdresi();
    // "Planın hazır" ekranı: plana geç.
    const planaGec = page.getByText(tr.planV13.hazir.planaGec, { exact: true });
    if (await planaGec.waitFor({ timeout: 8_000 }).then(() => true, () => false)) await planaGec.tap();
    await engeller();
  });
  if (!seyahatAdresi()) {
    k.yaz();
    throw new Error('Gezi kurulamadı; sonraki senaryolar çalışmadı (ozet.json)');
  }

  // ---------------------------------------------------------------- 3. Yer ekle büyük haritası
  if (calissin('harita')) {
    const harita = page.getByTestId('harita-liste').getByTestId('harita-kap');
    const sayfa = page.getByTestId('v33-sayfa');
    const tutamak = page.getByTestId('v33-tutamak');
    await k.adim('3-harita', 'Yer ekle sekmesi', async () => {
      await engeller();
      await k.olc(
        () => sekme(tr.seyahatMenusu.kesfet).tap(),
        () => expect(harita).toBeVisible({ timeout: 30_000 }),
        30_000,
      );
      await page.locator('[data-testid="harita-liste"] gmp-advanced-marker').first().waitFor({ timeout: 30_000 }).catch(() => undefined);
    });
    const zoom = async (delta: number) => {
      const kutu = await harita.boundingBox();
      if (!kutu) throw new Error('harita görünmüyor');
      await page.mouse.move(kutu.x + kutu.width / 2, kutu.y + kutu.height / 3);
      await k.olc(() => page.mouse.wheel(0, delta));
      await bekle(1_200);
    };
    await k.adim('3-harita', 'Zoom 1: açılış', async () => {
      await expect(harita).toBeVisible();
      await bekle(1_000);
    });
    await k.adim('3-harita', 'Zoom 2: yakınlaş', () => zoom(-400));
    await k.adim('3-harita', 'Zoom 3: uzaklaş', () => zoom(800));
    // Haritanın kabı (taşması gizli) kaydırılmışsa harita, üst alan ve alt sayfa birlikte yukarı kayar; ölçümler bozulur. Hata
    // metinlerine eklenir (px; kabın ve atalarının toplamı). Dokunuşlar bu yüzden ekrandaki noktaya yapılır: locator.tap öğeyi
    // görünür kılmak için gizli kabı kaydırabilir (#1144).
    const kapKaydirmasi = () =>
      page
        .getByTestId('harita-liste')
        .evaluate((e) => {
          let t = 0;
          for (let n: Element | null = e; n; n = n.parentElement) t += n.scrollTop;
          return Math.round(t);
        })
        .catch(() => -1);
    const ortayaDokun = async (oge: Locator) => {
      const b = await oge.boundingBox();
      if (!b) throw new Error('dokunulacak öğe görünmüyor');
      await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    };
    // #1285 KK8 (v40, #1299): il listesinde bölge hapları yok; arama kutusunun sağındaki bölge seçici hapı "Bölge seç" sayfasını
    // açar, bölge satırına dokununca sayfa kapanır ve harita o bölgeye gider (eski "Bölge hapına dokun" adımının karşılığı;
    // koşu 17'de bu adım atlandığı için harita uzakta kaldı). Hap ve satırlar bölge adı taşır (Google adı olabilir): kayda yalnız
    // sayılar yazılır.
    await k.adim('3-harita', 'Bölge seçici: bölgeye git', async () => {
      const hap = page.getByTestId('v40-bolge-hapi').filter({ visible: true }).first();
      if (!(await hap.isVisible().catch(() => false))) {
        // v40 üst alanı varsa (çipler görünür) hapın yokluğu gerilemedir; üst alan hiç yoksa (il listesi yok) adım atlanır.
        if ((await page.locator('[data-testid^="v40-cip-"]').filter({ visible: true }).count()) > 0) throw new Error('kategori çipleri var ama bölge seçici hapı yok');
        throw new Atla('bölge seçici hapı yok (il listesi yok)');
      }
      const secici = page.getByTestId('v40-bolge-secici');
      const etiketOnce = await hap.getAttribute('aria-label');
      await k.olc(() => ortayaDokun(hap), () => expect(secici).toBeVisible({ timeout: 5_000 }));
      // KK8b: ilk satır Tüm {il}, sonra bölgeler; seçili satırda tik var.
      const bolgeSatirlari = secici.locator(
        '[data-testid^="v40-secici-"]:not([data-testid="v40-secici-perde"]):not([data-testid="v40-secici-kapat"]):not([data-testid="v40-secici-tik"]):not([data-testid="v40-secici-tum"])',
      );
      const n = await bolgeSatirlari.count();
      if (n === 0) {
        await varsaDokun(page.getByTestId('v40-secici-kapat'));
        throw new Error('bölge seçicide bölge satırı yok');
      }
      const hedef = bolgeSatirlari.filter({ hasNot: page.getByTestId('v40-secici-tik') }).first();
      await ortayaDokun(hedef);
      await expect(secici).toBeHidden({ timeout: 5_000 });
      // KK8c: seçince hap seçilen bölgenin adını alır; harita bölgeye sığana kadar beklenir.
      await expect(hap).not.toHaveAttribute('aria-label', etiketOnce ?? '', { timeout: 3_000 });
      await bekle(1_500);
      return `${n} bölge satırı; seçilmemiş ilk bölgeye gidildi, hap değişti`;
    });
    // #1289 B · #1299: liste = nokta + pin — listedeki her önerinin haritada bir işareti var (pin, nokta ya da listende; seçili
    // bölgenin kadrajında). İşaretler `Harita.web` `e2eIsareti`: `harita-oneri-{biçim}-{place_id}`. Kimlikler kayda yazılmaz.
    // #1309 KK1 (#1285 KK3 "kadrajdaki liste"): yalnız işareti o anki harita kadrajında (kutunun içinde, çizilmiş) olan öneriler
    // karşılaştırılır. İşareti kadraj dışında olan öneri `eksik` sayılmaz, ayrıca sayılır. Hiç işareti olmayan (ya da kutunun
    // içinde boyutsuz kalan) öneri `eksik`tir. Kadraj = harita kutusu: alt sayfanın örttüğü işaret de kadrajda sayılır. Kayda yalnız
    // sayılar yazılır.
    // #1332 KK4 (KK9b kuralı bölge seçiliyken de): liste = nokta + pin + gri pin. Bölge seçiliyken zeminin Google yer etiketleri
    // kapalı; "Yakındaki diğer yerler" satırlarının (`diger-ad-{place_id}`, #1020'nin mevcut çağrısıyla gelir; #1285 KK6a: bölge
    // seçilince hemen, liste kaydırılmadan) her birinin haritada gri işareti var: `harita-diger-{google|googleNokta}-{place_id}`. Öneri satırları gibi
    // kadraj dışındaki işaret ayrı sayılır; listede olmayan gri işaret `fazla`dır. Bölüm yoksa (sekmede bölüm yok, sonuç boş ya da
    // haritadan ekleme olmayan ekran) gri kısım 0 sayılır. Kimlikler kayda yazılmaz.
    await k.adim('3-harita', 'Liste = nokta + pin + gri pin', async () => {
      const listeKutusu = sayfa.getByTestId('v33-liste').filter({ visible: true }).first();
      // #1285 KK6a · KK6d: gri işaretler liste kaydırılmadan (alt sayfa sürüklenmeden) gelir; sayı kaydırmadan önce okunur.
      // #1506 Ürün madde 3: sorgu henüz yanıt vermemiş olabilir; saymadan önce en çok 3 sn gri işaret beklenir. Bölüm yoksa
      // (gri işaret hiç gelmeyecekse) bekleme sessizce biter, karar aşağıda satır sayısıyla verilir.
      const griIsaretleri = page.locator('[data-testid="harita-liste"] [data-testid^="harita-diger-"]');
      await expect
        .poll(() => griIsaretleri.count(), { timeout: 3_000 })
        .toBeGreaterThan(0)
        .catch(() => undefined);
      const griOnce = await griIsaretleri.count();
      const kimlikler = await listeKimlikleri(listeKutusu);
      if (kimlikler.length === 0) throw new Error('alt sayfanın listesinde satır yok');
      // Kaydırma bölümün satırlarını çizdirdi; satırlar yeniden okunur.
      await bekle(1_500);
      const digerKimlikler = await listeKimlikleri(listeKutusu, 'diger-ad-');
      const isaretler = await page
        .locator('[data-testid="harita-liste"] [data-testid^="harita-oneri-"], [data-testid="harita-liste"] [data-testid^="harita-diger-"]')
        .evaluateAll((ogeler) =>
          ogeler.map((o) => {
            const r = o.getBoundingClientRect();
            return { t: o.getAttribute('data-testid') ?? '', x: r.x + r.width / 2, y: r.y + r.height / 2, en: r.width };
          }),
        );
      const kutu = await harita.boundingBox();
      if (!kutu) throw new Error('harita kutusu ölçülemedi');
      const kutuda = (i: { x: number; y: number }) => i.x >= kutu.x && i.x <= kutu.x + kutu.width && i.y >= kutu.y && i.y <= kutu.y + kutu.height;
      // Önerinin işareti kadrajda mı: içeride ve çizilmiş (boyutlu) → biçimi; dışarıda → kadraj dışı. Aynı öneride kadrajdaki öne geçer.
      const bicimi = new Map<string, string>();
      const disarida = new Set<string>();
      const griBicimi = new Map<string, string>();
      const griDisarida = new Set<string>();
      for (const i of isaretler) {
        const g = /^harita-diger-(google|googleNokta)-(.+)$/.exec(i.t);
        if (g) {
          if (i.en > 0 && kutuda(i)) griBicimi.set(g[2], g[1]);
          else if (!kutuda(i)) griDisarida.add(g[2]);
          continue;
        }
        const m = /^harita-oneri-(pin|nokta|listende)-(.+)$/.exec(i.t);
        if (!m) continue;
        if (i.en > 0 && kutuda(i)) bicimi.set(m[2], m[1]);
        else if (!kutuda(i)) disarida.add(m[2]);
      }
      if (bicimi.size === 0) throw new Error(`haritada öneri işareti yok (${kimlikler.length} satır, kadraj dışında ${disarida.size}; yayındaki sürümde harita-oneri işareti var mı)`);
      const say = { pin: 0, nokta: 0, listende: 0 } as Record<string, number>;
      let kadrajda = 0;
      let kadrajDisi = 0;
      let eksik = 0;
      for (const id of kimlikler) {
        const b = bicimi.get(id);
        if (b) {
          say[b] += 1;
          kadrajda += 1;
        } else if (disarida.has(id)) kadrajDisi += 1;
        else eksik += 1;
      }
      // #1325 KK4: kimlik tam eşleşmeyle (place_id içinde "-" olabilir; sonek eşleşmesi başka önerinin işaretini sayardı).
      const domdakiler = new Set(isaretler.map((i) => /^harita-oneri-(?:pin|nokta|listende)-(.+)$/.exec(i.t)?.[1]).filter((x): x is string => !!x));
      const domdaYok = kimlikler.filter((id) => !domdakiler.has(id)).length;
      const dokum = `kadrajda ${kadrajda}, kadraj dışı ${kadrajDisi}; pin ${say.pin}, nokta ${say.nokta}, listende ${say.listende}`;
      if (eksik > 0) throw new Error(`listedeki ${kimlikler.length} önerinin ${eksik} tanesinin haritada işareti yok (${dokum}; ${domdaYok} tanesi DOM'da hiç yok)`);
      if (kadrajda === 0) throw new Error(`listedeki ${kimlikler.length} önerinin hiçbiri kadrajda değil (${dokum})`);
      const gri = { kadrajda: 0, kadrajDisi: 0, eksik: 0, google: 0, googleNokta: 0 } as Record<string, number>;
      for (const id of digerKimlikler) {
        const b = griBicimi.get(id);
        if (b) {
          gri[b] += 1;
          gri.kadrajda += 1;
        } else if (griDisarida.has(id)) gri.kadrajDisi += 1;
        else gri.eksik += 1;
      }
      const digerKume = new Set(digerKimlikler);
      const fazla = [...new Set([...griBicimi.keys(), ...griDisarida])].filter((id) => !digerKume.has(id)).length;
      const griDokum = `diğer yerler ${digerKimlikler.length} (kaydırmadan gri işaret ${griOnce}): kadrajda ${gri.kadrajda} (gri pin ${gri.google}, gri nokta ${gri.googleNokta}), kadraj dışı ${gri.kadrajDisi}, fazla ${fazla}`;
      // #1285 KK6a: gri kipte "diğer yerler" liste kaydırılmadan gelmeli; satır varken kaydırmadan önce haritada gri işaret yoksa hata.
      if (digerKimlikler.length > 0 && griOnce === 0) throw new Error(`diğer yerler kaydırmadan gelmedi: haritada gri işaret 0, kaydırınca ${digerKimlikler.length} satır (${griDokum})`);
      if (gri.eksik > 0) throw new Error(`listedeki ${digerKimlikler.length} diğer yerin ${gri.eksik} tanesinin haritada gri işareti yok (${griDokum}; ${dokum})`);
      if (fazla > 0) throw new Error(`haritada listede olmayan ${fazla} gri işaret var (${griDokum})`);
      return `liste ${kimlikler.length} öneri: ${dokum}; haritada kadrajdaki öneri işareti ${bicimi.size}; ${griDokum}`;
    });
    await k.adim('3-harita', 'Pine dokun → küçük kart', async () => {
      const kutu = await harita.boundingBox();
      let sayfaUst = (await sayfa.boundingBox())?.y ?? (kutu ? kutu.y + kutu.height : 844);
      // v40 (#1285): yalnız öneri işaretleri (pin, nokta) denenir; listende işaretinin kartı "+ Ekle" vermez, bölge adı ve otel
      // kart açmaz. Yayındaki sürümde işaret yoksa bütün işaretçiler (eski yol).
      const butun = page.locator('[data-testid="harita-liste"] gmp-advanced-marker');
      const oneri = butun.filter({ has: page.locator('[data-testid^="harita-oneri-pin-"], [data-testid^="harita-oneri-nokta-"]') });
      const pinler = (await oneri.count()) > 0 ? oneri : butun;
      const n = await pinler.count();
      // Üst alanın (arama, bölge seçici, kategori çipleri) altı: çiplerin alt kenarı; yoksa eski sınır.
      const cip = await page.locator('[data-testid^="v40-cip-"]').filter({ visible: true }).first().boundingBox().catch(() => null);
      const ustSinir = Math.max(150, cip ? Math.round(cip.y + cip.height + 12) : 0);
      const atlanan = { ust: 0, alt: 0, yan: 0, kucuk: 0 };
      // Listedeki yerin düğme etiketleri (YerEkleSatiri v18EkleEtiketi, kesfet.tsx ekleDurumu).
      const LISTEDE = new RegExp(
        [tr.ilOneri.listende, tr.ilOneri.listendeGuneEkle, tr.ilOneri.listendeGunde, tr.seyahatV7.guneEklenemediTekrar].map((x) => sablonDeseni(x)).join('|'),
      );
      let listedeAtlanan = 0;
      for (let i = 0; i < n; i += 1) {
        const b = await pinler.nth(i).boundingBox();
        if (!b || b.width < 8) {
          atlanan.kucuk += 1;
          continue;
        }
        const x = b.x + b.width / 2;
        const y = b.y + b.height / 2;
        // Üst alanın (arama, hap, çipler) ve alt sayfanın altında kalan pin dokunulmaz.
        if (y < ustSinir) atlanan.ust += 1;
        else if (y > sayfaUst - 12) atlanan.alt += 1;
        else if (x < 12 || x > 378) atlanan.yan += 1;
        if (y < ustSinir || y > sayfaUst - 12 || x < 12 || x > 378) continue;
        await k.olc(() => page.touchscreen.tap(x, y), () => expect(page.getByTestId('v33-kart')).toBeVisible({ timeout: 10_000 }));
        // #1021 koşu 11–12: #1065'ten beri listedeki yerler de turuncu ✓ pin; o kartta "+ Ekle" yeri çıkarır ve güne yerleştir
        // bildirimi çıkmaz. Listedeki yerin kartı kapatılır, sonraki pine geçilir.
        const etiket = await page.getByTestId('v33-kart-ekle').filter({ visible: true }).first().getAttribute('aria-label', { timeout: 3_000 });
        if (etiket === null) throw new Error('kartın ekle düğmesinde etiket yok');
        if (LISTEDE.test(etiket)) {
          listedeAtlanan += 1;
          await varsaDokun(page.getByTestId('v33-kart-kapat'));
          // Kart kapanmadan sonraki pine geçilirse eski kart okunur.
          await expect(page.getByTestId('v33-kart')).toBeHidden({ timeout: 3_000 });
          sayfaUst = (await sayfa.boundingBox())?.y ?? sayfaUst;
          continue;
        }
        return `${n} pin, ${i + 1}. pine dokunuldu (listede olduğu için atlanan: ${listedeAtlanan})`;
      }
      throw new Error(
        `listede olmayan dokunulabilir pin bulunamadı (${n} pin, listede: ${listedeAtlanan}; atlanan: üstte ${atlanan.ust}, sayfanın altında ${atlanan.alt}, yanda ${atlanan.yan}, küçük ${atlanan.kucuk}; üst sınır ${ustSinir} px, sayfa üst kenarı ${Math.round(sayfaUst)} px, kap kaydırması ${await kapKaydirmasi()} px)`,
      );
    });
    await k.adim('3-harita', '"+ Ekle" (karttan)', async () => {
      const ekle = page.getByTestId('v33-kart-ekle');
      if (!(await ekle.isVisible().catch(() => false))) throw new Error('kartta ekle düğmesi yok');
      await k.olc(() => ekle.tap(), () => bekle(1_500));
    });
    await k.adim('3-harita', 'Güne yerleştir bildirimi', async () => {
      // KK2.3: "+ Ekle" sonrası bildirim beklenir; çıkmazsa hata (atlanmaz). Şehir listesinde ekleme önce Google kimliğini
      // çözer (kesfet.tsx), bu yüzden 8 sn beklenir.
      // #1159 KK4: koşu 8–10'daki "bildirim çıkmadı" betikteydi: dokunulan pin listedeki yerindi (#1065'ten beri ✓ pin), "+ Ekle"
      // yeri çıkardı ve bildirim yalnız yeni eklenen yerde açılır (`kesfet.tsx` `listeyeEkle`: `eklenen.yeni`). #1188'den beri
      // listedeki pinler atlanıyor (yukarıda); koşu 13 ve sonrası geçti.
      const bildirim = page.getByTestId('gune-yerlestir-bildirimi');
      if (!(await bildirim.waitFor({ timeout: 8_000 }).then(() => true, () => false))) throw new Error('+ Ekle sonrası güne yerleştir bildirimi çıkmadı');
      const kutu = page.getByTestId('gune-yerlestir-kutular').getByRole('button').first();
      if (await kutu.isVisible().catch(() => false)) await k.olc(() => kutu.tap(), () => bekle(1_000));
    });
    await k.adim('3-harita', 'Kartı kapat', async () => {
      if (!(await varsaDokun(page.getByTestId('v33-kart-kapat')))) throw new Atla('kart açık değil');
    });
    // #1021 (koşu 6): fare sürüklemesi sayfayı oynatmıyordu; yedek tutamak dokunuşu her adımda bir sonraki yüksekliğe geçiyordu
    // (kısa → yarım → tam → yarım). Adımlar adlarından kaymıştı ("tam" yarıma, "yarım" tama, "kısa" yarıma getirdi). Artık her
    // adım adındaki yüksekliği hedefler, sonucu sayfanın ölçülen üst kenarından okur (küçük y = uzun sayfa) ve hedefe
    // varılmadıysa hata verir. Sıra: parmakla sürükleme (dokunmatik olaylar, yavaş bırakış), fare sürüklemesi, tutamağa
    // dokunma (yalnız yarım / tam: dokunuş kısa → yarım → tam → yarım döner, kısaya inmez).
    // #1440 KK2: süre yalnız bırakmadan ölçülür (`sure_ms`: bırakış → ilk görünür değişiklik, `tamam_ms`: sayfa yerine oturdu);
    // koşu 28'deki 3.937 ms'nin neredeyse tamamı betiğin kendi parmak hareketiydi (~70 adım × 25 ms + CDP gidiş-dönüşü). Parmak
    // hedefe varmadan bırakılır (`birakmaUst`): sayfa en yakın yüksekliğe kendisi oturur (KK1). "+ Ekle"den sonraki güne yerleştir
    // bildirimi sekme çubuğunun 12 pt üstünde, kısa sayfanın başlığının üstündedir. #1459 KK3: "N. güne eklendi" halinde bildirim
    // dokunuşu geçirir (#1440, `pointer-events: none`); betik beklemeden sürükler, böylece o düzeltme koşuda gerçekten sınanır.
    // Yalnız soru halinde (Geri al, gün kutuları: dokunuşu bildirim alır) kapanması beklenir, beklenen süre adımın notuna yazılır.
    const alanKutusu = () => page.getByTestId('harita-liste').boundingBox();
    const halOku = async () => {
      const a = await alanKutusu();
      return sayfaHali({ ust: (await sayfa.boundingBox())?.y, alanUst: a?.y, alanBoy: a?.height });
    };
    const HAL_ADI = tr.kesfet.v33.hal;
    type Birak = (f: () => Promise<unknown>) => Promise<unknown>;
    const parmakla = async (x: number, y0: number, y1: number, birak: Birak) => {
      const cdp: CDPSession | null = await context.newCDPSession(page).catch(() => null);
      if (!cdp) return false;
      try {
        const dokun = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) =>
          cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x, y }] });
        await dokun('touchStart', y0);
        // Her 25 ms'de en çok 10 px (≤ 400 px/sn; CDP gidiş-dönüşüyle daha yavaş): fırlatma eşiğinin (700 px/sn) altında,
        // bırakmadan önce de durulur; bırakınca en yakın yükseklik seçilir.
        const adim = Math.max(10, Math.ceil(Math.abs(y1 - y0) / 10));
        for (let i = 1; i <= adim; i += 1) {
          await dokun('touchMove', y0 + ((y1 - y0) * i) / adim);
          await bekle(25);
        }
        await bekle(150);
        await birak(() => dokun('touchEnd'));
        return true;
      } finally {
        await cdp.detach().catch(() => undefined);
      }
    };
    const fareyle = async (x: number, y0: number, y1: number, birak: Birak) => {
      await page.mouse.move(x, y0);
      await page.mouse.down();
      await page.mouse.move(x, y1, { steps: 30 });
      await bekle(150);
      await birak(() => page.mouse.up());
      return true;
    };
    // Bırakıştan sonra sayfanın üst kenarı iki yoklamada aynı kalınca yerine oturmuş sayılır (en çok 2 sn; hata vermez, hal
    // ayrıca denetlenir).
    const oturdu = async () => {
      let once = (await sayfa.boundingBox())?.y;
      for (let t0 = Date.now(); Date.now() - t0 < 2_000; ) {
        await bekle(50);
        const simdi = (await sayfa.boundingBox())?.y;
        if (simdi !== undefined && once !== undefined && Math.abs(simdi - once) < 0.5) return;
        once = simdi;
      }
    };
    const sayfayiGetir = async (hedef: 'kisa' | 'yarim' | 'tam') => {
      const bildirimT0 = Date.now();
      const bildirim = page.getByTestId('gune-yerlestir-bildirimi').filter({ visible: true });
      const durum = await bildirim
        .evaluateAll((el) => ({ acik: el.length > 0, soruyor: el.some((d) => getComputedStyle(d).pointerEvents !== 'none') }))
        .catch(() => ({ acik: false, soruyor: false }));
      if (durum.soruyor) await bildirim.waitFor({ state: 'hidden', timeout: 10_000 }).catch(() => undefined);
      // #1459 KK3: "eklendi" bildirimi açıkken sürüklendiyse notta görünür (koşu düzeltmeyi gerçekten sınadı mı).
      const eklendiAcik = durum.acik && !durum.soruyor;
      const bildirimMs = Date.now() - bildirimT0;
      const ilk = await sayfa.boundingBox();
      const once = await halOku();
      const yollar: string[] = [];
      const surukle = async (ad: string, yap: (x: number, y0: number, y1: number, birak: Birak) => Promise<boolean>) => {
        const b = await tutamak.boundingBox();
        const s = await sayfa.boundingBox();
        const a = await alanKutusu();
        if (!b || !s || !a) throw new Error('alt sayfa tutamağı yok');
        // Tutamaktan tutulur; sayfanın üst kenarı hedef yüksekliğe varmadan bırakılır (`birakmaUst`).
        const y0 = b.y + 6;
        const y1 = Math.min(843, Math.max(1, birakmaUst(hedef, once, { alanUst: a.y, alanBoy: a.height }) + (y0 - s.y)));
        const birak: Birak = yollar.length === 0 ? (f) => k.olc(f, oturdu, 2_000) : async (f) => {
          await f();
          await oturdu();
        };
        const yapildi = await yap(b.x + b.width / 2, y0, y1, birak);
        if (yapildi) {
          yollar.push(ad);
          await bekle(800);
        }
      };
      if (once !== hedef) await surukle('parmakla sürükleme', parmakla);
      if ((await halOku()) !== hedef) await surukle('fareyle sürükleme', fareyle);
      for (let i = 0; i < 2 && hedef !== 'kisa' && (await halOku()) !== hedef; i += 1) {
        await tutamak.tap();
        await bekle(800);
        yollar.push('tutamağa dokunma');
      }
      const son = await halOku();
      const sonra = await sayfa.boundingBox();
      // Tutamağın erişilebilir metni bölge adı içerebilir; kayda yalnız yükseklik adı ve üst kenar (px) yazılır.
      const kayma = await kapKaydirmasi();
      const bildirimNotu = bildirimMs > 100 ? `; güne yerleştir bildiriminin kapanması ${bildirimMs} ms beklendi` : eklendiAcik ? '; "eklendi" bildirimi açıkken sürüklendi' : '';
      const metin = `${once ? HAL_ADI[once] : '?'} → ${son ? HAL_ADI[son] : '?'}; üst kenar ${Math.round(ilk?.y ?? 0)} → ${Math.round(sonra?.y ?? 0)} px; ${yollar.length ? yollar.join(', ') : 'zaten bu yükseklikte'}${bildirimNotu}${kayma ? `; kap kaydırması ${kayma} px` : ''}`;
      if (son !== hedef) throw new Error(`sayfa ${HAL_ADI[hedef]} olmadı (${metin})`);
      return metin;
    };
    await k.adim('3-harita', 'Alt sayfa: tam', () => sayfayiGetir('tam'));
    await k.adim('3-harita', 'Alt sayfa: yarım', () => sayfayiGetir('yarim'));
    await k.adim('3-harita', 'Alt sayfa: kısa', () => sayfayiGetir('kisa'));
    // #1285 KK8 (v40, #1299): kategori sekmeleri alt sayfadan üst alana, ikonlu çiplere taşındı (Hepsi, Yemek, Kahve, Tarih,
    // Doğa, Çarşı). Seçim web'de `aria-selected` olarak yazılmaz; çipin seçimle değişen görünümü (zemin, yazı rengi, kalınlık)
    // okunur (`cipDurumlari`). KK9: çip seçilince alt sayfanın öneri sayısı (tutamağın erişilebilir adı) o kategorininkine iner.
    await k.adim('3-harita', 'Kategori çipi değiştir', async () => {
      const cipler = page.locator('[data-testid^="v40-cip-"]').filter({ visible: true });
      const durum = await cipDurumlari(cipler);
      // v40'ta Hepsi çipi her zaman var: çip hiç yoksa üst alan yok (atlanır); tek çip varsa kategori çipleri kayıp (hata).
      if (durum.length === 0) throw new Atla('kategori çipi yok');
      if (durum.length < 2) throw new Error(`yalnız ${durum.length} kategori çipi var`);
      // İki çipte (Hepsi + tek kategori) seçili olan görünümden ayrılamaz: açılışta Hepsi (ilk çip) seçilidir.
      const eski = durum.length === 2 ? (seciliSekme(durum) ?? 0) : seciliSekme(durum);
      if (eski == null) throw new Error(`seçili kategori çipi okunamadı (${durum.length} çip)`);
      const hedef = eski + 1 < durum.length ? eski + 1 : eski - 1;
      const SAYI = new RegExp(sablonDeseni(tr.kesfet.v37.baslik, { n: '(\\d+)' }));
      const sayi = async () => {
        const m = SAYI.exec((await tutamak.getAttribute('aria-label')) ?? '');
        return m ? Number(m[1]) : null;
      };
      const nOnce = await sayi();
      const neden = (await sekmeyiSec(cipler, hedef, eski, cipDurumlari)).replace('yazı ve alt çizgi', 'zemin');
      await bekle(500);
      const nSonra = await sayi();
      // KK9: sayı okunmalı; Hepsi'nden bir kategoriye geçince öneri sayısı artamaz.
      if (nOnce == null || nSonra == null) throw new Error(`alt sayfanın öneri sayısı okunamadı (önce ${nOnce ?? '-'}, sonra ${nSonra ?? '-'})`);
      if (eski === 0 && hedef > 0 && nSonra > nOnce) throw new Error(`Hepsi çipinden kategoriye geçince öneri sayısı arttı (${nOnce} → ${nSonra})`);
      return `${durum.length} çip; ${eski + 1}. çipten ${hedef + 1}. çipe geçildi (${neden}); öneri ${nOnce} → ${nSonra}`;
    });
  }

  // ---------------------------------------------------------------- 4. Plan: gün haritası, günü kaldır + geri al
  if (calissin('plan')) {
    await k.adim('4-plan', 'Plan sekmesi', async () => {
      await engeller();
      await k.olc(
        () => sekme(tr.seyahatMenusu.program).tap(),
        () => expect(dugme(kalip(`${tr.program.gunSec} · `, false)).first()).toBeVisible({ timeout: 30_000 }),
        30_000,
      );
    });
    // #1021 (koşu 6): gün kartı seçicisi "N. gün · " ile başlayan ilk düğmeyi alıyordu; adım 25 1. günün detayını açtığı için
    // adım 26'da genel bakış (ve boş 2. günün kartı) ekranda değildi, ilk eşleşme de gizli bir öğe olabiliyordu → "2. gün yok".
    // Artık yalnız görünen gün kartı aranır (`planV13.kartEtiket`, dolu ve "Boş gün" kartı; tarihli ve tarihsiz başlık) ve
    // önce genel bakışa dönülür. Genel bakış kartında uzun basma yok: gün, kendi detayındaki "Gün seçenekleri" → "Bu günü
    // kaldır" ile kaldırılır (#905 KK1).
    let gunKaldirildi = false;
    let geriAlNotu: string | null = null;
    const gunKarti = (n: number) => page.getByRole('button', { name: gunKartiDeseni(n, tr.planV13) }).filter({ visible: true }).first();
    // #1021 (koşu 8): bugün olmayan günün kartı gün detayını değil, gün haritasını açar (program.tsx `gunuAc` → `haritayiAc`).
    // Oradan dönüş sol üstteki "‹ Plan" hapıdır (`HaritaEkrani` `GeriHapi`, etiketi `genel.geri`); yalnız "Plana dön" (gün
    // detayı) aranıyordu, adım 27 gün haritasında kaldı ve 2. günün kartını bulamadı. Dönülemezse adım hata verir.
    const genelBakisa = async () => {
      if (await gunKarti(1).isVisible().catch(() => false)) return;
      const planaDon = page.getByRole('button', { name: tr.planV13.geri, exact: true }).filter({ visible: true });
      const haritadanGeri = page
        .getByRole('button', { name: tr.genel.geri, exact: true })
        .filter({ visible: true, hasText: new RegExp(`^\\s*${tr.plan.baslik}\\s*$`) });
      if (!(await varsaDokun(planaDon))) await varsaDokun(haritadanGeri);
      if (!(await gunKarti(1).waitFor({ timeout: 10_000 }).then(() => true, () => false))) throw new Error('Plan genel bakışına dönülemedi (gün detayı ya da gün haritasından geri)');
      await bekle(500);
    };
    // #1287 KK1 (#1269 KK3): yalnız ekran görüntüsü değil, sığma ölçülür. 390×844'te günün her işaretçisinin DOM kutusunun alt
    // kenarı (`top + height`) alt sayfanın (`AltSayfa`, `alt-sayfa`) üstünden yukarıda olmalı. Günün işaretçisi: soluk olmayan
    // (diğer günlerin pinleri `SOLUK_PIN` opaklığıyla çizilir; program haritaVerisi KK5). #1296 KK1: yalnız durak ve otel pinleri
    // ölçülür (`Harita.web` `harita-pin`); gün hapı ve bacak hapları da `AdvancedMarker` ama ölçüme girmez. #1296 KK2: adım yalnız
    // "Harita yüklenemedi" kutusunda atlanır; harita yüklendiği halde 15 sn'de pin yoksa hata verir.
    await k.adim('4-plan', 'Gün haritası (1. gün, rota çizgisi, işaretçiler sayfanın üstünde)', async () => {
      await genelBakisa();
      // #1542 KK5: gün kartına dokunuştan adımın sonuna kadar giden route-legs ve route-matrix sayısı ayrı yazılır (yalnız sayı).
      k.rotaSay();
      const gun1 = gunKarti(1);
      const isaretci = page.locator('gmp-advanced-marker').filter({ has: page.getByTestId('harita-pin') });
      const yuklenemedi = page.getByText(tr.harita.yuklenemedi, { exact: true }).filter({ visible: true });
      // #1321: süre sabit bir beklemeyle değil, sonuçla ölçülür (önceden `bekle(2_500)`: her koşuda ~2,56 sn yazılıyordu). Sonuç:
      // günün bir işaretçisi göründü VE saatler geldi (üst şerit, gün başlığı ve bacak hapında "hesaplanıyor…" kalmadı).
      // #1375 KK1: iki aşama ayrı yazılır (`tamam_ms` yerine): `harita_ms` = harita hazır, ilk pin göründü; `bacak_ms` =
      // `route-legs` cevabı geldi, "hesaplanıyor…" kalktı. Gelmeyen aşamanın süresi boş kalır (süre uydurulmaz). İşaretçi–sayfa
      // ölçümü yine yapılır; saat hatası ve sığma hatası aynı hata metninde raporlanır.
      const hesaplaniyor = page.getByText(tr.program.liste.hesaplaniyor).filter({ visible: true });
      // Kapanış içinde yazılır; tür daraltması `null`a sabitlemesin.
      let saatHatasi = null as string | null;
      try {
        await k.olc(
          () => gun1.tap(),
          async (isaretle) => {
            // Gizli sekmelerdeki haritaların (Yer ekle) işaretçileri DOM'da kalır; yalnız görünenler bekleniyor (boyutsuz olan sayılmaz).
            await isaretci.filter({ visible: true }).first().waitFor({ timeout: 15_000 });
            isaretle('harita_ms');
            if (!(await expect(hesaplaniyor).toHaveCount(0, { timeout: 10_000 }).then(() => true, () => false))) {
              saatHatasi = 'saatler pin göründükten 10 sn sonra hâlâ "hesaplanıyor…"';
              throw new Error(saatHatasi);
            }
            isaretle('bacak_ms');
          },
          25_000,
          ['harita_ms', 'bacak_ms'],
        );
      } catch {
        // Aşama gelmedi (`harita_ms` ya da `bacak_ms` boş): nedeni aşağıda, sığma ölçümüyle birlikte yazılır.
      }
      if (!(await isaretci.filter({ visible: true }).first().isVisible().catch(() => false))) {
        if ((await yuklenemedi.count()) > 0) throw new Atla('harita yüklenmedi ("Harita yüklenemedi" kutusu); sığma ölçülemedi');
        const kap = await page.getByTestId('harita-kap').filter({ visible: true }).count();
        throw new Error(`gün haritasında 15 sn içinde hiç durak ya da otel pini yok ("Harita yüklenemedi" kutusu yok; harita kabı ${kap > 0 ? 'var' : 'yok'})`);
      }
      // Kamera sığdırması ve sayfa yerine otursun.
      await bekle(1_500);
      const sayfaUst = (await page.getByTestId('alt-sayfa').filter({ visible: true }).first().boundingBox())?.y;
      if (sayfaUst === undefined) throw new Error('gün haritasında alt sayfa (durak listesi) yok');
      const kutular = await isaretci.evaluateAll((els) =>
        els.flatMap((el) => {
          if (!el.querySelector('[data-testid="harita-pin"]')) return [];
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return [];
          // Başka günün (soluk) pini: opaklık sarmalayıcısı (`Harita.web` `isaretciOpakligi`, işaretçinin ilk alt öğe zinciri)
          // ya da gün pininde `gun-daire` yarı saydam. İçteki başka yarı saydam öğeler (ör. kuyruk çizgisi 0,6) günün pinini
          // soluk saydırmaz.
          const zincir: Element[] = [el];
          for (let n = el.firstElementChild, i = 0; n && i < 4; n = n.firstElementChild, i += 1) zincir.push(n);
          const gunDaire = el.querySelector('[data-testid="gun-daire"]');
          const soluk = [...zincir, ...(gunDaire ? [gunDaire] : [])].some((n) => Number(getComputedStyle(n).opacity) < 0.99);
          return soluk ? [] : [{ ust: r.top, alt: r.top + r.height }];
        }),
      );
      if (kutular.length === 0) throw new Error('günün durak ya da otel pini yok (hepsi soluk ya da boyutsuz)');
      const tasan = kutular.filter((b) => b.alt >= sayfaUst);
      const enAlt = Math.round(Math.max(...kutular.map((b) => b.alt)));
      // #1321: sığma ölçümü saat hatasından önce; ikisi de varsa aynı hata metninde.
      const hatalar = [
        ...(tasan.length > 0 ? [`${kutular.length} işaretçinin ${tasan.length}'i alt sayfanın altında kaldı (en alt ${enAlt} ≥ sayfa üstü ${Math.round(sayfaUst)})`] : []),
        ...(saatHatasi ? [saatHatasi] : []),
      ];
      if (hatalar.length > 0) throw new Error(hatalar.join('; '));
      return `${kutular.length} işaretçi sayfanın üstünde (en alt ${enAlt} < sayfa üstü ${Math.round(sayfaUst)}); saatler geldi; rota çizgisi ekran görüntüsünde`;
    });
    // #1021 (koşu 9): #1060'tan beri bugün olmayan günün kartı gün detayını değil, gün haritasını açar; "Gün seçenekleri"
    // (Düzenle) yalnız bugünün gün detayında. Gün haritasında gün menüsü ⋯ (`program.diger`) → "Günü kaldır" (`gunler.gunuSil`)
    // ile açılır (program.tsx). İkisi de olmazsa adım hata verir. Gün haritasında kaldırınca harita açık kalır: sonuç "2. gün
    // kaldırıldı" bandıdır (`gunMenusu.kaldirildi`; sunucu kaldırınca çıkar); gün detayından kaldırınca genel bakış da denetlenir.
    await k.adim('4-plan', 'Günü kaldır (2. gün, gün menüsü → Bu günü kaldır)', async () => {
      await genelBakisa();
      const gun2 = gunKarti(2);
      // Senaryo 2 her koşuda 2 günlük gezi kurar: 2. günün kartı yoksa hata (atlanmaz).
      if (!(await gun2.waitFor({ timeout: 5_000 }).then(() => true, () => false))) throw new Error('2. günün kartı genel bakışta yok');
      const bos = (await gun2.getAttribute('aria-label'))?.includes(tr.planV13.bosGun) ?? false;
      await gun2.tap();
      const secenekler = page.getByRole('button', { name: tr.planV13.duzenleEtiket, exact: true }).filter({ visible: true }).first();
      const diger = page.getByRole('button', { name: tr.program.diger, exact: true }).filter({ visible: true }).first();
      if (!(await secenekler.or(diger).first().waitFor({ timeout: 10_000 }).then(() => true, () => false))) {
        throw new Error('2. gün açıldı ama gün menüsüne giden düğme yok (Gün seçenekleri ya da Diğer)');
      }
      const detaydan = await secenekler.isVisible().catch(() => false);
      if (detaydan) await secenekler.tap();
      else {
        await diger.tap();
        const gunuSil = page.getByRole('button', { name: tr.gunler.gunuSil, exact: true }).filter({ visible: true }).last();
        await gunuSil.waitFor({ timeout: 5_000 });
        await gunuSil.tap();
      }
      const kaldir = page.getByRole('button', { name: tr.gunMenusu.kaldir }).filter({ visible: true }).last();
      await kaldir.waitFor({ timeout: 5_000 });
      const bantMetni = tr.gunMenusu.kaldirildi.replace('{n}', '2');
      const bant = page.getByText(bantMetni, { exact: true }).or(page.getByLabel(bantMetni, { exact: true })).filter({ visible: true }).first();
      await k.olc(() => kaldir.tap(), async () => {
        if (!(await bant.waitFor({ timeout: 10_000 }).then(() => true, () => false))) throw new Error('Bu günü kaldır sonrası 2. gün kaldırıldı bandı çıkmadı');
        // Gün detayından kaldırınca genel bakışa dönülür (#667): 1. günün kartı görünür, 2. günün kartı yok.
        if (detaydan) {
          await expect(gunKarti(1)).toBeVisible({ timeout: 10_000 });
          await expect(gunKarti(2)).toBeHidden({ timeout: 10_000 });
        }
      });
      gunKaldirildi = true;
      // "Geri al" bandı 5 sn (GUN_GERI_AL_MS) kalır: bu adımın ekran görüntüsü ve sonraki adımın başı yavaş çalıştırıcıda bu
      // süreyi aşabilir. Bant burada, kart kaybolur kaybolmaz aranır ve dokunulur; sonraki adım sonucu (2. gün geri geldi mi) denetler.
      const geri = page.getByRole('button', { name: tr.listem.geriAl, exact: true }).filter({ visible: true }).first();
      const kaldirmaNotu = `${bos ? 'boş 2. gün' : '2. gün'} kaldırıldı (${detaydan ? 'gün detayı › Gün seçenekleri' : 'gün haritası › Diğer › Günü kaldır'})`;
      if (!(await geri.waitFor({ timeout: 3_000 }).then(() => true, () => false))) {
        geriAlNotu = 'gün kaldırıldıktan sonra Geri al bandı çıkmadı';
        return `${kaldirmaNotu}; Geri al bandı yok`;
      }
      geriAlNotu = await geri.tap({ timeout: 3_000 }).then(
        () => null,
        () => 'Geri al bandına dokunulamadı',
      );
      return `${kaldirmaNotu}; Geri al'a hemen dokunuldu (sonucu sonraki adımda)`;
    });
    await k.adim('4-plan', 'Geri al (2. gün geri gelir)', async () => {
      // Kaldırma başarılıysa bant ve geri alma beklenir; çıkmazsa hata (atlanmaz).
      if (!gunKaldirildi) throw new Atla('2. gün kaldırılamadı; geri alınacak bir şey yok');
      if (geriAlNotu) throw new Error(geriAlNotu);
      // Gün haritasından kaldırıldıysa harita açık: genel bakışa dönülüp 2. günün kartı aranır.
      await genelBakisa();
      await expect(gunKarti(2)).toBeVisible({ timeout: 15_000 });
      return 'Geri al dokunuşu önceki adımın sonunda (bant 5 sn kalır); 2. günün kartı geri geldi';
    });
  }

  // ---------------------------------------------------------------- 5. Çanta
  if (calissin('canta')) {
    // #1021 (koşu 9): çanta bu gezide ilk açılışta "Listemden doldur"la açılır (`ListedenDoldur`, #806 KK3). Eşya listesi yüklenirken
    // altta "Boş başla" görünür; liste boşsa (test hesabı) yerini "Çantaya geç" alır, tür seçilmeden pasiftir (#817 KK8). "Boş
    // başla"ya tam o arada dokunulunca dokunuş boşa gidebiliyor, çanta açılmıyordu (koşu 9, adım 30). Sekmeler görünene kadar:
    // "Boş başla", ya da "Çantaya geç" (pasifse önce ilk tür hapı). Geçilemezse adım hata verir.
    const benimSekmesi = () => page.getByRole('tab', { name: kalip(tr.canta.v28.sekmeBenim) }).filter({ visible: true });
    const bosBaslaDugmesi = page.getByRole('button', { name: tr.canta.doldur.bosBasla, exact: true }).filter({ visible: true }).first();
    const cantayaGecDugmesi = page.getByRole('button', { name: tr.canta.doldur.cantayaGec, exact: true }).filter({ visible: true }).first();
    const cantayaGec = async () => {
      const yollar: string[] = [];
      for (let i = 0; i < 4; i += 1) {
        if (await benimSekmesi().first().waitFor({ timeout: 2_500 }).then(() => true, () => false)) return yollar;
        if (await bosBaslaDugmesi.isVisible().catch(() => false)) {
          await bosBaslaDugmesi.tap({ timeout: 3_000 }).catch(() => undefined);
          yollar.push('Boş başla');
        } else if (await cantayaGecDugmesi.isVisible().catch(() => false)) {
          if (!(await cantayaGecDugmesi.isEnabled().catch(() => false))) {
            // Pasifken listede eşya satırı yok: görünen onay kutuları yalnız tür haplarıdır.
            const tur = page.getByRole('checkbox').filter({ visible: true }).first();
            if (await varsaDokun(tur)) yollar.push('ilk tür seçildi');
          }
          await cantayaGecDugmesi.tap({ timeout: 3_000 }).catch(() => undefined);
          yollar.push('Çantaya geç');
        }
      }
      if (!(await benimSekmesi().first().isVisible().catch(() => false))) {
        throw new Error(`Listemden doldur ekranından çantaya geçilemedi (${yollar.join(', ') || 'Boş başla ve Çantaya geç yok'})`);
      }
      return yollar;
    };
    await k.adim('5-canta', 'Çanta (Gezi › Diğer seçenekler › Çanta)', async () => {
      await geziSekmesi();
      await dugme(tr.seyahatV7.menu).tap();
      // #1037: satır açık menünün içinde aranır (web'de Modal `role="dialog"`). Plan modunda gövdedeki "Çanta" girişi (#869 KK10)
      // DOM'da menüden önce gelir; `.first()` onu seçince perde dokunuşu keser, Playwright her denemede arkadaki listeyi başka
      // hizayla kaydırır (ekran "zıplar") ve dokunuş 20 sn'de düşer.
      const menu = page.getByRole('dialog').last();
      const oge = menu.getByRole('button', { name: new RegExp(`^${tr.canta.menu}`) }).or(menu.getByText(tr.canta.menu, { exact: true })).first();
      try {
        await k.olc(() => oge.tap(), () => expect(benimSekmesi().or(bosBaslaDugmesi).or(cantayaGecDugmesi).first()).toBeVisible({ timeout: 20_000 }));
      } catch (e) {
        // Açık kalan menü sonraki adımları (Harcama, Paylaş) kapatmasın: önce Escape, kapanmadıysa menüdeki "Vazgeç".
        if (await menu.isVisible().catch(() => false)) {
          await page.keyboard.press('Escape').catch(() => undefined);
          if (await menu.isVisible().catch(() => false)) await varsaDokun(menu.getByRole('button', { name: tr.genel.vazgec, exact: true }).last());
        }
        throw e;
      }
      const yollar = await cantayaGec();
      await engeller();
      if (yollar.length > 0) return `Listemden doldur açıldı; ${yollar.join(', ')}`;
    });
    const kategoriArtisi = () =>
      page.getByRole('button', { name: new RegExp(`^(${[...Object.values(tr.canta.v36.kategoriyeEkle), tr.canta.v36.kategoriyeEkleOzel].map((m) => kalip(m).source.slice(1, -1)).join('|')})$`) });
    const bantlaEkle = async (ad: string) => {
      const arti = kategoriArtisi();
      if ((await arti.count()) === 0) throw new Error('kategori bandında artı yok');
      await arti.first().tap();
      const yazi = page.getByTestId('satir-ici-yazi');
      await yazi.waitFor({ timeout: 5_000 });
      await yazi.fill(ad);
      await k.olc(() => page.getByTestId('satir-ici-ekle').tap(), () => expect(page.getByText(ad, { exact: true }).first()).toBeVisible({ timeout: 10_000 }));
    };
    // #1021 (koşu 8): boş çantada kategori bandı (ve bant artısı) yok; boş durumda "Listemden doldur" ve altta "+ Eşya ekle"
    // (`BenimCantam`), boş Ortak listede ortada "+ Ortak eşya ekle" (`OrtakListe`). Bant varsa bant artısıyla satır içi eklenir;
    // yoksa düğme Hızlı ekle'yi açar (`HizliEkle`): yaz, "“ad” ekle" (`hizli-yeni-ekle`), "Az önce eklendi"de görünür, geri,
    // listede görünür. Hiçbiri yoksa ya da eşya listede görünmezse adım hata verir.
    // #1159 KK3: Hızlı ekle'de "Profilime de kaydet" işaretliyse kaldırılır (uygulamada Benim çantam'da varsayılan işaretli,
    // `HizliEkle.tsx` `profilime`); eşya test hesabının profil listesine girmez, "Listemden doldur"un boş hali her koşuda denenir.
    // İşaret `aria-checked`tan okunur (#1159 KK5); öznitelik yoksa (eski yayın) varsayılan işaretli sayılıp bir kez dokunulur.
    const profilimeKaydetmeyi = async (varsayilanIsaretli: boolean) => {
      const kutu = page.getByRole('checkbox', { name: tr.canta.hizli.profilime, exact: true }).filter({ visible: true }).first();
      if (!(await kutu.isVisible().catch(() => false))) return 'kutu yok';
      const once = await kutu.getAttribute('aria-checked');
      if (once === 'false' || (once === null && !varsayilanIsaretli)) return 'zaten işaretsiz';
      await kutu.tap();
      if (once === null) return 'işaret kaldırıldı (öznitelik yok)';
      await expect(kutu).toHaveAttribute('aria-checked', 'false', { timeout: 3_000 });
      return 'işaret kaldırıldı';
    };
    const esyaEkle = async (ad: string, dugmeler: string[], profilimeVarsayilan = false) => {
      if ((await kategoriArtisi().count()) > 0) {
        await bantlaEkle(ad);
        return 'bant artısıyla';
      }
      const ac = page
        .getByRole('button', { name: new RegExp(`^(${dugmeler.map((d) => kalip(d).source.slice(1, -1)).join('|')})$`) })
        .filter({ visible: true })
        .last();
      if (!(await ac.waitFor({ timeout: 5_000 }).then(() => true, () => false))) throw new Error('kategori bandında artı da eşya ekle düğmesi de yok');
      await ac.tap();
      const kutu = page.getByLabel(tr.canta.hizli.yerTutucu, { exact: true }).filter({ visible: true });
      await kutu.waitFor({ timeout: 10_000 });
      await kutu.fill(ad);
      const profilime = await profilimeKaydetmeyi(profilimeVarsayilan);
      const satir = () => page.getByText(ad, { exact: true }).filter({ visible: true }).first();
      await k.olc(() => page.getByTestId('hizli-yeni-ekle').filter({ visible: true }).tap(), () => expect(satir()).toBeVisible({ timeout: 10_000 }));
      await page.getByRole('button', { name: tr.canta.geri, exact: true }).filter({ visible: true }).first().tap();
      await expect(satir()).toBeVisible({ timeout: 10_000 });
      return `Hızlı ekle ile (boş liste; Profilime de kaydet: ${profilime})`;
    };
    // Sıra `CantaSekmeleri`: Benim çantam, Ortak liste. Adlar sayıdan bağımsız ("Ortak liste (0)" de "(3)" de eşleşir).
    const cantaSekmeleri = () =>
      page
        .getByRole('tab', { name: new RegExp(`^(${[tr.canta.v28.sekmeBenim, tr.canta.v28.sekmeOrtak].map((m) => kalip(m).source.slice(1, -1)).join('|')})$`) })
        .filter({ visible: true });
    await k.adim('5-canta', 'Benim çantam: eşya ekle', async () => {
      await cantayaGec();
      await benimSekmesi().tap();
      return `Test şarj kablosu eklendi (${await esyaEkle('Test şarj kablosu', [tr.canta.esyaEkle], true)})`;
    });
    await k.adim('5-canta', 'Ortak liste', async () => {
      const sekmeler = cantaSekmeleri();
      const durum = await sekmeDurumlari(sekmeler);
      if (durum.length !== 2) throw new Error(`Çanta sekmeleri bulunamadı (${durum.length} sekme)`);
      // İki sekmede seçili olan görünümden ayrılamaz: önceki adım Benim çantam'a (ilk sekme) dokundu.
      const neden = await sekmeyiSec(sekmeler, 1, seciliSekme(durum) ?? 0);
      const yol = await esyaEkle('Test çadır', [tr.canta.ortak.bosEkle, tr.canta.ortak.ekle]);
      return `Ortak liste seçildi (${neden}); Test çadır eklendi (${yol})`;
    });
    await k.adim('5-canta', 'Ben getiririm', async () => {
      const ben = page.getByRole('button', { name: new RegExp(`^${tr.canta.ortak.benGetiririm}`) }).first();
      if (!(await ben.waitFor({ timeout: 3_000 }).then(() => true, () => false))) throw new Error('Ben getiririm düğmesi yok');
      await k.olc(() => ben.tap(), () => bekle(1_500));
    });
    await k.adim('5-canta', 'Başkasına ata (varsa)', async () => {
      const ver = page.getByTestId('ver-cekmecesi-dugme');
      if (!(await ver.isVisible().catch(() => false))) throw new Atla('gezide başka üye yok; atanacak kimse yok');
      await k.olc(() => ver.getByRole('button').first().tap());
    });
  }

  // ---------------------------------------------------------------- 6. Harcama ekle
  if (calissin('harcama')) {
    await k.adim('6-harcama', 'Harcama sekmesi', async () => {
      if (!(await sekme(tr.seyahatMenusu.harcama).isVisible().catch(() => false))) await geziSekmesi();
      await k.olc(() => sekme(tr.seyahatMenusu.harcama).tap(), () => expect(dugme(tr.harcama.ekle).first()).toBeVisible({ timeout: 20_000 }));
    });
    await k.adim('6-harcama', 'Harcama ekle formu', async () => {
      await k.olc(() => dugme(tr.harcama.ekle).first().tap(), () => expect(page.getByLabel(tr.harcama.form.tutar)).toBeVisible({ timeout: 10_000 }));
    });
    await k.adim('6-harcama', 'Tutar, açıklama, Kaydet', async () => {
      await page.getByLabel(tr.harcama.form.tutar).fill('250');
      const aciklama = page.getByLabel(tr.harcama.form.aciklama).or(page.getByPlaceholder(tr.harcama.form.aciklama)).first();
      if (await aciklama.isVisible().catch(() => false)) await aciklama.fill('Test öğle yemeği');
      await k.olc(
        () => dugme(tr.harcama.form.kaydet).last().tap(),
        () => expect(page.getByText(tr.harcama.form.eklendi).or(page.getByText('Test öğle yemeği')).first()).toBeVisible({ timeout: 15_000 }),
      );
    });
  }

  // ---------------------------------------------------------------- 7. Paylaş bağlantısı ve davet önizlemesi
  if (calissin('paylas')) {
    const paylasilan = async () => (await page.evaluate(() => (window as unknown as { __tkPaylasilan?: string[] }).__tkPaylasilan ?? [])) as string[];
    const yolBul = (metin: string | undefined, desen: RegExp) => (metin ? (desen.exec(metin)?.[0] ?? null) : null);
    let paylasimYolu: string | null = null;
    let davetYolu: string | null = null;
    await k.adim('7-paylas', 'Paylaş çekmecesi', async () => {
      await geziSekmesi();
      await k.olc(() => dugme(tr.seyahatV7.paylas).tap(), () => expect(dugme(tr.paylasim.linkiGonder).last()).toBeVisible({ timeout: 10_000 }));
    });
    await k.adim('7-paylas', 'Linki gönder', async () => {
      const once = (await paylasilan()).length;
      await k.olc(
        () => dugme(tr.paylasim.linkiGonder).last().tap(),
        () => expect.poll(async () => (await paylasilan()).length, { timeout: 15_000 }).toBeGreaterThan(once),
      );
      paylasimYolu = yolBul((await paylasilan()).at(-1), /\/r\/g\/[A-Za-z0-9_-]{24}/);
      if (!paylasimYolu) throw new Error('paylaşılan metinde paylaşım bağlantısı yok');
      await varsaDokun(dugme(tr.paylasim.kapat));
    });
    await k.adim('7-paylas', 'Arkadaş çağır (davet linki)', async () => {
      await varsaDokun(dugme(tr.paylasim.kapat));
      const once = (await paylasilan()).length;
      // #1021 (koşu 8): ilk davette önce "Arkadaşların seni böyle görecek" sayfası çıkar (`ProfilOnayi`, #137 KK5); bağlantı
      // ancak "Tamam, gönder"den sonra paylaşılır. Sayfa çıkarsa ona dokunulur; çıkmazsa (onay verilmiş) paylaşım doğrudan gelir.
      // İkisinde de bağlantı 15 sn içinde paylaşılmazsa adım hata verir.
      const onay = page.getByText(tr.davet.onay.baslik, { exact: true }).filter({ visible: true });
      const paylasildi = async () => (await paylasilan()).length > once;
      await k.olc(
        () => dugme(tr.seyahatV7.arkadasCagir).first().tap(),
        () => expect.poll(async () => (await paylasildi()) || (await onay.isVisible().catch(() => false)), { timeout: 15_000 }).toBe(true),
      );
      let not = '';
      if (!(await paylasildi()) && (await onay.isVisible().catch(() => false))) {
        await page.getByRole('button', { name: tr.davet.onay.gonder, exact: true }).filter({ visible: true }).last().tap();
        not = 'önce profil onayı sayfası çıktı, Tamam, gönder dokunuldu; ';
      }
      await expect.poll(paylasildi, { timeout: 15_000 }).toBe(true);
      davetYolu = yolBul((await paylasilan()).at(-1), /\/r\/[A-Za-z0-9]{8}(?![A-Za-z0-9/])/);
      if (!davetYolu) throw new Error('paylaşılan metinde davet bağlantısı yok');
      return `${not}davet bağlantısı paylaşıldı`;
    });
    // Önizlemeler davet edilen kişinin gördüğü gibi: oturumsuz ayrı tarayıcı bağlamında (kendi videosu da kaydedilir).
    const disari = await browser.newContext({
      ...TELEFON,
      baseURL: ADRES,
      recordVideo: { dir: path.join(CIKTI, 'video-onizleme'), size: { width: 390, height: 844 } },
    });
    await betikleriKur(disari);
    const onizleme = await disari.newPage();
    k.dinle(onizleme);
    const ac = async (yol: string | null, hazir: (p: Page) => Locator) => {
      if (!yol) throw new Atla('bağlantı alınamadı');
      const t0 = Date.now();
      await onizleme.goto(yol, { waitUntil: 'commit' });
      await expect(hazir(onizleme)).toBeVisible({ timeout: 30_000 });
      const ms = Date.now() - t0;
      k.sureYaz({ sure_ms: null, tamam_ms: ms });
      await bekle(1_200);
      const ad = `${String(k.adimlar.length).padStart(2, '0')}-7-paylas-onizleme.png`;
      await onizleme.screenshot({ path: path.join(CIKTI, 'ekran', ad) });
      return { ms, ad };
    };
    await k.adim('7-paylas', 'Davet önizlemesi (oturumsuz)', async () => {
      const { ms, ad } = await ac(davetYolu, (p) => p.getByTestId('davetiye-karti').or(p.getByTestId('davet-katil')).first());
      return `adres açılışından karta ${ms} ms; önizleme görüntüsü ${ad} (adımın kendi görüntüsü uygulamadır)`;
    });
    await k.adim('7-paylas', 'Paylaşım bağlantısı önizlemesi (oturumsuz)', async () => {
      const { ms, ad } = await ac(paylasimYolu, (p) => p.getByText(tr.paylasim.seyahatimeAl).or(p.getByTestId('paylasim-bilgi')).first());
      return `adres açılışından içeriğe ${ms} ms; önizleme görüntüsü ${ad} (adımın kendi görüntüsü uygulamadır)`;
    });
    await disari.close();
  }

  k.yaz();
  // Koşu yeşil biter; adım hataları ozet.json'da (Test kullanıcısı ajanı oradan okur).
});
