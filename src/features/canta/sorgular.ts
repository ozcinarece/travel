// #800 Çanta v20 Parça 1: Supabase sorguları — eşya listesi (yalnız sahibine), kullanıcının kategorileri, gezinin türü
// (trips.canta_turleri, üyeler) ve kişisel çanta maddeleri (yalnız sahibine; RLS). Google ya da AI isteği yok. Madde ve eşya
// adları olaylar'a, loglara ve Sentry'ye yazılmaz (Maliyet-Güvenlik, #755).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useOturum } from '@/lib/oturum';
import { supabase } from '@/lib/supabase';

import { adAnahtari, baslangicListesi, type CantaMaddesi, type Esya, type KategoriSecimi, type OzelKategori } from './canta';

const ESYA_ALANLARI = 'id, ad, kategori, kategori_id, etiketler, created_at';
const MADDE_ALANLARI = 'id, trip_id, kapsam, sahip_id, ad, kategori, kategori_id, cantada, getiren_id, esya_id, created_at';

export const esyaAnahtari = (uid: string | undefined) => ['esyalar', uid] as const;
export const kategoriAnahtari = (uid: string | undefined) => ['esya-kategorileri', uid] as const;
export const turAnahtari = (seyahatId: string | undefined) => ['canta-turu', seyahatId] as const;
export const cantaAnahtari = (seyahatId: string | undefined, uid: string | undefined) => ['canta', seyahatId, uid] as const;

async function esyalariOku(): Promise<Esya[]> {
  const { data, error } = await supabase.from('esyalar').select(ESYA_ALANLARI).order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as Esya[];
}

/**
 * KK2: eşya listesi. Liste boşsa başlangıç listesi bir kez yüklenir (`esya_listesi_baslat`: kullanıcı başına bir kez; iki cihaz
 * aynı anda açsa da çiftlenmez, kullanıcı sonradan hepsini silerse geri gelmez).
 */
export function useEsyalar() {
  const { session } = useOturum();
  const uid = session?.user.id;
  return useQuery({
    queryKey: esyaAnahtari(uid),
    enabled: !!uid,
    queryFn: async () => {
      const esyalar = await esyalariOku();
      if (esyalar.length > 0) return esyalar;
      const { data, error } = await supabase.rpc('esya_listesi_baslat', { p_esyalar: baslangicListesi() });
      if (error) throw error;
      return (data as number) > 0 ? esyalariOku() : esyalar;
    },
  });
}

export function useOzelKategoriler() {
  const { session } = useOturum();
  const uid = session?.user.id;
  return useQuery({
    queryKey: kategoriAnahtari(uid),
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase.from('esya_kategorileri').select('id, ad').order('created_at', { ascending: true });
      if (error) throw error;
      return (data ?? []) as OzelKategori[];
    },
  });
}

/** KK4 "+ Yeni": kategori ekler; aynı ad (büyük/küçük harf farkıyla) varsa onu döndürür. */
export function useKategoriEkle() {
  const { session } = useOturum();
  const uid = session?.user.id;
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ad: string): Promise<OzelKategori> => {
      const temiz = ad.trim().replace(/\s+/g, ' ');
      const { data, error } = await supabase.from('esya_kategorileri').insert({ ad: temiz }).select('id, ad').single();
      if (!error) return data as OzelKategori;
      if (error.code !== '23505') throw error;
      // Kullanıcı başına en çok 50 kategori: hepsi okunur, aynı ad istemcide bulunur.
      const { data: hepsi, error: e2 } = await supabase.from('esya_kategorileri').select('id, ad');
      if (e2) throw e2;
      const var_ = ((hepsi ?? []) as OzelKategori[]).find((k) => adAnahtari(k.ad) === adAnahtari(temiz));
      if (!var_) throw error;
      return var_;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: kategoriAnahtari(uid) }),
  });
}

export type EsyaGirdisi = { id: string | null; ad: string; etiketler: string[] } & KategoriSecimi;

/** KK3/KK4: eşyayı ekler (id yok) ya da düzenler; kaydedilen eşyayı döndürür. */
export function useEsyaKaydet() {
  const { session } = useOturum();
  const uid = session?.user.id;
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...alanlar }: EsyaGirdisi): Promise<Esya> => {
      const satir: { ad: string; etiketler: string[]; kategori: string | null; kategori_id: string | null } = { ...alanlar, ad: alanlar.ad.trim() };
      const sorgu = id ? supabase.from('esyalar').update(satir).eq('id', id) : supabase.from('esyalar').insert(satir);
      const { data, error } = await sorgu.select(ESYA_ALANLARI).single();
      if (error) throw error;
      return data as Esya;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: esyaAnahtari(uid) }),
  });
}

