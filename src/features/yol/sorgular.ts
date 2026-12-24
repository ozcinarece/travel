// #737 Parça 2: "Nasıl gidelim?" — Supabase sorguları. Fiyatlar ve oylar bizim tablolarımız (`yol_ayarlari`, `yol_ciftleri`,
// `yol_oylari`); araç yolu route-legs Edge Function'ının `yol` işleminden (Routes DRIVE, sunucuda şehir çifti başına 30 gün
// önbellek; istemci Routes'a gitmez, KK3). Taslak harcama `harcama_taslak_ekle`, kesinleştirme `harcama_kesinlestir` RPC'leri.
//
// Yayın güvenliği: bu JS, Parça 1'in migration'ı canlıya gitmeden telefona ulaşabilir. Tablo yoksa (PostgREST 42P01 /
// PGRST205) `useYolHazir` false döner ve hiçbir giriş görünmez; mevcut ekranların sorgularına yeni sütun ya da süzgeç eklenmez.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';

import { harcamaAnahtari, harcamaListesiniBekle } from '@/features/harcama/sorgular';
import { GunlukSinir, birKezDene, hataDurumu } from '@/features/yerler/api';
import { YOL_CIFTI_ALANLARI, type YolAyarlari, type YolCifti } from '@/features/yonetim/yolFiyat';
import { useOturum } from '@/lib/oturum';
import { supabase } from '@/lib/supabase';

import { evSehriAnahtari } from './evSehri';
import { kisiSiniri, type Kalkis, type Mesafe, type YolOyu, type YolSecenegi } from './hesap';
import { yolOlayiYaz } from './olay';

export const yolAyarAnahtari = ['yol', 'ayarlar'] as const;
export const yolCiftAnahtari = ['yol', 'ciftler'] as const;
export const yolOyAnahtari = (seyahatId: string | undefined) => ['yol-oylari', seyahatId] as const;
export const yolMesafeAnahtari = (seyahatId: string | undefined, kalkis: string | undefined) => ['yol-mesafe', seyahatId, kalkis] as const;

const SAAT = 60 * 60 * 1000;

/** Tablo / görünüm / fonksiyon sunucuda yok (migration henüz gitmedi): yeniden denenmez, giriş gizlenir. */
export function yolTablosuYok(e: unknown): boolean {
  const kod = (e as { code?: unknown } | null)?.code;
  return kod === '42P01' || kod === '42883' || kod === 'PGRST205' || kod === 'PGRST202' || kod === 'PGRST204';
}

const yenidenDene = (n: number, e: unknown) => !yolTablosuYok(e) && n < 2;

export function useYolAyarlari() {
  const { session } = useOturum();
  return useQuery({
    queryKey: yolAyarAnahtari,
    enabled: !!session,
    staleTime: 6 * SAAT,
    // Seyahat sayfası her açılışta sorar; okunamazsa (tablo yok, hata) yeniden denenmez, giriş gizli kalır. Bağlantı dönünce ya da
    // sayfa yeniden açılınca yine sorulur.
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.from('yol_ayarlari').select('benzin_kurus, tuketim_l_100km, guncellendi').maybeSingle();
      if (error) throw error;
      return (data as YolAyarlari | null) ?? null;
    },
  });
}

/**
 * KK1 bekçisi: yol ayarları okunabiliyorsa true. Tablo yoksa, satır yoksa ya da okuma hata verdiyse (ve elde önceki bir değer
 * yoksa) false: "Nasıl gidelim?" girişi görünmez.
 */
export function useYolHazir(): boolean {
  const q = useYolAyarlari();
  return yolHazirMi(q);
}

export function yolHazirMi(q: { data: YolAyarlari | null | undefined; isError: boolean; error: unknown }): boolean {
  if (q.isError && yolTablosuYok(q.error)) return false;
  return !!q.data;
}

export function useYolCiftleri() {
  const { session } = useOturum();
  return useQuery({
    queryKey: yolCiftAnahtari,
    enabled: !!session,
    staleTime: 6 * SAAT,
    retry: yenidenDene,
    queryFn: async () => {
      const { data, error } = await supabase.from('yol_ciftleri').select(YOL_CIFTI_ALANLARI);
      if (error) throw error;
      return (data ?? []) as YolCifti[];
    },
  });
}

export type MesafeCevabi = { yol: Mesafe | null; eksik?: boolean; ayni_sehir?: boolean };

/**
 * KK3: kalkış şehrinden seyahatin şehrine araç yolu. Sunucu şehir çifti başına Google'a bir kez gider (30 gün önbellek); istemci
 * aynı çifti oturumda bir kez sorar (24 sa). Varış şehri sunucuda seyahatten okunur.
 */
