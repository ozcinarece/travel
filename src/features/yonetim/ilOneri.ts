// #401 KK4: BO › İl önerileri — saf kurallar (süzme, sayma, sürükleme sırası, kategori tahmini, başlık satırı). Testli.

/** `public.il_kategori_listesi()` ile aynı sıra. */
export const IL_KATEGORILERI = ['doga', 'yemek', 'tatli_kahve', 'muze', 'tarih', 'carsi', 'aktivite', 'manzara'] as const;
export type IlKategori = (typeof IL_KATEGORILERI)[number];

/** Kanvas BO_IlOnerileri süzgeç sırası: Doğa · Yemek · Tarih · Müze · Çarşı · Aktivite · Tatlı-kahve · Manzara. */
export const SUZGEC_SIRASI: readonly IlKategori[] = ['doga', 'yemek', 'tarih', 'muze', 'carsi', 'aktivite', 'tatli_kahve', 'manzara'];

export type IlOneri = {
  id: string;
  il_slug: string;
  sira: number;
  ad: string;
  kategori: IlKategori;
  amaclar: string[];
  ilce: string | null;
  merkeze_km: number | null;
  neden: string | null;
  place_id: string | null;
  gorunur: boolean;
  /** OSM kimliği (`node/…`); #966 KK4 Merkez sayımında "konumlu" ölçütü. */
  osm?: string | null;
};

export type IlListesi = {
  il_slug: string;
  il: string;
  yayinda: boolean;
  yayinlandi_at: string | null;
  degistiren: 'rehber' | 'yonetim';
  degisti_at: string;
};

export type Suzgec = { kategori: IlKategori | null; ilce: string | null };

export function suz(liste: readonly IlOneri[], { kategori, ilce }: Suzgec): IlOneri[] {
  return liste.filter((o) => (!kategori || o.kategori === kategori) && (!ilce || o.ilce === ilce));
}

/** Süzgeç çipleri: yalnız dolu kategoriler, kanvas sırasıyla; sayılar ilçe süzgecine göre. */
export function kategoriSayilari(liste: readonly IlOneri[], ilce: string | null): { kategori: IlKategori; sayi: number }[] {
  const say = new Map<IlKategori, number>();
  for (const o of suz(liste, { kategori: null, ilce })) say.set(o.kategori, (say.get(o.kategori) ?? 0) + 1);
  return SUZGEC_SIRASI.filter((k) => say.has(k)).map((k) => ({ kategori: k, sayi: say.get(k)! }));
}

/** İlçe süzgecinin seçenekleri (Türkçe alfabe sırası, tekrarsız). */
export function ilceler(liste: readonly IlOneri[]): string[] {
  return [...new Set(liste.map((o) => o.ilce).filter((i): i is string => !!i))].sort((a, b) => a.localeCompare(b, 'tr'));
}

/**
 * Sürükle-bırak: görünen (süzülmüş) listede `kaynak` satırı `hedef` satırının yerine taşınır. Süzülmüş listede taşınan yer,
 * bütün listede hedef satırın önüne (aşağı taşımada arkasına) girer; diğerlerinin sırası değişmez. Sonuç bütün listenin
 * yeni id sırası (`il_oneri_sirala` girdisi); değişiklik yoksa null.
 */
export function tasi(tum: readonly IlOneri[], gorunen: readonly IlOneri[], kaynak: number, hedef: number): string[] | null {
  const k = gorunen[kaynak];
  const h = gorunen[hedef];
  if (!k || !h || k.id === h.id) return null;
  const sirali = [...tum].sort((a, b) => a.sira - b.sira);
  const kalan = sirali.filter((o) => o.id !== k.id);
  const hi = kalan.findIndex((o) => o.id === h.id);
  const asagi = k.sira < h.sira;
  kalan.splice(asagi ? hi + 1 : hi, 0, k);
  return kalan.map((o) => o.id);
}

/** Silmeden sonra kalanların sırası (boşluk kapanır). */
export function silindiSirasi(tum: readonly IlOneri[], id: string): string[] {
  return [...tum].sort((a, b) => a.sira - b.sira).filter((o) => o.id !== id).map((o) => o.id);
}

/**
 * Yeni yerin kategorisi: seçili kategori süzgeci varsa o; yoksa Google birincil tipinden kaba tahmin (Ece satırda
 * değiştirebilir). Tip tanınmazsa `tarih`.
 */
