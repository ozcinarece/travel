// PRD 3.7 Program: yürüyüş matrisi (route-matrix), durak/gün güncellemeleri, değişiklik akışı (KK9).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { birKezDene, GunlukSinir, hataDurumu } from '@/features/yerler/api';
import { konumVar } from '@/lib/konum';
import { useOturum } from '@/lib/oturum';
import { supabase } from '@/lib/supabase';
import type { Degisiklik, Durak } from '@/lib/tipler';
import type { YuruyusKaynagi } from '@/schedule/program';
import type { BacakSecimi } from '@/schedule/tempo';

export type MatrisNoktasi = {
  key: string;
  lat: number;
  lng: number;
  /** #329 KK3: önceki durak konumsuz — bu noktaya gelen bacak bilinmiyor (rota istenmez, haritada kesik çizgi, hap yok). */
  kopuk?: boolean;
};

/** İsteğe giden nokta: yalnız anahtar ve koordinat. */
const sadeNokta = (n: MatrisNoktasi): MatrisNoktasi => ({ key: n.key, lat: n.lat, lng: n.lng });
type Bacak = { from_key: string; to_key: string; seconds: number; meters: number };

/** #33: route-legs cevabı — gerçek yol; `mode` DRIVE ise polyline araç yolu, drive_* araç süresi. */
export type RotaBacagi = {
  from_key: string;
  to_key: string;
  seconds: number;
  meters: number;
  mode: 'WALK' | 'DRIVE';
  polyline: string;
  drive_seconds: number | null;
  drive_meters: number | null;
  /** #101: araba yolu (kodlu); `polyline` her zaman yürüme yolu. #1025 KK5: rotasız bacakta `polyline` '' ve seconds -1 olabilir. */
  drive_polyline?: string | null;
};
export type RotaHaritasi = Record<string, RotaBacagi>;

/** #101 KK1: bacak çifti → elle seçim. Anahtar `from>to` (matris anahtarları: place_id | stay:<id>). */
export type BacakModlari = Map<string, BacakSecimi>;
export const bacakAnahtari = (fromKey: string, toKey: string) => `${fromKey}>${toKey}`;

/**
 * §5.1 / T9: gün bazlı yürüyüş matrisi. Edge Function walk_cache'ten okur, eksikleri Google'dan alır (≤ 30 gün).
 * İstemci 1 saat önbellekler; nokta kümesi değişince yalnız eksikler sorulur (sunucu tarafında).
 */
export function useYuruyusMatrisi(seyahatId: string | undefined, noktalar: MatrisNoktasi[], ag = true) {
  const { session } = useOturum();
  const sirali = [...noktalar].sort((a, b) => a.key.localeCompare(b.key));
  const anahtar = sirali.map((n) => n.key).join('|');
  const sorgu = useQuery({
    queryKey: ['yuruyus', seyahatId, anahtar],
    // #181 KK13: `ag` kapalıysa yalnız önbellekteki matris okunur (istek yok; Gezi sayfası).
    enabled: ag && !!session && !!seyahatId && sirali.length >= 2,
    staleTime: 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    // #246 KK2: günlük sınır (429) yeniden denenmez.
    retry: birKezDene,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke<{ bacaklar: Bacak[]; eksik?: boolean }>('route-matrix', {
        body: { trip_id: seyahatId, noktalar: sirali },
      });
      if (error) throw hataDurumu(error) === 429 ? new GunlukSinir() : error;
      const harita: Record<string, { sn: number; m: number }> = {};
      for (const b of data?.bacaklar ?? []) harita[`${b.from_key}>${b.to_key}`] = { sn: b.seconds, m: b.meters };
      return { harita, eksik: !!data?.eksik };
    },
  });
  const yuruyus: YuruyusKaynagi = (a, b) => sorgu.data?.harita[`${a}>${b}`] ?? null;
  return {
    yuruyus,
    yukleniyor: ag && sorgu.isPending && sirali.length >= 2,
    hata: sorgu.isError,
    sinir: sorgu.error instanceof GunlukSinir,
    eksik: !!sorgu.data?.eksik,
  };
}

/**
 * #33: seçili günün bacakları için gerçek yol (route-legs: computeRoutes WALK, 40 dk üstünde DRIVE).
 * `bacaklar` sırayla otel → 1 → … → otel; sunucu önbellekten (walk_cache.polyline) okur, yalnız eksikleri Google'a sorar.
 * İstemci 1 saat önbellekler; sıra değişince anahtar değişir, sunucu yalnız yeni bacakları ister.
 */
