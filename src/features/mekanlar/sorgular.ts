import { useMutation, useQuery, useQueryClient, type QueryState } from '@tanstack/react-query';
import { useEffect } from 'react';

import { ayirtEdilenOrtakIdleri, cantamiEtkiler, ortagiEtkiler, type CantaMaddesi } from '@/features/canta/canta';
import { cantaAnahtari, ortakAnahtari, ortakSayiAnahtari } from '@/features/canta/sorgular';
import { olayYaz } from '@/features/icerik/sorgular';
import { varsayilanDakika } from '@/lib/kategori';
import { useOturum } from '@/lib/oturum';
import { supabase } from '@/lib/supabase';
import type { Mekan, Uye } from '@/lib/tipler';

/** Seyahatin mekan havuzu (places). Ad/puan canlı: useHafifYerler. */
export function useMekanlar(seyahatId: string | undefined) {
  const { session } = useOturum();
  return useQuery({
    queryKey: ['mekanlar', seyahatId],
    enabled: !!session && !!seyahatId,
    queryFn: async () => {
      const { data, error } = await supabase.from('places').select('*').eq('trip_id', seyahatId!).order('created_at');
      if (error) throw error;
      return data as Mekan[];
    },
  });
}

export function useUyeler(seyahatId: string | undefined, secenek: { retry?: number } = {}) {
  const { session } = useOturum();
  return useQuery({
    ...secenek,
    queryKey: ['uyeler', seyahatId],
    enabled: !!session && !!seyahatId,
    queryFn: async () => {
      const { data, error } = await supabase.from('members').select('*').eq('trip_id', seyahatId!).order('joined_at');
      if (error) throw error;
      const uyeler = data as Uye[];
      // #137 KK5: yüzlerde profil fotoğrafı (fotoğraf alınamazsa baş harf).
      const { data: profiller } = await supabase.from('profiles').select('id, photo_url').in('id', uyeler.map((u) => u.user_id));
      const foto = new Map((profiller ?? []).map((p) => [p.id as string, p.photo_url as string | null]));
      return uyeler.map((u) => ({ ...u, photo_url: foto.get(u.user_id) ?? null }));
    },
  });
}

/** #80 KK7: `default_minutes` verilirse (panelde ayarlanan süre) §6 varsayılanı yerine o yazılır. */
/** #205 Parça 1: `lat`/`lng` null = içerik satırının konumu boşalmış (gece temizliği); mekan listede kalır, haritada yok. */
export type YeniMekan = { place_id: string; primary_type: string | null; lat: number | null; lng: number | null; default_minutes?: number };

/** #317 KK4: `yer_eklendi` olayının `meta.kaynak` değeri — eklemenin yapıldığı yer. */
// #909 KK7: `harita` = Yer ekle ya da sihirbaz haritasında Google yerine dokunup eklendi (yer adı ya da Google verisi yazılmaz).
export type EklemeKaynagi = 'oneri' | 'arama' | 'rehber' | 'pin' | 'kaydettiklerim' | 'harita';

/** #317 KK3: iyimser eklemede listeye hemen giren geçici satırın kimlik öneki (sunucu cevabıyla gerçek satır gelir). */
export const GECICI_ONEK = 'gecici:';
export const geciciMi = (m: Pick<Mekan, 'id'>) => m.id.startsWith(GECICI_ONEK);

/**
 * PRD 3.4 KK5/KK7: havuza ekler; ekleyen = oturum kullanıcısı, süre §6 varsayılanı.
 * Aynı mekan ikinci kez eklenirse (23505) sessizce mevcut sayılır.
 * #317 KK3: `iyimser` ise satır listeye hemen girer (pin ve satır tik alır); hata olursa geri alınır.
 * #317 KK4: `kaynak` verilirse yeni eklemede `olaylar`a `yer_eklendi` yazılır (mevcut tablo; yeni kişisel veri yok).
 */
