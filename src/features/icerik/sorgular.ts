// #97 / #98 / #100: içerik tabloları (sehirler, yerler, geziler, kaydedilenler, olaylar) — yayınlı okunur; backoffice yazar.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { aramaMerkezi, konumVar } from '@/lib/konum';
import { useOturum } from '@/lib/oturum';
import { supabase } from '@/lib/supabase';
import type { Gezi, GeziDetay, Kaydedilen, KaydedilenTuru, OlayTuru, Sehir, SehirRehberi, Yer } from '@/lib/tipler';

import { ilkPlanEki } from '../olcum/ilkAcilis';
import { fonksiyonHatasi, otomatikTamamla, yeniOturumJetonu } from '../yerler/api';
import { GEZI_GUNLERI_GOMME } from './gommeler';
import { geziYayinda, sehirGommesi, sehirYayinda, useYayinSuzgeci, yayinAnahtari, yerYayinda } from './yayin';

import { izBirak } from '@/lib/hataRaporu';

const GUN_MS = 24 * 60 * 60 * 1000;

/** Yayınlı şehirler + gezi sayısı ("N gezi"; #98 karoları, #97 filtreleri). */
export function useSehirler() {
  const suz = useYayinSuzgeci();
  return useQuery({
    queryKey: ['icerik', 'sehirler', ...yayinAnahtari(suz)],
    staleTime: GUN_MS,
    queryFn: async () => {
      let q = supabase.from('sehirler').select('id, ad, slug, kapak_url, kapak_atif, lat, lng, google_fetched_at, ozet, place_id, tz, ulke_kodu, geziler(count)');
      // #881: yayındaki şehir ve sayıda yalnız yayındaki geziler (admin de).
      if (suz) q = geziYayinda(sehirYayinda(q), { tablo: 'geziler', sehirle: false });
      const { data, error } = await q.order('ad');
      if (error) throw error;
      return (data as unknown as (Sehir & { geziler: { count: number }[] })[]).map(({ geziler, ...s }) => ({ ...s, gezi_sayisi: geziler?.[0]?.count ?? 0 }) as Sehir);
    },
  });
}

const YER_ALANLARI = 'id, sehir_id, place_id, ad, kategori, rehber_md, kapak_url, kapak_atif, one_cikan_sira, lat, lng';

/** Şehrin yayınlı yerleri, öne çıkan sırasıyla (#98 Rehberden, #100 rehber). */
export function useSehirYerleri(sehirId: string | undefined) {
  const suz = useYayinSuzgeci();
  return useQuery({
    queryKey: ['icerik', 'yerler', sehirId, ...yayinAnahtari(suz)],
    enabled: !!sehirId,
    staleTime: GUN_MS,
    queryFn: async () => {
      let q = supabase.from('yerler').select(suz ? `${YER_ALANLARI}, ${sehirGommesi('id', true)}` : YER_ALANLARI).eq('sehir_id', sehirId!);
      if (suz) q = yerYayinda(q);
      const { data, error } = await q.order('one_cikan_sira', { ascending: true, nullsFirst: false }).order('ad');
      if (error) throw error;
      return (data as unknown as (Yer & { sehirler?: unknown })[]).map(({ sehirler: _s, ...y }) => y as Yer);
    },
  });
}

/** #97 KK5: tüm yayınlı yerler (ana sayfa mozaiği + "Tümü"), öne çıkan sırası, şehir adıyla. */
export function useTumYerler() {
  const suz = useYayinSuzgeci();
  return useQuery({
    queryKey: ['icerik', 'yerler', 'hepsi', ...yayinAnahtari(suz)],
    staleTime: GUN_MS,
    queryFn: async () => {
      let q = supabase.from('yerler').select(`${YER_ALANLARI}, ${sehirGommesi('ad, slug, lat, lng', suz)}`);
      if (suz) q = yerYayinda(q);
      const { data, error } = await q.order('one_cikan_sira', { ascending: true, nullsFirst: false }).order('ad');
      if (error) throw error;
      return data as unknown as (Yer & { sehirler: { ad: string; slug: string; lat: number | null; lng: number | null } | null })[];
    },
  });
}

const geziAlanlari = (suz: boolean) =>
  `id, sehir_id, baslik, slug, kapak_url, kapak_atif, ozet, yazar_ad, gun_sayisi, mekan_sayisi, sira, created_at, ${sehirGommesi('ad, slug, kapak_url, kapak_atif', suz)}`;

