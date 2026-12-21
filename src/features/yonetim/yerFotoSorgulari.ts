// #1318 KK3: il önerilerinin fotoğraf adayları — Supabase okuma/yazma. RLS: `yer_foto_onerileri` ve `kapak-aday` kovası yalnız
// admin. Desen kapak önerisiyle aynı (kapakOneriSorgulari): önizleme imzalı adresle; "Onayla" dosyayı `icerik/kapak/oneri/<yol>`a
// kopyalar, sonra tek işlemde fotoğraf + atıf öneri satırına yazılır. #1331: onaylı fotoğrafı gör ve kaldır, aday kovası temizliği.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { kapakAtfiOku, type KapakAtfi } from '@/features/icerik/kapakAtfi';
import { supabase } from '@/lib/supabase';

import { hataVer } from './geziSorgulari';
import { ADAY_KOVA, onayKapakUrl, onayYolu, oneriSirasi, type KapakOnerisi } from './kapakOneri';
import { IMZALI_SORGU, imzaliAdresler } from './kapakOneriSorgulari';
import { YerFotoIstekReddi, type YerFotoIstegi } from './yerFotoIstegi';

export const YER_FOTO_ADAYLARI = ['yonetim', 'yer-foto-adaylari'] as const;
export const yerFotoAdaylariAnahtari = (il: string | undefined) => [...YER_FOTO_ADAYLARI, il] as const;

/** Bir öneri yerinin bekleyen adayları (BO kartı). */
export type YerFotoBekleyen = { oneri_id: string; ad: string; sira: number; adaylar: KapakOnerisi[] };

type Satir = KapakOnerisi & { oneri_id: string; il_oneriler: { ad: string; sira: number } | null };

/** Satırları yere göre toplar: listedeki sırayla, her yerin adayları hattın sırasıyla. Saf; testli. */
export function yereGoreTopla(satirlar: Satir[]): YerFotoBekleyen[] {
  const yerler = new Map<string, YerFotoBekleyen>();
  for (const { oneri_id, il_oneriler, ...aday } of satirlar) {
    if (!il_oneriler) continue;
    const y = yerler.get(oneri_id) ?? { oneri_id, ad: il_oneriler.ad, sira: il_oneriler.sira, adaylar: [] };
    y.adaylar.push(aday);
    yerler.set(oneri_id, y);
  }
  return [...yerler.values()].map((y) => ({ ...y, adaylar: oneriSirasi(y.adaylar) })).sort((a, b) => a.sira - b.sira);
}

export function useYerFotoAdaylari(il: string | undefined) {
  return useQuery({
    queryKey: yerFotoAdaylariAnahtari(il),
    enabled: !!il,
    ...IMZALI_SORGU,
    queryFn: async (): Promise<{ yerler: YerFotoBekleyen[]; adresler: Record<string, string> }> => {
      const satirlar = (await hataVer(
        supabase
          .from('yer_foto_onerileri')
          .select('id, oneri_id, sira, yol, kaynak, sayfa_url, lisans, yazar, atif, created_at, il_oneriler!inner(ad, sira, il_slug)')
          .eq('durum', 'bekliyor')
          .eq('il_oneriler.il_slug', il!),
      )) as unknown as Satir[];
      const yerler = yereGoreTopla(satirlar);
      return { yerler, adresler: await imzaliAdresler(yerler.flatMap((y) => y.adaylar.map((a) => a.yol))) };
    },
  });
}

/** #1331 KK1: fotoğrafı onaylı bir yer (BO "Onaylı fotoğraflar" bölümü). */
export type YerFotoOnayli = { oneri_id: string; ad: string; sira: number; foto_url: string; foto_atif: KapakAtfi | null };

