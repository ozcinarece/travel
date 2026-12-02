// #800 Çanta v20 Parça 1: Supabase sorguları — eşya listesi (yalnız sahibine), kullanıcının kategorileri, gezinin türü
// (trips.canta_turleri, üyeler) ve kişisel çanta maddeleri (yalnız sahibine; RLS). Google ya da AI isteği yok. Madde ve eşya
// adları olaylar'a, loglara ve Sentry'ye yazılmaz (Maliyet-Güvenlik, #755).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { useOturum } from '@/lib/oturum';
import { supabase } from '@/lib/supabase';

import { adAnahtari, baslangicListesi, type CantaMaddesi, type Esya, type KategoriSecimi, type OzelKategori } from './canta';
import { sonYazilanKazanir } from './sonYazilanKazanir';

const ESYA_ALANLARI = 'id, ad, kategori, kategori_id, etiketler, created_at';
const MADDE_ALANLARI = 'id, trip_id, kapsam, sahip_id, ad, kategori, kategori_id, cantada, getiren_id, esya_id, created_at';

export const esyaAnahtari = (uid: string | undefined) => ['esyalar', uid] as const;
export const kategoriAnahtari = (uid: string | undefined) => ['esya-kategorileri', uid] as const;
export const turAnahtari = (seyahatId: string | undefined) => ['canta-turu', seyahatId] as const;
export const cantaAnahtari = (seyahatId: string | undefined, uid: string | undefined) => ['canta', seyahatId, uid] as const;
export const doldurmaAnahtari = (seyahatId: string | undefined, uid: string | undefined) => ['canta-doldurma', seyahatId, uid] as const;

async function esyalariOku(): Promise<Esya[]> {
  const { data, error } = await supabase.from('esyalar').select(ESYA_ALANLARI).order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as Esya[];
}

/**
 * KK2: eşya listesi. Liste boşsa başlangıç listesi bir kez yüklenir (`esya_listesi_baslat`: kullanıcı başına bir kez; iki cihaz
 * aynı anda açsa da çiftlenmez, kullanıcı sonradan hepsini silerse geri gelmez).
 */
