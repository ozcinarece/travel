// #432 2/3b (KK5, KK6, KK8): linki açan arkadaşın ekranı (`/r/g/{token}`, kanvas `Sos_v6_Alici` · `Sos_v6_Kapali`).
// Veri girişsiz `paylasim_ozeti` RPC'sinden (1/3). Durak adı bizim içeriğimizden, yoksa "Durak 3" + tür adı. #519: girişli
// (hesaplı) alıcıda özet adsız durakların `place_id`'sini de döndürür; ad ekranda `places-light` ile çözülür (`useDurakAdlari`),
// DB'ye ve cihaz önbelleğine yazılmaz. Özet açılış sayacını artırdığı için aynı oturumda bir kez çağrılır (Ürün kararı 3): sorgu
// bayatlamaz, odaklanınca ya da bağlantı gelince yeniden çekilmez, cihazdaki önbelleğe yazılmaz (izinli anahtar değil).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { hafifOnbellek } from '@/features/yerler/api';
import { HAFIF_OMUR_MS } from '@/features/yerler/hafifOnbellek';
import { t } from '@/i18n';
import { erkenOzetiAl } from '@/lib/erkenOzet';
import { kategoriEtiketi, sureMetni } from '@/lib/kategori';
import { supabase } from '@/lib/supabase';

export type PaylasimDuragi = {
  ad: string | null;
  tur: string | null;
  dakika: number | null;
  lat: number | null;
  lng: number | null;
  /** #519 KK1: yalnız girişli çağrıda ve yalnız adı bizim içeriğimizde olmayan durakta döner. */
  place_id?: string | null;
};
export type PaylasimGunu = { gun: number; duraklar: PaylasimDuragi[] };
export type AcikPaylasimOzeti = {
  kapali: false;
  id: string;
  paylasan: string | null;
  ad: string | null;
  sehir: string;
  gun_sayisi: number;
  durak_sayisi: number;
  kisi_sayisi: number;
  /** #517 KK3: tarihsiz ya da başlamamış "gidiyor", sürüyor "geziyor", bitmiş "gezdi" (sunucu `trips.tz` ile hesaplar). */
  kisi_kip?: 'gidiyor' | 'geziyor' | 'gezdi';
  gunler: PaylasimGunu[];
};
/**
 * null: bilinmeyen link ("Bu link açılmıyor"); `kapali`: "Bu paylaşım kapatıldı". Akıştan (kimlikle) açılan kapalı paylaşımda
 * `paylasan` ilk adı gelir: "{ad} bu paylaşımı kapattı." (#533 incelemesi 4).
 */
export type PaylasimOzeti = AcikPaylasimOzeti | { kapali: true; paylasan?: string | null } | null;

export const TOKEN_BICIMI = /^[A-Za-z0-9_-]{24}$/;
/** #407 KK3: Arkadaşlar akışındaki kart alıcı ekranını paylaşımın kimliğiyle açar (`/r/g/{uuid}`); token istemciye gelmez. */
export const KIMLIK_BICIMI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const kimlikMi = (anahtar: string) => KIMLIK_BICIMI.test(anahtar);

export function usePaylasimOzeti(token: string | undefined, hesapli: boolean, oturumHazir = true) {
  return useQuery({
    queryKey: ['paylasim_ozeti', token, hesapli],
    // Oturum yüklenene kadar beklenir. Kimlikli linkte yoksa "açılmıyor" bir an görünür; #734 KK3: token linkinde de
    // `hesapli` oturum gelince değişip anahtarı değiştirirdi, özet ikinci kez gider ve açılış iki kez sayılırdı.
    enabled: oturumHazir,
    // Biçimi bozuk token sunucuya gitmez; doğrudan "Bu link açılmıyor". Kimlikli link (`/r/g/{uuid}`) yalnız akıştan, girişli
    // kişiye açılır; oturumsuz ya da misafirken sunucuya gitmez (#533 incelemesi 9).
    queryFn: async (): Promise<PaylasimOzeti> => {
      if (!token || (!TOKEN_BICIMI.test(token) && !kimlikMi(token))) return null;
      if (kimlikMi(token) && !hesapli) return null;
      // #643 KK1 (web): HTML'deki betiğin başlattığı istek varsa onun sonucu; ikinci istek (ikinci açılış sayımı) yok.
      // #519: sonuç oturuma bağlı (girişliye adsız durakların `place_id`'si döner). #734 KK3: erken istek başka yetkiyle
      // atıldıysa da sonucu kullanılır; o istek açılışı zaten saydı, ikinci istek ikinci kez sayardı. Bu seyrek durumda
      // girişliye `place_id` gelmeyebilir; satırlar "Durak N · tür" kalır (KK1). Kimlikli link erken başlatılmaz.
      if (!kimlikMi(token)) {
        const erken = await erkenOzetiAl('paylasim_ozeti', { p_token: token }, async () => (await supabase.auth.getSession()).data.session?.access_token ?? null);
        if (erken) return (erken.data as PaylasimOzeti) ?? null;
      }
      const { data, error } = kimlikMi(token)
        ? await supabase.rpc('paylasim_ozeti_kimlik', { p_id: token })
        : await supabase.rpc('paylasim_ozeti', { p_token: token });
      if (error) throw error;
      return (data as PaylasimOzeti) ?? null;
    },
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
    retry: 1,
  });
}

