// #1574 B5: BO › İl çalışma alanı › Geziler — Supabase okuma. Hazır gezileri yazmak bugünkü gezi editörünün işi (#107,
// `geziSorgulari.geziOlustur`); burada yeniden yazılmaz.
import { useQuery } from '@tanstack/react-query';

import { varsayilanDakika } from '@/lib/kategori';
import { supabase } from '@/lib/supabase';

import { slugUret } from './gezi';
import { GEZI_LISTESI, hataVer } from './geziSorgulari';
import { ornekDuraklar, type IlGeziOzeti, type IlGezisi, type IlYeriKonumu } from './ilGeziler';
import type { OrnekPlan } from './ornekPlan';

/** `GEZI_LISTESI` önekiyle: gezi editöründeki yazmalar (yeni gezi, yayın, başlık) bu listeyi de tazeler. */
export const ilGezileriAnahtari = (sehirId: string | undefined) => [...GEZI_LISTESI, 'il', sehirId] as const;
/** Bu da `GEZI_LISTESI` önekiyle: gezi editöründe durak eklenince boşluk kutusu tazelenir. */
export const ilGeziOzetiAnahtari = (slug: string | undefined) => [...GEZI_LISTESI, 'il-ozet', slug] as const;

/** İlin hazır gezileri, taslaklar dahil. */
export function useIlGezileri(sehirId: string | undefined) {
  return useQuery({
    queryKey: ilGezileriAnahtari(sehirId),
    enabled: !!sehirId,
    queryFn: async () =>
      (await hataVer(
        supabase.from('geziler').select('id, baslik, gun_sayisi, mekan_sayisi, yayin, kapak_url, ozet, updated_at').eq('sehir_id', sehirId!),
      )) as IlGezisi[],
  });
}

/** Kullanıcı seyahatlerinin toplu özeti (yalnız admin; DB fonksiyonu kimin seyahati olduğunu döndürmez). */
export function useIlGeziOzeti(slug: string | undefined) {
  return useQuery({
    queryKey: ilGeziOzetiAnahtari(slug),
    enabled: !!slug,
    queryFn: async () => (await hataVer(supabase.rpc('il_gezi_ozeti', { p_il_slug: slug! }))) as IlGeziOzeti,
  });
}

/** Örnek plandan gezi açılamadı; `taslakKalmisOlabilir`: geri alma silmesi de düştü. */
export class OrnekGeziHatasi extends Error {
  constructor(
    readonly taslakKalmisOlabilir: boolean,
    readonly neden: unknown,
  ) {
    super('örnek plandan gezi açılamadı');
  }
}

/**
 * #1574 B4b "Örnek plandan": örnek plandan taslak hazır gezi. Gezi, günler ve duraklar admin RLS'iyle yazılır (#107'deki
 * `geziOlustur` gibi); gezi taslaktır (`yayin = false`), uygulamaya Ece yayınlayınca çıkar. Bir adım düşerse yeni açılan
 * gezi geri silinir (yalnız bu çağrının az önce açtığı satır; günler ve duraklar onunla gider), yarım taslak kalmaz.
 * Google'a istek yok: konum ve kimlik ilin yer satırından.
 */
export async function ornekPlandanGezi(p: {
  sehirId: string;
  yazar: string | null;
  baslik: string;
  plan: OrnekPlan;
  simdi?: Date;
}): Promise<{ id: string | null; durak: number; konumsuz: number }> {
  const idler = p.plan.gunler.flatMap((g) => g.yerler.map((y) => y.id));
  const yerler = idler.length
    ? ((await hataVer(
        supabase.from('il_oneriler').select('id, ad, place_id, primary_type, osm, lat, lng, konum_kaynagi, google_fetched_at').in('id', idler),
      )) as IlYeriKonumu[])
    : [];
  const { duraklar, konumsuz } = ornekDuraklar(p.plan.gunler, yerler, p.simdi ?? new Date());
  // Hiçbir yer durak olamıyorsa boş gezi açılmaz.
  if (!duraklar.length) return { id: null, durak: 0, konumsuz };
  const gunSayisi = Math.max(1, p.plan.gunler.length);

  const ek = Math.random().toString(36).slice(2, 6);
  const gezi = (await hataVer(
    supabase
      .from('geziler')
      .insert({ sehir_id: p.sehirId, baslik: p.baslik, slug: `${slugUret(p.baslik)}-${ek}`, yazar_ad: p.yazar, yayin: false })
      .select('id')
      .single(),
  )) as { id: string };
  try {
    const gunler = (await hataVer(
      supabase
        .from('gezi_gunleri')
        .insert(Array.from({ length: gunSayisi }, (_, i) => ({ gezi_id: gezi.id, sira: i + 1 })))
        .select('id, sira'),
    )) as { id: string; sira: number }[];
    const gunId = new Map(gunler.map((g) => [g.sira, g.id] as const));
    await hataVer(
      supabase.from('gezi_duraklari').insert(
        duraklar.map(({ gun, kategori, ...d }) => ({
          ...d,
          gezi_gun_id: gunId.get(gun)!,
          kategori,
          sure_dk: Math.min(480, Math.max(15, varsayilanDakika(kategori))),
        })),
      ),
    );
  } catch (e) {
    // Geri alma da düşebilir (ağ koptu): o zaman taslak kalmış olabilir; çağıran listeyi tazeler ve bunu söyler.
    const { error } = await supabase.from('geziler').delete().eq('id', gezi.id);
    throw new OrnekGeziHatasi(!!error, e);
  }
  return { id: gezi.id, durak: duraklar.length, konumsuz };
}
