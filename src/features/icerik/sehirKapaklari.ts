// #895: tek kapak kuralı (KK1) ve şehir kapakları (KK3). Kapak sırası: kartın kendi kapağı (seyahat ya da hazır gezi) →
// şehrin BO kapağı → null (çağıran bugünkü ton yer tutucuyu çizer). Google fotoğrafı hiçbir durumda yok; kapaklar BO'dan.
// Şehir kapakları `sehir_kapaklari()` RPC'sinden gelir: rehberi taslaktaki şehrin (ör. Bolu) kapağı da gelir, ama yalnız
// kapak alanları (id, ad, slug, konum, kapak, atıf). Rehber içeriği #884'teki gibi yalnız yayındayken okunur.
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { kapakAtfiOku, type KapakAtfi } from '@/features/icerik/kapakAtfi';
import { sehirEslestir } from '@/features/icerik/sehirEslestir';
import { supabase } from '@/lib/supabase';
import type { Sehir } from '@/lib/tipler';

export type Kapak = { url: string; atif: KapakAtfi | null };

/** Kapak eşleştirmesi için gereken şehir alanları (RPC'nin döndürdüğü; tam `Sehir` de uyar). */
export type SehirKapagi = Pick<Sehir, 'id' | 'ad' | 'slug' | 'lat' | 'lng' | 'kapak_url' | 'kapak_atif'>;

const GUN_MS = 24 * 60 * 60 * 1000;

/**
 * KK3: kapağı olan bütün şehirler (taslak dahil), yalnız kapak alanları. #928 KK4: uygulama ön plana gelince liste yeniden
 * doğrulanır (BO'da girilen kapak 24 saat beklemez); aynı anahtarlı istekler birleşir, birden çok ekran tek istek atar.
 */
export function useSehirKapaklari() {
  const sorgu = useQuery({
    queryKey: ['icerik', 'sehir-kapaklari'],
    staleTime: GUN_MS,
    queryFn: async (): Promise<SehirKapagi[]> => {
      const { data, error } = await supabase.rpc('sehir_kapaklari');
      if (error) throw error;
      return (data as SehirKapagi[] | null) ?? [];
    },
  });
  const { refetch } = sorgu;
  useEffect(() => {
    let onceki: AppStateStatus = AppState.currentState;
    const abone = AppState.addEventListener('change', (durum) => {
      if (durum === 'active' && onceki !== 'active') void refetch({ cancelRefetch: false });
      onceki = durum;
    });
    return () => abone.remove();
  }, [refetch]);
  return sorgu;
}

/** Ad karşılaştırması için: Türkçe küçük harf, ı → i, aksanlar atılır ("Istanbul" = "İstanbul", "Eskisehir" = "Eskişehir"). */
export function sade(ad: string): string {
  return ad
    .trim()
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Kapak eşleştirmesinin girdisi. `yakinSehirId`: koordinatı istemciye gelmeyen kartlarda (profil › Geziler, Arkadaşlar akışı)
 * sunucunun bulduğu, merkezi 25 km içindeki kapaklı şehir (`kapak_sehri_yakin`); `lat`/`lng` yerine geçer.
 */
export type KapakYeri = {
  sehirId?: string | null;
  ad?: string | null;
  lat?: number | null;
  lng?: number | null;
  yakinSehirId?: string | null;
};

/**
 * Kartın şehri: önce kimlikle (hazır gezi `sehir_id`), sonra `sehirEslestir` (ad, yoksa merkeze 25 km), konumsuz kartta
 * sunucunun 25 km eşleşmesi (`yakinSehirId`, #895), en son aksansız ad.
 */
export function kapakSehri(
  yer: KapakYeri,
  sehirler: readonly SehirKapagi[] | undefined,
): SehirKapagi | undefined {
  if (!sehirler?.length) return undefined;
  if (yer.sehirId) {
    const s = sehirler.find((x) => x.id === yer.sehirId);
    if (s) return s;
  }
  const ad = yer.ad?.trim();
  if (!ad) return undefined;
  // #928 KK5: `sehirEslestir` tek yerden (ad eşitliği, yoksa merkeze 25 km); en son aksansız ad.
  const eslesen = sehirEslestir(sehirler, { ad, lat: yer.lat ?? null, lng: yer.lng ?? null });
  if (eslesen) return eslesen;
  // #895 KK1: konumu gelmeyen kartta 25 km adımı sunucuda yapılmıştır; aynı sırada (ad eşitliğinden sonra).
  if (yer.yakinSehirId) {
    const yakin = sehirler.find((x) => x.id === yer.yakinSehirId);
    if (yakin) return yakin;
  }
  const aranan = sade(ad);
  return sehirler.find((x) => sade(x.ad) === aranan);
}

/**
 * KK1 · tek kapak kuralı: 1) kartın kendi kapağı; 2) şehrin BO kapağı; 3) null (ton yer tutucu). Atıf kapakla birlikte
 * döner; sayfalar mevcut atıf satırı kuralıyla gösterir (KK4).
 */
export function kapakSec(
  kendi: { kapak_url?: string | null; kapak_atif?: unknown } | null | undefined,
  yer: KapakYeri,
  sehirler: readonly SehirKapagi[] | undefined,
): Kapak | null {
  if (kendi?.kapak_url) return { url: kendi.kapak_url, atif: kapakAtfiOku(kendi.kapak_atif) };
  const sehir = kapakSehri(yer, sehirler);
  return sehir?.kapak_url ? { url: sehir.kapak_url, atif: kapakAtfiOku(sehir.kapak_atif) } : null;
}

/**
 * KK2: hazır gezinin kartı — gezinin kendi kapağı, yoksa şehrinki (`sehir_id`; liste gelmediyse gömülü şehrin kapağı).
 */
export function hazirGeziKapagi(
  g: { kapak_url?: string | null; kapak_atif?: unknown; sehir_id?: string | null; sehirler?: { ad: string; kapak_url?: string | null; kapak_atif?: unknown } | null },
  sehirler: readonly SehirKapagi[] | undefined,
): Kapak | null {
  return kapakSec(g, { sehirId: g.sehir_id, ad: g.sehirler?.ad }, sehirler) ?? kapakSec(g.sehirler, {}, undefined);
}

/**
 * #895 KK2 (Ürün incelemesi): Plan hazır ekranının (`PlanHazirV13`) kapağı da tek kuraldan — seyahatin kapağı, yoksa şehrin
 * BO kapağı (taslak şehir dahil), yoksa ton yer tutucu (`uri: null`). Gezilerim kartıyla aynı sonuç.
 */
export function planHazirKapagi(
  sy: { city_label: string; lat?: number | null; lng?: number | null; kapak_url?: string | null; kapak_atif?: unknown },
  sehirler: readonly SehirKapagi[] | undefined,
): { uri: string | null; atif: KapakAtfi | null } {
  const k = kapakSec(sy, { ad: sy.city_label, lat: sy.lat ?? null, lng: sy.lng ?? null }, sehirler);
  return k ? { uri: k.url, atif: k.atif } : { uri: null, atif: null };
}