export function useMekanEkle(seyahatId: string, secenek: { iyimser?: boolean } = {}) {
  const { session } = useOturum();
  const qc = useQueryClient();
  const anahtar = ['mekanlar', seyahatId];
  return useMutation({
    mutationFn: async (yeni: YeniMekan & { kaynak?: EklemeKaynagi; yerId?: string | null }) => {
      if (!session) throw new Error('oturum yok');
      const { error } = await supabase.from('places').insert({
        trip_id: seyahatId,
        place_id: yeni.place_id,
        primary_type: yeni.primary_type,
        lat: yeni.lat,
        lng: yeni.lng,
        default_minutes: yeni.default_minutes ?? varsayilanDakika(yeni.primary_type),
        added_by: session.user.id,
      });
      if (error && error.code !== '23505') throw error;
      if (!error && yeni.kaynak) await olayYaz('yer_eklendi', yeni.yerId ?? null, { seyahat: seyahatId, place_id: yeni.place_id, kaynak: yeni.kaynak });
      // #579 inceleme 1: satırı bu çağrı mı ekledi (23505: başkası ya da önceki istek eklemiş)? Geri al yalnız yeniyi siler.
      return { yeni: !error };
    },
    onMutate: async (yeni) => {
      if (!secenek.iyimser) return undefined;
      await qc.cancelQueries({ queryKey: anahtar });
      const onceki = qc.getQueryData<Mekan[]>(anahtar);
      if (onceki?.some((m) => m.place_id === yeni.place_id)) return { onceki };
      const gecici: Mekan = {
        id: `${GECICI_ONEK}${yeni.place_id}`,
        trip_id: seyahatId,
        place_id: yeni.place_id,
        primary_type: yeni.primary_type,
        lat: yeni.lat,
        lng: yeni.lng,
        google_fetched_at: new Date().toISOString(),
        default_minutes: yeni.default_minutes ?? varsayilanDakika(yeni.primary_type),
        added_by: session?.user.id ?? null,
        note: null,
        created_at: new Date().toISOString(),
      };
      qc.setQueryData<Mekan[]>(anahtar, [...(onceki ?? []), gecici]);
      return { onceki };
    },
    onError: (_e, _y, baglam) => {
      if (baglam) qc.setQueryData(anahtar, baglam.onceki);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: anahtar }),
  });
}

export function useMekanGuncelle(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...alanlar }: { id: string; note?: string | null; default_minutes?: number }) => {
      const { error } = await supabase.from('places').update(alanlar).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['mekanlar', seyahatId] }),
  });
}

/** #681 KK1: seyahatte o yerin satırı; önbellek henüz yenilenmediyse taze okunur (taşımada eskisinden silmek için). */
export async function mekanIdBul(seyahatId: string, placeId: string): Promise<string | null> {
  const { data, error } = await supabase.from('places').select('id').eq('trip_id', seyahatId).eq('place_id', placeId).maybeSingle();
  if (error) throw error;
  return (data as { id: string } | null)?.id ?? null;
}

export function useMekanSil(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('places').delete().eq('id', id);
      if (error) throw error;
    },
    // #1142: yerin durakları veritabanında `on delete cascade` ile gider; Realtime'ın süzgeçli DELETE olayı gelmediği için durak
    // önbelleği de burada yenilenir (yoksa Plan, yeri kalmayan günü "Hepsi atlandı" sanar).
    onSuccess: () =>
      Promise.all([qc.invalidateQueries({ queryKey: ['mekanlar', seyahatId] }), qc.invalidateQueries({ queryKey: ['duraklar', seyahatId] })]),
  });
}

/** #681 inceleme 4: verilen seyahatin mekan listesini yeniler (kanca o an başka seyahate bakarken de doğru anahtar). */
export function useMekanlariYenile() {
  const qc = useQueryClient();
  return (seyahatId: string) => qc.invalidateQueries({ queryKey: ['mekanlar', seyahatId] });
}

/**
 * #1155 KK1: süzgeçsiz gelen silme olayı bu seyahatin önbelleğindeki bir satırı mı siliyor? Olay yalnız birincil anahtarı
 * taşır. Önbellekte o liste yoksa ya da kimlik gelmediyse hayır (yenilenecek bir şey yok). Liste o an okunuyorsa, dönen yanıt
 * silinen satırı taşıyabileceği için evet.
 */
export function silinenBuSeyahatte(durum: QueryState<{ id: string }[]> | undefined, id: unknown): boolean {
  if (!durum || typeof id !== 'string') return false;
  if (durum.fetchStatus === 'fetching') return true;
  return !!durum.data?.some((s) => s.id === id);
}

/**
 * PRD §5.5 / 3.4 KK8: seyahat açıkken places, stops, days, members Realtime aboneliği;
 * her değişiklikte ilgili sorgu yenilenir (2 sn içinde ekran güncellenir).
 */
