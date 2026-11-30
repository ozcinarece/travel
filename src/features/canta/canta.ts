// #800 Çanta v20 Parça 1 (UX önerileri kanvası r37, not `nCanta20`): eşya listesi, gezinin türü ve gezi çantasının saf
// hesapları. Kategori ve etiket anahtarları veritabanındaki `canta_kategorileri()` / `canta_etiketleri()` ile aynı; adları tr.json'da.
import { t } from '@/i18n';

/** Öntanımlı kategoriler (not `nCanta20` sırası). */
export const KATEGORILER = ['kisisel_bakim', 'kiyafet', 'belgeler', 'elektronik', 'saglik', 'bebek', 'cocuk', 'plaj', 'kamp_ekipmani', 'yiyecek'] as const;
export type KategoriAnahtari = (typeof KATEGORILER)[number];

/** Gezi etiketleri ("Hangi gezilerde?", "Bu gezi ne tür?"). */
export const ETIKETLER = ['sehir', 'deniz', 'kamp', 'kaplica', 'kis', 'doga', 'yurtdisi', 'araba'] as const;
export type Etiket = (typeof ETIKETLER)[number];

/** Eşya ve madde adı en çok 60, kategori adı en çok 40 karakter (veritabanı kısıtı). */
export const AD_EN_COK = 60;
export const KATEGORI_AD_EN_COK = 40;

export type Esya = { id: string; ad: string; kategori: string | null; kategori_id: string | null; etiketler: string[]; created_at: string };
export type OzelKategori = { id: string; ad: string };
export type CantaMaddesi = {
  id: string;
  trip_id: string;
  kapsam: 'kisisel' | 'ortak';
  sahip_id: string | null;
  ad: string;
  kategori: string | null;
  kategori_id: string | null;
  cantada: boolean;
  getiren_id: string | null;
  esya_id: string | null;
  created_at: string;
};
/** Kategori seçimi: öntanımlı anahtar ya da kullanıcının kategorisi. */
export type KategoriSecimi = { kategori: string; kategori_id: null } | { kategori: null; kategori_id: string };

/** KK2 başlangıç listesi (issue #800): ad anahtarı (tr.json `canta.baslangic`), kategori, gezi etiketleri (boş = her gezi). */
export const BASLANGIC: { ad: string; kategori: KategoriAnahtari; etiketler: Etiket[] }[] = [
  { ad: 'sarj', kategori: 'elektronik', etiketler: [] },
  { ad: 'powerbank', kategori: 'elektronik', etiketler: [] },
  { ad: 'kulaklik', kategori: 'elektronik', etiketler: [] },
  { ad: 'telefonTutucu', kategori: 'elektronik', etiketler: ['araba'] },
  { ad: 'kimlik', kategori: 'belgeler', etiketler: [] },
  { ad: 'pasaport', kategori: 'belgeler', etiketler: ['yurtdisi'] },
  { ad: 'disFircasi', kategori: 'kisisel_bakim', etiketler: [] },
  { ad: 'sampuan', kategori: 'kisisel_bakim', etiketler: [] },
  { ad: 'deodorant', kategori: 'kisisel_bakim', etiketler: [] },
  { ad: 'gunesKremi', kategori: 'kisisel_bakim', etiketler: ['deniz', 'kamp'] },
  { ad: 'agriKesici', kategori: 'saglik', etiketler: [] },
  { ad: 'yaraBandi', kategori: 'saglik', etiketler: [] },
  { ad: 'ruzgarlik', kategori: 'kiyafet', etiketler: ['kamp', 'doga'] },
  { ad: 'mayo', kategori: 'kiyafet', etiketler: ['deniz', 'kaplica'] },
  { ad: 'terlik', kategori: 'kiyafet', etiketler: ['deniz', 'kaplica'] },
  { ad: 'bere', kategori: 'kiyafet', etiketler: ['kis'] },
  { ad: 'uykuTulumu', kategori: 'kamp_ekipmani', etiketler: ['kamp'] },
  { ad: 'kafaLambasi', kategori: 'kamp_ekipmani', etiketler: ['kamp', 'doga'] },
  { ad: 'mat', kategori: 'kamp_ekipmani', etiketler: ['kamp'] },
  { ad: 'termos', kategori: 'kamp_ekipmani', etiketler: ['kamp', 'araba'] },
  { ad: 'plajHavlusu', kategori: 'plaj', etiketler: ['deniz'] },
  { ad: 'snorkel', kategori: 'plaj', etiketler: ['deniz'] },
  { ad: 'suMatarasi', kategori: 'yiyecek', etiketler: ['doga', 'kamp'] },
  { ad: 'atistirmalik', kategori: 'yiyecek', etiketler: ['araba'] },
];

/** `esya_listesi_baslat` gövdesi: adlar tr.json'dan. */
export function baslangicListesi(): { ad: string; kategori: string; etiketler: string[] }[] {
  return BASLANGIC.map((e) => ({ ad: t(`canta.baslangic.${e.ad}`), kategori: e.kategori, etiketler: [...e.etiketler] }));
}

/** Türkçe büyük harf (i → İ, ı → I); cihazın yerel ayarına bağlı değil. KK11: grup başlıkları. */
export function trBuyuk(metin: string): string {
  return metin.replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase();
}

/** Ad karşılaştırması: boşluk ve büyük/küçük harf farkı yok sayılır ("Çantada olan tekrar eklenmez"). */
export function adAnahtari(ad: string): string {
  return ad.trim().replace(/\s+/g, ' ').replace(/I/g, 'ı').replace(/İ/g, 'i').toLowerCase();
}