export function useYerFotoOnaylilar(il: string | undefined) {
  return useQuery({
    queryKey: [...YER_FOTO_ADAYLARI, 'onayli', il] as const,
    enabled: !!il,
    queryFn: async (): Promise<YerFotoOnayli[]> => {
      const satirlar = (await hataVer(
        supabase.from('il_oneriler').select('id, ad, sira, foto_url, foto_atif').eq('il_slug', il!).not('foto_url', 'is', null).order('sira'),
      )) as unknown as { id: string; ad: string; sira: number; foto_url: string; foto_atif: unknown }[];
      return (satirlar ?? []).map((o) => ({ oneri_id: o.id, ad: o.ad, sira: o.sira, foto_url: o.foto_url, foto_atif: kapakAtfiOku(o.foto_atif) }));
    },
  });
}

/** Herkese açık `icerik` kovasındaki onaylı kopyanın yolu (adresten); yer fotoğrafı deseni dışındaysa null. Saf; testli. */
export function onayliKopyaYolu(url: string): string | null {
  return /\/storage\/v1\/object\/public\/icerik\/(kapak\/oneri\/yer\/[a-z0-9-]{2,60}\/[0-9a-f]{24}\.webp)$/.exec(url)?.[1] ?? null;
}

/**
 * #1331 KK3: kararı verilmiş adayların özel kovadaki dosyaları silinir (onaylananın kopyası artık `icerik`te). Satırlar
 * kalır (`bilinen`: reddedilen dosya bir daha önerilmez). Silinemezse iş durmaz; kova düzeni kararı geri almaz.
 */
async function adayDosyalariniSil(oneriId: string, yollar: string[]): Promise<void> {
  let yer = yollar.filter((y) => y.startsWith('yer/'));
  if (!yer.length) return;
  // Aynı Commons dosyası yakın iki yerin adayı olabilir (yol il + dosyadan türer): başka yerde bekleyen ya da onaylı
  // adayın dosyası silinmez. Okunamazsa hiçbiri silinmez.
  const { data, error } = await supabase
    .from('yer_foto_onerileri')
    .select('yol')
    .in('yol', yer)
    .in('durum', ['bekliyor', 'onaylandi'])
    .neq('oneri_id', oneriId);
  if (error) return;
  const kullanilan = new Set(((data ?? []) as { yol: string }[]).map((d) => d.yol));
  yer = yer.filter((y) => !kullanilan.has(y));
  if (!yer.length) return;
  await supabase.storage
    .from(ADAY_KOVA)
    .remove(yer)
    .catch(() => {});
}

/**
 * #1337 incelemesi: "Kaldır"da DB temizlendi ama herkese açık kopya silinemedi. Yol, Kaldır'dan önce RPC'nin döndürdüğü
 * adresten okunur; "Yeniden dene" yalnız kova silmesini bu yolla tekrarlar (RPC ikinci kez çağrılmaz, P0002 verirdi).
 */
export class KopyaSilinemedi extends Error {
  constructor(readonly yol: string) {
    super('onaylı kopya silinemedi');
    this.name = 'KopyaSilinemedi';
  }
}

/** Herkese açık `icerik` kovasından onaylı kopyayı siler; düşerse fırlatır. */
export async function onayliKopyaSil(yol: string): Promise<void> {
  await hataVer(supabase.storage.from('icerik').remove([yol]));
}

/**
 * #1331 KK2 "Kaldır": fotoğraf ve atıf öneri satırından çıkar, onaylanmış aday reddedilir (`yer_foto_kaldir`); sonra
 * herkese açık kovadaki kopya silinir. Yer bir sonraki aday aramasında yeni aday alabilir. RPC düşerse hata olduğu gibi
 * fırlar (yer değişmedi); yalnız kova silmesi düşerse `KopyaSilinemedi` (yer artık fotoğrafsız, dosya duruyor).
 */
export async function yerFotoKaldir(oneriId: string): Promise<void> {
  const url = (await hataVer(supabase.rpc('yer_foto_kaldir', { p_oneri_id: oneriId }))) as unknown as string | null;
  const yol = onayliKopyaYolu(url ?? '');
  if (!yol) return;
  try {
    await onayliKopyaSil(yol);
  } catch {
    throw new KopyaSilinemedi(yol);
  }
}