export function kategoriTahmini(tip: string | null | undefined, secili: IlKategori | null): IlKategori {
  if (secili) return secili;
  const t = tip ?? '';
  if (/museum|art_gallery/.test(t)) return 'muze';
  if (/cafe(?!teria)|coffee|bakery|dessert|ice_cream|confectionery|tea_house|pastry/.test(t)) return 'tatli_kahve';
  if (/restaurant|cafeteria|food|meal|steak|kebab|bar_and_grill/.test(t)) return 'yemek';
  if (/market|shopping|store|bazaar|mall/.test(t)) return 'carsi';
  if (/ski|hiking|adventure|amusement|sports|marina|golf|water_park/.test(t)) return 'aktivite';
  if (/observation|scenic|viewpoint/.test(t)) return 'manzara';
  if (/park|beach|lake|natural|garden|national|nature|campground|island/.test(t)) return 'doga';
  return 'tarih';
}

/** #966 KK1/KK4: il merkezi bölgesinde en az bu kadar öneri. */
export const MERKEZ_ESIGI = 15;
/** #966 (#1011 kuralı, Rehber'in sayımı): merkeze bu kadar (km) içindeki yer il merkezi bölgesindedir (`BOLGE_AYRIM_M`). */
export const MERKEZ_KM = 15;
/**
 * #966 onaylı Merkez eşikleri (her değerin kaynağı yanında):
 * - Kırıkkale 11, Rize 14: Ürün 13 Aralık 15:18 (iki kaynaklı yeni yer yok).
 * - Muğla 8, Aydın 8: "#966 A", Ürün 3 Aralık (asıl yerleri ilçede).
 * - Ağrı 3: #1082 (Ürün 3 Aralık "Ağrı için Merkez eşiği 3 olsun"), #1091 ("Merkez 3, eşik tamam").
 * - Düzce 6: #1085 ("Düzce: Merkez 6 kabul").
 * - Bingöl 5: #1091 ("Bingöl: Merkez 5" onaylandı); #1085 kuralı: eşik = kaynaklı yer sayısı, en az 3.
 * - Şırnak 2: #1091.
 */
export const MERKEZ_ISTISNALARI: Readonly<Record<string, number>> = {
  kirikkale: 11,
  rize: 14,
  mugla: 8,
  aydin: 8,
  agri: 3,
  duzce: 6,
  bingol: 5,
  sirnak: 2,
};

export type MerkezSatiri = Pick<IlOneri, 'merkeze_km' | 'place_id' | 'gorunur'> & { osm?: string | null };

/**
 * #966 KK4: il merkezi bölgesindeki öneri sayısı — Rehber'in #1011 sayımıyla aynı: görünür, konumlu (`osm` ya da `place_id`
 * var) ve `merkeze_km` ≤ 15. Bölge sayısına bakılmaz (Ürün 9 Aralık).
 */
export function merkezSayisi(satirlar: readonly MerkezSatiri[]): number {
  return satirlar.filter((o) => o.gorunur && (!!o.osm || !!o.place_id) && o.merkeze_km !== null && Number(o.merkeze_km) <= MERKEZ_KM).length;
}

/** #966 KK4: Merkez sayısı ilin eşiğinin (15; istisnalar `MERKEZ_ISTISNALARI`) altındaysa uyarı değerleri, değilse null. */
export function merkezUyarisi(slug: string, satirlar: readonly MerkezSatiri[]): { n: number; esik: number } | null {
  const esik = MERKEZ_ISTISNALARI[slug] ?? MERKEZ_ESIGI;
  const n = merkezSayisi(satirlar);
  return n < esik ? { n, esik } : null;
}

export function yeniSira(liste: readonly IlOneri[]): number {
  return liste.reduce((m, o) => Math.max(m, o.sira), 0) + 1;
}

/** "bugün 16:25" ya da "18 Kasım 16:25" (İstanbul saati). */
export function zamanEtiketi(iso: string, simdi: Date = new Date(), bugun = 'bugün'): string {
  const tarih = new Date(iso);
  const gun = (d: Date) => d.toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long' });
  const saat = tarih.toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' });
  return `${gun(tarih) === gun(simdi) ? bugun : gun(tarih)} ${saat}`;
}
