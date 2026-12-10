// #882 KK3–KK4: kapak önerileri — Supabase okuma/yazma. RLS: tablo ve `kapak-aday` kovası yalnız admin.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import type { KapakAtfi } from '@/features/icerik/kapakAtfi';
import { supabase } from '@/lib/supabase';

import { hataVer } from './geziSorgulari';
import { ADAY_KOVA, kapakBekleyenler, onayKapakUrl, onayYolu, oneriSirasi, type KapakBekleyen, type KapakHedefi, type KapakOnerisi } from './kapakOneri';

const ALANLAR = 'id, sira, yol, kaynak, sayfa_url, lisans, yazar, atif, created_at';
export const KAPAK_ONERILERI = ['yonetim', 'kapak-onerileri'] as const;
export const kapakOnerileriAnahtari = (hedef: KapakHedefi, id: string) => [...KAPAK_ONERILERI, hedef, id] as const;
export const KAPAK_BEKLEYENLER = [...KAPAK_ONERILERI, 'bekleyenler'] as const;
const IMZA_SURESI = 60 * 60;
/**
 * Önizleme adresleri imzalı: her sorgu yeni imza (yeni adres) üretir, adres değişince kart önizlemeyi yeniden yükler ve
 * Onayla o sırada kapanır. Bu yüzden pencereye dönünce yenilenmez ve imza süresinden kısa bir süre taze sayılır.
 */
export const IMZALI_SORGU = { staleTime: 50 * 60 * 1000, refetchOnWindowFocus: false } as const;

/** Bekleyen önerilerin önizleme adresleri (özel kova, 1 saatlik imzalı adres). Yol → adres. */
export async function imzaliAdresler(yollar: string[]): Promise<Record<string, string>> {
  if (!yollar.length) return {};
  const data = await hataVer(supabase.storage.from(ADAY_KOVA).createSignedUrls(yollar, IMZA_SURESI));
  return Object.fromEntries((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl]] : [])));
}

export type OneriVerisi = { oneriler: KapakOnerisi[]; adresler: Record<string, string> };

/** KK3: düzenleme sayfasındaki "Önerilen kapak" — hedefin bekleyen önerileri. */
export function useKapakOnerileri(hedef: KapakHedefi, id: string) {
  return useQuery({
    queryKey: kapakOnerileriAnahtari(hedef, id),
    ...IMZALI_SORGU,
    queryFn: async (): Promise<OneriVerisi> => {
      const oneriler = oneriSirasi(
        (await hataVer(
          supabase
            .from('kapak_onerileri')
            .select(ALANLAR)
            .eq(hedef === 'gezi' ? 'gezi_id' : 'sehir_id', id)
            .eq('durum', 'bekliyor'),
        )) as KapakOnerisi[],
      );
      return { oneriler, adresler: await imzaliAdresler(oneriler.map((o) => o.yol)) };
    },
  });
}

/** KK4: "Kapak bekleyenler" — kapağı olmayan ya da önerisi bekleyen bütün gezi ve şehirler. */
export function useKapakBekleyenler() {
  return useQuery({
    queryKey: KAPAK_BEKLEYENLER,
    ...IMZALI_SORGU,
    queryFn: async (): Promise<{ liste: KapakBekleyen[]; adresler: Record<string, string> }> => {
      const gomulu = `kapak_onerileri(${ALANLAR})`;
      const [geziler, sehirler] = await Promise.all([
        hataVer(supabase.from('geziler').select(`id, baslik, yayin, kapak_url, ${gomulu}`).eq('kapak_onerileri.durum', 'bekliyor')),
        hataVer(supabase.from('sehirler').select(`id, ad, yayin, kapak_url, ${gomulu}`).eq('kapak_onerileri.durum', 'bekliyor')),
      ]);
      const liste = kapakBekleyenler(geziler as never, sehirler as never);
      return { liste, adresler: await imzaliAdresler(liste.flatMap((b) => b.oneriler.map((o) => o.yol))) };
    },
  });
}

/**
 * KK3 "Onayla": dosya özel kovadan `icerik/kapak/oneri/…`ya kopyalanır (aynı dosya zaten oradaysa yeniden kopyalanmaz),
 * sonra tek işlemde kapak + atıf yazılır, öneri onaylanır, aynı hedefin diğer bekleyenleri reddedilir.
 */
export async function kapakOnerisiOnayla(o: KapakOnerisi): Promise<{ kapak_url: string; kapak_atif: KapakAtfi }> {
  const hedefYol = onayYolu(o.yol);
  const { error } = await supabase.storage.from(ADAY_KOVA).copy(o.yol, hedefYol, { destinationBucket: 'icerik' });
  const yeniKopya = !error;
  if (error && !/exist/i.test(error.message ?? '')) throw error;
  try {
    return (await hataVer(supabase.rpc('kapak_onerisi_onayla', { p_id: o.id, p_kapak_url: onayKapakUrl(o.yol) }))) as {
      kapak_url: string;
      kapak_atif: KapakAtfi;
    };
  } catch (e) {
    // Onay yazılamadıysa bu çağrının koyduğu kopya geri alınır (herkese açık kovada sahipsiz dosya kalmasın). Önceden var
    // olan kopyaya dokunulmaz: başka bir hedefin kapağı olabilir.
    if (yeniKopya) await supabase.storage.from('icerik').remove([hedefYol]).catch(() => {});
    throw e;
  }
}

/** KK3 "Hiçbiri": hedefin bekleyen bütün önerileri reddedilir. */
export async function kapakOnerileriniReddet(hedef: KapakHedefi, id: string): Promise<void> {
  await hataVer(
    supabase
      .from('kapak_onerileri')
      .update({ durum: 'reddedildi' })
      .eq(hedef === 'gezi' ? 'gezi_id' : 'sehir_id', id)
      .eq('durum', 'bekliyor'),
  );
}

/** Karardan sonra öneri listeleri (tekil ve toplu) yenilenir. */
export function useKapakOneriYenile() {
  const qc = useQueryClient();
  return useCallback(() => qc.invalidateQueries({ queryKey: KAPAK_ONERILERI }), [qc]);
}