export function useRotaBacaklari(seyahatId: string | undefined, bacaklar: { from: MatrisNoktasi; to: MatrisNoktasi }[], arac = false, ag = true, bekle = false) {
  const { session } = useOturum();
  const qc = useQueryClient();
  const temiz = bacaklar
    .filter((b) => b.from.key !== b.to.key)
    .slice(0, 12)
    .map((b) => ({ from: sadeNokta(b.from), to: sadeNokta(b.to) }));
  const anahtar = temiz.map((b) => `${b.from.key}>${b.to.key}`).join('|');
  const sorgu = useQuery<RotaVerisi>({
    // #101 KK4: `arac` = tek bacak için araba yolu da (seçici açılınca; 24 sa önbellek). #181 KK13: `ag` kapalı → yalnız önbellek.
    queryKey: ['rota', seyahatId, anahtar, arac ? 'arac' : ''],
    // #1542 KK1: `bekle` → günün sırası henüz belli değil (yürüyüş matrisi yükleniyor); yalnız istemci önbelleği okunur, istek yok.
    // Sıra kararından sonra tek istek hedef sırayla gider; eski sırayla giden istek boşa gitmez.
    enabled: ag && !bekle && !!session && !!seyahatId && temiz.length >= 1,
    // #904: sunucu bazı bacakları alamadıysa (`eksik`) cevap 24 sa değil 5 dk taze sayılır; eksikler yeniden sorulur. #926 KK2: aynı
    // bacak üst üste ikinci kez eksikse 1 sa.
    staleTime: (q) => rotaTazelikMs(q.state.data),
    gcTime: 24 * 60 * 60 * 1000,
    retry: birKezDene,
    queryFn: async ({ queryKey }) => {
      const { data, error } = await supabase.functions.invoke<{ bacaklar: RotaBacagi[]; eksik?: boolean; eksikler?: string[] }>('route-legs', {
        body: { trip_id: seyahatId, bacaklar: temiz, ...(arac ? { arac: true } : {}) },
      });
      if (error) throw hataDurumu(error) === 429 ? new GunlukSinir() : error;
      const harita: RotaHaritasi = {};
      for (const b of data?.bacaklar ?? []) harita[`${b.from_key}>${b.to_key}`] = b;
      const istenen = temiz.map((b) => bacakAnahtari(b.from.key, b.to.key));
      return rotaVerisi(qc.getQueryData<RotaVerisi>(queryKey), istenen, harita, !!data?.eksik, data?.eksikler);
    },
  });
  // #192 KK5: `ag` kapalıyken (Plan listesi, Gezi sayfası) Google'a gidilmez ama walk_cache doğrudan okunur (üye okur; yolun damgası yol_fetched_at ≤ 30 gün, #1046):
  // önerilen geziden kopyalanan ya da daha önce hesaplanan bacakların gerçek süresi listede de görünür. #904: route-legs hata
  // verirse (429, ağ) de önbellek okunur — gün detayı ve gezi kuş uçuşuna ve "~" sürelere gerilemez.
  const onbellek = useQuery({
    queryKey: ['rota-onbellek', seyahatId, anahtar],
    enabled: (!ag || sorgu.isError) && !bekle && !sorgu.data && !!session && !!seyahatId && temiz.length >= 1,
    staleTime: 10 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    retry: 1,
    queryFn: async () => {
      const anahtarlar = [...new Set(temiz.flatMap((b) => [b.from.key, b.to.key]))];
      const sinir = new Date(Date.now() - ROTA_ONBELLEK_MS).toISOString();
      const { data, error } = await supabase
        .from('walk_cache')
        .select('from_key, to_key, seconds, meters, mode, polyline, drive_seconds, drive_meters, drive_polyline')
        .eq('trip_id', seyahatId!)
        .in('from_key', anahtarlar)
        .in('to_key', anahtarlar)
        .gte('yol_fetched_at', sinir)
        .not('polyline', 'is', null);
      if (error) throw error;
      const istenen = new Set(temiz.map((b) => `${b.from.key}>${b.to.key}`));
      const harita: RotaHaritasi = {};
      for (const b of (data ?? []) as RotaBacagi[]) if (istenen.has(`${b.from_key}>${b.to_key}`)) harita[`${b.from_key}>${b.to_key}`] = b;
      return harita;
    },
  });
  return { rotalar: sorgu.data?.harita ?? onbellek.data ?? BOS_ROTA, yukleniyor: ag && sorgu.isPending && temiz.length >= 1, hata: sorgu.isError };
}
/** #904: `eksik` route-legs cevabının tazelik süresi. */
export const EKSIK_ROTA_TAZE_MS = 5 * 60 * 1000;
/** #926 KK2: aynı bacak üst üste ikinci kez `eksik` → tazelik 1 sa. */
export const EKSIK_TEKRAR_TAZE_MS = 60 * 60 * 1000;
const ROTA_TAZE_MS = 24 * 60 * 60 * 1000;