export function useYolMesafesi(seyahatId: string | undefined, kalkisPlaceId: string | undefined) {
  const { session } = useOturum();
  return useQuery({
    queryKey: yolMesafeAnahtari(seyahatId, kalkisPlaceId),
    enabled: !!session && !!seyahatId && !!kalkisPlaceId,
    staleTime: 24 * SAAT,
    gcTime: 24 * SAAT,
    // #759 KK5: günlük `yol` sınırı (429) yeniden denenmez; ekranda kendi metni çıkar.
    retry: birKezDene,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke<MesafeCevabi>('route-legs', { body: { trip_id: seyahatId, yol: { kalkis_place_id: kalkisPlaceId } } });
      if (error) throw hataDurumu(error) === 429 ? new GunlukSinir() : error;
      return data ?? { yol: null, eksik: true };
    },
  });
}

// ---------------------------------------------------------------- oylar (KK8)

export function useYolOylari(seyahatId: string | undefined, etkin = true) {
  const { session } = useOturum();
  return useQuery({
    queryKey: yolOyAnahtari(seyahatId),
    enabled: !!session && !!seyahatId && etkin,
    staleTime: 15 * 1000,
    retry: yenidenDene,
    queryFn: async () => {
      const { data, error } = await supabase.from('yol_oylari').select('user_id, secenek, updated_at').eq('trip_id', seyahatId!);
      if (error) throw error;
      return (data ?? []) as YolOyu[];
    },
  });
}

/**
 * KK8: oy gerçek zamanlı. Ayrı kanal (seyahat kanalına eklenmez): tablo yayında yoksa ana kanalın aboneliği bozulmasın. Yalnız
 * yol ekranı açıkken ve yol hazırken.
 */
