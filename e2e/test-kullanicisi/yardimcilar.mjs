// #1021 Test kullanıcısı senaryosunun saf yardımcıları (senaryolar.spec.ts kullanır; testleri scripts/test-kullanicisi.test.mjs).
// Tarayıcı ya da Playwright gerektirmez.

const kacis = (s) => s.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');

/**
 * tr.json kalıbından düzenli ifade kaynağı: `{ad}` yer tutucuları `degerler[ad]` (düzenli ifade kaynağı) ile, verilmeyenler
 * `.+?` ile değişir; geri kalan metin kaçışlanır.
 * @param {string} sablon
 * @param {Record<string, string>} [degerler]
 * @returns {string}
 */
export function sablonDeseni(sablon, degerler = {}) {
  return sablon
    .split(/(\{[a-z]+\})/i)
    .map((p) => {
      const m = /^\{([a-z]+)\}$/i.exec(p);
      return m ? (degerler[m[1]] ?? '.+?') : kacis(p);
    })
    .join('');
}

/**
 * Adım 9: sihirbazın alt çubuğundaki "N yer" (`sihirbaz.onerilenler.ozetYer`) = gezideki gerçek yer sayısı. Çubukta sayı
 * yoksa ("Beğendiğin yerleri + ile ekle") 0. İlk eşleşme alınır (doluluk satırındaki "K yer sığmıyor" sonra gelir).
 * @param {string} metin çubuğun görünen metni
 * @param {string} ozetYer tr.json kalıbı ("{n} yer")
 * @returns {number}
 */
export function yerSayisi(metin, ozetYer) {
  const m = new RegExp(`(?:^|[^\\d])${sablonDeseni(ozetYer, { n: '(\\d+)' })}(?![\\p{L}])`, 'u').exec(metin ?? '');
  return m ? Number(m[1]) : 0;
}

/**
 * Adım 9'un sonucu: hedeflenen sayıda yer gerçekten eklendiyse not, eklenmediyse hata metni (adım `hata` olur; başka
 * adımlarda da beklenen sonuç gelmezse adım hata verir, atlanmaz). Sayılar çubuktaki gerçek sayıdan.
 * #1144: eksik kaldıysa eklenmeyen denemelerin nedeni de yazılır (koşu 8'de yalnız "1 yer eklendi" vardı; dokunuş mu düştü,
 * ürün mü cevap vermedi ayrılamıyordu): `artmadi` dokunuldu ama sayı artmadı, `erisilemedi` düğme dokunulabilir yere gelmedi.
 * `artmadi > 0` ise hedefe sonraki satırlarla varılsa da adım hata verir (tepkisiz "+ Ekle" ürün hatasıdır).
 * @param {{ hedef: number; once: number; sonra: number; oneri: number; artmadi?: number; erisilemedi?: number }} o
 *   hedef: eklenmesi istenen (en çok 3, öneri azsa öneri sayısı); once / sonra: çubuktaki yer sayısı; oneri: eklenebilir satır
 * @returns {{ tamam: boolean; metin: string }}
 */
export function eklemeSonucu({ hedef, once, sonra, oneri, artmadi = 0, erisilemedi = 0 }) {
  const eklenen = Math.max(0, sonra - once);
  const eksikOneri = oneri < 3 ? ` (yalnız ${oneri} öneri vardı)` : '';
  const ozet = `${eklenen} yer eklendi; gezide ${sonra} yer${eksikOneri}`;
  if (hedef === 0) return { tamam: false, metin: `eklenecek öneri yok; gezide ${sonra} yer` };
  const neden = [
    artmadi ? `${artmadi} satırda dokunuldu, sayı 10 sn içinde artmadı` : null,
    erisilemedi ? `${erisilemedi} satırın düğmesi dokunulabilir yere gelmedi` : null,
  ].filter(Boolean);
  const ek = neden.length ? ` (${neden.join('; ')})` : '';
  // #1144 öz-inceleme: tepkisiz satır atlanıp sonrakilerle hedefe varılsa da adım hata — yoksa düzeltilen hata gizlenir.
  if (eklenen >= hedef && !artmadi) return { tamam: true, metin: `${ozet}${ek}` };
  if (eklenen >= hedef) return { tamam: false, metin: `${ozet}, ama tepkisiz + Ekle vardı${ek}` };
  return { tamam: false, metin: `${hedef} yer hedeflendi, ${ozet}${ek}` };
}