/**
 * "Onayla": kopya + `yer_foto_onayla` (fotoğraf + atıf öneri satırına; aynı yerin diğer adayları reddedilir). #1331 KK3:
 * onaydan sonra yerin bütün aday dosyaları (`yollar`; onaylananınki dahil, kopyası `icerik`te) özel kovadan silinir.
 */
export async function yerFotoOnayla(a: KapakOnerisi, oneriId: string, yollar: string[] = []): Promise<void> {
  const hedefYol = onayYolu(a.yol);
  const { error } = await supabase.storage.from(ADAY_KOVA).copy(a.yol, hedefYol, { destinationBucket: 'icerik' });
  const yeniKopya = !error;
  if (error && !/exist/i.test(error.message ?? '')) throw error;
  try {
    await hataVer(supabase.rpc('yer_foto_onayla', { p_id: a.id, p_foto_url: onayKapakUrl(a.yol) }));
  } catch (e) {
    // Onay yazılamadıysa bu çağrının koyduğu kopya geri alınır (herkese açık kovada sahipsiz dosya kalmasın).
    if (yeniKopya) await supabase.storage.from('icerik').remove([hedefYol]).catch(() => {});
    throw e;
  }
  await adayDosyalariniSil(oneriId, [...new Set([a.yol, ...yollar])]);
}

/** "Hepsini reddet": yerin bekleyen bütün adayları. Sonraki aday aramasında bu dosyalar gelmez, yenileri gelir. */
export async function yerFotoAdaylariniReddet(oneriId: string, yollar: string[] = []): Promise<void> {
  await hataVer(supabase.from('yer_foto_onerileri').update({ durum: 'reddedildi' }).eq('oneri_id', oneriId).eq('durum', 'bekliyor'));
  await adayDosyalariniSil(oneriId, yollar);
}

export function useYerFotoYenile() {
  const qc = useQueryClient();
  return useCallback(() => qc.invalidateQueries({ queryKey: YER_FOTO_ADAYLARI }), [qc]);
}

// ── #1574 B2d: "↻ Yeni aday ara" kuyruğu ─────────────────────────────────────────────────────────────────────────────────
// BO yalnız `yer_foto_iste` ile istek yazar (tabloyu yalnız admin okur; doğrudan yazma yok). Saatlik iş (yer-foto-kuyruk.yml)
// adayları bulur; panel istek açıkken dakikada bir yeniden okur. Anahtar `YER_FOTO_ADAYLARI` altında: fotoğraf kararı da tazeler.
export const yerFotoIstegiAnahtari = (oneriId: string) => [...YER_FOTO_ADAYLARI, 'istek', oneriId] as const;
const ISTEK_ALANLARI = 'id, durum, istendi_at, aday_sayisi, hata';

export function useYerFotoIstegi(oneriId: string) {
  return useQuery({
    queryKey: yerFotoIstegiAnahtari(oneriId),
    queryFn: async (): Promise<YerFotoIstegi | null> =>
      (await hataVer(
        supabase.from('yer_foto_istekleri').select(ISTEK_ALANLARI).eq('oneri_id', oneriId).order('istendi_at', { ascending: false }).limit(1).maybeSingle(),
      )) as YerFotoIstegi | null,
    refetchInterval: (q) => (q.state.data?.durum === 'istendi' || q.state.data?.durum === 'calisiyor' ? 60_000 : false),
  });
}

/** İstek açar (ya da son 24 saatteki isteği döndürür). Bekleyen adaylı ya da fotoğraflı yer: `YerFotoIstekReddi`. */
export async function yerFotoIste(oneriId: string): Promise<YerFotoIstegi> {
  const { data, error } = await supabase.rpc('yer_foto_iste', { p_oneri_id: oneriId });
  if (error) {
    if (error.code === 'P0001' && (error.message === 'bekleyen' || error.message === 'fotolu')) throw new YerFotoIstekReddi(error.message);
    throw error;
  }
  return data as YerFotoIstegi;
}
