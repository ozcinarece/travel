// #1058 Kur v39 (UX önerileri kanvası r50 `Kur_v39_Nereye`, not `nKur39`): "Nereye" kutusuna yazarken tek liste. Üstte eşleşen
// şehir ve bölgeler (ilk eşleşme vurgulu), altında ilk eşleşmenin hazır gezileri. Saf yardımcılar (ekrandan ve ağdan bağımsız;
// test edilir). Eşleşme yalnız kendi verimizden: rehberli şehirler (`sehirler`), 81 il ve il listelerimizin ilçeleri
// (`ilTablosu`, üretilmiş). Google'a istek yok; kendi verimizde eşleşme yoksa ekran Autocomplete'e düşer (yurt dışı şehirler).
import { ILCE_ILI, ILLER } from '@/features/icerik/ilTablosu';
import { sade } from '@/features/icerik/sehirKapaklari';
import { slugUret } from '@/features/yonetim/gezi';
import type { Sehir } from '@/lib/tipler';

/** Listede en çok bu kadar satır (kanvas: hazır geziler ilk ekranda görünsün). */
export const SATIR_EN_COK = 5;

/**
 * Alt satırdaki öneri adı sayısı (#1083 KK8, kanvas `Kur_v39_Nereye`: "Abant, Gölcük, Yedigöller, Mudurnu"). Satıra sığmazsa
 * sonda "…" (satır tek satır, kuyruğu kesilir).
 */
export const ONERI_ADI_EN_COK = 4;

/** #1083 KK9: hazır gezi kartının alt satırındaki durak adı sayısı ("Abant, Gölcük, Kökez Çarşısı · 9 durak"). */
export const DURAK_ADI_EN_COK = 3;

/** #1083 KK3: satır çözülürken çarkın en uzun dönme süresi; dolunca ad Nereye'de aranmış olarak açılır. */
export const COZUM_SURESI_MS = 10_000;

type RehberSehri = Pick<Sehir, 'id' | 'ad' | 'slug'>;

/**
 * Listenin bir satırı. `il`: satırın ilinin slug'ı (bilinmiyorsa null). `sehir`: rehberli şehir (dokununca sihirbaz şehir dolu,
 * tarih adımından açılır); yoksa ad Google'da şehir olarak çözülür (`arama`).
 * - `il`: 81 ilden biri (rehberli olsun olmasın; rehberliyse `sehir` dolu). Alt satır "İl · N öneri · …".
 * - `bolge`: il olmayan rehberli şehir (Kapadokya) ya da il listelerimizdeki ilçe (Mudurnu). Alt satır "{İl} · bölge".
 */
export type NereyeSatiri = {
  anahtar: string;
  tur: 'il' | 'bolge';
  ad: string;
  il: string | null;
  sehir: RehberSehri | null;
  /** Google Autocomplete (cities) girdisi: ilçede il adıyla ("Mudurnu, Bolu"). */
  arama: string;
};

/** Bir rehberli şehrin ili: kendisi il ise o, değilse rehber bölgesi ya da ilçe tablosundan. */
export function sehrinIli(s: Pick<Sehir, 'slug'>): string | null {
  if (ILLER[s.slug]) return s.slug;
  // Rehber bölgeleri (Kapadokya, Safranbolu…) üretilmiş ilçe tablosunda da (`scripts/il-tablosu.mjs` `BOLGELER`).
  return ILCE_ILI[s.slug]?.il ?? null;
}

/** İl listelerimizdeki ilçeler (tek ilçeli, adı anahtarıyla aynı kayıtlar; belde ve rehber bölgesi kayıtları değil). */
const ILCELER: readonly { anahtar: string; ad: string; il: string }[] = Object.entries(ILCE_ILI).flatMap(([anahtar, k]) =>
  k.ilceler.length === 1 && slugUret(k.ilceler[0]) === anahtar && !ILLER[anahtar] ? [{ anahtar, ad: k.ilceler[0], il: k.il }] : [],
);

const adSirasi = (a: { ad: string }, b: { ad: string }) => a.ad.localeCompare(b.ad, 'tr');

/**
 * KK1: yazılanla başlayan şehir ve bölgeler (aksansız, Türkçe küçük harf). Sıra: adı aynen yazılan önce; sonra rehberli
 * şehirler (hazır gezisi olabilir), iller, ilçeler; her grupta alfabetik. Rehberli şehir ili ya da ilçesiyle aynıysa tek satır.
 * En çok `SATIR_EN_COK`. Boş metinde boş.
 */
export function nereyeEslesmeleri(sorgu: string, sehirler: readonly RehberSehri[] | undefined): NereyeSatiri[] {
  const q = sade(sorgu);
  if (!q) return [];
  const uyar = (ad: string) => sade(ad).startsWith(q);
  const goruldu = new Set<string>();
  const rehber: NereyeSatiri[] = [];
  for (const s of [...(sehirler ?? [])].sort(adSirasi)) {
    if (!uyar(s.ad)) continue;
    const il = sehrinIli(s);
    const ilMi = !!ILLER[s.slug];
    goruldu.add(s.slug);
    rehber.push({ anahtar: `sehir:${s.id}`, tur: ilMi ? 'il' : 'bolge', ad: s.ad, il, sehir: s, arama: s.ad });
  }
  const iller: NereyeSatiri[] = Object.entries(ILLER)
    .filter(([slug, ad]) => !goruldu.has(slug) && uyar(ad))
    .map(([slug, ad]) => ({ anahtar: `il:${slug}`, tur: 'il' as const, ad, il: slug, sehir: null, arama: ad }))
    .sort(adSirasi);
  for (const x of iller) goruldu.add(x.il!);
  const ilceler: NereyeSatiri[] = ILCELER.filter((x) => !goruldu.has(x.anahtar) && uyar(x.ad))
    .map((x) => ({ anahtar: `ilce:${x.anahtar}`, tur: 'bolge' as const, ad: x.ad, il: x.il, sehir: null, arama: `${x.ad}, ${ILLER[x.il] ?? ''}`.replace(/, $/, '') }))
    .sort(adSirasi);
  const hepsi = [...rehber, ...iller, ...ilceler];
  const tam = hepsi.findIndex((x) => sade(x.ad) === q);
  if (tam > 0) hepsi.unshift(...hepsi.splice(tam, 1));
  return hepsi.slice(0, SATIR_EN_COK);
}

