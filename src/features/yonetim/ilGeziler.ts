// #1574 B5 (kanvas UX önerileri r56 `BO_v53_Geziler`, not `nBO53`): BO › İl çalışma alanı › Geziler — saf kurallar.
// Sorgular `ilGeziSorgulari`, görünüm `components/yonetim/il/IlGeziler`.

/** İlin hazır gezisi (`geziler`, `sehir_id` = ilin şehri). Taslaklar dahil; RLS: taslağı yalnız admin okur. */
export type IlGezisi = {
  id: string;
  baslik: string;
  gun_sayisi: number;
  mekan_sayisi: number;
  yayin: boolean;
  kapak_url: string | null;
  ozet: string | null;
  updated_at: string;
};

/** `il_gezi_ozeti` yer satırı: bizim içerik adımız ve yeri seyahatine ekleyen kişi sayısı (en az 3). */
export type OzetYeri = { id: string; ad: string; kisi: number };

/**
 * `il_gezi_ozeti(p_il_slug)`: kullanıcı seyahatlerinin yalnız toplu özeti (kimin seyahati olduğu dönmez). İlde 3'ten az kişi
 * seyahat kurduysa `kurulan` ve `ortalama_gun` boş, listeler boş gelir.
 */
export type IlGeziOzeti = {
  gun: number;
  kurulan: number | null;
  ortalama_gun: number | null;
  en_cok_eklenen: OzetYeri[];
  bosluk: OzetYeri[];
};

/** Kanvas sırası: yayındakiler önce, sonra taslaklar; her grupta son düzenlenen üstte. */
export function geziSirasi(geziler: readonly IlGezisi[]): IlGezisi[] {
  return [...geziler].sort((a, b) => Number(b.yayin) - Number(a.yayin) || b.updated_at.localeCompare(a.updated_at));
}

/** Ortalama gün Türkçe ondalıkla ("2,6"); seyahat yoksa tire. */
export function ortalamaGunMetni(n: number | null): string {
  if (n == null) return '—';
  return n.toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 1 });
}

/** Yer adları kanvastaki gibi " · " ile. */
export function yerAdlari(yerler: readonly OzetYeri[]): string {
  return yerler.map((y) => y.ad).join(' · ');
}

// ── #1574 B4b "Örnek plandan" ────────────────────────────────────────────────────────────────────────────────────────────
// İlgi alanları sekmesindeki örnek plan (`ornekPlan`) taslak bir hazır geziye çevrilir. Durak adı bizim içerik metnimiz
// (`il_oneriler.ad`); Google'dan yalnız place_id ve primary_type. Konum PRD §7'ye göre taşınır:
// - OSM konumu (süresiz) → `konum_kaynagi = 'osm'`, `osm_id`;
// - Google konumu → `konum_kaynagi = 'google_30g'` ve yerin KENDİ `google_fetched_at` damgası (yeni 30 gün başlamaz);
//   damgası 30 günü geçmiş ya da konumu boşalmış yer konumsuz sayılır.
// Konumsuz yer durak olamaz (haritada yeri yok); eklenmez ve sayısı gösterilir.

/** Örnek plan durağına çevrilecek il yeri: yalnız konum ve kimlik alanları (yalnız admin okur). */
export type IlYeriKonumu = {
  id: string;
  ad: string;
  place_id: string | null;
  primary_type: string | null;
  osm: string | null;
  lat: number | null;
  lng: number | null;
  konum_kaynagi: 'osm' | 'google_30g' | null;
  google_fetched_at: string | null;
};

export type DurakKonumu =
  | { konum_kaynagi: 'osm'; osm_id: string; lat: number; lng: number }
  | { konum_kaynagi: 'google_30g'; google_fetched_at: string; lat: number; lng: number };

const GUN_MS = 24 * 60 * 60 * 1000;
/** PRD §7: Google koordinatı en çok 30 gün tutulur. */
export const GOOGLE_KONUM_GUN = 30;

/** İl yerinin durağa taşınabilen konumu; yoksa null. Kaynaksız eski satır OSM kimliği varsa OSM sayılır (#974 öncesi). */
export function durakKonumu(y: IlYeriKonumu, simdi: Date): DurakKonumu | null {
  if (y.lat == null || y.lng == null) return null;
  if (y.konum_kaynagi === 'google_30g') {
    if (!y.place_id || !y.google_fetched_at) return null;
    const yas = simdi.getTime() - new Date(y.google_fetched_at).getTime();
    // Cihaz saati biraz gerideyse taze damga "gelecekte" görünebilir; o durumda da geçerli.
    if (!(yas < GOOGLE_KONUM_GUN * GUN_MS)) return null;
    return { konum_kaynagi: 'google_30g', google_fetched_at: y.google_fetched_at, lat: y.lat, lng: y.lng };
  }
  if (!y.osm) return null;
  return { konum_kaynagi: 'osm', osm_id: y.osm, lat: y.lat, lng: y.lng };
}

export type OrnekDurak = DurakKonumu & { gun: number; sira: number; place_id: string | null; ad: string; kategori: string | null };

/**
 * Plan günlerini durak satırlarına çevirir (gün ve gün içi sıra plandaki gibi, 1'den). Konumsuz yer atlanır; atlanan yerin
 * gününde sıra boşluk bırakmaz. Durağı kalmayan gün de atlanmaz: gün sırası plandaki gibi kalır (Ece editörde doldurur).
 */
export function ornekDuraklar(
  gunler: readonly { yerler: readonly { id: string }[] }[],
  yerler: readonly IlYeriKonumu[],
  simdi: Date,
): { duraklar: OrnekDurak[]; konumsuz: number } {
  const harita = new Map(yerler.map((y) => [y.id, y] as const));
  const duraklar: OrnekDurak[] = [];
  let konumsuz = 0;
  gunler.forEach((g, gi) => {
    let sira = 0;
    for (const { id } of g.yerler) {
      const y = harita.get(id);
      const konum = y ? durakKonumu(y, simdi) : null;
      if (!y || !konum) {
        konumsuz++;
        continue;
      }
      duraklar.push({ ...konum, gun: gi + 1, sira: ++sira, place_id: y.place_id, ad: y.ad.trim().slice(0, 120), kategori: y.primary_type });
    }
  });
  return { duraklar, konumsuz };
}

/** Plandaki durak sayısı; 0 ise "Örnek plandan" kartı çizilmez. */
export const planDurakSayisi = (gunler: readonly { yerler: readonly unknown[] }[]) => gunler.reduce((n, g) => n + g.yerler.length, 0);