/** KK3: eşyayı siler (kaydırınca ya da düzenle sayfasında "Sil"); listeden hemen düşer. */
export function useEsyaSil() {
  const { session } = useOturum();
  const uid = session?.user.id;
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('esyalar').delete().eq('id', id);
      if (error) throw error;
    },
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: esyaAnahtari(uid) });
      const once = qc.getQueryData<Esya[]>(esyaAnahtari(uid));
      qc.setQueryData<Esya[]>(esyaAnahtari(uid), (x) => x?.filter((e) => e.id !== id));
      return { once };
    },
    onError: (_h, _id, baglam) => {
      if (baglam?.once) qc.setQueryData(esyaAnahtari(uid), baglam.once);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: esyaAnahtari(uid) }),
  });
}

/** KK5: gezinin türü (etiket dizisi); bütün üyeler aynı seçimi görür. */
export function useCantaTuru(seyahatId: string | undefined) {
  const { session } = useOturum();
  return useQuery({
    queryKey: turAnahtari(seyahatId),
    enabled: !!session && !!seyahatId,
    queryFn: async () => {
      const { data, error } = await supabase.from('trips').select('canta_turleri').eq('id', seyahatId!).single();
      if (error) throw error;
      return ((data as { canta_turleri: string[] | null }).canta_turleri ?? []) as string[];
    },
  });
}

export function useCantaTuruKaydet(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (turler: string[]) => {
      const { error } = await supabase.from('trips').update({ canta_turleri: turler }).eq('id', seyahatId);
      if (error) throw error;
    },
    onMutate: (turler) => qc.setQueryData(turAnahtari(seyahatId), turler),
    onSettled: () => qc.invalidateQueries({ queryKey: turAnahtari(seyahatId) }),
  });
}

/** KK6: benim çantam — bu gezideki kişisel maddelerim (eklenme sırasıyla). */
export function useCantam(seyahatId: string | undefined) {
  const { session } = useOturum();
  const uid = session?.user.id;
  return useQuery({
    queryKey: cantaAnahtari(seyahatId, uid),
    enabled: !!uid && !!seyahatId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('canta_maddeleri')
        .select(MADDE_ALANLARI)
        .eq('trip_id', seyahatId!)
        .eq('kapsam', 'kisisel')
        .eq('sahip_id', uid!)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return (data ?? []) as CantaMaddesi[];
    },
  });
}

export type MaddeGirdisi = { ad: string; esya_id: string | null } & KategoriSecimi;

/** KK5/KK6: çantama madde ekler (listeden doldur ya da "Eşya ekle"). */
export function useMaddeleriEkle(seyahatId: string) {
  const { session } = useOturum();
  const uid = session?.user.id;
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (maddeler: MaddeGirdisi[]) => {
      if (!uid) throw new Error('oturum yok');
      if (maddeler.length === 0) return;
      const { error } = await supabase
        .from('canta_maddeleri')
        .insert(maddeler.map((m) => ({ trip_id: seyahatId, kapsam: 'kisisel', sahip_id: uid, ad: m.ad.trim(), kategori: m.kategori, kategori_id: m.kategori_id, esya_id: m.esya_id })));
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: cantaAnahtari(seyahatId, uid) }),
  });
}

function useCantaDegisikligi<D>(seyahatId: string, yaz: (d: D) => Promise<void>, yerel: (maddeler: CantaMaddesi[], d: D) => CantaMaddesi[]) {
  const { session } = useOturum();
  const uid = session?.user.id;
  const qc = useQueryClient();
  const anahtar = cantaAnahtari(seyahatId, uid);
  return useMutation({
    mutationFn: yaz,
    onMutate: async (d: D) => {
      await qc.cancelQueries({ queryKey: anahtar });
      const once = qc.getQueryData<CantaMaddesi[]>(anahtar);
      if (once) qc.setQueryData<CantaMaddesi[]>(anahtar, yerel(once, d));
      return { once };
    },
    onError: (_h, _d, baglam) => {
      if (baglam?.once) qc.setQueryData(anahtar, baglam.once);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: anahtar }),
  });
}

/** KK6: onay dairesi — "çantada" işaretini koyar/kaldırır (hemen görünür, hata olursa geri döner). */
export function useMaddeIsaretle(seyahatId: string) {
  return useCantaDegisikligi<{ id: string; cantada: boolean }>(
    seyahatId,
    async ({ id, cantada }) => {
      const { error } = await supabase.from('canta_maddeleri').update({ cantada }).eq('id', id);
      if (error) throw error;
    },
    (maddeler, { id, cantada }) => maddeler.map((m) => (m.id === id ? { ...m, cantada } : m)),
  );
}

/** KK6: kaydırınca "Bu geziden çıkar" (profildeki eşya listesi değişmez). */
export function useMaddeCikar(seyahatId: string) {
  return useCantaDegisikligi<string>(
    seyahatId,
    async (id) => {
      const { error } = await supabase.from('canta_maddeleri').delete().eq('id', id);
      if (error) throw error;
    },
    (maddeler, id) => maddeler.filter((m) => m.id !== id),
  );
}
