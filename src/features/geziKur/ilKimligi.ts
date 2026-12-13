// #1504 KK2c (Ürün kararı C): yayındaki ilin şehir kimliği, Google'a gitmeden. Nereye listesinde il satırında rehberli şehir
// (`sehir`) yoksa (il listesi yayında ama `sehirler` satırı taslak: Bolu) kimlik `il_sehir_kimlikleri()` RPC'sinden gelir
// (20270204100000_il_sehir_kimligi.sql): place_id, tz, ulke_kodu ve 30 günden yeni Google konumu damgasıyla. Ad, özet, kapak dönmez.
//
// Ne zaman: yayındaki bütün illerin kimliği TEK çağrıda (en çok 81 satır), Nereye'ye yazılmaya başlanınca önceden yüklenir; 1 sa
// önbellek. Dokunuşta istek yok; yükleme sürerken dokunulursa aynı istek beklenir (yeni istek açılmaz). Google'a istek yok.
import { useQuery } from '@tanstack/react-query';

import { birKezDene } from '@/features/yerler/api';
import { supabase } from '@/lib/supabase';
import type { SehirSecimi } from '@/lib/tipler';

/** `il_sehir_kimlikleri()` satırı. */
export type IlKimligi = {
  il_slug: string;
  place_id: string | null;
  tz: string | null;
  ulke_kodu: string | null;
  lat: number | null;
  lng: number | null;
  google_fetched_at: string | null;
};

/** İl slug'ı → kimlik. */
export type IlKimlikleri = Readonly<Record<string, IlKimligi>>;

/** Google konumunun saklanabildiği en uzun süre (PRD §7; RPC'deki `interval '30 days'` ile aynı). */
const OTUZ_GUN_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Kimlikten sihirbaz seçimi (`icerikSehirSecimi` ile aynı biçim). place_id ya da tz boşsa null: çağıran bugünkü yoldan (adıyla
 * Google'da) çözer. Konum boşsa (30 günü geçmiş Google konumu) seçim konumsuz (#318 yolu); damga şehrinki (`sehirKonumu`).
 * Kimlikler 1 sa önbellekte kaldığı için RPC'nin taze verdiği Google konumu seçim anında 30 günü aşmış olabilir: damga dolu ve
 * 30 günden eskiyse (ya da okunamıyorsa) konum ve damga boş. Damgasız (OSM, elle) konum Google verisi değil, olduğu gibi kalır.
 */
export function ilKimligindenSecim(k: IlKimligi | undefined, ad: string, simdi: Date = new Date()): SehirSecimi | null {
  if (!k?.place_id || !k.tz) return null;
  const damgaMs = k.google_fetched_at ? new Date(k.google_fetched_at).getTime() : null;
  const taze = damgaMs === null || (!Number.isNaN(damgaMs) && damgaMs > simdi.getTime() - OTUZ_GUN_MS);
  const konum = taze && typeof k.lat === 'number' && typeof k.lng === 'number';
  return {
    place_id: k.place_id,
    ad,
    ikincil: '',
    lat: konum ? k.lat : null,
    lng: konum ? k.lng : null,
    tz: k.tz,
    country_code: k.ulke_kodu ?? null,
    google_fetched_at: konum ? (k.google_fetched_at ?? null) : null,
  };
}

/** Yayındaki illerin şehir kimlikleri; `etkin` olunca (Nereye'de yazı var) tek istek, 1 sa önbellek. */
export function useIlKimlikleri(etkin: boolean) {
  return useQuery({
    queryKey: ['il-sehir-kimlikleri'],
    enabled: etkin,
    staleTime: 60 * 60 * 1000,
    // Alınamazsa satır bugünkü yoldan (Google) çözülür; uzun yeniden denemeler dokunuşu bekletmesin.
    retry: birKezDene,
    queryFn: async (): Promise<IlKimlikleri> => {
      const { data, error } = await supabase.rpc('il_sehir_kimlikleri');
      if (error) throw error;
      return Object.fromEntries(((data ?? []) as IlKimligi[]).map((k) => [k.il_slug, k]));
    },
  });
}
