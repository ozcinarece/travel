// #995 Test kullanıcısı: adım kaydı, süre ölçümü ve ozet.json. Yalnız `test-kullanicisi` iş akışında çalışır (normal CI'da değil).
//
// Süre (KK3): her adımın ölçülen dokunuşu için iki değer:
// - `sure_ms`: dokunuştan ekranda ilk görünür değişikliğe kadar. Dokunuştan hemen önce sayfanın küçük bir görüntüsü alınır;
//   dokunuştan sonra görüntü değişene kadar (~her 60–120 ms) yeniden alınır. Ölçüm çözünürlüğü bu aralık kadardır.
// - `tamam_ms`: dokunuştan beklenen sonucun (öğe, metin, adres) göründüğü ana kadar (adımda bekleme varsa).
// - #1375 KK1: sonucu iki aşamalı adımda `tamam_ms` yerine ara süreler (`AraSure`): gün haritasında `harita_ms` (harita hazır,
//   ilk pin görünür) ve `bacak_ms` (`route-legs` cevabı geldi, "hesaplanıyor…" kalktı). İkisi de dokunuştan ölçülür; gelmeyen
//   aşama boş kalır (süre uydurulmaz). Bu adımda `tamam_ms` boştur.
// - #1448 KK1 · KK4: "Kur" adımında `zemin_ms` (başlık göründükten haritanın ilk `tilesloaded` olayına kadar, #1466 KK3; `zeminBekle`) ve
//   `zemin` (`zamaninda` / `gec`). Görüntü zeminden sonra ya da en çok 1,5 sn beklendikten sonra alınır; zemin geç gelirse süre
//   görüntüden sonra (en çok 10 sn'ye kadar) yine yazılır, gelmezse boş kalır.
// - #1504 KK1: "Şehri seç" adımında `tamam_ms`in yanında `cozum_ms` (dokunuştan sihirbazın açılma çağrısına; uygulamanın
//   `src/features/geziKur/olcum.ts` işaretinden, sayfa saatiyle). `tamam_ms - cozum_ms` sihirbazın ilk çizimidir.
// - #1542 KK5: gün haritası adımında o adımda giden `route-legs` ve `route-matrix` istek sayısı ayrı (`route_legs`,
//   `route_matrix`; `rotaSay`); yalnız sayı, ad ya da koordinat yazılmaz.
//
// Gizlilik (KK5): konsol hataları ve hata metinleri yazılmadan önce `gizle` ile temizlenir (JWT, anahtar, token parametresi,
// davet / paylaşım bağlantısı). Adres (URL) kaydedilmez.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import type { Locator, Page } from '@playwright/test';

import tr from '../../src/i18n/tr.json';
import { agBosalinca, hataSiniriHatasi, istekSayaci, ZEMIN_ISARETI, ZEMIN_SINIRI_MS, zeminSonucu } from './yardimcilar.mjs';

export type Durum = 'tamam' | 'hata' | 'atlandi';

export type Adim = {
  no: number;
  senaryo: string;
  adim: string;
  durum: Durum;
  sure_ms: number | null;
  tamam_ms: number | null;
  /** #1375 KK1: yalnız ara süreli adımda (gün haritası). */
  harita_ms?: number | null;
  bacak_ms?: number | null;
  /** #1448 KK1: yalnız zemin beklenen adımda ("Kur"). */
  zemin_ms?: number | null;
  zemin?: 'zamaninda' | 'gec';
  /** #1504 KK1: yalnız "Şehri seç" adımında; dokunuştan sihirbazın açılma çağrısına (`tamam_ms` de yazılır). */
  cozum_ms?: number | null;
  /** #1542 KK5: yalnız gün haritası adımında; o adımda giden route-legs / route-matrix isteği (sayı). */
  route_legs?: number;
  route_matrix?: number;
  hata: string | null;
  not: string | null;
  konsol_hatalari: string[];
  ekran_goruntusu: string | null;
  /** #1066 KK2: adımın ölçüme girmeyen ek görüntüsü (ör. 1. adımda içerik gelmeden önceki an); yalnız alındığı adımda. */
  ek_goruntu?: string | null;
};

