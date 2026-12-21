// #1574 B2a: BO › İl çalışma alanı › Yerler — Supabase okuma/yazma. RLS: `il_oneriler` taslağını ve gizli satırlarını yalnız
// admin okur ve yazar (#401). Fotoğraf adayları ve onay mantığı #1318/#1331'den (`yerFotoSorgulari`), yeniden yazılmaz.
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { hataVer } from './geziSorgulari';
import { ilSatiri, type IlYeri, type YerDurumu } from './ilCalisma';
import { IL_LISTELERI } from './ilOneriSorgulari';

/** `IL_LISTELERI` önekiyle: il önerileri sayfasının yazmaları da bunu tazeler (iki sayfa birleşene kadar ikisi de durur). */
export const ilYerleriAnahtari = (slug: string | undefined) => [...IL_LISTELERI, 'il-calisma', 'yerler', slug] as const;

// PRD §7: Google'dan yalnız place_id ve primary_type; ad Ece'nin (ya da Rehber'in) yazdığı içerik metni.
const ALANLAR =
  'id, il_slug, sira, ad, kategori, amaclar, ilce, merkeze_km, neden, place_id, osm, gorunur, durum, foto_url, foto_atif, konum_dogrulanamadi';

/** İlin BÜTÜN yerleri (öneri, aday, yeni, elendi), listedeki sırayla. */
export function useIlYerleri(slug: string | undefined) {
  return useQuery({
    queryKey: ilYerleriAnahtari(slug),
    enabled: !!slug,
    queryFn: async () => (await hataVer(supabase.from('il_oneriler').select(ALANLAR).eq('il_slug', slug!).order('sira'))) as IlYeri[],
  });
}

/** Durum düğmeleri (Öneri · Aday bırak · Ele): yalnız `yer_durumu` yazılır; `gorunur` tetikleyiciyle türer (#1578). */
export async function yerDurumuYaz(id: string, durum: YerDurumu): Promise<void> {
  await hataVer(supabase.from('il_oneriler').update({ yer_durumu: durum }).eq('id', id));
}

/** İl listesi (`/yonetim/il-calisma`): il başına satır, yerlerin yalnız durumu gömülü (il başına tek üst satır, 81 il). */
export function useIlCalismaListesi() {
  return useQuery({
    queryKey: [...IL_LISTELERI, 'il-calisma', 'liste'] as const,
    queryFn: async () => {
      const satirlar = (await hataVer(supabase.from('il_listeleri').select('il_slug, il, yayinda, il_oneriler(durum)').order('il'))) as unknown as Parameters<
        typeof ilSatiri
      >[0][];
      return satirlar.map(ilSatiri);
    },
  });
}
