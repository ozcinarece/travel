// #137 Davetle katılma: özet (anon), katılım, web → uygulama karşılaması, bekleyen davet ve profil onayı (cihazda).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import { Platform } from 'react-native';

import { olayYaz } from '@/features/icerik/sorgular';
import type { DavetiyeKartGunu } from '@/features/plan/planHazir';
import { erkenOzetiAl } from '@/lib/erkenOzet';
import { useOturum } from '@/lib/oturum';
import { supabase } from '@/lib/supabase';
import type { DavetKarsilama, DavetKatilim, DavetOzeti } from '@/lib/tipler';

export type DavetKanali = 'web' | 'app';
export const DAVET_KANALI: DavetKanali = Platform.OS === 'web' ? 'web' : 'app';

const BEKLEYEN = 'davet:bekleyen';
const PROFIL_ONAYI = 'davet:profil-onayi:';

/** /r/{token} özeti — giriş gerektirmez; token bilinmiyorsa null. */
export function useDavetOzeti(token: string | undefined) {
  return useQuery({
    queryKey: ['davet-ozeti', token],
    enabled: !!token,
    staleTime: 60 * 1000,
    retry: 1,
    queryFn: async () => {
      // #643 KK1 (web): HTML'deki betiğin başlattığı istek (aynı token ve oturumla) varsa onun sonucu; ikinci istek yok.
      // `uye` alanı oturuma bağlı: erken istek uygulamanın şu anki erişim anahtarıyla atılmış olmalı. #734 KK3: uyuşmazsa
      // istek yeniden atılır; `davet_ozeti` sayaç tutmaz (salt okur, 20261022000000_davet.sql), ikinci istek bir şey saymaz.
      const erken = await erkenOzetiAl('davet_ozeti', { token: token! }, async () => (await supabase.auth.getSession()).data.session?.access_token ?? null);
      if (erken?.yetkiUyuyor) return (erken.data as DavetOzeti | null) ?? null;
      const { data, error } = await supabase.rpc('davet_ozeti', { token: token! });
      if (error) throw error;
      return (data as DavetOzeti | null) ?? null;
    },
  });
}

/** Bu oturumda sunucuya yazılmış son kart (seyahat → gün satırlarının JSON'u): aynı kart ikinci kez yazılmaz. */
const yazilanKartlar = new Map<string, string>();
/** Plan hesabı (matris, rota) otururken art arda gelen ara sonuçlar yazılmasın diye bekleme. */
export const KART_YAZMA_BEKLEMESI_MS = 2500;
/**
 * Paylaşım açılmadan önce kart yazımı en çok bu kadar beklenir; geç kalırsa paylaşım yine açılır (yazım yine gider). Web'de
 * çok kısa: tarayıcı `navigator.share`'i yalnız dokunuştan hemen sonra açar (Safari'de kullanıcı etkinliği çabuk düşer;
 * düşerse `davetiPaylas` linki panoya kopyalar).
 */
export const PAYLASIM_ONCESI_YAZMA_SINIRI_MS = Platform.OS === 'web' ? 300 : 3000;
/** Beklemede olan yazım (seyahat → hemen gönder): "Davetiyeyi gönder" beklemeyi keser. */
const bekleyenYazimlar = new Map<string, () => void>();
/** Sunucuya gitmiş, cevabı beklenen yazım (seyahat → bitince çözülür; hata vermez). */
const surenYazimlar = new Map<string, Promise<void>>();

function kartiGonder(tripId: string, json: string): Promise<void> {
  const yazim: Promise<void> = Promise.resolve()
    .then(() => supabase.rpc('davetiye_karti_yaz', { seyahat: tripId, gunler: JSON.parse(json) }))
    .then(
      ({ error }) => {
        if (!error) yazilanKartlar.set(tripId, json);
      },
      () => undefined,
    )
    .finally(() => {
      if (surenYazimlar.get(tripId) === yazim) surenYazimlar.delete(tripId);
    });
  surenYazimlar.set(tripId, yazim);
  return yazim;
}

/**
 * #667 KK2: Plan sekmesi açıkken davetiye kartının gün sayıları (`davetiyeKartGunleri`) sunucuya yazılır; linki açan kişide
 * (web davet sayfası) ve önizleme görselinde kart bu sayılardan aynı çizilir. Yalnız üye yazar (RPC denetler); yalnız
 * sayılar gider (ad, saat, konum yok). Değişmediyse istek yok; ağ yoksa sessizce geçer, kart bir sonraki açılışta yazılır.
 * `hazir`: tempo hesabı oturdu (matris yükleniyorken ara sonuç yazılmaz). Paylaşımdan önce `kartYaziminiBitir` bekleyen
 * yazımı hemen gönderir.
 */