/** Alt sayfanın üç yüksekliği (src/features/yerler/haritaV33.ts `SayfaHali33`). */
export const HALLER = /** @type {const} */ (['kisa', 'yarim', 'tam']);

/** haritaV33.ts `YARIM_ORAN`: yarım yükseklik alanın %46'sı. */
export const YARIM_ORAN = 0.46;

/**
 * Adım 20–22: sayfanın ölçülen üst kenarından (`v33-sayfa` y) hangi yükseklikte olduğu. `alanUst` / `alanBoy`: haritanın ve
 * sayfanın alanı (`harita-liste`). Görünen yükseklik = alanın altı − üst kenar; küçük y = uzun sayfa. Yükseklikler: kısa =
 * başlık + sekmeler (~%10–20), yarım = %46, tam = arama satırının altına kadar (~%85+). Eşikler aralarının ortası.
 * Ölçü yoksa null.
 * @param {{ ust: number | null | undefined; alanUst: number | null | undefined; alanBoy: number | null | undefined }} o
 * @returns {'kisa' | 'yarim' | 'tam' | null}
 */
export function sayfaHali({ ust, alanUst, alanBoy }) {
  if (ust == null || alanUst == null || !alanBoy || alanBoy <= 0) return null;
  const oran = (alanUst + alanBoy - ust) / alanBoy;
  if (oran < 0.3) return 'kisa';
  if (oran < 0.69) return 'yarim';
  return 'tam';
}

/**
 * Adım 20–22: sürüklemede sayfanın üst kenarının bırakılacağı y — o yüksekliğin tam üstü (yavaş bırakışta en yakın
 * yükseklik seçilir). Kısa için alanın en altı (sayfa kısa yükseklikte durur), tam için alanın en üstü.
 * @param {'kisa' | 'yarim' | 'tam'} hal
 * @param {{ alanUst: number; alanBoy: number }} alan
 * @returns {number}
 */
export function hedefUst(hal, { alanUst, alanBoy }) {
  if (hal === 'tam') return alanUst;
  if (hal === 'kisa') return alanUst + alanBoy;
  return Math.round(alanUst + alanBoy * (1 - YARIM_ORAN));
}

/** #1440: bırakma noktasının hedef yükseklikten, geldiği yöne doğru payı (alanın oranı). */
export const BIRAKMA_PAYI = 0.06;

/**
 * #1440 KK1 · KK2 (adım 25–27): sürüklemede sayfanın üst kenarının bırakılacağı y — hedef yüksekliğe varmadan, geldiği yönde biraz
 * önce. Sayfa bırakılınca en yakın yüksekliğe kendisi oturur (KK1), ölçüm de bu oturmayı görür (KK2: bırakmadan görünür
 * değişikliğe). Tam: alanın %80'i (tam ≥ %85, yarım %46); kısa: %10 (kısa ≤ %20); yarım: %46 ± 6, geldiği yöne. Hepsi en yakın
 * yüksekliği hedefte tutar.
 * @param {'kisa' | 'yarim' | 'tam'} hedef
 * @param {'kisa' | 'yarim' | 'tam' | null} once sürüklemeden önceki yükseklik
 * @param {{ alanUst: number; alanBoy: number }} alan
 * @returns {number}
 */
export function birakmaUst(hedef, once, { alanUst, alanBoy }) {
  if (hedef === 'tam') return Math.round(alanUst + alanBoy * 0.2);
  if (hedef === 'kisa') return Math.round(alanUst + alanBoy * 0.9);
  const yon = once === 'tam' ? -1 : 1;
  return Math.round(alanUst + alanBoy * (1 - YARIM_ORAN + yon * BIRAKMA_PAYI));
}

/**
 * Adım 25–26: Plan genel bakışındaki n. gün kartının erişilebilir adı (`planV13.kartEtiket`: "{baslik}, {alt}"; #674 KK2'den
 * beri "Gün detayını açar" ipucunda; başlık tarihli "2. gün · Per 17 Aralık", tarihsiz "2. gün"). Dolu ve boş ("Boş gün")
 * kartı eşler; gün çipi ("2. gün · 0 durak") ve "+ Doldur" düğmesi (`doldurEtiket`: "{gun} boş, doldur") eşleşmez.
 * @param {number} n
 * @param {{ kartEtiket: string; gunNo: string; gunBaslik: string; doldurEtiket: string }} sablon tr.json `planV13`
 * @returns {RegExp}
 */
