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
