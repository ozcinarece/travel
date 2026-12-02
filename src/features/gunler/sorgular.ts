// PRD 3.5 Günlere dağıt: days + stops sorgu ve mutasyonları. Yazmalar satır bazlı, son yazan kazanır (§5.5).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { yeniGunUclari } from '@/features/konaklama/plan';
import { useOturum } from '@/lib/oturum';
import { supabase } from '@/lib/supabase';
import { tarihEkle } from '@/lib/takvim';
import type { Durak, Gun, Mekan } from '@/lib/tipler';
import { arasindaAnahtar, sonAnahtar } from '@/schedule/sira';

export function useGunler(seyahatId: string | undefined) {
  const { session } = useOturum();
  return useQuery({
    queryKey: ['gunler', seyahatId],
    enabled: !!session && !!seyahatId,
    queryFn: async () => {
      const { data, error } = await supabase.from('days').select('*').eq('trip_id', seyahatId!).order('index');
      if (error) throw error;
      return data as Gun[];
    },
  });
}

export function useDuraklar(seyahatId: string | undefined) {
  const { session } = useOturum();
  return useQuery({
    queryKey: ['duraklar', seyahatId],
    enabled: !!session && !!seyahatId,
    queryFn: async () => {
      const { data, error } = await supabase.from('stops').select('*').eq('trip_id', seyahatId!).order('order_key');
      if (error) throw error;
      return data as Durak[];
    },
  });
}

/**
 * 3.5 KK2: mekanı güne atar. Zaten başka güne atanmışsa günü değiştirir (place_ref tekil);
 * süre mekanın §6 varsayılanı. Sıra: günün sonuna; `ekleIndeksi` verilirse (T7, elle sıralanmış gün) o noktaya.
 */
export function useDuragaAta(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      mekan,
      gunId,
      mevcut,
      gunDuraklari,
      ekleIndeksi,
      sonrasi,
    }: {
      mekan: Mekan;
      gunId: string;
      mevcut: Durak | undefined;
      gunDuraklari: Durak[];
      ekleIndeksi?: number;
      /** #621 KK2: sona eklerken anahtar bundan da sonra gelir (eldeki durak listesi eski kalmış olabilir). */
      sonrasi?: string;
    }) => {
      const sirali = [...gunDuraklari].sort((a, b) => (a.order_key < b.order_key ? -1 : 1));
      const order_key =
        ekleIndeksi === undefined
          ? sonAnahtar([...sirali.map((d) => d.order_key), ...(sonrasi ? [sonrasi] : [])])
          : arasindaAnahtar(sirali[ekleIndeksi - 1]?.order_key, sirali[ekleIndeksi]?.order_key);
      if (mevcut) {
        // Gün değişince varış/tamamlanma sıfırlanır (#43).
        const { error } = await supabase
          .from('stops')
          .update({ day_id: gunId, order_key, arrived_at: null, arrived_by: null, completed_at: null, completed_by: null, auto_completed: false })
          .eq('id', mevcut.id);
        if (error) throw error;
        return { order_key };
      }
      const { error } = await supabase.from('stops').insert({
        trip_id: seyahatId,
        day_id: gunId,
        place_ref: mekan.id,
        order_key,
        minutes: mekan.default_minutes,
      });
      if (error) throw error;
      // #579 inceleme 1: Geri al yalnız bu durağı (gün + mekan + sıra anahtarı) silebilsin.
      return { order_key };
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['duraklar', seyahatId] }),
  });
}

/** 3.5 KK2: aynı pine tekrar dokununca atama kalkar ("?"). */
export function useDurakKaldir(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (durakId: string) => {
      const { error } = await supabase.from('stops').delete().eq('id', durakId);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['duraklar', seyahatId] }),
  });
}

/**
 * 3.5 KK7: gün ekle — index = son + 1; tarihli seyahatte tarih sırayı izler. #905 KK4: eklenen günün kimliği ve numarası döner
 * ("3. gün eklendi · Geri al").
 */
export function useGunEkle(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ gunler, startDate }: { gunler: Gun[]; startDate: string | null }): Promise<EklenenGun> => {
      const index = (gunler[gunler.length - 1]?.index ?? 0) + 1;
      const { data, error } = await supabase
        .from('days')
        .insert({
          trip_id: seyahatId,
          index,
          date: startDate ? tarihEkle(startDate, index - 1) : null,
          // #56: yeni gün son günün bitiş otelinden başlar ve oraya döner.
          ...yeniGunUclari(gunler),
        })
        .select('id, index')
        .single();
      if (error) throw error;
      return data as EklenenGun;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['gunler', seyahatId] }),
  });
}

export type EklenenGun = { id: string; index: number };

/** #905: gün kaldırma / geri alma sonrası günler, duraklar (Listem), seyahatin bitişi, harcama bağları ve geçmiş yenilenir. */
function gunDegistiYenile(qc: ReturnType<typeof useQueryClient>, seyahatId: string) {
  for (const k of ['gunler', 'duraklar', 'seyahat', 'harcamalar', 'degisiklikler']) qc.invalidateQueries({ queryKey: [k, seyahatId] });
}

/**
 * #905 KK2 (3.5 KK7'nin yerine): gün sunucuda tek işlemde kaldırılır (`gunu_kaldir`): durakları Listem'e döner, sonraki günler
 * bir öne kayar (numara ve tarih), bitiş bir gün geri. Değişiklik geçmişinde tek kayıt; kaydın kimliği döner (Geri al için).
 */
export function useGunuKaldir(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (gunId: string) => {
      const { data, error } = await supabase.rpc('gunu_kaldir', { p_gun: gunId });
      if (error) throw error;
      return data as number;
    },
    onSettled: () => gunDegistiYenile(qc, seyahatId),
  });
}

/** #905 KK3: kaldırılan gün, tarihi ve durakları eski yerine (`gun_kaldirmayi_geri_al`; bir kez). */
export function useGunKaldirmayiGeriAl(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (kayit: number) => {
      const { error } = await supabase.rpc('gun_kaldirmayi_geri_al', { p_kayit: kayit });
      if (error) throw error;
    },
    onSettled: () => gunDegistiYenile(qc, seyahatId),
  });
}

/**
 * #905 KK1: gün menüsünün "Durakları başka güne taşı"sı — günün durakları aynı sırayla hedef günün sonuna. Gün değişince
 * varış / tamamlanma sıfırlanır (#43, `useDuragaAta` ile aynı).
 */
export function useDuraklariTasi(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ duraklar, hedefGunId, hedefDuraklar }: { duraklar: Durak[]; hedefGunId: string; hedefDuraklar: Durak[] }) => {
      const anahtarlar = hedefDuraklar.map((d) => d.order_key);
      for (const d of [...duraklar].sort((a, b) => (a.order_key < b.order_key ? -1 : 1))) {
        const order_key = sonAnahtar(anahtarlar);
        anahtarlar.push(order_key);
        const { error } = await supabase
          .from('stops')
          .update({ day_id: hedefGunId, order_key, arrived_at: null, arrived_by: null, completed_at: null, completed_by: null, auto_completed: false })
          .eq('id', d.id);
        if (error) throw error;
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['duraklar', seyahatId] }),
  });
}