/** `etkin` false iken okunmaz (#869: arkadaşın profilinde Çantam sekmesi ve sayısı yok). */
export function useEsyalar(etkin = true) {
  const { session } = useOturum();
  const uid = session?.user.id;
  return useQuery({
    queryKey: esyaAnahtari(uid),
    enabled: !!uid && etkin,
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

/**
 * #822 KK4: tür yazımı sırayla; art arda dokunuşta son seçim yazılır. Ekran iyimser değeri hemen görür; bir yazım sürerken
 * yenisi gönderilmez, beklerken gelenlerden yalnız sonuncusu gider (`sonYazilanKazanir`). Sorgu yalnız sıra boşalınca yenilenir
 * (aradaki yenileme eski değeri geri getirmesin); son yazım düşerse `onError` ve yenileme iyimser değeri geri alır.
 */
export function useCantaTuruKaydet(seyahatId: string) {
  const qc = useQueryClient();
  // #826 KK3: sıra bir kez kurulur ve `seyahatId`'nin ilk değerini tutar; ekran gezi kimliğiyle (`key={id}`) yeniden kurulduğundan sorun yok.
  const [sira] = useState(() =>
    sonYazilanKazanir<string[]>(
      async (turler) => {
        const { error } = await supabase.from('trips').update({ canta_turleri: turler }).eq('id', seyahatId);
        if (error) throw error;
      },
      () => void qc.invalidateQueries({ queryKey: turAnahtari(seyahatId) }),
    ),
  );
  return {
    mutate: (turler: string[], secenek?: { onError?: () => void }) => {
      void qc.cancelQueries({ queryKey: turAnahtari(seyahatId) });
      qc.setQueryData(turAnahtari(seyahatId), turler);
      sira.yaz(turler, secenek?.onError);
    },
  };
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

/**
 * #806 KK3: "Listemden doldur" bu gezide bana kendiliğinden gösterildi mi (veritabanında bayrak, `canta_doldurma`; yalnız benim
 * satırım görünür). Gösterildiyse bir daha kendiliğinden gelmez; ⋯ menüsünden açılır.
 */
export function useDoldurmaGosterildi(seyahatId: string | undefined) {
  const { session } = useOturum();
  const uid = session?.user.id;
  return useQuery({
    queryKey: doldurmaAnahtari(seyahatId, uid),
    enabled: !!uid && !!seyahatId,
    queryFn: async () => {
      const { count, error } = await supabase.from('canta_doldurma').select('trip_id', { count: 'exact', head: true }).eq('trip_id', seyahatId!);
      if (error) throw error;
      return (count ?? 0) > 0;
    },
  });
}

/** #806 KK3: bayrağı yazar (ikinci yazım çakışmaz: `on conflict do nothing`). */
export function useDoldurmaGosterildiYaz(seyahatId: string) {
  const { session } = useOturum();
  const uid = session?.user.id;
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('canta_doldurma').upsert({ trip_id: seyahatId }, { onConflict: 'trip_id,user_id', ignoreDuplicates: true });
      if (error) throw error;
    },
    onMutate: () => qc.setQueryData(doldurmaAnahtari(seyahatId, uid), true),
    // #822 KK6: yazım düşerse iyimser bayrak geri alınır (sunucudaki değer yeniden okunur).
    onError: () => qc.invalidateQueries({ queryKey: doldurmaAnahtari(seyahatId, uid) }),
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

// ---------------------------------------------------------------- Parça 2: ortak liste (KK7–KK10)

export const ortakAnahtari = (seyahatId: string | undefined) => ['canta-ortak', seyahatId] as const;
export const ortakSayiAnahtari = (seyahatId: string | undefined) => ['canta-ortak-sayi', seyahatId] as const;

/** Ortak liste değişince liste ve menüdeki sayı birlikte yenilenir. */
function ortakYenile(qc: ReturnType<typeof useQueryClient>, seyahatId: string) {
  return Promise.all([qc.invalidateQueries({ queryKey: ortakAnahtari(seyahatId) }), qc.invalidateQueries({ queryKey: ortakSayiAnahtari(seyahatId) })]);
}

/**
 * KK10: seyahat menüsündeki "Çanta (N üstlenilmedi)" sayısı — yalnız sayım (satır gelmez). Realtime ve ortak liste
 * değişiklikleri yeniler.
 */
export function useUstlenilmediSayisi(seyahatId: string | undefined) {
  const { session } = useOturum();
  return useQuery({
    queryKey: ortakSayiAnahtari(seyahatId),
    enabled: !!session && !!seyahatId,
    queryFn: async () => {
      const { count, error } = await supabase
        .from('canta_maddeleri')
        .select('id', { count: 'exact', head: true })
        .eq('trip_id', seyahatId!)
        .eq('kapsam', 'ortak')
        .is('getiren_id', null);
      if (error) throw error;
      return count ?? 0;
    },
  });
}

/** "Ben getiririm" yarışı: madde bu arada başkası tarafından üstlenildi (`getiren_id`: o kişi; madde silindiyse null). */
export class UstlenildiHatasi extends Error {
  constructor(public getiren_id: string | null) {
    super('ustlenildi');
  }
}

/** KK7: gezinin ortak listesi (bütün üyeler görür; eklenme sırasıyla). Seyahat menüsündeki sayı da buradan (KK10). */
export function useOrtak(seyahatId: string | undefined) {
  const { session } = useOturum();
  return useQuery({
    queryKey: ortakAnahtari(seyahatId),
    enabled: !!session && !!seyahatId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('canta_maddeleri')
        .select(MADDE_ALANLARI)
        .eq('trip_id', seyahatId!)
        .eq('kapsam', 'ortak')
        .order('created_at', { ascending: true });
      if (error) throw error;
      return (data ?? []) as CantaMaddesi[];
    },
  });
}

/**
 * KK8: "Ortak listeye ekle" — ad ve getiren (üye ya da "Sonra" = boş). Sohbete satır düşmez (KK10: log_change yok). #869 KK9:
 * Hızlı ekle öntanımlı kategoriyi de yazar (ortak maddede özel kategori yok).
 */
export function useOrtakEkle(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ ad, getiren_id, kategori }: { ad: string; getiren_id: string | null; kategori?: string | null }) => {
      const { error } = await supabase
        .from('canta_maddeleri')
        .insert({ trip_id: seyahatId, kapsam: 'ortak', ad: ad.trim(), getiren_id, ...(kategori ? { kategori } : {}) });
      if (error) throw error;
    },
    onSettled: () => ortakYenile(qc, seyahatId),
  });
}

function useOrtakDegisikligi<D>(seyahatId: string, yaz: (d: D) => Promise<void>, yerel: (ortak: CantaMaddesi[], d: D) => CantaMaddesi[]) {
  const qc = useQueryClient();
  const anahtar = ortakAnahtari(seyahatId);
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
    onSettled: () => ortakYenile(qc, seyahatId),
  });
}

export type OrtakDegisikligi = { id: string; ad?: string; getiren_id?: string | null; cantada?: boolean };

/**
 * KK7/KK8/KK9: ortak madde — "Ben getiririm", devret ya da bırak (getiren), "Çantama koydum" (yalnız getiren; RLS), ad. Hemen
 * görünür, hata olursa geri döner. Getiren değişince "çantada" kalkar (veritabanı koruması; burada da).
 */
export function useOrtakGuncelle(seyahatId: string) {
  return useOrtakDegisikligi<OrtakDegisikligi>(
    seyahatId,
    async ({ id, ...alanlar }) => {
      const satir: { ad?: string; getiren_id?: string | null; cantada?: boolean } = { ...alanlar, ...(alanlar.ad !== undefined ? { ad: alanlar.ad.trim() } : {}) };
      const { error } = await supabase.from('canta_maddeleri').update(satir).eq('id', id);
      if (error) throw error;
    },
    (ortak, { id, ...alanlar }) =>
      ortak.map((m) => {
        if (m.id !== id) return m;
        const yeni = { ...m, ...alanlar };
        return alanlar.getiren_id !== undefined && alanlar.getiren_id !== m.getiren_id ? { ...yeni, cantada: false } : yeni;
      }),
  );
}

