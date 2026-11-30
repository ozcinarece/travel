// #157 genel bakış — `yonetim_genel` (admin; 10 dk önbellek). Olay yoksa parça `olay_var: false` (panel "veri bekleniyor").
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import type { Donem, Genel, OlcumHunisi, PaylasimHunisi } from './genelBakis';

const ON_DAKIKA = 10 * 60 * 1000;

export function useGenelBakis(donem: Donem) {
  return useQuery({
    queryKey: ['yonetim', 'genel', donem],
    staleTime: ON_DAKIKA,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('yonetim_genel', { p_gun: donem });
      if (error) throw error;
      return data as Genel;
    },
  });
}

/** #518 paylaşım hunisi — `yonetim_paylasim_hunisi` (admin; genel bakışla aynı 10 dk önbellek). */
export function usePaylasimHunisi(donem: Donem) {
  return useQuery({
    queryKey: ['yonetim', 'paylasimHunisi', donem],
    staleTime: ON_DAKIKA,
    // Dönem değişirken satır kaybolup sayfa kaymasın; yeni dönem gelene dek öncekisi kalır.
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('yonetim_paylasim_hunisi', { p_gun: donem });
      if (error) throw error;
      return data as PaylasimHunisi;
    },
  });
}

/** #795 ölçüm satırları — `yonetim_olcum_hunisi` (admin; aynı 10 dk önbellek, dönem değişirken öncekisi kalır). */
export function useOlcumHunisi(donem: Donem) {
  return useQuery({
    queryKey: ['yonetim', 'olcumHunisi', donem],
    staleTime: ON_DAKIKA,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('yonetim_olcum_hunisi', { p_gun: donem });
      if (error) throw error;
      return data as OlcumHunisi;
    },
  });
}
