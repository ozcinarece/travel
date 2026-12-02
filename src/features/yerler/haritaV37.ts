// #964 (UX önerileri kanvası r47 `Harita_v37_Isimli` · `Harita_v37_Liste`, not `nHarita37`): Yer ekle ve sihirbaz haritasında
// numarasız, isimli kategori pinleri ve "liste = harita" kuralları. Saf hesap: yerin kategori görünümü (renk + glif), pinin ve
// satırın ekran okuyucu metni (sıra numarası yok, KK8), listede olan yerin önerilerden düşmesi (KK4) ve sayfa başlığı (KK3).
// Hepsi eldeki listeden; Google isteği yok, saklanan bir şey yok.
import { kategoriTahmini, type IlKategori } from '@/features/yonetim/ilOneri';
import { t } from '@/i18n';
import { bulunmaEkli } from '@/lib/ek';
import { haritaV37 } from '@/theme';

// ---------------------------------------------------------------- KK1 kategori görünümü

/**
 * Kanvastaki glifler (24 × 24, 2,2 çizgi, yuvarlak uç ve köşe): pindeki 13 pt ve satırdaki 16 pt beyaz glif aynı yollar.
 * Kanvasta çizimi olmayan kategoriler (Aktivite, Manzara) Ikon'un `kamera` / `dag` yollarıyla (tasarım bekliyor).
 */
export const V37_GLIFLER = {
  doga: ['M12 3l5 7h-3l4 6H6l4-6H7z', 'M12 16v5'],
  yemek: ['M7 3v8M5 3v4a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 1-3 4-3 7h3v11'],
  tatli_kahve: ['M4 9h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z', 'M16 11h2a2 2 0 0 1 0 4h-2'],
  tarih: ['M3 9l9-5 9 5M5 9v9M10 9v9M14 9v9M19 9v9M3 20h18'],
  carsi: ['M5 8h14l-1 12H6z', 'M9 8a3 3 0 0 1 6 0'],
  kamera: ['M4 8h3l1.5-2.5h7L17 8h3v11H4V8z', 'M15.5 13.5a3.5 3.5 0 1 1-7 0a3.5 3.5 0 1 1 7 0'],
  dag: ['M3 19l6.5-11 4 6.5 2-3L21 19H3z', 'M19 6a1.5 1.5 0 1 1-3 0a1.5 1.5 0 1 1 3 0'],
} as const;

export type V37Glif = keyof typeof V37_GLIFLER;

/** Pinin ve satırın kategori görünümü: dairenin rengi ve beyaz glifi. */
export type V37Gorunum = { renk: string; glif: V37Glif };

const IL_GORUNUMU: Record<IlKategori, V37Gorunum> = {
  doga: { renk: haritaV37.doga, glif: 'doga' },
  yemek: { renk: haritaV37.yemek, glif: 'yemek' },
  tatli_kahve: { renk: haritaV37.tatliKahve, glif: 'tatli_kahve' },
  tarih: { renk: haritaV37.tarih, glif: 'tarih' },
  // Kanvasta Müze yok; Tarih'in glifi zaten müze binası (Kadı Camii, Kubbealtı) — aynı görünüm.
  muze: { renk: haritaV37.tarih, glif: 'tarih' },
  carsi: { renk: haritaV37.carsi, glif: 'carsi' },
  // Tasarım bekliyor: kanvasta Aktivite ve Manzara rengi yok.
  aktivite: { renk: haritaV37.yedek, glif: 'kamera' },
  manzara: { renk: haritaV37.yedek, glif: 'dag' },
};

const IL_KATEGORI = new Set<string>(Object.keys(IL_GORUNUMU));

/** Kanvasta karşılığı olmayan (bilinmeyen / boş tip) yer: Lacivert + kamera glifi (tasarım bekliyor). */
export const YEDEK_GORUNUM: V37Gorunum = { renk: haritaV37.yedek, glif: 'kamera' };

/** `kategoriTahmini` bilinmeyen tipi de Tarih sayar; Tarih yalnız gerçekten tarihî / ibadet / gezilecek yer tiplerinde. */
const TARIH_TIPI = /tourist_attraction|histor|landmark|monument|memorial|castle|palace|fort|ruins|archaeolog|cultural|church|mosque|synagogue|temple|cathedral|basilica|shrine|place_of_worship|tomb|mausoleum/;

/**
 * KK1: yerin kategori görünümü. İl listesinde yerin kendi kategorisi; il listesi olmayan yerde (Google önerileri, `kategori`
 * null) birincil tipten il kategorisi tahmini (`kategoriTahmini`, BO'daki tahminle aynı). Boş ya da tanınmayan tip Tarih değil
 * yedek görünüm (Lacivert).
 */
export function kategoriGorunumu(kategori: string | null | undefined, primaryType?: string | null): V37Gorunum {
  if (kategori && IL_KATEGORI.has(kategori)) return IL_GORUNUMU[kategori as IlKategori];
  const tip = (primaryType ?? '').toLowerCase();
  if (!tip) return YEDEK_GORUNUM;
  const k = kategoriTahmini(tip, null);
  if (k === 'tarih' && !TARIH_TIPI.test(tip)) return YEDEK_GORUNUM;
  return IL_GORUNUMU[k];
}

// ---------------------------------------------------------------- KK8 ekran okuyucu

/**
 * KK8: pinin ve satırın ekran okuyucu metni — sıra numarası yok: "Kökez Çarşısı" / "Kökez Çarşısı, listende". Kategori ve
 * süre ikinci satırdan (satırda alt metin, seçili pinde `hapAlt`) eklenir.
 */
export function v37ErisimMetni(ad: string, listede: boolean): string {
  return listede ? t('kesfet.v24.pinListedeNumarasiz', { ad }) : ad;
}

// ---------------------------------------------------------------- KK4 eklenenler düşer

/**
 * KK4: listede olan yer öneri olarak gelmez. Yalnız bu ekranda eklenen (`eklenenler`) yer, ekrandan çıkılana kadar "Eklendi"
 * satırı ve turuncu tikli pin olarak kalır; ekrana dönüşte o da düşer (çağıran `eklenenler`i boşaltır).
 */
export function onerilerdeKalanlar<T extends { place_id: string }>(yerler: readonly T[], listede: (placeId: string) => boolean, eklenenler: ReadonlySet<string>): T[] {
  return yerler.filter((y) => !listede(y.place_id) || eklenenler.has(y.place_id));
}

// ---------------------------------------------------------------- KK3 başlık

/**
 * KK3 (kanvas `Harita_v37_Liste`): sayfa başlığı — "Merkezde 14 öneri", "Gölcük'te 4 öneri", "Bolu'da 23 öneri"; elle
 * gezinmede ya da il listesi yokken "Bu alanda 8 öneri". Ek kurulamayan adda "{ad} · 8 öneri". Sayı listedeki satırlar
 * (haritadaki önerilerle aynı).
 */
export function v37Baslik(o: { bolgeAdi: string | null; merkez: boolean; sayi: number }): string {
  const n = o.sayi;
  if (!o.bolgeAdi) return t('kesfet.v37.baslikAlan', { n });
  if (o.merkez) return t('kesfet.v37.baslikMerkez', { n });
  const ekli = bulunmaEkli(o.bolgeAdi);
  return ekli ? t('kesfet.v37.baslik', { yer: ekli, n }) : t('kesfet.v37.baslikEksiz', { yer: o.bolgeAdi, n });
}