/** #97 KK4: önerilen geziler (sıra, sonra yeni); `sehirId` ile süzülür. */
export function useGeziler(sehirId?: string) {
  const suz = useYayinSuzgeci();
  return useQuery({
    queryKey: ['icerik', 'geziler', sehirId ?? 'hepsi', ...yayinAnahtari(suz)],
    staleTime: GUN_MS,
    queryFn: async () => {
      let q = supabase.from('geziler').select(geziAlanlari(suz));
      if (suz) q = geziYayinda(q);
      if (sehirId) q = q.eq('sehir_id', sehirId);
      const { data, error } = await q.order('sira', { ascending: true, nullsFirst: false }).order('created_at', { ascending: false });
      if (error) throw error;
      return data as unknown as Gezi[];
    },
  });
}

/** #97 B: gezi + yazı + günler + duraklar (slug ile). */
export function useGezi(slug: string | undefined) {
  const suz = useYayinSuzgeci();
  return useQuery({
    queryKey: ['icerik', 'gezi', slug, ...yayinAnahtari(suz)],
    enabled: !!slug,
    staleTime: GUN_MS,
    // #809 KK2: kayıt yoksa (PGRST116: bulunmayan ya da yayından kalkmış gezi) yeniden denemek sonucu değiştirmez.
    retry: (n, e) => (e as { code?: string } | null)?.code !== 'PGRST116' && n < 3,
    queryFn: async () => {
      let q = supabase.from('geziler').select(`${geziAlanlari(suz)}, yazi_md, ${GEZI_GUNLERI_GOMME}`).eq('slug', slug!);
      if (suz) q = geziYayinda(q);
      const { data, error } = await q.single();
      if (error) throw error;
      const g = data as unknown as GeziDetay;
      g.gezi_gunleri = [...(g.gezi_gunleri ?? [])].sort((a, b) => a.sira - b.sira).map((gun) => ({ ...gun, gezi_duraklari: [...(gun.gezi_duraklari ?? [])].sort((a, b) => a.sira - b.sira) }));
      return g;
    },
  });
}

/** #143: gezi kaç kez seyahate alındı (kapak rozeti, yazar satırı); yayında değilse 0. */
export function useGeziAlinma(geziId: string | undefined) {
  return useQuery({
    queryKey: ['icerik', 'gezi-alinma', geziId],
    enabled: !!geziId,
    staleTime: 60 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('gezi_alinma_sayisi', { p_gezi: geziId! });
      if (error) throw error;
      return typeof data === 'number' ? data : 0;
    },
  });
}

/** Seçili Google şehrini yayınlı bir şehirle eşleştir: ad eşitliği ya da merkeze 25 km. */
export function sehirEslestir(sehirler: Sehir[] | undefined, secim: { ad: string; lat: number | null; lng: number | null } | null): Sehir | undefined {
  if (!sehirler || !secim) return undefined;
  const ad = secim.ad.trim().toLocaleLowerCase('tr');
  const adla = sehirler.find((s) => s.ad.toLocaleLowerCase('tr') === ad);
  if (adla) return adla;
  // #318: seyahat koordinatı boşaldıysa yalnız adla eşleşir.
  const { lat, lng } = secim;
  if (lat === null || lng === null) return undefined;
  // #205 Parça 1: şehrin konumu boşaldıysa (gece temizliği) yalnız adla eşleşir.
  return sehirler.find((s) => konumVar(s) && Math.hypot((s.lat - lat) * 111, (s.lng - lng) * 111 * Math.cos((lat * Math.PI) / 180)) <= 25);
}

const cozulen = new Map<string, Promise<string | null>>();
/** #118: çözülemeyen satırların sebebi (kullanıcıya söylenir: "Google'da bulunamadı" / sunucu hatası). */
const cozumSebepleri = new Map<string, string>();
export function cozumSebebi(id: string): string | null {
  return cozumSebepleri.get(id) ?? null;
}

/**
 * İçerik satırının (yer ya da gezi durağı) Google place_id'si: backoffice doldurmadıysa adıyla Autocomplete'ten ilk öneri
 * (konuma yanlı). Yalnız bellekte tutulur (PRD §7: Google kimliği içerik tablosuna istemciden yazılmaz).
 */
/**
 * #118 kök nedeni: oturum anahtarı `icerik-<uuid>` (43 karakter) Google'ın 36 karakter sınırını aşıyordu → her çözüm 400 ile
 * düşüyor, istemci sessizce "bulunamadı" sayıyordu. Artık 32 karakterlik anahtar; boş sonuçta sunucu Text Search dener;
 * hata/boşluk sebebi `cozumSebebi` ile ekrana taşınır ve iz bırakılır. Boş sonuç önbelleğe alınmaz (yeniden denenir).
 * Çözülen kimlik cihazda 7 gün saklanır (AsyncStorage, #113); backoffice `place_id`'yi doldurunca (#106) bu yol kullanılmaz.
 */
