// #795 KK1 (#233 "3 dakikada plan hazır"): uygulama cihazda ilk açıldığında an bir kez saklanır (mevcut AsyncStorage; yeni paket
// yok). Kullanıcının ilk `plan_kuruldu` olayına `meta.ilk_acilistan_sn` eklenir; sonrakilere eklenmez.
//
// Değer: ilk açılışın ms damgası → plan yazılınca `kullanildi`. Bu sürümden önce kurulmuş cihazlarda (depoda başka anahtar
// varsa) gerçek ilk açılış bilinmez: `eski` yazılır, ölçülmez (yanlış süre yerine hiç süre).
import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '@/lib/supabase';

export const ILK_ACILIS_ANAHTARI = 'olcum:ilk-acilis';
export const ILK_ACILIS_ESKI = 'eski';
export const ILK_ACILIS_KULLANILDI = 'kullanildi';

/** Kök düzen açılışta çağırır; anahtar zaten varsa dokunmaz. Hata yutulur (ölçüm açılışı durdurmaz). */
export async function ilkAcilisiKaydet(simdi: number = Date.now()): Promise<void> {
  try {
    if ((await AsyncStorage.getItem(ILK_ACILIS_ANAHTARI)) !== null) return;
    const anahtarlar = await AsyncStorage.getAllKeys();
    await AsyncStorage.setItem(ILK_ACILIS_ANAHTARI, anahtarlar.length ? ILK_ACILIS_ESKI : String(simdi));
  } catch {
    // ölçüm yok sayılır
  }
}

/**
 * `plan_kuruldu` yazılırken çağrılır: cihazda ölçülebilir bir ilk açılış varsa ve kullanıcının daha önce `plan_kuruldu` olayı
 * yoksa (başka cihazda ya da yeniden kurulumdan önce kurulmuş plan) `{ ilk_acilistan_sn }` döner. Bir kez: ilk çağrıda değer
 * `kullanildi` olur, sonraki planlara eklenmez. Okunamazsa null.
 */
export async function ilkPlanEki(simdi: number = Date.now()): Promise<{ ilk_acilistan_sn: number } | null> {
  try {
    const deger = await AsyncStorage.getItem(ILK_ACILIS_ANAHTARI);
    const an = Number(deger);
    if (!deger || !Number.isFinite(an) || an <= 0) return null;
    await AsyncStorage.setItem(ILK_ACILIS_ANAHTARI, ILK_ACILIS_KULLANILDI);
    // RLS: kullanıcı yalnız kendi olaylarını okur (`olaylar_select`).
    const { data, error } = await supabase.from('olaylar').select('id').eq('tur', 'plan_kuruldu').limit(1);
    if (error || (data?.length ?? 0) > 0) return null;
    return { ilk_acilistan_sn: Math.max(0, Math.round((simdi - an) / 1000)) };
  } catch {
    return null;
  }
}
