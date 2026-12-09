// #56: seyahatin otelleri (stays) ve günlerin başlangıç/bitiş oteli yazımı.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useHafifYerler } from '@/features/yerler/api';
import { useOturum } from '@/lib/oturum';
import { supabase } from '@/lib/supabase';
import type { Gun, OtelSecimi } from '@/lib/tipler';

import {
  adiEksikKimlikler,
  adlarlaKonaklamalar,
  KONAKLAMA_ALANLARI,
  otelPlani,
  satirdanKonaklama,
  takmaAdDegeri,
  ucNoktalari,
  yeniKonaklamaSatiri,
  type GunUcNoktalari,
  type Konaklama,
  type OtelKapsami,
} from './plan';

/**
 * Seyahatin otelleri. #248 KK1: `place_id`'li otelin adı DB'de tutulmaz; ekranda places-light (Pro maske, puansız; istemcide
 * 24 sa önbellek) ile canlı doldurulur. Ad gelene kadar `label` null kalır, ekranlar mevcut yedek metni gösterir (KK3).
 * #584: takma adı olan otel takma adıyla görünür, canlı ad istenmez.
 */
export function useKonaklamalar(seyahatId: string | undefined) {
  const sorgu = useKonaklamaSatirlari(seyahatId);
  const eksik = useMemo(() => adiEksikKimlikler(sorgu.data ?? []), [sorgu.data]);
  const canli = useHafifYerler(eksik, { puan: false });
  const data = useMemo(() => (sorgu.data ? adlarlaKonaklamalar(sorgu.data, (id) => canli.data?.[id]?.ad) : undefined), [sorgu.data, canli.data]);
  return { ...sorgu, data };
}

/** Yalnız satırlar (ad doldurulmaz, places-light çağrılmaz): ana ekrandaki şerit "otel var mı" diye bakar (#276 2b). */
export function useKonaklamaSatirlari(seyahatId: string | undefined, etkin = true) {
  const { session } = useOturum();
  return useQuery({
    queryKey: ['konaklamalar', seyahatId],
    enabled: etkin && !!session && !!seyahatId,
    queryFn: async () => {
      const { data, error } = await supabase.from('stays').select(KONAKLAMA_ALANLARI).eq('trip_id', seyahatId!).order('created_at');
      if (error) throw error;
      return (data as Konaklama[]).map(satirdanKonaklama);
    },
  });
}

/**
 * #584 KK2: otelin takma adı (kullanıcı verisi; boş metin = takma ad yok, görünen ad yine canlı Google adı). Yetki
 * `stays_update` (seyahatin üyesi).
 */
export function useOtelTakmaAdi(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (g: { stayId: string; takmaAd: string }) => {
      const { error } = await supabase.from('stays').update({ takma_ad: takmaAdDegeri(g.takmaAd) }).eq('id', g.stayId).eq('trip_id', seyahatId);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['konaklamalar', seyahatId] }),
  });
}

/** Seçim → stays.id: daha önce kullanılan otel (aynı place_id ya da aynı konum) yeniden kullanılır, yoksa eklenir. */
async function konaklamaKimligi(seyahatId: string, secim: OtelSecimi | { stayId: string }, mevcut: Konaklama[]): Promise<string> {
  if ('stayId' in secim) return secim.stayId;
  const ayni = mevcut.find((k) => (secim.place_id && k.place_id === secim.place_id) || (k.lat === secim.lat && k.lng === secim.lng));
  if (ayni) return ayni.id;
  const { data, error } = await supabase
    .from('stays')
    .insert(yeniKonaklamaSatiri(seyahatId, secim))
    .select('id')
    .single();
  if (error) throw error;
  return data.id as string;
}

export type OtelSecimiVeyaKayitli = OtelSecimi | { stayId: string } | null;

/**
 * #56 alt sayfa "Kaydet": günün oteli (ve taşınmada bitiş oteli) — kapsam "yalnız bu gün" / "bu gün ve sonrası".
 * Günler otelPlani ile hesaplanır, yalnız değişenler yazılır.
 */