/** route-legs sorgusunun verisi. `eksikler`: Google'dan alınamayan bacaklar (`eksik` iken); `eksikTekrar`: biri bir önceki cevapta da eksikti. */
export type RotaVerisi = { harita: RotaHaritasi; eksik: boolean; eksikler: string[]; eksikTekrar: boolean };

/**
 * #926 KK2: yeni cevap + bir önceki veri → sorgu verisi (eksik bacakların üst üste gelip gelmediği). Eksik bacakları sunucu
 * bildirir (`eksikler`; "rota yok" bacakları eksik değildir); bildirmeyen eski sunucuda cevapta gelmeyen bacaklar sayılır.
 */
export function rotaVerisi(onceki: RotaVerisi | undefined, istenen: string[], harita: RotaHaritasi, eksik: boolean, sunucuEksikleri?: string[]): RotaVerisi {
  const eksikler = !eksik ? [] : Array.isArray(sunucuEksikleri) ? sunucuEksikleri : istenen.filter((k) => !harita[k]);
  // Kalıcı önbellekten gelen eski biçimli veride (#904) `eksikler` yok.
  const oncekiEksikler = onceki?.eksik ? (onceki.eksikler ?? []) : [];
  const eksikTekrar = eksik && eksikler.some((k) => oncekiEksikler.includes(k));
  return { harita, eksik, eksikler, eksikTekrar };
}

/** #904 / #926 KK2: tam cevap 24 sa, `eksik` 5 dk, aynı bacak ikinci kez `eksik` 1 sa taze. */
export function rotaTazelikMs(veri: RotaVerisi | undefined): number {
  if (!veri?.eksik) return ROTA_TAZE_MS;
  return veri.eksikTekrar ? EKSIK_TEKRAR_TAZE_MS : EKSIK_ROTA_TAZE_MS;
}
/** walk_cache satırı en çok 30 gün geçerli (Google Routes koşulu; sunucu da aynı sınırla okur). */
const ROTA_ONBELLEK_MS = 30 * 24 * 60 * 60 * 1000;
const BOS_ROTA: RotaHaritasi = {};

/**
 * Yürüyüş matrisi + gerçek bacaklar → programHesapla kaynağı: yürüyüş süresi matristen (yoksa bacağın kendi WALK değeri),
 * araç süresi varsa `taksi` (otomatik > 40 dk, istenmiş ya da seçilmiş bacak); #101: elle seçim `secim` ile taşınır.
 */
export function bacakKaynagi(yuruyus: YuruyusKaynagi, rotalar: RotaHaritasi, modlar?: BacakModlari): YuruyusKaynagi {
  return (a, b) => {
    const cift = bacakAnahtari(a, b);
    const r = rotalar[cift];
    // #1025 KK5: rotasız bacakta (yürüyüş yolu yok) route-legs yalnız araba yolunu döner; seconds -1 = yürüyüş süresi bilinmiyor.
    const w = yuruyus(a, b) ?? (r && r.seconds >= 0 ? { sn: r.seconds, m: r.meters } : null);
    const secim = modlar?.get(cift) ?? null;
    const taksi = r && r.drive_seconds ? { sn: r.drive_seconds, m: r.drive_meters ?? 0 } : null;
    // #1025 KK5: yürüyüşü hiç bilinmeyen (rotasız) bacakta araba seçili ve araba yolu geldiyse bacak araba süresiyle hesaplanır
    // (haritadaki hapla aynı süre); `sn` araba süresidir, `yuruBilinmez` seçicinin yürüme seçeneğine kestirim göstermesi için.
    if (!w) return taksi && secim === 'araba' ? { sn: taksi.sn, m: taksi.m, taksi, secim, yuruBilinmez: true } : null;
    return { sn: w.sn, m: w.m, taksi, secim };
  };
}

/** #101 KK6: seyahatin bacak seçimleri (çift bazlı). */
export function useBacakModlari(seyahatId: string | undefined, etkin = true) {
  const { session } = useOturum();
  return useQuery({
    queryKey: ['bacak-modlari', seyahatId],
    enabled: etkin && !!session && !!seyahatId,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<BacakModlari> => {
      const { data, error } = await supabase.from('bacak_modlari').select('from_key, to_key, mod').eq('trip_id', seyahatId!);
      if (error) throw error;
      return new Map((data as { from_key: string; to_key: string; mod: BacakSecimi }[]).map((x) => [bacakAnahtari(x.from_key, x.to_key), x.mod]));
    },
  });
}

