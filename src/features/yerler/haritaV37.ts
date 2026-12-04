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
 * Müze, Manzara, Aktivite ve Diğer kanvas r48 `Harita_v37_Renkler`'den (daire ve çember yolları kanvastaki `rect` / `circle`
 * ile aynı geometri: Müze `rect 4,5,16,14 r2`, Manzara güneşi `circle 17,6 r2`, Diğer konum ikonu `circle 12,10 r3`).
 */
export const V37_GLIFLER = {
  doga: ['M12 3l5 7h-3l4 6H6l4-6H7z', 'M12 16v5'],
  yemek: ['M7 3v8M5 3v4a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 1-3 4-3 7h3v11'],
  tatli_kahve: ['M4 9h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z', 'M16 11h2a2 2 0 0 1 0 4h-2'],
  tarih: ['M3 9l9-5 9 5M5 9v9M10 9v9M14 9v9M19 9v9M3 20h18'],
  carsi: ['M5 8h14l-1 12H6z', 'M9 8a3 3 0 0 1 6 0'],
  muze: ['M6 5h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M8 15l3-4 2 3 2-2 2 3'],
  manzara: ['M3 19l6-9 4 5 3-4 5 8z', 'M19 6a2 2 0 1 1-4 0a2 2 0 1 1 4 0'],
  aktivite: ['M6 21V4', 'M6 4h11l-2 4 2 4H6'],
  diger: ['M15 10a3 3 0 1 1-6 0a3 3 0 1 1 6 0', 'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z'],
} as const;

export type V37Glif = keyof typeof V37_GLIFLER;

/** Pinin ve satırın kategori görünümü: dairenin rengi ve beyaz glifi. */
export type V37Gorunum = { renk: string; glif: V37Glif };

const IL_GORUNUMU: Record<IlKategori, V37Gorunum> = {
  doga: { renk: haritaV37.doga, glif: 'doga' },
  yemek: { renk: haritaV37.yemek, glif: 'yemek' },
  tatli_kahve: { renk: haritaV37.tatliKahve, glif: 'tatli_kahve' },
  tarih: { renk: haritaV37.tarih, glif: 'tarih' },
  // Kanvas r48 `Harita_v37_Renkler`: Müze Tarih rengi + çerçeve ikonu; Manzara ve Aktivite kendi renkleri.
  muze: { renk: haritaV37.tarih, glif: 'muze' },
  carsi: { renk: haritaV37.carsi, glif: 'carsi' },
  aktivite: { renk: haritaV37.aktivite, glif: 'aktivite' },
  manzara: { renk: haritaV37.manzara, glif: 'manzara' },
};

const IL_KATEGORI = new Set<string>(Object.keys(IL_GORUNUMU));

/** Tanınmayan (bilinmeyen / boş tip) yer: "Diğer" — Lacivert + konum ikonu (kanvas r48 `Harita_v37_Renkler`). */
export const YEDEK_GORUNUM: V37Gorunum = { renk: haritaV37.diger, glif: 'diger' };

/** `kategoriTahmini` bilinmeyen tipi de Tarih sayar; Tarih yalnız gerçekten tarihî / ibadet / gezilecek yer tiplerinde. */
const TARIH_TIPI = /tourist_attraction|histor|landmark|monument|memorial|castle|palace|fort|ruins|archaeolog|cultural|church|mosque|synagogue|temple|cathedral|basilica|shrine|place_of_worship|tomb|mausoleum/;

/**
 * KK1: yerin kategori görünümü. İl listesinde yerin kendi kategorisi; il listesi olmayan yerde (Google önerileri, `kategori`
 * null) birincil tipten il kategorisi tahmini (`kategoriTahmini`, BO'daki tahminle aynı). Boş ya da tanınmayan tip Tarih değil
 * "Diğer" (Lacivert + konum ikonu).
 */
export function kategoriGorunumu(kategori: string | null | undefined, primaryType?: string | null): V37Gorunum {
  const k = ilKategorisi(kategori, primaryType);
  return k ? IL_GORUNUMU[k] : YEDEK_GORUNUM;
}

/**
 * #1065 KK5: yerin il kategorisi (sekmesi) — pinin rengi ve glifiyle aynı kural (`kategoriGorunumu`): il listesindeki kategori,
 * yoksa birincil tipten tahmin. Boş ya da tanınmayan tip ("Diğer") hiçbir kategori sekmesine girmez: null.
 */
export function ilKategorisi(kategori: string | null | undefined, primaryType?: string | null): IlKategori | null {
  if (kategori && IL_KATEGORI.has(kategori)) return kategori as IlKategori;
  const tip = (primaryType ?? '').toLowerCase();
  if (!tip) return null;
  const k = kategoriTahmini(tip, null);
  if (k === 'tarih' && !TARIH_TIPI.test(tip)) return null;
  return k;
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