const COZUM_ONEKI = 'icerik-place-id:';
const COZUM_OMRU_MS = 7 * 24 * 60 * 60 * 1000;

async function kayitliCozum(id: string): Promise<string | null | undefined> {
  try {
    const ham = await AsyncStorage.getItem(COZUM_ONEKI + id);
    if (!ham) return undefined;
    const { place_id, zaman } = JSON.parse(ham) as { place_id: string; zaman: number };
    if (!place_id || Date.now() - zaman > COZUM_OMRU_MS) return undefined;
    return place_id;
  } catch {
    return undefined;
  }
}

function cozumuSakla(id: string, place_id: string) {
  AsyncStorage.setItem(COZUM_ONEKI + id, JSON.stringify({ place_id, zaman: Date.now() })).catch(() => {});
}

export function icerikPlaceId(satir: { id: string; place_id: string | null; ad: string; lat: number | null; lng: number | null }, sehirAdi: string): Promise<string | null> {
  if (satir.place_id) return Promise.resolve(satir.place_id);
  let p = cozulen.get(satir.id);
  if (!p) {
    p = kayitliCozum(satir.id)
      .then(async (kayitli) => {
        if (kayitli) return kayitli;
        const oneriler = await otomatikTamamla({ girdi: `${satir.ad}, ${sehirAdi}`, oturum: yeniOturumJetonu(), merkez: aramaMerkezi(satir, 5000), aramaYedegi: true });
        const pid = oneriler[0]?.place_id ?? null;
        if (!pid) {
          cozumSebepleri.set(satir.id, 'bulunamadi');
          cozulen.delete(satir.id);
          izBirak('icerik', `place_id yok: ${satir.ad}`);
        } else {
          cozumSebepleri.delete(satir.id);
          cozumuSakla(satir.id, pid);
        }
        return pid;
      })
      .catch(async (e) => {
        const sebep = await fonksiyonHatasi(e);
        cozumSebepleri.set(satir.id, sebep);
        cozulen.delete(satir.id);
        izBirak('icerik', `place_id çözümü hata: ${satir.ad} — ${sebep}`, 'error');
        return null;
      });
    cozulen.set(satir.id, p);
  }
  return p;
}

/** #98 uyumluluk: rehber yeri için (şehir adı). */
export function yerPlaceId(yer: Yer, sehir: { ad: string }): Promise<string | null> {
  return icerikPlaceId(yer, sehir.ad);
}

// ---------------------------------------------------------------- kaydedilenler (#97 KK B3, #100)

export function useKaydedilenler() {
  const { session } = useOturum();
  return useQuery({
    queryKey: ['kaydedilenler', session?.user.id],
    enabled: !!session,
    queryFn: async () => {
      const { data, error } = await supabase.from('kaydedilenler').select('tur, hedef_id, created_at').order('created_at', { ascending: false });
      if (error) throw error;
      return data as Kaydedilen[];
    },
  });
}

/** Kalp aç/kapat (iyimser güncelleme). */
export function useKaydet() {
  const { session } = useOturum();
  const qc = useQueryClient();
  const anahtar = ['kaydedilenler', session?.user.id];
  return useMutation({
    mutationFn: async ({ tur, hedef_id, kayitli }: { tur: KaydedilenTuru; hedef_id: string; kayitli: boolean }) => {
      if (!session) throw new Error('oturum yok');
      const { error } = kayitli
        ? await supabase.from('kaydedilenler').delete().match({ user_id: session.user.id, tur, hedef_id })
        : await supabase.from('kaydedilenler').insert({ user_id: session.user.id, tur, hedef_id });
      if (error && error.code !== '23505') throw error;
    },
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: anahtar });
      const onceki = qc.getQueryData<Kaydedilen[]>(anahtar) ?? [];
      qc.setQueryData<Kaydedilen[]>(anahtar, v.kayitli ? onceki.filter((k) => !(k.tur === v.tur && k.hedef_id === v.hedef_id)) : [{ tur: v.tur, hedef_id: v.hedef_id, created_at: new Date().toISOString() }, ...onceki]);
      return { onceki };
    },
    onError: (_e, _v, ctx) => {
      if (ctx) qc.setQueryData(anahtar, ctx.onceki);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: anahtar }),
  });
}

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

