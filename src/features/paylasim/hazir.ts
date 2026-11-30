// #803: hazır gezi paylaş linki `https://{alan}/r/h/{slug}` (#225 1. parça). `/r/` altında olduğu için Android ve iOS
// bugünkü yapılandırmayla linki uygulamaya verir (native değişiklik yok). Girişli kişi mevcut hazır gezi ekranına
// (`gezi/[slug]`) gider; girişsiz kişi paylaşılan gezinin alıcı ekranını (kanvas `Sos_v6_Alici`) hazır gezi verisiyle görür.
// Veri yalnız herkese açık içerik tablolarından (`geziler`, `gezi_gunleri`, `gezi_duraklari`, adsız durakta `yerler`; anon
// select RLS'te). Google'a etki: girişsiz açılışta 0 Places isteği; harita yalnız "Haritada gör"le, günlük sınırla
// (`hazir_harita_izni`, alıcı ekranındaki 200/gün kuralının aynısı).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { olayYaz } from '@/features/icerik/sorgular';
import { davetLinki } from '@/lib/davetLinki';
import { supabase } from '@/lib/supabase';

import type { AcikPaylasimOzeti, PaylasimDuragi, PaylasimGunu } from './alici';

/** `geziler.slug` kısıtı (`^[a-z0-9-]{2,80}$`); biçim dışı slug sunucuya gitmez, doğrudan "Bu link açılmıyor". */
export const SLUG_BICIMI = /^[a-z0-9-]{2,80}$/;

/** KK1: hazır gezinin Paylaş metnindeki link. Alan adı yoksa (yerel geliştirme) yalnız yol. */
export function hazirPaylasimLinki(slug: string, alanAdi?: string): string {
  // `alanAdi` verilmezse `davetLinki` app.config `extra.appDomain`'i kullanır.
  const link = davetLinki(`h/${slug}`, alanAdi);
  return link.startsWith('https://') ? link : `/r/${link}`;
}

// ---------------------------------------------------------------- girişsiz özet (KK3, KK4, KK6)

type HamDurak = { sira: number; ad: string | null; kategori: string | null; sure_dk: number | null; lat: number | null; lng: number | null; place_id: string | null };
type HamGun = { sira: number; gezi_duraklari: HamDurak[] | null };
export type HamHazirGezi = { id: string; baslik: string | null; sehirler: { ad: string } | null; gezi_gunleri: HamGun[] | null };

/** Adı içerikte boş olan duraklardaki `place_id`'ler (yalnız bunlar için `yerler`'e bakılır). */
export function adsizKimlikler(g: HamHazirGezi): string[] {
  const ids = new Set<string>();
  for (const gun of g.gezi_gunleri ?? []) for (const d of gun.gezi_duraklari ?? []) if (!d.ad?.trim() && d.place_id) ids.add(d.place_id);
  return [...ids];
}

/**
 * İçerik satırlarını alıcı ekranının özetine çevirir. Paylaşan yok (adı satırı çıkmaz), kişi sayısı 0 ("N kişi gezdi"
 * çıkmaz). Durak adı gezi durağından, yoksa aynı mekanın `yerler` satırından; o da yoksa null → ekranda "Durak 3" + tür.
 */
export function hazirOzeti(g: HamHazirGezi, yerAdlari: Record<string, string> = {}): AcikPaylasimOzeti {
  const gunler: PaylasimGunu[] = [...(g.gezi_gunleri ?? [])]
    .sort((a, b) => a.sira - b.sira)
    .map((gun, i) => ({
      gun: i + 1,
      duraklar: [...(gun.gezi_duraklari ?? [])]
        .sort((a, b) => a.sira - b.sira)
        .map(
          (d): PaylasimDuragi => ({
            ad: d.ad?.trim() || (d.place_id ? yerAdlari[d.place_id]?.trim() : '') || null,
            tur: d.kategori ?? null,
            dakika: d.sure_dk ?? null,
            lat: typeof d.lat === 'number' ? d.lat : null,
            lng: typeof d.lng === 'number' ? d.lng : null,
          }),
        ),
    }));
  return {
    kapali: false,
    id: g.id,
    paylasan: null,
    ad: g.baslik?.trim() || null,
    sehir: g.sehirler?.ad ?? '',
    gun_sayisi: gunler.length,
    durak_sayisi: gunler.reduce((n, gun) => n + gun.duraklar.length, 0),
    kisi_sayisi: 0,
    gunler,
  };
}