export function useDavetiyeKartiniYaz(tripId: string | undefined, gunler: DavetiyeKartGunu[], hazir: boolean) {
  const json = JSON.stringify(gunler);
  useEffect(() => {
    if (!tripId || !hazir || gunler.length === 0 || yazilanKartlar.get(tripId) === json) return;
    let gitti = false;
    const gonder = () => {
      if (gitti) return;
      gitti = true;
      clearTimeout(zaman);
      if (bekleyenYazimlar.get(tripId) === gonder) bekleyenYazimlar.delete(tripId);
      void kartiGonder(tripId, json);
    };
    const zaman = setTimeout(gonder, KART_YAZMA_BEKLEMESI_MS);
    bekleyenYazimlar.set(tripId, gonder);
    return () => {
      clearTimeout(zaman);
      if (bekleyenYazimlar.get(tripId) === gonder) bekleyenYazimlar.delete(tripId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId, json, hazir]);
}

/**
 * #667 KK2 (inceleme 2): davet linki paylaşılmadan önce bekleyen kart yazımı hemen gönderilir ve en çok `sinirMs` beklenir;
 * önizleme tarayıcısı (WhatsApp) görseli ilk açılışta çekip önbelleğe aldığı için kart linkten önce sunucuda olmalı.
 * Hata ya da zaman aşımında da çözülür (paylaşım yine açılır). Bekleyen yazım yoksa hemen döner.
 * Sınır: yalnız Plan sekmesinde `useDavetiyeKartiniYaz`'ın beklettiği yazım gönderilir. Plan hesabı oturmamışsa (`hazir`
 * false) ya da Plan sekmesi bu oturumda açılmadıysa (başka ekrandan paylaşım) bekleyen yazım yoktur; önizleme sunucudaki
 * son kartla (yoksa süre toplamı yedeğiyle) çizilir.
 */
export async function kartYaziminiBitir(tripId: string, sinirMs = PAYLASIM_ONCESI_YAZMA_SINIRI_MS): Promise<void> {
  bekleyenYazimlar.get(tripId)?.();
  const yazim = surenYazimlar.get(tripId);
  if (!yazim) return;
  let zaman: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([yazim, new Promise<void>((coz) => (zaman = setTimeout(coz, sinirMs)))]);
  clearTimeout(zaman);
}

/** Katılım: üyelik yazılır (zaten üyeyse dokunulmaz); `davet_katildi` olayı (kanal). Seyahat listesi yenilenir. */
export function useDavetleKatil() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (token: string) => {
      const { data, error } = await supabase.rpc('davetle_katil', { token, kanal: DAVET_KANALI });
      if (error) throw error;
      const sonuc = data as DavetKatilim;
      if (!sonuc.zaten_uye) await olayYaz('davet_katildi', sonuc.trip_id, { kanal: DAVET_KANALI });
      return sonuc;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['seyahatler'] });
      qc.invalidateQueries({ queryKey: ['davet-ozeti'] });
    },
  });
}

/** KK2: web'de katılıp uygulamayı ilk kez açan kişi — düşülecek seyahat (yoksa null). Yalnız hesaplıyken sorulur. */
export function useDavetKarsilama(etkin: boolean) {
  const { hesapli } = useOturum();
  return useQuery({
    queryKey: ['davet-karsilama'],
    enabled: hesapli && etkin && Platform.OS !== 'web',
    staleTime: Infinity,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('davet_karsilama');
      if (error) throw error;
      return (data as DavetKarsilama | null) ?? null;
    },
  });
}

/** Karşılama bir kez: damga yazılır ve önbellekteki karşılama boşaltılır (ana sayfa yeniden açılınca tekrar yönlendirmez). */
export function useDavetKarsilandi() {
  const qc = useQueryClient();
  return useCallback(
    async (tripId: string): Promise<void> => {
      await supabase.rpc('davet_karsilandi', { t: tripId }).then(
        () => undefined,
        () => undefined,
      );
      qc.setQueryData(['davet-karsilama'], null);
    },
    [qc],
  );
}

/** Üye kendisi ayrılır (RLS: sahip ayrılamaz). */
export function useSeyahattenAyril() {
  const { session } = useOturum();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (tripId: string) => {
      if (!session) throw new Error('oturum yok');
      const { error } = await supabase.from('members').delete().eq('trip_id', tripId).eq('user_id', session.user.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['seyahatler'] }),
  });
}

// ---------------------------------------------------------------- cihazda tutulanlar

/** Giriş öncesi görülen davet: giriş/profil tamamlanınca ana sayfa buraya döner. */
export async function bekleyenDavetiYaz(token: string): Promise<void> {
  try {
    await AsyncStorage.setItem(BEKLEYEN, token);
  } catch {
    // depolama yoksa akış yine /r sayfasından devam eder
  }
}
export async function bekleyenDavetiOku(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(BEKLEYEN);
  } catch {
    return null;
  }
}
export async function bekleyenDavetiSil(): Promise<void> {
  try {
    await AsyncStorage.removeItem(BEKLEYEN);
  } catch {
    // sessiz
  }
}

/** KK5: "Arkadaşların seni böyle görecek" hesap başına bir kez (aynı cihazdaki ikinci hesap da görür). */
export async function profilOnayiVerildiMi(kullaniciId: string | undefined): Promise<boolean> {
  if (!kullaniciId) return false;
  try {
    return (await AsyncStorage.getItem(PROFIL_ONAYI + kullaniciId)) === '1';
  } catch {
    return true;
  }
}
export async function profilOnayiniYaz(kullaniciId: string | undefined): Promise<void> {
  if (!kullaniciId) return;
  try {
    await AsyncStorage.setItem(PROFIL_ONAYI + kullaniciId, '1');
  } catch {
    // sessiz
  }
}