/** #101: bacak seçimini yaz — `otomatik` satırı siler; iyimser; rota sorgusu yenilenir (araba yolu sunucudan gelir). */
export function useBacakModuKaydet(seyahatId: string) {
  const qc = useQueryClient();
  const anahtar = ['bacak-modlari', seyahatId];
  return useMutation({
    mutationFn: async ({ from, to, mod }: { from: string; to: string; mod: BacakSecimi | 'otomatik' }) => {
      const { error } =
        mod === 'otomatik'
          ? await supabase.from('bacak_modlari').delete().match({ trip_id: seyahatId, from_key: from, to_key: to })
          : await supabase.from('bacak_modlari').upsert({ trip_id: seyahatId, from_key: from, to_key: to, mod }, { onConflict: 'trip_id,from_key,to_key' });
      if (error) throw error;
    },
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: anahtar });
      const onceki = qc.getQueryData<BacakModlari>(anahtar) ?? new Map();
      const yeni = new Map(onceki);
      if (v.mod === 'otomatik') yeni.delete(bacakAnahtari(v.from, v.to));
      else yeni.set(bacakAnahtari(v.from, v.to), v.mod);
      qc.setQueryData(anahtar, yeni);
      return { onceki };
    },
    onError: (_e, _v, ctx) => {
      if (ctx) qc.setQueryData(anahtar, ctx.onceki);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: anahtar });
      qc.invalidateQueries({ queryKey: ['rota', seyahatId] });
    },
  });
}

/**
 * Sıralı noktalardan bacak listesi: [p0→p1, p1→p2, …]. #329 KK3: konumsuz durağı atlayan bacak (`to.kopuk`) gerçek bir yol
 * değildir — varsayılan olarak listeye girmez (rota istenmez); `kopukDahil` ile `kopuk: true` işaretli gelir (harita çizgisi).
 */
export function bacakListesi(noktalar: MatrisNoktasi[], kopukDahil = false): { from: MatrisNoktasi; to: MatrisNoktasi; kopuk?: boolean }[] {
  const b: { from: MatrisNoktasi; to: MatrisNoktasi; kopuk?: boolean }[] = [];
  for (let i = 1; i < noktalar.length; i++) {
    const kopuk = !!noktalar[i].kopuk;
    if (kopuk && !kopukDahil) continue;
    b.push({ from: sadeNokta(noktalar[i - 1]), to: sadeNokta(noktalar[i]), ...(kopuk ? { kopuk: true } : {}) });
  }
  return b;
}

export function useDurakGuncelle(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      iyimser: _iyimser,
      ...alanlar
    }: {
      id: string;
      /** #629 KK6: true ise yazım önbelleğe hemen yansır (Gezdim); hata olursa yalnız o durağın alanları geri döner. */
      iyimser?: boolean;
      minutes?: number;
      skipped?: boolean;
      arrived_at?: string | null;
      arrived_by?: string | null;
      completed_at?: string | null;
      completed_by?: string | null;
      auto_completed?: boolean;
      day_id?: string;
      order_key?: string;
    }) => {
      const { error } = await supabase.from('stops').update(alanlar).eq('id', id);
      if (error) throw error;
    },
    // #629 KK6: iyimser güncelleme yalnız isteyen çağrıda ("Gezdim"): satır hemen gezildi görünür. Hata olursa yalnız o durağın
    // yazılan alanları eski değerine döner (öbür yazımlar etkilenmez), çağıranın `onError`'ı (mevcut "kaydedilemedi") çalışır.
    // Otomatik tamamlama ve varış efektleri iyimser değil: hata sonrası önbellek değişip efekti yeniden tetiklemesin.
    onMutate: async ({ id, iyimser, ...alanlar }) => {
      if (!iyimser) return undefined;
      const anahtar = ['duraklar', seyahatId];
      await qc.cancelQueries({ queryKey: anahtar });
      const eski = qc.getQueryData<Durak[]>(anahtar)?.find((d) => d.id === id);
      if (!eski) return undefined;
      const geri = Object.fromEntries(Object.keys(alanlar).map((k) => [k, eski[k as keyof Durak]])) as Partial<Durak>;
      qc.setQueryData<Durak[]>(anahtar, (l) => l?.map((d) => (d.id === id ? { ...d, ...alanlar } : d)));
      return { id, geri };
    },
    onError: (_hata, _degisken, baglam) => {
      if (!baglam) return;
      qc.setQueryData<Durak[]>(['duraklar', seyahatId], (l) => l?.map((d) => (d.id === baglam.id ? { ...d, ...baglam.geri } : d)));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['duraklar', seyahatId] }),
  });
}