const DURAK_ALANLARI = 'sira, ad, kategori, sure_dk, lat, lng, place_id';

/** null: bulunmayan, yayında olmayan ya da biçim dışı slug ("Bu link açılmıyor"). */
export async function hazirOzetiGetir(slug: string | undefined): Promise<AcikPaylasimOzeti | null> {
  if (!slug || !SLUG_BICIMI.test(slug)) return null;
  // Yayın kuralı RLS'te (`geziler_select`: yayında, yayın anı gelmiş, şehri yayında); başka satır anon'a görünmez.
  const { data, error } = await supabase
    .from('geziler')
    .select(`id, baslik, sehirler(ad), gezi_gunleri(sira, gezi_duraklari!gezi_duraklari_gezi_gun_id_fkey(${DURAK_ALANLARI}))`)
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const g = data as unknown as HamHazirGezi;
  const ids = adsizKimlikler(g);
  const yerAdlari: Record<string, string> = {};
  if (ids.length) {
    const yerler = await supabase.from('yerler').select('place_id, ad').in('place_id', ids);
    // Ad bulunamazsa satır "Durak 3" kalır; ekran açılır.
    for (const y of (yerler.data ?? []) as { place_id: string | null; ad: string }[]) if (y.place_id && !yerAdlari[y.place_id]) yerAdlari[y.place_id] = y.ad;
  }
  return hazirOzeti(g, yerAdlari);
}

/** Girişsiz alıcı ekranının verisi; girişli kişide (yönlendirilir) istek gitmez. */
export function useHazirOzeti(slug: string | undefined, etkin: boolean) {
  return useQuery({
    queryKey: ['hazir_ozeti', slug],
    enabled: etkin,
    queryFn: () => hazirOzetiGetir(slug),
    staleTime: 60 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}

/** "Haritada gör": hazır gezi başına günde 200 yükleme (sunucuda). false → gri satır, harita yüklenmez. */
export async function hazirHaritaIzniAl(slug: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('hazir_harita_izni', { p_slug: slug });
  if (error) return false;
  return data === true;
}

// ---------------------------------------------------------------- giriş sonrası dönüş (KK2, KK5)

const BEKLEYEN = 'hazir:bekleyen';

/** `al`: girişten sonra Seyahatime al çekmecesi açılır (KK5). `al` yoksa yalnız hazır gezi açılır (girişli, boş yığın). */
export type BekleyenHazir = { slug: string; al: boolean };

/** `bekleyenPaylasimiYaz`'ın hazır gezi karşılığı: ana sayfa açılınca bu hazır geziye gider. */
export async function bekleyenHaziriYaz(b: BekleyenHazir): Promise<void> {
  try {
    await AsyncStorage.setItem(BEKLEYEN, JSON.stringify({ slug: b.slug, al: b.al }));
  } catch {
    // depolama yoksa kullanıcı linki yeniden açar
  }
}
export async function bekleyenHaziriOku(): Promise<BekleyenHazir | null> {
  try {
    const ham = await AsyncStorage.getItem(BEKLEYEN);
    if (!ham) return null;
    const b = JSON.parse(ham) as Partial<BekleyenHazir> | null;
    return b && typeof b.slug === 'string' && SLUG_BICIMI.test(b.slug) ? { slug: b.slug, al: b.al === true } : null;
  } catch {
    return null;
  }
}
export async function bekleyenHaziriSil(): Promise<void> {
  try {
    await AsyncStorage.removeItem(BEKLEYEN);
  } catch {
    // sessiz
  }
}

/** Hazır gezi ekranının (`gezi/[slug]`) paylaşım linkinden açılış parametreleri: `paylasim=1` olay, `al=1` çekmece. */
export function hazirGeziHedefi(slug: string, al = false) {
  return { pathname: '/gezi/[slug]' as const, params: al ? { slug, paylasim: '1', al: '1' } : { slug, paylasim: '1' } };
}

/** KK9: linkten girişli açılışta `hazir_paylasim_acildi` (gezi kimliğiyle, bir kez). Hazır gezi ekranı giriş korumasında. */
export function useHazirPaylasimOlayi(geziId: string | undefined, paylasimdan: boolean) {
  const yazildi = useRef(false);
  useEffect(() => {
    if (!paylasimdan || !geziId || yazildi.current) return;
    yazildi.current = true;
    void olayYaz('hazir_paylasim_acildi', geziId);
  }, [geziId, paylasimdan]);
}