/** Satır adının kalın (yazılanla eşleşen) ve normal parçası: "Bolu" + " Dağları" (kanvas: eşleşen 800, kalan 500). */
export function adParcalari(ad: string, sorgu: string): [string, string] {
  const n = sorgu.trim().length;
  return sade(ad).startsWith(sade(sorgu)) && n > 0 ? [ad.slice(0, n), ad.slice(n)] : ['', ad];
}

/**
 * KK1: hazır geziler bölümünün şehirleri. İl satırında o ilin bütün rehberli şehirleri (Nevşehir → Kapadokya, Bolu → Bolu);
 * il olmayan rehberli şehirde (Kapadokya) yalnız kendisi; ilçede yok. Satır yoksa boş.
 */
export function satirSehirleri(satir: NereyeSatiri | undefined, sehirler: readonly RehberSehri[] | undefined): string[] {
  if (!satir) return [];
  if (satir.tur === 'il' && satir.il) return (sehirler ?? []).filter((s) => sehrinIli(s) === satir.il).map((s) => s.id);
  return satir.sehir ? [satir.sehir.id] : [];
}

/**
 * Kısa adda sondan atılan genel ekler (kanvas `Kur_v39_Nereye`: "Abant Gölü" → "Abant", "Yedigöller Milli Parkı" → "Yedigöller",
 * "Mudurnu Arasta Çarşısı" → "Mudurnu"). Yalnız atılınca geriye özel ad kalanlar; "Camii", "Müzesi", "Kalesi" gibi ekler kalır
 * ("Ulu Camii", "Bolu Kalesi" kısalınca anlamını yitirir).
 */
const GENEL_EKLER = ['Milli Parkı', 'Millî Parkı', 'Tabiat Parkı', 'Tabiat Anıtı', 'Antik Kenti', 'Ören Yeri', 'Kayak Merkezi', 'Arasta Çarşısı', 'Gölü', 'Şelalesi', 'Kanyonu', 'Yaylası'];

/**
 * Alt satırdaki kısa yer adı: ayraç içi, sonra sondaki genel ekler ("Gölü", "Tabiat Parkı"…) atılır. Kalan boşsa, ilin
 * adına düşerse ("Van Gölü" → "Van") ya da tek ve en çok 4 harfli sözcükse ("Tuz Gölü") bir önceki biçim kalır.
 */
export function kisaAd(ad: string, ilAdi?: string | null): string {
  const ilMi = (x: string) => !!ilAdi && sade(x) === sade(ilAdi);
  let kisa = ad.replace(/\s*\([^)]*\)/g, '').trim() || ad;
  for (;;) {
    const ek = GENEL_EKLER.find((e) => kisa.endsWith(` ${e}`));
    if (!ek) break;
    const kalan = kisa.slice(0, -(ek.length + 1)).trim();
    // Tek ve kısa sözcük kalıyorsa ek atılmaz ("Tuz Gölü" kalır).
    if (!kalan || ilMi(kalan) || (!kalan.includes(' ') && kalan.length <= 4)) break;
    kisa = kalan;
  }
  return kisa;
}

/**
 * Alt satırdaki ilk öneri adları, kısa ("Abant, Gölcük, Yedigöller, Mudurnu"). #1083 KK8: kanvastaki gibi 4 ad, sonda "…" yok;
 * satıra sığmazsa satır kendisi "…" ile kesilir.
 */
export function oneriAdlari(liste: readonly { ad: string }[], ilAdi?: string | null): string {
  return liste
    .slice(0, ONERI_ADI_EN_COK)
    .map((y) => kisaAd(y.ad, ilAdi))
    .join(', ');
}

/** #1083 KK9: hazır gezi kartının ilk durak adları, kısa ("Abant, Gölcük, Kökez Çarşısı"); durak adı yoksa boş. */
export function durakAdlari(adlar: readonly string[] | undefined, ilAdi?: string | null): string {
  return (adlar ?? [])
    .slice(0, DURAK_ADI_EN_COK)
    .map((ad) => kisaAd(ad, ilAdi))
    .join(', ');
}

/** Süre aşılınca `Error('zaman-asimi')` ile düşen söz (#1083 KK3: satır çözülürken çark 10 sn'den uzun dönmez). */
export function zamanAsimiyla<T>(soz: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((coz, red) => {
    const zamanlayici = setTimeout(() => red(new Error('zaman-asimi')), ms);
    soz.then(
      (x) => {
        clearTimeout(zamanlayici);
        coz(x);
      },
      (e: unknown) => {
        clearTimeout(zamanlayici);
        red(e);
      },
    );
  });
}