export function gunKartiDeseni(n, { kartEtiket, gunNo, gunBaslik, doldurEtiket }) {
  const no = { n: String(n) };
  const baslik = `(?:${sablonDeseni(gunBaslik, { ...no, tarih: '[^,]+' })}|${sablonDeseni(gunNo, no)})`;
  // "+ Doldur"un adı da "{başlık}…, …" biçiminde: kart deseni ondan önce dışlanır.
  const doldur = sablonDeseni(doldurEtiket, { gun: '.+' });
  return new RegExp(`^(?!${doldur}$)${sablonDeseni(kartEtiket, { baslik, alt: '.+' })}$`);
}

/**
 * @typedef {{ secili: string | null; imza: string }} SekmeDurumu
 *   secili: öğenin `aria-selected` özniteliği (yoksa null); imza: sekmenin ve içindekilerin seçimle değişen görünümü (yazı
 *   rengi, yazı ailesi ve kalınlığı, zemin, alt çizgi; metin ve ölçü girmez). `sekmeDurumlari` (senaryolar.spec.ts) okur.
 */

/**
 * #1021 (koşu 8, adım 24 ve 31): sekme listesinde seçili olanın sırası. Uygulama seçimi `accessibilityState.selected` ile
 * verir; react-native-web 0.21 bunu DOM'a `aria-selected` olarak yazmaz (yalnız `aria-selected` / `accessibilitySelected`
 * prop'unu yazar). Web'de seçili sekme bu yüzden yalnız görünümünden ayrılır: kategori sekmesinde (`Sekme`) koyu ve kalın
 * yazı + alt çizgi, Çanta'da (`CantaSekmeleri`) koyu ve kalın yazı + altında çizgi öğesi. Öznitelik varsa o okunur; yoksa
 * görünümü ötekilerden ayrılan tek sekme seçilidir (en az 3 sekme: ikide hangisinin seçili olduğu görünümden ayrılamaz).
 * Bilinmiyorsa null.
 * @param {readonly SekmeDurumu[]} sekmeler
 * @returns {number | null}
 */
export function seciliSekme(sekmeler) {
  const oznitelikli = sekmeler.findIndex((s) => s.secili === 'true');
  if (oznitelikli >= 0) return oznitelikli;
  if (sekmeler.some((s) => s.secili != null)) return null;
  if (sekmeler.length < 3) return null;
  const sayilar = new Map();
  for (const s of sekmeler) sayilar.set(s.imza, (sayilar.get(s.imza) ?? 0) + 1);
  if (sayilar.size !== 2) return null;
  const tek = sekmeler.findIndex((s) => sayilar.get(s.imza) === 1);
  return tek >= 0 && sayilar.get(sekmeler[(tek + 1) % sekmeler.length].imza) === sekmeler.length - 1 ? tek : null;
}

/**
 * #1021 (koşu 8): `hedef` sekmesine dokunduktan sonra seçim ona geçti mi. Öznitelik varsa `aria-selected="true"` beklenir.
 * Yoksa görünüm yer değiştirmeli: hedef, dokunuştan önce seçili olan `eski` sekmenin görünümünü almalı ve eski sekme o
 * görünümü bırakmalı. Sekme ekranda seçili görünmüyorsa (ürün dokunuşa tepki vermediyse) tamam değildir.
 * @param {readonly SekmeDurumu[]} once dokunuştan önce
 * @param {readonly SekmeDurumu[]} sonra dokunuştan sonra
 * @param {number} hedef dokunulan sekmenin sırası
 * @param {number | null} eski dokunuştan önce seçili sekmenin sırası
 * @returns {{ tamam: boolean; neden: string }}
 */
