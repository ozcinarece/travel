// #1378 KK1: analitik olayı ayrı küçük modülde. Davet ve paylaşım girişi yalnız bunu ister; `icerik/sorgular.ts`'ten okununca
// içerik sorguları, Autocomplete yardımcıları ve yayın süzgeci de davet paketine giriyordu.
import { ilkPlanEki } from '@/features/olcum/ilkAcilis';
import type { OlayTuru } from '@/lib/tipler';
import { supabase } from '@/lib/supabase';

/**
 * Analitik olayı (sessiz; hata yutulur). #795 KK1: kullanıcının ilk `plan_kuruldu` olayına cihazın ilk açılışından geçen süre
 * (`meta.ilk_acilistan_sn`) eklenir; sonrakilere eklenmez (`ilkPlanEki`).
 */
export async function olayYaz(tur: OlayTuru, hedef_id: string | null, meta?: Record<string, unknown>) {
  try {
    const ek = tur === 'plan_kuruldu' ? await ilkPlanEki() : null;
    await supabase.from('olaylar').insert({ tur, hedef_id, meta: ek ? { ...meta, ...ek } : (meta ?? null) });
  } catch {
    // analitik akışı kullanıcıyı durdurmaz
  }
}