/** "Haritada gör": günlük 200 yükleme sınırı sunucuda (Ürün kararı 2). false → gri satır, harita yüklenmez. */
export async function haritaIzniAl(token: string): Promise<boolean> {
  const { data, error } = kimlikMi(token)
    ? await supabase.rpc('paylasim_harita_izni_kimlik', { p_id: token })
    : await supabase.rpc('paylasim_harita_izni', { p_token: token });
  if (error) return false;
  return data === true;
}

/** "Seyahatime al" (KK6): tarihsiz yeni seyahat kurar, kimliğini döndürür. P0002: link bu arada kapandı. */
export function usePaylasimdanAl() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (token: string): Promise<string> => {
      const { data, error } = kimlikMi(token)
        ? await supabase.rpc('paylasimdan_al_kimlik', { p_id: token })
        : await supabase.rpc('paylasimdan_al', { p_token: token });
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['seyahatler'] }),
  });
}

export { aliciBasligi } from './baslik';

/**
 * Durak satırı (Ürün kararı 9): adı varsa "Ad" / "Müze · 45 dk"; yoksa "Durak 3" / "Kafe". #519 KK2: `canliAd` (girişli
 * alıcıda places-light'tan, yalnız bellekte) adlı satırla aynı biçimde gösterilir; yoksa (KK4) "Durak 3" / "Kafe" kalır.
 */
export function durakSatiri(d: PaylasimDuragi, sira: number, canliAd?: string | null): { ust: string; alt: string } {
  const tur = kategoriEtiketi(d.tur);
  const ad = d.ad || canliAd;
  if (ad) return { ust: ad, alt: d.dakika ? `${tur} · ${sureMetni(d.dakika)}` : tur };
  return { ust: t('paylasim.durakNo', { n: sira }), alt: tur };
}

/** #519 KK2: alıcı açılışında en çok bir places-light isteği; o istek en çok 25 kimlik taşır. */
export const AD_SINIRI = 25;

/**
 * Gezide girişle adı çözülebilecek adsız durak var mı (girişsizde "Giriş yapınca durakların adlarını görür, bu geziye
 * dönersin"). #734 KK1: girişsiz özet `place_id` taşımaz (alan yok); her durağın yeri `place_id`'li (`places.place_id not
 * null`), yani adsız durak çözülebilir sayılır. `place_id`'si açıkça boş gelen durak çözülemez; yalnız onlar varsa `girisNot`.
 */
export const adsizDurakVar = (o: AcikPaylasimOzeti) =>
  o.gunler.some((g) => g.duraklar.some((d) => !d.ad && d.place_id !== null && d.place_id !== ''));

/** Adı ekranda çözülecek kimlikler: adsız duraklarınki, gün ve durak sırasıyla, tekil, en çok `AD_SINIRI`. */
export function adiCozulecekler(o: AcikPaylasimOzeti): string[] {
  const ids = new Set<string>();
  for (const g of o.gunler)
    for (const d of g.duraklar) {
      if (ids.size >= AD_SINIRI) return [...ids];
      if (!d.ad && typeof d.place_id === 'string' && d.place_id) ids.add(d.place_id);
    }
  return [...ids];
}

/**
 * #519 KK2–KK4: girişli alıcıda adsız durakların adı. Ortak `hafifOnbellek` (yalnız bellek, 24 sa) temel grupla, yani Pro
 * maskeyle (`puansiz: true`; saat ve fotoğraf yok) ister. Sorgu `hafif-yerler` başlığında: cihaza yazılan sorgular arasında
 * değil (`kaliciOnbellek`), bağlantı dönünce yeniden gitmez (`baglanti` Google listesi). Girişsizde (ve misafirde) özet
 * `place_id` taşımaz, istek gitmez. İstek düşerse ya da günlük sınır doluysa yeniden denenmez ve ad `null` döner: satır
 * "Durak 3 · Kafe" kalır, hata gösterilmez.
 * Google'a etki: açılış başına en çok 1 places-light isteği (≤ 25 kimlik); oturumda önbellekte olan kimlik istenmez.
 */
export function useDurakAdlari(o: AcikPaylasimOzeti, hesapli: boolean): (d: PaylasimDuragi) => string | null {
  const ids = useMemo(() => (hesapli ? adiCozulecekler(o).sort() : []), [o, hesapli]);
  const adlar = useQuery({
    queryKey: ['hafif-yerler', 'alici', ids],
    enabled: ids.length > 0,
    staleTime: HAFIF_OMUR_MS,
    gcTime: HAFIF_OMUR_MS,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: () => hafifOnbellek.getirHepsi(ids, []),
  });
  return (d) => (hesapli && !d.ad && d.place_id ? (adlar.data?.[d.place_id]?.ad ?? null) : null);
}

// ---------------------------------------------------------------- giriş sonrası dönüş

const BEKLEYEN = 'paylasim:bekleyen';

/** Girişsiz "Seyahatime al": giriş tamamlanınca ana sayfa bu linke döner ("Giriş yapınca bu geziye geri dönersin"). */
export async function bekleyenPaylasimiYaz(token: string): Promise<void> {
  try {
    await AsyncStorage.setItem(BEKLEYEN, token);
  } catch {
    // depolama yoksa kullanıcı linki yeniden açar
  }
}
export async function bekleyenPaylasimiOku(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(BEKLEYEN);
  } catch {
    return null;
  }
}
export async function bekleyenPaylasimiSil(): Promise<void> {
  try {
    await AsyncStorage.removeItem(BEKLEYEN);
  } catch {
    // sessiz
  }
}