export function secimGecti(once, sonra, hedef, eski) {
  if (sonra.length !== once.length) return { tamam: false, neden: `sekme sayısı değişti (${once.length} → ${sonra.length})` };
  const h = sonra[hedef];
  if (!h) return { tamam: false, neden: 'dokunulan sekme yok' };
  if (h.secili != null) return { tamam: h.secili === 'true', neden: h.secili === 'true' ? 'aria-selected' : 'aria-selected true olmadı' };
  if (eski == null || eski === hedef || !once[eski] || !once[hedef]) return { tamam: false, neden: 'önceki seçili sekme bilinmiyor' };
  if (once[eski].imza === once[hedef].imza) return { tamam: false, neden: 'dokunuştan önce seçili sekme görünümden ayrılmıyordu' };
  if (h.imza === once[hedef].imza) return { tamam: false, neden: 'dokunulan sekmenin görünümü değişmedi' };
  if (h.imza !== once[eski].imza) return { tamam: false, neden: 'dokunulan sekme seçili görünümü almadı' };
  if (sonra[eski].imza === once[eski].imza) return { tamam: false, neden: 'önceki sekme hâlâ seçili görünüyor' };
  return { tamam: true, neden: 'görünüm (yazı ve alt çizgi) dokunulan sekmeye geçti' };
}

/** Uygulamanın hata sınırı (`HataSiniri.tsx`) konsola `hata-siniri` önekiyle yazar (`hataBildir`). */
export const HATA_SINIRI_ONEKI = 'hata-siniri';

/** #1078 KK1: bölüm hata sınırı (`src/components/ui/BolumSiniri.tsx` `componentDidCatch`) konsola `bolum: <ad>` diye yazar. */
export const BOLUM_SINIRI_DESENI = /^bolum: /;

/**
 * #1070 KK2: "tamam" biten bir adım, sayfa hata sınırına düştüyse hata sayılır. Koşu 7'de Plan › 1. gün ekranda
 * "Bir şeyler ters gitti" iken adım tamam yazılmıştı. Kanıt: adım sırasında konsolda `hata-siniri` satırı ya da sayfada
 * hata sınırının başlığı (`genel.hataBaslik`). Hata yoksa null; varsa adımın hata metni.
 * #1078 KK1: bölüm sınırı da hata: konsolda `bolum:` önekli satır ya da sayfada bölüm kartının metni (`genel.bolumHata`).
 * Sayfanın geri kalanı çalışsa da adımın baktığı bölüm açılmamıştır.
 * @param {readonly string[]} konsol adım sırasındaki konsol hataları
 * @param {boolean} baslikGorunur sayfada hata sınırı başlığı görünüyor mu
 * @param {boolean} [bolumGorunur] sayfada bölüm hata kartının metni görünüyor mu
 * @returns {string | null}
 */
export function hataSiniriHatasi(konsol, baslikGorunur, bolumGorunur = false) {
  const satir = konsol.find((k) => k.includes(HATA_SINIRI_ONEKI));
  if (satir) return `hata sınırı: ${satir.split('\n')[0].slice(0, 200)}`;
  if (baslikGorunur) return 'hata sınırı: sayfada hata başlığı (genel.hataBaslik)';
  const bolum = konsol.find((k) => BOLUM_SINIRI_DESENI.test(k));
  if (bolum) return `bölüm sınırı: ${bolum.split('\n')[0].slice(0, 200)}`;
  return bolumGorunur ? 'bölüm sınırı: sayfada bölüm hata kartı (genel.bolumHata)' : null;
}

/** #1078 KK2: adım sonunda ağ en az bu kadar süre boş kalınca biter (eski sabit bekleme 150 ms idi; alt sınır aynı). */
export const AG_SESSIZ_MS = 150;
/** #1078 KK2: ağ boşalmasa da (harita karoları, açık kalan istek) adım sonu beklemesi en çok bu kadar sürer. */
export const ADIM_SONU_SINIRI_MS = 1000;

/**
 * #1078 KK2: yanıtı gelmemiş istekler. Playwright `request` → `requestfinished` | `requestfailed` (yönlendirmede eski istek
 * biter, yenisi `request` olur). Kapanan sayfanın açık istekleri için bitiş olayı gelmeyebilir: sayfa kapanınca onunkiler düşer,
 * yoksa sonraki her adım 1 sn'yi doldururdu. Sayı değil küme: eşsiz bitiş olayı gerçek bir bekleyeni silmez.
 * @returns {{ dinle: (page: { on: Function }) => void; bekleyen: () => number }}
 */
