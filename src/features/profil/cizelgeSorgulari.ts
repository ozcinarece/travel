// #869 KK7: Profil › Geziler zaman çizelgesinin okumaları. Google'a istek yok:
// - Durak adı önce bizim içeriğimizden (`icerik_mekan_bilgileri`, DB), sonra oturumda başka ekranın zaten aldığı places-light
//   önbelleğinden (istek atmadan); ikisinde de yoksa çağıran kategori adını yazar (Gezi sayfasıyla aynı kural, #181 KK13).
//   Çevrimdışıyken yalnız bizim içeriğimiz.
// - Sohbet fotoğrafları kendi kovamızdan (`sohbet`), tek istekte imzalı adres (1 saat); kova yalnız üyeye imzalar.
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useIcerikMekanDb } from '@/features/icerik/mekanBilgileri';
import { hafifOnbellek } from '@/features/yerler/api';
import { supabase } from '@/lib/supabase';

/** place_id → ad (bilinmiyorsa null). `etkin` false iken istek yok (sekme açık değil). */
export function useDurakAdlari(placeIds: string[], etkin: boolean, cevrimdisi: boolean): (placeId: string) => string | null {
  const db = useIcerikMekanDb(etkin ? placeIds : []);
  return (placeId) => db.data?.get(placeId)?.ad ?? (cevrimdisi ? null : (hafifOnbellek.oku(placeId)?.ad ?? null));
}

/** Kova yolu → imzalı adres (gelmediyse ya da imzalanamadıysa null). Yollar tek istekte imzalanır. */
export function useSohbetFotoAdresleri(yollar: string[], etkin: boolean): (yol: string) => string | null {
  const sirali = useMemo(() => [...new Set(yollar)].sort(), [yollar]);
  const q = useQuery({
    queryKey: ['sohbet-fotolar', sirali],
    enabled: etkin && sirali.length > 0,
    staleTime: 50 * 60 * 1000,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from('sohbet').createSignedUrls(sirali, 60 * 60);
      if (error) throw error;
      return new Map((data ?? []).filter((x) => x.path && x.signedUrl && !x.error).map((x) => [x.path as string, x.signedUrl]));
    },
  });
  return (yol) => q.data?.get(yol) ?? null;
}