export function useYolCanli(seyahatId: string | undefined, etkin: boolean, kanalOneki = 'yol') {
  const qc = useQueryClient();
  const { session } = useOturum();
  useEffect(() => {
    if (!seyahatId || !session || !etkin) return;
    const kanal = supabase
      // #780: sohbet ayrı önek kullanır; aynı adlı kanal paylaşılır ve yol ekranı kapanınca sohbetinki de kapanırdı.
      .channel(`${kanalOneki}:${seyahatId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'yol_oylari', filter: `trip_id=eq.${seyahatId}` }, () => {
        void qc.invalidateQueries({ queryKey: yolOyAnahtari(seyahatId) });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(kanal);
    };
  }, [seyahatId, session, etkin, qc, kanalOneki]);
}

/**
 * KK8: oy ver / taşı (upsert; üye başına tek oy). KK10: gezideki ilk oyda sohbete "Nasıl gidelim?" kartı sunucuda düşer
 * (`yol_oylari` ekleme tetikleyicisi, seyahat başına bir kez); istemci kart yazmaz. İlk oyda sohbet yenilenir.
 * #795 KK2: oy yazılınca `yol_oy` olayı ({ tur: seçenek, kisi }). `kisi` verilmezse ekranın varsayılanı (üye sayısı, 1–12).
 */
export function useYolOyVer(seyahatId: string) {
  const qc = useQueryClient();
  const { session } = useOturum();
  return useMutation({
    mutationFn: async ({ secenek, kisi }: { secenek: YolSecenegi; ilkOy: boolean; kisi?: number }) => {
      const { error } = await supabase
        .from('yol_oylari')
        .upsert({ trip_id: seyahatId, user_id: session!.user.id, secenek, updated_at: new Date().toISOString() }, { onConflict: 'trip_id,user_id' });
      if (error) throw error;
      const uyeSayisi = qc.getQueryData<unknown[]>(['uyeler', seyahatId])?.length ?? 1;
      void yolOlayiYaz('yol_oy', seyahatId, { tur: secenek, kisi: kisi ?? kisiSiniri(uyeSayisi) });
    },
    onMutate: ({ secenek }) => {
      const ben = session?.user.id;
      if (!ben) return;
      qc.setQueryData<YolOyu[]>(yolOyAnahtari(seyahatId), (eski) => {
        const digerleri = (eski ?? []).filter((o) => o.user_id !== ben);
        return [...digerleri, { user_id: ben, secenek, updated_at: new Date().toISOString() }];
      });
    },
    onSettled: (_v, _e, girdi) => {
      void qc.invalidateQueries({ queryKey: yolOyAnahtari(seyahatId) });
      if (girdi.ilkOy) void qc.invalidateQueries({ queryKey: ['mesajlar', seyahatId] });
    },
  });
}

/** KK11: araba dışı seçenekte sohbete düz mesaj ("Trenle gidiyoruz"). */
export function useYolMesaji(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (metin: string) => {
      const { error } = await supabase.from('mesajlar').insert({ trip_id: seyahatId, tur: 'metin', metin });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['mesajlar', seyahatId] }),
  });
}

// ---------------------------------------------------------------- taslak harcama (KK14–KK15)

/**
 * KK14: "Taslağı ekle" → `harcama_taslak_ekle` (kategori ulaşım, ödeyen = sürücü, arabadakilere eşit). #795 KK2: eklenince
 * `yol_taslak` olayı ({ tur: araba, kisi: arabadakiler }); açıklama ve tutar olaya yazılmaz.
 */
export function useTaslakEkle(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (g: { aciklama: string; tl_kurus: number; odeyen: string; kisiler: string[] }) => {
      const { data, error } = await supabase.rpc('harcama_taslak_ekle', {
        p_trip_id: seyahatId,
        p_aciklama: g.aciklama,
        p_tl_kurus: g.tl_kurus,
        p_odeyen: g.odeyen,
        p_kisiler: g.kisiler,
      });
      if (error) throw error;
      void yolOlayiYaz('yol_taslak', seyahatId, { tur: 'araba', kisi: g.kisiler.length });
      return data as string;
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: harcamaAnahtari(seyahatId) });
      void qc.invalidateQueries({ queryKey: ['degisiklikler', seyahatId] });
    },
  });
}

/** KK15: yalnız sürücü gerçek tutarı yazar; paylar aynı kişilere eşit bölünür ve harcama bakiyeye girer. */
export function useTaslakKesinlestir(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    // #1496 KK3: çevrimdışında duraklayıp süresiz dönmesin; istek denenir, düşerse mevcut "Kesinleştirilemedi" çıkar.
    networkMode: 'always',
    mutationFn: async (g: { id: string; tl_kurus: number }) => {
      const { error } = await supabase.rpc('harcama_kesinlestir', { p_id: g.id, p_tl_kurus: g.tl_kurus });
      if (error) throw error;
    },
    // #1496 KK1 (#1494 deseni): liste yeniden çekilmeden (en çok 3 sn) mutasyon bitmez; "Harcama kesinleşti" ve kapanma
    // yeni tutar önbellekteyken ("Senin durumun", Toplam güncel). Bu sırada isPending sürer, Kesinleştir kapalı kalır.
    onSuccess: () => harcamaListesiniBekle(qc, seyahatId),
    onSettled: (_veri, hata) => {
      if (hata) void qc.invalidateQueries({ queryKey: harcamaAnahtari(seyahatId) });
      void qc.invalidateQueries({ queryKey: ['degisiklikler', seyahatId] });
    },
  });
}

// ---------------------------------------------------------------- ev şehri (KK2)

/**
 * KK2: kalkış = ekranı açan üyenin ev şehri. Profilde ev şehri alanı yok (v1'de migration eklenmedi): ilk açılışta sorulur ve
 * cihazda kişiye bağlı tutulur (Google place_id + şehir adı; place_id süresiz saklanabilir). Okunamazsa yeniden sorulur.
 */
export { evSehriAnahtari } from './evSehri';

export function evSehriCoz(ham: string | null): Kalkis | null {
  if (!ham) return null;
  try {
    const v = JSON.parse(ham) as Partial<Kalkis>;
    return typeof v.place_id === 'string' && /^[A-Za-z0-9_-]{10,255}$/.test(v.place_id) && typeof v.ad === 'string' && v.ad.trim()
      ? { place_id: v.place_id, ad: v.ad.trim() }
      : null;
  } catch {
    return null;
  }
}

/** React Query anahtarı: ev şehri tek ortak kaynaktan okunur (gezi sayfasındaki giriş ile yol ekranı aynı değeri görür, KK1). */
export const evSehriSorguAnahtari = (uid: string | undefined) => ['yol-ev-sehri', uid] as const;

export function useEvSehri(): { evSehri: Kalkis | null; yuklendi: boolean; kaydet: (k: Kalkis) => void } {
  const qc = useQueryClient();
  const { session } = useOturum();
  const uid = session?.user.id;
  const q = useQuery({
    queryKey: evSehriSorguAnahtari(uid),
    enabled: !!uid,
    // Cihazdan okunur: çevrimdışında da çalışsın; değer yalnız `kaydet` ile değişir.
    networkMode: 'always',
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      try {
        return evSehriCoz(await AsyncStorage.getItem(evSehriAnahtari(uid!)));
      } catch {
        return null;
      }
    },
  });
  const kaydet = useCallback(
    (k: Kalkis) => {
      if (!uid) return;
      qc.setQueryData(evSehriSorguAnahtari(uid), k);
      void AsyncStorage.setItem(evSehriAnahtari(uid), JSON.stringify(k)).catch(() => undefined);
    },
    [qc, uid],
  );
  return { evSehri: q.data ?? null, yuklendi: q.isSuccess, kaydet };
}