export function etiketAdi(e: string): string {
  return t(`canta.etiketler.${e}`);
}

/** Etiketleri sabit sırada, adlarıyla "Kamp, Araba yolculuğu". */
export function etiketMetni(etiketler: readonly string[]): string {
  return ETIKETLER.filter((e) => etiketler.includes(e)).map(etiketAdi).join(', ');
}

/** Kategori adı: öntanımlı anahtarın tr.json adı ya da kullanıcının kategorisinin adı. */
export function kategoriAdi(k: { kategori: string | null; kategori_id: string | null }, ozel: readonly OzelKategori[]): string {
  if (k.kategori) return t(`canta.kategoriler.${k.kategori}`);
  return ozel.find((o) => o.id === k.kategori_id)?.ad ?? '';
}

function kategoriAnahtari(k: { kategori: string | null; kategori_id: string | null }): string {
  return k.kategori ?? `ozel:${k.kategori_id ?? ''}`;
}

export type Grup<T> = { anahtar: string; baslik: string; ogeler: T[] };

/** KK3/KK5/KK6: kategori grupları, başlığa göre alfabetik (kanvas: Elektronik, Kamp ekipmanı, Kişisel bakım); grup içi sıra korunur. */
export function kategoriGruplari<T extends { kategori: string | null; kategori_id: string | null }>(ogeler: readonly T[], ozel: readonly OzelKategori[]): Grup<T>[] {
  const gruplar = new Map<string, Grup<T>>();
  for (const o of ogeler) {
    const anahtar = kategoriAnahtari(o);
    let g = gruplar.get(anahtar);
    if (!g) {
      g = { anahtar, baslik: kategoriAdi(o, ozel), ogeler: [] };
      gruplar.set(anahtar, g);
    }
    g.ogeler.push(o);
  }
  return [...gruplar.values()].sort((a, b) => a.baslik.localeCompare(b.baslik, 'tr'));
}

export type Suzgec = 'tumu' | 'herGezi' | Etiket;

/** KK3 süzgeç hapları: Tümü, Her gezi, sonra listede kullanılan etiketler (sabit sırada). */
export function suzgecler(esyalar: readonly Esya[]): Suzgec[] {
  const kullanilan = new Set(esyalar.flatMap((e) => e.etiketler));
  return ['tumu', 'herGezi', ...ETIKETLER.filter((e) => kullanilan.has(e))];
}

export function suz(esyalar: readonly Esya[], suzgec: Suzgec): Esya[] {
  if (suzgec === 'tumu') return [...esyalar];
  if (suzgec === 'herGezi') return esyalar.filter((e) => e.etiketler.length === 0);
  return esyalar.filter((e) => e.etiketler.includes(suzgec));
}

export function suzgecAdi(s: Suzgec): string {
  return s === 'tumu' ? t('canta.listem.tumu') : s === 'herGezi' ? t('canta.herGezi') : etiketAdi(s);
}

/** Eşya zaten çantada mı: aynı kaynaktan ya da aynı adla eklenmiş bir madde varsa. */
export function cantadaVar(esya: Esya, maddeler: readonly CantaMaddesi[]): boolean {
  const ad = adAnahtari(esya.ad);
  return maddeler.some((m) => m.esya_id === esya.id || adAnahtari(m.ad) === ad);
}

export type UyanEsya = Esya & { eslesen: string[] };

/**
 * KK5: gezinin türüne uyan eşyalar — etiketsiz (her gezi) ya da etiketi türle kesişen; çantada olanlar çıkar. `eslesen`: satır
 * altında gösterilen eşleşen etiketler (sabit sırada).
 */
export function uyanEsyalar(esyalar: readonly Esya[], turler: readonly string[], maddeler: readonly CantaMaddesi[]): UyanEsya[] {
  const sonuc: UyanEsya[] = [];
  for (const e of esyalar) {
    const eslesen = ETIKETLER.filter((x) => e.etiketler.includes(x) && turler.includes(x));
    if (e.etiketler.length > 0 && eslesen.length === 0) continue;
    if (cantadaVar(e, maddeler)) continue;
    sonuc.push({ ...e, eslesen });
  }
  return sonuc;
}

/** KK6: "N/M çantada" ve çubuk oranı (0–1). */
export function ilerleme(maddeler: readonly { cantada: boolean }[]): { cantada: number; toplam: number; oran: number } {
  const toplam = maddeler.length;
  const cantada = maddeler.filter((m) => m.cantada).length;
  return { cantada, toplam, oran: toplam === 0 ? 0 : cantada / toplam };
}

/** Benim çantam başlığının alt satırı: "Kazdağları hafta sonu · Kamp, Araba yolculuğu" (tür yoksa yalnız gezi adı). */
export function cantaAltSatiri(geziAdi: string, turler: readonly string[]): string {
  const metin = etiketMetni(turler);
  return metin ? t('canta.benim.alt', { gezi: geziAdi, turler: metin }) : geziAdi;
}

/** Kişisel madde için kategori alanları (eşyadan ya da seçimden). */
export function kategoriAlanlari(k: { kategori: string | null; kategori_id: string | null }): KategoriSecimi {
  return k.kategori ? { kategori: k.kategori, kategori_id: null } : { kategori: null, kategori_id: k.kategori_id ?? '' };
}
