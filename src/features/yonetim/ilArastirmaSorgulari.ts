// #1574 B3a: BO › İl çalışma alanı › Araştırma — Supabase okuma/yazma. BO yalnız `il_arastirma_iste` ile istek yazar (tabloyu
// yalnız admin okur; doğrudan yazma yok). Sekme istek açıkken dakikada bir yeniden okur (ilerleme).
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { hataVer } from './geziSorgulari';
import type { ArastirmaIstegi, ArastirmaOdagi } from './ilArastirma';

export const IL_ARASTIRMA = ['yonetim', 'il-arastirma'] as const;
export const ilArastirmaAnahtari = (il: string | undefined) => [...IL_ARASTIRMA, il] as const;
const ALANLAR = 'id, durum, adim, adim_sayac, adim_toplam, aday_sayisi, odak, odak_notu, istendi_at, baslandi_at, bitti_at, hata';

/** İlin son araştırma isteği (yoksa null). */
export function useIlArastirma(il: string | undefined) {
  return useQuery({
    queryKey: ilArastirmaAnahtari(il),
    enabled: !!il,
    queryFn: async (): Promise<ArastirmaIstegi | null> =>
      (await hataVer(
        supabase.from('il_arastirma_istekleri').select(ALANLAR).eq('il_slug', il!).order('istendi_at', { ascending: false }).limit(1).maybeSingle(),
      )) as ArastirmaIstegi | null,
    refetchInterval: (q) => (q.state.data?.durum === 'istendi' || q.state.data?.durum === 'calisiyor' ? 60_000 : false),
  });
}

/** İstek açar (ya da ilin açık / son 24 saatteki isteğini döndürür). */
export async function ilArastirmaIste(il: string, odak: ArastirmaOdagi[], not: string | null): Promise<ArastirmaIstegi> {
  return (await hataVer(supabase.rpc('il_arastirma_iste', { p_il: il, p_odak: odak, p_not: not }))) as ArastirmaIstegi;
}