export type SiraYazimi = {
  gunId: string;
  sira: { id: string; order_key: string }[];
  /** Yazım başarılı olunca, önbellek yeni sırayı almadan hemen önce (aynı çizimde) çağrılır. */
  yazilinca?: () => void;
};

/**
 * Günün sıra anahtarlarını tek seferde yazar (T7: otomatik sıralama). #1194 KK1: tek RPC, tek işlem — bir durak yazılamazsa
 * hiçbiri değişmez. KK4: hata olursa önbellek eski sırada kalır (`yazilinca` çağrılmaz); başarıda yazılan anahtarlar önbelleğe
 * hemen konur (yenileme beklenmez, "neden bu gün" satırı yeni sırayla birlikte kalır), sonra liste sunucudan yenilenir.
 */
export function useSiraYaz(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ gunId, sira }: SiraYazimi) => {
      const { error } = await supabase.rpc('durak_sirasi_yaz', { p_gun: gunId, p_sira: sira });
      if (error) throw error;
    },
    onSuccess: (_v, { sira, yazilinca }) => {
      yazilinca?.();
      const yeni = new Map(sira.map((s) => [s.id, s.order_key]));
      qc.setQueryData<Durak[]>(['duraklar', seyahatId], (eski) => eski?.map((d) => (yeni.has(d.id) ? { ...d, order_key: yeni.get(d.id)! } : d)));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['duraklar', seyahatId] }),
  });
}

export function useGunGuncelle(seyahatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...alanlar }: { id: string; start_time?: string | null; end_time?: string | null; order_manual?: boolean }) => {
      const { error } = await supabase.from('days').update(alanlar).eq('id', id);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['gunler', seyahatId] }),
  });
}

/** Son değişiklikler sorgusunun limiti (#1544: gruplama eksik grubu bununla anlar). */
export const SON_DEGISIKLIK_SINIRI = 10;

/** 3.7 KK9: son 10 değişiklik (changes tetikleyiciyle yazılır, RLS üye süzer). */
export function useDegisiklikler(seyahatId: string | undefined, etkin = true) {
  const { session } = useOturum();
  return useQuery({
    queryKey: ['degisiklikler', seyahatId],
    enabled: !!session && !!seyahatId && etkin,
    staleTime: 30 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('changes')
        .select('id, user_id, entity, entity_id, field, old, new, at')
        .eq('trip_id', seyahatId!)
        // #183: harcama payları harcamanın satırıyla birlikte anlatılır ve geri alınır; listeyi doldurmasın.
        .neq('entity', 'harcama_paylari')
        // #160 KK1: profilde ad değişikliği (members.display_name) akışta yer kaplamasın; süzme limit'ten önce.
        .or('entity.neq.members,field.is.null,field.neq.display_name')
        // #200: toplu işlemin (Günlere dağıt) satırları kaydıyla birlikte tek satır.
        .is('grup', null)
        .order('at', { ascending: false })
        // #1544 KK1: aynı an içinde sıra kararlı (aynı işlemin satırları yan yana, yazılış sırasının tersiyle).
        .order('id', { ascending: false })
        .limit(SON_DEGISIKLIK_SINIRI);
      if (error) throw error;
      return data as Degisiklik[];
    },
  });
}

/** Matris noktaları: günlerin otelleri (stay:<id>, #56) + durakların mekanları (place_id). */
export function matrisNoktalari(oteller: MatrisNoktasi[], mekanlar: { place_id: string; lat: number | null; lng: number | null }[]): MatrisNoktasi[] {
  const n: MatrisNoktasi[] = [];
  for (const o of oteller) if (!n.some((x) => x.key === o.key)) n.push({ key: o.key, lat: o.lat, lng: o.lng });
  // #318: koordinatı boşalmış mekan matrise girmez (sunucu bilinmeyen noktada bütün isteği reddeder).
  for (const m of mekanlar) if (konumVar(m)) n.push({ key: m.place_id, lat: m.lat, lng: m.lng });
  return n;
}

/**
 * #140 KK9: konumla yazılan varışlar gezi bitince silinir (migration 20261025: günlük zamanlayıcı). Zamanlayıcı yoksa ya da
 * henüz çalışmadıysa bitmiş seyahatin Program'ı açılınca o seyahat için bir kez istenir; hata sessiz.
 */
export async function varislariTemizle(seyahatId: string): Promise<number> {
  const { data, error } = await supabase.rpc('gecmis_varislari_temizle', { t: seyahatId });
  if (error) return 0;
  return typeof data === 'number' ? data : 0;
}
