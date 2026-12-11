// PRD 3.5 Günlere dağıt: days + stops sorgu ve mutasyonları. Yazmalar satır bazlı, son yazan kazanır (§5.5).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';

import { useOturum } from '@/lib/oturum';
import { supabase } from '@/lib/supabase';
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
 * süre mekanın §6 varsayılanı. Sıra: günün sonuna; `ekleIndeksi` verilirse (T7 · #1322 en ucuz ekleme, `gunEklemeIndeksi`) o noktaya.
 */
export function useDuragaAta(seyahatId: string) {
  const qc = useQueryClient();
  /** #1322: gün kimliği → bu oturumda verilen sıra anahtarları. */
  const verilen = useRef(new Map<string, Set<string>>());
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
      /** #621 KK2: sona eklerken anahtar bundan da sonra gelir (eldeki durak listesi eski kalmış olabilir; başka kancanın verdiği). */
      sonrasi?: string;
    }) => {
      const sirali = [...gunDuraklari].sort((a, b) => (a.order_key < b.order_key ? -1 : 1));
      // #1322: bu kancanın o güne verdiği anahtarlar da hesaba girer — eldeki durak listesi eskiyse (art arda ekleme) aynı anahtar
      // iki durağa verilmez. Araya eklemede yeni anahtar soldaki komşuyla, aradaki verilmiş en küçük anahtar arasına girer.
      const gunVerilen = verilen.current.get(gunId) ?? new Set<string>();
      if (sonrasi) gunVerilen.add(sonrasi);
      let order_key: string;
      if (ekleIndeksi === undefined) {
        order_key = sonAnahtar([...sirali.map((d) => d.order_key), ...gunVerilen]);
      } else {
        const sol = sirali[ekleIndeksi - 1]?.order_key;
        let sag = sirali[ekleIndeksi]?.order_key;
        for (const k of gunVerilen) if ((sol === undefined || k > sol) && (sag === undefined || k < sag)) sag = k;
        order_key = arasindaAnahtar(sol, sag);
      }
      gunVerilen.add(order_key);
      verilen.current.set(gunId, gunVerilen);
      if (mevcut) {
        // Gün değişince varış/tamamlanma sıfırlanır (#43). #629 KK5: atlanmış durak başka güne taşınınca orada atlanmış görünmez.
        const gunDegisti = mevcut.day_id !== gunId;
        const { error } = await supabase
          .from('stops')
          .update({ day_id: gunId, order_key, arrived_at: null, arrived_by: null, completed_at: null, completed_by: null, auto_completed: false, ...(gunDegisti ? { skipped: false } : {}) })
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
 * 3.5 KK7: gün ekle — index = son + 1; tarihli seyahatte tarih sırayı izler; yeni gün son günün bitiş otelinden başlar ve oraya
 * döner (#56). #1005 KK5: sunucuda tek işlem (`gun_ekle`): bitiş yeni günün tarihine uzar (yalnız ileri). #905 KK4: eklenen
 * günün kimliği, numarası ve eklemeden önceki bitiş döner ("3. gün eklendi · Geri al").
 */
export function useGunEkle(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<EklenenGun> => {
      const { data, error } = await supabase.rpc('gun_ekle', { p_seyahat: seyahatId });
      if (error) throw error;
      return data as EklenenGun;
    },
    onSettled: () => gunDegistiYenile(qc, seyahatId),
  });
}

/** `bitis`: eklemeden önceki bitiş tarihi (Geri al onu geri koyar). */
export type EklenenGun = { id: string; index: number; bitis: string | null };

/**
 * #905 · #1005 KK3: gün kaldırma, ekleme ve geri alma sonrası günler, duraklar (Listem), seyahatin bitişi, harcama bağları,
 * geçmiş ve Gezilerim (kartın bitiş tarihi) yenilenir.
 */
export function gunDegistiYenile(qc: ReturnType<typeof useQueryClient>, seyahatId: string) {
  for (const k of ['gunler', 'duraklar', 'seyahat', 'harcamalar', 'degisiklikler']) qc.invalidateQueries({ queryKey: [k, seyahatId] });
  qc.invalidateQueries({ queryKey: ['seyahatler'] });
}

/**
 * #905 KK4 · #1005 KK5: eklenen günün Geri al'ı (`gun_eklemeyi_geri_al`): gün kaldırılır, bitiş eklemeden önceki değere döner
 * (arada biri bitişi değiştirmediyse; gün sayısı tarih aralığından az olan eski gezide bitiş öne çekilmez).
 */
export function useGunEklemeyiGeriAl(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (gun: EklenenGun) => {
      const { error } = await supabase.rpc('gun_eklemeyi_geri_al', { p_gun: gun.id, p_bitis: gun.bitis });
      if (error) throw error;
    },
    onSettled: () => gunDegistiYenile(qc, seyahatId),
  });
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
 * varış / tamamlanma sıfırlanır (#43, `useDuragaAta` ile aynı); atlanma bilgisi de (#1364 KK1).
 */
export function useDuraklariTasi(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ duraklar, hedefGunId, hedefDuraklar }: { duraklar: Durak[]; hedefGunId: string; hedefDuraklar: Durak[] }) => {
      const anahtarlar = hedefDuraklar.map((d) => d.order_key);
      for (const d of [...duraklar].sort((a, b) => (a.order_key < b.order_key ? -1 : 1))) {
        const order_key = sonAnahtar(anahtarlar);
        anahtarlar.push(order_key);
        // #1364 KK1: tek durak taşımadaki (#629 KK5) kural — başka güne giden durak orada atlanmış görünmez; aynı günde dokunulmaz.
        const gunDegisti = d.day_id !== hedefGunId;
        const { error } = await supabase
          .from('stops')
          .update({ day_id: hedefGunId, order_key, arrived_at: null, arrived_by: null, completed_at: null, completed_by: null, auto_completed: false, ...(gunDegisti ? { skipped: false } : {}) })
          .eq('id', d.id);
        if (error) throw error;
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['duraklar', seyahatId] }),
  });
}
