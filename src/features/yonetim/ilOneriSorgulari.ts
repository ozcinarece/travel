// #401 KK4: BO › İl önerileri — Supabase okuma/yazma. RLS: yalnız admin taslağı okur ve yazar (il_oneriler, il_listeleri).
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { hataVer } from './geziSorgulari';
import { MERKEZ_KM, type IlKategori, type IlListesi, type IlOneri, type MerkezSatiri } from './ilOneri';

export const IL_LISTELERI = ['yonetim', 'il-listeleri'] as const;
export const ilOnerileriAnahtari = (slug: string | undefined) => ['yonetim', 'il-oneriler', slug] as const;

const ALANLAR = 'id, il_slug, sira, ad, kategori, amaclar, ilce, merkeze_km, neden, place_id, osm, gorunur';

export function useIlListeleri() {
  return useQuery({
    queryKey: IL_LISTELERI,
    queryFn: async () => (await hataVer(supabase.from('il_listeleri').select('il_slug, il, yayinda, yayinlandi_at, degistiren, degisti_at').order('il'))) as IlListesi[],
  });
}

export function useIlOnerileri(slug: string | undefined) {
  return useQuery({
    queryKey: ilOnerileriAnahtari(slug),
    enabled: !!slug,
    queryFn: async () => (await hataVer(supabase.from('il_oneriler').select(ALANLAR).eq('il_slug', slug!).order('sira'))) as IlOneri[],
  });
}

/** `IL_LISTELERI` önekiyle: BO yazmalarından sonra `invalidateQueries({ queryKey: IL_LISTELERI })` bunu da tazeler. */
export const IL_MERKEZ_SATIRLARI = [...IL_LISTELERI, 'merkez'] as const;

/**
 * #966 KK4: il seçicideki "ince" uyarısı için her ilin il merkezi bölgesindeki satırları (il_slug → satırlar). Sayım istemcide
 * (`merkezUyarisi`); burada yalnız mevcut `il_oneriler` satırlarının sayım alanları okunur (RLS: admin bütün satırları okur).
 * Gömülü satırlar merkeze ≤ 15 km ve görünür olanlarla süzülür; il başına tek üst satır (81 il, sayfa sınırının altında).
 */
export function useIlMerkezSatirlari() {
  return useQuery({
    queryKey: IL_MERKEZ_SATIRLARI,
    queryFn: async () => {
      const satirlar = (await hataVer(
        supabase
          .from('il_listeleri')
          .select('il_slug, il_oneriler(merkeze_km, osm, place_id, gorunur)')
          .lte('il_oneriler.merkeze_km', MERKEZ_KM)
          .eq('il_oneriler.gorunur', true),
      )) as { il_slug: string; il_oneriler: MerkezSatiri[] }[];
      return new Map(satirlar.map((s) => [s.il_slug, s.il_oneriler] as const));
    },
  });
}

export type IlOneriAlanlari = Partial<Pick<IlOneri, 'ad' | 'kategori' | 'amaclar' | 'neden' | 'gorunur'>>;

export async function ilOneriGuncelle(id: string, alanlar: IlOneriAlanlari): Promise<void> {
  await hataVer(supabase.from('il_oneriler').update(alanlar).eq('id', id));
}

/** Sürükleme ve silme sonrası: bütün ilin yeni id sırası tek çağrıda 1..n olur. */
export async function ilOneriSirala(slug: string, idler: string[]): Promise<void> {
  await hataVer(supabase.rpc('il_oneri_sirala', { p_il: slug, p_idler: idler }));
}

export async function ilOneriSil(slug: string, id: string, kalanSira: string[]): Promise<void> {
  await hataVer(supabase.from('il_oneriler').delete().eq('id', id));
  await ilOneriSirala(slug, kalanSira);
}

/**
 * "+ Yer ekle": arama önerisinden yalnız `place_id` ve `primary_type` yazılır (Place Details isteği yok). PRD §7: Google'ın
 * adı saklanmaz; `ad` Ece'nin BO'da kendi yazdığı içerik metnidir. Konum boş yazılır.
 * #1535: `konum_kaynagi` gönderilmez; veritabanı satırı `google_30g` işaretler, konumu `places-yenile` getirir.
 * #1526: `merkeze_km` (Merkez n/15 sayımı) konum yazıldığında veritabanında dolar (tetikleyici `il_oneri_merkeze_km`).
 */
export async function ilOneriEkle(slug: string, yer: { place_id: string; ad: string; tip: string | null }, kategori: IlKategori, sira: number): Promise<void> {
  await hataVer(
    supabase.from('il_oneriler').insert({ il_slug: slug, sira, ad: yer.ad.slice(0, 120), kategori, place_id: yer.place_id, primary_type: yer.tip }),
  );
}

export const YAYINLANABILIR_ILLER = ['yonetim', 'il-listeleri', 'yayinlanabilir'] as const;

/**
 * #757 KK1: taslakta olup en az 1 görünür yeri olan illerin slug'ları. Gömülü `il_oneriler!inner` süzgeci görünür yeri olmayan
 * ili düşürür; il başına tek satır gelsin diye gömülü kayıt 1 ile sınırlı (81 il, sayfa sınırının altında).
 */
export function useYayinlanabilirIller() {
  return useQuery({
    queryKey: YAYINLANABILIR_ILLER,
    queryFn: async () => {
      const satirlar = (await hataVer(
        supabase
          .from('il_listeleri')
          .select('il_slug, il_oneriler!inner(id)')
          .eq('yayinda', false)
          .eq('il_oneriler.gorunur', true)
          .limit(1, { referencedTable: 'il_oneriler' }),
      )) as { il_slug: string }[];
      return satirlar.map((s) => s.il_slug);
    },
  });
}

/**
 * #757 KK2: verilen taslak illerin hepsi tek güncellemeyle yayına girer; yayın tarihi ve `degistiren = 'yonetim'` yazılır.
 * Yetki `il_listeleri_admin` RLS'inde: admin olmayanın güncellemesi hiçbir satıra dokunmaz. Dönen sayı gerçekten yayınlanan il.
 */
export async function ilListeleriniYayinla(sluglar: string[]): Promise<number> {
  if (!sluglar.length) return 0;
  const simdi = new Date().toISOString();
  const satirlar = (await hataVer(
    supabase
      .from('il_listeleri')
      .update({ yayinda: true, yayinlandi_at: simdi, degistiren: 'yonetim', degisti_at: simdi })
      .in('il_slug', sluglar)
      .eq('yayinda', false)
      .select('il_slug'),
  )) as { il_slug: string }[];
  return satirlar.length;
}

export async function ilListesiYayinla(slug: string): Promise<void> {
  await hataVer(supabase.from('il_listeleri').update({ yayinda: true, yayinlandi_at: new Date().toISOString() }).eq('il_slug', slug));
}