export function istekSayaci() {
  /** @type {Map<unknown, Set<unknown>>} sayfa → açık istekleri */
  const sayfalar = new Map();
  return {
    dinle(page) {
      const acik = new Set();
      sayfalar.set(page, acik);
      page.on('request', (r) => acik.add(r));
      page.on('requestfinished', (r) => acik.delete(r));
      page.on('requestfailed', (r) => acik.delete(r));
      page.on('close', () => sayfalar.delete(page));
    },
    bekleyen: () => [...sayfalar.values()].reduce((n, s) => n + s.size, 0),
  };
}

/**
 * #1078 KK2: adımın sonunda, geç gelen hata (yanıtı sonra gelen istek) sonraki adıma yazılmasın diye ağ boşalana dek
 * beklenir: bekleyen istek sayısı `sessiz` ms boyunca 0 kalınca biter; olmazsa `sinir` ms'de biter (adım düşmez).
 * @param {{ bekleyen: () => number; bekle: (ms: number) => Promise<unknown>; simdi?: () => number; sessiz?: number; sinir?: number; adim?: number }} o
 * @returns {Promise<{ bosaldi: boolean; ms: number }>}
 */
export async function agBosalinca({ bekleyen, bekle, simdi = Date.now, sessiz = AG_SESSIZ_MS, sinir = ADIM_SONU_SINIRI_MS, adim = 25 }) {
  const bas = simdi();
  let bosBas = null;
  for (;;) {
    const an = simdi();
    if (bekleyen() > 0) bosBas = null;
    else if (bosBas === null) bosBas = an;
    if (bosBas !== null && an - bosBas >= sessiz) return { bosaldi: true, ms: an - bas };
    if (an - bas >= sinir) return { bosaldi: false, ms: an - bas };
    await bekle(Math.min(adim, Math.max(1, sinir - (an - bas))));
  }
}

/**
 * #1056 KK4 (kapanış kanıtı): sihirbaz haritasında "Tüm {il}" ≥ `enAzYer` yer ve en az `enAzIlce` ilçeden yer. Sayı hapın
 * metninden ("Tüm Bolu · 46", tr.json `kesfet.v24.tumIl`; hap sayısı = liste sayısı, #1049); ilçeler listede okunan satırların
 * kimliğinden, il listesi dosyasının (`icerik/iller/<il>.json`, kendi içeriğimiz) `ilce` alanıyla. Not yalnız sayı taşır (yer
 * adı ya da kimlik yok). Listede okunan satır hapın sayısından azsa (sanal liste sonuna kadar okunamadı) adım düşmez ama nota
 * açık bir UYARI yazılır; ilçe şartı okunan satırlardan karşılanmıyorsa adım hata verir.
 * @param {{ hapMetni: string; sablon: string; il: string; satirlar: readonly string[]; ilceler: ReadonlyMap<string, string | null>; enAzYer?: number; enAzIlce?: number }} o
 *   hapMetni: "Tüm {il}" hapının görünen metni; sablon: tr.json `kesfet.v24.tumIl`; satirlar: listede okunan satır kimlikleri
 * @returns {{ tamam: boolean; metin: string; sayi: number | null; ilce: number }}
 */
export function tumIlKaniti({ hapMetni, sablon, il, satirlar, ilceler, enAzYer = 20, enAzIlce = 4 }) {
  const m = new RegExp(`^${sablonDeseni(sablon, { il: kacis(il), n: '(\\d+)' })}$`).exec((hapMetni ?? '').trim());
  const tekil = [...new Set(satirlar)];
  const ilce = new Set(tekil.map((id) => ilceler.get(id)).filter(Boolean)).size;
  const bilinmeyen = tekil.filter((id) => !ilceler.has(id)).length;
  if (!m) return { tamam: false, metin: `Tüm ${il} hapı okunamadı; listede ${tekil.length} yer, ${ilce} ilçe`, sayi: null, ilce };
  const sayi = Number(m[1]);
  // Kısa liste (kaydırma yarım kaldı ya da hap ile liste ayrıştı) adımı düşürmez (yanlış alarm riski), ama notta açık uyarıdır.
  const eksik = tekil.length < sayi ? ` · UYARI: listede yalnız ${tekil.length}/${sayi} satır okunabildi (kaydırma yarım ya da hap ≠ liste)` : '';
  const bilinmez = bilinmeyen ? ` (${bilinmeyen} satırın ilçesi il dosyasında yok)` : '';
  const ozet = `Tüm ${il} · ${sayi}: ${ilce} ilçeden yer${bilinmez}${eksik}`;
  const sorun = [sayi < enAzYer ? `${enAzYer} yerden az` : null, ilce < enAzIlce ? `${enAzIlce} ilçeden az` : null].filter(Boolean);
  return { tamam: sorun.length === 0, metin: sorun.length ? `KK4: ${sorun.join(', ')} · ${ozet}` : ozet, sayi, ilce };
}

