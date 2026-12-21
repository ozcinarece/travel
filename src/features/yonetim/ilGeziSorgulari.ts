// #1574 B5: BO › İl çalışma alanı › Geziler — Supabase okuma. Hazır gezileri yazmak bugünkü gezi editörünün işi (#107,
// `geziSorgulari.geziOlustur`); burada yeniden yazılmaz.
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { GEZI_LISTESI, hataVer } from './geziSorgulari';
import type { IlGeziOzeti, IlGezisi } from './ilGeziler';

/** `GEZI_LISTESI` önekiyle: gezi editöründeki yazmalar (yeni gezi, yayın, başlık) bu listeyi de tazeler. */
export const ilGezileriAnahtari = (sehirId: string | undefined) => [...GEZI_LISTESI, 'il', sehirId] as const;
/** Bu da `GEZI_LISTESI` önekiyle: gezi editöründe durak eklenince boşluk kutusu tazelenir. */
export const ilGeziOzetiAnahtari = (slug: string | undefined) => [...GEZI_LISTESI, 'il-ozet', slug] as const;

/** İlin hazır gezileri, taslaklar dahil. */
export function useIlGezileri(sehirId: string | undefined) {
  return useQuery({
    queryKey: ilGezileriAnahtari(sehirId),
    enabled: !!sehirId,
    queryFn: async () =>
      (await hataVer(
        supabase.from('geziler').select('id, baslik, gun_sayisi, mekan_sayisi, yayin, kapak_url, ozet, updated_at').eq('sehir_id', sehirId!),
      )) as IlGezisi[],
  });
}

/** Kullanıcı seyahatlerinin toplu özeti (yalnız admin; DB fonksiyonu kimin seyahati olduğunu döndürmez). */
export function useIlGeziOzeti(slug: string | undefined) {
  return useQuery({
    queryKey: ilGeziOzetiAnahtari(slug),
    enabled: !!slug,
    queryFn: async () => (await hataVer(supabase.rpc('il_gezi_ozeti', { p_il_slug: slug! }))) as IlGeziOzeti,
  });
}
