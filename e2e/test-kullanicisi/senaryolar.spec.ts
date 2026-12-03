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

import { expect, test, type Locator, type Page } from '@playwright/test';

import tr from '../../src/i18n/tr.json';
import { Atla, Kayit, varsaDokun } from './kayit';
import { TELEFON } from './cihaz';
import { betikleriKur } from './tarayici';

const ADRES = process.env.TK_ADRES ?? '';
const CIKTI = path.resolve(process.env.TK_CIKTI ?? 'test-kullanicisi-cikti');
const SEHIR_GIRDI = (process.env.TK_SEHIR ?? 'bolu').trim() || 'bolu';
// ozet.json'daki hata ve not metinlerinde tırnak kullanılmaz: tırnaklı değer yer adı sayılır ve gizlenir (#1021 KK3).
const SEHIR = SEHIR_GIRDI.charAt(0).toLocaleUpperCase('tr') + SEHIR_GIRDI.slice(1).toLocaleLowerCase('tr');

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

  // ---------------------------------------------------------------- 1. Giriş, ardından ana sayfa
  const girisTamam = await k.adim('1-giris', 'Giriş ve ana sayfa', async () => {
    await k.olc(
      () => page.goto('/', { waitUntil: 'commit' }),
      () => expect(page.getByTestId('ana-arama-alani')).toBeVisible({ timeout: 45_000 }),
      45_000,
    );
    if (/\/giris\b/.test(new URL(page.url()).pathname)) throw new Error('giriş ekranı göründü: oturum alınmadı');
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
      () => expect(page.getByTestId('kendi-rota')).toBeVisible({ timeout: 15_000 }),
    );
  });
  await k.adim('2-kur', 'Kendi rotanı kur', async () => {
    const neZaman = page.getByText(tr.sihirbaz.nezaman.baslik, { exact: true });
    const nereye = page.getByText(tr.sihirbaz.nereye.baslik, { exact: true });
    await k.olc(
      () => page.getByTestId('kendi-rota').tap(),
      () => expect(neZaman.or(nereye)).toBeVisible({ timeout: 20_000 }),
    );
    if (await nereye.isVisible()) {
      // Şehir içeriğimizde yoksa: arama önerilerinden (Google Autocomplete) şehir seçilir.
      const oneri = page.getByRole('button', { name: new RegExp(`^${SEHIR}`) }).first();
      await oneri.waitFor({ timeout: 15_000 });
      await oneri.tap();
      await dugme(tr.sihirbaz.devam).tap();
      await expect(neZaman).toBeVisible({ timeout: 20_000 });
      return 'şehir öneriden seçildi (nereye adımı)';
    }
    return 'şehir içerikten geldi (doğrudan Ne zaman? adımı)';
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
    await k.olc(
      () => dugme(tr.sihirbaz.devam).tap(),
      () => expect(page.getByText(tr.sihirbaz.onerilenler.baslik, { exact: true })).toBeVisible({ timeout: 30_000 }),
      30_000,
    );
  });
  await k.adim('2-kur', 'Önerilerden 3 yer ekle', async () => {
    const satirlar = page.locator('[data-testid^="satir-"]');
    await satirlar.first().waitFor({ timeout: 30_000 });
    const n = Math.min(3, await satirlar.count());
    for (let i = 0; i < n; i += 1) {
      const ekle = satirlar.nth(i).getByRole('button').last();
      if (i === 0) await k.olc(() => ekle.tap(), () => expect(dugme(tr.sihirbaz.onerilenler.planiKur).last()).toBeEnabled({ timeout: 10_000 }));
      else await ekle.tap();
      await bekle(400);
    }
    return `${n} yer eklendi`;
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
    await k.adim('3-harita', 'Bölge hapına dokun', async () => {
      const hap = page.locator('[data-testid^="bolge-"]:not([data-testid="bolge-alan"]):not([data-testid="bolge-kume"])');
      if ((await hap.count()) === 0) throw new Atla('bölge hapı yok (yalnız Bu alanda hapı)');
      const secilmemis = hap.and(page.locator('[aria-selected="false"]'));
      const hedef = (await secilmemis.count()) > 0 ? secilmemis.first() : hap.first();
      await k.olc(() => hedef.tap(), () => bekle(1_500));
    });
    await k.adim('3-harita', 'Pine dokun → küçük kart', async () => {
      const kutu = await harita.boundingBox();
      const sayfaUst = (await sayfa.boundingBox())?.y ?? (kutu ? kutu.y + kutu.height : 844);
      const pinler = page.locator('[data-testid="harita-liste"] gmp-advanced-marker');
      const n = await pinler.count();
      for (let i = 0; i < n; i += 1) {
        const b = await pinler.nth(i).boundingBox();
        if (!b || b.width < 8) continue;
        const x = b.x + b.width / 2;
        const y = b.y + b.height / 2;
        // Arama ve bölge hapları (üstte) ile alt sayfanın altında kalan pin dokunulmaz.
        if (y < 150 || y > sayfaUst - 12 || x < 12 || x > 378) continue;
        await k.olc(() => page.touchscreen.tap(x, y), () => expect(page.getByTestId('v33-kart')).toBeVisible({ timeout: 10_000 }));
        return `${n} pin, ${i + 1}. pine dokunuldu`;
      }
      throw new Error(`dokunulabilir pin bulunamadı (${n} pin)`);
    });
    await k.adim('3-harita', '"+ Ekle" (karttan)', async () => {
      const ekle = page.getByTestId('v33-kart-ekle');
      if (!(await ekle.isVisible().catch(() => false))) throw new Error('kartta ekle düğmesi yok');
      await k.olc(() => ekle.tap(), () => bekle(1_500));
    });
    await k.adim('3-harita', 'Güne yerleştir bildirimi', async () => {
      // KK2.3: "+ Ekle" sonrası bildirim beklenir; çıkmazsa hata (atlanmaz).
      const bildirim = page.getByTestId('gune-yerlestir-bildirimi');
      if (!(await bildirim.waitFor({ timeout: 4_000 }).then(() => true, () => false))) throw new Error('+ Ekle sonrası güne yerleştir bildirimi çıkmadı');
      const kutu = page.getByTestId('gune-yerlestir-kutular').getByRole('button').first();
      if (await kutu.isVisible().catch(() => false)) await k.olc(() => kutu.tap(), () => bekle(1_000));
    });
    await k.adim('3-harita', 'Kartı kapat', async () => {
      if (!(await varsaDokun(page.getByTestId('v33-kart-kapat')))) throw new Atla('kart açık değil');
    });
    const cek = async (hedefY: number) => {
      const b = await tutamak.boundingBox();
      if (!b) throw new Error('alt sayfa tutamağı yok');
      const x = b.x + b.width / 2;
      const y = b.y + 6;
      const once = (await sayfa.boundingBox())?.y ?? 0;
      await k.olc(async () => {
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x, hedefY, { steps: 12 });
        await page.mouse.up();
      });
      await bekle(700);
      const sonra = (await sayfa.boundingBox())?.y ?? 0;
      // Tutamağın erişilebilir metni bölge adı içerebilir; kayda yalnız sayfanın üst kenarı (px) yazılır.
      if (Math.abs(sonra - once) < 4) {
        // Sürükleme işlemediyse tutamağa dokunma (aynı yükseklik değişimini sağlar) denenir; kayıtta belirtilir.
        await tutamak.tap();
        await bekle(700);
        return `sürükleme yüksekliği değiştirmedi, dokunuşla: üst kenar ${Math.round((await sayfa.boundingBox())?.y ?? 0)} px`;
      }
      return `üst kenar ${Math.round(once)} → ${Math.round(sonra)} px`;
    };
    await k.adim('3-harita', 'Alt sayfa: tam', () => cek(90));
    await k.adim('3-harita', 'Alt sayfa: yarım', () => cek(470));
    await k.adim('3-harita', 'Alt sayfa: kısa', () => cek(800));
    await k.adim('3-harita', 'Kategori sekmesi değiştir', async () => {
      await cek(470).catch(() => undefined);
      const sekmeler = sayfa.getByRole('tab');
      if ((await sekmeler.count()) < 2) throw new Atla('kategori sekmesi yok');
      const hedef = sekmeler.and(page.locator('[aria-selected="false"]')).first();
      await k.olc(() => hedef.tap(), () => expect(hedef).toHaveAttribute('aria-selected', 'true', { timeout: 5_000 }));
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
    await k.adim('4-plan', 'Gün haritası (1. gün, rota çizgisi)', async () => {
      const gun1 = dugme(new RegExp(`^${tr.program.gunSec.replace('{n}', '1').replace('.', '\\.')} · `)).first();
      await k.olc(() => gun1.tap(), () => bekle(2_500));
      return 'rota çizgisi ekran görüntüsünde (Maps JS çizgisi DOM\'da sayılamaz)';
    });
    await k.adim('4-plan', 'Günü kaldır (2. gün, uzun bas → Sil)', async () => {
      const gun2 = dugme(new RegExp(`^${tr.program.gunSec.replace('{n}', '2').replace('.', '\\.')} · `)).first();
      if (!(await gun2.isVisible().catch(() => false))) throw new Atla('2. gün yok');
      await gun2.click({ delay: 900 });
      const sil = dugme(tr.gunler.sil).last();
      await sil.waitFor({ timeout: 5_000 });
      await k.olc(() => sil.tap(), () => expect(gun2).toBeHidden({ timeout: 10_000 }));
    });
    await k.adim('4-plan', 'Geri al (varsa)', async () => {
      const geri = page.getByRole('button', { name: tr.listem.geriAl, exact: true }).or(page.getByText(tr.listem.geriAl, { exact: true })).first();
      if (!(await geri.waitFor({ timeout: 4_000 }).then(() => true, () => false))) throw new Atla('gün silindikten sonra Geri al yok');
      await k.olc(() => geri.tap(), () => bekle(1_500));
    });
  }

  // ---------------------------------------------------------------- 5. Çanta
  if (calissin('canta')) {
    await k.adim('5-canta', 'Çanta (Gezi › Diğer seçenekler › Çanta)', async () => {
      await geziSekmesi();
      await dugme(tr.seyahatV7.menu).tap();
      // #1037: satır açık menünün içinde aranır (web'de Modal `role="dialog"`). Plan modunda gövdedeki "Çanta" girişi (#869 KK10)
      // DOM'da menüden önce gelir; `.first()` onu seçince perde dokunuşu keser, Playwright her denemede arkadaki listeyi başka
      // hizayla kaydırır (ekran "zıplar") ve dokunuş 20 sn'de düşer.
      const menu = page.getByRole('dialog').last();
      const oge = menu.getByRole('button', { name: new RegExp(`^${tr.canta.menu}`) }).or(menu.getByText(tr.canta.menu, { exact: true })).first();
      try {
        await k.olc(() => oge.tap(), () => expect(page.getByRole('tab', { name: kalip(tr.canta.v28.sekmeBenim) }).or(page.getByText(tr.canta.doldur.bosBasla, { exact: true })).first()).toBeVisible({ timeout: 20_000 }));
      } catch (e) {
        // Açık kalan menü sonraki adımları (Harcama, Paylaş) kapatmasın: önce Escape, kapanmadıysa menüdeki "Vazgeç".
        if (await menu.isVisible().catch(() => false)) {
          await page.keyboard.press('Escape').catch(() => undefined);
          if (await menu.isVisible().catch(() => false)) await varsaDokun(menu.getByRole('button', { name: tr.genel.vazgec, exact: true }).last());
        }
        throw e;
      }
      await varsaDokun(page.getByText(tr.canta.doldur.bosBasla, { exact: true }));
      await engeller();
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
    await k.adim('5-canta', "Benim çantam: bant artısı, yaz, Ekle", async () => {
      await page.getByRole('tab', { name: kalip(tr.canta.v28.sekmeBenim) }).tap();
      await bantlaEkle('Test şarj kablosu');
    });
    await k.adim('5-canta', 'Ortak liste', async () => {
      await k.olc(
        () => page.getByRole('tab', { name: kalip(tr.canta.v28.sekmeOrtak) }).tap(),
        () => expect(page.getByRole('tab', { name: kalip(tr.canta.v28.sekmeOrtak) })).toHaveAttribute('aria-selected', 'true', { timeout: 5_000 }),
      );
      if ((await kategoriArtisi().count()) > 0) {
        await bantlaEkle('Test çadır');
        return 'ortak listeye Test çadır eklendi';
      }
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
      await k.olc(
        () => dugme(tr.seyahatV7.arkadasCagir).first().tap(),
        () => expect.poll(async () => (await paylasilan()).length, { timeout: 15_000 }).toBeGreaterThan(once),
      );
      davetYolu = yolBul((await paylasilan()).at(-1), /\/r\/[A-Za-z0-9]{8}(?![A-Za-z0-9/])/);
      if (!davetYolu) throw new Error('paylaşılan metinde davet bağlantısı yok');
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