/** #100 A: kalp bırakılan geziler (kimlik listesiyle; yayınlı olmayan düşer). */
export function useGezilerIle(ids: string[], { oncekiniTut = false }: { oncekiniTut?: boolean } = {}) {
  const suz = useYayinSuzgeci();
  return useQuery({
    queryKey: ['icerik', 'geziler', 'ile', [...ids].sort().join(','), ...yayinAnahtari(suz)],
    enabled: ids.length > 0,
    // #411: Kaydettiklerim'de ♥ ile çıkarınca anahtar değişir; önceki liste tutulur, yükleme göstergesi yanıp sönmez.
    placeholderData: oncekiniTut ? keepPreviousData : undefined,
    staleTime: GUN_MS,
    queryFn: async () => {
      // #395 KK2: kapaksız kartın tonu için `amaclar`.
      let q = supabase.from('geziler').select(`${geziAlanlari(suz)}, amaclar`).in('id', ids);
      if (suz) q = geziYayinda(q);
      const { data, error } = await q;
      if (error) throw error;
      return data as unknown as Gezi[];
    },
  });
}

/** #100 A: kalp bırakılan yerler (şehir adıyla). */
export function useYerlerIle(ids: string[], { oncekiniTut = false }: { oncekiniTut?: boolean } = {}) {
  const suz = useYayinSuzgeci();
  return useQuery({
    queryKey: ['icerik', 'yerler', 'ile', [...ids].sort().join(','), ...yayinAnahtari(suz)],
    enabled: ids.length > 0,
    // #411: Kaydettiklerim'de ♥ ile çıkarınca anahtar değişir; önceki liste tutulur, yükleme göstergesi yanıp sönmez.
    placeholderData: oncekiniTut ? keepPreviousData : undefined,
    staleTime: GUN_MS,
    queryFn: async () => {
      let q = supabase.from('yerler').select(`${YER_ALANLARI}, ${sehirGommesi('ad, slug, lat, lng', suz)}`).in('id', ids);
      if (suz) q = yerYayinda(q);
      const { data, error } = await q;
      if (error) throw error;
      return data as unknown as (Yer & { sehirler: { ad: string; slug: string; lat: number | null; lng: number | null } | null })[];
    },
  });
}

/** Rehber sorgusunun anahtarı (BO önizlemesi taslağı buraya yazar; `suz` false = BO). */
export const rehberAnahtari = (sehirId: string | undefined, suz: boolean) => ['icerik', 'rehber', sehirId, ...yayinAnahtari(suz)];

/** #100 B: şehrin rehber bölümleri (sıra ile); boş dizi = rehber yok (Keşfet'te hap çıkmaz). */
export function useSehirRehberi(sehirId: string | undefined) {
  const suz = useYayinSuzgeci();
  return useQuery({
    queryKey: rehberAnahtari(sehirId, suz),
    enabled: !!sehirId,
    staleTime: GUN_MS,
    queryFn: async () => {
      let q = supabase.from('sehir_rehberi').select(suz ? `id, sehir_id, bolum, baslik, ozet, yazi_md, sira, ${sehirGommesi('id', true)}` : 'id, sehir_id, bolum, baslik, ozet, yazi_md, sira')
        .eq('sehir_id', sehirId!)
        // #156: gizli bölüm uygulamada yok (admin politikası onu da döndürür; Önizle de bu sorguyu kullanır).
        .eq('gizli', false);
      // #881: şehri yayında değilse rehber de yok (admin de).
      if (suz) q = q.eq('sehirler.yayin', true);
      const { data, error } = await q.order('sira');
      if (error) throw error;
      return (data as unknown as (SehirRehberi & { sehirler?: unknown })[]).map(({ sehirler: _s, ...r }) => r as SehirRehberi);
    },
  });
}

/** #100 KK4: mekan panelinin Rehber sekmesi — `yerler.rehber_md` (place_id eşleşmesi); yoksa null. */
export function useYerRehberi(placeId: string | undefined) {
  const suz = useYayinSuzgeci();
  return useQuery({
    queryKey: ['icerik', 'yer-rehber', placeId, ...yayinAnahtari(suz)],
    enabled: !!placeId,
    staleTime: GUN_MS,
    queryFn: async () => {
      let q = supabase.from('yerler').select(`id, ad, rehber_md, kapak_url, kapak_atif, ${sehirGommesi('ad', suz)}`).eq('place_id', placeId!);
      if (suz) q = yerYayinda(q);
      const { data, error } = await q.limit(1).maybeSingle();
      if (error) throw error;
      return (data as unknown as { id: string; ad: string; rehber_md: string | null; kapak_url: string | null; kapak_atif: unknown; sehirler: { ad: string } | null } | null) ?? null;
    },
  });
}
