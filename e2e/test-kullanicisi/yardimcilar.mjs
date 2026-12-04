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

/**
 * Adım 25–26: Plan genel bakışındaki n. gün kartının erişilebilir adı (`planV13.kartEtiket`: "{baslik}, {alt}. Gün detayını
 * açar"; başlık tarihli "2. gün · Per 17 Aralık", tarihsiz "2. gün"). Dolu ve boş ("Boş gün") kartı eşler; gün çipi
 * ("2. gün · 0 durak") ve "+ Doldur" düğmesi eşleşmez.
 * @param {number} n
 * @param {{ kartEtiket: string; gunNo: string; gunBaslik: string }} sablon tr.json `planV13`
 * @returns {RegExp}
 */
export function gunKartiDeseni(n, { kartEtiket, gunNo, gunBaslik }) {
  const no = { n: String(n) };
  const baslik = `(?:${sablonDeseni(gunBaslik, { ...no, tarih: '[^,]+' })}|${sablonDeseni(gunNo, no)})`;
  return new RegExp(`^${sablonDeseni(kartEtiket, { baslik, alt: '.+' })}$`);
}

/** Uygulamanın hata sınırı (`HataSiniri.tsx`) konsola `hata-siniri` önekiyle yazar (`hataBildir`). */
export const HATA_SINIRI_ONEKI = 'hata-siniri';

/**
 * #1070 KK2: "tamam" biten bir adım, sayfa hata sınırına düştüyse hata sayılır. Koşu 7'de Plan › 1. gün ekranda
 * "Bir şeyler ters gitti" iken adım tamam yazılmıştı. Kanıt: adım sırasında konsolda `hata-siniri` satırı ya da sayfada
 * hata sınırının başlığı (`genel.hataBaslik`). Hata yoksa null; varsa adımın hata metni.
 * @param {readonly string[]} konsol adım sırasındaki konsol hataları
 * @param {boolean} baslikGorunur sayfada hata sınırı başlığı görünüyor mu
 * @returns {string | null}
 */
export function hataSiniriHatasi(konsol, baslikGorunur) {
  const satir = konsol.find((k) => k.includes(HATA_SINIRI_ONEKI));
  if (satir) return `hata sınırı: ${satir.split('\n')[0].slice(0, 200)}`;
  return baslikGorunur ? 'hata sınırı: sayfada hata başlığı (genel.hataBaslik)' : null;
}