export function useSeyahatCanli(seyahatId: string | undefined) {
  const qc = useQueryClient();
  const { session } = useOturum();
  useEffect(() => {
    if (!seyahatId || !session) return;
    // Plan ve harcama değişiklikleri sohbetin gri satırlarını da yeniler (#184 KK4; changes yayında değil, kaynak tablolar yeterli).
    const yenile = (...anahtarlar: string[]) => () => {
      for (const a of anahtarlar) qc.invalidateQueries({ queryKey: [a, seyahatId] });
    };
    // #1155: places, stops ve days silmesi süzgeçli abonelikle gelmez (replica identity varsayılan: `old` yalnız `id` taşır,
    // `trip_id` süzgeci eşleşemez). Ekleme ve güncelleme süzgeçli kalır; silme süzgeçsiz dinlenir ve yalnız kimlik bu
    // seyahatin önbelleğindeyse ilgili sorgular yenilenir (başka gezinin silmesi istek doğurmaz; liste o an okunuyorsa
    // `silinenBuSeyahatte` evet der ve 2–3 sorgu yeniden istenir).
    // #1170 KK1: bu tablolarda `replica identity full` yapılmaz: süzgeçsiz DELETE aboneliği var; replica identity full başka
    // gezilerin silinen satırlarını her istemciye taşır (migration 20270121100000, rls_test.sql `relreplident = 'd'`).
    const silinince =
      (tablo: string, ...anahtarlar: string[]) =>
      (olay: { old?: { id?: unknown } | null }) => {
        if (silinenBuSeyahatte(qc.getQueryState<{ id: string }[]>([tablo, seyahatId]), olay.old?.id)) yenile(...anahtarlar)();
      };
    const suzgec = `trip_id=eq.${seyahatId}`;
    const kanal = supabase
      .channel(`seyahat:${seyahatId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'places', filter: suzgec }, yenile('mekanlar', 'sohbet-degisiklikler'))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'places', filter: suzgec }, yenile('mekanlar', 'sohbet-degisiklikler'))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'stops', filter: suzgec }, yenile('duraklar', 'sohbet-degisiklikler'))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'stops', filter: suzgec }, yenile('duraklar', 'sohbet-degisiklikler'))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'days', filter: suzgec }, yenile('gunler', 'sohbet-degisiklikler'))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'days', filter: suzgec }, yenile('gunler', 'sohbet-degisiklikler'))
      // #1155: süzgeçsiz DELETE aboneliği; replica identity full yapılmaz (#1170, yukarıdaki not).
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'places' }, silinince('mekanlar', 'mekanlar', 'duraklar', 'sohbet-degisiklikler'))
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'stops' }, silinince('duraklar', 'duraklar', 'sohbet-degisiklikler'))
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'days' }, silinince('gunler', 'gunler', 'duraklar', 'sohbet-degisiklikler'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stays', filter: `trip_id=eq.${seyahatId}` }, yenile('konaklamalar', 'sohbet-degisiklikler'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'members', filter: `trip_id=eq.${seyahatId}` }, yenile('uyeler', 'sohbet-degisiklikler'))
      // #141 KK3: oylar.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'oylar', filter: `seyahat_id=eq.${seyahatId}` }, yenile('oylar'))
      // #183: harcamalar, paylar (harcama sorgusu payları da getirir) ve ödeşmeler.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'harcamalar', filter: `trip_id=eq.${seyahatId}` }, yenile('harcamalar', 'sohbet-degisiklikler'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'harcama_paylari', filter: `trip_id=eq.${seyahatId}` }, yenile('harcamalar'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'odesmeler', filter: `trip_id=eq.${seyahatId}` }, yenile('odesmeler', 'sohbet-degisiklikler'))
      // #184: mesajlar (oylama mesajı oylamayla aynı işlemde gelir), oylar, okuma durumu.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'mesajlar', filter: `trip_id=eq.${seyahatId}` }, yenile('mesajlar', 'oylamalar', 'sohbet-okunmamis'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'oylama_oylari', filter: `trip_id=eq.${seyahatId}` }, yenile('oylamalar'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'mesaj_okuma', filter: `trip_id=eq.${seyahatId}` }, yenile('mesaj-okuma'))
      // #800 Çanta: ortak liste ve menüdeki üstlenilmeyen sayısı (kişisel madde olayı RLS gereği yalnız sahibine gelir). #806
      // KK+P2-8: benim çantam yalnız kayıt kişiselse ya da getireni bensem yenilenir (silmede kimlik çantamdaysa). #826 KK4:
      // silme süzgeçsiz gelir; kimlik önbellekteki ortak maddelerde yoksa (başka gezi) ortak liste yenilenmez.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'canta_maddeleri', filter: `trip_id=eq.${seyahatId}` }, (olay) => {
        // Önbellek yalnız taze, boşta ve sayıdan eski değilse ayırt eder (geçersiz, yükleniyor ya da sayı daha yeniyse yenilenir).
        const idler = ayirtEdilenOrtakIdleri(qc.getQueryState<CantaMaddesi[]>(ortakAnahtari(seyahatId)), qc.getQueryState(ortakSayiAnahtari(seyahatId)));
        if (ortagiEtkiler(olay, idler)) yenile('canta-ortak', 'canta-ortak-sayi')();
        const benId = session.user.id;
        const cantam = qc.getQueryData<CantaMaddesi[]>(cantaAnahtari(seyahatId, benId)) ?? [];
        if (cantamiEtkiler(olay, benId, cantam.map((m) => m.id))) qc.invalidateQueries({ queryKey: cantaAnahtari(seyahatId, benId) });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(kanal);
    };
  }, [seyahatId, session, qc]);
}