export function useGunOteliKaydet(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (g: { gunler: Gun[]; konaklamalar: Konaklama[]; gunId: string; kapsam: OtelKapsami; otel: OtelSecimiVeyaKayitli; bitis?: OtelSecimiVeyaKayitli }) => {
      const otelId = g.otel ? await konaklamaKimligi(seyahatId, g.otel, g.konaklamalar) : null;
      const bitisId = g.bitis === undefined ? undefined : g.bitis ? await konaklamaKimligi(seyahatId, g.bitis, g.konaklamalar) : null;
      for (const u of otelPlani(g.gunler, g.gunId, g.kapsam, otelId, bitisId)) {
        const { error } = await supabase.from('days').update({ start_stay_id: u.start_stay_id, end_stay_id: u.end_stay_id }).eq('id', u.id);
        if (error) throw error;
      }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['gunler', seyahatId] });
      qc.invalidateQueries({ queryKey: ['konaklamalar', seyahatId] });
    },
  });
}

/** #98 KK4: sihirbaz "gece gece" — bir geceye otel (ya da otel yok); gecePlani yalnız o gecenin iki gününü yazar. */
export function useGeceOteliKaydet(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (g: { konaklamalar: Konaklama[]; guncellemeler: (stayId: string | null) => { id: string; start_stay_id: string | null; end_stay_id: string | null }[]; otel: OtelSecimiVeyaKayitli }) => {
      const otelId = g.otel ? await konaklamaKimligi(seyahatId, g.otel, g.konaklamalar) : null;
      for (const u of g.guncellemeler(otelId)) {
        const { error } = await supabase.from('days').update({ start_stay_id: u.start_stay_id, end_stay_id: u.end_stay_id }).eq('id', u.id);
        if (error) throw error;
      }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['gunler', seyahatId] });
      qc.invalidateQueries({ queryKey: ['konaklamalar', seyahatId] });
    },
  });
}

/** #98 KK4: "Bütün gecelerde aynı otel" — tumGunlereOtel'in kanca hali. */
export function useTumGunlereOtel(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (otel: OtelSecimi | { stayId: string } | null) => tumGunlereOtel(seyahatId, otel),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['gunler', seyahatId] });
      qc.invalidateQueries({ queryKey: ['konaklamalar', seyahatId] });
      qc.invalidateQueries({ queryKey: ['seyahatler'] });
    },
  });
}

/** 3.3 Otel ekranı: seçilen otel (ya da otel yok) tüm günlere uygulanır. Dönen değer otelin `stays.id`'si (#631: takma ad yazımı). */
export async function tumGunlereOtel(seyahatId: string, otel: OtelSecimi | { stayId: string } | null): Promise<string | null> {
  const [{ data: mevcut, error: e1 }, { data: gunler, error: e2 }] = await Promise.all([
    supabase.from('stays').select(KONAKLAMA_ALANLARI).eq('trip_id', seyahatId),
    supabase.from('days').select('id').eq('trip_id', seyahatId),
  ]);
  if (e1) throw e1;
  if (e2) throw e2;
  const id = otel ? await konaklamaKimligi(seyahatId, otel, ((mevcut ?? []) as Konaklama[]).map(satirdanKonaklama)) : null;
  if ((gunler ?? []).length === 0) return id;
  const { error } = await supabase.from('days').update({ start_stay_id: id, end_stay_id: id }).eq('trip_id', seyahatId);
  if (error) throw error;
  return id;
}

/** #56: tek günün başlangıç / bitiş noktaları (anasayfa "Sıradaki", mekan detayı). */
export function useGunUclari(seyahatId: string | undefined, gun: Gun | undefined): GunUcNoktalari {
  const konaklamalar = useKonaklamalar(seyahatId);
  return useMemo(() => ucNoktalari(gun, new Map((konaklamalar.data ?? []).map((k) => [k.id, k]))), [gun, konaklamalar.data]);
}

/** Matris için uç noktalar listesi (yoksa boş). */
export function ucListesi(u: GunUcNoktalari): { key: string; lat: number; lng: number }[] {
  return [u.baslangic, u.bitis].filter((x): x is NonNullable<typeof x> => !!x);
}
