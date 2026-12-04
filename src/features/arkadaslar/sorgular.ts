// #407 Arkadaşlar sekmesi (kanvas `Ana_v6_Arkadaslar`): kişi satırı (birlikte gezdiklerin), açık paylaşımların akışı ve ♥.
// Okuma yalnız sunucudaki `security definer` fonksiyonlarla (KK3); token akışta yok, kart alıcı ekranını kimlikle açar.
// Google'a istek yok.
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { KisiKipi } from '@/features/paylasim/baslik';
import { supabase } from '@/lib/supabase';

export type Arkadas = {
  user_id: string;
  ad: string;
  foto: string | null;
  /** Hesabı misafir (anonim) mi. Arkadaşlar sekmesi göstermeye devam eder; #574 "Kimlerle?" süzer (davet alamaz). */
  misafir: boolean;
};

export type ArkadasPaylasimi = {
  id: string;
  paylasan: string;
  paylasan_ad: string | null;
  /** Paylaşanın profil fotoğrafı (kişi satırındakiyle aynı yüz). */
  foto: string | null;
  sehir: string;
  ad: string | null;
  olusturuldu: string;
  gun_sayisi: number;
  durak_sayisi: number;
  kisi_sayisi: number;
  kisi_kip: KisiKipi;
  begendim: boolean;
  /**
   * #710: kaynak seyahatin IANA saat dilimi (`trips.tz`); arkadaş rotası çekmecesinde "bugün" bununla hesaplanır.
   * Migration'dan önceki sunucuda alan gelmez; o zaman varsayılan dilim (İstanbul) kullanılır.
   */
  tz?: string | null;
  /**
   * #895 KK1 (20270123100000): adla eşleşme yoksa kapak yedeği — kaynak seyahatin merkezine 25 km içindeki kapaklı şehrin
   * kimliği. Koordinat dönmez; eski sunucuda alan yok.
   */
  kapak_sehir?: string | null;
};

const KISILER = ['arkadaslarim'] as const;
const AKIS = ['arkadas_paylasimlari'] as const;
/** #533 incelemesi 4: sekmeye dönünce tazelenir, ama bir dakikadan taze veri için RPC gitmez. */
const TAZE_MS = 60_000;

export function useArkadaslarim(etkin = true) {
  return useQuery({
    queryKey: KISILER,
    enabled: etkin,
    staleTime: TAZE_MS,
    queryFn: async (): Promise<Arkadas[]> => {
      const { data, error } = await supabase.rpc('arkadaslarim');
      if (error) throw error;
      return (data as Arkadas[] | null) ?? [];
    },
  });
}

export function useArkadasPaylasimlari(etkin = true) {
  return useQuery({
    queryKey: AKIS,
    enabled: etkin,
    staleTime: TAZE_MS,
    queryFn: async (): Promise<ArkadasPaylasimi[]> => {
      const { data, error } = await supabase.rpc('arkadas_paylasimlari');
      if (error) throw error;
      return (data as ArkadasPaylasimi[] | null) ?? [];
    },
  });
}

/** Sekme odağa gelince bayatlamış (> 1 dk) kişi ve akış sorgularını yeniden çeker. */
export function useOdaktaTazele() {
  const qc = useQueryClient();
  useFocusEffect(
    useCallback(() => {
      void qc.refetchQueries({ queryKey: KISILER, stale: true, type: 'active' });
      void qc.refetchQueries({ queryKey: AKIS, stale: true, type: 'active' });
    }, [qc]),
  );
}

/** KK3b: ♥ kişi başına bir kez; ikinci dokunuş geri alır. Önbellek hemen güncellenir, hata olursa geri döner (uyarıyı ekran gösterir). */
export function useBegeni() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, begen }: { id: string; begen: boolean }) => {
      const { error } = begen
        ? await supabase.from('paylasim_begeni').insert({ paylasim_id: id })
        : await supabase.from('paylasim_begeni').delete().eq('paylasim_id', id);
      // 23505: zaten beğenilmiş (başka cihazdan) — sonuç aynı.
      if (error && error.code !== '23505') throw error;
    },
    onMutate: async ({ id, begen }) => {
      await qc.cancelQueries({ queryKey: AKIS });
      const onceki = qc.getQueryData<ArkadasPaylasimi[]>(AKIS);
      qc.setQueryData<ArkadasPaylasimi[]>(AKIS, (liste) =>
        liste?.map((p) => (p.id === id ? { ...p, begendim: begen } : p)),
      );
      return { onceki };
    },
    onError: (_e, _d, baglam) => {
      if (baglam?.onceki) qc.setQueryData(AKIS, baglam.onceki);
    },
  });
}
