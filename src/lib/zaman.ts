// Seyahat saat dilimi yardımcıları (PRD v0.2 §8 trips.tz, 3.7 KK5).
// "Bugün" cihazın değil seyahat şehrinin takvimine göredir.

/** #648 KK2 / #670 KK4: dilim bilinmezken "bugün"ün hesaplandığı varsayılan dilim. */
export const VARSAYILAN_TZ = 'Europe/Istanbul';

/** `YYYY-MM-DD` biçiminde, verilen IANA diliminde takvim günü. */
export function yerelTarih(an: Date, tz: string): string {
  const parcalar = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(an);
  const al = (tip: string) => parcalar.find((p) => p.type === tip)?.value ?? '';
  return `${al('year')}-${al('month')}-${al('day')}`;
}

type Tarihli = { start_date: string | null; end_date: string | null; tz: string };

/** PRD 3.1 KK1: bugün ∈ [gidiş, dönüş] ise seyahat aktiftir. Tarihsiz seyahat hiç aktif olmaz. */
export function aktifMi(seyahat: Tarihli, an: Date = new Date()): boolean {
  if (!seyahat.start_date || !seyahat.end_date) return false;
  const bugun = yerelTarih(an, seyahat.tz);
  return seyahat.start_date <= bugun && bugun <= seyahat.end_date;
}

/** Gidiş–dönüş arası gün sayısı (iki uç dahil). Tarihsiz seyahat 1 günle başlar (PRD 3.2 KK2). */
export function gunSayisi(start: string | null, end: string | null): number {
  if (!start || !end) return 1;
  const ms = Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`);
  return Math.max(1, Math.round(ms / 86_400_000) + 1);
}

/** Aktif seyahatte kaçıncı gün (1'den başlar); aralık dışındaysa null. */
export function kacinciGun(seyahat: Tarihli, an: Date = new Date()): number | null {
  if (!aktifMi(seyahat, an)) return null;
  return gunSayisi(seyahat.start_date, yerelTarih(an, seyahat.tz));
}

/** Verilen anın IANA dilimindeki saati, gün başından dakika olarak (0–1439). */
export function yerelSaatDk(an: Date, tz: string): number {
  const parcalar = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(an);
  const al = (tip: string) => Number(parcalar.find((p) => p.type === tip)?.value ?? 0);
  return al('hour') * 60 + al('minute');
}

/** #243 KK3: verilen anın IANA dilimindeki saati, "08:12". */
export function yerelSaat(an: Date, tz: string): string {
  const dk = yerelSaatDk(an, tz);
  return `${String(Math.floor(dk / 60)).padStart(2, '0')}:${String(dk % 60).padStart(2, '0')}`;
}

/** Seyahat dilimindeki (tarih, gün başından dakika) → UTC an. DST kenarlarında bir düzeltme adımı yeter. */
export function yerelAn(tarih: string, dk: number, tz: string): Date {
  const [y, a, g] = tarih.split('-').map(Number);
  const tahmin = new Date(Date.UTC(y, a - 1, g, Math.floor(dk / 60), dk % 60));
  const gorunen = yerelSaatDk(tahmin, tz);
  const gorunenTarih = yerelTarih(tahmin, tz);
  let fark = gorunen - dk;
  if (gorunenTarih > tarih) fark += 1440;
  else if (gorunenTarih < tarih) fark -= 1440;
  return new Date(tahmin.getTime() - fark * 60_000);
}

// #140: saatin Türkçe eki — "11:05'te geldin", "12:00'de açılıyor", "10:51'e kadar". Son okunan sayıya göre (dakika 0 değilse
// dakika, değilse saat): birler basamağı varsa onun, yoksa onlar basamağının sesi; 0 → "sıfır".
const BULUNMA_BIR = ['da', 'de', 'de', 'te', 'te', 'te', 'da', 'de', 'de', 'da'];
const BULUNMA_ON = ['da', 'da', 'de', 'da', 'ta', 'de'];
const YONELME_BIR = ['a', 'e', 'ye', 'e', 'e', 'e', 'ya', 'ye', 'e', 'a'];
const YONELME_ON = ['a', 'a', 'ye', 'a', 'a', 'ye'];

/** #1102: saati noktayla yazar ("09:00" → "09.00"); harita kartı ve mekan paneli aynı biçimi kullanır (kanvas `Harita_v39_Kart`). */
export function saatNoktali(hhmm: string): string {
  return hhmm.replace(':', '.');
}

/**
 * #1113 KK1: metindeki her "HH:MM" kalıbını `saatNoktali` ile yazar ("09:00–18:00" → "09.00–18.00"). Sunucudan gelen
 * hazır saat metni (ör. mekan panelinde Bugün satırı) için; tek haneli saat "9:00" → "09.00", saat olmayan kısımlar olduğu gibi kalır.
 */
export function saatleriNoktali(metin: string): string {
  return metin.replace(/\b(\d{1,2}):(\d{2})\b/g, (_, s: string, d: string) => saatNoktali(`${s.padStart(2, '0')}:${d}`));
}

/**
 * "HH:MM" + kesme + ek: `bulunma` (-de/-da/-te/-ta) ya da `yonelme` (-e/-a/-ye/-ya). `ayrac: '.'` saati noktayla yazar
 * ("18.00'e"; #1057 kanvas `Harita_v39_Kart`).
 */
export function saatEkli(hhmm: string, tur: 'bulunma' | 'yonelme', ayrac: ':' | '.' = ':'): string {
  const [s, d] = hhmm.split(':').map(Number);
  const n = d ? d : s % 24;
  const bir = n % 10;
  const on = Math.floor(n / 10) % 10;
  const ek = tur === 'bulunma' ? (bir || !on ? BULUNMA_BIR[bir] : BULUNMA_ON[on]) : bir || !on ? YONELME_BIR[bir] : YONELME_ON[on];
  return `${ayrac === '.' ? saatNoktali(hhmm) : hhmm}'${ek}`;
}

/**
 * #293 KK1: son güncellemenin seyahat dilimine göre günü. Bugünse yalnız saat; dünse "dün"; daha eskiyse gün ve kısa ay
 * numarası (ay adı arayüzde `takvim.ts`'ten). Gün farkı takvim günüyle hesaplanır (cihaz saatiyle değil, `tz` ile).
 */
export function guncellemeGunu(guncellendi: Date, an: Date, tz: string): { tur: 'bugun' | 'dun' | 'once'; saat: string; gun: number; ay: number } {
  const o = yerelTarih(guncellendi, tz);
  const b = yerelTarih(an, tz);
  const fark = Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${o}T00:00:00Z`)) / 86_400_000);
  const [, ay, gun] = o.split('-').map(Number);
  return { tur: fark <= 0 ? 'bugun' : fark === 1 ? 'dun' : 'once', saat: yerelSaat(guncellendi, tz), gun, ay };
}