/** Adımı "varsa" koşulu sağlanmadığı için atlamak (hata değil). */
export class Atla extends Error {}

/** Tırnaklı değer; izinli tek biçim testID (küçük ASCII, rakam, en az bir tire). scripts/test-kullanicisi-sonuc.mjs ile aynı. */
const TIRNAKLI = /"([^"]{3,})"|'([^']{3,})'|“([^”]{3,})”/g;
const TEST_ID = /^[a-z0-9-]*-[a-z0-9-]*$/;

/** Loga ve ozet.json'a giden metinden gizli değerleri siler. Saf; test edilebilir. */
export function gizle(metin: string, tirnaklar = false): string {
  const temiz = metin
    .replace(/eyJ[\w-]{6,}\.[\w-]{6,}\.[\w-]+/g, '<jwt>')
    .replace(/\bsb_(?:secret|publishable)_[\w-]+/g, '<anahtar>')
    .replace(/\bAIza[\w-]{30,}/g, '<anahtar>')
    .replace(/\b(?:gh[opsur]_[A-Za-z0-9]{16,}|github_pat_\w{20,})/g, '<anahtar>')
    .replace(/\b(Bearer\s+)[\w.~+/=-]{8,}/gi, '$1***')
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '<eposta>')
    .replace(/((?:access_token|refresh_token|token_hash|token|apikey|key|code)=)[^&\s"'#]+/gi, '$1***')
    .replace(/\/r\/(?:g\/|h\/)?[A-Za-z0-9_-]{6,}/g, '/r/***')
    // Fonksiyon yolundaki kimlik (`/functions/v1/places-details/<place_id>`) yazılmaz (#1021).
    .replace(/(\/functions\/v1\/[a-z0-9-]+\/)[^\s"')?#]+/g, '$1***')
    .replace(/https?:\/\/[^\s"')]+/g, (u) => u.split('?')[0].split('#')[0])
    .slice(0, 400);
  // Tırnak içindeki değerler (ör. yer adı, sunucu yanıtı) yazılmaz; ozet.json'da Google içeriği olmasın. testID kalır.
  return tirnaklar ? temiz.replace(TIRNAKLI, (t, a, b, c) => (TEST_ID.test(a ?? b ?? c) ? t : '"…"')) : temiz;
}

/**
 * Adımın hata metni: ilk satır ve (varsa) Playwright'ın beklediği seçici (`Locator: …` ya da `- waiting for …`), #1021.
 * Seçiciler bizim koddadır (testID, tr.json metni, şehir girdisi); sayfadan gelen satırlar (`Received: …`, katı mod
 * eşleşmelerinin listesi, çağrı günlüğünün geri kalanı) alınmaz: Google içeriği (yer adı) taşıyabilirler.
 */
export function hataMetni(e: unknown): string {
  if (!(e instanceof Error)) return gizle(String(e).split('\n')[0], true);
  // Playwright çağrı günlüğünü renk kodlarıyla yazar (`\x1b[2m  - waiting for …\x1b[22m`); önce kodlar silinir.
  const satirlar = e.message.replace(/\x1b\[[0-9;]*m/g, '').split('\n').map((s) => s.trim());
  const secici = satirlar.find((s) => /^Locator:\s/.test(s) || /^- waiting for /.test(s));
  // Seçicideki tırnaklı metinler (`getByText('…')`) de `"…"` olur; yalnız testID okunur kalır.
  return gizle(secici ? `${satirlar[0]} · ${secici.replace(/^- /, '').replace(/\s+/g, ' ')}` : satirlar[0], true);
}

const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function goruntuIzi(page: Page): Promise<string> {
  const b = await page.screenshot({ type: 'jpeg', quality: 35, scale: 'css', animations: 'allow', caret: 'hide' });
  return createHash('sha1').update(b).digest('hex');
}

/** #1375 KK1: bir adımın ara süreleri (dokunuştan aşamanın göründüğü ana kadar). */
export type AraSure = 'harita_ms' | 'bacak_ms';

export type Olcum = { sure_ms: number | null; tamam_ms: number | null } & Partial<Record<AraSure, number | null>>;

export class Kayit {
  readonly adimlar: Adim[] = [];
  private konsol: string[] = [];
  private gecerli: Adim | null = null;
  /** #1448: zemin sınırda gelmediyse görüntüden sonra geç süresini yazan iş. */
  private gecZemin: (() => Promise<void>) | null = null;
  readonly google = { maps_js: 0, places: 0, rota: 0, otomatik_tamamlama: 0, diger_fonksiyon: 0 };
  /** #1542 KK5: rota fonksiyonlarının ayrı sayısı (`google.rota` ikisinin toplamı). */
  private readonly rotaIstekleri = { 'route-legs': 0, 'route-matrix': 0 };
  /** `rotaSay` çağrıldıysa adımın başındaki sayılar; adım bitince farkı adıma yazılır. */
  private rotaOnce: { 'route-legs': number; 'route-matrix': number } | null = null;
  private readonly baslangic = Date.now();
  /** #1078 KK2: yanıtı henüz gelmemiş istekler (bütün dinlenen sayfalar). */
  private readonly istekler = istekSayaci();

  constructor(
    private readonly page: Page,
    private readonly klasor: string,
    private readonly bilgi: Record<string, string>,
  ) {
    mkdirSync(path.join(klasor, 'ekran'), { recursive: true });
    this.dinle(page);
  }

  /** Konsol hataları ve Google'a giden istek sayıları (aynı bağlamdaki ikinci sayfa da eklenebilir). */
  dinle(page: Page) {
    // #1078 KK2: adım sonu beklemesi için yanıtı gelmemiş istekler (sayfa kapanınca onunkiler düşer).
    this.istekler.dinle(page);
    page.on('console', (m) => {
      if (m.type() === 'error') this.konsol.push(gizle(m.text(), true));
    });
    page.on('pageerror', (e) => this.konsol.push(gizle(`pageerror: ${e.message}`, true)));
    page.on('request', (r) => {
      const u = r.url();
      if (/^https:\/\/maps\.googleapis\.com\/maps\/api\/js\b/.test(u)) this.google.maps_js += 1;
      const f = /\/functions\/v1\/([a-z0-9-]+)/.exec(u)?.[1];
      if (!f || r.method() === 'OPTIONS') return;
      if (f === 'places-autocomplete') this.google.otomatik_tamamlama += 1;
      else if (f.startsWith('places-') || f === 'resolve-link') this.google.places += 1;
      else if (f.startsWith('route-')) {
        this.google.rota += 1;
        if (f === 'route-legs' || f === 'route-matrix') this.rotaIstekleri[f] += 1;
      } else this.google.diger_fonksiyon += 1;
    });
  }

  /**
   * Bir adım: `fn` çalışır; hata ya da `Atla` yakalanır (koşu durmaz), adımın sonunda adlandırılmış ekran görüntüsü alınır.
   * `fn` en çok bir kez `olc` çağırır; onun süreleri adıma yazılır.
   */
  async adim(senaryo: string, ad: string, fn: () => Promise<string | void>): Promise<boolean> {
    const a: Adim = {
      no: this.adimlar.length + 1,
      senaryo,
      adim: ad,
      durum: 'tamam',
      sure_ms: null,
      tamam_ms: null,
      hata: null,
      not: null,
      konsol_hatalari: [],
      ekran_goruntusu: null,
    };
    this.adimlar.push(a);
    this.gecerli = a;
    this.konsol = [];
    this.gecZemin = null;
    this.rotaOnce = null;
    try {
      const not = await fn();
      if (not) a.not = gizle(not, true);
    } catch (e) {
      const mesaj = hataMetni(e);
      if (e instanceof Atla) {
        a.durum = 'atlandi';
        a.not = mesaj;
      } else {
        a.durum = 'hata';
        a.hata = mesaj;
      }
    }
    // #1078 KK2: sabit 150 ms yerine ağ boşalana dek (en çok 1 sn); geç yanıtın hatası bu adıma yazılır, sonrakine değil.
    await agBosalinca({ bekleyen: () => this.istekler.bekleyen(), bekle });
    const dosya = `${String(a.no).padStart(2, '0')}-${senaryo}-${slug(ad)}.png`;
    try {
      await this.page.screenshot({ path: path.join(this.klasor, 'ekran', dosya), animations: 'allow', timeout: 10_000 });
      a.ekran_goruntusu = dosya;
    } catch {
      a.ekran_goruntusu = null;
    }
    // `fn` içinde `zeminBekle` atar; TS akış daraltması bunu görmez.
    const gecZemin = this.gecZemin as (() => Promise<void>) | null;
    if (gecZemin) await gecZemin().catch(() => undefined);
    this.gecZemin = null;
    // #1078 KK1 · KK2: ekran görüntüsü ve geç zemin beklemesinden sonra bakılır; o arada gelen hata da bu adıma yazılır
    // (sonraki adımın başında `konsol` sıfırlanınca kaybolmaz).
    // #1070 KK2: hata sınırına düşen adım "tamam" sayılmaz (koşu 7: Plan › 1. gün çöktü, adım tamam yazıldı).
    if (a.durum === 'tamam') {
      const baslik = await this.page
        .getByText(tr.genel.hataBaslik, { exact: true })
        .filter({ visible: true })
        .count()
        .catch(() => 0);
      // #1078 KK1: bölüm kartı (sayfanın geri kalanı çalışıyor) da hata.
      const bolum = await this.page
        .getByText(tr.genel.bolumHata, { exact: true })
        .filter({ visible: true })
        .count()
        .catch(() => 0);
      const siniri = hataSiniriHatasi(this.konsol, baslik > 0, bolum > 0);
      if (siniri) {
        a.durum = 'hata';
        a.hata = gizle(siniri, true);
      }
    }
    a.konsol_hatalari = [...new Set(this.konsol)].slice(0, 20);
    // #1542 KK5: ekran görüntüsünden sonra sayılır (adımın son anında giden geç istek de girer).
    if (this.rotaOnce) {
      a.route_legs = this.rotaIstekleri['route-legs'] - this.rotaOnce['route-legs'];
      a.route_matrix = this.rotaIstekleri['route-matrix'] - this.rotaOnce['route-matrix'];
    }
    this.rotaOnce = null;
    this.gecerli = null;
    this.yaz();
    return a.durum === 'tamam';
  }

  /**
   * #1066 KK2: geçerli adımda ölçüme girmeyen ek görüntü (`ekran/<no>-<senaryo>-<ad>.png`, adımın görüntüsüyle aynı arşive girer).
   * Alınamazsa adım düşmez, alan boş kalır.
   */
  async ekGoruntu(ad: string): Promise<void> {
    const a = this.gecerli;
    if (!a) return;
    const dosya = `${String(a.no).padStart(2, '0')}-${a.senaryo}-ek-${slug(ad)}.png`;
    try {
      await this.page.screenshot({ path: path.join(this.klasor, 'ekran', dosya), animations: 'allow', timeout: 5_000 });
      a.ek_goruntu = dosya;
    } catch {
      a.ek_goruntu = null;
    }
  }

  /**
   * Dokunuş → ekranda değişiklik. `eylem` dokunuşu yapar; `sonuc` verilirse beklenen sonucu bekler (zaman aşımında hata).
   * Görünür değişiklik `sinirMs` içinde gelmezse `sure_ms` null kalır (adım yine `sonuc`a göre geçer ya da düşer).
   * #1375 KK1: `araSureler` verilirse `sonuc` her aşama gelince `isaretle(ad)` çağırır; adıma `tamam_ms` yerine bu süreler yazılır.
   */
  async olc(
    eylem: () => Promise<unknown>,
    sonuc?: (isaretle: (ad: AraSure) => void) => Promise<unknown>,
    sinirMs = 10_000,
    araSureler: AraSure[] = [],
  ): Promise<Olcum> {
    const once = await goruntuIzi(this.page);
    const t0 = Date.now();
    await eylem();
    let sure: number | null = null;
    let dur = false;
    const gorsel = (async () => {
      while (!dur && Date.now() - t0 < sinirMs) {
        if ((await goruntuIzi(this.page)) !== once) {
          sure = Date.now() - t0;
          return;
        }
      }
    })();
    let tamam: number | null = null;
    const ara: Partial<Record<AraSure, number | null>> = Object.fromEntries(araSureler.map((ad) => [ad, null]));
    const isaretle = (ad: AraSure) => {
      if (araSureler.includes(ad) && ara[ad] == null) ara[ad] = Date.now() - t0;
    };
    try {
      if (sonuc) {
        await sonuc(isaretle);
        tamam = Date.now() - t0;
      }
    } finally {
      // Sonuç gelmezse (hata) görüntü yoklaması durur; sonraki adımın ölçümüne karışmaz.
      if (tamam === null && sonuc) dur = true;
      await gorsel;
      // #1375: sonraki aşama gelmese (hata) de gelen aşamanın süresi adıma yazılır (ör. pin geldi, saatler gelmedi).
      if (this.gecerli && araSureler.length > 0) Object.assign(this.gecerli, { tamam_ms: null, ...ara });
    }
    const o: Olcum = { sure_ms: sure, tamam_ms: araSureler.length > 0 ? null : tamam, ...ara };
    if (this.gecerli) Object.assign(this.gecerli, o);
    return o;
  }

  /**
   * #1448: dokunuştan önce çağrılır. Haritanın zemin işaretinin şimdiki sayısını döner (`zeminBekle`ye verilir) ve sayfada
   * başlığın (`baslikMetni`, tam metin, görünür) ilk çizildiği anı sayfa saatiyle yazan bir gözcü kurar: Playwright'ın `expect`
   * yoklaması başlığı 1 sn'ye kadar geç görebilir; zemin süresi başlığın gerçek anından sayılır.
   */
  async zeminHazirla(baslikMetni: string): Promise<number> {
    return this.page
      .evaluate(
        ([ad, metin]) => {
          const w = window as unknown as Record<string, unknown>;
          const g: { baslik: number | null } = { baslik: null };
          w[`${ad}Baslik`] = g;
          const bitis = performance.now() + 60_000;
          const bak = () => {
            const y = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            for (let n = y.nextNode(); n; n = y.nextNode()) {
              if (n.textContent?.trim() === metin && (n.parentElement?.getClientRects().length ?? 0) > 0) {
                g.baslik = performance.now();
                return;
              }
            }
            if (performance.now() < bitis) requestAnimationFrame(bak);
          };
          requestAnimationFrame(bak);
          // #1466 KK3: ilk an dokunuştan sonraki ilk `tilesloaded`ın anı olsun; önceki haritaların ilk anı sıfırlanır.
          const isaret = w[ad] as { sayi: number; ilk: number | null } | undefined;
          if (isaret) isaret.ilk = null;
          return isaret?.sayi ?? 0;
        },
        [ZEMIN_ISARETI, baslikMetni] as const,
      )
      .catch(() => 0);
  }

  /**
   * #1448 KK1 · KK4: başlık çizildikten sonra haritanın zemini (`tilesloaded`, `Harita.web.tsx` `zeminIsaretle`) en çok `sinirMs`
   * beklenir; süre ve `zamaninda` / `gec` adıma yazılır. Adımın görüntüsü bundan sonra alınır. Geç kalan zeminin süresi
   * görüntüden sonra (başlıktan en çok 10 sn) yine yazılır; ön yükleme kaldırılınca uzadığı böyle görülür.
   */
  async zeminBekle(once: number, sinirMs = ZEMIN_SINIRI_MS): Promise<void> {
    const a = this.gecerli;
    if (!a) return;
    type Hal = { baslik: number | null; isaret: { sayi: number; ilk: number | null; son: number } | null; simdi: number };
    const oku = () =>
      this.page
        .evaluate((ad) => {
          const w = window as unknown as Record<string, unknown>;
          return {
            baslik: (w[`${ad}Baslik`] as { baslik: number | null } | undefined)?.baslik ?? null,
            isaret: (w[ad] as Hal['isaret'] | undefined) ?? null,
            simdi: performance.now(),
          };
        }, ZEMIN_ISARETI)
        .catch((): Hal | null => null);
    const ilk = await oku();
    if (!ilk) return;
    // Gözcü başlığı görmediyse (beklenmez) yedek an: başlığın Playwright'ta görüldüğü an.
    const yedek = ilk.simdi;
    const bekle = (ms: number, sinir: number | null) =>
      this.page
        .waitForFunction(
          ([ad, n, y, s]) => {
            const w = window as unknown as Record<string, unknown>;
            if (((w[ad] as { sayi: number } | undefined)?.sayi ?? 0) > n) return true;
            const b = (w[`${ad}Baslik`] as { baslik: number | null } | undefined)?.baslik ?? y;
            return s !== null && performance.now() - b > s;
          },
          [ZEMIN_ISARETI, once, yedek, sinir] as const,
          { timeout: Math.max(1, ms), polling: 'raf' },
        )
        .then(
          () => true,
          () => false,
        );
    await bekle(sinirMs + 1_000, sinirMs);
    const hal = await oku();
    const baslik = hal?.baslik ?? ilk.baslik ?? yedek;
    const sonuc = zeminSonucu({ once, baslik, isaret: hal?.isaret, sinirMs });
    Object.assign(a, sonuc);
    if (sonuc.zemin_ms === null && hal) {
      this.gecZemin = async () => {
        const simdi = (await oku())?.simdi ?? baslik;
        if (await bekle(10_000 - (simdi - baslik), null)) a.zemin_ms = zeminSonucu({ once, baslik, isaret: (await oku())?.isaret, sinirMs }).zemin_ms;
      };
    }
  }

  /**
   * #1542 KK5: bu adımda giden `route-legs` ve `route-matrix` isteklerini ayrı say (çağrıldığı andan adımın sonuna kadar). Adıma
   * `route_legs` ve `route_matrix` yazılır; adım düşse de.
   */
  rotaSay() {
    if (this.gecerli) this.rotaOnce = { ...this.rotaIstekleri };
  }

  /** #1504 KK1: adıma ek süre yazar (`olc`un yazdıklarına dokunmaz). */
  ekSure(alanlar: Pick<Adim, 'cozum_ms'>) {
    if (this.gecerli) Object.assign(this.gecerli, alanlar);
  }

  /** Ölçüm başka bir sayfada yapıldıysa (ör. oturumsuz önizleme) süreyi adıma elle yazar. */
  sureYaz(o: Olcum) {
    if (!this.gecerli) return;
    this.gecerli.sure_ms = o.sure_ms;
    this.gecerli.tamam_ms = o.tamam_ms;
  }

  yaz() {
    const say = (d: Durum) => this.adimlar.filter((a) => a.durum === d).length;
    const ozet = {
      ...this.bilgi,
      baslangic: new Date(this.baslangic).toISOString(),
      toplam_ms: Date.now() - this.baslangic,
      sonuc: { tamam: say('tamam'), hata: say('hata'), atlandi: say('atlandi') },
      google: this.google,
      adimlar: this.adimlar,
    };
    writeFileSync(path.join(this.klasor, 'ozet.json'), `${JSON.stringify(ozet, null, 2)}\n`);
  }
}

function slug(s: string): string {
  const harf: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', i: 'i', ö: 'o', ş: 's', ü: 'u' };
  return s
    .toLocaleLowerCase('tr')
    .replace(/[çğıiöşü]/g, (h) => harf[h] ?? h)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

/** Görünürse dokunur (bekleme yok); dokunduysa true. Engelleyen tanıtım katmanları için. */
export async function varsaDokun(l: Locator): Promise<boolean> {
  if (!(await l.first().isVisible().catch(() => false))) return false;
  await l.first().tap({ timeout: 3_000 }).catch(() => undefined);
  return true;
}
