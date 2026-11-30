// #737 KK16: BO › Yol fiyatları — Supabase okuma/yazma. RLS: oturumlu herkes okur, yalnız admin yazar (yol_ayarlari,
// yol_ciftleri). Google yok; v1'de dış fiyat servisi yok. #788 KK4: çift başına kesinleşen yol harcaması sayıları yalnız
// yöneticiye açık tanımlayıcı fonksiyondan (`yol_cifti_istatistikleri`).
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { hataVer } from './geziSorgulari';
import { YOL_CIFTI_ALANLARI, type CiftAlanlari, type YolAyarlari, type YolCifti, type YolCiftIstatistigi } from './yolFiyat';

export const YOL_AYARLARI = ['yonetim', 'yol-ayarlari'] as const;
export const YOL_CIFTLERI = ['yonetim', 'yol-ciftleri'] as const;
export const YOL_ISTATISTIKLERI = ['yonetim', 'yol-istatistikleri'] as const;

export function useYolAyarlari() {
  return useQuery({
    queryKey: YOL_AYARLARI,
    queryFn: async () => (await hataVer(supabase.from('yol_ayarlari').select('benzin_kurus, tuketim_l_100km, guncellendi').maybeSingle())) as YolAyarlari | null,
  });
}

export function useYolCiftleri() {
  return useQuery({
    queryKey: YOL_CIFTLERI,
    queryFn: async () => (await hataVer(supabase.from('yol_ciftleri').select(YOL_CIFTI_ALANLARI))) as YolCifti[],
  });
}

/** #788 KK4: çift başına toplam (kişi ya da seyahat yok); çift kimliğiyle eşlenir. */
export function useYolCiftIstatistikleri() {
  return useQuery({
    queryKey: YOL_ISTATISTIKLERI,
    queryFn: async () => {
      const satirlar = (await hataVer(supabase.rpc('yol_cifti_istatistikleri'))) as YolCiftIstatistigi[] | null;
      return new Map((satirlar ?? []).map((r) => [r.yol_cifti_id, r]));
    },
  });
}

/** Genel ayarlar tek satır. Kaydetmek fiyatı doğrulamak sayılır: güncelleme tarihi kaydedilen gün olur. */
export async function yolAyarlariKaydet(a: YolAyarlari): Promise<void> {
  await hataVer(supabase.from('yol_ayarlari').update(a).eq('id', true));
}

/** Çift yönsüz: veritabanı adları sıralar; aynı çift ikinci kez eklenemez (23505). */
export async function yolCiftiEkle(adA: string, adB: string): Promise<void> {
  await hataVer(supabase.from('yol_ciftleri').insert({ ad_a: adA.trim(), ad_b: adB.trim() }));
}

/** Kaydetmek fiyatı doğrulamak sayılır: güncelleme tarihi kaydedilen gün olur (fiyat aynı kalsa da). */
export async function yolCiftiKaydet(id: string, alanlar: CiftAlanlari & { guncellendi: string }): Promise<void> {
  await hataVer(supabase.from('yol_ciftleri').update(alanlar).eq('id', id));
}

export async function yolCiftiSil(id: string): Promise<void> {
  await hataVer(supabase.from('yol_ciftleri').delete().eq('id', id));
}