/** #1448: haritanın zemin işaretinin `window` adı; `src/components/harita/Harita.web.tsx` `ZEMIN_ISARETI` ile aynı. */
export const ZEMIN_ISARETI = '__haritaZemin';

/** #1448 KK1: "Kur" adımında haritanın zemini (tilesloaded) başlık göründükten en çok bu kadar sonra gelmeli. */
export const ZEMIN_SINIRI_MS = 1500;

/**
 * #1448 KK1 · KK4: haritanın zemin işaretinden (`Harita.web.tsx` `zeminIsaretle`: `{ sayi, ilk, son }`, sayfa saati) adımın zemin
 * süresi. `once`: dokunuştan önceki işaret sayısı; `baslik`: başlığın göründüğü an (sayfa saati, `performance.now()`).
 * Dokunuştan sonra yeni işaret yoksa süre yok. Başlıktan önce gelen zemin 0 ms. Süre sınırı aşarsa `gec`.
 * #1466 KK3: süre dokunuştan sonraki ilk `tilesloaded`dan (`ilk`; `zeminHazirla` dokunuştan önce sıfırlar); sığdırmadan sonra
 * gelen ikinci olay (`son`) süreyi uzatmaz. `ilk` yoksa (eski işaret) `son`.
 * @param {{ once: number; baslik: number; isaret: { sayi: number; ilk?: number | null; son: number } | null | undefined; sinirMs?: number }} o
 * @returns {{ zemin_ms: number | null; zemin: 'zamaninda' | 'gec' }}
 */
export function zeminSonucu({ once, baslik, isaret, sinirMs = ZEMIN_SINIRI_MS }) {
  if (!isaret || isaret.sayi <= once) return { zemin_ms: null, zemin: 'gec' };
  const an = isaret.ilk ?? isaret.son;
  const zemin_ms = Math.max(0, Math.round(an - baslik));
  return { zemin_ms, zemin: zemin_ms <= sinirMs ? 'zamaninda' : 'gec' };
}

/** #1504 KK1: sihirbazın açılma çağrısının `window` işareti; `src/features/geziKur/olcum.ts` `SIHIRBAZ_ISARETI` ile aynı. */
export const SIHIRBAZ_ISARETI = '__sihirbazAcilis';

/**
 * #1504 KK1: "Şehri seç" adımında dokunuştan sihirbazın açılma çağrısına (`onKendiRota`) kadar süre (`cozum_ms`). `once`:
 * dokunuştan önceki işaret sayısı; `t0`: dokunuştan hemen önceki sayfa saati (`performance.now()`). Dokunuştan sonra yeni işaret
 * yoksa (sihirbaz açılmadı) süre yok; süre uydurulmaz.
 * @param {{ once: number; t0: number; isaret: { sayi: number; son: number } | null | undefined }} o
 * @returns {number | null}
 */
export function cozumSuresi({ once, t0, isaret }) {
  if (!isaret || isaret.sayi <= once) return null;
  return Math.max(0, Math.round(isaret.son - t0));
}

/**
 * #1504 KK3: adım boyunca Google'a giden isteklerin sayısı (`Kayit.google`'ın adım öncesi ve sonrası farkı); not metni, yalnız sayı.
 * Fark yoksa "Google isteği yok".
 * @param {Record<string, number>} once
 * @param {Record<string, number>} sonra
 * @returns {string}
 */
export function googleFarki(once, sonra) {
  const fark = Object.keys(sonra)
    .map((k) => [k, (sonra[k] ?? 0) - (once[k] ?? 0)])
    .filter(([, n]) => n > 0);
  return fark.length ? `Google isteği: ${fark.map(([k, n]) => `${k} ${n}`).join(', ')}` : 'Google isteği yok';
}
