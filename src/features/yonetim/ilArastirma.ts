// #1574 B3a (kanvas UX önerileri r56 `BO_v53_Arastirma`, not `nBO53`): İl çalışma alanı › Araştırma sekmesinin saf mantığı.
// İstek `il_arastirma_istekleri`'nde (yalnız admin); kuyruğu çalıştıran taraf #1592 kararıyla gelir. Sonuç hep taslak.

export const ARASTIRMA_ADIMLARI = ['kimlik', 'adaylar', 'ayrinti', 'konum', 'ilgi', 'plan'] as const;
export type ArastirmaAdimi = (typeof ARASTIRMA_ADIMLARI)[number];

/** Kanvastaki dört odak çipi; veritabanı kısıtıyla aynı anahtarlar. */
export const ARASTIRMA_ODAKLARI = ['yemek', 'ilceler', 'muze', 'kis'] as const;
export type ArastirmaOdagi = (typeof ARASTIRMA_ODAKLARI)[number];

/** Odak notu sınırı (veritabanı `odak_notu` ≤ 300). */
export const ODAK_NOTU_EN_COK = 300;

export type ArastirmaDurumu = 'istendi' | 'calisiyor' | 'bitti' | 'hata';
export type ArastirmaHatasi = 'yarida' | 'kaynak' | 'konum' | 'yukleme' | 'bilinmiyor';

export type ArastirmaIstegi = {
  id: string;
  durum: ArastirmaDurumu;
  adim: number;
  adim_sayac: number | null;
  adim_toplam: number | null;
  aday_sayisi: number | null;
  odak: string[];
  odak_notu: string | null;
  istendi_at: string;
  baslandi_at: string | null;
  bitti_at: string | null;
  hata: ArastirmaHatasi | null;
};

export const ARASTIRMA_ARALIGI_MS = 24 * 60 * 60 * 1000;

/** Adım satırının hâli: biten ✓ yeşil, şu anki numaralı turuncu, sıradaki numaralı gri; hatada kalan adım `hata`. */
export type AdimHali = 'bitti' | 'simdi' | 'sirada' | 'hata';

export function adimHalleri(istek: ArastirmaIstegi | null | undefined): AdimHali[] {
  return ARASTIRMA_ADIMLARI.map((_, i) => {
    const no = i + 1;
    if (!istek || istek.durum === 'istendi') return 'sirada';
    if (istek.durum === 'bitti') return 'bitti';
    if (no < istek.adim) return 'bitti';
    if (no === istek.adim) return istek.durum === 'hata' ? 'hata' : 'simdi';
    return 'sirada';
  });
}

/** Adım satırına eklenen ilerleme (kanvas "· 39/41"): yalnız şu anki adımda ve iki sayı da varsa. */
export function adimIlerlemesi(istek: ArastirmaIstegi | null | undefined, no: number): { sayac: number; toplam: number } | null {
  if (!istek || istek.durum !== 'calisiyor' || istek.adim !== no) return null;
  if (istek.adim_sayac == null || istek.adim_toplam == null) return null;
  return { sayac: istek.adim_sayac, toplam: istek.adim_toplam };
}

/**
 * Başlıktaki düğme ve sekmenin üst satırı:
 * - `baslat`: hiç araştırma yok → "Araştırmayı başlat".
 * - `yenile`: son araştırma bitti ve 24 saat geçti → "↻ Araştırmayı yenile".
 * - `bekliyor`: istendi (sıra bekliyor) · `calisiyor`: adımlar ilerliyor → düğme yok.
 * - `bugun`: son 24 saatte bitti → düğme yok, "Bugün araştırıldı".
 * - `hata`: kısa mesaj + "Tekrar dene".
 */
export type ArastirmaGorunumu =
  | { tur: 'baslat' }
  | { tur: 'yenile' }
  | { tur: 'bekliyor' }
  | { tur: 'calisiyor' }
  | { tur: 'bugun' }
  | { tur: 'hata'; kod: ArastirmaHatasi };

export function arastirmaGorunumu(istek: ArastirmaIstegi | null | undefined, simdi: number = Date.now()): ArastirmaGorunumu {
  if (!istek) return { tur: 'baslat' };
  if (istek.durum === 'istendi') return { tur: 'bekliyor' };
  if (istek.durum === 'calisiyor') return { tur: 'calisiyor' };
  if (istek.durum === 'hata') return { tur: 'hata', kod: istek.hata ?? 'bilinmiyor' };
  const zaman = Date.parse(istek.istendi_at);
  if (!Number.isFinite(zaman) || simdi - zaman >= ARASTIRMA_ARALIGI_MS) return { tur: 'yenile' };
  return { tur: 'bugun' };
}

/** İstek gönderilecek odak: yalnız bilinen anahtarlar, tekil, sabit sırada. Not kırpılır; boşsa null. */
export function istekGirdisi(odak: readonly string[], not: string): { odak: ArastirmaOdagi[]; not: string | null } {
  const secili = new Set(odak);
  const temiz = not.trim().slice(0, ODAK_NOTU_EN_COK);
  return { odak: ARASTIRMA_ODAKLARI.filter((o) => secili.has(o)), not: temiz ? temiz : null };
}

/** "20 Aralık 19:40" (İstanbul saati; kanvas başlık satırı). */
export function arastirmaZamani(iso: string): string {
  const t = new Date(iso);
  const gun = t.toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long' });
  const saat = t.toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' });
  return `${gun} ${saat}`;
}