/**
 * KK7 "Ben getiririm": yalnız madde hâlâ üstlenilmemişse yazar (`getiren_id is null` koşullu). İki kişi aynı anda basarsa
 * ikincisinde satır dönmez: `UstlenildiHatasi` (o anki getirenle) atılır, liste yenilenir.
 */
export function useOrtakUstlen(seyahatId: string) {
  const { session } = useOturum();
  const uid = session?.user.id;
  return useOrtakDegisikligi<string>(
    seyahatId,
    async (id) => {
      if (!uid) throw new Error('oturum yok');
      const { data, error } = await supabase.from('canta_maddeleri').update({ getiren_id: uid }).eq('id', id).is('getiren_id', null).select('id');
      if (error) throw error;
      if ((data ?? []).length > 0) return;
      const { data: simdi } = await supabase.from('canta_maddeleri').select('getiren_id').eq('id', id).maybeSingle();
      throw new UstlenildiHatasi(((simdi as { getiren_id: string | null } | null)?.getiren_id ?? null) as string | null);
    },
    (ortak, id) => ortak.map((m) => (m.id === id ? { ...m, getiren_id: uid ?? null, cantada: false } : m)),
  );
}

/**
 * Ortak listede kaydırınca "Sil" (satır hemen düşer). #993 KK4: başkasının üstlendiğini yalnız getiren ya da gezi yöneticisi siler;
 * RLS izin vermezse silme hata vermez, 0 satır döner. Bu arada başkası üstlendiyse (liste eskiyse) satır dönmez:
 * `UstlenildiHatasi` (o anki getirenle) atılır, liste yenilenir. Satır zaten yoksa (başkası sildi) hata yok.
 */
export function useOrtakSil(seyahatId: string) {
  return useOrtakDegisikligi<string>(
    seyahatId,
    async (id) => {
      const { data, error } = await supabase.from('canta_maddeleri').delete().eq('id', id).select('id');
      if (error) throw error;
      if ((data ?? []).length > 0) return;
      const { data: simdi } = await supabase.from('canta_maddeleri').select('getiren_id').eq('id', id).maybeSingle();
      if (simdi) throw new UstlenildiHatasi(((simdi as { getiren_id: string | null }).getiren_id ?? null) as string | null);
    },
    (ortak, id) => ortak.filter((m) => m.id !== id),
  );
}

/**
 * KK9 "Başkasına ver" (kişisel madde): madde o kişi adına ortak listeye geçer, kişisel satır silinir — tek işlemde
 * (`canta_baskasina_ver`). Çantam ve ortak liste yenilenir.
 */
export function useBaskasinaVer(seyahatId: string) {
  const { session } = useOturum();
  const uid = session?.user.id;
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, getiren_id }: { id: string; getiren_id: string }) => {
      const { error } = await supabase.rpc('canta_baskasina_ver', { p_madde: id, p_getiren: getiren_id });
      if (error) throw error;
    },
    onMutate: async ({ id }) => {
      await qc.cancelQueries({ queryKey: cantaAnahtari(seyahatId, uid) });
      const once = qc.getQueryData<CantaMaddesi[]>(cantaAnahtari(seyahatId, uid));
      if (once) qc.setQueryData<CantaMaddesi[]>(cantaAnahtari(seyahatId, uid), once.filter((m) => m.id !== id));
      return { once };
    },
    onError: (_h, _d, baglam) => {
      if (baglam?.once) qc.setQueryData(cantaAnahtari(seyahatId, uid), baglam.once);
    },
    onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: cantaAnahtari(seyahatId, uid) }), ortakYenile(qc, seyahatId)]),
  });
}

/**
 * #869 KK8 "↗ Ortak": kişisel maddem ortak listeye benim adıma geçer, kişisel satır silinir — tek işlemde (`canta_ortaga_gec`;
 * "çantada" işareti korunur). Ekran işlemi bant kapanınca çağırır ("Geri al"da hiç çağrılmaz). Çantam ve ortak liste yenilenir.
 */
export function useOrtagaGec(seyahatId: string) {
  const { session } = useOturum();
  const uid = session?.user.id;
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (m: CantaMaddesi) => {
      const { error } = await supabase.rpc('canta_ortaga_gec', { p_madde: m.id });
      if (error) throw error;
    },
    onMutate: async ({ id }) => {
      await qc.cancelQueries({ queryKey: cantaAnahtari(seyahatId, uid) });
      const once = qc.getQueryData<CantaMaddesi[]>(cantaAnahtari(seyahatId, uid));
      if (once) qc.setQueryData<CantaMaddesi[]>(cantaAnahtari(seyahatId, uid), once.filter((m) => m.id !== id));
      return { once };
    },
    onError: (_h, _d, baglam) => {
      if (baglam?.once) qc.setQueryData(cantaAnahtari(seyahatId, uid), baglam.once);
    },
    onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: cantaAnahtari(seyahatId, uid) }), ortakYenile(qc, seyahatId)]),
  });
}
